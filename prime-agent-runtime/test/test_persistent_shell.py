from __future__ import annotations

import asyncio
import json
from pathlib import Path
import shlex
import socket
import subprocess
import sys
import tempfile
import unittest

from rlm._persistent_shell import ShellRecord, load_completed, prepare


def worker_args(record: ShellRecord) -> list[str]:
    return [
        sys.executable, "-m", "rlm._persistent_shell",
        str(record.directory.parent.parent), record.session_id, record.shell_id,
    ]


async def close_worker(worker: subprocess.Popen[bytes]) -> None:
    try:
        try:
            await asyncio.to_thread(worker.communicate, timeout=10)
        except subprocess.TimeoutExpired:
            worker.kill()
            await asyncio.to_thread(worker.communicate, timeout=5)
    finally:
        if worker.stdout is not None:
            worker.stdout.close()
        if worker.stderr is not None:
            worker.stderr.close()


class PersistentShellTest(unittest.IsolatedAsyncioTestCase):
    async def test_papi_25_completion_survives_launcher_exit(self):
        for missing_stdout in (False, True):
            with self.subTest(missing_stdout=missing_stdout):
                await self.check_launcher_exit(missing_stdout)

    async def check_launcher_exit(self, missing_stdout: bool):
        with tempfile.TemporaryDirectory() as tmp, socket.socket() as listener:
            listener.bind(("127.0.0.1", 0))
            listener.listen()
            listener.settimeout(5)
            count = Path(tmp) / "launches"
            session = Path(tmp) / "os-session"
            toy = (
                "import os, socket, sys; from pathlib import Path; "
                f"Path({str(session)!r}).write_text(str(os.getsid(0))); "
                f"Path({str(count)!r}).open('a').write('launch\\n'); "
                "print('before launcher exit', flush=True); "
                f"s = socket.create_connection({listener.getsockname()!r}, timeout=5); "
                "s.sendall(b'ready'); s.recv(1); s.close(); "
                "print('after launcher exit', flush=True); sys.exit(7)"
            )
            record = prepare(Path(tmp) / "shells", "saved-session", f"exec {shlex.quote(sys.executable)} -c {shlex.quote(toy)}")
            launcher_code = (
                "import os, sys; from pathlib import Path; "
                "from rlm._persistent_shell import ShellRecord, launch; "
                + ("os.close(1); " if missing_stdout else "")
                + f"worker = launch(ShellRecord(Path({str(record.directory)!r}), {record.session_id!r}, {record.shell_id!r})); "
                "print(worker.pid, file=sys.stderr, flush=True); "
                "sys.stdin.buffer.read(1); os._exit(0)"
            )
            launcher = subprocess.Popen(
                [sys.executable, "-c", launcher_code], stdin=subprocess.PIPE,
                stdout=subprocess.PIPE, stderr=subprocess.PIPE,
            )
            connection = None
            try:
                connection, _ = await asyncio.to_thread(listener.accept)
                connection.settimeout(5)
                self.assertEqual(await asyncio.to_thread(connection.recv, 5), b"ready")
                # The launcher waits for our stdin byte. Toy readiness follows
                # its flushed output, so these bytes precede launcher exit.
                self.assertIsNone(launcher.poll())
                self.assertEqual((record.directory / "output").read_text(), "before launcher exit\n")
                launcher.stdin.write(b"x")
                launcher.stdin.flush()
                self.assertEqual(await asyncio.to_thread(launcher.wait, timeout=5), 0)
                self.assertIsNone(load_completed(record))
                connection.sendall(b"x")
                stdout, stderr = await asyncio.to_thread(launcher.communicate, timeout=10)
                # Observe detachment through the child's OS session, not by
                # trusting a saved numeric ID as permission to signal it.
                self.assertEqual(stderr.decode().strip(), session.read_text())
                events = [json.loads(line) for line in stdout.splitlines()]
                self.assertEqual([event["event"] for event in events], [] if missing_stdout else ["started", "completed"])
                for event in events:
                    self.assertEqual(event["sessionId"], record.session_id)
                    self.assertEqual(event["shellId"], record.shell_id)
                result = load_completed(record)
                self.assertIsNotNone(result)
                self.assertEqual(result.exit_code, 7)
                self.assertEqual(result.output, "before launcher exit\nafter launcher exit\n")
                self.assertGreaterEqual(result.duration, 0)
                reopen = (
                    "from pathlib import Path; from rlm._persistent_shell import ShellRecord, load_completed; "
                    f"r = load_completed(ShellRecord(Path({str(record.directory)!r}), {record.session_id!r}, {record.shell_id!r})); "
                    "import json; print(json.dumps([r.exit_code, r.output]))"
                )
                reopened = await asyncio.to_thread(subprocess.run, [sys.executable, "-c", reopen], capture_output=True, check=True, timeout=10)
                self.assertEqual(json.loads(reopened.stdout), [7, result.output])
                self.assertEqual(load_completed(record), result)
                self.assertEqual(count.read_text(), "launch\n")
            finally:
                if launcher.stdin is not None:
                    launcher.stdin.close()
                    launcher.stdin = None
                if connection is not None:
                    connection.close()
                # Release owned gates, not numeric PIDs read from records.
                # The toy's socket deadline bounds an interrupted handshake.
                await close_worker(launcher)

    async def test_papi_25_concurrent_workers_claim_request_once(self):
        with tempfile.TemporaryDirectory() as tmp, socket.socket() as listener:
            listener.bind(("127.0.0.1", 0))
            listener.listen()
            listener.settimeout(5)
            count = Path(tmp) / "launches"
            toy = (
                "import socket; from pathlib import Path; "
                f"Path({str(count)!r}).open('a').write('launch\\n'); "
                f"s = socket.create_connection({listener.getsockname()!r}, timeout=5); "
                "s.sendall(b'ready'); s.recv(1); s.close(); print('once')"
            )
            record = prepare(Path(tmp), "session", f"exec {shlex.quote(sys.executable)} -c {shlex.quote(toy)}")
            workers = []
            connection = None
            try:
                for _ in range(2):
                    workers.append(subprocess.Popen(worker_args(record), stdout=subprocess.PIPE, stderr=subprocess.PIPE))
                connection, _ = await asyncio.to_thread(listener.accept)
                connection.settimeout(5)
                self.assertEqual(await asyncio.to_thread(connection.recv, 5), b"ready")
                connection.sendall(b"x")
                for worker in workers:
                    await asyncio.to_thread(worker.communicate, timeout=10)
                self.assertEqual(sorted(worker.returncode for worker in workers), [0, 1])
                self.assertEqual(count.read_text(), "launch\n")
                self.assertEqual(load_completed(record).output, "once\n")
                replay = await asyncio.to_thread(subprocess.run, worker_args(record), capture_output=True, timeout=10)
                self.assertNotEqual(replay.returncode, 0)
                self.assertEqual(count.read_text(), "launch\n")
            finally:
                if connection is not None:
                    connection.close()
                cleanup = await asyncio.gather(
                    *(close_worker(worker) for worker in workers), return_exceptions=True,
                )
                for outcome in cleanup:
                    if isinstance(outcome, BaseException):
                        raise outcome

    async def test_papi_25_worker_finishes_with_closed_launcher_pipe(self):
        with tempfile.TemporaryDirectory() as tmp:
            record = prepare(Path(tmp), "session", "printf 'out'; printf 'err' >&2; exit 23")
            worker = subprocess.Popen(worker_args(record), stdout=subprocess.PIPE, stderr=subprocess.PIPE)
            worker.stdout.close()
            try:
                self.assertEqual(await asyncio.to_thread(worker.wait, timeout=10), 0)
                self.assertEqual(worker.stderr.read(), b"")
                result = load_completed(record)
                self.assertIsNotNone(result)
                self.assertEqual(result.exit_code, 23)
                self.assertEqual(result.output, "outerr")
            finally:
                await close_worker(worker)

    def test_papi_25_unavailable_records_are_read_only(self):
        with tempfile.TemporaryDirectory() as tmp:
            record = prepare(Path(tmp), "session", "echo must-not-run")
            self.assertIsNone(load_completed(record))
            result = {
                "schemaVersion": 1, "sessionId": record.session_id, "shellId": record.shell_id,
                "exitCode": 9, "duration": 0.5, "outputBytes": 3,
            }
            (record.directory / "output").write_bytes(b"abc")
            variants = [
                [], None, {**result, "schemaVersion": 2}, {**result, "sessionId": "foreign"},
                {**result, "shellId": "foreign"}, {**result, "exitCode": True},
                {**result, "duration": float("nan")}, {**result, "duration": -1},
                {**result, "outputBytes": 4}, {**result, "outputBytes": -1},
            ]
            for invalid in variants:
                with self.subTest(invalid=invalid):
                    (record.directory / "result.json").write_text(json.dumps(invalid))
                    self.assertIsNone(load_completed(record))
            (record.directory / "result.json").write_text("{truncated")
            self.assertIsNone(load_completed(record))
            (record.directory / "result.json").write_text(json.dumps(result))
            foreign = ShellRecord(record.directory, "different-session", record.shell_id)
            self.assertIsNone(load_completed(foreign))
            self.assertEqual(load_completed(record).output, "abc")
            (record.directory / "output").unlink()
            self.assertIsNone(load_completed(record))
            self.assertFalse((record.directory / "claimed").exists())

    def test_papi_25_session_identity_cannot_escape_store(self):
        with tempfile.TemporaryDirectory() as tmp:
            store = Path(tmp) / "store"
            store.mkdir()
            # Even with validation disabled, every candidate stays inside tmp.
            invalid = ("", "..", "../other", str(Path(tmp) / "absolute"), "back\\slash")
            for session_id in invalid:
                with self.subTest(session_id=session_id), self.assertRaises(ValueError):
                    prepare(store, session_id, "echo no")
            self.assertEqual(list(store.iterdir()), [])
            self.assertEqual(list(Path(tmp).iterdir()), [store])


if __name__ == "__main__":
    unittest.main()
