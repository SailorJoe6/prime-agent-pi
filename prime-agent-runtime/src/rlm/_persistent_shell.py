"""Saved-session shell execution and read-only recovery, without process-ID control."""

from __future__ import annotations

import hashlib
import hmac
import json
import math
import os
import re
import secrets
import select
import socket
import socketserver
import subprocess
import sys
import threading
import time
from pathlib import Path
from uuid import uuid4

from .bash import BashResult, _BoundedBuffer, _child_env, _shell, _with_prefix
from .persistent_shell import PersistentShellHandle, ShellRecord


def _component(value: str) -> str:
    if not isinstance(value, str) or re.fullmatch(r"[A-Za-z0-9_-]+", value) is None:
        raise ValueError("shell record identity must be a non-empty path component")
    return value


def prepare(root: Path, session_id: str, command: str) -> ShellRecord:
    """Create a fresh, private request without starting any process."""
    _component(session_id)
    if not isinstance(command, str) or not command:
        raise TypeError("command must be a non-empty str")
    shell_id = uuid4().hex
    record = ShellRecord(root.resolve() / session_id / shell_id, session_id, shell_id)
    request = {
        "schemaVersion": 1,
        "sessionId": record.session_id,
        "shellId": record.shell_id,
        "token": secrets.token_hex(32),
        "command": _with_prefix(command),
        "cwd": os.getcwd(),
        "shell": _shell(),
    }
    record.directory.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    record.directory.mkdir(mode=0o700)
    _write_json(record.directory / "request.json", request)
    return record


def launch(record: ShellRecord, *, quiet: bool = False) -> subprocess.Popen[bytes]:
    """Start a prepared request outside the launcher session; retain only local ownership.

    The returned Popen belongs to this launcher, not to a recovering interpreter.
    Recovery reads the same record and never calls launch().
    """
    _component(record.session_id)
    _component(record.shell_id)
    worker = subprocess.Popen(
        [
            sys.executable, "-m", "rlm._persistent_shell",
            str(record.directory.parent.parent), record.session_id, record.shell_id,
            *(["--gated"] if quiet else []),
        ],
        stdin=subprocess.PIPE if quiet else subprocess.DEVNULL,
        stdout=subprocess.PIPE if quiet else None,
        stderr=subprocess.DEVNULL if quiet else None,
        start_new_session=True,
    )
    if quiet:
        assert worker.stdout is not None and worker.stdin is not None
        try:
            # Guard thread startup too: interruption must close the release gate.
            threading.Thread(target=worker.wait, daemon=True).start()
            event = json.loads(worker.stdout.readline())
            if event != {"event": "started", "sessionId": record.session_id, "shellId": record.shell_id}:
                raise RuntimeError("persistent shell worker did not become ready")
            worker.stdin.write(b"x")
            worker.stdin.flush()
        except (ValueError, OSError) as exc:
            raise RuntimeError("persistent shell worker did not become ready") from exc
        finally:
            # EOF before the release byte means the command must not run.
            worker.stdin.close()
            worker.stdout.close()
    return worker


def _write_json(path: Path, value: dict[str, object]) -> None:
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as stream:
        json.dump(value, stream)
        stream.flush()
        os.fsync(stream.fileno())


def _matches(value: object, record: ShellRecord) -> bool:
    return (
        isinstance(value, dict)
        and type(value.get("schemaVersion")) is int
        and value.get("schemaVersion") == 1
        and value.get("sessionId") == record.session_id
        and value.get("shellId") == record.shell_id
    )


def load_completed(record: ShellRecord) -> BashResult | None:
    """Read a completed result; absent/invalid records are unavailable, never restarted."""
    try:
        result = json.loads((record.directory / "result.json").read_text(encoding="utf-8"))
        if not _matches(result, record):
            return None
        exit_code, duration, size = result.get("exitCode"), result.get("duration"), result.get("outputBytes")
        if (
            type(exit_code) is not int
            or type(duration) not in (int, float)
            or not math.isfinite(duration)
            or duration < 0
            or type(size) is not int
            or size < 0
        ):
            return None
        buffer = _BoundedBuffer()
        with (record.directory / "output").open("rb") as stream:
            remaining = size
            while remaining:
                chunk = stream.read(min(65536, remaining))
                if not chunk:
                    return None
                buffer.write(chunk)
                remaining -= len(chunk)
        return BashResult(exit_code, buffer.text(), duration)
    except (OSError, ValueError, TypeError, OverflowError):
        return None


def _notify(event: str, record: ShellRecord) -> None:
    # Optional launcher observation, never a dependency of durable completion.
    data = {"event": event, "sessionId": record.session_id, "shellId": record.shell_id}
    try:
        os.write(sys.stdout.fileno(), (json.dumps(data) + "\n").encode())
    except (AttributeError, OSError):
        pass


class _CompletionServer(socketserver.ThreadingTCPServer):
    allow_reuse_address = False

    def __init__(self, record: ShellRecord, token: str) -> None:
        self.record = record
        self.token = token
        self.completed = threading.Event()
        self.waiters: set[socket.socket] = set()
        self.waiters_lock = threading.Lock()
        super().__init__(("127.0.0.1", 0), _CompletionRequest)


    def complete(self) -> None:
        with self.waiters_lock:
            self.completed.set()
            for wake in self.waiters:
                wake.sendall(b"x")


class _CompletionRequest(socketserver.StreamRequestHandler):
    def handle(self) -> None:
        server = self.server
        assert isinstance(server, _CompletionServer)
        self.request.settimeout(5)
        try:
            challenge = self.rfile.readline(130).strip()
            if re.fullmatch(b"[0-9a-f]{64}", challenge) is None:
                return
            proof = hmac.new(server.token.encode(), challenge, hashlib.sha256).hexdigest()
            self.wfile.write(proof.encode() + b"\n")
            self.wfile.flush()
            client_proof = hmac.new(server.token.encode(), challenge + b":wait", hashlib.sha256).hexdigest().encode()
            if not hmac.compare_digest(self.rfile.readline(80), b"wait " + client_proof + b"\n"):
                return
            wake_read, wake_write = socket.socketpair()
            try:
                with server.waiters_lock:
                    if not server.completed.is_set():
                        server.waiters.add(wake_write)
                    else:
                        wake_write.sendall(b"x")
                self.wfile.write(b"waiting\n")
                self.wfile.flush()
                # A disconnected/cancelled waiter releases its thread and sockets
                # immediately; command completion is a separate concrete event.
                ready, _, _ = select.select([self.connection, wake_read], [], [])
                if wake_read in ready:
                    self.wfile.write(b"completed\n")
                    self.wfile.flush()
            finally:
                with server.waiters_lock:
                    server.waiters.discard(wake_write)
                wake_read.close()
                wake_write.close()
        except (OSError, ValueError):
            return


def _endpoint(record: ShellRecord) -> tuple[int, str]:
    try:
        request = json.loads((record.directory / "request.json").read_text())
        endpoint = json.loads((record.directory / "endpoint.json").read_text())
        if not _matches(request, record) or not _matches(endpoint, record):
            raise ValueError("identity mismatch")
        token, port = request.get("token"), endpoint.get("port")
        if not isinstance(token, str) or re.fullmatch(r"[0-9a-f]{64}", token) is None:
            raise ValueError("invalid token")
        if type(port) is not int or not 0 < port < 65536:
            raise ValueError("invalid port")
        return port, token
    except (OSError, ValueError, TypeError) as exc:
        raise RuntimeError("persistent shell live identity is unavailable") from exc


def _authenticate(record: ShellRecord) -> None:
    port, token = _endpoint(record)
    challenge = secrets.token_hex(32).encode()
    expected = hmac.new(token.encode(), challenge, hashlib.sha256).hexdigest().encode()
    try:
        with socket.create_connection(("127.0.0.1", port), timeout=5) as connection:
            connection.sendall(challenge + b"\n")
            with connection.makefile("rb") as reader:
                proof = reader.readline(66).strip()
            if not hmac.compare_digest(proof, expected):
                raise ValueError("identity mismatch")
    except (OSError, ValueError) as exc:
        # Never fall back to a saved process ID or relaunch a missing worker.
        if load_completed(record) is None:
            raise RuntimeError("persistent shell live identity is unavailable") from exc


def _binding() -> tuple[Path, str]:
    root = os.environ.get("PRIME_AGENT_PERSISTENT_SHELL_ROOT", "")
    session_id = os.environ.get("PRIME_AGENT_PERSISTENT_SHELL_SESSION_ID", "")
    if not root or not os.path.isabs(root) or not session_id:
        raise RuntimeError("persistent shells require a saved-session binding")
    _component(session_id)
    if os.name != "posix":
        raise RuntimeError("persistent shells are not supported on this platform yet")
    return Path(root), session_id


def start(command: str) -> PersistentShellHandle:
    root, session_id = _binding()
    record = prepare(root, session_id, command)
    launch(record, quiet=True)
    return PersistentShellHandle(record)


def recover(shell_id: str) -> PersistentShellHandle:
    root, session_id = _binding()
    _component(shell_id)
    record = ShellRecord(root.resolve() / session_id / shell_id, session_id, shell_id)
    if load_completed(record) is None:
        _authenticate(record)
    return PersistentShellHandle(record)


def run(record: ShellRecord, *, gated: bool = False) -> None:
    """Execute a request at most once, keeping output and exit capture in this worker."""
    request = json.loads((record.directory / "request.json").read_text(encoding="utf-8"))
    if not _matches(request, record):
        raise ValueError("shell request identity mismatch")
    for key in ("shell", "command", "cwd"):
        if not isinstance(request.get(key), str) or not request[key]:
            raise ValueError(f"invalid shell request {key}")
    if not os.path.isabs(request["shell"]) or not os.path.isabs(request["cwd"]):
        raise ValueError("shell and cwd must be absolute")
    # A crashed claimant is unavailable, not permission to execute the request again.
    # This claim also excludes concurrent worker starts for the same durable ID.
    fd = os.open(record.directory / "claimed", os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    os.close(fd)
    token = request.get("token")
    if not isinstance(token, str) or re.fullmatch(r"[0-9a-f]{64}", token) is None:
        raise ValueError("invalid worker identity token")
    with _CompletionServer(record, token) as server:
        _write_json(record.directory / "endpoint.json", {
            "schemaVersion": 1, "sessionId": record.session_id,
            "shellId": record.shell_id, "port": server.server_address[1],
        })
        serving = threading.Thread(target=server.serve_forever, daemon=True)
        serving.start()
        try:
            started = time.monotonic()
            fd = os.open(record.directory / "output", os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
            with os.fdopen(fd, "wb") as output:
                if gated:
                    _notify("started", record)
                    if sys.stdin.buffer.read(1) != b"x":
                        return
                with subprocess.Popen(
                    [request["shell"], "-c", request["command"]],
                    cwd=request["cwd"],
                    env=_child_env(),
                    stdin=subprocess.DEVNULL,
                    stdout=output,
                    stderr=subprocess.STDOUT,
                ) as child:
                    if not gated:
                        _notify("started", record)
                    exit_code = child.wait()
                os.fsync(output.fileno())
                size = os.fstat(output.fileno()).st_size
            result = {
                "schemaVersion": 1,
                "sessionId": record.session_id,
                "shellId": record.shell_id,
                "exitCode": exit_code,
                "duration": time.monotonic() - started,
                "outputBytes": size,
            }
            _write_json(record.directory / "result.pending", result)
            os.replace(record.directory / "result.pending", record.directory / "result.json")
            _notify("completed", record)
        finally:
            server.complete()
            server.shutdown()
            serving.join()


def main() -> None:
    root, session_id, shell_id = sys.argv[1:4]
    gated = sys.argv[4:] == ["--gated"]
    if sys.argv[4:] and not gated:
        raise ValueError("unknown worker option")
    _component(session_id)
    _component(shell_id)
    run(ShellRecord(Path(root).resolve() / session_id / shell_id, session_id, shell_id), gated=gated)


if __name__ == "__main__":
    main()
