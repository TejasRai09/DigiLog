"""One-shot generator: create fill_monday_slide_01..95.py. Run from backend/scripts."""
from __future__ import annotations

from pathlib import Path

ROOT = Path(__file__).resolve().parent
DIVIDERS = {9, 29, 30, 31, 43, 44, 46, 47, 48, 57, 60, 63, 80, 81, 90, 95}
# Slide 1 has week banner fill (not a pure no-op)

STUB = '''\
"""Monday Review — slide {n:02d}.{note}"""
from monday_pptx_common import (
    DIVIDER_SLIDES,
    clear_numeric_table_cells,
    clear_numeric_text_shapes,
    update_week_banner,
)


def fill(slide, data):
    update_week_banner(slide, data.get("weekLabel") or "")
    # DigiLog-backed payload for this slide (if any)
    block = data.get("slide{n}") or data.get("slide{n:02d}") or {{}}
    if {n} in DIVIDER_SLIDES and not block:
        return
    # Wipe Zuari sample numbers unless/until specific cells are filled below
    clear_numeric_table_cells(slide)
    clear_numeric_text_shapes(slide)
    # Optional structured fill when extract provides cells: {{"tables":[{{"match":"...","cells":{{"r,c": value}}}}]}}
    for spec in block.get("tables") or []:
        _fill_tables_by_spec(slide, spec)
    for spec in block.get("texts") or []:
        _fill_texts_by_spec(slide, spec)


def _fill_tables_by_spec(slide, spec):
    from monday_pptx_common import set_cell

    match = (spec.get("match") or "").lower()
    cells = spec.get("cells") or {{}}
    for shape in slide.shapes:
        if not shape.has_table:
            continue
        t = shape.table
        header = ""
        try:
            header = t.cell(0, 0).text.lower()
        except Exception:
            pass
        if match and match not in header and match not in (shape.name or "").lower():
            continue
        for key, val in cells.items():
            try:
                r_s, c_s = str(key).split(",")
                set_cell(t, int(r_s), int(c_s), val)
            except Exception:
                continue


def _fill_texts_by_spec(slide, spec):
    from monday_pptx_common import set_run_text, shape_num

    want = spec.get("shapeNum")
    contains = (spec.get("contains") or "").lower()
    val = spec.get("value")
    for shape in slide.shapes:
        if not shape.has_text_frame:
            continue
        if want is not None and shape_num(shape.name or "") != want:
            continue
        if contains and contains not in (shape.text_frame.text or "").lower():
            continue
        if want is None and not contains:
            continue
        set_run_text(shape, "" if val is None else str(val))
'''

SLIDE1 = '''\
"""Monday Review — slide 01 (title / week banner)."""
from monday_pptx_common import update_week_banner


def fill(slide, data):
    update_week_banner(slide, data.get("weekLabel") or "")
'''

# Full implementations for slides 2–10 live in monday_slides_spe.py and are re-exported
WRAPPER = '''\
"""Monday Review — slide {n:02d} (DigiLog-backed)."""
from monday_slides_spe import fill_slide_{n} as fill  # noqa: F401
'''


def main():
    for n in range(1, 96):
        path = ROOT / f"fill_monday_slide_{n:02d}.py"
        if n == 1:
            path.write_text(SLIDE1, encoding="utf-8")
        elif 2 <= n <= 10:
            path.write_text(WRAPPER.format(n=n), encoding="utf-8")
        else:
            note = " (section divider)" if n in DIVIDERS else " (clear template numbers + optional JSON fill)"
            path.write_text(STUB.format(n=n, note=note), encoding="utf-8")
        print("wrote", path.name)
    print("done")


if __name__ == "__main__":
    main()
