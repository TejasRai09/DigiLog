"""
Fill Monday Review template slides 1–10 with DigiLog JSON payload.
Preserves Zuari design; writes N/A where values are missing.
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

from pptx import Presentation
from pptx.chart.data import CategoryChartData
from pptx.enum.shapes import MSO_SHAPE_TYPE


KEEP_COUNT = 10


def na(v):
    if v is None or v == "":
        return "N/A"
    return str(v)


def set_run_text(shape, text):
    text = str(text)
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
        shape.text = text


def set_cell(table, r, c, value):
    try:
        cell = table.cell(r, c)
    except Exception:
        return
    text = na(value)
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


def find_charts(slide):
    out = []
    for shape in slide.shapes:
        if shape.shape_type == MSO_SHAPE_TYPE.CHART:
            out.append(shape)
    return out


def shape_num(name: str):
    try:
        return int((name or "").split()[-1])
    except Exception:
        return None


def fill_slide1(slide, data):
    label = data.get("weekLabel") or "N/A"
    for shape in slide.shapes:
        if not shape.has_text_frame:
            continue
        t = shape.text_frame.text
        if "to" in t and any(ch.isdigit() for ch in t):
            set_run_text(shape, label)
            return


def fill_slide2(slide, data):
    """Budget/actual tables — DigiLog often has no budget; fill Actuals when present else N/A."""
    prod = data.get("slide2", {}).get("production") or {}
    sales = data.get("slide2", {}).get("sales") or {}
    tables = [s.table for s in slide.shapes if s.has_table]
    for table in tables:
        header = table.cell(0, 0).text.lower()
        src = sales if "sales" in header else prod if "production" in header else None
        if not src:
            continue
        mapping = [
            (3, "sugar"),
            (4, "power"),
            (5, "ethanol"),
        ]
        for row_i, key in mapping:
            row = src.get(key) or {}
            set_cell(table, row_i, 1, row.get("cmBudget"))
            set_cell(table, row_i, 2, row.get("cmActual"))
            set_cell(table, row_i, 3, row.get("lmBudget"))
            set_cell(table, row_i, 4, row.get("lmActual"))
            set_cell(table, row_i, 5, row.get("ytdBudget"))
            set_cell(table, row_i, 6, row.get("ytdActual"))


def fill_slide3(slide, data):
    grid = data.get("slide3", {}).get("grid") or []
    by_id = {r["id"]: r for r in grid}
    prod_order = [
        "crush",
        "recovery",
        "cane_syrup",
        "sugar",
        "ethanol",
        "power_gen",
        "power_export",
        "cane_payment",
    ]
    cap_order = [
        "season_days",
        "milling_puf",
        "bagging",
        "power_puf",
        "distillery_puf",
        "bagasse_pol",
        "bagasse_moisture",
    ]
    tables = [s.table for s in slide.shapes if s.has_table]
    for table in tables:
        header0 = table.cell(0, 0).text.lower()
        if "production" in header0:
            order = prod_order
        elif "capacity" in header0:
            order = cap_order
        else:
            continue
        for i, kid in enumerate(order, start=1):
            if i >= len(table.rows):
                break
            row = by_id.get(kid) or {}
            set_cell(table, i, 1, row.get("cw"))
            set_cell(table, i, 2, row.get("lw"))
            set_cell(table, i, 3, row.get("td"))


def fill_slide4(slide, data):
    s4 = data.get("slide4") or {}
    totals = s4.get("totals") or {}
    components = s4.get("components") or {}

    for shape in slide.shapes:
        if not shape.has_table:
            continue
        t = shape.table
        if len(t.rows) == 2 and len(t.columns) == 3:
            set_cell(t, 1, 0, totals.get("cw"))
            set_cell(t, 1, 1, totals.get("lw"))
            set_cell(t, 1, 2, totals.get("td"))

    charts = find_charts(slide)
    # Skip dual-axis / LINE charts — replace_data corrupts them.
    for shape in charts:
        chart = shape.chart
        ctype = str(chart.chart_type)
        if "LINE" in ctype:
            continue
        if "STACKED" in ctype or "COLUMN" in ctype:
            cd = CategoryChartData()
            cd.categories = ["This Week", "Last Week", "Till Date"]

            def trio(key):
                c = components.get(key) or {}
                return (
                    float(c["cw"]) if c.get("cw") is not None else 0.0,
                    float(c["lw"]) if c.get("lw") is not None else 0.0,
                    float(c["td"]) if c.get("td") is not None else 0.0,
                )

            cd.add_series("POL IN BAGASSE", trio("bagasse"))
            cd.add_series("POL IN F CAKE", trio("fCake"))
            cd.add_series("POL IN F MOL", trio("fMol"))
            cd.add_series("UNKNOWN", trio("unknown"))
            chart.replace_data(cd)


def fill_slide5(slide, data):
    s5 = data.get("slide5") or {}
    tw = s5.get("thisWeek") or {}
    lw = s5.get("lastWeek") or {}
    rows = [
        (2, "polInCane"),
        (3, "polInMixedJuice"),
        (4, "polInBagasse"),
        (5, "polInFinalMolasses"),
        (6, "polInFilterCake"),
        (7, "undeterminedLoss"),
        (8, "polInSugar"),
    ]
    for shape in slide.shapes:
        if not shape.has_table:
            continue
        t = shape.table
        if len(t.rows) < 9:
            continue
        for r, key in rows:
            set_cell(t, r, 1, tw.get(key))
            set_cell(t, r, 3, lw.get(key))

    flow_tw = s5.get("flowThisWeek") or {}
    flow_lw = s5.get("flowLastWeek") or {}
    for shape in slide.shapes:
        if not shape.has_text_frame:
            continue
        name = shape.name or ""
        if "Rounded Corners" not in name:
            continue
        n = shape_num(name)
        if n is None:
            continue
        src = flow_tw if 47 <= n <= 54 else flow_lw if 68 <= n <= 75 else None
        if not src:
            continue
        key = {
            47: "polInCane",
            48: "bagasse",
            49: "mixJuice",
            50: "clearJuice",
            51: "fCake",
            52: "sugar",
            53: "molasses",
            54: "unLoss",
            68: "polInCane",
            69: "bagasse",
            70: "mixJuice",
            71: "clearJuice",
            72: "fCake",
            73: "sugar",
            74: "molasses",
            75: "unLoss",
        }.get(n)
        if not key:
            continue
        set_run_text(shape, src.get(key) or "N/A")


def fill_slide6(slide, data):
    """% of pol in cane — table only (LINE chart skipped to avoid PPT repair)."""
    s6 = data.get("slide6") or {}
    tw = s6.get("thisWeek") or {}
    lw = s6.get("lastWeek") or {}
    order = [
        (2, "polInCane"),
        (3, "mixJuice"),
        (4, "bagasse"),
        (5, "clearJuice"),
        (6, "pressMud"),
        (7, "finalMolasses"),
        (8, "undetermined"),
        (9, "sugar"),
    ]
    for shape in slide.shapes:
        if not shape.has_table:
            continue
        t = shape.table
        if len(t.rows) < 10:
            continue
        for r, key in order:
            set_cell(t, r, 1, tw.get(key))
            set_cell(t, r, 3, lw.get(key))


def fill_slide7(slide, data):
    """% cane — table only (LINE chart skipped)."""
    s7 = data.get("slide7") or {}
    tw = s7.get("thisWeek") or {}
    lw = s7.get("lastWeek") or {}
    order = [
        (1, "polInCane"),
        (2, "mixJuice"),
        (3, "bagasse"),
        (4, "pressMud"),
        (5, "finalMolasses"),
        (6, "undetermined"),
        (7, "sugar"),
    ]
    for shape in slide.shapes:
        if not shape.has_table:
            continue
        t = shape.table
        if len(t.rows) < 8:
            continue
        for r, key in order:
            set_cell(t, r, 1, tw.get(key))
            set_cell(t, r, 3, lw.get(key))


def fill_slide8(slide, data):
    s8 = data.get("slide8") or {}
    aira = s8.get("aira") or {}
    title = s8.get("title")
    if title:
        for shape in slide.shapes:
            if not shape.has_text_frame:
                continue
            txt = shape.text_frame.text or ""
            if "Pol Balance Comparison" in txt or "Nearby" in txt:
                set_run_text(shape, title)
                break

    row_keys = [
        (1, "polInCane"),
        (2, "polInMixedJuice"),
        (3, "polInBagasse"),
        (4, "polInFilterCake"),
        (5, "polInFinalMolasses"),
        (6, "undeterminedLoss"),
        (7, "totalLoss"),
        (8, "recovery"),
    ]
    for shape in slide.shapes:
        if not shape.has_table:
            continue
        t = shape.table
        if len(t.rows) < 9 or len(t.columns) < 6:
            continue
        # cols: 0 label, 1 unit, 2 Aira, 3 Gola, 4 Kumbhi, 5 Hargaon
        for r, key in row_keys:
            set_cell(t, r, 2, aira.get(key))
            set_cell(t, r, 3, None)  # Gola — not in DigiLog
            set_cell(t, r, 4, None)  # Kumbhi
            set_cell(t, r, 5, None)  # Hargaon


def fill_slide9(slide, data):
    """Section divider (CANE) — no DigiLog fields."""
    return


def fill_slide10(slide, data):
    s10 = data.get("slide10") or {}
    by_num = {}
    for shape in slide.shapes:
        if not shape.has_text_frame:
            continue
        n = shape_num(shape.name or "")
        if n is not None:
            by_num.setdefault(n, []).append(shape)

    def set_num(n, value):
        for shape in by_num.get(n, []):
            set_run_text(shape, na(value))

    # Period banner — any text containing SCORECARD
    banner = s10.get("periodBanner")
    if banner:
        for shape in slide.shapes:
            if shape.has_text_frame and "SCORECARD" in (shape.text_frame.text or "").upper():
                set_run_text(shape, banner)

    # Big values + sublines (shape numbers from template inspect)
    cards = [
        (4, 5, s10.get("dailyIndent") or {}),
        (10, 11, s10.get("dailyCrush") or {}),
        (16, 17, s10.get("maturity") or {}),
        (22, 23, s10.get("polInCaneDay") or {}),
        (28, 29, s10.get("holdCentre") or {}),
        (34, 35, s10.get("gateYard") or {}),
        (40, 41, s10.get("centreYard") or {}),
    ]
    for value_n, sub_n, card in cards:
        set_num(value_n, card.get("value"))
        if card.get("sub") is not None:
            set_num(sub_n, card.get("sub"))

    field = s10.get("fieldBrix") or {}
    set_num(46, field.get("value"))


def delete_slides_after(prs, keep_count=KEEP_COUNT):
    """Remove slides keep_count+1 … end so output only has slides 1..keep_count."""
    sld_id_lst = prs.slides._sldIdLst
    while len(sld_id_lst) > keep_count:
        sld_id = sld_id_lst[len(sld_id_lst) - 1]
        rId = sld_id.get("{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id")
        if rId:
            try:
                prs.part.drop_rel(rId)
            except Exception:
                pass
        sld_id_lst.remove(sld_id)


def main():
    if len(sys.argv) < 4:
        print("Usage: fill_monday_review_slides.py <template.pptx> <data.json> <out.pptx>")
        sys.exit(2)
    template = Path(sys.argv[1])
    data_path = Path(sys.argv[2])
    out_path = Path(sys.argv[3])
    data = json.loads(data_path.read_text(encoding="utf-8"))

    prs = Presentation(str(template))
    fillers = {
        1: fill_slide1,
        2: fill_slide2,
        3: fill_slide3,
        4: fill_slide4,
        5: fill_slide5,
        6: fill_slide6,
        7: fill_slide7,
        8: fill_slide8,
        9: fill_slide9,
        10: fill_slide10,
    }
    for idx, slide in enumerate(prs.slides, start=1):
        if idx > KEEP_COUNT:
            break
        fn = fillers.get(idx)
        if fn:
            fn(slide, data)

    before = len(prs.slides)
    delete_slides_after(prs, keep_count=KEEP_COUNT)
    after = len(prs.slides)
    print(f"Kept slides 1–{KEEP_COUNT}; removed {before - after} unused slides (was {before})")

    out_path.parent.mkdir(parents=True, exist_ok=True)
    prs.save(str(out_path))
    print("Wrote", out_path)


if __name__ == "__main__":
    main()
