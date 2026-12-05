"""Internal durable shell worker; not yet wired to bash() or daemon startup.

The caller starts this module in a detached process. Records never confer live
process control: recovery here reads completed results only and never relaunches.
"""

from __future__ import annotations

import json
import math
import os
import re
import subprocess
import sys
import time
from dataclasses import dataclass
from pathlib import Path
from uuid import uuid4

from .bash import BashResult, _BoundedBuffer, _child_env, _shell, _with_prefix


@dataclass(frozen=True)
class ShellRecord:
    directory: Path
    session_id: str
    shell_id: str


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
        "command": _with_prefix(command),
        "cwd": os.getcwd(),
        "shell": _shell(),
    }
    record.directory.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    record.directory.mkdir(mode=0o700)
    _write_json(record.directory / "request.json", request)
    return record


def launch(record: ShellRecord) -> subprocess.Popen[bytes]:
    """Start a prepared request outside the launcher session; retain only local ownership.

    The returned Popen belongs to this launcher, not to a recovering interpreter.
    Recovery reads the same record and never calls launch().
    """
    _component(record.session_id)
    _component(record.shell_id)
    return subprocess.Popen(
        [
            sys.executable, "-m", "rlm._persistent_shell",
            str(record.directory.parent.parent), record.session_id, record.shell_id,
        ],
        stdin=subprocess.DEVNULL,
        start_new_session=True,
    )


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


def run(record: ShellRecord) -> None:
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
    started = time.monotonic()
    fd = os.open(record.directory / "output", os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "wb") as output:
        with subprocess.Popen(
            [request["shell"], "-c", request["command"]],
            cwd=request["cwd"],
            env=_child_env(),
            stdin=subprocess.DEVNULL,
            stdout=output,
            stderr=subprocess.STDOUT,
        ) as child:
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


def main() -> None:
    root, session_id, shell_id = sys.argv[1:]
    _component(session_id)
    _component(shell_id)
    run(ShellRecord(Path(root).resolve() / session_id / shell_id, session_id, shell_id))


if __name__ == "__main__":
    main()
