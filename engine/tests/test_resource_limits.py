"""Bounded cost for crafted uploads (security audit F-01, F-02, F-03, NV-01). Synthetic files built here only.

- F-01: a tradebook with 100,000 buys of one share builds in about a second (the lot split was quadratic).
- F-02: a tiny PDF whose pages draw (or decompress to) far more than any statement is refused as `too_large`.
- F-03: a tiny workbook whose one far-away cell spans a huge grid is refused before calamine's grid becomes Python.
- NV-01: an encrypted workbook asking for more key-derivation rounds than Excel uses is refused before any try.
- isolate.py: a parse that crashes, hangs or runs out of memory fails alone, in its child process.
"""

from __future__ import annotations

import io
import os
import sys
import time
import zipfile
import zlib
from datetime import date

import pytest

from engine import isolate, server
from engine.amc import excel
from engine.parse import _isolated, parse_broker, parse_pdf, parse_trades
from engine.parsers import cdsl, parse_statement, pdf_budget, tradebook
from engine.parsers.tradebook import TradebookError, parse_tradebook
from tests.test_tradebook import PAN, csv_bytes, groww_rows, xlsx

CDSL_TEXT = "CONSOLIDATED ACCOUNT STATEMENT CAS ID: SYN0001 CENTRAL DEPOSITORY SERVICES LIMITED"
CAMS_TEXT = "CAMS COMPUTER AGE MANAGEMENT SERVICES CONSOLIDATED ACCOUNT STATEMENT"


# ─── synthetic files ───────────────────────────────────────────────────────────────────────────────────────────

def text_page(first: str | None = None, lines: int = 40) -> bytes:
    body = ["BT /F1 7 Tf 20 820 Td 9 TL"]
    for i in range(lines):
        body.append(f"({first if (first and i == 0) else f'LINE {i:03d} SYNTHETIC TEXT 12345.67'}) '")
    return "\n".join(body + ["ET"]).encode()


def glyph_page(glyphs: int) -> bytes:
    """`glyphs` characters in runs of 10,000 (PDFium keeps at most 32,767 of one string): a few hundred bytes."""
    runs = [b"(" + b"B" * min(10_000, glyphs - i) + b") Tj" for i in range(0, glyphs, 10_000)]
    return b"BT /F1 1 Tf 5 780 Td " + b" ".join(runs) + b" ET"


def make_pdf(pages: list[bytes]) -> bytes:
    """A minimal PDF, each page's content stream FlateDecode-compressed, Helvetica as the font."""
    objs: list[bytes | None] = [b"<< /Type /Catalog /Pages 2 0 R >>", None,
                                b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"]
    kids = []
    for content in pages:
        raw = zlib.compress(content, 9)
        objs.append(b"<< /Length %d /Filter /FlateDecode >>\nstream\n" % len(raw) + raw + b"\nendstream")
        objs.append(b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> "
                    b"/Contents %d 0 R >>" % len(objs))
        kids.append(len(objs))
    objs[1] = b"<< /Type /Pages /Kids [" + b" ".join(b"%d 0 R" % k for k in kids) + b"] /Count %d >>" % len(kids)
    out = io.BytesIO()
    out.write(b"%PDF-1.7\n")
    offsets = []
    for i, o in enumerate(objs, 1):
        offsets.append(out.tell())
        out.write(b"%d 0 obj\n" % i + o + b"\nendobj\n")
    xref = out.tell()
    out.write(b"xref\n0 %d\n0000000000 65535 f \n" % (len(objs) + 1))
    for o in offsets:
        out.write(b"%010d 00000 n \n" % o)
    out.write(b"trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (len(objs) + 1, xref))
    return out.getvalue()


def sparse_xlsx(sheet_xml: str, extra_sheet: str | None = None) -> bytes:
    """A hand-written xlsx: one sheet with the given <sheetData> body (and optionally a second, normal one)."""
    names = ["S"] + (["T"] if extra_sheet is not None else [])
    z = io.BytesIO()
    with zipfile.ZipFile(z, "w", zipfile.ZIP_DEFLATED) as f:
        f.writestr("[Content_Types].xml",
                   '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
                   '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
                   '<Default Extension="xml" ContentType="application/xml"/>'
                   '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
                   + "".join(f'<Override PartName="/xl/worksheets/sheet{i}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
                             for i in range(1, len(names) + 1)) + "</Types>")
        f.writestr("_rels/.rels",
                   '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
                   '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>')
        f.writestr("xl/workbook.xml",
                   '<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" '
                   'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'
                   + "".join(f'<sheet name="{n}" sheetId="{i}" r:id="rId{i}"/>' for i, n in enumerate(names, 1)) + "</sheets></workbook>")
        f.writestr("xl/_rels/workbook.xml.rels",
                   '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
                   + "".join(f'<Relationship Id="rId{i}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet{i}.xml"/>'
                             for i in range(1, len(names) + 1)) + "</Relationships>")
        for i, body in enumerate([sheet_xml] + ([extra_sheet] if extra_sheet is not None else []), 1):
            f.writestr(f"xl/worksheets/sheet{i}.xml",
                       '<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
                       f"<sheetData>{body}</sheetData></worksheet>")
    return z.getvalue()


def cell(ref: str | None, text: str, row: int | None = None) -> str:
    """A row holding one inline-string cell, written with single quotes (as an attacker might)."""
    r = f" r='{row}'" if row else ""
    c = f" r='{ref}'" if ref else ""
    return f"<row{r}><c{c} t='inlineStr'><is><t>{text}</t></is></c></row>"


ZERODHA_HEADER = "".join(cell(f"{col}1", h) for col, h in zip("ABCDEF", ["symbol", "isin", "trade date", "trade type", "quantity", "price"]))


def encrypt(data: bytes, password: str, spin: int) -> bytes:
    from msoffcrypto.method.ecma376_agile import ECMA376Agile

    return ECMA376Agile.encrypt(password, io.BytesIO(data), spin_count=spin)


# ─── F-01: linear lot split ────────────────────────────────────────────────────────────────────────────────────

def test_a_100k_trade_single_share_tradebook_builds_in_seconds():
    n = tradebook.MAX_ROWS - 1  # the most one file can hold (the header is a row)
    rows = [["symbol", "isin", "trade date", "trade type", "quantity", "price", "trade id"]]
    rows += [["SYN", "INE000S09XY1", "2020-01-01" if i < n // 2 else "2026-11-02", "buy", 1, 100 + i / 10000, i + 1]
             for i in range(n)]
    tb = parse_tradebook(csv_bytes(rows))
    assert len(tb["trades"]) == n
    t0 = time.perf_counter()
    snap, _ = server._build([], {"market_date": "2026-12-02"}, date(2026, 12, 3), False, [],
                            [{"member_id": "m1", "broker": tb["broker"], "trades": tb["trades"]}], [], [],
                            [{"member_id": "m1", "name": None}])
    took = time.perf_counter() - t0
    assert took < 20, f"build took {took:.1f} s"  # ~1 s; the quadratic split took over 100 s at 40,000 trades
    assert snap["holdings"]


# ─── F-02: PDF decoded-cost budget ─────────────────────────────────────────────────────────────────────────────

def test_a_normal_text_statement_is_within_the_budget():
    pdf = make_pdf([text_page(CDSL_TEXT)] + [text_page() for _ in range(5)])
    r = parse_pdf(pdf, "")
    assert r["ok"] and r["kind"] == "CDSL"


def test_a_tiny_pdf_drawing_a_huge_page_is_too_large():
    # pages 1-3 look like a CDSL statement (all the type check reads); page 4 draws 120,000 glyphs from ~200 bytes
    pdf = make_pdf([text_page(CDSL_TEXT), text_page(), text_page(), glyph_page(pdf_budget.MAX_PAGE_OBJECTS + 20_000)])
    assert len(pdf) < 4000
    r = parse_pdf(pdf, "", "CDSL")
    assert not r["ok"] and r["code"] == "too_large"
    assert "B" * 10 not in r["message"]


def test_the_rta_path_counts_glyphs_too():
    pdf = make_pdf([text_page(CAMS_TEXT), text_page(), glyph_page(pdf_budget.MAX_PAGE_OBJECTS + 20_000)])
    r = parse_pdf(pdf, "", "RTA")
    assert not r["ok"] and r["code"] == "too_large"


def test_a_flate_bomb_stops_at_the_stream_cap():
    # 80 MB of spaces compresses to ~80 KB; inflating stops at the 64 MB stream cap
    bomb = b"BT /F1 7 Tf 20 800 Td (x) Tj ET\n" + b" " * (pdf_budget.MAX_STREAM_BYTES + 16 * 1024 * 1024)
    pdf = make_pdf([text_page(CDSL_TEXT), text_page(), bomb])
    assert len(pdf) < 200_000
    r = parse_pdf(pdf, "")
    assert not r["ok"] and r["code"] == "too_large"


def test_pdf_caps_per_page_across_pages_and_on_decoded_bytes(monkeypatch):
    pdf = make_pdf([text_page(CDSL_TEXT)] + [text_page() for _ in range(5)])
    assert parse_statement(pdf, "")["statement_type"] == "CDSL_CAS"  # in this process, default caps
    monkeypatch.setattr(pdf_budget, "MAX_DOC_OBJECTS", 3 * 1200)  # each page draws ~1,200 glyphs
    with pytest.raises(cdsl.CASParseError) as e:
        cdsl.parse_cdsl_cas(pdf, "")
    assert e.value.code == "too_large"
    monkeypatch.setattr(pdf_budget, "MAX_DOC_OBJECTS", 4_000_000)
    monkeypatch.setattr(pdf_budget, "MAX_PAGE_OBJECTS", 500)
    with pytest.raises(cdsl.CASParseError) as e:
        parse_statement(pdf, "")  # the type check reads pages 1-2 under the same budget
    assert e.value.code == "too_large"
    monkeypatch.setattr(pdf_budget, "MAX_PAGE_OBJECTS", 100_000)
    monkeypatch.setattr(pdf_budget, "MAX_DECODED_BYTES", 2000)
    with pytest.raises(cdsl.CASParseError) as e:
        cdsl.parse_cdsl_cas(pdf, "")
    assert e.value.code == "too_large"


def test_bounded_zlib_matches_zlib_and_counts_only_inside_a_budget(monkeypatch):
    z = pdf_budget._BoundedZlib
    data = zlib.compress(b"abc" * 1000)
    with pdf_budget.budget():
        assert z.decompress(data) == zlib.decompress(data)
        assert z.decompress(data + b"trailing") == zlib.decompress(data + b"trailing")
        with pytest.raises(zlib.error):
            z.decompress(data[:-6])  # truncated, as zlib.decompress raises (pdfminer then tries its fallback)
        monkeypatch.setattr(pdf_budget, "MAX_STREAM_BYTES", 100)
        with pytest.raises(pdf_budget.BudgetExceeded):
            z.decompress(data)
    assert z.decompress(data) == b"abc" * 1000  # no budget active: unbounded, like zlib


# ─── F-03: workbook grid size ──────────────────────────────────────────────────────────────────────────────────

def test_a_far_away_column_is_refused_without_building_the_grid():
    data = sparse_xlsx(ZERODHA_HEADER + cell("XFD2", "y"))  # column 16,384
    assert len(data) < 3000
    for r in (parse_trades(data, ""), parse_broker(data, [])):
        assert not r["ok"] and r["code"] == "parse_error"


def test_a_far_away_row_is_refused():
    data = sparse_xlsx(ZERODHA_HEADER + cell("CV60000", "y"))  # 60,000 rows x 100 columns: over 5 million cells
    r = parse_broker(data, [])
    assert not r["ok"] and r["code"] == "parse_error"


def test_grid_caps_count_cells_however_they_are_addressed(monkeypatch):
    monkeypatch.setattr(tradebook, "MAX_CELLS", 10_000)
    for far in (cell("CV2000", "y"),  # single-quoted reference
                cell(None, "y", row=2000) + cell(None, "z")):  # a row number with no cell reference
        with pytest.raises(TradebookError) as e:
            tradebook.read_sheets(sparse_xlsx(ZERODHA_HEADER + far))
        assert e.value.code == "parse_error"
    # a normal workbook under the same small cap still reads, rows unchanged
    rows = [["symbol", "isin", "trade date", "trade type", "quantity", "price"],
            ["INFY", "INE009A01021", "2023-04-03", "buy", 10, 1400.5]]
    assert tradebook.read_sheets(xlsx(rows)) == [[[*r] for r in rows]]


def test_amc_reader_skips_an_oversized_sheet_and_keeps_the_rest():
    data = sparse_xlsx(cell("A1", "x") + cell("XFD2", "y"), extra_sheet=cell("A1", "Portfolio") + cell("B2", "12"))
    sheets = excel.read_sheets(data, "synth.xlsx")
    assert [s.name for s in sheets] == ["T"]


# ─── NV-01: encrypted workbooks ────────────────────────────────────────────────────────────────────────────────

def test_an_encrypted_workbook_with_a_huge_spin_count_is_refused_before_any_try():
    import msoffcrypto

    enc = encrypt(xlsx(groww_rows()), PAN, spin=tradebook.MAX_SPIN * 2)
    assert tradebook.spin_count(msoffcrypto.OfficeFile(io.BytesIO(enc))) == tradebook.MAX_SPIN * 2
    t0 = time.perf_counter()
    with pytest.raises(TradebookError) as e:
        tradebook.read_sheets(enc, [PAN])  # even the right password isn't tried
    assert e.value.code == "parse_error"
    assert time.perf_counter() - t0 < 1
    r = parse_broker(enc, [PAN, "WRONG1234X"])
    assert not r["ok"] and r["code"] == "parse_error"


def test_excels_own_spin_count_still_opens_and_total_tries_are_capped(monkeypatch):
    enc = encrypt(xlsx(groww_rows()), PAN, spin=tradebook.MAX_SPIN)
    assert parse_broker(enc, ["WRONG1234X", PAN])["ok"]
    monkeypatch.setattr(tradebook, "MAX_SPIN_WORK", tradebook.MAX_SPIN)  # room for one try only
    with pytest.raises(TradebookError) as e:
        tradebook.read_sheets(enc, ["WRONG1234X", PAN])
    assert e.value.code == "wrong_password"
    assert tradebook.read_sheets(enc, [PAN, "WRONG1234X"])


# ─── isolate.py: the parse child ───────────────────────────────────────────────────────────────────────────────

def _raise_tradebook_error():
    raise TradebookError("wrong_password", "This file is password-protected")


def _sleep():
    time.sleep(30)


def _exit_hard():
    os._exit(3)


def _allocate(mb: int) -> int:
    return len(bytearray(mb * 1024 * 1024))


def test_child_returns_values_and_raises_parser_errors_with_their_codes():
    assert isolate.run(_allocate, 1) == 1024 * 1024
    with pytest.raises(TradebookError) as e:
        isolate.run(_raise_tradebook_error)
    assert e.value.code == "wrong_password"


def test_a_child_that_hangs_or_dies_is_a_clean_parse_error():
    t0 = time.perf_counter()
    with pytest.raises(isolate.ChildLimit) as e:
        isolate.run(_sleep, wall_s=1)
    assert e.value.reason == "timeout" and time.perf_counter() - t0 < 10
    with pytest.raises(isolate.ChildLimit) as e:
        isolate.run(_exit_hard)
    assert e.value.reason == "died"
    r = _isolated(_exit_hard, "Could not read this file")
    assert r == {"ok": False, "code": "parse_error", "message": "Could not read this file", "metrics": r["metrics"]}


@pytest.mark.skipif(not sys.platform.startswith("linux"), reason="RLIMIT_AS is only enforced on Linux")
def test_the_child_memory_cap_holds_on_linux():
    with pytest.raises((MemoryError, isolate.ChildLimit)):
        isolate.run(_allocate, 1024, mem=256)
    assert isolate.run(_allocate, 64, mem=256) == 64 * 1024 * 1024
