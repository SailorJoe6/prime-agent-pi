"""Saved-session shell execution, recovery, and authenticated owned-child stop."""

from __future__ import annotations

import hashlib
import hmac
import json
import math
import os
import re
import secrets
import select
import signal
import socket
import socketserver
import stat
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


_catalog_binding: tuple[Path, str, str] | None = None


def _bind_catalog(root: str, session_id: str, catalog: str) -> None:
    """Latch only the host bootstrap's current saved context, never restored state."""
    global _catalog_binding
    _catalog_binding = None
    if not root or not os.path.isabs(root) or not catalog or not os.path.isabs(catalog):
        return
    try:
        _component(session_id)
        _catalog_binding = (Path(root).resolve(), session_id, str(Path(catalog).resolve()))
    except (OSError, ValueError):
        pass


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
    binding = _catalog_binding
    if binding is not None and binding[:2] == (root.resolve(), session_id):
        request["creatingCatalog"] = binding[2]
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


def _completed_metadata(record: ShellRecord) -> dict[str, object] | None:
    """Validate completion identity and byte boundary without scanning output."""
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
        output_stat = (record.directory / "output").stat()
        if not stat.S_ISREG(output_stat.st_mode) or output_stat.st_size < size:
            return None
        return result
    except (OSError, ValueError, TypeError, OverflowError):
        return None


def load_completed(record: ShellRecord) -> BashResult | None:
    """Read a completed result; absent/invalid records are unavailable, never restarted."""
    result = _completed_metadata(record)
    if result is None:
        return None
    try:
        buffer = _BoundedBuffer()
        with (record.directory / "output").open("rb") as stream:
            remaining = result["outputBytes"]
            while remaining:
                chunk = stream.read(min(65536, remaining))
                if not chunk:
                    return None
                buffer.write(chunk)
                remaining -= len(chunk)
        return BashResult(result["exitCode"], buffer.text(), result["duration"])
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
        self.child: subprocess.Popen[bytes] | None = None
        self.child_lock = threading.Lock()
        self.stop_requested = False
        self.waiters: set[socket.socket] = set()
        self.waiters_lock = threading.Lock()
        super().__init__(("127.0.0.1", 0), _CompletionRequest)

    def stop_child(self) -> bool:
        with self.child_lock:
            child = self.child
            if child is None or self.stop_requested or child.poll() is not None:
                return False
            # Reaping also holds child_lock. Until then this owned Popen keeps
            # its process-group identity reserved, even if exit races the signal.
            try:
                os.killpg(child.pid, signal.SIGKILL)
            except OSError:
                return False
            self.stop_requested = True
            return True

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
            selection = self.rfile.readline(4096)
            operation = selection.split(b" ", 1)[0]
            if operation not in (b"wait", b"stop"):
                return
            client_proof = hmac.new(server.token.encode(), challenge + b":" + operation, hashlib.sha256).hexdigest().encode()
            identity = (f" {server.record.session_id} {server.record.shell_id}".encode()
                        if operation == b"stop" else b"")
            if not hmac.compare_digest(selection, operation + b" " + client_proof + identity + b"\n"):
                return
            if operation == b"stop":
                if server.stop_child():
                    server.completed.wait()
                    if _completed_metadata(server.record) is not None:
                        self.wfile.write(b"stopped\n")
                        self.wfile.flush()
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
        if _completed_metadata(record) is None:
            raise RuntimeError("persistent shell live identity is unavailable") from exc


def stop_shell(record: ShellRecord) -> dict[str, object]:
    """Stop only the live, authenticated worker's own running child group."""
    try:
        if _completed_metadata(record) is not None:
            raise ValueError("already completed")
        port, token = _endpoint(record)
        challenge = secrets.token_hex(32).encode()
        expected = hmac.new(token.encode(), challenge, hashlib.sha256).hexdigest().encode()
        with socket.create_connection(("127.0.0.1", port), timeout=5) as connection:
            connection.sendall(challenge + b"\n")
            with connection.makefile("rb") as reader:
                if not hmac.compare_digest(reader.readline(66), expected + b"\n"):
                    raise ValueError("identity mismatch")
                proof = hmac.new(token.encode(), challenge + b":stop", hashlib.sha256).hexdigest().encode()
                identity = f" {record.session_id} {record.shell_id}".encode()
                connection.sendall(b"stop " + proof + identity + b"\n")
                if reader.readline(80) != b"stopped\n" or _completed_metadata(record) is None:
                    raise ValueError("stop not confirmed")
    except (OSError, ValueError, TypeError, RuntimeError) as exc:
        raise RuntimeError("persistent shell stop unavailable") from exc
    return {"schemaVersion": 1, "sessionId": record.session_id, "shellId": record.shell_id, "stopped": True}


def _run_owned_child(server: _CompletionServer, request: dict[str, object], output, gated: bool) -> int:
    # SIGCHLD wakes a self-pipe; only this main thread reaps, under the same
    # lock as stop. A blocking Popen.wait would otherwise race group signaling.
    wake_read, wake_write = socket.socketpair()
    wake_write.setblocking(False)

    def child_changed(_signum, _frame):
        try:
            wake_write.send(b"x")
        except OSError:
            pass

    previous = signal.signal(signal.SIGCHLD, child_changed)
    try:
        with subprocess.Popen(
            [request["shell"], "-c", request["command"]],
            cwd=request["cwd"], env=_child_env(), stdin=subprocess.DEVNULL,
            stdout=output, stderr=subprocess.STDOUT, process_group=0,
        ) as child:
            try:
                with server.child_lock:
                    server.child = child
                if not gated:
                    _notify("started", server.record)
                while True:
                    with server.child_lock:
                        exit_code = child.poll()
                    if exit_code is not None:
                        return exit_code
                    select.select([wake_read], [], [])
                    wake_read.recv(65536)
            finally:
                with server.child_lock:
                    server.child = None
    finally:
        signal.signal(signal.SIGCHLD, previous)
        wake_read.close()
        wake_write.close()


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
                exit_code = _run_owned_child(server, request, output, gated)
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


def _record_at(root: Path, session_id: str, shell_id: str) -> ShellRecord:
    _component(session_id)
    _component(shell_id)
    directory = root / session_id / shell_id
    if directory.parent.is_symlink() or directory.is_symlink():
        raise ValueError("shell record must be a local directory")
    return ShellRecord(directory, session_id, shell_id)


def inspect_shell(record: ShellRecord) -> dict[str, object]:
    """Project identity and verified state, never the private request or endpoint."""
    result = _completed_metadata(record)
    if result is None:
        try:
            _authenticate(record)
        except RuntimeError:
            return {"sessionId": record.session_id, "shellId": record.shell_id, "state": "unavailable"}
        result = _completed_metadata(record)
    row: dict[str, object] = {
        "sessionId": record.session_id, "shellId": record.shell_id,
        "state": "completed" if result is not None else "running",
    }
    if result is not None:
        row.update(exitCode=result["exitCode"], duration=result["duration"])
    return row


def inventory(root: Path, session_id: str) -> list[dict[str, object]]:
    """Inspect one artifact root and durable owner without loading its session/kernel."""
    _component(session_id)
    directory = root / session_id
    if directory.is_symlink():
        raise ValueError("shell owner must be a local directory")
    try:
        entries = sorted(directory.iterdir())
    except FileNotFoundError:
        return []
    rows = []
    for entry in entries:
        if not entry.is_dir() or entry.is_symlink() or re.fullmatch(r"[A-Za-z0-9_-]+", entry.name) is None:
            continue
        rows.append(inspect_shell(_record_at(root, session_id, entry.name)))
    return rows


def _read_cli(args: list[str]) -> None:
    stopping = args[:1] == ["--stop"]
    try:
        if len(args) < 2 or not Path(args[1]).is_absolute():
            raise ValueError("shell root must be absolute")
        if len(args) == 3 and args[0] == "--inventory":
            value: object = {"schemaVersion": 1, "shells": inventory(Path(args[1]), args[2])}
        elif len(args) == 4 and args[0] == "--inspect":
            value = {"schemaVersion": 1, **inspect_shell(_record_at(Path(args[1]), args[2], args[3]))}
        elif len(args) == 4 and stopping:
            value = stop_shell(_record_at(Path(args[1]), args[2], args[3]))
        elif len(args) == 4 and args[0] == "--output":
            record = _record_at(Path(args[1]), args[2], args[3])
            row = inspect_shell(record)
            if row["state"] == "unavailable":
                raise RuntimeError("shell unavailable")
            value = {"schemaVersion": 1, **row, "output": PersistentShellHandle(record).output()}
        else:
            raise ValueError("invalid read request")
    except (OSError, ValueError, RuntimeError):
        # Keep private file paths and transport details off the bridge response.
        error = "persistent shell stop unavailable" if stopping else "persistent shell read unavailable"
        print(json.dumps({"schemaVersion": 1, "error": error}))
        raise SystemExit(1) from None
    print(json.dumps(value))


def main() -> None:
    if sys.argv[1:2] in (["--inventory"], ["--inspect"], ["--output"], ["--stop"]):
        _read_cli(sys.argv[1:])
        return
    root, session_id, shell_id = sys.argv[1:4]
    gated = sys.argv[4:] == ["--gated"]
    if sys.argv[4:] and not gated:
        raise ValueError("unknown worker option")
    _component(session_id)
    _component(shell_id)
    run(ShellRecord(Path(root).resolve() / session_id / shell_id, session_id, shell_id), gated=gated)


if __name__ == "__main__":
    main()
