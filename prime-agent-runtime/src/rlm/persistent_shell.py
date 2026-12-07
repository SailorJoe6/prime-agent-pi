"""Read-only saved-session shell handle. Worker/network imports remain opt-in."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from .bash import BashResult


@dataclass(frozen=True)
class ShellRecord:
    directory: Path
    session_id: str
    shell_id: str



class PersistentShellHandle:
    """Read-only durable job handle; cancellation detaches the waiter, never signals."""

    def __init__(self, record: ShellRecord) -> None:
        self._record = record
        self.shell_id = record.shell_id

    def poll(self) -> BashResult | None:
        from ._persistent_shell import load_completed

        return load_completed(self._record)

    def output(self) -> str:
        from ._persistent_shell import _authenticate
        from .bash import _BoundedBuffer

        result = self.poll()
        if result is not None:
            return result.output
        _authenticate(self._record)
        result = self.poll()
        if result is not None:
            return result.output
        buffer = _BoundedBuffer()
        try:
            with (self._record.directory / "output").open("rb") as stream:
                # A snapshot boundary, not an unbounded read of an active writer.
                remaining = os.fstat(stream.fileno()).st_size
                while remaining:
                    chunk = stream.read(min(65536, remaining))
                    if not chunk:
                        break
                    buffer.write(chunk)
                    remaining -= len(chunk)
        except OSError as exc:
            raise RuntimeError("persistent shell output is unavailable") from exc
        return buffer.text()

    async def _wait(self) -> BashResult:
        import asyncio
        import hashlib
        import hmac
        import secrets

        from ._persistent_shell import _endpoint

        result = self.poll()
        if result is not None:
            return result
        port, token = _endpoint(self._record)
        writer = None
        try:
            reader, writer = await asyncio.wait_for(asyncio.open_connection("127.0.0.1", port), 5)
            challenge = secrets.token_hex(32).encode()
            writer.write(challenge + b"\n")
            await writer.drain()
            proof = (await asyncio.wait_for(reader.readline(), 5)).strip()
            expected = hmac.new(token.encode(), challenge, hashlib.sha256).hexdigest().encode()
            if not hmac.compare_digest(proof, expected):
                raise ValueError("identity mismatch")
            client_proof = hmac.new(token.encode(), challenge + b":wait", hashlib.sha256).hexdigest().encode()
            writer.write(b"wait " + client_proof + b"\n")
            await writer.drain()
            if await asyncio.wait_for(reader.readline(), 5) != b"waiting\n":
                raise ValueError("wait subscription rejected")
            if await reader.readline() != b"completed\n":
                raise ValueError("worker disconnected")
        except (OSError, ValueError, TimeoutError) as exc:
            result = self.poll()
            if result is None:
                raise RuntimeError("persistent shell live identity is unavailable") from exc
        finally:
            if writer is not None:
                writer.close()
                try:
                    await writer.wait_closed()
                except OSError:
                    pass
        result = self.poll()
        if result is None:
            raise RuntimeError("persistent shell completed result is unavailable")
        return result

    def __await__(self):
        return self._wait().__await__()

