"""Run one untrusted-file parse in a short-lived child process with a memory cap and a wall-clock limit.

A small upload can make a parser build gigabytes (a PDF whose compressed page draws a million glyphs, a workbook
whose one far-away cell makes calamine build a huge cell grid, an encrypted workbook with a huge key-derivation
count). The parsers have their own budgets for the cases we know about; this is the backstop for the rest. A parse
that runs out of memory or time kills only its child, and the caller gets a clean `ChildLimit` (the /parse
functions turn it into a per-file `parse_error`) instead of the whole engine container going out of memory.

Children come from a `forkserver`: one clean, single-threaded process started once (fork + exec) with the parser
libraries already imported, so each parse costs a fork, not an interpreter start, and no thread of the server is
ever forked. The child's address space is capped with RLIMIT_AS on Linux (the engine image). macOS doesn't enforce
RLIMIT_AS, so there the cap is skipped and only the wall-clock limit and the parsers' own budgets apply.

Like any multiprocessing code, a script that calls the parse functions must do it under `if __name__ == "__main__":`
(children import the parent's main module). Run the server as `python -m uvicorn`, so they don't re-run its script.

Settings (environment, optional): ENGINE_PARSE_MEM_MB (memory a parse may add, default half the machine's memory,
at most 2048), ENGINE_PARSE_WALL_S (default 50: under the Worker's 60 s /parse timeout).
"""

from __future__ import annotations

import logging
import multiprocessing
import os
import sys
import threading
from typing import Any, Callable

log = logging.getLogger("engine.isolate")

# Imported once by the fork server, so each child starts with them loaded.
PRELOAD = ["engine.parse", "engine.amc", "python_calamine", "msoffcrypto", "pypdfium2"]
PARSE_WALL_S = float(os.getenv("ENGINE_PARSE_WALL_S") or 50)


class ChildLimit(Exception):
    """The child was stopped or died: reason is `timeout` or `died` (out of memory, or a crash in native code)."""

    def __init__(self, reason: str):
        super().__init__(reason)
        self.reason = reason


def machine_mb() -> int:
    """The memory this machine (or container cgroup) has, in MiB."""
    total = os.sysconf("SC_PAGE_SIZE") * os.sysconf("SC_PHYS_PAGES")
    try:
        with open("/sys/fs/cgroup/memory.max") as f:  # cgroup v2; "max" when unlimited
            v = f.read().strip()
        if v.isdigit():
            total = min(total, int(v))
    except OSError:
        pass
    return total // (1024 * 1024)


def mem_mb() -> int:
    env = os.getenv("ENGINE_PARSE_MEM_MB")
    return int(env) if env and env.isdigit() else min(2048, machine_mb() // 2)


_ctx: Any = None
_ctx_lock = threading.Lock()


def _context():
    global _ctx
    with _ctx_lock:
        if _ctx is None:
            if "forkserver" in multiprocessing.get_all_start_methods():
                ctx = multiprocessing.get_context("forkserver")
                ctx.set_forkserver_preload(PRELOAD)
            else:  # pragma: no cover (Windows)
                ctx = multiprocessing.get_context("spawn")
            _ctx = ctx
        return _ctx


def warm() -> None:
    """Start the fork server now (the first parse would otherwise wait for its imports)."""
    ctx = _context()
    if ctx.get_start_method() == "forkserver":
        from multiprocessing import forkserver

        forkserver.ensure_running()


def _limit(mem_bytes: int, cpu_s: int) -> None:
    import resource

    limits = [(resource.RLIMIT_CORE, 0), (resource.RLIMIT_CPU, cpu_s)]
    if sys.platform.startswith("linux"):  # macOS ignores RLIMIT_AS; setting it there can only break things
        try:
            with open("/proc/self/statm") as f:
                base = int(f.read().split()[0]) * os.sysconf("SC_PAGE_SIZE")  # what the child has mapped already
        except (OSError, ValueError, IndexError):
            base = 0
        limits.append((resource.RLIMIT_AS, base + mem_bytes))
    for res, value in limits:
        try:
            _, hard = resource.getrlimit(res)
            value = value if hard == resource.RLIM_INFINITY else min(value, hard)
            resource.setrlimit(res, (value, value))
        except (ValueError, OSError):
            pass


def _child(conn, mem_bytes: int, cpu_s: int, fn: Callable, args: tuple) -> None:
    _limit(mem_bytes, cpu_s)
    try:
        out = ("ok", fn(*args))
    except BaseException as e:  # noqa: BLE001 (sent to the parent and raised there)
        out = ("raise", e)
    del args
    try:
        conn.send(out)
    except BaseException as e:  # an unpicklable result or exception, or no memory left to pickle it
        try:
            conn.send(("raise", RuntimeError(f"child result not sent: {type(e).__name__}")))
        except BaseException:
            pass
    finally:
        conn.close()


def run(fn: Callable, *args, wall_s: float | None = None, mem: int | None = None):
    """fn(*args) in a child process; its return value, or the exception it raised. Raises ChildLimit.

    fn must be a module-level function; args and the result are pickled across.
    """
    wall = PARSE_WALL_S if wall_s is None else wall_s
    mem_bytes = (mem_mb() if mem is None else mem) * 1024 * 1024
    ctx = _context()
    recv, send = ctx.Pipe(duplex=False)
    p = ctx.Process(target=_child, args=(send, mem_bytes, int(wall) + 5, fn, args), daemon=True)
    try:
        p.start()
    finally:
        send.close()  # the child has its own copy; ours must close so a dead child reads as EOF
    try:
        if not recv.poll(wall):
            log.warning("parse child timed out after %.0f s", wall)
            raise ChildLimit("timeout")
        try:
            status, value = recv.recv()
        except (EOFError, OSError):  # killed (RLIMIT_AS makes native code abort) or crashed
            p.join(5)
            log.warning("parse child died: exit code %s", p.exitcode)
            raise ChildLimit("died") from None
    finally:
        if p.is_alive():
            p.kill()
        p.join(5)
        recv.close()
    if status == "raise":
        raise value
    return value
