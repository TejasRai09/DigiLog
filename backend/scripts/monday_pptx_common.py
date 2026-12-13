"""
Shared helpers for Monday Review PPT fill.
Missing DigiLog/manual values → empty string (wipe template numbers).
"""
from __future__ import annotations

import re
from pptx.chart.data import CategoryChartData
from pptx.enum.shapes import MSO_SHAPE_TYPE

# Section divider / opener slides — no KPI wipe beyond date banners
DIVIDER_SLIDES = frozenset(
    {1, 9, 29, 30, 31, 43, 44, 46, 47, 48, 57, 60, 63, 80, 81, 90, 95}
)

_NUMERIC_CELL_RE = re.compile(
    r"""^\s*
    [+-]?
    (?:
      \d{1,3}(?:,\d{2,3})+(?:\.\d+)?   # 1,234 or 1,23,456.7
      |\d+(?:\.\d+)?                    # 12 or 12.34
      |\d+\s*%                          # 12%
      |\d+:\d{2}(?::\d{2})?             # 13:50:00
    )
    \s*$""",
    re.VERBOSE,
)


def blank(v) -> str:
    """Display value: null/empty → '' (never leave template digits; never invent)."""
    if v is None or v == "":
        return ""
    return str(v)


def set_run_text(shape, text) -> None:
    text = "" if text is None else str(text)
    if shape.has_text_frame and shape.text_frame.paragraphs:
        p = shape.text_frame.paragraphs[0]
        if p.runs:
            p.runs[0].text = text
            for run in p.runs[1:]:
                run.text = ""
        else:
            p.text = text
        for extra in shape.text_frame.paragraphs[1:]:
            for run in extra.runs:
                run.text = ""
    else:
        try:
            shape.text = text
        except Exception:
            pass


def set_cell(table, r, c, value) -> None:
    try:
        cell = table.cell(r, c)
    except Exception:
        return
    text = blank(value)
    if cell.text_frame.paragraphs:
        p = cell.text_frame.paragraphs[0]
        if p.runs:
            p.runs[0].text = text
            for run in p.runs[1:]:
                run.text = ""
        else:
            p.text = text
        for extra in cell.text_frame.paragraphs[1:]:
            for run in extra.runs:
                run.text = ""
    else:
        cell.text = text


def clear_cell(table, r, c) -> None:
    set_cell(table, r, c, None)


def shape_num(name: str):
    try:
        return int((name or "").split()[-1])
    except Exception:
        return None


def find_charts(slide):
    out = []
    for shape in slide.shapes:
        if shape.shape_type == MSO_SHAPE_TYPE.CHART:
            out.append(shape)
    return out


def is_numeric_cell_text(text: str) -> bool:
    t = (text or "").replace("\xa0", " ").strip()
    if not t:
        return False
    # Skip obvious labels
    if any(ch.isalpha() for ch in t) and "%" not in t and ":" not in t:
        # allow pure percent like already handled; reject "Sugar (LQ)"
        if not _NUMERIC_CELL_RE.match(t.replace("%", "").strip() + ("%" if "%" in t else "")):
            return False
    return bool(_NUMERIC_CELL_RE.match(t))


def clear_numeric_table_cells(slide) -> int:
    """Wipe template sample numbers from tables; keep label text."""
    cleared = 0
    for shape in slide.shapes:
        if not shape.has_table:
            continue
        t = shape.table
        for r in range(len(t.rows)):
            for c in range(len(t.columns)):
                try:
                    txt = t.cell(r, c).text
                except Exception:
                    continue
                if is_numeric_cell_text(txt):
                    clear_cell(t, r, c)
                    cleared += 1
    return cleared


def clear_numeric_text_shapes(slide, min_digits: int = 1) -> int:
    """
    Clear standalone text shapes that are purely numeric (KPI callouts).
    Skips long sentences / titles.
    """
    cleared = 0
    for shape in slide.shapes:
        if not shape.has_text_frame:
            continue
        txt = (shape.text_frame.text or "").replace("\xa0", " ").strip()
        if not txt or len(txt) > 40:
            continue
        if is_numeric_cell_text(txt) or (
            txt.replace(".", "").replace(",", "").replace("%", "").replace(" ", "").isdigit()
            and any(ch.isdigit() for ch in txt)
        ):
            set_run_text(shape, "")
            cleared += 1
            continue
        # Patterns like "1.09" or "92.20%" already covered; also "Last week: 0.87 · till date 0.97"
        if re.search(r"\d", txt) and (
            txt.lower().startswith("last week")
            or txt.lower().startswith("last season")
            or "till date" in txt.lower()
            or "·" in txt
        ):
            set_run_text(shape, "")
            cleared += 1
    return cleared


def safe_replace_column_chart(shape, categories, series_map) -> bool:
    """Replace simple COLUMN/STACKED chart data. Skip LINE charts."""
    chart = shape.chart
    ctype = str(chart.chart_type)
    if "LINE" in ctype:
        return False
    if "STACKED" not in ctype and "COLUMN" not in ctype and "BAR" not in ctype:
        return False
    cd = CategoryChartData()
    cd.categories = list(categories)
    for name, values in series_map.items():
        cd.add_series(name, tuple(float(v) if v is not None else 0.0 for v in values))
    chart.replace_data(cd)
    return True


def update_week_banner(slide, week_label: str | None) -> None:
    if not week_label:
        return
    for shape in slide.shapes:
        if not shape.has_text_frame:
            continue
        t = shape.text_frame.text or ""
        if "to" in t and any(ch.isdigit() for ch in t) and len(t) < 60:
            set_run_text(shape, week_label)
            return
