"""A decoded-cost budget for reading one PDF: how much its streams may decompress to and how many layout objects
(glyphs, lines, rectangles, images) its pages may draw.

The byte and page limits on an upload say nothing about what it decodes to. A 2 KB PDF can hold a compressed page
that draws a million glyphs, and pdfminer builds a Python object for each (over a gigabyte). So while a budget is
active, pdfminer's stream decoding and layout device are counted, and the parse stops with `BudgetExceeded` as soon
as a cap is passed, before the memory is spent. `count_pdfium_chars` does the same check for the RTA path, which
reads the PDF with PDFium (casparser) rather than pdfminer.

A real CAS draws a few thousand glyphs a page (an 11-page CDSL eCAS is under a second of CPU), so the caps leave a
wide margin: ~20x a dense page, and 300 pages of dense text in total. Outside `budget()` nothing is counted.
"""

from __future__ import annotations

import threading
import zlib
from contextlib import contextmanager
from contextvars import ContextVar
from dataclasses import dataclass

MAX_STREAM_BYTES = 64 * 1024 * 1024  # one decoded stream (a page's content, a font, an image)
MAX_DECODED_BYTES = 256 * 1024 * 1024  # every stream decoded while reading one document
MAX_PAGE_OBJECTS = 100_000  # glyphs + paths + images + figures drawn on one page
MAX_DOC_OBJECTS = 4_000_000  # ... on every page read


class BudgetExceeded(Exception):
    """The PDF decodes to more than the budget allows. The message names the cap, never content."""


@dataclass
class _Budget:
    decoded: int = 0
    page_objects: int = 0
    doc_objects: int = 0

    def add_bytes(self, n: int) -> None:
        self.decoded += n
        if n > MAX_STREAM_BYTES or self.decoded > MAX_DECODED_BYTES:
            raise BudgetExceeded("decoded streams")

    def add_object(self) -> None:
        self.page_objects += 1
        self.doc_objects += 1
        if self.page_objects > MAX_PAGE_OBJECTS or self.doc_objects > MAX_DOC_OBJECTS:
            raise BudgetExceeded("layout objects")


_active: ContextVar[_Budget | None] = ContextVar("pdf_budget", default=None)


@contextmanager
def budget():
    """Count (and cap) everything pdfminer decodes and lays out inside this block."""
    _install()
    token = _active.set(_Budget())
    try:
        yield
    finally:
        _active.reset(token)


def exceeded(e: BaseException | None) -> bool:
    """True when e, or an exception it wraps (pdfplumber wraps pdfminer's), is a BudgetExceeded."""
    seen = 0
    while e is not None and seen < 20:
        if isinstance(e, BudgetExceeded):
            return True
        e = e.__cause__ or e.__context__ or next((a for a in getattr(e, "args", ()) if isinstance(a, BaseException)), None)
        seen += 1
    return False


def count_pdfium_chars(doc) -> None:
    """The same object caps for a pypdfium2 document (the RTA path): glyphs per page and in total."""
    total = 0
    for i in range(len(doc)):
        page = doc[i]
        try:
            tp = page.get_textpage()
            try:
                n = tp.count_chars()
            finally:
                tp.close()
        finally:
            page.close()
        total += n
        if n > MAX_PAGE_OBJECTS or total > MAX_DOC_OBJECTS:
            raise BudgetExceeded("layout objects")


# ─── the pdfminer hooks ────────────────────────────────────────────────────────────────────────────────────────

class _BoundedZlib:
    """Stands in for the `zlib` module inside pdfminer.pdftypes: `decompress` stops at the stream cap instead of
    inflating a bomb to the end. Same results and errors as zlib otherwise; unbounded when no budget is active."""

    error = zlib.error

    @staticmethod
    def decompress(data, *args, **kwargs):
        b = _active.get()
        if b is None or args or kwargs:
            return zlib.decompress(data, *args, **kwargs)
        d = zlib.decompressobj()
        out = d.decompress(data, MAX_STREAM_BYTES + 1)
        if len(out) > MAX_STREAM_BYTES:
            raise BudgetExceeded("decoded streams")
        if not d.eof:  # zlib.decompress raises for a truncated stream; pdfminer then tries its fallback
            raise zlib.error("Error -5 while decompressing data: incomplete or truncated stream")
        return out

    @staticmethod
    def decompressobj(*args, **kwargs):
        return _BoundedDecompressobj(zlib.decompressobj(*args, **kwargs))


class _BoundedDecompressobj:
    """pdfminer's fallback for corrupt streams inflates byte by byte; count what it produces."""

    def __init__(self, d):
        self._d, self._n = d, 0

    def decompress(self, data, *args):
        out = self._d.decompress(data, *args)
        self._n += len(out)
        if _active.get() is not None and self._n > MAX_STREAM_BYTES:
            raise BudgetExceeded("decoded streams")
        return out

    def __getattr__(self, name):
        return getattr(self._d, name)


_installed = False
_install_lock = threading.Lock()


def _install() -> None:
    """Hook pdfminer once per process. The hooks only count while a budget is active."""
    with _install_lock:
        if not _installed:
            _hook_pdfminer()


def _hook_pdfminer() -> None:
    global _installed
    from pdfminer import converter, pdftypes

    pdftypes.zlib = _BoundedZlib  # type: ignore[assignment]

    decode = pdftypes.PDFStream.decode

    def counted_decode(self) -> None:
        decode(self)
        b = _active.get()
        if b is not None and self.data is not None:
            b.add_bytes(len(self.data))

    pdftypes.PDFStream.decode = counted_decode  # type: ignore[method-assign]

    analyzer = converter.PDFLayoutAnalyzer
    begin_page = analyzer.begin_page

    def counted_begin_page(self, page, ctm) -> None:
        b = _active.get()
        if b is not None:
            b.page_objects = 0
        begin_page(self, page, ctm)

    analyzer.begin_page = counted_begin_page  # type: ignore[method-assign]

    for name in ("render_char", "paint_path", "render_image", "begin_figure"):
        original = getattr(analyzer, name)

        def counted(self, *args, _original=original, **kwargs):
            b = _active.get()
            if b is not None:
                b.add_object()
            return _original(self, *args, **kwargs)

        setattr(analyzer, name, counted)
    _installed = True
