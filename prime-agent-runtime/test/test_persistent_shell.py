from __future__ import annotations

import asyncio
import hashlib
import hmac
import json
import os
from pathlib import Path
import shlex
import socket
import subprocess
import sys
import tempfile
import threading
import unittest
from unittest import mock

from rlm import recover_shell

from rlm._persistent_shell import ShellRecord, load_completed, prepare
from rlm.persistent_shell import PersistentShellHandle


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
            with mock.patch.dict(os.environ, {
                "PRIME_AGENT_PERSISTENT_SHELL_ROOT": tmp,
                "PRIME_AGENT_PERSISTENT_SHELL_SESSION_ID": "session",
            }):
                # Exercise the public recovery boundary, not just its private reader.
                # Invalid completion with no verifiable worker must not expose a handle.
                for invalid in [*(json.dumps(value) for value in variants), "{truncated"]:
                    with self.subTest(invalid=invalid):
                        (record.directory / "result.json").write_text(invalid)
                        before = {p.name: p.read_bytes() for p in record.directory.iterdir()}
                        self.assertIsNone(load_completed(record))
                        with self.assertRaisesRegex(RuntimeError, "identity is unavailable"):
                            recover_shell(record.shell_id)
                        self.assertEqual({p.name: p.read_bytes() for p in record.directory.iterdir()}, before)
                (record.directory / "result.json").write_text(json.dumps(result))
                self.assertEqual(recover_shell(record.shell_id).poll().output, "abc")
                with mock.patch.dict(os.environ, {"PRIME_AGENT_PERSISTENT_SHELL_SESSION_ID": "different-session"}):
                    with self.assertRaisesRegex(RuntimeError, "identity is unavailable"):
                        recover_shell(record.shell_id)
                foreign = ShellRecord(record.directory, "different-session", record.shell_id)
                self.assertIsNone(load_completed(foreign))
                (record.directory / "output").unlink()
                with self.assertRaisesRegex(RuntimeError, "identity is unavailable"):
                    recover_shell(record.shell_id)
                self.assertIsNone(load_completed(record))
                self.assertFalse((record.directory / "claimed").exists())

    async def test_papi_25_unreleased_launch_gate_never_executes_command(self):
        with tempfile.TemporaryDirectory() as tmp:
            count = Path(tmp) / "launches"
            record = prepare(Path(tmp) / "shells", "session", f"printf forbidden > {shlex.quote(str(count))}")
            worker = subprocess.Popen(worker_args(record) + ["--gated"], stdin=subprocess.PIPE,
                                      stdout=subprocess.PIPE, stderr=subprocess.PIPE)
            try:
                event = json.loads(await asyncio.to_thread(worker.stdout.readline))
                self.assertEqual(event, {"event": "started", "sessionId": record.session_id,
                                         "shellId": record.shell_id})
                self.assertFalse(count.exists())
                worker.stdin.close()
                worker.stdin = None
                await asyncio.to_thread(worker.communicate, timeout=5)
                self.assertEqual(worker.returncode, 0)
                self.assertFalse(count.exists())
                self.assertIsNone(load_completed(record))
            finally:
                if worker.stdin is not None:
                    worker.stdin.close()
                    worker.stdin = None
                await close_worker(worker)

    async def test_papi_25_disconnected_waiter_does_not_stop_original_job(self):
        with tempfile.TemporaryDirectory() as tmp, socket.socket() as listener:
            listener.bind(("127.0.0.1", 0))
            listener.listen()
            listener.settimeout(5)
            toy = (
                "import socket; "
                f"s = socket.create_connection({listener.getsockname()!r}, timeout=5); "
                "s.sendall(b'ready'); s.recv(1); s.close(); print('survived'); exit(19)"
            )
            record = prepare(Path(tmp), "session", f"exec {shlex.quote(sys.executable)} -c {shlex.quote(toy)}")
            worker = subprocess.Popen(worker_args(record), stdout=subprocess.PIPE, stderr=subprocess.PIPE)
            gate = None
            writer = None
            try:
                gate, _ = await asyncio.to_thread(listener.accept)
                gate.settimeout(5)
                self.assertEqual(await asyncio.to_thread(gate.recv, 5), b"ready")
                endpoint = json.loads((record.directory / "endpoint.json").read_text())
                token = json.loads((record.directory / "request.json").read_text())["token"]
                reader, writer = await asyncio.open_connection("127.0.0.1", endpoint["port"])
                challenge = b"1" * 64
                writer.write(challenge + b"\n")
                await writer.drain()
                self.assertEqual((await asyncio.wait_for(reader.readline(), 5)).strip(),
                                 hmac.new(token.encode(), challenge, hashlib.sha256).hexdigest().encode())
                proof = hmac.new(token.encode(), challenge + b":wait", hashlib.sha256).hexdigest().encode()
                writer.write(b"wait " + proof + b"\n")
                await writer.drain()
                self.assertEqual(await asyncio.wait_for(reader.readline(), 5), b"waiting\n")
                writer.close()
                await writer.wait_closed()
                writer = None
                with mock.patch.dict(os.environ, {
                    "PRIME_AGENT_PERSISTENT_SHELL_ROOT": tmp,
                    "PRIME_AGENT_PERSISTENT_SHELL_SESSION_ID": "session",
                }):
                    recovered = await asyncio.to_thread(recover_shell, record.shell_id)
                self.assertIsNone(recovered.poll())
                gate.sendall(b"x")
                result = await asyncio.wait_for(recovered, 5)
                self.assertEqual((result.exit_code, result.output), (19, "survived\n"))
                await asyncio.to_thread(worker.communicate, timeout=5)
                self.assertEqual(worker.returncode, 0)
            finally:
                if writer is not None:
                    writer.close()
                    await writer.wait_closed()
                if gate is not None:
                    gate.close()
                await close_worker(worker)

    async def test_papi_25_recovery_rejects_unrelated_endpoint_without_control(self):
        with tempfile.TemporaryDirectory() as tmp, socket.socket() as listener:
            listener.bind(("127.0.0.1", 0))
            listener.listen()
            listener.settimeout(5)
            record = prepare(Path(tmp), "session", "echo must-not-run")
            (record.directory / "endpoint.json").write_text(json.dumps({
                "schemaVersion": 1, "sessionId": record.session_id,
                "shellId": record.shell_id, "port": listener.getsockname()[1],
            }))
            observed = []
            errors = []

            def sentinel():
                try:
                    with listener.accept()[0] as connection:
                        connection.settimeout(5)
                        with connection.makefile("rb") as reader:
                            observed.append(reader.readline(130))
                            # A different listener cannot prove the saved worker secret.
                            connection.sendall(b"0" * 64 + b"\n")
                            observed.append(reader.read())
                except BaseException as exc:
                    errors.append(exc)

            sentinel_thread = threading.Thread(target=sentinel)
            sentinel_thread.start()
            try:
                with mock.patch.dict(os.environ, {
                    "PRIME_AGENT_PERSISTENT_SHELL_ROOT": tmp,
                    "PRIME_AGENT_PERSISTENT_SHELL_SESSION_ID": "session",
                }):
                    with self.assertRaisesRegex(RuntimeError, "identity is unavailable"):
                        await asyncio.to_thread(recover_shell, record.shell_id)
                await asyncio.to_thread(sentinel_thread.join, 10)
                self.assertFalse(sentinel_thread.is_alive())
                self.assertEqual(errors, [])
                self.assertEqual(len(observed), 2)
                self.assertRegex(observed[0], rb"^[0-9a-f]{64}\n$")
                self.assertEqual(observed[1], b"")
                self.assertFalse((record.directory / "claimed").exists())
                self.assertFalse((record.directory / "output").exists())
            finally:
                listener.close()
                await asyncio.to_thread(sentinel_thread.join, 10)

    async def test_papi_26_inventory_and_selected_output_without_session_kernel(self):
        with tempfile.TemporaryDirectory() as tmp, socket.socket() as listener:
            root = Path(tmp) / "shells"
            listener.bind(("127.0.0.1", 0))
            listener.listen()
            listener.settimeout(5)
            records = []
            workers = []
            gates = []

            async def read_cli(*args):
                response = await asyncio.to_thread(
                    subprocess.run, [sys.executable, "-m", "rlm._persistent_shell", *map(str, args)],
                    capture_output=True, timeout=10,
                )
                self.assertEqual(response.stderr, b"")
                return response.returncode, json.loads(response.stdout)

            try:
                # Durable ownership is distinct from the process running the read.
                for name in ("first", "second"):
                    toy = (
                        "import socket; "
                        f"print({name!r}, flush=True); "
                        f"s = socket.create_connection({listener.getsockname()!r}, timeout=5); "
                        "s.sendall(b'ready'); s.recv(1); s.close(); exit(7)"
                    )
                    record = prepare(root, "idle-owner", f"exec {shlex.quote(sys.executable)} -c {shlex.quote(toy)}")
                    records.append(record)
                    workers.append(subprocess.Popen(worker_args(record), stdout=subprocess.PIPE, stderr=subprocess.PIPE))
                    gate, _ = await asyncio.to_thread(listener.accept)
                    gates.append(gate)
                    gate.settimeout(5)
                    self.assertEqual(await asyncio.to_thread(gate.recv, 5), b"ready")
                unavailable = prepare(root, "idle-owner", "echo must-not-run")
                code, view = await read_cli("--inventory", root, "idle-owner")
                self.assertEqual(code, 0)
                self.assertEqual(view["schemaVersion"], 1)
                rows = {row["shellId"]: row for row in view["shells"]}
                self.assertEqual(set(rows), {r.shell_id for r in [*records, unavailable]})
                for record in records:
                    self.assertEqual(rows[record.shell_id], {
                        "sessionId": "idle-owner", "shellId": record.shell_id, "state": "running",
                    })
                self.assertEqual(rows[unavailable.shell_id]["state"], "unavailable")
                for record, expected in zip(records, ("first\n", "second\n"), strict=True):
                    code, view = await read_cli("--output", root, "idle-owner", record.shell_id)
                    self.assertEqual(code, 0)
                    self.assertEqual((view["shellId"], view["output"]), (record.shell_id, expected))

                # A real worker at another record's port is still foreign.
                endpoint_path = records[0].directory / "endpoint.json"
                original = endpoint_path.read_bytes()
                endpoint = json.loads(original)
                endpoint["port"] = json.loads((records[1].directory / "endpoint.json").read_text())["port"]
                try:
                    endpoint_path.write_text(json.dumps(endpoint))
                    code, view = await read_cli("--output", root, "idle-owner", records[0].shell_id)
                    self.assertEqual((code, view), (1, {
                        "schemaVersion": 1, "error": "persistent shell read unavailable",
                    }))
                finally:
                    endpoint_path.write_bytes(original)

                gates[0].sendall(b"x")
                await asyncio.to_thread(workers[0].communicate, timeout=5)
                self.assertEqual(workers[0].returncode, 0)
                code, view = await read_cli("--inventory", root, "idle-owner")
                self.assertEqual(code, 0)
                rows = {row["shellId"]: row for row in view["shells"]}
                self.assertEqual(rows[records[0].shell_id]["state"], "completed")
                self.assertEqual(rows[records[0].shell_id]["exitCode"], 7)
                self.assertGreaterEqual(rows[records[0].shell_id]["duration"], 0)
                self.assertEqual(rows[records[1].shell_id]["state"], "running")
                self.assertEqual(sum(row["state"] == "running" for row in rows.values()), 1)
                code, view = await read_cli("--output", root, "idle-owner", records[0].shell_id)
                self.assertEqual((code, view["output"], view["exitCode"]), (0, "first\n", 7))
                code, view = await read_cli("--inventory", root, "other-owner")
                self.assertEqual((code, view), (0, {"schemaVersion": 1, "shells": []}))
                code, view = await read_cli("--output", root, "other-owner", records[1].shell_id)
                self.assertEqual(code, 1)
                self.assertEqual(view, {"schemaVersion": 1, "error": "persistent shell read unavailable"})
                self.assertFalse((unavailable.directory / "claimed").exists())
                self.assertFalse((unavailable.directory / "output").exists())
                (unavailable.directory / "output").mkdir()
                (unavailable.directory / "result.json").write_text(json.dumps({
                    "schemaVersion": 1, "sessionId": unavailable.session_id, "shellId": unavailable.shell_id,
                    "exitCode": 0, "duration": 0, "outputBytes": 0,
                }))
                code, view = await read_cli("--inventory", root, "idle-owner")
                self.assertEqual(code, 0)
                rows = {row["shellId"]: row for row in view["shells"]}
                self.assertEqual(rows[unavailable.shell_id]["state"], "unavailable")
                (root / "not-a-directory").write_text("invalid owner")
                for args in (("--inventory", root, "not-a-directory"), ("--inventory", ".", "idle-owner")):
                    code, view = await read_cli(*args)
                    self.assertEqual((code, view), (1, {
                        "schemaVersion": 1, "error": "persistent shell read unavailable",
                    }))
            finally:
                for gate in gates:
                    gate.close()
                cleanup = await asyncio.gather(*(close_worker(worker) for worker in workers), return_exceptions=True)
                for outcome in cleanup:
                    if isinstance(outcome, BaseException):
                        raise outcome

    async def test_papi_26_authenticated_stop_isolates_owned_jobs_and_rejects_wrong_selection(self):
        with tempfile.TemporaryDirectory() as tmp, socket.socket() as listener:
            root = Path(tmp) / "shells"
            listener.bind(("127.0.0.1", 0))
            listener.listen()
            listener.settimeout(5)
            records = []
            workers = []
            gates = []

            async def stop_cli(session_id, shell_id):
                response = await asyncio.to_thread(
                    subprocess.run,
                    [sys.executable, "-m", "rlm._persistent_shell", "--stop", str(root), session_id, shell_id],
                    capture_output=True, timeout=10,
                )
                self.assertEqual(response.stderr, b"")
                return response.returncode, json.loads(response.stdout)

            async def assert_live():
                for gate, worker in zip(gates, workers, strict=True):
                    gate.sendall(b"p")
                    self.assertEqual(await asyncio.to_thread(gate.recv, 1), b"p")
                    self.assertIsNone(worker.poll())

            rejected = (1, {"schemaVersion": 1, "error": "persistent shell stop unavailable"})
            try:
                for name in ("first", "second"):
                    toy = (
                        "import os, socket\n"
                        f"print({name!r}, flush=True)\n"
                        f"s = socket.create_connection({listener.getsockname()!r}, timeout=5)\n"
                        "s.settimeout(None)\n"
                        + ("if os.fork() != 0:\n    os.wait()\n    os._exit(0)\n" if name == "first" else "")
                        + "s.sendall(b'r')\n"
                        "while True:\n"
                        "    value = s.recv(1)\n"
                        "    if value != b'p': break\n"
                        "    s.sendall(b'p')\n"
                        "s.close()\nprint('released', flush=True)\nexit(7)\n"
                    )
                    record = prepare(root, "owner", f"exec {shlex.quote(sys.executable)} -c {shlex.quote(toy)}")
                    records.append(record)
                    workers.append(subprocess.Popen(worker_args(record), stdout=subprocess.PIPE, stderr=subprocess.PIPE))
                    gate, _ = await asyncio.to_thread(listener.accept)
                    gates.append(gate)
                    gate.settimeout(5)
                    self.assertEqual(await asyncio.to_thread(gate.recv, 1), b"r")

                unavailable = prepare(root, "owner", "echo must-not-run")
                for session_id, shell_id in (("foreign", records[0].shell_id), ("owner", "missing"),
                                             ("owner", unavailable.shell_id)):
                    self.assertEqual(await stop_cli(session_id, shell_id), rejected)
                    await assert_live()
                self.assertFalse((unavailable.directory / "claimed").exists())
                endpoint_path = records[0].directory / "endpoint.json"
                request_path = records[0].directory / "request.json"
                endpoint_bytes, request_bytes = endpoint_path.read_bytes(), request_path.read_bytes()
                endpoint = json.loads(endpoint_bytes)
                request = json.loads(request_bytes)
                foreign_port = json.loads((records[1].directory / "endpoint.json").read_text())["port"]
                foreign_token = json.loads((records[1].directory / "request.json").read_text())["token"]
                variants = [
                    ({**endpoint, "sessionId": "foreign"}, request),
                    ({**endpoint, "shellId": "foreign"}, request),
                    ({**endpoint, "port": foreign_port}, request),
                    ({**endpoint, "port": foreign_port}, {**request, "token": foreign_token}),
                    (endpoint, {**request, "token": "0" * 64}),
                ]
                try:
                    for changed_endpoint, changed_request in variants:
                        endpoint_path.write_text(json.dumps(changed_endpoint))
                        request_path.write_text(json.dumps(changed_request))
                        self.assertEqual(await stop_cli("owner", records[0].shell_id), rejected)
                        await assert_live()
                finally:
                    endpoint_path.write_bytes(endpoint_bytes)
                    request_path.write_bytes(request_bytes)

                # A valid wait proof cannot authorize stop on the same connection.
                reader, writer = await asyncio.open_connection("127.0.0.1", endpoint["port"])
                try:
                    challenge = b"2" * 64
                    writer.write(challenge + b"\n")
                    await writer.drain()
                    self.assertEqual(await asyncio.wait_for(reader.readline(), 5),
                                     hmac.new(request["token"].encode(), challenge, hashlib.sha256).hexdigest().encode() + b"\n")
                    wait_proof = hmac.new(request["token"].encode(), challenge + b":wait", hashlib.sha256).hexdigest().encode()
                    writer.write(b"stop " + wait_proof + f" owner {records[0].shell_id}\n".encode())
                    await writer.drain()
                    self.assertEqual(await asyncio.wait_for(reader.read(), 5), b"")
                finally:
                    writer.close()
                    await writer.wait_closed()
                await assert_live()

                self.assertEqual(await stop_cli("owner", records[0].shell_id), (0, {
                    "schemaVersion": 1, "sessionId": "owner", "shellId": records[0].shell_id, "stopped": True,
                }))
                await asyncio.to_thread(workers[0].communicate, timeout=5)
                stopped = load_completed(records[0])
                self.assertEqual((stopped.exit_code, stopped.output), (-9, "first\n"))
                self.assertEqual(await asyncio.to_thread(gates[0].recv, 1), b"")
                self.assertEqual(await stop_cli("owner", records[0].shell_id), rejected)
                gates[1].sendall(b"p")
                self.assertEqual(await asyncio.to_thread(gates[1].recv, 1), b"p")
                self.assertIsNone(workers[1].poll())
                self.assertIsNone(load_completed(records[1]))
                gates[1].sendall(b"x")
                await asyncio.to_thread(workers[1].communicate, timeout=5)
                survivor = load_completed(records[1])
                self.assertEqual((survivor.exit_code, survivor.output), (7, "second\nreleased\n"))
                self.assertEqual(await stop_cli("owner", records[1].shell_id), rejected)
            finally:
                for gate in gates:
                    gate.close()
                cleanup = await asyncio.gather(*(close_worker(worker) for worker in workers), return_exceptions=True)
                for outcome in cleanup:
                    if isinstance(outcome, BaseException):
                        raise outcome

    async def test_papi_26_stop_before_launch_gate_release_has_no_effect(self):
        with tempfile.TemporaryDirectory() as tmp:
            record = prepare(Path(tmp), "session", "echo must-not-run")
            worker = subprocess.Popen(worker_args(record) + ["--gated"], stdin=subprocess.PIPE,
                                      stdout=subprocess.PIPE, stderr=subprocess.PIPE)
            try:
                event = json.loads(await asyncio.to_thread(worker.stdout.readline))
                self.assertEqual(event["event"], "started")
                response = await asyncio.to_thread(subprocess.run,
                    [sys.executable, "-m", "rlm._persistent_shell", "--stop", tmp, "session", record.shell_id],
                    capture_output=True, timeout=10)
                self.assertEqual(response.returncode, 1)
                self.assertEqual(json.loads(response.stdout), {
                    "schemaVersion": 1, "error": "persistent shell stop unavailable",
                })
                self.assertIsNone(worker.poll())
                self.assertEqual((record.directory / "output").read_bytes(), b"")
                worker.stdin.close()
                worker.stdin = None
                await asyncio.to_thread(worker.communicate, timeout=5)
                self.assertEqual(worker.returncode, 0)
                self.assertIsNone(load_completed(record))
            finally:
                if worker.stdin is not None:
                    worker.stdin.close()
                    worker.stdin = None
                await close_worker(worker)

    def test_papi_26_output_uses_completion_boundary_when_authentication_races_exit(self):
        with tempfile.TemporaryDirectory() as tmp:
            record = prepare(Path(tmp), "session", "echo must-not-run")
            (record.directory / "output").write_bytes(b"before\nafter\n")

            def publish_completion(selected):
                self.assertEqual(selected, record)
                (record.directory / "result.json").write_text(json.dumps({
                    "schemaVersion": 1, "sessionId": record.session_id, "shellId": record.shell_id,
                    "exitCode": 7, "duration": 1, "outputBytes": len(b"before\n"),
                }))

            with mock.patch("rlm._persistent_shell._authenticate", side_effect=publish_completion):
                self.assertEqual(PersistentShellHandle(record).output(), "before\n")
            self.assertEqual((record.directory / "output").read_bytes(), b"before\nafter\n")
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
