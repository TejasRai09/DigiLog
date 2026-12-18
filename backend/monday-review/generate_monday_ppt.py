"""Generate Monday Weekly Review PPTX from master template + DigiLog JSON payload."""
import argparse
import json
import re
from datetime import date, datetime
from pptx import Presentation
from pptx.chart.data import CategoryChartData
from pptx.dml.color import RGBColor
from pptx.enum.chart import XL_CHART_TYPE
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import PP_ALIGN
from pptx.util import Emu, Inches, Pt


def safe_float(v, default=0.0):
    if v is None or v == '':
        return default
    if isinstance(v, (int, float)):
        return float(v)
    m = re.search(r'-?\d+(?:\.\d+)?', str(v).replace(',', ''))
    return float(m.group(0)) if m else default


def fnum(v, dec=2, default='-'):
    if v is None:
        return default
    try:
        return f"{float(v):.{dec}f}"
    except Exception:
        return default


def sdiv(a, b, mult=1.0):
    try:
        return (float(a) * mult / float(b)) if (a is not None and b) else None
    except Exception:
        return None


def fmt_date(iso_str, fmt='%d %b'):
    return datetime.strptime(iso_str[:10], '%Y-%m-%d').strftime(fmt)


def parse_date(iso_str):
    return datetime.strptime(str(iso_str)[:10], '%Y-%m-%d').date()


def clear_val_axis_bounds(chart, clear_min=True, clear_max=True):
    from pptx.oxml.ns import qn
    plot = chart._chartSpace.find(qn('c:chart')).find(qn('c:plotArea'))
    for va in plot.findall(qn('c:valAx')):
        sc = va.find(qn('c:scaling'))
        if sc is None:
            continue
        if clear_min:
            mn = sc.find(qn('c:min'))
            if mn is not None:
                sc.remove(mn)
        if clear_max:
            mx = sc.find(qn('c:max'))
            if mx is not None:
                sc.remove(mx)


MISSING_COLORS = {
    'modal': (RGBColor(0xFF, 0xF2, 0xCC), RGBColor(0x92, 0x40, 0x0E), RGBColor(0xD9, 0x77, 0x06)),     # Yellow
    'target': (RGBColor(0xFE, 0xD7, 0xAA), RGBColor(0x9A, 0x34, 0x12), RGBColor(0xEA, 0x58, 0x0C)),    # Orange
    'external': (RGBColor(0xFE, 0xE2, 0xE2), RGBColor(0x99, 0x1B, 0x1B), RGBColor(0xDC, 0x26, 0x26)),  # Red
}


def set_cell_text(cell, text, highlight_if_missing=False, missing_kind=None):
    kind = missing_kind or ('modal' if highlight_if_missing else None)
    text = str(text)
    tf = cell.text_frame
    if tf.paragraphs and tf.paragraphs[0].runs:
        r0 = tf.paragraphs[0].runs[0]
        fn, fs, b, col = r0.font.name, r0.font.size, r0.font.bold, None
        al = tf.paragraphs[0].alignment
        try:
            if r0.font.color and r0.font.color.type == 1:
                col = r0.font.color.rgb
        except Exception:
            pass
        tf.clear()
        p = tf.paragraphs[0]
        p.alignment = al
        r = p.add_run()
        r.text = text
        if fn:
            r.font.name = fn
        if fs:
            r.font.size = fs
        if b is not None:
            r.font.bold = b
        if kind in MISSING_COLORS:
            r.font.color.rgb = MISSING_COLORS[kind][1]
        elif col:
            missing_fgs = {v[1] for v in MISSING_COLORS.values()}
            r.font.color.rgb = RGBColor(0x1E, 0x29, 0x3B) if col in missing_fgs else col
    else:
        cell.text = text
        if kind in MISSING_COLORS and tf.paragraphs and tf.paragraphs[0].runs:
            tf.paragraphs[0].runs[0].font.color.rgb = MISSING_COLORS[kind][1]
    if kind in MISSING_COLORS:
        cell.fill.solid()
        cell.fill.fore_color.rgb = MISSING_COLORS[kind][0]
    else:
        try:
            missing_bgs = {v[0] for v in MISSING_COLORS.values()}
            if cell.fill.type == 1 and cell.fill.fore_color.rgb in missing_bgs:
                cell.fill.background()
        except Exception:
            pass


def clear_table_to_tbd(tbl, start_row, start_col=1, end_col=None, missing_kind='modal'):
    ec = end_col if end_col is not None else len(tbl.columns) - 1
    for r in range(start_row, len(tbl.rows)):
        for c in range(start_col, ec + 1):
            if tbl.cell(r, c).text.strip():
                set_cell_text(tbl.cell(r, c), 'TBD', missing_kind=missing_kind)


def clear_cells_to_tbd(tbl, row_indices, col_indices, missing_kind='external'):
    for r in row_indices:
        if r >= len(tbl.rows):
            continue
        for c in col_indices:
            if c < len(tbl.columns) and tbl.cell(r, c).text.strip():
                set_cell_text(tbl.cell(r, c), 'TBD', missing_kind=missing_kind)


def add_manual_input_note(slide, kind, text):
    bg, fg, bd = MISSING_COLORS.get(kind, MISSING_COLORS['modal'])
    box = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(0.35), Inches(7.12), Inches(8.5), Inches(0.28))
    box.fill.solid()
    box.fill.fore_color.rgb = bg
    box.line.color.rgb = bd
    box.line.width = Pt(1.0)
    tf = box.text_frame
    tf.word_wrap = True
    tf.margin_left = Inches(0.08); tf.margin_right = Inches(0.08)
    tf.margin_top = tf.margin_bottom = 0
    p = tf.paragraphs[0]
    p.alignment = PP_ALIGN.LEFT
    r = p.add_run()
    r.text = text
    r.font.size = Pt(8.5)
    r.font.bold = True
    r.font.color.rgb = fg


def rows_to_lists(rows, keys=None, ignore_keys=('sno',)):
    if not rows:
        return []
    out = []
    for r in rows:
        if isinstance(r, dict):
            ks = keys or list(r.keys())
            vals = [r.get(k, '') for k in ks]
            has_val = any(str(r.get(k, '') or '').strip() for k in ks if k not in ignore_keys)
            if has_val:
                out.append(vals)
        elif isinstance(r, (list, tuple)):
            if any(str(v or '').strip() for v in r):
                out.append(list(r))
    return out


def remove_manual_note(slide):
    for sh in list(slide.shapes):
        if sh.has_text_frame and 'Manual Input Required' in sh.text_frame.text:
            sp = sh._element
            sp.getparent().remove(sp)


def clear_shape_tint(sh):
    try:
        sh.fill.background()
        sh.line.fill.background()
    except Exception:
        pass


def apply_manual_rows(tbl, rows, start_row=1, start_col=0, max_rows=None, keys=None, clear_rest=False):
    norm = rows_to_lists(rows, keys=keys)
    if not norm:
        return False
    limit = min(len(norm), (max_rows or (len(tbl.rows) - start_row)))
    for i in range(limit):
        r_idx = start_row + i
        if r_idx >= len(tbl.rows):
            break
        row_vals = norm[i]
        for j, val in enumerate(row_vals):
            c_idx = start_col + j
            if c_idx < len(tbl.columns) and str(val or '').strip() != '':
                set_cell_text(tbl.cell(r_idx, c_idx), val)
    if clear_rest:
        end_row = min(start_row + (max_rows or len(tbl.rows)), len(tbl.rows))
        for r_idx in range(start_row + limit, end_row):
            for c_idx in range(start_col, len(tbl.columns)):
                set_cell_text(tbl.cell(r_idx, c_idx), '')
    return True


def tint_shape(sh, kind='external'):
    bg, fg, bd = MISSING_COLORS[kind]
    sh.fill.solid()
    sh.fill.fore_color.rgb = bg
    sh.line.color.rgb = bd
    sh.line.width = Pt(0.75)
    if sh.has_text_frame:
        for p in sh.text_frame.paragraphs:
            for r in p.runs:
                r.font.color.rgb = fg


def set_shape_text(sh, text):
    tf = sh.text_frame
    if tf.paragraphs and tf.paragraphs[0].runs:
        r0 = tf.paragraphs[0].runs[0]
        fn, fs, b, col = r0.font.name, r0.font.size, r0.font.bold, None
        al = tf.paragraphs[0].alignment
        try:
            if r0.font.color and r0.font.color.type == 1:
                col = r0.font.color.rgb
        except Exception:
            pass
        tf.clear()
        p = tf.paragraphs[0]
        p.alignment = al
        r = p.add_run()
        r.text = str(text)
        if fn:
            r.font.name = fn
        if fs:
            r.font.size = fs
        if b is not None:
            r.font.bold = b
        if col:
            r.font.color.rgb = col
    else:
        sh.text = str(text)


def walk_shapes(shapes):
    for sh in shapes:
        yield sh
        if sh.shape_type == 6:
            yield from walk_shapes(sh.shapes)


def update_chart(chart, categories, series_list):
    cd = CategoryChartData()
    cd.categories = list(categories)
    for name, vals in series_list:
        cd.add_series(str(name), [round(float(v), 2) if v is not None else None for v in vals])
    try:
        chart.replace_data(cd)
    except ValueError:
        from pptx.oxml.ns import qn
        from lxml import etree
        cs = chart._chartSpace
        ext = cs.find(qn('c:externalData'))
        if ext is not None:
            cs.remove(ext)
        plot = cs.find(qn('c:chart')).find(qn('c:plotArea'))
        sers = plot.findall('.//' + qn('c:ser'))
        for idx, ser in enumerate(sers):
            if idx >= len(series_list):
                break
            _, svals = series_list[idx]
            cat_el = ser.find(qn('c:cat'))
            if cat_el is not None:
                sc = cat_el.find(qn('c:strRef'))
                if sc is None:
                    sc = cat_el.find(qn('c:numRef'))
                if sc is not None:
                    cache = sc.find(qn('c:strCache'))
                    if cache is None:
                        cache = sc.find(qn('c:numCache'))
                    if cache is not None:
                        for pt in list(cache.findall(qn('c:pt'))):
                            cache.remove(pt)
                        cnt = cache.find(qn('c:ptCount'))
                        if cnt is not None:
                            cnt.set('val', str(len(categories)))
                        for i, cv in enumerate(categories):
                            pt = etree.SubElement(cache, qn('c:pt'), idx=str(i))
                            v = etree.SubElement(pt, qn('c:v'))
                            if isinstance(cv, date):
                                v.text = str((cv - date(1899, 12, 30)).days)
                            else:
                                v.text = str(cv)
            val_el = ser.find(qn('c:val'))
            if val_el is not None:
                nr = val_el.find(qn('c:numRef'))
                if nr is not None:
                    cache = nr.find(qn('c:numCache'))
                    if cache is not None:
                        for pt in list(cache.findall(qn('c:pt'))):
                            cache.remove(pt)
                        cnt = cache.find(qn('c:ptCount'))
                        if cnt is not None:
                            cnt.set('val', str(len(svals)))
                        for i, sv in enumerate(svals):
                            if sv is None:
                                continue
                            pt = etree.SubElement(cache, qn('c:pt'), idx=str(i))
                            v = etree.SubElement(pt, qn('c:v'))
                            v.text = str(round(float(sv), 2))


def get_tables(slide):
    return [sh.table for sh in slide.shapes if getattr(sh, 'has_table', False) and sh.has_table]


def get_charts(slide):
    return [sh.chart for sh in slide.shapes if getattr(sh, 'has_chart', False) and sh.has_chart]


def build_native_table(slide, left, top, width, height, headers, rows, col_widths=None, font_size=9):
    shape = slide.shapes.add_table(len(rows) + 1, len(headers), left, top, width, height)
    tbl = shape.table
    if col_widths:
        for i, w in enumerate(col_widths):
            tbl.columns[i].width = w
    for c, h in enumerate(headers):
        cell = tbl.cell(0, c)
        cell.fill.solid()
        cell.fill.fore_color.rgb = RGBColor(0x1F, 0x4E, 0x78)
        p = cell.text_frame.paragraphs[0]
        p.alignment = PP_ALIGN.CENTER
        r = p.add_run()
        r.text = str(h)
        r.font.size = Pt(font_size)
        r.font.bold = True
        r.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)
    for r_idx, row in enumerate(rows, 1):
        is_tot = str(row[0]).lower().startswith('grand total') or str(row[0]).lower() == 'total'
        for c, val in enumerate(row):
            cell = tbl.cell(r_idx, c)
            if is_tot:
                cell.fill.solid()
                cell.fill.fore_color.rgb = RGBColor(0xD9, 0xE1, 0xF2)
            p = cell.text_frame.paragraphs[0]
            p.alignment = PP_ALIGN.LEFT if c <= 2 else PP_ALIGN.RIGHT
            r = p.add_run()
            r.text = str(val)
            r.font.size = Pt(font_size)
            r.font.bold = is_tot
    return tbl


def remove_pictures_by_min_width(slide, min_width_emu=Emu(3000000)):
    for sh in list(slide.shapes):
        if sh.shape_type == 13 and sh.width >= min_width_emu:
            el = sh._element
            el.getparent().remove(el)


def replace_slide_pictures(slide, image_paths, placeholder_label, min_size_emu=Emu(1500000)):
    """Replace non-logo/non-footer pictures with uploaded images or clean placeholder boxes."""
    import os
    from PIL import Image as PILImage
    targets = []
    for sh in list(slide.shapes):
        if sh.shape_type == 13 and (sh.width >= min_size_emu or sh.height >= min_size_emu):
            if sh.top > Emu(600000) and sh.height > Emu(800000):  # skip header/footer logos/strips
                targets.append((sh.left, sh.top, sh.width, sh.height, sh))
    for i, (l, t, w, h, sh) in enumerate(targets):
        el = sh._element
        el.getparent().remove(el)
        img_path = image_paths[i] if i < len(image_paths) else None
        if img_path and os.path.exists(img_path):
            try:
                with PILImage.open(img_path) as im:
                    iw, ih = im.size
                scale = min(w / iw, h / ih)
                nw, nh = int(iw * scale), int(ih * scale)
                slide.shapes.add_picture(img_path, l + (w - nw) // 2, t + (h - nh) // 2, nw, nh)
                continue
            except Exception:
                pass
        bg, fg, bd = MISSING_COLORS['modal']
        box = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, l, t, w, h)
        box.fill.solid()
        box.fill.fore_color.rgb = bg
        box.line.color.rgb = bd
        p = box.text_frame.paragraphs[0]
        p.alignment = PP_ALIGN.CENTER
        r = p.add_run()
        r.text = f"{placeholder_label}\n(Manual Input: Upload in Modal)"
        r.font.size = Pt(10)
        r.font.bold = True
        r.font.color.rgb = fg


def refresh_date_headers(prs, w):
    """Replace hardcoded template date ranges in slide headers/subtitles & table headers."""
    cw_u = f"{fmt_date(w['cwStart']).upper()}–{fmt_date(w['cwEnd']).upper()}"
    lw_cw_u = f"{fmt_date(w['lwStart']).upper()}–{fmt_date(w['cwEnd']).upper()}"
    td_u = f"TILL {fmt_date(w['cwEnd']).upper()}"
    end_dmy = fmt_date(w['cwEnd'], '%d.%m.%Y')
    end_dmon = fmt_date(w['cwEnd'], '%d %b')
    def rep(tx):
        nt = tx
        nt = nt.replace('28 NOV–04 DEC', cw_u).replace('28NOV- 04 DEC', cw_u).replace('29NOV–04 DEC', cw_u)
        nt = nt.replace('21 NOV–04 DEC', lw_cw_u).replace('21Nov–04 DEC', lw_cw_u).replace('15Nov–04 DEC', lw_cw_u)
        nt = nt.replace('28 NOV to 04 DEC', f"{fmt_date(w['cwStart']).upper()} to {fmt_date(w['cwEnd']).upper()}")
        nt = nt.replace('24 Nov–04 Dec', f"{fmt_date(w['cwStart'])}–{end_dmon}")
        nt = nt.replace('28 Nov – 04 Dec', f"{fmt_date(w['cwStart'])} – {end_dmon}")
        nt = nt.replace('22 NOV–27 NOV', cw_u)
        nt = nt.replace('TILL 04 DEC', td_u).replace('TO 04 DEC', f"TO {fmt_date(w['cwEnd']).upper()}")
        nt = nt.replace('AS ON 04 DEC', f"AS ON {fmt_date(w['cwEnd']).upper()}")
        nt = nt.replace('04 DEC', end_dmon.upper()).replace('04 Dec', end_dmon)
        nt = nt.replace('04.12.2026', end_dmy).replace('05.12.2026', end_dmy)
        return nt

    for slide in prs.slides:
        for sh in walk_shapes(slide.shapes):
            if sh.has_text_frame:
                tx = sh.text_frame.text
                nt = rep(tx)
                if nt != tx:
                    set_shape_text(sh, nt)
            if getattr(sh, 'has_table', False) and sh.has_table:
                for row in sh.table.rows:
                    for cell in row.cells:
                        tx = cell.text
                        nt = rep(tx)
                        if nt != tx:
                            set_cell_text(cell, nt)


def rebuild_slide_79(slide, d):
    if len(slide.shapes) < 300:
        return
    from datetime import timedelta
    pw = d['power']['cw']['p']
    st = d['power']['cw']['st']
    days = max(int(pw.get('days') or 7), 1)
    hrs = days * 24.0
    tariff = float(d.get('constants', {}).get('power_tariff_rate') or 4.62)

    gen30 = (pw.get('gen30_mwh') or 0) / hrs
    gen3o = (pw.get('gen3old_mwh') or 0) / hrs
    gen3n = (pw.get('gen3new_mwh') or 0) / hrs
    gen4 = (pw.get('gen4_mwh') or 0) / hrs
    tot_gen = gen30 + gen3o + gen3n + gen4
    exp_grid = (pw.get('export_grid_mwh') or 0) / hrs
    exp_grid30 = (pw.get('export_grid30_mwh') or 0) / hrs
    exp_grid4 = (pw.get('export_grid4_mwh') or 0) / hrs
    sug_mw = (pw.get('sugar_con_mwh') or 0) / hrs
    sug30_mw = (pw.get('export_sug30_mwh') or 0) / hrs
    sug70_mw = ((pw.get('export_sug3old_mwh') or 0) + (pw.get('export_sug3new_mwh') or 0)) / hrs
    dist30_mw = (pw.get('export_dist30_mwh') or 0) / hrs
    aux30_mw = max(gen30 - exp_grid30 - sug30_mw - dist30_mw, 0)
    dist4_mw = max(gen4 - exp_grid4 - max(gen4 * 0.165, 0), 0) if gen4 else 0.0
    dist_mw = dist30_mw + dist4_mw
    aux_mw = max(tot_gen - exp_grid - sug_mw - dist_mw, 0)
    aux4_mw = max(gen4 - exp_grid4 - dist4_mw, 0)
    rev_cr = ((pw.get('export_grid_mwh') or 0) * 1000.0 * tariff) / 1e7

    stm150 = (st.get('stm150') or 0) / hrs
    stm70 = (st.get('stm70') or 0) / hrs
    stm35 = (st.get('stm35') or 0) / hrs
    tot_stm = stm150 + stm70 + stm35
    sug_stm150 = (st.get('sug_stm150') or 0) / hrs
    sug_stm70 = (st.get('sug_stm70') or 0) / hrs
    sug_stm = sug_stm150 + sug_stm70
    dist_stm = (st.get('dist_stm') or 0) / hrs
    bag150 = (st.get('bag150') or 0) / hrs
    bag70 = (st.get('bag70') or 0) / hrs
    bag35 = (st.get('bag35') or 0) / hrs
    slop35 = (st.get('slop35') or 0) / hrs
    hph_stm = ((st.get('hph1') or 0) + (st.get('hph2') or 0)) / hrs
    dea_stm = (st.get('dea150') or 0) / hrs
    ext30 = (st.get('ext30') or 0) / hrs
    ext4 = (st.get('ext4') or 0) / hrs
    cond30 = max(stm150 - ext30, 0)
    cond35 = max(stm35 - ext4, 0)
    tot_cond = cond30 + cond35
    stm_aux = max(tot_stm - sug_stm - dist_stm - tot_cond, 0)
    boiler_in35 = max(stm35 - dist_stm - cond35, 0)
    stm_con3o = (st.get('stm_con3old') or 0) / hrs
    stm_con3n = (st.get('stm_con3new') or 0) / hrs
    stm_mill = (st.get('stm_mill') or 0) / hrs

    w = d['windows']
    end_plus1 = (parse_date(w['cwEnd']) + timedelta(days=1)).strftime('%d.%m.%y')
    set_shape_text(slide.shapes[1], f"(For Season 2026-2027 : 08:00 hrs {fmt_date(w['cwStart'], '%d.%m.%y')} to 08:00 hrs {end_plus1})")

    updates = {
        17: fnum(bag150, 1), 24: fnum(stm150, 0), 31: fnum(stm150, 1), 43: fnum(stm150, 1),
        54: fnum(hph_stm, 1), 56: fnum(dea_stm, 1), 58: fnum(cond30, 1), 60: fnum(sug_stm150, 1), 65: fnum(sug_stm150, 1),
        78: fnum(gen30, 2), 81: fnum(dist30_mw, 2), 83: fnum(aux30_mw, 2), 86: fnum(exp_grid30, 2), 89: fnum(sug30_mw, 2),
        94: fnum(exp_grid, 2), 108: f"Rs {fnum(rev_cr, 2)}\nCrore",
        114: fnum(sug_stm, 1), 116: fnum(sug_mw, 2),
        140: fnum(bag70, 1), 149: fnum(stm70, 1), 184: fnum(stm70, 1),
        156: fnum(stm_con3o, 1), 159: fnum(stm_con3n, 1), 161: fnum(stm_mill, 1),
        170: fnum(gen3o, 2), 173: fnum(gen3n, 2), 176: fnum(sug70_mw, 2), 186: fnum(sug_stm70, 1),
        225: fnum(slop35, 1), 229: fnum(bag35, 1), 236: fnum(stm35, 1), 240: fnum(stm35, 1), 275: fnum(stm35, 1),
        256: fnum(gen4, 2), 259: fnum(exp_grid4, 2), 262: fnum(aux4_mw, 2), 265: fnum(dist4_mw, 2),
        282: fnum(cond35, 1), 285: fnum(boiler_in35, 1), 288: fnum(dist_stm, 1),
        298: fnum(dist_stm, 1), 300: fnum(dist_mw, 2), 304: fnum(dist30_mw, 2),
    }
    for idx, val in updates.items():
        set_shape_text(slide.shapes[idx], val)
    for idx in (15, 22, 27, 68, 105, 119, 134, 136, 138, 210, 213, 221, 223, 234, 271, 290):
        sh = slide.shapes[idx]
        set_shape_text(sh, '-')
        sh.fill.solid()
        sh.fill.fore_color.rgb = MISSING_COLORS['external'][0]
    add_manual_input_note(slide, 'external', "Red '-': DM Water / Return Condensate / PRDS not in DigiLog ph_steam (Manual input if needed)")

    chs = get_charts(slide)
    if len(chs) >= 2:
        update_chart(chs[0], ['Power Export to Grid', 'Power to Sugar', 'Power to Distillery', 'Aux. Power Consumption'], [
            ('Quantity (MW)', [round(exp_grid, 2), round(sug_mw, 2), round(dist_mw, 2), round(aux_mw, 2)]),
        ])
        update_chart(chs[1], ['Sugar', 'Distillery', 'TG Condensor', 'Boiler Aux. Consumption'], [
            ('QUANTITY(MT)', [round(sug_stm, 1), round(dist_stm, 1), round(tot_cond, 1), round(stm_aux, 1)]),
        ])
    tbls = get_tables(slide)
    if len(tbls) >= 2:
        t0, t1 = tbls[0], tbls[1]
        for r, v in [(1, exp_grid), (2, sug_mw), (3, dist_mw), (4, aux_mw), (5, tot_gen)]:
            set_cell_text(t0.cell(r, 1), fnum(v, 2))
        for r, v in [(1, sug_stm), (2, dist_stm), (3, tot_cond), (4, stm_aux), (5, tot_stm)]:
            set_cell_text(t1.cell(r, 1), fnum(v, 1))


def apply_updates(prs, d):
    w = d['windows']
    dmr_cw, dmr_lw, dmr_td = d['dmr']['cw'], d['dmr']['lw'], d['dmr']['td']
    dmr_ly_cw, dmr_ly_td = d['dmr']['lyCw'], d['dmr']['lyTd']
    pw_cw, pw_lw, pw_td, pw_ly = d['power']['cw']['p'], d['power']['lw']['p'], d['power']['td']['p'], d['power']['lyTd']['p']
    st_cw, st_lw, st_td, st_ly = d['power']['cw']['st'], d['power']['lw']['st'], d['power']['td']['st'], d['power']['lyTd']['st']
    ds_cw, ds_lw, ds_td, ds_ly_cw, ds_ly_td = d['distillery']['cw'], d['distillery']['lw'], d['distillery']['td'], d['distillery']['lyCw'], d['distillery']['lyTd']
    man = d.get('manual') or {}

    cw_days = max(int(dmr_cw.get('days') or 7), 1)
    lw_days = max(int(dmr_lw.get('days') or 7), 1)
    td_days = max(int(dmr_td.get('days') or 1), 1)
    ly_td_days = max(int(dmr_ly_td.get('days') or 1), 1)

    refresh_date_headers(prs, w)

    # Slide 1: Cover Date Range
    for sh in prs.slides[0].shapes:
        if sh.has_text_frame and ('202' in sh.text_frame.text or 'Dec' in sh.text_frame.text or 'Nov' in sh.text_frame.text):
            if 'Gobind' not in sh.text_frame.text and len(sh.text_frame.text.strip()) < 40:
                set_shape_text(sh, f"{fmt_date(w['cwStart'])} to {fmt_date(w['cwEnd'], '%d %b %Y')}")

    # Slide 2: Production & Sales (Actuals from DigiLog; Budgets=Orange & Sales=Yellow when omitted)
    s2_tbls = get_tables(prs.slides[1])
    if len(s2_tbls) >= 2:
        ts, tp = s2_tbls[0], s2_tbls[1]
        clear_table_to_tbd(ts, 3, 1, 6, missing_kind='modal')
        clear_cells_to_tbd(ts, [3, 4, 5], [1, 3, 5], missing_kind='target')
        clear_table_to_tbd(tp, 3, 1, 6, missing_kind='target')
        for ri, row in enumerate(man.get('sales_actuals') or [], 3):
            if ri <= 5:
                for ci, val in [(2, row[1] if len(row)>1 else ''), (4, row[2] if len(row)>2 else ''), (6, row[3] if len(row)>3 else '')]:
                    if val: set_cell_text(ts.cell(ri, ci), val)
        s_buds = man.get('sales_budgets')
        if not any(any(r[1:4]) for r in (s_buds or [])):
            s_buds = man.get('monthly_budgets') or []
        for ri, row in enumerate(s_buds or [], 3):
            if ri <= 5:
                for ci, val in [(1, row[1] if len(row)>1 else ''), (3, row[2] if len(row)>2 else ''), (5, row[3] if len(row)>3 else '')]:
                    if val: set_cell_text(ts.cell(ri, ci), val)
        for ri, row in enumerate(man.get('monthly_budgets') or [], 3):
            if ri <= 5:
                for ci, val in [(1, row[1] if len(row)>1 else ''), (3, row[2] if len(row)>2 else ''), (5, row[3] if len(row)>3 else '')]:
                    if val: set_cell_text(tp.cell(ri, ci), val)
        if not any(any(r[1:4]) for r in (man.get('sales_actuals') or [])) or not any(any(r[1:4]) for r in (man.get('monthly_budgets') or [])):
            add_manual_input_note(prs.slides[1], 'modal', 'Manual Input Required — Yellow/Orange: Modal -> Overview & SPE -> Sales Actuals & Monthly Budgets')
        set_cell_text(tp.cell(3, 2), fnum((d['dmr']['mtd'].get('sugar_prod_qtl') or 0)/1e5))
        set_cell_text(tp.cell(3, 4), fnum((d['dmr']['lm'].get('sugar_prod_qtl') or 0)/1e5))
        set_cell_text(tp.cell(3, 6), fnum((d['dmr']['ytd'].get('sugar_prod_qtl') or 0)/1e5))
        set_cell_text(tp.cell(4, 2), fnum((d['power']['mtd']['p'].get('total_gen_mwh') or 0)/100.0))
        set_cell_text(tp.cell(4, 4), fnum((d['power']['lm']['p'].get('total_gen_mwh') or 0)/100.0))
        set_cell_text(tp.cell(4, 6), fnum((d['power']['ytd']['p'].get('total_gen_mwh') or 0)/100.0))
        set_cell_text(tp.cell(5, 2), fnum((d['distillery']['mtd'].get('ethanol_bl') or 0)/1e5))
        set_cell_text(tp.cell(5, 4), fnum((d['distillery']['lm'].get('ethanol_bl') or 0)/1e5))
        set_cell_text(tp.cell(5, 6), fnum((d['distillery']['ytd'].get('ethanol_bl') or 0)/1e5))

    # Slide 3: SPE Weekly Snapshot
    s3_tbls = get_tables(prs.slides[2])
    if len(s3_tbls) >= 2:
        t1, t2 = s3_tbls[0], s3_tbls[1]
        vals1 = [
            (1, [fnum((dmr_cw.get('crush_qtl') or 0)/1e5), fnum((dmr_lw.get('crush_qtl') or 0)/1e5), fnum((dmr_td.get('crush_qtl') or 0)/1e5)]),
            (2, [f"{fnum(dmr_cw.get('rec_ds_avg'))}%", f"{fnum(dmr_lw.get('rec_ds_avg'))}%", f"{fnum(dmr_td.get('rec_ds_avg'))}%"]),
            (3, [fnum((dmr_cw.get('syrup_cane_qtl') or 0)/1e5, 1), fnum((dmr_lw.get('syrup_cane_qtl') or 0)/1e5, 1), fnum((dmr_td.get('syrup_cane_qtl') or 0)/1e5, 1)]),
            (4, [fnum((dmr_cw.get('sugar_prod_qtl') or 0)/1e5), fnum((dmr_lw.get('sugar_prod_qtl') or 0)/1e5), fnum((dmr_td.get('sugar_prod_qtl') or 0)/1e5)]),
            (5, [fnum((ds_cw.get('ethanol_bl') or 0)/1e5), fnum((ds_lw.get('ethanol_bl') or 0)/1e5), fnum((ds_td.get('ethanol_bl') or 0)/1e5)]),
            (6, [fnum((pw_cw.get('total_gen_mwh') or 0)/100.0), fnum((pw_lw.get('total_gen_mwh') or 0)/100.0), fnum((pw_td.get('total_gen_mwh') or 0)/100.0)]),
            (7, [fnum((pw_cw.get('export_grid_mwh') or 0)/100.0), fnum((pw_lw.get('export_grid_mwh') or 0)/100.0), fnum((pw_td.get('export_grid_mwh') or 0)/100.0)]),
        ]
        for r_idx, cols in vals1:
            for ci, v in enumerate(cols, 1):
                set_cell_text(t1.cell(r_idx, ci), v)
        cp = man.get('cane_payment') or {}
        cp_cw = cp.get('cw') or cp.get('payment_pct')
        cp_lw = cp.get('lw') or cp.get('pending_amount')
        cp_td = cp.get('td') or cp.get('payment_till_date')
        set_cell_text(t1.cell(8, 1), cp_cw or 'TBD', missing_kind=None if cp_cw else 'modal')
        set_cell_text(t1.cell(8, 2), cp_lw or 'TBD', missing_kind=None if cp_lw else 'modal')
        set_cell_text(t1.cell(8, 3), cp_td or 'TBD', missing_kind=None if cp_td else 'modal')
        if not (cp_cw and cp_lw and cp_td):
            add_manual_input_note(prs.slides[2], 'modal', 'Manual Input Required (Yellow): Modal -> Overview & SPE -> Cane Payment CW / LW / TD (Rs. Cr)')

        set_cell_text(t2.cell(1, 1), cw_days); set_cell_text(t2.cell(1, 2), lw_days); set_cell_text(t2.cell(1, 3), td_days)
        set_cell_text(t2.cell(2, 1), f"{fnum((dmr_cw.get('crush_qtl') or 0)/(cw_days*1e5)*100)}%"); set_cell_text(t2.cell(2, 2), f"{fnum((dmr_lw.get('crush_qtl') or 0)/(lw_days*1e5)*100)}%"); set_cell_text(t2.cell(2, 3), f"{fnum((dmr_td.get('crush_qtl') or 0)/(td_days*1e5)*100)}%")
        set_cell_text(t2.cell(3, 1), f"{int(round(dmr_cw.get('sugar_bag_qtl') or 0))}"); set_cell_text(t2.cell(3, 2), f"{int(round(dmr_lw.get('sugar_bag_qtl') or 0))}"); set_cell_text(t2.cell(3, 3), f"{int(round(dmr_td.get('sugar_bag_qtl') or 0))}")
        set_cell_text(t2.cell(4, 1), fnum(sdiv(pw_cw.get('total_gen_mwh'), 40*24*cw_days, 100)))
        set_cell_text(t2.cell(4, 2), fnum(sdiv(pw_lw.get('total_gen_mwh'), 40*24*lw_days, 100)))
        set_cell_text(t2.cell(4, 3), fnum(sdiv(pw_td.get('total_gen_mwh'), 40*24*td_days, 100)))
        set_cell_text(t2.cell(5, 1), f"{fnum(sdiv(ds_cw.get('ethanol_bl'), 100000*cw_days, 100))}%"); set_cell_text(t2.cell(5, 2), f"{fnum(sdiv(ds_lw.get('ethanol_bl'), 100000*lw_days, 100))}%"); set_cell_text(t2.cell(5, 3), f"{fnum(sdiv(ds_td.get('ethanol_bl'), 100000*td_days, 100))}%")
        set_cell_text(t2.cell(6, 1), f"{fnum(dmr_cw.get('bag_pol'))}%"); set_cell_text(t2.cell(6, 2), f"{fnum(dmr_lw.get('bag_pol'))}%"); set_cell_text(t2.cell(6, 3), f"{fnum(dmr_td.get('bag_pol'))}%")
        set_cell_text(t2.cell(7, 1), f"{fnum(dmr_cw.get('bag_moist'))}%"); set_cell_text(t2.cell(7, 2), f"{fnum(dmr_lw.get('bag_moist'))}%"); set_cell_text(t2.cell(7, 3), f"{fnum(dmr_td.get('bag_moist'))}%")

    # Slide 4: Total Losses
    s4_chs = get_charts(prs.slides[3])
    s4_tbls = get_tables(prs.slides[3])
    if s4_chs:
        update_chart(s4_chs[0], ['This Week', 'Last Week', 'Till Date'], [
            ('POL IN BAGASSE', [dmr_cw.get('pol_bag'), dmr_lw.get('pol_bag'), dmr_td.get('pol_bag')]),
            ('POL IN F CAKE', [dmr_cw.get('pol_fc'), dmr_lw.get('pol_fc'), dmr_td.get('pol_fc')]),
            ('POL IN F MOL', [dmr_cw.get('pol_fm'), dmr_lw.get('pol_fm'), dmr_td.get('pol_fm')]),
            ('UNKNOWN', [dmr_cw.get('pol_unk'), dmr_lw.get('pol_unk'), dmr_td.get('pol_unk')]),
        ])
    if len(s4_chs) >= 2:
        ds = d['dmr']['dailySeason'][-35:]  # cap to last 35 days so x-axis never crowds
        cats = [parse_date(r['d']) for r in ds]
        update_chart(s4_chs[1], cats, [
            ('POL IN CANE', [r['pol_cane'] for r in ds]),
            ('POL IN BAGASSE', [r['pol_bag'] for r in ds]),
            ('POL IN F CAKE', [r['pol_fc'] for r in ds]),
            ('POL IN F MOL', [r['pol_fm'] for r in ds]),
            ('UNKNOWN', [r['pol_unk'] for r in ds]),
        ])
    if s4_tbls:
        set_cell_text(s4_tbls[0].cell(1, 0), fnum(dmr_cw.get('total_losses')))
        set_cell_text(s4_tbls[0].cell(1, 1), fnum(dmr_lw.get('total_losses')))
        set_cell_text(s4_tbls[0].cell(1, 2), fnum(dmr_td.get('total_losses')))

    # Slide 5, 6, 7: Pol Balance table + 42 flow shapes + Graphical charts
    def pol_pct(val, pic):
        return (float(val) / float(pic) * 100.0) if (val is not None and pic) else 0.0

    cw_pic, lw_pic = dmr_cw.get('pol_cane') or 1, dmr_lw.get('pol_cane') or 1
    cw_cj = (dmr_cw.get('pol_mj') or 0) - (dmr_cw.get('pol_fc') or 0)
    lw_cj = (dmr_lw.get('pol_mj') or 0) - (dmr_lw.get('pol_fc') or 0)

    s5 = prs.slides[4]
    s5_tbls = get_tables(s5)
    if s5_tbls:
        t = s5_tbls[0]
        for r_idx, cw_v, lw_v in [
            (2, dmr_cw.get('pol_cane'), dmr_lw.get('pol_cane')), (3, dmr_cw.get('pol_mj'), dmr_lw.get('pol_mj')),
            (4, dmr_cw.get('pol_bag'), dmr_lw.get('pol_bag')), (5, dmr_cw.get('pol_fm'), dmr_lw.get('pol_fm')),
            (6, dmr_cw.get('pol_fc'), dmr_lw.get('pol_fc')), (7, dmr_cw.get('pol_unk'), dmr_lw.get('pol_unk')),
            (8, dmr_cw.get('rec_ds_avg'), dmr_lw.get('rec_ds_avg')),
        ]:
            set_cell_text(t.cell(r_idx, 1), fnum(cw_v))
            set_cell_text(t.cell(r_idx, 3), fnum(lw_v))

    for sh in walk_shapes(s5.shapes):
        if not sh.has_text_frame:
            continue
        tx = sh.text_frame.text.strip()
        is_lw = (sh.left or 0) > 4500000
        pic = lw_pic if is_lw else cw_pic
        src = dmr_lw if is_lw else dmr_cw
        cj = lw_cj if is_lw else cw_cj
        if tx.startswith('Pol in Cane ('):
            set_shape_text(sh, f"Pol in Cane ({fnum(src.get('pol_cane'))} %) 100 %")
        elif tx.startswith('Bagasse ('):
            set_shape_text(sh, f"Bagasse ({fnum(src.get('pol_bag'))}%) {fnum(pol_pct(src.get('pol_bag'), pic))}%")
        elif tx.startswith('Mix Juice ('):
            set_shape_text(sh, f"Mix Juice ({fnum(src.get('pol_mj'))}%) {fnum(pol_pct(src.get('pol_mj'), pic))}%")
        elif tx.startswith('Clear Juice ('):
            set_shape_text(sh, f"Clear Juice ({fnum(cj)}%) {fnum(pol_pct(cj, pic))}%")
        elif tx.startswith('F.Cake ('):
            set_shape_text(sh, f"F.Cake ({fnum(src.get('pol_fc'))}%) {fnum(pol_pct(src.get('pol_fc'), pic))}%")
        elif tx.startswith('Sugar ('):
            set_shape_text(sh, f"Sugar ({fnum(src.get('rec_ds_avg'))}%) {fnum(pol_pct(src.get('rec_ds_avg'), pic))}%")
        elif tx.startswith('Molasses ('):
            set_shape_text(sh, f"Molasses ({fnum(src.get('pol_fm'))}%) {fnum(pol_pct(src.get('pol_fm'), pic))}%")
        elif tx.startswith('UN. loss ('):
            set_shape_text(sh, f"UN. loss ({fnum(src.get('pol_unk'))}%) {fnum(pol_pct(src.get('pol_unk'), pic))}%")

    s6_tbls = get_tables(prs.slides[5])
    s6_chs = get_charts(prs.slides[5])
    s6_cw = [100.0, pol_pct(dmr_cw.get('pol_mj'), cw_pic), pol_pct(dmr_cw.get('pol_bag'), cw_pic), pol_pct(cw_cj, cw_pic),
             pol_pct(dmr_cw.get('pol_fc'), cw_pic), pol_pct(dmr_cw.get('pol_fm'), cw_pic), pol_pct(dmr_cw.get('pol_unk'), cw_pic), pol_pct(dmr_cw.get('rec_ds_avg'), cw_pic)]
    s6_lw = [100.0, pol_pct(dmr_lw.get('pol_mj'), lw_pic), pol_pct(dmr_lw.get('pol_bag'), lw_pic), pol_pct(lw_cj, lw_pic),
             pol_pct(dmr_lw.get('pol_fc'), lw_pic), pol_pct(dmr_lw.get('pol_fm'), lw_pic), pol_pct(dmr_lw.get('pol_unk'), lw_pic), pol_pct(dmr_lw.get('rec_ds_avg'), lw_pic)]
    if s6_tbls:
        for i in range(8):
            set_cell_text(s6_tbls[0].cell(i + 2, 1), fnum(s6_cw[i]))
            set_cell_text(s6_tbls[0].cell(i + 2, 3), fnum(s6_lw[i]))
    if s6_chs:
        update_chart(s6_chs[0], ['Pol in Cane', 'Pol in Mix Juice', 'Pol in Bagasse', 'Pol in Clear Juice', 'Pol in Press Mud', 'Pol in Final Molasses', 'Undetermined Loss', 'Pol in Sugar'], [
            ('This Week', s6_cw), ('Last Week', s6_lw),
        ])

    s7_tbls = get_tables(prs.slides[6])
    s7_chs = get_charts(prs.slides[6])
    s7_cw = [dmr_cw.get('pol_cane'), dmr_cw.get('pol_mj'), dmr_cw.get('pol_bag'), dmr_cw.get('pol_fc'), dmr_cw.get('pol_fm'), dmr_cw.get('pol_unk'), dmr_cw.get('rec_ds_avg')]
    s7_lw = [dmr_lw.get('pol_cane'), dmr_lw.get('pol_mj'), dmr_lw.get('pol_bag'), dmr_lw.get('pol_fc'), dmr_lw.get('pol_fm'), dmr_lw.get('pol_unk'), dmr_lw.get('rec_ds_avg')]
    if s7_tbls:
        for i in range(7):
            set_cell_text(s7_tbls[0].cell(i + 1, 1), fnum(s7_cw[i]))
            set_cell_text(s7_tbls[0].cell(i + 1, 3), fnum(s7_lw[i]))
    if s7_chs:
        update_chart(s7_chs[0], ['Pol in Cane', 'Pol in Mix Juice', 'Pol in Bagasse', 'Pol in Press Mud', 'Pol in Final Molasses', 'Undetermined Loss', 'Pol in Sugar'], [
            ('This Week', s7_cw), ('Last Week', s7_lw),
        ])

    # Slide 8: Pol Balance Comparison with Nearby (Aira from DigiLog, others from supplement or TBD)
    s8_tbls = get_tables(prs.slides[7])
    if s8_tbls:
        t8 = s8_tbls[0]
        clear_table_to_tbd(t8, 1, 3, 5)
        for ri, v in enumerate([dmr_td.get('pol_cane'), dmr_td.get('pol_mj'), dmr_td.get('pol_bag'), dmr_td.get('pol_fc'),
                                dmr_td.get('pol_fm'), dmr_td.get('pol_unk'), dmr_td.get('total_losses'), dmr_td.get('rec_ds_avg')], 1):
            set_cell_text(t8.cell(ri, 2), fnum(v))
        s8_nb = man.get('slide8_nearby') or {}
        s8_keys = ['pol_cane', 'pol_mj', 'pol_bag', 'pol_fc', 'pol_fm', 'pol_unk', 'total_losses', 'rec_ds_avg']
        s8_has = any(str((s8_nb.get(k) or {}).get(m) or '').strip() for k in s8_keys for m in ('gola', 'kumbhi', 'hargaon'))
        if s8_has:
            for ri, k in enumerate(s8_keys, 1):
                row_d = s8_nb.get(k) or {}
                for ci, m in [(3, 'gola'), (4, 'kumbhi'), (5, 'hargaon')]:
                    val = str(row_d.get(m) or '').strip()
                    set_cell_text(t8.cell(ri, ci), val if val else '-')
        else:
            np_rows = rows_to_lists(man.get('neighbouring_pol'), keys=['mill', 'lw_pol', 'cw_pol', 'todate_pol', 'recovery_pct'])
            np_map = {str(r[0]).strip().lower(): r for r in np_rows if len(r) >= 2}
            for ci, mill in [(3, 'gola'), (4, 'kumbhi'), (5, 'hargaon')]:
                if mill in np_map:
                    if np_map[mill][2] or np_map[mill][1]:
                        set_cell_text(t8.cell(1, ci), np_map[mill][2] or np_map[mill][1])
                    if len(np_map[mill]) > 4 and np_map[mill][4]:
                        set_cell_text(t8.cell(8, ci), np_map[mill][4])
            if np_map:
                for ri in range(2, len(t8.rows)):
                    for ci in (3, 4, 5):
                        if t8.cell(ri, ci).text.strip() == 'TBD':
                            set_cell_text(t8.cell(ri, ci), '-')
            else:
                add_manual_input_note(prs.slides[7], 'modal', 'Manual Input Required (Yellow): Modal -> Overview & SPE -> Slide 8 Neighbouring Mills Pol Balance')

    # Slide 10: Cane Performance Scorecard (all 8 KPIs + sub-captions)
    cagg = d['cane'].get('agg') or {}
    ind_cw = sum(float(r['ind_lq'] or 0) for r in d['cane']['indentDaily14'][-7:]) / 7.0 if d['cane']['indentDaily14'] else 0
    ind_lw = float(cagg.get('ind_lw_lq') or 0) / 7.0
    ind_td = float(cagg.get('ind_td_lq') or 0) / td_days
    cr_cw = (dmr_cw.get('crush_qtl') or 0) / (cw_days * 1e5)
    cr_lw = (dmr_lw.get('crush_qtl') or 0) / (lw_days * 1e5)
    cr_td = (dmr_td.get('crush_qtl') or 0) / (td_days * 1e5)
    mat_cw = sdiv(cagg.get('pur_cw_lq'), ind_cw * 7.0, 100)
    mat_lw = sdiv(cagg.get('pur_lw_lq'), cagg.get('ind_lw_lq'), 100)
    mat_td = sdiv(cagg.get('pur_td_lq'), cagg.get('ind_td_lq'), 100)
    gw_cw = [float(r['h']) for r in d['cane']['gateWaitDaily14'][-7:] if r['h'] is not None]
    cw_cw = [float(r['wait_h']) for r in d['cane']['cntWaitDaily14'][-7:] if r['wait_h'] is not None]
    ch_cw = [float(r['hold_h']) for r in d['cane']['cntWaitDaily14'][-7:] if r['hold_h'] is not None]
    for sh in prs.slides[9].shapes:
        if not sh.has_text_frame:
            continue
        tx = sh.text_frame.text.strip()
        if tx == '1.09': set_shape_text(sh, fnum(ind_cw))
        elif tx.startswith('Last week: 0.87'): set_shape_text(sh, f"Last week: {fnum(ind_lw)} · till date {fnum(ind_td)}")
        elif tx == '1.04': set_shape_text(sh, fnum(cr_cw))
        elif tx.startswith('Last week: 0.97'): set_shape_text(sh, f"Last week: {fnum(cr_lw)} · till date {fnum(cr_td)}")
        elif tx == '92.20%': set_shape_text(sh, f"{fnum(mat_cw)}%")
        elif tx.startswith('Last week: 110.93%'): set_shape_text(sh, f"Last week: {fnum(mat_lw)}% · till date {fnum(mat_td)}%")
        elif tx == '11.53%': set_shape_text(sh, f"{fnum(dmr_cw.get('pol_cane'))}%")
        elif tx.startswith('Last season, same crop day: 11.97'): set_shape_text(sh, f"Last season, same crop day: {fnum(dmr_ly_cw.get('pol_cane'))}%")
        elif tx == '2.24 h' and ch_cw: set_shape_text(sh, f"{fnum(sum(ch_cw)/len(ch_cw))} h")
        elif tx.startswith('Last week: 2.21 h'): set_shape_text(sh, f"Last week: {fnum(cagg.get('cnt_hold_lw'))} h · till date {fnum(cagg.get('cnt_hold_td'))} h")
        elif tx == '5.56 h' and gw_cw: set_shape_text(sh, f"{fnum(sum(gw_cw)/len(gw_cw))} h")
        elif tx.startswith('Last week: 7.57 h'): set_shape_text(sh, f"Last week: {fnum(cagg.get('gate_wait_lw'))} h · till date {fnum(cagg.get('gate_wait_td'))} h")
        elif tx == '09.55 h' and cw_cw: set_shape_text(sh, f"{fnum(sum(cw_cw)/len(cw_cw))} h")
        elif tx.startswith('Last week: 10.58 h'): set_shape_text(sh, f"Last week: {fnum(cagg.get('cnt_wait_lw'))} h · till date {fnum(cagg.get('cnt_wait_td'))} h")
        elif tx == '18.40%' and d['cane']['brixCW'].get('avg_brix'): set_shape_text(sh, f"{fnum(d['cane']['brixCW']['avg_brix'])}%")
        elif 'target 1.00' in tx: set_shape_text(sh, f"{'On track' if ind_cw >= 1.0 else 'Off track'} · target 1.00")
        elif 'Above last season' in tx: set_shape_text(sh, f"{'On track' if (mat_cw or 0) >= 90 else 'Below'} · {fnum(mat_cw, 0)}% maturity")
        elif 'under 3 h' in tx and ch_cw: set_shape_text(sh, f"{'Steady' if sum(ch_cw)/len(ch_cw) <= 3.0 else 'Elevated'} · {'under' if sum(ch_cw)/len(ch_cw) <= 3.0 else 'above'} 3 h")
        elif 'above 8 h' in tx and cw_cw: set_shape_text(sh, f"{'On track' if sum(cw_cw)/len(cw_cw) <= 8.0 else 'Off track'} · {'under' if sum(cw_cw)/len(cw_cw) <= 8.0 else 'above'} 8 h")

    # Slide 11 & 12: KPI boxes + 14-day charts
    yb = d['dmr']['dailySeason'][-1].get('yard_bal') if d['dmr']['dailySeason'] else 0
    ly_yb = (d['dmr']['dailyLY14'][-1].get('yard_bal') or 0) / 1e5 if d['dmr'].get('dailyLY14') else None
    for sh in prs.slides[10].shapes:
        if not sh.has_text_frame: continue
        tx = sh.text_frame.text.strip()
        if tx == '1.09 LQ/day': set_shape_text(sh, f"{fnum(ind_cw)} LQ/day")
        elif tx == '1.04 LQ/day': set_shape_text(sh, f"{fnum(cr_cw)} LQ/day")
        elif tx == '0.25 LQ': set_shape_text(sh, f"{fnum((yb or 0)/1e5)} LQ")
        elif tx.startswith('Avg indent,'): set_shape_text(sh, f"Avg indent, {fmt_date(w['cwStart'])}–{fmt_date(w['cwEnd'])}")
        elif tx.startswith('Avg cane crushed,'): set_shape_text(sh, f"Avg cane crushed, {fmt_date(w['cwStart'])}–{fmt_date(w['cwEnd'])}")
        elif tx.startswith('Yard balance,'): set_shape_text(sh, f"Yard balance, {fmt_date(w['cwEnd'])} 8 AM")
        elif tx.startswith('Last season 1.11'):
            set_shape_text(sh, 'Last season: TBD')
            tint_shape(sh, 'external')
        elif tx.startswith('Last season, same day:'):
            set_shape_text(sh, f"Last season, same day: {fnum(ly_yb)}" if ly_yb is not None else 'Last season, same day: TBD')
    s11_chs = get_charts(prs.slides[10])
    if s11_chs:
        ind_map = {r['d']: float(r['ind_lq'] or 0) for r in d['cane']['indentDaily14']}
        cr_14 = d['dmr']['dailySeason'][-14:]
        update_chart(s11_chs[0], [fmt_date(r['d'], '%d %b') for r in cr_14], [
            ('Indent issued (LQ)', [ind_map.get(r['d'], 0) for r in cr_14]),
            ('Cane Crushed (LQ)', [round((r['crush_qtl'] or 0)/1e5, 3) for r in cr_14]),
        ])

    for sh in prs.slides[11].shapes:
        if not sh.has_text_frame: continue
        tx = sh.text_frame.text.strip()
        if tx.startswith('Purchased,'): set_shape_text(sh, f"Purchased, {td_days} days")
        elif tx == '29.88 LQ': set_shape_text(sh, f"{fnum(cagg.get('sup_td_lq'))} LQ")
        elif tx.startswith('2025-26, same Crop days'): set_shape_text(sh, f"2025-26, same Crop days: {fnum((dmr_ly_td.get('crush_qtl') or 0)/1e5)} LQ")
        elif tx == '59%': set_shape_text(sh, f"{int(float(cagg.get('cnt_pct_cw') or 0))}%")
        elif tx.startswith('Last Week : 58%'): set_shape_text(sh, f"Last Week : {int(float(cagg.get('cnt_pct_lw') or 0))}%")
    s12_chs = get_charts(prs.slides[11])
    if s12_chs:
        sup14 = d['cane']['supplyDaily14']
        cats = [fmt_date(r['d'], '%d %b') for r in sup14]
        ly_map = [round((r['crush_qtl'] or 0)/1e5, 3) for r in d['dmr']['dailyLY14'][:len(cats)]]
        while len(ly_map) < len(cats): ly_map.append(0)
        update_chart(s12_chs[0], cats, [
            ('Gate (LQ)', [r['gate_lq'] for r in sup14]),
            ('Centres (LQ)', [r['cnt_lq'] for r in sup14]),
            ('2025-26 same day (LQ)', ly_map),
        ])

    # Slides 13, 14, 15: Native tables replacing pasted screenshots
    if d['cane']['societyTable']:
        remove_pictures_by_min_width(prs.slides[12])
        tot_q = sum(float(r['basic_quota'] or 0) for r in d['cane']['societyTable'])
        tot_b = sum(float(r['total_bond'] or 0) for r in d['cane']['societyTable'])
        tot_s = sum(float(r['supply_qtl'] or 0) for r in d['cane']['societyTable'])
        rows13 = [[i + 1, r['society_name'], f"{int(float(r['basic_quota'] or 0)):,}", f"{int(float(r['total_bond'] or 0)):,}",
                   f"{int(float(r['supply_qtl'] or 0)):,}", f"{round(float(r['supply_qtl'] or 0)/max(float(r['total_bond'] or 1), 1)*100)}%"]
                  for i, r in enumerate(d['cane']['societyTable'][:10])]
        rows13.append(['', 'Grand Total', f"{int(tot_q):,}", f"{int(tot_b):,}", f"{int(tot_s):,}", f"{round(tot_s/max(tot_b,1)*100)}%"])
        build_native_table(prs.slides[12], Inches(0.55), Inches(1.45), Inches(12.23), Inches(5.15),
                           ['S.N.', 'Society Name', 'Basic Quota', 'Total Bond', f"Cane Supply ({fmt_date(w['cwEnd'], '%d.%m.%y')})", 'Supply %'],
                           rows13, font_size=11)

    if d['cane']['ziTable']:
        remove_pictures_by_min_width(prs.slides[13])
        rows14 = [[r['rh'] or '', r['zm'] or '', r['zi'] or '', fnum(r['area_ha']),
                   f"{int(float(r['target_qtl'] or 0)):,}", f"{int(float(r['supply_qtl'] or 0)):,}",
                   f"{round(float(r['supply_qtl'] or 0)/max(float(r['target_qtl'] or 1), 1)*100)}%"]
                  for r in d['cane']['ziTable'][:16]]
        build_native_table(prs.slides[13], Inches(0.55), Inches(1.35), Inches(12.23), Inches(5.35),
                           ['R/H', 'Z/M', 'Z/I', 'Area (Ha)', 'Target', 'Supply', 'Supply %'], rows14, font_size=10)

    if d['cane']['centreMaturity']:
        remove_pictures_by_min_width(prs.slides[14])
        cm = d['cane']['centreMaturity']
        bot10 = [[i + 1, r['center_name'], int(float(r['indent_qtl'] or 0)), f"{fnum(r['maturity_pct'])}%"] for i, r in enumerate(cm[:10])]
        top10 = [[i + 1, r['center_name'], int(float(r['indent_qtl'] or 0)), f"{fnum(r['maturity_pct'])}%"] for i, r in enumerate(reversed(cm[-10:]))]
        build_native_table(prs.slides[14], Inches(0.45), Inches(1.45), Inches(6.05), Inches(5.15), ['#', 'Bottom 10 Centres', 'Indent', 'Maturity %'], bot10, font_size=10)
        build_native_table(prs.slides[14], Inches(6.83), Inches(1.45), Inches(6.05), Inches(5.15), ['#', 'Top 10 Centres', 'Indent', 'Maturity %'], top10, font_size=10)

    # Slide 16: Recovery % KPIs + 3-season chart
    for sh in prs.slides[15].shapes:
        if not sh.has_text_frame: continue
        tx = sh.text_frame.text.strip()
        if tx.startswith('Recovery, 05'): set_shape_text(sh, f"Recovery, {fmt_date(w['cwEnd'])}")
        elif tx == '9.53%': set_shape_text(sh, f"{fnum(dmr_cw.get('rec_ds_avg'))}%")
        elif tx.startswith('Gap to 2025-26'): set_shape_text(sh, f"Gap to 2025-26, same crop day: {fnum((dmr_ly_cw.get('rec_ds_avg') or 0) - (dmr_cw.get('rec_ds_avg') or 0))}")
        elif tx.startswith('Pol in cane, 05'): set_shape_text(sh, f"Pol in cane, {fmt_date(w['cwEnd'])}")
        elif tx == '11.53%': set_shape_text(sh, f"{fnum(dmr_cw.get('pol_cane'))}%")
        elif tx.startswith('Last season, same crop day'): set_shape_text(sh, f"Last season, same crop day: {fnum(dmr_ly_cw.get('pol_cane'))}%")
    s16_chs = get_charts(prs.slides[15])
    if s16_chs:
        ds26 = d['dmr']['dailySeason']
        ds25 = d['dmr']['lyDailySeason']
        ds24 = d['dmr']['ly2DailySeason']
        n_total = len(ds26)
        step = max(n_total // 10, 1)
        idxs = sorted(set(list(range(0, n_total, step)) + ([n_total - 1] if n_total else [])))
        cats = [fmt_date(ds26[i]['d'], '%d-%b') for i in idxs]
        update_chart(s16_chs[0], cats, [
            ('24-25', [ds24[i]['rec_ds'] if i < len(ds24) else None for i in idxs]),
            ('25-26', [ds25[i]['rec_ds'] if i < len(ds25) else None for i in idxs]),
            ('26-27', [ds26[i]['rec_ds'] for i in idxs]),
        ])

    # Slide 17: Neighbouring Mills Pol / Recovery (from Slide 8 nearby input or zeroed + Manual input required)
    s17_chs = get_charts(prs.slides[16])
    s8_nb17 = man.get('slide8_nearby') or {}
    s17_ty = s8_nb17.get('pol_cane') or {}
    s17_ly = s8_nb17.get('ly_pol_cane') or {}
    if s17_chs:
        clear_val_axis_bounds(s17_chs[0], clear_min=True, clear_max=True)
        if any(str(s17_ty.get(m) or '').strip() for m in ('gola', 'kumbhi', 'hargaon')):
            update_chart(s17_chs[0], ['Aira', 'Gola', 'Kumbhi', 'Hargaon'], [
                ('2026-27', [safe_float(dmr_td.get('pol_cane')), safe_float(s17_ty.get('gola')), safe_float(s17_ty.get('kumbhi')), safe_float(s17_ty.get('hargaon'))]),
                ('2025-26', [safe_float(dmr_ly_td.get('pol_cane')), safe_float(s17_ly.get('gola')), safe_float(s17_ly.get('kumbhi')), safe_float(s17_ly.get('hargaon'))]),
            ])
        else:
            np_rows = [r for r in rows_to_lists(man.get('neighbouring_pol'), keys=['mill', 'lw_pol', 'cw_pol', 'todate_pol', 'recovery_pct']) if len(r) >= 2 and r[0] and any(str(x or '').strip() for x in r[1:])]
            if np_rows:
                update_chart(s17_chs[0], [str(r[0]) for r in np_rows], [
                    ('2026-27', [safe_float(r[1]) for r in np_rows]),
                    ('2025-26', [safe_float(r[2]) if len(r) > 2 else 0.0 for r in np_rows]),
                ])
            else:
                mills_def = ['Ramgarh', 'Gularia', 'Kumbhi', 'Lakhimpur', 'Aira', 'Khambarkhera', 'Gola', 'Ajbapur', 'Hargaon', 'Nigohi', 'Maqsudapur', 'Rupapur']
                update_chart(s17_chs[0], mills_def, [('2026-27', [0.0]*len(mills_def)), ('2025-26', [0.0]*len(mills_def))])
                for sh in prs.slides[16].shapes:
                    if sh.has_text_frame and ('Neighbouring' in sh.text_frame.text or 'Pol' in sh.text_frame.text):
                        set_shape_text(sh, f"{sh.text_frame.text.strip()} (Manual input required)")
                    break
            add_manual_input_note(prs.slides[16], 'modal', 'Manual Input Required (Yellow): Excel Supplement -> Neighbouring_Pol sheet')

    # Slide 18 & 19: Logistics charts + Slide 18 headline
    s18_chs = get_charts(prs.slides[17])
    if s18_chs and d['cane']['gateModeCW']:
        gm = d['cane']['gateModeCW']
        update_chart(s18_chs[0], [r['sup_mod'] for r in gm], [('Current Week (h)', [r['h'] or 0 for r in gm])])
        gm_map = {r['sup_mod']: r['h'] for r in gm}
        q63 = gm_map.get('63 QTROLLY')
        for sh in prs.slides[17].shapes:
            if sh.has_text_frame and '63-qtl trolleys' in sh.text_frame.text:
                set_shape_text(sh, f"63-qtl trolleys wait {fnum(q63, 1)} h at the gate ({fmt_date(w['cwStart'])}–{fmt_date(w['cwEnd'])})")
    s19_chs = get_charts(prs.slides[18])
    if s19_chs:
        gw_map = {r['d']: r['h'] for r in d['cane']['gateWaitDaily14']}
        cw_map = {r['d']: r['wait_h'] for r in d['cane']['cntWaitDaily14']}
        dates14 = sorted(set(gw_map) | set(cw_map))[-14:]
        update_chart(s19_chs[0], [fmt_date(dt, '%d %b') for dt in dates14], [
            ('Gate vehicles – avg yard wait (h)', [gw_map.get(dt) for dt in dates14]),
            ('Centre trucks – avg yard wait (h)', [cw_map.get(dt) for dt in dates14]),
            ('8 h standard (h)', [8.0 for _ in dates14]),
        ])
    if len(s19_chs) >= 2 and d['cane'].get('cntStages'):
        stgs = d['cane']['cntStages']
        update_chart(s19_chs[1], [r['label'] for r in stgs], [
            ('Centre hold (h)', [r.get('hold_h') or 0 for r in stgs]),
            ('Transit (h)', [r.get('transit_h') or 0 for r in stgs]),
            ('Yard wait (h)', [r.get('yard_h') or 0 for r in stgs]),
            ('Unloading (h)', [r.get('unload_h') or 0 for r in stgs]),
        ])

    # Clear external/manual tables to yellow TBD (Option 1), then apply Excel supplement if uploaded
    for idx in (19, 21, 22, 27, 44, 87, 88):
        for t in get_tables(prs.slides[idx]):
            clear_table_to_tbd(t, 1, 0, len(t.columns) - 1, missing_kind='external' if idx == 44 else 'modal')
    if apply_manual_rows(get_tables(prs.slides[19])[0], man.get('loader_breakdowns'), start_row=1, start_col=0, keys=['centre', 'loader', 'date', 'hours', 'reason'], clear_rest=True) if get_tables(prs.slides[19]) else False:
        pass
    else:
        add_manual_input_note(prs.slides[19], 'modal', 'Manual Input Required (Yellow): Modal -> Cane -> Loader Breakdowns')
    if apply_manual_rows(get_tables(prs.slides[21])[0], man.get('call_centre'), start_row=1, start_col=0, keys=['category', 'calls', 'resolved', 'pending', 'remarks'], clear_rest=True) if get_tables(prs.slides[21]) else False:
        pass
    else:
        add_manual_input_note(prs.slides[21], 'modal', 'Manual Input Required (Yellow): Modal -> Cane -> Call Centre')
    if apply_manual_rows(get_tables(prs.slides[22])[0], man.get('cane_payment_mills'), start_row=1, start_col=0, keys=['mill', 'season_24_25', 'season_25_26', 'season_26_27', 'remarks'], clear_rest=True) if get_tables(prs.slides[22]) else False:
        pass
    else:
        add_manual_input_note(prs.slides[22], 'modal', 'Manual Input Required (Yellow): Modal -> Cane -> Cane Payment Mills')
    if apply_manual_rows(get_tables(prs.slides[27])[0], man.get('kolhu_crushers'), start_row=2, start_col=0, keys=['zone', 'total_kolhus', 'running', 'rate_qtl', 'remarks'], clear_rest=True) if get_tables(prs.slides[27]) else False:
        t28 = get_tables(prs.slides[27])[0]
        for ri in range(1, len(t28.rows)):
            for ci in range(len(t28.columns)):
                if t28.cell(ri, ci).text.strip() == 'TBD':
                    set_cell_text(t28.cell(ri, ci), '-')
    else:
        add_manual_input_note(prs.slides[27], 'modal', 'Manual Input Required (Yellow): Modal -> Cane -> Kolhu Crushers')
    add_manual_input_note(prs.slides[44], 'external', 'Manual Input Required (Red): Modal -> Engineering -> Major Stoppages / Capex Status')
    nm_rows = rows_to_lists(man.get('near_miss_obs'), keys=['date', 'area', 'observation', 'severity', 'action', 'status'])
    if nm_rows:
        if get_tables(prs.slides[87]):
            t88 = get_tables(prs.slides[87])[0]
            apply_manual_rows(t88, [[i + 1] + r[:6] for i, r in enumerate(nm_rows[:4])], start_row=2, start_col=0, clear_rest=True)
            for ri in range(1, len(t88.rows)):
                for ci in range(len(t88.columns)):
                    if t88.cell(ri, ci).text.strip() == 'TBD':
                        set_cell_text(t88.cell(ri, ci), '')
        if get_tables(prs.slides[88]):
            t89 = get_tables(prs.slides[88])[0]
            if len(nm_rows) > 4:
                apply_manual_rows(t89, [[i + 1] + r[:6] for i, r in enumerate(nm_rows[4:8])], start_row=2, start_col=0, clear_rest=True)
            else:
                for ri in range(1, len(t89.rows)):
                    for ci in range(len(t89.columns)):
                        set_cell_text(t89.cell(ri, ci), '')
            for ri in range(1, len(t89.rows)):
                for ci in range(len(t89.columns)):
                    if t89.cell(ri, ci).text.strip() == 'TBD':
                        set_cell_text(t89.cell(ri, ci), '')
    elif not (d.get('ehs', {}).get('nearMiss')):
        add_manual_input_note(prs.slides[87], 'modal', 'Manual Input Required (Yellow): Log EHS Near-Miss in DigiLog or Modal -> Distillery & EHS')
        add_manual_input_note(prs.slides[88], 'modal', 'Manual Input Required (Yellow): Log EHS Near-Miss in DigiLog or Modal -> Distillery & EHS')

    # Replace pasted WMF table screenshots on Slides 21, 24, 26, 27 with native tables
    remove_pictures_by_min_width(prs.slides[20])
    t21 = build_native_table(prs.slides[20], Inches(0.52), Inches(3.25), Inches(12.10), Inches(3.10),
                       ['S.No.', 'Truck No.', 'Date', 'Location', 'Reason', 'Action Taken'],
                       [['-', 'No accidents / TBD', fmt_date(w['cwStart']), '-', '-', '-']], font_size=10)
    set_cell_text(t21.cell(1, 1), 'No accidents / TBD', missing_kind='external')
    for k_idx in (4, 7, 10, 13):
        if len(prs.slides[20].shapes) > k_idx and prs.slides[20].shapes[k_idx].has_text_frame:
            set_shape_text(prs.slides[20].shapes[k_idx], 'TBD')
            tint_shape(prs.slides[20].shapes[k_idx], 'external')
    if len(prs.slides[21].shapes) > 9 and prs.slides[21].shapes[9].has_text_frame and not man.get('call_centre'):
        set_shape_text(prs.slides[21].shapes[9], 'TBD')
        tint_shape(prs.slides[21].shapes[9], 'modal')
    add_manual_input_note(prs.slides[20], 'external', 'Manual Input Required (Red): Road Accidents / Safety Log (Modal -> Cane)')
    remove_pictures_by_min_width(prs.slides[23])
    t24 = build_native_table(prs.slides[23], Inches(0.55), Inches(1.50), Inches(12.23), Inches(3.20),
                       ['Region / Zone', 'Autumn Target (Ha)', 'Actual Planting (Ha)', 'Progress %'],
                       [['Grand Total', 'TBD', 'TBD', 'TBD']], font_size=11)
    clear_cells_to_tbd(t24, [1], [1, 2, 3], missing_kind='external')
    add_manual_input_note(prs.slides[23], 'external', 'Manual Input Required (Red): Autumn Cane Planting Progress (Modal -> Cane)')
    remove_pictures_by_min_width(prs.slides[25])
    gps = man.get('gps') or {}
    gf = int(safe_float(gps.get('feeding'))); gi = int(safe_float(gps.get('installed'))); ga = int(safe_float(gps.get('active')))
    t26 = build_native_table(prs.slides[25], Inches(8.60), Inches(5.55), Inches(4.20), Inches(1.05),
                       ['Feeding', 'GPS Inst', 'Active', 'Balance', 'Inst %'],
                       [[gf or 'TBD', gi or 'TBD', ga or 'TBD', max(gf - gi, 0) if gf else 'TBD', f"{round(gi/gf*100)}%" if gf else 'TBD']], font_size=9)
    if len(prs.slides[25].shapes) > 6 and prs.slides[25].shapes[6].has_text_frame:
        if gf:
            inst_p = round(gi / gf * 100)
            act_p = round(ga / max(gi, 1) * 100) if gi else 0
            _set_text_clear_tint(prs.slides[25].shapes[6], f"{inst_p}% of feeding trucks have GPS installed ({gi} of {gf})\n{act_p}% of installed units are active ({ga} of {gi})\n{max(gf - gi, 0)} trucks still to be fitted")
        else:
            set_shape_text(prs.slides[25].shapes[6], 'TBD (Enter GPS numbers in Modal -> Cane)')
            tint_shape(prs.slides[25].shapes[6], 'modal')
    if not gf:
        clear_cells_to_tbd(t26, [1], [0, 1, 2, 3, 4], missing_kind='modal')
        add_manual_input_note(prs.slides[25], 'modal', 'Manual Input Required (Yellow): Modal -> Cane -> GPS Fleet Tracking')
    s26_chs = get_charts(prs.slides[25])
    if s26_chs:
        update_chart(s26_chs[0], ['Trucks feeding', 'GPS installed', 'GPS active', 'Balance to install'], [
            ('Trucks (nos.)', [gf, gi, ga, max(gf - gi, 0)]),
        ])
    remove_pictures_by_min_width(prs.slides[26])
    t27 = build_native_table(prs.slides[26], Inches(0.55), Inches(1.50), Inches(12.23), Inches(3.20),
                       ['Region / Zone', 'Total Queries', 'Resolved', 'Active'],
                       [['Grand Total', 'TBD', 'TBD', 'TBD']], font_size=11)
    clear_cells_to_tbd(t27, [1], [1, 2, 3], missing_kind='external')
    add_manual_input_note(prs.slides[26], 'external', 'Manual Input Required (Red): Saksham App Grower Queries (not in DigiLog)')

    # Replace weekly plant/event/app photos (never leak old 06-12-2026 photos!)
    photos = man.get('photos') or {}
    tbt_photos = []
    for row in d.get('ehs', {}).get('tbt') or []:
        for k in ('session_photo', 'attendance_sheet_photo', 'session_photo_2'):
            if row.get(k): tbt_photos.append(row[k])
    replace_slide_pictures(prs.slides[24], photos.get('slide25') or [], 'Ganna Doctor App Screenshot')
    replace_slide_pictures(prs.slides[28], photos.get('slide29') or [], 'Cane Event Photo')
    replace_slide_pictures(prs.slides[29], photos.get('slide30') or [], 'Cane Field Visit Photo')
    replace_slide_pictures(prs.slides[42], photos.get('slide43') or [], 'Engineering RCA Photo')
    replace_slide_pictures(prs.slides[43], photos.get('slide44') or [], 'Engineering SCADA Screenshot')
    replace_slide_pictures(prs.slides[73], photos.get('slide74') or [], 'Power Thermal Camera Photo')
    replace_slide_pictures(prs.slides[85], (tbt_photos[:2] or photos.get('slide86') or []), 'Distillery TBT Photo / Sheet')
    replace_slide_pictures(prs.slides[86], (tbt_photos[2:4] or photos.get('slide87') or []), 'Distillery TBT Photo / Sheet')

    # Slides 29 & 30: Clear stale 06-12-2026 DCO captions to Yellow TBD
    for s_idx, msg in [
        (28, 'Manual Input Required (Yellow): Update Cane Event photo caption in Modal -> Cane'),
        (29, 'Manual Input Required (Yellow): Update Field Visit photo caption in Modal -> Cane'),
    ]:
        sl = prs.slides[s_idx]
        if len(sl.shapes) > 1 and sl.shapes[1].has_text_frame:
            set_shape_text(sl.shapes[1], 'TBD (Update caption manually)')
            tint_shape(sl.shapes[1], 'modal')
        add_manual_input_note(sl, 'modal', msg)

    # Slide 46: Long Delivery Items list (tint Red + callout)
    s46 = prs.slides[45]
    if len(s46.shapes) > 3 and s46.shapes[3].has_text_frame:
        tint_shape(s46.shapes[3], 'external')
    add_manual_input_note(s46, 'external', 'Manual Input Required (Red): Long Delivery Items list with Purchase specs (not in DigiLog)')

    # Populate EHS Near-Miss tables (Slides 88-89) from ehs_near_miss if entered
    nms = d.get('ehs', {}).get('nearMiss') or []
    if nms:
        t89 = get_tables(prs.slides[88])
        if t89:
            for i, r in enumerate(nms[:4], 2):
                if i < len(t89[0].rows):
                    set_cell_text(t89[0].cell(i, 1), r.get('d') or '')
                    set_cell_text(t89[0].cell(i, 2), r.get('description') or r.get('hazard_identified') or '')
                    set_cell_text(t89[0].cell(i, 3), r.get('location') or '')
                    set_cell_text(t89[0].cell(i, 4), r.get('treatment_given') or '')
                    set_cell_text(t89[0].cell(i, 7), 'Logged in DigiLog')

    for idx, repl in [
        (19, ('Loader breakdowns:', 'Loader breakdowns (Manual input required)')),
        (23, ('Autumn planting:', 'Autumn planting status (Manual input required)')),
        (25, ('GPS fitted on', f"GPS fitted on {gi}/{gf} trucks ({ga} active)" if gf else 'Logistics GPS tracking (Manual input required)')),
        (26, ('Saksham App queries:', 'Saksham App grower queries (Manual input required)')),
    ]:
        for sh in prs.slides[idx].shapes:
            if sh.has_text_frame and repl[0] in sh.text_frame.text:
                set_shape_text(sh, repl[1])

    # Slides 32–42: Engineering (standardized to Sat-Fri)
    ds_all = d['dmr']['dailySeason']
    max_day = max(ds_all, key=lambda r: float(r.get('crush_qtl') or 0)) if ds_all else {'d': w['cwEnd'], 'crush_qtl': 0}
    mtd_cr = d['dmr']['mtd'].get('crush_qtl') or 0
    mtd_d = max(int(d['dmr']['mtd'].get('days') or 1), 1)
    td_cr = dmr_td.get('crush_qtl') or 0
    cw_cr = dmr_cw.get('crush_qtl') or 0
    for sh in prs.slides[31].shapes:
        if not sh.has_text_frame: continue
        tx = sh.text_frame.text
        if 'Highest Daily' in tx: set_shape_text(sh, f"Highest Daily Crush: {fnum((max_day.get('crush_qtl') or 0)/1e5, 3)} L Qtls ({fmt_date(max_day['d'], '%d %b %Y')})")
        elif 'Month' in tx and 'Average Crush Rate' in tx: set_shape_text(sh, f"Month Average Crush Rate {fnum(mtd_cr/(mtd_d*1e5))} L Qtls/Day")
        elif 'Total Crush' in tx and 'Month Total' in tx: set_shape_text(sh, f"MTD Total Crush {fnum(mtd_cr/1e5, 3)} L Qtls @ {fnum(mtd_cr/(mtd_d*1e5))} L/Day")
        elif 'Season 26-27' in tx and 'Total Crush' in tx: set_shape_text(sh, f"Season 26-27 Total Crush {fnum(td_cr/1e5, 3)} L Qtls @ {fnum(td_cr/(td_days*1e5), 3)} L/Day")
        elif 'Nov 26-27' in tx and 'Total Crush' in tx: set_shape_text(sh, f"{fmt_date(w['cwEnd'], '%b %y')} Total Crush {fnum(mtd_cr/1e5, 2)} L Qtls. @ {fnum(mtd_cr/(mtd_d*1e5))} L/Day")
    s32_t = get_tables(prs.slides[31])
    if s32_t:
        wom_col = min(max(((int(w['cwEnd'][8:10]) - 1) // 7) + 1, 1), 4)
        for c in range(1, 5):
            set_cell_text(s32_t[0].cell(1, c), '-')
            set_cell_text(s32_t[0].cell(2, c), '-')
        set_cell_text(s32_t[0].cell(1, wom_col), fnum(cw_cr/1e5, 3)); set_cell_text(s32_t[0].cell(1, 5), fnum(mtd_cr/1e5, 3))
        set_cell_text(s32_t[0].cell(2, wom_col), fnum(cw_cr/(cw_days*1e5), 3)); set_cell_text(s32_t[0].cell(2, 5), fnum(mtd_cr/(mtd_d*1e5), 3))

    wks = [ds_all[i:i+7] for i in range(0, len(ds_all), 7)]
    wks_view = wks[-10:]
    s33_chs = get_charts(prs.slides[32])
    if s33_chs and wks_view:
        start_w = max(len(wks) - len(wks_view), 0)
        update_chart(s33_chs[0], [f"Week {start_w + i + 1}" for i in range(len(wks_view))], [
            ('Crush (Qtl)', [sum(float(r.get('crush_qtl') or 0) for r in wk) for wk in wks_view]),
        ])
    for sh in prs.slides[32].shapes:
        if not sh.has_text_frame: continue
        tx = sh.text_frame.text.strip()
        if tx.startswith('HIGHEST DAILY CRUSH'): set_shape_text(sh, f"HIGHEST DAILY CRUSH ({fmt_date(max_day['d']).upper()})")
        elif tx == '1.045 L Qtls.': set_shape_text(sh, f"{fnum((max_day.get('crush_qtl') or 0)/1e5, 3)} L Qtls.")
        elif tx.startswith('WEEK 4 AVG CRUSH'): set_shape_text(sh, f"WEEK {len(wks)} AVG CRUSH RATE")
        elif tx == '1.034 L/Day': set_shape_text(sh, f"{fnum(cw_cr/(cw_days*1e5), 3)} L/Day")
        elif tx == '30.625L Qtls.': set_shape_text(sh, f"{fnum(td_cr/1e5, 3)} L Qtls.")
        elif tx == '7.235 L (1.034 L/Day)': set_shape_text(sh, f"{fnum(cw_cr/1e5, 3)} L ({fnum(cw_cr/(cw_days*1e5), 3)} L/Day)")
    for wi, sh_idx in enumerate([8, 9, 10, 11]):
        if wi < len(wks) and sh_idx < len(prs.slides[32].shapes) and prs.slides[32].shapes[sh_idx].has_text_frame:
            wk_cr = sum(float(r.get('crush_qtl') or 0) for r in wks[wi])
            set_shape_text(prs.slides[32].shapes[sh_idx], f"{fnum(wk_cr/1e5, 2)} L ({fnum(wk_cr/(max(len(wks[wi]),1)*1e5), 2)}/Day)")

    for sh in prs.slides[33].shapes:
        if not sh.has_text_frame: continue
        tx = sh.text_frame.text.strip()
        if 'MILLING RAMP-UP' in tx: set_shape_text(sh, f"{td_days}-DAY MILLING RAMP-UP ({fmt_date(w['tdStart']).upper()} – {fmt_date(w['cwEnd'], '%d %b %Y').upper()})")
        elif 'Daily Crush Qtls/Day' in tx: set_shape_text(sh, f"Daily Crush Qtls/Day (Avg-{fnum(td_cr/(td_days*1e5), 3)} L / Day)")
    s34_chs = get_charts(prs.slides[33])
    if s34_chs:
        ds34 = ds_all[-35:]
        update_chart(s34_chs[0], [str(r['crop_day'] or i + 1) for i, r in enumerate(ds34)], [
            ('Daily Crush (Qtl)', [r['crush_qtl'] for r in ds34]),
        ])

    # Clear Slide 35 (Engineering Season Comparison) current-season col 3 + tint commentary Red
    s35_t = get_tables(prs.slides[34])
    if len(prs.slides[34].shapes) > 3 and prs.slides[34].shapes[3].has_text_frame:
        tint_shape(prs.slides[34].shapes[3], 'external')
    if s35_t:
        clear_cells_to_tbd(s35_t[0], range(1, len(s35_t[0].rows)), [3], missing_kind='external')
        add_manual_input_note(prs.slides[34], 'external', 'Manual Input Required (Red): Engineering Season Comparison 26-27 & Commentary (not in DigiLog)')

    s38_t = get_tables(prs.slides[37])
    if s38_t:
        t = s38_t[0]
        clear_cells_to_tbd(t, [2, 4, 5, 6, 7, 8, 11, 12, 13, 14], [4, 5, 6, 7], missing_kind='external')
        add_manual_input_note(prs.slides[37], 'external', 'Manual Input Required (Red): Unlogged Engineering rows (Hours Utilized, Stoppages, Fibre/Power)')
        set_cell_text(t.cell(1, 4), fnum(cw_cr/1e5, 3)); set_cell_text(t.cell(1, 5), fnum((dmr_lw.get('crush_qtl') or 0)/1e5, 3))
        set_cell_text(t.cell(1, 6), fnum(td_cr/1e5, 3)); set_cell_text(t.cell(1, 7), fnum((dmr_ly_td.get('crush_qtl') or 0)/1e5, 3))
        set_cell_text(t.cell(3, 4), fnum(d['mill']['hrsCW'])); set_cell_text(t.cell(3, 5), fnum(d['mill']['hrsLW']))
        set_cell_text(t.cell(3, 6), fnum(d['mill']['hrsTD'])); set_cell_text(t.cell(3, 7), fnum(d['mill']['hrsLYTD']))
        set_cell_text(t.cell(9, 4), fnum(dmr_cw.get('bag_pol'))); set_cell_text(t.cell(9, 5), fnum(dmr_lw.get('bag_pol')))
        set_cell_text(t.cell(9, 6), fnum(dmr_td.get('bag_pol'))); set_cell_text(t.cell(9, 7), fnum(dmr_ly_td.get('bag_pol')))
        set_cell_text(t.cell(10, 4), fnum(dmr_cw.get('bag_moist'))); set_cell_text(t.cell(10, 5), fnum(dmr_lw.get('bag_moist')))
        set_cell_text(t.cell(10, 6), fnum(dmr_td.get('bag_moist'))); set_cell_text(t.cell(10, 7), fnum(dmr_ly_td.get('bag_moist')))

    s39_t = get_tables(prs.slides[38])
    engg = man.get('engg') or {}
    if s39_t:
        t = s39_t[0]
        clear_cells_to_tbd(t, [7, 8, 9, 10, 11, 22, 23, 24], [4], missing_kind='external')
        set_cell_text(t.cell(12, 4), engg.get('prep_index') or 'TBD', missing_kind=None if engg.get('prep_index') else 'modal')
        set_cell_text(t.cell(13, 4), engg.get('primary_ext') or 'TBD', missing_kind=None if engg.get('primary_ext') else 'modal')
        if not (engg.get('prep_index') and engg.get('primary_ext')):
            add_manual_input_note(prs.slides[38], 'modal', 'Manual Input Required — Yellow: Modal -> Engineering (PI% & PE%) | Red: Unlogged Stoppage/Grease/Power')
        for ri, v in [(2, fnum(td_cr/1e5, 3)), (5, td_days), (6, int(round(td_cr/td_days))),
                      (14, fnum(dmr_td.get('me'))), (15, fnum(dmr_td.get('rme'))),
                      (16, fnum(dmr_td.get('bag_pct_cane'))), (17, fnum(dmr_td.get('bag_pol'))),
                      (18, fnum(dmr_td.get('bag_moist'))), (19, fnum(dmr_td.get('imb_pct_cane'))),
                      (20, fnum(dmr_td.get('imb_pct_fibre'))), (21, fnum(dmr_td.get('dmf')))]:
            if ri < len(t.rows):
                set_cell_text(t.cell(ri, 4), v)

    s40_chs = get_charts(prs.slides[39])
    if len(s40_chs) >= 3 and wks_view:
        start_w = max(len(wks) - len(wks_view), 0)
        wcats = [f"Week {start_w + i + 1}" for i in range(len(wks_view))]
        update_chart(s40_chs[1], wcats, [('Pol % Bagasse', [sum(float(r.get('bag_pol') or 0) for r in wk)/len(wk) for wk in wks_view])])
        update_chart(s40_chs[2], wcats, [('Target', [50.0]*len(wks_view)), ('Moisture % Bagasse', [sum(float(r.get('bag_moist') or 0) for r in wk)/len(wk) for wk in wks_view])])

    s41_t = get_tables(prs.slides[40])
    if s41_t:
        t = s41_t[0]
        set_cell_text(t.cell(2, 3), engg.get('prep_index') or 'TBD', missing_kind=None if engg.get('prep_index') else 'modal')
        if not engg.get('prep_index'):
            add_manual_input_note(prs.slides[40], 'modal', 'Manual Input Required (Yellow): Modal -> Engineering -> Preparatory Index %')
        for ri, c_v, l_v in [(3, dmr_td.get('me'), dmr_ly_td.get('me')), (4, dmr_td.get('rme'), dmr_ly_td.get('rme')),
                             (5, dmr_td.get('bag_pol'), dmr_ly_td.get('bag_pol')), (6, dmr_td.get('bag_moist'), dmr_ly_td.get('bag_moist'))]:
            set_cell_text(t.cell(ri, 3), fnum(c_v)); set_cell_text(t.cell(ri, 4), fnum(l_v))

    s42_tbls = get_tables(prs.slides[41])
    if s42_tbls:
        t42 = s42_tbls[0]
        stops = d['mill']['stoppages']
        tot_h = sum(float(s.get('hrs') or 0) for s in stops)
        for i in range(1, len(t42.rows) - 1):
            if i <= len(stops):
                st_r = stops[i - 1]
                row_vals = [i, st_r['d'], 'Mechanical', st_r['section'] or '', st_r['machinery'] or '',
                            'Forced', 'Engineering', str(st_r['start_time'])[11:16], str(st_r['end_time'])[11:16],
                            fnum(st_r['hrs']), st_r['remarks'] or '']
                for ci, v in enumerate(row_vals):
                    if ci < len(t42.columns): set_cell_text(t42.cell(i, ci), v)
            else:
                for ci in range(len(t42.columns)): set_cell_text(t42.cell(i, ci), '')
        set_cell_text(t42.cell(len(t42.rows) - 1, 9), fnum(tot_h))

    # Slides 49, 50, 51, 53: Production
    s49_chs = get_charts(prs.slides[48])
    td_ds_lq = (dmr_td.get('sugar_ds_qtl') or 0) / 1e5
    td_rs_lq = (dmr_td.get('sugar_ref_qtl') or 0) / 1e5
    td_tot_lq = td_ds_lq + td_rs_lq
    for sh in prs.slides[48].shapes:
        if not sh.has_text_frame: continue
        tx = sh.text_frame.text.strip()
        if tx == '12.30%': set_shape_text(sh, f"{fnum(td_tot_lq/20.41*100)}%")
        elif tx.startswith('Till Date Prod-'):
            sh.left = Inches(0.12); sh.top = Inches(2.12); sh.width = Inches(1.85); sh.height = Inches(0.75)
            sh.text_frame.word_wrap = True
            set_shape_text(sh, f"Till Date: {fnum(td_tot_lq)} LQ\nTarget: 20.41 LQ")
            for p in sh.text_frame.paragraphs:
                p.alignment = PP_ALIGN.CENTER
                for r in p.runs: r.font.size = Pt(9.5)
        elif tx == '14.53%': set_shape_text(sh, f"{fnum(td_rs_lq/10.26*100)}%")
        elif tx.startswith('Till Date') and 'RS Bagging' in tx:
            sh.left = Inches(2.25); sh.top = Inches(2.12); sh.width = Inches(1.85); sh.height = Inches(0.75)
            sh.text_frame.word_wrap = True
            set_shape_text(sh, f"RS Bagging: {fnum(td_rs_lq)} LQ\nTarget: 10.26 LQ")
            for p in sh.text_frame.paragraphs:
                p.alignment = PP_ALIGN.CENTER
                for r in p.runs: r.font.size = Pt(9.5)
        elif tx == '10.07%': set_shape_text(sh, f"{fnum(td_ds_lq/10.15*100)}%")
        elif tx.startswith('Till Date') and 'DS Bagging' in tx:
            sh.left = Inches(4.45); sh.top = Inches(2.12); sh.width = Inches(1.85); sh.height = Inches(0.75)
            sh.text_frame.word_wrap = True
            set_shape_text(sh, f"DS Bagging: {fnum(td_ds_lq)} LQ\nTarget: 10.15 LQ")
            for p in sh.text_frame.paragraphs:
                p.alignment = PP_ALIGN.CENTER
                for r in p.runs: r.font.size = Pt(9.5)
    if len(s49_chs) >= 4:
        update_chart(s49_chs[0], ['Achieved', 'Balance'], [('Total', [round(td_tot_lq/20.41*100, 2), max(round(100-td_tot_lq/20.41*100, 2), 0)])])
        update_chart(s49_chs[1], ['Achieved', 'Balance'], [('RS', [round(td_rs_lq/10.26*100, 2), max(round(100-td_rs_lq/10.26*100, 2), 0)])])
        update_chart(s49_chs[2], ['Achieved', 'Balance'], [('DS', [round(td_ds_lq/10.15*100, 2), max(round(100-td_ds_lq/10.15*100, 2), 0)])])
        update_chart(s49_chs[3], ['Sugar Recovery CH – RS(%)', 'Sugar Recovery CH – DS(%)'], [
            ('Target', [11.34, 11.34]),
            ('This week', [dmr_cw.get('rec_ref_avg'), dmr_cw.get('rec_ds_avg')]),
            ('Last week', [dmr_lw.get('rec_ref_avg'), dmr_lw.get('rec_ds_avg')]),
            ('Till date', [dmr_td.get('rec_ref_avg'), dmr_td.get('rec_ds_avg')]),
        ])

    s50_t = get_tables(prs.slides[49])
    if s50_t:
        t = s50_t[0]
        clear_cells_to_tbd(t, [4, 5, 7], [2, 3, 4], missing_kind='external')
        clear_cells_to_tbd(t, [8, 9, 10], [3, 4], missing_kind='external')
        add_manual_input_note(prs.slides[49], 'external', 'Manual Input Required (Red): Unlogged Sugar Quality & LW/TD Steam/Power rows (not in DigiLog)')
        set_cell_text(t.cell(2, 2), fnum(d['lab']['rsLabCW'].get('cmol_pur'))); set_cell_text(t.cell(2, 3), fnum(d['lab']['rsLabLW'].get('cmol_pur'))); set_cell_text(t.cell(2, 4), fnum(d['lab']['rsLabTD'].get('cmol_pur')))
        set_cell_text(t.cell(3, 2), fnum(d['lab']['dsLabCW'].get('cmol_pur'))); set_cell_text(t.cell(3, 3), fnum(d['lab']['dsLabLW'].get('cmol_pur'))); set_cell_text(t.cell(3, 4), fnum(d['lab']['dsLabTD'].get('cmol_pur')))
        set_cell_text(t.cell(6, 2), fnum(dmr_cw.get('fcake_pol_pct'))); set_cell_text(t.cell(6, 3), fnum(dmr_lw.get('fcake_pol_pct'))); set_cell_text(t.cell(6, 4), fnum(dmr_td.get('fcake_pol_pct')))
        stm_sug_cw = sdiv((st_cw.get('sug_stm150') or 0) + (st_cw.get('sug_stm70') or 0), dmr_cw.get('sugar_prod_qtl'), 1000)
        stm_cane_cw = sdiv((st_cw.get('sug_stm150') or 0) + (st_cw.get('sug_stm70') or 0), dmr_cw.get('crush_qtl'), 1000)
        pwr_sug_cw = sdiv(pw_cw.get('sugar_con_mwh'), dmr_cw.get('sugar_prod_qtl'), 1000)
        set_cell_text(t.cell(8, 2), fnum(stm_sug_cw, 0)); set_cell_text(t.cell(9, 2), fnum(stm_cane_cw)); set_cell_text(t.cell(10, 2), fnum(pwr_sug_cw))

    s51_chs = get_charts(prs.slides[50])
    ops = d['lab']['opsCW']
    if len(s51_chs) >= 2 and ops:
        ds_act = int(round(float(ops.get('dsl') or 0) + float(ops.get('dsm') or 0) + float(ops.get('dss') or 0)))
        rs_act = int(round(float(ops.get('rsl') or 0) + float(ops.get('rsm') or 0) + float(ops.get('rss') or 0) + float(ops.get('pharma') or 0)))
        for sh in prs.slides[50].shapes:
            if not sh.has_text_frame: continue
            tx = sh.text_frame.text.strip()
            if '32,512' in tx: set_shape_text(sh, f"Actual {ds_act:,} Qtl")
            elif '36,709' in tx: set_shape_text(sh, f"Actual {rs_act:,} Qtl")
            elif 'Plan 16,96' in tx:
                set_shape_text(sh, f"Plan TBD -> Actual {int(round(float(ops.get('pharma') or 0))):,} Qtl")
                tint_shape(sh, 'external')
        update_chart(s51_chs[0], ['L', 'M', 'S'], [('Actual', [ops.get('dsl') or 0, ops.get('dsm') or 0, ops.get('dss') or 0])])
        update_chart(s51_chs[1], ['L', 'M', 'S', 'Pharma'], [('Actual', [ops.get('rsl') or 0, ops.get('rsm') or 0, ops.get('rss') or 0, ops.get('pharma') or 0])])

    # Slide 52: Production Plan (zero charts & tint projection boxes Red + callout)
    s52 = prs.slides[51]
    for i in (4, 7, 9, 12, 15, 17, 19, 21, 24):
        if i < len(s52.shapes) and s52.shapes[i].has_text_frame:
            tint_shape(s52.shapes[i], 'external')
    s52_chs = get_charts(s52)
    if len(s52_chs) >= 3:
        update_chart(s52_chs[0], ['M', 'S'], [('Plan', [0.0, 0.0])])
        update_chart(s52_chs[1], ['L', 'M', 'S', 'Pharma'], [('Plan', [0.0, 0.0, 0.0, 0.0])])
        update_chart(s52_chs[2], ['Pharma', '5 kg', '1 kg', '100 g', '250 g', '500 g', 'Sachet', '10 kg'], [('Plan', [0.0]*8)])
    add_manual_input_note(s52, 'external', 'Manual Input Required (Red): Monthly Production Plan Projections & Grade Splits (not in DigiLog)')

    s53_chs = get_charts(prs.slides[52])
    sa = d['lab']['sa']
    if len(s53_chs) >= 2:
        ds_sers = [
            ('This week', [sa['cw'].get('dsm'), sa['cw'].get('dss')]),
            ('Last week', [sa['lw'].get('dsm'), sa['lw'].get('dss')]),
            ('Till date 26-27', [sa['td'].get('dsm'), sa['td'].get('dss')]),
            ('This week 25-26', [sa['lyCw'].get('dsm'), sa['lyCw'].get('dss')]),
            ('Till Date 25-26', [sa['lyTd'].get('dsm'), sa['lyTd'].get('dss')]),
        ]
        ds_sers = [(n, vs) for n, vs in ds_sers if any(v is not None for v in vs)]
        clear_val_axis_bounds(s53_chs[0], clear_min=False, clear_max=True)
        update_chart(s53_chs[0], ['DS M Grade', 'DS S Grade'], ds_sers)
        update_chart(s53_chs[1], ['RS L', 'RS M', 'RS S', 'Pharma SS', 'Pharma 20/80', 'Pharma 30/80'], [
            ('This week', [sa['cw'].get('rsl'), sa['cw'].get('rsm'), sa['cw'].get('rss'), sa['cw'].get('p20'), sa['cw'].get('p30'), sa['cw'].get('p40')]),
            ('Last week', [sa['lw'].get('rsl'), sa['lw'].get('rsm'), sa['lw'].get('rss'), sa['lw'].get('p20'), sa['lw'].get('p30'), sa['lw'].get('p40')]),
            ('Till date 26-27', [sa['td'].get('rsl'), sa['td'].get('rsm'), sa['td'].get('rss'), sa['td'].get('p20'), sa['td'].get('p30'), sa['td'].get('p40')]),
        ])

    # Slides 54 & 55: Monthly Sugar House Summary (clear current-month col 2, KPI cards & Nov-26 chart series to TBD/0)
    for s_idx in (53, 54):
        stbls = get_tables(prs.slides[s_idx])
        if stbls:
            clear_cells_to_tbd(stbls[0], range(1, len(stbls[0].rows)), [2], missing_kind='external')
            add_manual_input_note(prs.slides[s_idx], 'external', 'Manual Input Required (Red): Monthly Sugar House Summary (not in DigiLog)')
    for i in (9, 11, 13):
        if i < len(prs.slides[53].shapes) and prs.slides[53].shapes[i].has_text_frame:
            set_shape_text(prs.slides[53].shapes[i], 'TBD')
            tint_shape(prs.slides[53].shapes[i], 'external')
    for i in (27, 36, 41, 50):
        if i < len(prs.slides[54].shapes) and prs.slides[54].shapes[i].has_text_frame:
            set_shape_text(prs.slides[54].shapes[i], 'TBD')
            tint_shape(prs.slides[54].shapes[i], 'external')
    s54_chs = get_charts(prs.slides[53])
    if s54_chs:
        update_chart(s54_chs[0], ['Total Production', 'Bagging – RS', 'Bagging – DS'], [
            ('Nov-24', [2.11, 1.2, 0.91]), ('Nov-25', [2.5, 1.57, 0.93]), ('Nov-26', [0.0, 0.0, 0.0]),
        ])

    # Slides 56, 58, 59, 61: Production Capex, Steam Saving & Decanter ROI (tint Red + callout)
    for s_idx, idxs, msg in [
        (55, [3], 'Manual Input Required (Red): CAPEX Status & Benefits Spend (not in DigiLog)'),
        (57, [5, 10, 15, 20, 24, 28, 32, 36, 40], 'Manual Input Required (Red): A1 Massecuite Second Vapour Savings & ROI (not in DigiLog)'),
        (58, [5, 7, 12, 20, 24, 28, 32], 'Manual Input Required (Red): Third Vapour Steam Saving & ROI (not in DigiLog)'),
        (60, [6, 10, 15, 18], 'Manual Input Required (Red): Decanter Installation ROI & Savings (not in DigiLog)'),
        (61, [6, 9, 12, 14, 18, 21, 24, 27, 29, 32], 'Manual Input Required (Red): Decanter Annual Financial Impact figures (not in DigiLog)'),
    ]:
        sl = prs.slides[s_idx]
        for i in idxs:
            if i < len(sl.shapes) and sl.shapes[i].has_text_frame:
                tint_shape(sl.shapes[i], 'external')
        add_manual_input_note(sl, 'external', msg)

    # Slides 64–73: Power Plant
    hrs_cw = cw_days * 24.0
    hrs_lw = lw_days * 24.0
    hrs_td = td_days * 24.0
    mw30_avg = sdiv(pw_cw.get('gen30_mwh'), hrs_cw) or 0
    mw3_avg = sdiv((pw_cw.get('gen3old_mwh') or 0) + (pw_cw.get('gen3new_mwh') or 0), 2 * hrs_cw) or 0
    mw4_avg = sdiv(pw_cw.get('gen4_mwh'), hrs_cw) or 0
    for sh in prs.slides[63].shapes:
        if not sh.has_text_frame: continue
        tx = sh.text_frame.text.strip()
        if tx == '151.0 TPH': set_shape_text(sh, f"{fnum(sdiv(st_cw.get('stm150'), hrs_cw), 1)} TPH")
        elif tx == '29.18 MW': set_shape_text(sh, f"{fnum(mw30_avg)} MW")
        elif tx == '70.7 TPH': set_shape_text(sh, f"{fnum(sdiv(st_cw.get('stm70'), hrs_cw), 1)} TPH")
        elif tx == '2.74 MW': set_shape_text(sh, f"{fnum(mw3_avg)} MW")
        elif tx == '32.0 TPH': set_shape_text(sh, f"{fnum(sdiv(st_cw.get('stm35'), hrs_cw), 1)} TPH")
        elif tx == '3.75 MW': set_shape_text(sh, f"{fnum(mw4_avg)} MW")
        elif tx == '97.28 %': set_shape_text(sh, f"{fnum(mw30_avg / 30.0 * 100)} %")
        elif tx == '91.47 %': set_shape_text(sh, f"{fnum(mw3_avg / 3.0 * 100)} %")
        elif tx == '93.63 %': set_shape_text(sh, f"{fnum(mw4_avg / 4.0 * 100)} %")

    s65_t = get_tables(prs.slides[64])
    if s65_t:
        clear_cells_to_tbd(s65_t[0], range(1, 8), [2, 3], missing_kind='external')
        clear_cells_to_tbd(s65_t[0], [8], [3], missing_kind='external')
        if len(prs.slides[64].shapes) > 2 and prs.slides[64].shapes[2].has_text_frame:
            tint_shape(prs.slides[64].shapes[2], 'external')
        add_manual_input_note(prs.slides[64], 'external', 'Manual Input Required (Red): Boiler & TG Availability % and Remark (not in DigiLog ph_power)')
        grid_mins = sum(float(r.get('mins') or 0) for r in d['power']['stoppagesCW'] if 'grid' in (r.get('section') or '').lower())
        grid_avail = 100.0 - (grid_mins / (cw_days * 1440.0) * 100.0)
        set_cell_text(s65_t[0].cell(8, 2), f"{fnum(grid_avail)}%")

    s66_t = get_tables(prs.slides[65])
    if s66_t:
        t = s66_t[0]
        for ci, pwx, dc in [(2, pw_cw, cw_days), (3, pw_lw, lw_days), (4, pw_td, td_days)]:
            tg = pwx.get('total_gen_mwh') or 0; ex = pwx.get('export_grid_mwh') or 0
            sg = pwx.get('sugar_con_mwh') or 0; ds_m = pwx.get('export_dist30_mwh') or 0
            ax = max(tg - ex - sg - ds_m, 0)
            set_cell_text(t.cell(1, ci), fnum(tg / 100.0))
            set_cell_text(t.cell(2, ci), fnum(ex / 100.0))
            set_cell_text(t.cell(3, ci), fnum(sdiv(tg, 40 * 24 * dc, 100)))
            set_cell_text(t.cell(4, ci), fnum(sdiv(ex, tg, 100)))
            set_cell_text(t.cell(5, ci), fnum(sdiv(tg - ex, tg, 100)))
            set_cell_text(t.cell(6, ci), fnum(sdiv(sg, tg, 100)))
            set_cell_text(t.cell(7, ci), fnum(sdiv(ds_m, tg, 100)))
            set_cell_text(t.cell(8, ci), fnum(sdiv(ax, tg, 100)))

    s67_t = get_tables(prs.slides[66])
    if s67_t:
        t = s67_t[0]
        clear_cells_to_tbd(t, range(6, len(t.rows)), [4, 5, 6, 7], missing_kind='external')
        add_manual_input_note(prs.slides[66], 'external', 'Manual Input Required (Red): Boiler Efficiency & Auxiliary Power rows (not in DigiLog)')
        for ci, pwx, stx in [(4, pw_cw, st_cw), (5, pw_lw, st_lw), (6, pw_td, st_td), (7, pw_ly, st_ly)]:
            cr_t = (pwx.get('crush_qtl') or 0) / 10.0
            set_cell_text(t.cell(1, ci), fnum(sdiv((pwx.get('sugar_con_mwh') or 0) * 1000.0, cr_t)))
            set_cell_text(t.cell(2, ci), fnum(sdiv((pwx.get('export_grid_mwh') or 0) * 1000.0, cr_t)))
            set_cell_text(t.cell(3, ci), fnum(sdiv(stx.get('stm150'), stx.get('bag150'))))
            set_cell_text(t.cell(4, ci), fnum(sdiv(stx.get('stm70'), stx.get('bag70'))))
            set_cell_text(t.cell(5, ci), fnum(sdiv(stx.get('stm35'), (stx.get('bag35') or 0) + (stx.get('slop35') or 0))))

    s68_chs = get_charts(prs.slides[67])
    s68_t = get_tables(prs.slides[67])
    for sh in prs.slides[67].shapes:
        if not sh.has_text_frame: continue
        tx = sh.text_frame.text.strip()
        if 'Current Week' in tx and 'MWh' in tx:
            set_shape_text(sh, f"{int(round(pw_cw.get('total_gen_mwh') or 0))} MWh : Current Week | {int(round(pw_lw.get('total_gen_mwh') or 0))} MWh : Last Week")
        elif 'MW (' in tx and 'Current Week' in tx:
            mw_c = sdiv(pw_cw.get('total_gen_mwh'), hrs_cw) or 0
            mw_l = sdiv(pw_lw.get('total_gen_mwh'), hrs_lw) or 0
            set_shape_text(sh, f"{fnum(mw_c)} MW ({fnum(mw_c/40*100)}%): Current Week\n{fnum(mw_l)} MW ({fnum(mw_l/40*100)}%): Last Week")
    if s68_t:
        t = s68_t[0]
        for ri, k in [(3, 'gen30_mwh'), (4, 'gen3old_mwh'), (5, 'gen3new_mwh'), (6, 'gen4_mwh')]:
            set_cell_text(t.cell(ri, 1), fnum(pw_cw.get(k))); set_cell_text(t.cell(ri, 2), fnum(sdiv(pw_cw.get(k), hrs_cw)))
            set_cell_text(t.cell(ri, 3), fnum(pw_lw.get(k))); set_cell_text(t.cell(ri, 4), fnum(sdiv(pw_lw.get(k), hrs_lw)))
            set_cell_text(t.cell(ri, 5), fnum(pw_td.get(k))); set_cell_text(t.cell(ri, 6), fnum(sdiv(pw_td.get(k), hrs_td)))
    if s68_chs:
        update_chart(s68_chs[0], ['30.85 MW', '3 MW Old', '3 MW New', '4.0 MW'], [
            ('Current week', [pw_cw.get('gen30_mwh'), pw_cw.get('gen3old_mwh'), pw_cw.get('gen3new_mwh'), pw_cw.get('gen4_mwh')]),
            ('Last week', [pw_lw.get('gen30_mwh'), pw_lw.get('gen3old_mwh'), pw_lw.get('gen3new_mwh'), pw_lw.get('gen4_mwh')]),
        ])
    if len(prs.slides[67].shapes) > 7 and prs.slides[67].shapes[7].has_text_frame:
        tint_shape(prs.slides[67].shapes[7], 'external')
        add_manual_input_note(prs.slides[67], 'external', 'Manual Input Required (Red): Weekly STG Generation Commentary (numbers & chart are auto-updated)')

    s69_chs = get_charts(prs.slides[68])
    s69_t = get_tables(prs.slides[68])
    aux30_cw = max((pw_cw.get('gen30_mwh') or 0) - (pw_cw.get('export_grid30_mwh') or 0) - (pw_cw.get('export_sug30_mwh') or 0) - (pw_cw.get('export_dist30_mwh') or 0), 0)
    aux30_lw = max((pw_lw.get('gen30_mwh') or 0) - (pw_lw.get('export_grid30_mwh') or 0) - (pw_lw.get('export_sug30_mwh') or 0) - (pw_lw.get('export_dist30_mwh') or 0), 0)
    aux30_td = max((pw_td.get('gen30_mwh') or 0) - (pw_td.get('export_grid30_mwh') or 0) - (pw_td.get('export_sug30_mwh') or 0) - (pw_td.get('export_dist30_mwh') or 0), 0)
    aux4_cw = max((pw_cw.get('gen4_mwh') or 0) - (pw_cw.get('export_grid4_mwh') or 0), 0)
    aux4_lw = max((pw_lw.get('gen4_mwh') or 0) - (pw_lw.get('export_grid4_mwh') or 0), 0)
    aux4_td = max((pw_td.get('gen4_mwh') or 0) - (pw_td.get('export_grid4_mwh') or 0), 0)
    if s69_t:
        t = s69_t[0]
        set_cell_text(t.cell(2, 5), td_days)
        for ri, c_v, l_v, t_v in [
            (3, pw_cw.get('export_grid_mwh'), pw_lw.get('export_grid_mwh'), pw_td.get('export_grid_mwh')),
            (4, pw_cw.get('sugar_con_mwh'), pw_lw.get('sugar_con_mwh'), pw_td.get('sugar_con_mwh')),
            (5, pw_cw.get('export_dist30_mwh'), pw_lw.get('export_dist30_mwh'), pw_td.get('export_dist30_mwh')),
            (6, aux30_cw, aux30_lw, aux30_td),
            (7, aux4_cw, aux4_lw, aux4_td),
        ]:
            set_cell_text(t.cell(ri, 1), fnum(c_v)); set_cell_text(t.cell(ri, 2), fnum(sdiv(c_v, hrs_cw)))
            set_cell_text(t.cell(ri, 3), fnum(l_v)); set_cell_text(t.cell(ri, 4), fnum(sdiv(l_v, hrs_lw)))
            set_cell_text(t.cell(ri, 5), fnum(t_v)); set_cell_text(t.cell(ri, 6), fnum(sdiv(t_v, hrs_td)))
    for sh in prs.slides[68].shapes:
        if not sh.has_text_frame: continue
        tx = sh.text_frame.text.strip()
        if tx == '1895.05 MWh': set_shape_text(sh, f"{fnum(pw_cw.get('sugar_con_mwh'))} MWh")
        elif tx == '261.25 MWh': set_shape_text(sh, f"{fnum(pw_cw.get('export_dist30_mwh'))} MWh")
        elif tx == '490 MWh': set_shape_text(sh, f"{int(round(aux30_cw + aux4_cw))} MWh")
        elif tx == '3808 MWh': set_shape_text(sh, f"{int(round(pw_cw.get('export_grid_mwh') or 0))} MWh")
        elif 'Total Sugar plant Consumption' in tx: set_shape_text(sh, f"Total Sugar plant Consumption\nAvg {fnum(sdiv(pw_cw.get('sugar_con_mwh'), hrs_cw))} MW")
        elif 'Total Distillery plant Consumption' in tx: set_shape_text(sh, f"Total Distillery plant Consumption\nAvg {fnum(sdiv(pw_cw.get('export_dist30_mwh'), hrs_cw))} MW")
        elif 'Total Cogen Aux. Consumption' in tx: set_shape_text(sh, f"Total Cogen Aux. Consumption\nAvg {fnum(sdiv(aux30_cw + aux4_cw, hrs_cw))} MW")
        elif 'Total Power Exported' in tx: set_shape_text(sh, f"Total Power Exported\nAvg {fnum(sdiv(pw_cw.get('export_grid_mwh'), hrs_cw))} MW")
    if s69_chs:
        update_chart(s69_chs[0], ['Export', 'Sugar plant', 'Distillery', '30 MW aux', '4 MW aux'], [
            ('Current week', [pw_cw.get('export_grid_mwh'), pw_cw.get('sugar_con_mwh'), pw_cw.get('export_dist30_mwh'), aux30_cw, aux4_cw]),
            ('Last week', [pw_lw.get('export_grid_mwh'), pw_lw.get('sugar_con_mwh'), pw_lw.get('export_dist30_mwh'), aux30_lw, aux4_lw]),
        ])

    s70_t = get_tables(prs.slides[69])
    s70_chs = get_charts(prs.slides[69])
    pd7 = d['power']['dailyCW'][:7]
    if s70_t and pd7:
        t = s70_t[0]
        gcvs = []
        for ci, r in enumerate(pd7, 2):
            if ci >= len(t.columns): break
            bm = float(r.get('bag_moist') or 50.0)
            gcv = round(4600.0 * (1.0 - bm / 100.0) - 440.0 * (bm / 100.0) * 0.1) if r.get('bag_moist') is not None else None
            gcvs.append(gcv)
            set_cell_text(t.cell(0, ci), fmt_date(r['d'], '%d-%b'))
            set_cell_text(t.cell(1, ci), int(round(r.get('crush_qtl') or 0)))
            set_cell_text(t.cell(2, ci), fnum(r.get('stm150_tph'), 1))
            set_cell_text(t.cell(3, ci), fnum(r.get('mw30'), 2))
            set_cell_text(t.cell(4, ci), fnum(r.get('bag_moist'), 1))
            if gcv is not None: set_cell_text(t.cell(5, ci), gcv)
    if len(s70_chs) >= 2 and pd7:
        cats70 = [fmt_date(r['d'], '%d-%b') for r in pd7]
        clear_val_axis_bounds(s70_chs[0])
        clear_val_axis_bounds(s70_chs[1])
        update_chart(s70_chs[0], cats70, [('Cane Crushed (QTL)', [r.get('crush_qtl') for r in pd7])])
        update_chart(s70_chs[1], cats70, [('GCV Bagasse (KCal/Kg)', [round(4600*(1-float(r.get('bag_moist') or 50)/100)) for r in pd7])])
        if len(s70_chs) >= 3:
            clear_val_axis_bounds(s70_chs[2])
            update_chart(s70_chs[2], cats70, [('Gross SHR of PP (Kcal/kWh)', [0.0]*len(pd7))])
    if s70_t:
        clear_cells_to_tbd(s70_t[0], [6], range(2, len(s70_t[0].columns)), missing_kind='external')
        add_manual_input_note(prs.slides[69], 'external', 'Manual Input Required (Red): Gross SHR of PP (Kcal/kWh) table row & chart (not in DigiLog)')

    s71_t = get_tables(prs.slides[70])
    s71 = prs.slides[70]
    bag = man.get('bagasse') or {}
    if len(s71.shapes) > 8:
        if bag.get('opening_stock'):
            set_shape_text(s71.shapes[3], f"{int(round(safe_float(bag['opening_stock']))):,} MT")
        else:
            set_shape_text(s71.shapes[3], 'TBD')
            tint_shape(s71.shapes[3], 'modal')
        if bag.get('sale_td'):
            _set_text_clear_tint(s71.shapes[7], f"{int(round(safe_float(bag['sale_td']))):,} MT")
        else:
            set_shape_text(s71.shapes[7], 'TBD')
            tint_shape(s71.shapes[7], 'external')
        if bag.get('lw_stock'):
            _set_text_clear_tint(s71.shapes[8], f"{int(round(safe_float(bag['lw_stock']))):,} MT")
        else:
            set_shape_text(s71.shapes[8], 'TBD (Last week stock not in DigiLog)')
            tint_shape(s71.shapes[8], 'external')
    if s71_t:
        t = s71_t[0]
        set_cell_text(t.cell(2, 5), td_days); set_cell_text(t.cell(2, 10), td_days)
        set_cell_text(t.cell(6, 5), bag.get('sale_td') or 'TBD', missing_kind=None if bag.get('sale_td') else 'modal')
        set_cell_text(t.cell(11, 3), bag.get('opening_stock') or 'TBD', missing_kind=None if bag.get('opening_stock') else 'modal')
        set_cell_text(t.cell(11, 4), bag.get('lw_stock') or 'TBD', missing_kind=None if bag.get('lw_stock') else 'external')
        set_cell_text(t.cell(11, 5), bag.get('opening_stock') or 'TBD', missing_kind=None if bag.get('opening_stock') else 'modal')
        if not (bag.get('sale_td') and bag.get('opening_stock')):
            add_manual_input_note(prs.slides[70], 'modal', 'Manual Input Required (Yellow): Modal -> Power Plant -> Bagasse Stock (MT)')
        set_cell_text(t.cell(3, 3), int(round((dmr_cw.get('crush_qtl') or 0)/10.0))); set_cell_text(t.cell(3, 4), int(round((dmr_lw.get('crush_qtl') or 0)/10.0)))
        set_cell_text(t.cell(3, 5), int(round(td_cr/10.0))); set_cell_text(t.cell(3, 6), int(round((dmr_ly_td.get('crush_qtl') or 0)/10.0)))
        set_cell_text(t.cell(3, 8), fnum(sdiv(dmr_cw.get('crush_qtl'), 10.0 * hrs_cw), 1))
        set_cell_text(t.cell(3, 9), fnum(sdiv(dmr_lw.get('crush_qtl'), 10.0 * hrs_lw), 1))
        set_cell_text(t.cell(3, 10), fnum(sdiv(td_cr, 10.0 * hrs_td), 1))
        for ci, dmx, stx in [(8, dmr_cw, st_cw), (9, dmr_lw, st_lw), (10, dmr_td, st_td)]:
            sug_st = (stx.get('sug_stm150') or 0) + (stx.get('sug_stm70') or 0)
            cr_mt = (dmx.get('crush_qtl') or 0) / 10.0
            set_cell_text(t.cell(4, ci), fnum(sdiv(sug_st, cr_mt, 100.0)))
        set_cell_text(t.cell(5, 3), int(round(dmr_cw.get('bagasse_mt') or 0))); set_cell_text(t.cell(5, 4), int(round(dmr_lw.get('bagasse_mt') or 0)))
        set_cell_text(t.cell(5, 5), int(round(dmr_td.get('bagasse_mt') or 0)))
        set_cell_text(t.cell(5, 8), fnum(sdiv(dmr_cw.get('bagasse_mt'), hrs_cw), 1))
        set_cell_text(t.cell(5, 9), fnum(sdiv(dmr_lw.get('bagasse_mt'), hrs_lw), 1))
        set_cell_text(t.cell(5, 10), fnum(sdiv(dmr_td.get('bagasse_mt'), hrs_td), 1))
        for ri, k in [(7, 'bag70'), (8, 'bag150'), (9, 'bag35'), (10, 'slop35')]:
            set_cell_text(t.cell(ri, 3), int(round(st_cw.get(k) or 0))); set_cell_text(t.cell(ri, 4), int(round(st_lw.get(k) or 0)))
            set_cell_text(t.cell(ri, 5), int(round(st_td.get(k) or 0))); set_cell_text(t.cell(ri, 6), int(round(st_ly.get(k) or 0)))
            set_cell_text(t.cell(ri, 8), fnum(sdiv(st_cw.get(k), hrs_cw), 1))
            set_cell_text(t.cell(ri, 9), fnum(sdiv(st_lw.get(k), hrs_lw), 1))
            set_cell_text(t.cell(ri, 10), fnum(sdiv(st_td.get(k), hrs_td), 1))

    s73_t = get_tables(prs.slides[72])
    s73_chs = get_charts(prs.slides[72])
    apcs = d['power'].get('apcSeasons') or []
    if s73_t and len(apcs) >= 3:
        for ci, a in enumerate(apcs[-3:], 2):
            set_cell_text(s73_t[0].cell(1, ci), a['days'])
            set_cell_text(s73_t[0].cell(2, ci), f"{int(float(a['apc_kwh_day'] or 0)):,}")
            set_cell_text(s73_t[0].cell(3, ci), fnum(float(a['apc_kwh_day'] or 0) / 24000.0))
            set_cell_text(s73_t[0].cell(4, ci), f"{fnum(a['apc_pct'])}%")
        a0, a2 = apcs[-3], apcs[-1]
        mw_diff = round((float(a2['apc_kwh_day'] or 0) - float(a0['apc_kwh_day'] or 0)) / 24.0)
        pct_diff = float(a2['apc_pct'] or 0) - float(a0['apc_pct'] or 0)
        kwh_diff = round(float(a0['apc_kwh_day'] or 0) - float(a2['apc_kwh_day'] or 0))
        for sh in prs.slides[72].shapes:
            if not sh.has_text_frame: continue
            tx = sh.text_frame.text.strip()
            if 'Avg. Hourly Load Reduction' in tx: set_shape_text(sh, f"Avg. Hourly Load Reduction\n{mw_diff:+} kWh\nReduced from {fnum(float(a0['apc_kwh_day'] or 0)/24000)} to {fnum(float(a2['apc_kwh_day'] or 0)/24000)} MW/Hr")
            elif 'APC % Improvement' in tx: set_shape_text(sh, f"APC % Improvement\n{pct_diff:+.2f} %\nFrom {fnum(a0['apc_pct'])}% to {fnum(a2['apc_pct'])}%")
            elif 'Daily APC Reduction' in tx: set_shape_text(sh, f"Daily APC Reduction\n{kwh_diff:,} kWh/day\nvs {a0['season_label']}")
    if s73_chs and len(apcs) >= 3:
        clear_val_axis_bounds(s73_chs[0], clear_min=False, clear_max=True)
        update_chart(s73_chs[0], [f"{a['season_label']} ({a['days']}d)" for a in apcs[-3:]], [
            ('APC %', [float(a['apc_pct'] or 0) for a in apcs[-3:]]),
        ])

    rebuild_slide_79(prs.slides[78], d)

    # Slide 64: Tint the 4 narrative commentary boxes Red + callout (live TPH/MW/PLF% remain automated)
    s64 = prs.slides[63]
    for i in (10, 20, 31, 41):
        if i < len(s64.shapes) and s64.shapes[i].has_text_frame:
            tint_shape(s64.shapes[i], 'external')
    add_manual_input_note(s64, 'external', 'Manual Input Required (Red): Weekly Power Plant narrative commentary (TPH/MW/PLF% are auto-updated)')

    # Slide 74: Energy Management & Thermal Radiation Observations (tint Red + callout)
    s74 = prs.slides[73]
    for i in (2, 6, 7):
        if i < len(s74.shapes) and s74.shapes[i].has_text_frame:
            tint_shape(s74.shapes[i], 'external')
    add_manual_input_note(s74, 'external', 'Manual Input Required (Red): Energy Management Initiatives & Thermal Camera Observations')

    # Slide 75: Power Division Capex Expenditure & Savings summary boxes (tint Red + callout)
    s75 = prs.slides[74]
    for i in (7, 8, 9):
        if i < len(s75.shapes) and s75.shapes[i].has_text_frame:
            tint_shape(s75.shapes[i], 'external')
    add_manual_input_note(s75, 'external', 'Manual Input Required (Red): Power Division Capex Expenditure & Savings 24-27 (not in DigiLog)')

    # Clear external/static Power reference tables (Slides 72, 76, 77, 78) current-period numbers & Remarks to Red TBD
    s72 = prs.slides[71]
    if get_tables(s72):
        clear_cells_to_tbd(get_tables(s72)[0], range(1, len(get_tables(s72)[0].rows)), [1, 2, 3], missing_kind='external')
    for idx_s72, tbd_txt in [(13, 'TBD'), (14, 'TBD initiatives'), (17, 'TBD (Estimated energy saving & cost saving not in DigiLog)')]:
        if idx_s72 < len(s72.shapes) and s72.shapes[idx_s72].has_text_frame:
            set_shape_text(s72.shapes[idx_s72], tbd_txt)
            tint_shape(s72.shapes[idx_s72], 'external')
    add_manual_input_note(s72, 'external', 'Manual Input Required (Red): Energy Saving Initiatives, 2026-27 Top KPI & Savings (not in DigiLog)')
    for s_idx in (75, 76):
        if get_tables(prs.slides[s_idx]):
            clear_cells_to_tbd(get_tables(prs.slides[s_idx])[0], range(2, len(get_tables(prs.slides[s_idx])[0].rows)), [5, 8, 9], missing_kind='external')
            add_manual_input_note(prs.slides[s_idx], 'external', 'Manual Input Required (Red): Power Division Capex, Savings 26-27 & Remarks (not in DigiLog)')
    if get_tables(prs.slides[77]):
        clear_cells_to_tbd(get_tables(prs.slides[77])[0], range(2, len(get_tables(prs.slides[77])[0].rows)), [5, 6], missing_kind='external')
        add_manual_input_note(prs.slides[77], 'external', 'Manual Input Required (Red): Capex Actual Consumption & Reason (not in DigiLog)')

    # Slides 81–85: Distillery
    for sh in prs.slides[80].shapes:
        if sh.has_text_frame and 'Ethanol production' in sh.text_frame.text:
            set_shape_text(sh, f"Ethanol production running on {ds_cw.get('last_mode') or 'Molasses'} ({fmt_date(w['cwStart'])}–{fmt_date(w['cwEnd'])}).")

    s82_t = get_tables(prs.slides[81])
    dist_man = man.get('distillery') or {}
    if s82_t:
        t = s82_t[0]
        set_cell_text(t.cell(2, 3), dist_man.get('downtime_cw') or 'TBD', missing_kind=None if dist_man.get('downtime_cw') else 'modal')
        set_cell_text(t.cell(2, 4), dist_man.get('downtime_lw') or 'TBD', missing_kind=None if dist_man.get('downtime_lw') else 'modal')
        set_cell_text(t.cell(2, 5), dist_man.get('downtime_td') or 'TBD', missing_kind=None if dist_man.get('downtime_td') else 'modal')
        pk_cw = dist_man.get('power_kwh_bl')
        pk_lw = dist_man.get('power_kwh_bl_lw') or pk_cw
        pk_td = dist_man.get('power_kwh_bl_td') or pk_cw
        set_cell_text(t.cell(11, 3), pk_cw or 'TBD', missing_kind=None if pk_cw else 'modal')
        set_cell_text(t.cell(11, 4), pk_lw or 'TBD', missing_kind=None if pk_lw else 'modal')
        set_cell_text(t.cell(11, 5), pk_td or 'TBD', missing_kind=None if pk_td else 'modal')
        if not (dist_man.get('downtime_cw') and dist_man.get('downtime_td') and pk_cw):
            add_manual_input_note(prs.slides[81], 'modal', 'Manual Input Required (Yellow): Modal -> Distillery & EHS -> Downtime & Specific Power')
        for ci, dsx, dc, stx in [(3, ds_cw, cw_days, st_cw), (4, ds_lw, lw_days, st_lw), (5, ds_td, td_days, st_td)]:
            set_cell_text(t.cell(1, ci), fnum((dsx.get('ethanol_bl') or 0)/1e5))
            set_cell_text(t.cell(3, ci), fnum((dsx.get('ethanol_bl') or 0)/(dc*1e5)))
            set_cell_text(t.cell(7, ci), fnum(dsx.get('rec_bl')))
            set_cell_text(t.cell(8, ci), fnum(dsx.get('fe_pct')))
            set_cell_text(t.cell(9, ci), fnum(dsx.get('de_pct')))
            set_cell_text(t.cell(10, ci), fnum(sdiv((stx.get('dist_stm') or 0)*1000, dsx.get('ethanol_bl'))))
            set_cell_text(t.cell(12, ci), dsx.get('last_mode') or '-')
            set_cell_text(t.cell(13, ci), fnum(dsx.get('trs')))
            set_cell_text(t.cell(14, ci), fnum(dsx.get('fs')))
            set_cell_text(t.cell(15, ci), fnum(dsx.get('ufs')))

    s83_t = get_tables(prs.slides[82])
    if s83_t:
        t = s83_t[0]
        for ci, dsx, dc in [(1, ds_cw, cw_days), (2, ds_lw, lw_days), (3, ds_ly_cw, cw_days), (4, ds_td, td_days), (5, ds_ly_td, ly_td_days)]:
            set_cell_text(t.cell(2, ci), dsx.get('last_mode') or '-')
            set_cell_text(t.cell(3, ci), f"{int(round((dsx.get('ethanol_bl') or 0)/dc))}")
            set_cell_text(t.cell(4, ci), fnum(sdiv(dsx.get('ethanol_bl'), 100000*dc, 100)))
            set_cell_text(t.cell(5, ci), f"{int(round(dsx.get('ethanol_bl') or 0))}")

    s84_t = get_tables(prs.slides[83])
    if s84_t:
        t = s84_t[0]
        for ci, dsx in [(1, ds_cw), (2, ds_ly_cw), (3, ds_td), (4, ds_ly_td)]:
            set_cell_text(t.cell(2, ci), dsx.get('last_mode') or '-')
            set_cell_text(t.cell(3, ci), int(round(dsx.get('molasses_qtl') or 0)))
            set_cell_text(t.cell(4, ci), fnum(dsx.get('rec_bl')))
            set_cell_text(t.cell(5, ci), fnum(dsx.get('trs')))
            set_cell_text(t.cell(6, ci), fnum(dsx.get('fs')))
            set_cell_text(t.cell(7, ci), fnum(dsx.get('ufs')))
            set_cell_text(t.cell(8, ci), fnum(dsx.get('de_pct')))
            set_cell_text(t.cell(9, ci), fnum(dsx.get('fe_pct')))

    s85_t = get_tables(prs.slides[84])
    if s85_t:
        t = s85_t[0]
        set_cell_text(t.cell(3, 2), int(round(ds_cw.get('ethanol_bl') or 0))); set_cell_text(t.cell(3, 4), int(round(ds_td.get('ethanol_bl') or 0)))
        set_cell_text(t.cell(4, 2), fnum(st_cw.get('dist_stm'), 1)); set_cell_text(t.cell(4, 4), fnum(st_td.get('dist_stm'), 1))
        set_cell_text(t.cell(5, 2), fnum(sdiv((st_cw.get('dist_stm') or 0)*1000, ds_cw.get('ethanol_bl'))))
        set_cell_text(t.cell(5, 4), fnum(sdiv((st_td.get('dist_stm') or 0)*1000, ds_td.get('ethanol_bl'))))

    # Slides 91, 92, 93: Quality Control
    s91_t = get_tables(prs.slides[90])
    if s91_t:
        t = s91_t[0]
        set_cell_text(t.cell(3, 3), cw_days); set_cell_text(t.cell(3, 4), td_days); set_cell_text(t.cell(3, 5), lw_days)
        for ri, c_v, t_v, l_v, lyw, lyt in [
            (4, int(round(cw_cr)), int(round(td_cr)), int(round(dmr_lw.get('crush_qtl') or 0)), int(round(dmr_ly_cw.get('crush_qtl') or 0)), int(round(dmr_ly_td.get('crush_qtl') or 0))),
            (6, fnum(dmr_cw.get('pol_cane')), fnum(dmr_td.get('pol_cane')), fnum(dmr_lw.get('pol_cane')), fnum(dmr_ly_cw.get('pol_cane')), fnum(dmr_ly_td.get('pol_cane'))),
            (7, fnum(dmr_cw.get('rec_ds_avg')), fnum(dmr_td.get('rec_ds_avg')), fnum(dmr_lw.get('rec_ds_avg')), fnum(dmr_ly_cw.get('rec_ds_avg')), fnum(dmr_ly_td.get('rec_ds_avg'))),
            (8, fnum(dmr_cw.get('total_losses')), fnum(dmr_td.get('total_losses')), fnum(dmr_lw.get('total_losses')), fnum(dmr_ly_cw.get('total_losses')), fnum(dmr_ly_td.get('total_losses'))),
            (10, fnum(dmr_cw.get('bag_pol')), fnum(dmr_td.get('bag_pol')), fnum(dmr_lw.get('bag_pol')), fnum(dmr_ly_cw.get('bag_pol')), fnum(dmr_ly_td.get('bag_pol'))),
            (11, fnum(dmr_cw.get('bag_moist')), fnum(dmr_td.get('bag_moist')), fnum(dmr_lw.get('bag_moist')), fnum(dmr_ly_cw.get('bag_moist')), fnum(dmr_ly_td.get('bag_moist'))),
            (12, int(round(dmr_cw.get('sugar_bag_qtl') or 0)), int(round(dmr_td.get('sugar_bag_qtl') or 0)), int(round(dmr_lw.get('sugar_bag_qtl') or 0)), int(round(dmr_ly_cw.get('sugar_bag_qtl') or 0)), int(round(dmr_ly_td.get('sugar_bag_qtl') or 0))),
        ]:
            set_cell_text(t.cell(ri, 3), c_v); set_cell_text(t.cell(ri, 4), t_v); set_cell_text(t.cell(ri, 5), l_v)
            set_cell_text(t.cell(ri, 7), lyw); set_cell_text(t.cell(ri, 8), lyt)
        clear_cells_to_tbd(t, [5, 9] + list(range(13, len(t.rows))), [3, 4, 5, 7, 8], missing_kind='external')
        add_manual_input_note(prs.slides[90], 'external', 'Manual Input Required (Red): Unlogged Quality Control rows (Stoppage Hrs, Sugar/Molasses % Cane)')

    s92_t = get_tables(prs.slides[91])
    s92_chs = get_charts(prs.slides[91])
    if s92_t:
        t = s92_t[0]
        cw_end_dt = parse_date(w['cwEnd'])
        set_cell_text(t.cell(2, 4), f"Todate {cw_end_dt.replace(year=cw_end_dt.year - 1).strftime('%d.%m.%Y')}")
        for ri, k in [(3, 'pol_bag'), (4, 'pol_fc'), (5, 'pol_fm'), (6, 'pol_unk'), (7, 'total_losses')]:
            if ri < len(t.rows):
                set_cell_text(t.cell(ri, 1), fnum(dmr_cw.get(k))); set_cell_text(t.cell(ri, 2), fnum(dmr_lw.get(k)))
                set_cell_text(t.cell(ri, 3), fnum(dmr_td.get(k))); set_cell_text(t.cell(ri, 4), fnum(dmr_ly_td.get(k)))
    if s92_chs:
        ks = ['pol_bag', 'pol_fc', 'pol_fm', 'pol_unk', 'total_losses']
        update_chart(s92_chs[0], ['losses in Bagasse', 'Losses in Filter Cake', 'Losses in Molasses', 'Unknown', 'Total'], [
            ('Current Week', [dmr_cw.get(k) for k in ks]), ('Previous Week', [dmr_lw.get(k) for k in ks]),
            ('Todate 26-27', [dmr_td.get(k) for k in ks]), ('Todate 25-26', [dmr_ly_td.get(k) for k in ks]),
        ])

    s93_tbls = get_tables(prs.slides[92])
    s93_chs = get_charts(prs.slides[92])
    ty7 = d['dmr']['dailySeason'][-7:]
    ly7 = d['dmr']['dailyLY14'][-7:]
    if s93_tbls and len(ty7) >= 7:
        t = s93_tbls[0]
        for i in range(7):
            r_ty = ty7[i]; r_ly = ly7[i] if i < len(ly7) else {}
            set_cell_text(t.cell(i + 2, 0), fmt_date(r_ty['d'], '%d-%m-%Y'))
            set_cell_text(t.cell(i + 2, 1), fnum(r_ty.get('pol_cane'))); set_cell_text(t.cell(i + 2, 2), fnum(r_ly.get('pol_cane')))
            set_cell_text(t.cell(i + 2, 3), fnum(r_ty.get('rec_ds'))); set_cell_text(t.cell(i + 2, 4), fnum(r_ly.get('rec_ds')))
    if s93_chs and len(ty7) >= 7:
        update_chart(s93_chs[0], [parse_date(r['d']) for r in ty7], [
            ('Pol in Cane (Season 2026-27)', [r.get('pol_cane') for r in ty7]),
            ('Pol in Cane (Season 2025-26)', [ly7[i].get('pol_cane') if i < len(ly7) else None for i in range(7)]),
            ('Recovery% (Season 2026-27)', [r.get('rec_ds') for r in ty7]),
            ('Recovery% (Season 2025-26)', [ly7[i].get('rec_ds') if i < len(ly7) else None for i in range(7)]),
        ])

    # Slide 94: Certification Status (clear ALL data cols 1..5 to TBD so complete slide is modal-driven)
    s94_t = get_tables(prs.slides[93])
    if s94_t:
        clear_cells_to_tbd(s94_t[0], range(1, len(s94_t[0].rows)), [1, 2, 3, 4, 5], missing_kind='modal')
        add_manual_input_note(prs.slides[93], 'modal', 'Manual Input Required (Yellow): Modal -> Production & QC -> Slide 94 Certification Status')

    apply_extended_manual_inputs(prs, man, w, d)


def _set_text_clear_tint(sh, text):
    set_shape_text(sh, text)
    clear_shape_tint(sh)


def apply_extended_manual_inputs(prs, man, w, d):
    man = man or {}

    # Overview & SPE: Neighbouring Pol (Slide 8 is handled via np_map above; Slide 17 if table present)
    npol = rows_to_lists(man.get('neighbouring_pol'), keys=['mill', 'lw_pol', 'cw_pol', 'todate_pol', 'recovery_pct'])
    if npol:
        remove_manual_note(prs.slides[7])
        tbls17 = get_tables(prs.slides[16])
        if tbls17:
            apply_manual_rows(tbls17[0], npol, start_row=1, start_col=0, clear_rest=True)
            remove_manual_note(prs.slides[16])

    # Cane: Slide 11 Last Season Reference
    ls11 = man.get('last_season_11') or {}
    if ls11.get('total') or ls11.get('same_day'):
        s11 = prs.slides[10]
        for sh in s11.shapes:
            if sh.has_text_frame and 'TBD' in sh.text_frame.text:
                if ls11.get('total') and 'Total' in sh.text_frame.text:
                    _set_text_clear_tint(sh, f"Last Season Total: {ls11['total']}")
                elif ls11.get('same_day'):
                    _set_text_clear_tint(sh, f"Last Season Same Day: {ls11['same_day']}")
        remove_manual_note(s11)

    # Cane: Slide 20 Loader Centres (table 1 if present)
    lcent = rows_to_lists(man.get('loader_centres'), keys=['centre', 'loaders', 'working', 'breakdown'])
    if lcent and len(get_tables(prs.slides[19])) > 1:
        apply_manual_rows(get_tables(prs.slides[19])[1], lcent, start_row=1, start_col=0, clear_rest=True)
    if lcent or rows_to_lists(man.get('loader_breakdowns'), keys=['centre', 'loader', 'date', 'hours', 'reason']):
        remove_manual_note(prs.slides[19])

    # Cane: Slide 21 Road Accidents
    ra21 = man.get('road_accidents_21') or {}
    ra_rows = rows_to_lists(ra21.get('rows'), keys=['sno', 'truck_no', 'date', 'location', 'reason', 'action'])
    if ra21.get('count') or ra21.get('ratio') or ra_rows:
        s21 = prs.slides[20]
        if len(s21.shapes) > 4 and s21.shapes[4].has_text_frame:
            _set_text_clear_tint(s21.shapes[4], str(ra21.get('count') or '0'))
        if len(s21.shapes) > 7 and s21.shapes[7].has_text_frame:
            _set_text_clear_tint(s21.shapes[7], str(ra21.get('count') or '0'))
        if len(s21.shapes) > 10 and s21.shapes[10].has_text_frame:
            _set_text_clear_tint(s21.shapes[10], f"{ra21.get('count') or '0'} ({ra21.get('ratio') or '-'})")
        if len(s21.shapes) > 13 and s21.shapes[13].has_text_frame:
            _set_text_clear_tint(s21.shapes[13], '-')
        tbls = get_tables(s21)
        if ra_rows and tbls:
            apply_manual_rows(tbls[-1], ra_rows, start_row=1, start_col=0, clear_rest=True)
        remove_manual_note(s21)

    # Cane: Slide 22 Call Centre %
    if man.get('call_centre_pct'):
        s22 = prs.slides[21]
        if len(s22.shapes) > 9 and s22.shapes[9].has_text_frame:
            _set_text_clear_tint(s22.shapes[9], str(man['call_centre_pct']))
        remove_manual_note(s22)

    # Cane: Slide 24 Autumn Planting
    ap_rows = rows_to_lists(man.get('autumn_planting'), keys=['zone', 'target_ha', 'lw_ha', 'cw_ha', 'todate_ha', 'pct'])
    if ap_rows:
        s24 = prs.slides[23]
        tbls = get_tables(s24)
        if tbls:
            apply_manual_rows(tbls[-1], [[r[0], r[1], r[4], r[5]] for r in ap_rows], start_row=1, start_col=0)
            remove_manual_note(s24)

    # Photo Slides Captions / Headings (Slides 25, 29, 30, 43, 44, 74, 86, 87)
    caps = man.get('captions') or {}
    s25_cap = caps.get('slide25') or man.get('slide25_till')
    if s25_cap:
        for sh in prs.slides[24].shapes:
            if sh.has_text_frame and ('Till' in sh.text_frame.text or 'Ganna' in sh.text_frame.text):
                _set_text_clear_tint(sh, str(s25_cap))
                break
    for s_idx, c_key in [(28, 'slide29'), (29, 'slide30')]:
        if caps.get(c_key):
            sl = prs.slides[s_idx]
            if len(sl.shapes) > 1 and sl.shapes[1].has_text_frame:
                _set_text_clear_tint(sl.shapes[1], str(caps[c_key]))
            remove_manual_note(sl)
    for s_idx, c_key in [(42, 'slide43'), (43, 'slide44')]:
        sl = prs.slides[s_idx]
        if len(sl.shapes) > 0 and sl.shapes[0].has_text_frame:
            if caps.get(c_key):
                _set_text_clear_tint(sl.shapes[0], str(caps[c_key]))
            else:
                set_shape_text(sl.shapes[0], 'TBD (Enter heading in Modal -> Engineering)')
                tint_shape(sl.shapes[0], 'modal')
    if caps.get('slide74') and len(prs.slides[73].shapes) > 0 and prs.slides[73].shapes[0].has_text_frame:
        _set_text_clear_tint(prs.slides[73].shapes[0], str(caps['slide74']))
    for s_idx, c_key in [(85, 'slide86'), (86, 'slide87')]:
        if caps.get(c_key):
            for sh in prs.slides[s_idx].shapes:
                if sh.has_text_frame and 'TBT' in sh.text_frame.text:
                    _set_text_clear_tint(sh, str(caps[c_key]))
                    break

    # Cane: Slide 27 Saksham App Queries
    sq_rows = rows_to_lists(man.get('saksham_queries'), keys=['category', 'received', 'resolved', 'pending', 'remarks'])
    if sq_rows:
        s27 = prs.slides[26]
        tbls = get_tables(s27)
        if tbls:
            apply_manual_rows(tbls[-1], [[r[0], r[1], r[2], r[3]] for r in sq_rows], start_row=1, start_col=0)
            remove_manual_note(s27)

    # Engineering: Slides 36 & 37 (Dynamic charts from DigiLog + Modal stoppages)
    dmr_td = d['dmr']['td']
    dmr_ly_td = d['dmr']['lyTd']
    dmr_mtd = d['dmr']['mtd']
    td_days = max(int(dmr_td.get('days') or 1), 1)
    ly_td_days = max(int(dmr_ly_td.get('days') or 1), 1)
    mtd_days = max(int(dmr_mtd.get('days') or 1), 1)
    s36_chs = get_charts(prs.slides[35])
    if len(s36_chs) >= 2:
        ly_tot = float(dmr_ly_td.get('crush_qtl') or 0)
        ty_tot = float(dmr_td.get('crush_qtl') or 0)
        ty_mtd = float(dmr_mtd.get('crush_qtl') or 0)
        update_chart(s36_chs[0], ['Total Crush - TD', 'Total Crush - MTD'], [
            ('25-26', [ly_tot, ly_tot]), ('26-27', [ty_tot, ty_mtd]),
        ])
        update_chart(s36_chs[1], ['Avg Crush - TD', 'Avg Crush - MTD'], [
            ('25-26', [round(ly_tot / ly_td_days, 0), round(ly_tot / ly_td_days, 0)]),
            ('26-27', [round(ty_tot / td_days, 0), round(ty_mtd / mtd_days, 0)]),
        ])
    s37_chs = get_charts(prs.slides[36])
    eu37 = man.get('engg_unlogged_38_39') or {}
    if len(s37_chs) >= 3:
        pl_h = safe_float(eu37.get('planned_stop_hrs'))
        fc_h = safe_float(eu37.get('forced_stop_hrs'))
        tot_h_ty = round(pl_h + fc_h, 2) if (pl_h or fc_h) else safe_float(d['mill'].get('hrsTD'))
        ly_h = safe_float(d['mill'].get('hrsLYTD'))
        update_chart(s37_chs[0], ['Stoppage (Hrs)', 'Planned (Hrs)', 'Forced (Hrs)'], [
            ('25-26', [ly_h, 0.0, ly_h]), ('26-27', [tot_h_ty, pl_h, fc_h]),
        ])
        update_chart(s37_chs[1], ['Bagasse Moisture', 'DMF (%)', 'ME (%)', 'RME (%)'], [
            ('25-26', [safe_float(dmr_ly_td.get('bag_moist')), safe_float(dmr_ly_td.get('dmf')), safe_float(dmr_ly_td.get('me')), safe_float(dmr_ly_td.get('rme'))]),
            ('26-27', [safe_float(dmr_td.get('bag_moist')), safe_float(dmr_td.get('dmf')), safe_float(dmr_td.get('me')), safe_float(dmr_td.get('rme'))]),
        ])
        update_chart(s37_chs[2], ['Bag Pol (%)'], [
            ('25-26', [safe_float(dmr_ly_td.get('bag_pol'))]), ('26-27', [safe_float(dmr_td.get('bag_pol'))]),
        ])

    # Engineering: Slides 32 & 33 Commentary
    ec = man.get('engg_commentary') or {}
    if ec.get('s32'):
        for sh in prs.slides[31].shapes:
            if sh.has_text_frame and 'TBD' in sh.text_frame.text:
                _set_text_clear_tint(sh, str(ec['s32']))
                break
    s33_notes = [ec.get(k) for k in ('s33_1', 's33_2', 's33_3', 's33_4') if ec.get(k)]
    if s33_notes:
        tbd_shapes = [sh for sh in prs.slides[32].shapes if sh.has_text_frame and 'TBD' in sh.text_frame.text]
        for sh, txt in zip(tbd_shapes, s33_notes):
            _set_text_clear_tint(sh, str(txt))

    # Engineering: Slide 35 Season Comparison
    esc = man.get('engg_season_comp') or {}
    esc_rows = rows_to_lists(esc.get('rows'), keys=['kpi', 's24_25', 's25_26', 's26_27'])
    if esc_rows or esc.get('s35_note'):
        s35 = prs.slides[34]
        if esc.get('s35_note') and len(s35.shapes) > 3 and s35.shapes[3].has_text_frame:
            _set_text_clear_tint(s35.shapes[3], str(esc['s35_note']))
        tbls = get_tables(s35)
        if esc_rows and tbls:
            for r_idx, r in enumerate(esc_rows, start=1):
                if r_idx < len(tbls[0].rows) and r[3]:
                    set_cell_text(tbls[0].cell(r_idx, 3), r[3])
            for r_idx in range(1, len(tbls[0].rows)):
                if tbls[0].cell(r_idx, 3).text.strip() == 'TBD':
                    set_cell_text(tbls[0].cell(r_idx, 3), '-')
        remove_manual_note(s35)

    # Engineering: Slides 38 & 39 Unlogged Milling & Utility Metrics
    eu = man.get('engg_unlogged_38_39') or {}
    if any(eu.get(k) for k in ('hrs_util_pct', 'planned_stop_hrs', 'forced_stop_hrs', 'cap_util_excl_pct', 'cap_util_incl_pct', 'steam_kg_qtl', 'power_kw_tc', 'lubricant_kg', 'crush_rate_excl')):
        s38 = prs.slides[37]
        t38 = get_tables(s38)[0] if get_tables(s38) else None
        if t38:
            for ri, key in [(2, 'hrs_util_pct'), (4, 'planned_stop_hrs'), (5, 'forced_stop_hrs'), (6, 'cap_util_excl_pct'), (7, 'cap_util_incl_pct'), (12, 'steam_kg_qtl'), (13, 'power_kw_tc'), (14, 'lubricant_kg')]:
                if eu.get(key) and ri < len(t38.rows):
                    for ci in (4, 5, 6, 7):
                        set_cell_text(t38.cell(ri, ci), eu[key] if ci == 4 else '-')
            remove_manual_note(s38)
        s39 = prs.slides[38]
        t39 = get_tables(s39)[0] if get_tables(s39) else None
        if t39:
            tot_stop = round(safe_float(eu.get('planned_stop_hrs')) + safe_float(eu.get('forced_stop_hrs')), 2)
            for ri, val in [(7, eu.get('crush_rate_excl')), (8, eu.get('cap_util_excl_pct')), (9, str(tot_stop) if tot_stop else '-'), (10, eu.get('planned_stop_hrs')), (11, eu.get('forced_stop_hrs')), (22, eu.get('lubricant_kg')), (23, eu.get('power_kw_tc')), (24, eu.get('steam_kg_qtl'))]:
                if val and ri < len(t39.rows):
                    set_cell_text(t39.cell(ri, 4), val)
            remove_manual_note(s39)

    # Engineering: Slide 45 Major Stoppages
    es45 = rows_to_lists(man.get('engg_stoppages_45'), keys=['date', 'station', 'equipment', 'duration_min', 'reason', 'action'])
    if es45:
        s45 = prs.slides[44]
        tbls = get_tables(s45)
        if tbls:
            apply_manual_rows(tbls[0], es45, start_row=1, start_col=0, clear_rest=True)
            for ri in range(1, len(tbls[0].rows)):
                for ci in range(len(tbls[0].columns)):
                    if tbls[0].cell(ri, ci).text.strip() == 'TBD':
                        set_cell_text(tbls[0].cell(ri, ci), '-')
            remove_manual_note(s45)

    # Engineering: Slide 46 Long Delivery Items
    if man.get('long_delivery_46'):
        s46 = prs.slides[45]
        if len(s46.shapes) > 3 and s46.shapes[3].has_text_frame:
            _set_text_clear_tint(s46.shapes[3], str(man['long_delivery_46']))
        remove_manual_note(s46)

    # Production & QC: Slide 50 rows & LW/TD Steam/Power
    p50 = rows_to_lists(man.get('prod_50_rows'), keys=['kpi', 'lw', 'cw', 'todate'])
    p50_sp = man.get('prod_50_steam_power') or {}
    if p50 or any(p50_sp.get(k) for k in ('stm_qtl_lw', 'stm_qtl_td', 'stm_cane_lw', 'stm_cane_td', 'pwr_t_lw', 'pwr_t_td')):
        s50 = prs.slides[49]
        tbls = get_tables(s50)
        if tbls:
            if p50:
                apply_manual_rows(tbls[0], [[r[1], r[2], r[3]] for r in p50], start_row=4, start_col=2)
            for ri, lw_k, td_k in [(8, 'stm_qtl_lw', 'stm_qtl_td'), (9, 'stm_cane_lw', 'stm_cane_td'), (10, 'pwr_t_lw', 'pwr_t_td')]:
                if ri < len(tbls[0].rows):
                    if p50_sp.get(lw_k): set_cell_text(tbls[0].cell(ri, 3), p50_sp[lw_k])
                    if p50_sp.get(td_k): set_cell_text(tbls[0].cell(ri, 4), p50_sp[td_k])
            for ri in (4, 5, 7):
                for ci in (2, 3, 4):
                    if ri < len(tbls[0].rows) and tbls[0].cell(ri, ci).text.strip() == 'TBD':
                        set_cell_text(tbls[0].cell(ri, ci), '-')
            remove_manual_note(s50)

    # Production & QC: Slide 52 Projections & Grade Mix
    p52 = man.get('prod_52') or {}
    p52_vals = [p52.get(k) for k in ('proj_crush', 'proj_recovery', 'proj_sugar', 'm31_pct', 's31_pct', 'remarks') if p52.get(k)]
    if p52_vals:
        s52 = prs.slides[51]
        for idx, val in zip((4, 7, 9, 12, 15, 17), p52_vals):
            if idx < len(s52.shapes) and s52.shapes[idx].has_text_frame:
                _set_text_clear_tint(s52.shapes[idx], str(val))
        m31 = safe_float(p52.get('m31_pct'), 50.0)
        s31 = safe_float(p52.get('s31_pct'), 50.0)
        s52_chs = get_charts(s52)
        if len(s52_chs) >= 2:
            update_chart(s52_chs[0], ['M', 'S'], [('Plan', [m31, s31])])
            update_chart(s52_chs[1], ['L', 'M', 'S', 'Pharma'], [('Plan', [10.0, m31, s31, 10.0])])
        remove_manual_note(s52)

    # Production & QC: Slides 54 & 55 Sugar House Summary
    p54 = man.get('prod_54_55') or {}
    if any(p54.get(k) for k in ('molasses_stock', 'b_heavy', 'c_heavy', 'nov26_val', 'remarks')):
        s54 = prs.slides[53]
        for idx, key in [(9, 'molasses_stock'), (11, 'b_heavy'), (13, 'c_heavy')]:
            if p54.get(key) and idx < len(s54.shapes) and s54.shapes[idx].has_text_frame:
                _set_text_clear_tint(s54.shapes[idx], str(p54[key]))
        nv = safe_float(p54.get('nov26_val'), 0.0)
        for s_idx, vals in [(53, [p54.get('molasses_stock') or '-', p54.get('b_heavy') or '-', p54.get('c_heavy') or '-', p54.get('nov26_val') or '-']),
                            (54, [p54.get('b_heavy') or '-', p54.get('c_heavy') or '-', p54.get('nov26_val') or '-', p54.get('molasses_stock') or '-', p54.get('remarks') or '-'])]:
            stbls = get_tables(prs.slides[s_idx])
            if stbls:
                for ri in range(1, len(stbls[0].rows)):
                    v = vals[ri - 1] if (ri - 1) < len(vals) else '-'
                    set_cell_text(stbls[0].cell(ri, 2), v)
        s55 = prs.slides[54]
        for idx, val in zip((27, 36, 41, 50), [p54.get('molasses_stock'), p54.get('b_heavy'), p54.get('c_heavy'), p54.get('remarks')]):
            if val and idx < len(s55.shapes) and s55.shapes[idx].has_text_frame:
                _set_text_clear_tint(s55.shapes[idx], str(val))
        s54_chs = get_charts(s54)
        if s54_chs and nv > 0:
            update_chart(s54_chs[0], ['Total Production', 'Bagging – RS', 'Bagging – DS'], [
                ('Nov-24', [2.11, 1.2, 0.91]), ('Nov-25', [2.5, 1.57, 0.93]), ('Nov-26', [nv, round(nv * 0.6, 2), round(nv * 0.4, 2)]),
            ])
        remove_manual_note(s54)
        remove_manual_note(s55)

    # Production: Slide 48 General Observations
    p48_obs = man.get('prod_48_obs') or {}
    s48 = prs.slides[47]
    for sh_idx, k in [(5, 'obs1'), (21, 'obs2')]:
        if sh_idx < len(s48.shapes) and s48.shapes[sh_idx].has_text_frame:
            if p48_obs.get(k):
                _set_text_clear_tint(s48.shapes[sh_idx], str(p48_obs[k]))
            else:
                set_shape_text(s48.shapes[sh_idx], 'TBD (Enter in Modal -> Production & QC -> Slide 48)')
                tint_shape(s48.shapes[sh_idx], 'modal')

    # Production: Slide 56 CAPEX Status (Multi-row table + total + chart + benefits)
    s56 = prs.slides[55]
    p56_rows = rows_to_lists(man.get('prod_56_capex'), keys=['item', 'spend', 'benefit'])
    p56_valid = [r for r in p56_rows if str(r[1] or '').strip() or str(r[2] or '').strip()]
    s56_chs = get_charts(s56)
    if p56_valid:
        tot_spend = sum(safe_float(r[1]) for r in p56_valid)
        if len(s56.shapes) > 3 and s56.shapes[3].has_text_frame:
            _set_text_clear_tint(s56.shapes[3], f"₹{fnum(tot_spend, 1)} L")
        if s56_chs:
            clear_val_axis_bounds(s56_chs[0], clear_min=True, clear_max=True)
            update_chart(s56_chs[0], [str(r[0])[:28] for r in p56_valid[:9]], [
                ('Utilized budget (₹ L)', [safe_float(r[1]) for r in p56_valid[:9]]),
            ])
        for bi, sh_idx in enumerate(range(6, 15)):
            if sh_idx < len(s56.shapes) and s56.shapes[sh_idx].has_text_frame:
                txt = str(p56_valid[bi][2]) if bi < len(p56_valid) else ''
                _set_text_clear_tint(s56.shapes[sh_idx], txt)
        remove_manual_note(s56)
    else:
        if len(s56.shapes) > 3 and s56.shapes[3].has_text_frame:
            set_shape_text(s56.shapes[3], 'TBD')
            tint_shape(s56.shapes[3], 'modal')
        if s56_chs:
            update_chart(s56_chs[0], ['Item 1'], [('Utilized budget (₹ L)', [0.0])])
        for sh_idx in range(6, 15):
            if sh_idx < len(s56.shapes) and s56.shapes[sh_idx].has_text_frame:
                set_shape_text(s56.shapes[sh_idx], 'TBD' if sh_idx == 6 else '')
                if sh_idx == 6: tint_shape(s56.shapes[sh_idx], 'modal')

    # Production: Slides 58, 59, 61, 62 ROI Case Studies (Modal-driven; TBD when blank)
    def _apply_roi_map(slide_idx, data_dict, mapping):
        sl = prs.slides[slide_idx]
        has_any = any(str(data_dict.get(k) or '').strip() for _, k in mapping)
        for sh_idx, key in mapping:
            if sh_idx < len(sl.shapes) and sl.shapes[sh_idx].has_text_frame:
                val = str(data_dict.get(key) or '').strip()
                if val:
                    _set_text_clear_tint(sl.shapes[sh_idx], val)
                else:
                    set_shape_text(sl.shapes[sh_idx], 'TBD')
                    tint_shape(sl.shapes[sh_idx], 'modal')
        if has_any:
            remove_manual_note(sl)
        return has_any

    p58 = man.get('prod_58_roi') or {}
    if _apply_roi_map(57, p58, [(5, 'cane_mt'), (10, 'a1_pct'), (15, 'stm_pct'), (20, 'stm_req_mt'), (24, 'stm_saved_pct'), (28, 'stm_saved_mt'), (32, 'bag_saved_mt'), (36, 'savings_lakh'), (40, 'investment_lakh')]):
        s58_chs = get_charts(prs.slides[57])
        if s58_chs:
            sv = safe_float(p58.get('stm_saved_mt'))
            rq = max(safe_float(p58.get('stm_req_mt')) - sv, 0.0)
            update_chart(s58_chs[0], ['Saved by second vapour', 'Still required'], [('Steam', [sv, rq])])

    p59 = man.get('prod_59_roi') or {}
    if _apply_roi_map(58, p59, [(5, 'existing_stm'), (7, 'delta_pts'), (12, 'after_stm'), (20, 'stm_saved_mt'), (24, 'bag_saved_mt'), (28, 'benefit_lakh'), (32, 'investment_lakh')]):
        s59_chs = get_charts(prs.slides[58])
        if s59_chs:
            update_chart(s59_chs[0], ['Benefit / season', 'Investment'], [('₹ Lacs', [safe_float(p59.get('benefit_lakh')), safe_float(p59.get('investment_lakh'))])])

    _apply_roi_map(60, man.get('prod_61_roi') or {}, [(6, 'invested'), (10, 'gross_benefit'), (15, 'net_saving'), (18, 'business_case')])
    _apply_roi_map(61, man.get('prod_62_roi') or {}, [(6, 'bagacillo'), (9, 'sugar_loss'), (12, 'bagasse_save'), (14, 'gross_total'), (18, 'mud_ded'), (21, 'chem_cost'), (24, 'maint_cost'), (27, 'operators'), (29, 'ded_total'), (32, 'net_saving')])

    # Production & QC: Slide 64 Executive Commentary
    pc64 = man.get('power_commentary_64') or {}
    for idx, key in [(10, 'c1'), (20, 'c2'), (31, 'c3'), (41, 'c4')]:
        if pc64.get(key) and idx < len(prs.slides[63].shapes) and prs.slides[63].shapes[idx].has_text_frame:
            _set_text_clear_tint(prs.slides[63].shapes[idx], str(pc64[key]))
    if any(pc64.get(k) for k in ('c1', 'c2', 'c3', 'c4')):
        remove_manual_note(prs.slides[63])

    # QC: Slide 91 & Slide 94
    q91 = rows_to_lists(man.get('qc_91_rows'), keys=['parameter', 'target', 'lw', 'cw', 'todate'])
    if q91:
        s91 = prs.slides[90]
        tbls = get_tables(s91)
        if tbls:
            t91 = tbls[0]
            apply_manual_rows(t91, [[r[3], r[4], r[2]] for r in q91], start_row=13, start_col=3)
            for ri in [5, 9] + list(range(13, len(t91.rows))):
                for ci in (3, 4, 5, 7, 8):
                    if ri < len(t91.rows) and ci < len(t91.columns) and t91.cell(ri, ci).text.strip() == 'TBD':
                        set_cell_text(t91.cell(ri, ci), '-')
            remove_manual_note(s91)

    q94 = rows_to_lists(man.get('qc_94_certs'), keys=['cert', 'implementation', 'validity', 'status', 'remarks'], ignore_keys=('cert',))
    if q94:
        s94 = prs.slides[93]
        tbls = get_tables(s94)
        if tbls:
            apply_manual_rows(tbls[0], [[i + 1, r[0], r[1], r[2], r[3], r[4]] for i, r in enumerate(q94)], start_row=1, start_col=0, clear_rest=True)
            remove_manual_note(s94)

    # Power Plant: Slide 65 Availability & Remark
    p65 = man.get('power_65_avail') or {}
    p65_rows = rows_to_lists(p65.get('rows'), keys=['equipment', 'avail_pct', 'plf_pct'])
    if p65_rows or p65.get('remark'):
        s65 = prs.slides[64]
        tbls = get_tables(s65)
        if p65_rows and tbls:
            apply_manual_rows(tbls[0], [[r[1], r[2]] for r in p65_rows], start_row=1, start_col=2)
            if len(tbls[0].rows) > 8 and tbls[0].cell(8, 3).text.strip() == 'TBD':
                set_cell_text(tbls[0].cell(8, 3), tbls[0].cell(8, 2).text.strip() or '-')
        if p65.get('remark') and len(s65.shapes) > 2 and s65.shapes[2].has_text_frame:
            _set_text_clear_tint(s65.shapes[2], str(p65['remark']))
        remove_manual_note(s65)

    # Power Plant: Slide 67 Efficiency
    p67 = rows_to_lists(man.get('power_67_eff'), keys=['unit', 'lw_eff', 'cw_eff', 'todate_eff', 'target_eff'])
    if p67:
        s67 = prs.slides[66]
        tbls = get_tables(s67)
        if tbls:
            apply_manual_rows(tbls[0], [[r[1], r[2], r[3], r[4]] for r in p67], start_row=6, start_col=4)
            if len(tbls[0].rows) > 9:
                for ci in (4, 5, 6, 7):
                    if tbls[0].cell(9, ci).text.strip() == 'TBD':
                        set_cell_text(tbls[0].cell(9, ci), '-')
            remove_manual_note(s67)

    # Power Plant: Slide 68 Note
    if man.get('power_68_note'):
        s68 = prs.slides[67]
        if len(s68.shapes) > 7 and s68.shapes[7].has_text_frame:
            _set_text_clear_tint(s68.shapes[7], str(man['power_68_note']))
        remove_manual_note(s68)

    # Power Plant: Slide 70 Gross SHR
    p70 = man.get('power_70_shr') or {}
    if any(p70.get(k) for k in ('gross_shr_lw', 'gross_shr_cw', 'gross_shr_todate', 'target_shr')):
        s70 = prs.slides[69]
        tbls = get_tables(s70)
        if tbls and len(tbls[0].rows) > 6:
            for ci, val in [(6, p70.get('gross_shr_lw')), (7, p70.get('gross_shr_cw')), (8, p70.get('gross_shr_todate'))]:
                if val and ci < len(tbls[0].columns):
                    set_cell_text(tbls[0].cell(6, ci), val)
            for ci in range(2, len(tbls[0].columns)):
                if tbls[0].cell(6, ci).text.strip() == 'TBD':
                    set_cell_text(tbls[0].cell(6, ci), p70.get('gross_shr_cw') or '-')
        remove_manual_note(s70)

    # Power Plant: Slide 71 Bagasse LW Stock
    bag = man.get('bagasse') or {}
    if bag.get('lw_stock'):
        s71 = prs.slides[70]
        tbls = get_tables(s71)
        if tbls and len(tbls[0].rows) > 11:
            set_cell_text(tbls[0].cell(11, 4), bag['lw_stock'])

    # Power Plant: Slide 72 Energy Saving
    p72 = man.get('power_72_energy') or {}
    p72_rows = rows_to_lists(p72.get('rows'), keys=['initiative', 'target_kw', 'actual_kw', 'saving_mwh'])
    if p72_rows or any(p72.get(k) for k in ('note1', 'note2', 'note3')):
        s72 = prs.slides[71]
        tbls = get_tables(s72)
        if p72_rows and tbls:
            apply_manual_rows(tbls[0], [[r[1], r[2], r[3]] for r in p72_rows], start_row=1, start_col=1, clear_rest=True)
        for idx, key in [(13, 'note1'), (14, 'note2'), (17, 'note3')]:
            if p72.get(key) and idx < len(s72.shapes) and s72.shapes[idx].has_text_frame:
                _set_text_clear_tint(s72.shapes[idx], str(p72[key]))
        remove_manual_note(s72)

    # Power Plant: Slides 74-78 Observations & Capex
    p74 = man.get('power_74_obs') or {}
    for idx, key in [(2, 'obs1'), (6, 'obs2'), (7, 'obs3')]:
        if p74.get(key) and idx < len(prs.slides[73].shapes) and prs.slides[73].shapes[idx].has_text_frame:
            _set_text_clear_tint(prs.slides[73].shapes[idx], str(p74[key]))
    if any(p74.get(k) for k in ('obs1', 'obs2', 'obs3')):
        remove_manual_note(prs.slides[73])
    p75 = man.get('power_75_summary') or {}
    for idx, key in [(7, 's1'), (8, 's2'), (9, 's3')]:
        if p75.get(key) and idx < len(prs.slides[74].shapes) and prs.slides[74].shapes[idx].has_text_frame:
            _set_text_clear_tint(prs.slides[74].shapes[idx], str(p75[key]))
    if any(p75.get(k) for k in ('s1', 's2', 's3')):
        remove_manual_note(prs.slides[74])
    p76 = rows_to_lists(man.get('power_76_77_capex'), keys=['item', 'budget', 'actual', 'status'])
    if p76:
        for s_idx in (75, 76):
            tbls = get_tables(prs.slides[s_idx])
            if tbls:
                apply_manual_rows(tbls[0], [[r[1], r[2], r[3]] for r in p76], start_row=1, start_col=5, clear_rest=True)
                for ri in range(1, len(tbls[0].rows)):
                    for ci in range(5, len(tbls[0].columns)):
                        if tbls[0].cell(ri, ci).text.strip() == 'TBD':
                            set_cell_text(tbls[0].cell(ri, ci), '')
                remove_manual_note(prs.slides[s_idx])
    p78 = rows_to_lists(man.get('power_78_capex'), keys=['item', 'actual', 'remarks'])
    if p78:
        s78 = prs.slides[77]
        tbls = get_tables(s78)
        if tbls:
            apply_manual_rows(tbls[0], [[r[1], r[2]] for r in p78], start_row=1, start_col=5, clear_rest=True)
            remove_manual_note(s78)

    clamp_out_of_bounds_shapes(prs)


def clamp_out_of_bounds_shapes(prs):
    max_w = prs.slide_width
    max_h = prs.slide_height
    pad_x = Inches(0.15)
    pad_y = Inches(0.05)
    for s_idx in (7, 9, 48, 49, 52):
        if s_idx >= len(prs.slides):
            continue
        for sh in prs.slides[s_idx].shapes:
            if sh.left is None or sh.top is None or sh.width is None or sh.height is None:
                continue
            if sh.left < 0:
                sh.width = max(Inches(1.0), sh.width + sh.left - pad_x)
                sh.left = pad_x
            if sh.left + sh.width > max_w:
                sh.width = max(Inches(1.0), max_w - sh.left - pad_x)
            if sh.top < 0:
                sh.top = pad_y
            if sh.top + sh.height > max_h:
                sh.top = max(pad_y, max_h - sh.height - pad_y)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--template', required=True)
    ap.add_argument('--data', required=True)
    ap.add_argument('--out', required=True)
    args = ap.parse_args()

    prs = Presentation(args.template)
    data = json.load(open(args.data, encoding='utf-8'))
    apply_updates(prs, data)
    prs.save(args.out)
    print('GENERATED', args.out)


if __name__ == '__main__':
    main()
