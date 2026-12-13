"""Extra DigiLog-backed fills for milling / power / distillery / QC bands using payload.shared."""
from __future__ import annotations

from monday_pptx_common import (
    blank,
    clear_numeric_table_cells,
    clear_numeric_text_shapes,
    set_cell,
    set_run_text,
    update_week_banner,
)


def _shared(data):
    return data.get("shared") or {}


def _clear(slide, data):
    update_week_banner(slide, data.get("weekLabel") or "")
    clear_numeric_table_cells(slide)
    clear_numeric_text_shapes(slide)


def _fill_cw_lw_td_row(table, row_i, trio):
    """trio = {cw,lw,td} or None."""
    t = trio or {}
    set_cell(table, row_i, 1, t.get("cw"))
    set_cell(table, row_i, 2, t.get("lw"))
    set_cell(table, row_i, 3, t.get("td"))


def fill_milling_summary(slide, data):
    """Slides that show CW/LW/TD crush-style grids — wipe then fill from shared.spe when columns match."""
    _clear(slide, data)
    spe = _shared(data).get("spe") or {}
    crush = {
        "cw": (spe.get("cw") or {}).get("crushLq"),
        "lw": (spe.get("lw") or {}).get("crushLq"),
        "td": (spe.get("td") or {}).get("crushLq"),
    }
    recovery = {
        "cw": (spe.get("cw") or {}).get("sugarRecovery"),
        "lw": (spe.get("lw") or {}).get("sugarRecovery"),
        "td": (spe.get("td") or {}).get("sugarRecovery"),
    }
    for shape in slide.shapes:
        if not shape.has_table:
            continue
        t = shape.table
        if len(t.columns) < 4:
            continue
        for r in range(1, len(t.rows)):
            label = (t.cell(r, 0).text or "").lower()
            if "crush" in label and "rate" not in label:
                _fill_cw_lw_td_row(t, r, crush)
            elif "recovery" in label:
                _fill_cw_lw_td_row(t, r, recovery)


def fill_power_summary(slide, data):
    _clear(slide, data)
    spe = _shared(data).get("spe") or {}
    gen = {
        "cw": (spe.get("cw") or {}).get("powerGenLu"),
        "lw": (spe.get("lw") or {}).get("powerGenLu"),
        "td": (spe.get("td") or {}).get("powerGenLu"),
    }
    exp = {
        "cw": (spe.get("cw") or {}).get("powerExportLu"),
        "lw": (spe.get("lw") or {}).get("powerExportLu"),
        "td": (spe.get("td") or {}).get("powerExportLu"),
    }
    for shape in slide.shapes:
        if not shape.has_table:
            continue
        t = shape.table
        if len(t.columns) < 4:
            continue
        for r in range(1, len(t.rows)):
            label = (t.cell(r, 0).text or "").lower()
            if "export" in label:
                _fill_cw_lw_td_row(t, r, exp)
            elif "generation" in label or "power gen" in label:
                _fill_cw_lw_td_row(t, r, gen)


def fill_distillery_summary(slide, data):
    _clear(slide, data)
    spe = _shared(data).get("spe") or {}
    eth = {
        "cw": (spe.get("cw") or {}).get("ethanolLl"),
        "lw": (spe.get("lw") or {}).get("ethanolLl"),
        "td": (spe.get("td") or {}).get("ethanolLl"),
    }
    for shape in slide.shapes:
        if not shape.has_table:
            continue
        t = shape.table
        if len(t.columns) < 4:
            continue
        for r in range(1, len(t.rows)):
            label = (t.cell(r, 0).text or "").lower()
            if "ethanol" in label:
                _fill_cw_lw_td_row(t, r, eth)


def fill_qc_pol(slide, data):
    _clear(slide, data)
    pol = _shared(data).get("pol") or {}
    tw = pol.get("cw") or {}
    lw = pol.get("lw") or {}
    for shape in slide.shapes:
        if not shape.has_table:
            continue
        t = shape.table
        if len(t.columns) < 4:
            continue
        mapping = {
            "pol in cane": "polInCane",
            "mixed juice": "polInMixedJuice",
            "bagasse": "polInBagasse",
            "molasses": "polInFinalMolasses",
            "filter cake": "polInFilterCake",
            "undetermined": "undeterminedLoss",
            "sugar": "polInSugar",
            "recovery": "polInSugar",
        }
        for r in range(1, len(t.rows)):
            label = (t.cell(r, 0).text or "").lower()
            for needle, key in mapping.items():
                if needle in label:
                    set_cell(t, r, 1, tw.get(key))
                    if len(t.columns) > 3:
                        set_cell(t, r, 3, lw.get(key))
                    break
