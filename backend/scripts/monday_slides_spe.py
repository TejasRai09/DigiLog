"""DigiLog-backed fillers for Monday Review slides 2–10. Null → empty (wipe template)."""
from __future__ import annotations

from monday_pptx_common import (
    blank,
    find_charts,
    safe_replace_column_chart,
    set_cell,
    set_run_text,
    shape_num,
)


def fill_slide_2(slide, data):
    prod = data.get("slide2", {}).get("production") or {}
    sales = data.get("slide2", {}).get("sales") or {}
    tables = [s.table for s in slide.shapes if s.has_table]
    for table in tables:
        header = table.cell(0, 0).text.lower()
        src = sales if "sales" in header else prod if "production" in header else None
        if not src:
            continue
        for row_i, key in ((3, "sugar"), (4, "power"), (5, "ethanol")):
            row = src.get(key) or {}
            set_cell(table, row_i, 1, row.get("cmBudget"))
            set_cell(table, row_i, 2, row.get("cmActual"))
            set_cell(table, row_i, 3, row.get("lmBudget"))
            set_cell(table, row_i, 4, row.get("lmActual"))
            set_cell(table, row_i, 5, row.get("ytdBudget"))
            set_cell(table, row_i, 6, row.get("ytdActual"))


def fill_slide_3(slide, data):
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
    for shape in slide.shapes:
        if not shape.has_table:
            continue
        table = shape.table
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


def fill_slide_4(slide, data):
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

    def trio(key):
        c = components.get(key) or {}
        return (c.get("cw"), c.get("lw"), c.get("td"))

    for shape in find_charts(slide):
        safe_replace_column_chart(
            shape,
            ["This Week", "Last Week", "Till Date"],
            {
                "POL IN BAGASSE": trio("bagasse"),
                "POL IN F CAKE": trio("fCake"),
                "POL IN F MOL": trio("fMol"),
                "UNKNOWN": trio("unknown"),
            },
        )


def fill_slide_5(slide, data):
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
    key_by = {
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
    }
    for shape in slide.shapes:
        if not shape.has_text_frame:
            continue
        if "Rounded Corners" not in (shape.name or ""):
            continue
        n = shape_num(shape.name or "")
        if n is None:
            continue
        src = flow_tw if 47 <= n <= 54 else flow_lw if 68 <= n <= 75 else None
        if not src:
            continue
        key = key_by.get(n)
        if not key:
            continue
        set_run_text(shape, blank(src.get(key)))


def fill_slide_6(slide, data):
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


def fill_slide_7(slide, data):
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


def fill_slide_8(slide, data):
    s8 = data.get("slide8") or {}
    aira = s8.get("aira") or {}
    peers = {
        3: s8.get("gola"),
        4: s8.get("kumbhi"),
        5: s8.get("hargaon"),
    }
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
        for r, key in row_keys:
            set_cell(t, r, 2, aira.get(key))
            for col, peer in peers.items():
                src = peer or {}
                set_cell(t, r, col, src.get(key) if isinstance(src, dict) else None)


def fill_slide_9(slide, data):
    return


def fill_slide_10(slide, data):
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
            set_run_text(shape, blank(value))

    banner = s10.get("periodBanner")
    if banner:
        for shape in slide.shapes:
            if shape.has_text_frame and "SCORECARD" in (shape.text_frame.text or "").upper():
                set_run_text(shape, banner)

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
        set_num(sub_n, card.get("sub"))

    field = s10.get("fieldBrix") or {}
    set_num(46, field.get("value"))
