/**
 * Fill Monday Review template slides 1–95 (Zuari design preserved).
 * DigiLog MySQL; fixed week 28 Nov–04 Dec 2026 (no season fallback).
 * Missing DigiLog values → empty (wipe template numbers; never invent).
 * Optional: backend/manual/manual_overrides.json (human) merged after DigiLog.
 *
 * Run: npm run spe:monday-slides
 * Out: backend/exports/Monday_Review_Slides_1_95.pptx
 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const mysql = require('mysql2/promise');

const {
  buildPreferredWindows,
  computeSpeWindowMetrics,
  buildSpeGrid,
} = require('../utils/speSlide3Measures');

/** Fixed review week — do not fall back to other seasons. */
const FIXED_WEEK_END = '2026-12-04';
const {
  computeLossWindow,
  buildLossDailySeries,
  formatTrendLabel,
} = require('../utils/speSlide4Measures');
const { computeDmrKpis, n, wavg, avg } = require('../utils/dmrDailyMeasures');

const GATE =
  "sup_mod IN ('18 QCART','36 QTROLLY','45 QTROLLY','63 QTROLLY','99 QTROLLY','99 QTRUCK') AND v_code IS NOT NULL";
const CENTER = "center IS NOT NULL AND center != ''";
const GATE_HRS = 'TIMESTAMPDIFF(MINUTE, kacha_token_datetime, gross_datetime) / 60.0';

function loadEnv(file) {
  const out = {};
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (m) out[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
  }
  return out;
}

function maskUri(uri) {
  return String(uri || '').replace(/\/\/([^:@/]+):([^@/]+)@/, '//$1:***@');
}

function display(v) {
  if (v == null || v === '') return null;
  return v;
}

function fmtWeekLabel(fromIso, toIso) {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const [fy, fm, fd] = fromIso.split('-').map(Number);
  const [ty, tm, td] = toIso.split('-').map(Number);
  return `${fd} ${months[fm - 1]} to ${String(td).padStart(2, '0')} ${months[tm - 1]} ${ty}`;
}

function fmtScorecardPeriod(fromIso, toIso) {
  const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const [, fm, fd] = fromIso.split('-').map(Number);
  const [, tm, td] = toIso.split('-').map(Number);
  return `PERFORMANCE SCORECARD · ${String(fd).padStart(2, '0')} ${months[fm - 1]}–${String(td).padStart(2, '0')} ${months[tm - 1]}`;
}

function round2(v) {
  if (v == null || !Number.isFinite(Number(v))) return null;
  return Number(Number(v).toFixed(2));
}

function daysInclusive(from, to) {
  const a = new Date(`${from}T00:00:00Z`);
  const b = new Date(`${to}T00:00:00Z`);
  return Math.max(1, Math.round((b - a) / 86400000) + 1);
}

function shiftIsoYears(iso, years) {
  const [y, m, d] = iso.split('-').map(Number);
  return `${y + years}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function pctOf(part, whole) {
  if (part == null || whole == null || !Number(whole)) return null;
  return round2((Number(part) / Number(whole)) * 100);
}

function polDist(bal) {
  const cane = bal.polInCane;
  return {
    polInCane: 100,
    mixJuice: pctOf(bal.polInMixedJuice, cane),
    bagasse: pctOf(bal.polInBagasse, cane),
    clearJuice: null, // DigiLog has no clear-juice % cane
    pressMud: pctOf(bal.polInFilterCake, cane),
    finalMolasses: pctOf(bal.polInFinalMolasses, cane),
    undetermined: pctOf(bal.undeterminedLoss, cane),
    sugar: pctOf(bal.polInSugar, cane),
  };
}

async function fetchDmr(conn, from, to) {
  const [rows] = await conn.query(
    `SELECT * FROM dmr_daily WHERE \`Date\` IS NOT NULL AND \`Date\` BETWEEN ? AND ? ORDER BY \`Date\``,
    [from, to]
  );
  return rows || [];
}

async function fetchRange(conn, table, from, to) {
  try {
    const [rows] = await conn.query(
      `SELECT * FROM \`${table}\` WHERE \`Date\` IS NOT NULL AND \`Date\` BETWEEN ? AND ?`,
      [from, to]
    );
    return rows || [];
  } catch {
    return [];
  }
}

function polBalance(dmrRows) {
  const wt = (r) => {
    const t = n(r['CANE CRUSHED [DS]']) + n(r['CANE CRUSHED [REF]']);
    const toSugar = t - n(r['FOR SYRUP(CANE QTY)']);
    return toSugar > 0 ? toSugar : t || 1;
  };
  const pick = (col) => round2(wavg(dmrRows, col, wt) ?? avg(dmrRows, col));
  const dmr = computeDmrKpis(dmrRows);
  return {
    polInCane: pick('Plant POL IN CANE DS'),
    polInMixedJuice: pick('Plant POL IN MIXED JUICE DS'),
    polInBagasse: pick('Plant POL IN BAGASSE DS'),
    polInFinalMolasses: pick('Plant POL IN F MOL DS'),
    polInFilterCake: pick('Plant POL IN F CAKE DS'),
    undeterminedLoss: pick('Plant UNKNOWN  DS'),
    polInSugar: round2(dmr.sugarRecovery),
  };
}

function flowLabels(bal) {
  const p = (v) => (v == null ? '' : `${v}`);
  const share = (part, whole) => {
    const v = pctOf(part, whole);
    return v == null ? '' : `${v} %`;
  };
  const cane = bal.polInCane;
  // If core pol missing, leave flow boxes empty (do not keep template text)
  if (cane == null) {
    return {
      polInCane: '',
      bagasse: '',
      mixJuice: '',
      clearJuice: '',
      fCake: '',
      sugar: '',
      molasses: '',
      unLoss: '',
    };
  }
  return {
    polInCane: `  Pol in Cane (${p(cane)} %) |                   100 %`,
    bagasse: `  Bagasse (${p(bal.polInBagasse)}%) |              ${share(bal.polInBagasse, cane)}`,
    mixJuice: `Mix Juice (${p(bal.polInMixedJuice)} %) |              ${share(bal.polInMixedJuice, cane)}`,
    clearJuice: `Clear Juice () | `,
    fCake: `    F.Cake (${p(bal.polInFilterCake)} %) |             ${share(bal.polInFilterCake, cane)}`,
    sugar: `Sugar (${p(bal.polInSugar)}%) | ${share(bal.polInSugar, cane)}`,
    molasses: `Molasses (${p(bal.polInFinalMolasses)} %) | ${share(bal.polInFinalMolasses, cane)}`,
    unLoss: `UN. loss (${p(bal.undeterminedLoss)} %) | ${share(bal.undeterminedLoss, cane)} | `,
  };
}

async function caneWindowMetrics(conn, from, to, crushLq) {
  const days = daysInclusive(from, to);
  let indentTotal = null;
  let purchaseTotal = null;
  try {
    const [[ind]] = await conn.query(
      `SELECT SUM(indent_qty) AS total FROM centre_indent_data
       WHERE indent_date IS NOT NULL AND indent_date BETWEEN ? AND ?`,
      [from, to]
    );
    indentTotal = ind?.total != null ? Number(ind.total) : null;
  } catch {
    /* table may be missing */
  }
  try {
    const [[pur]] = await conn.query(
      `SELECT SUM(purchase_qty) AS total FROM centre_purchase_data
       WHERE purchase_date IS NOT NULL AND purchase_date BETWEEN ? AND ?`,
      [from, to]
    );
    purchaseTotal = pur?.total != null ? Number(pur.total) : null;
  } catch {
    /* table may be missing */
  }

  const indentLqDay =
    indentTotal != null && Number.isFinite(indentTotal) ? round2(indentTotal / days / 1e5) : null;
  const crushLqDay =
    crushLq != null && Number.isFinite(Number(crushLq)) ? round2(Number(crushLq) / days) : null;
  const maturity =
    indentTotal != null && indentTotal > 0 && purchaseTotal != null
      ? round2((purchaseTotal / indentTotal) * 100)
      : null;

  let holdCentre = null;
  let centreYard = null;
  try {
    const [[c]] = await conn.query(
      `SELECT
         AVG(CASE WHEN holding_time_center >= 0 AND holding_time_center <= 24 THEN holding_time_center END) AS hold_le24,
         AVG(CASE WHEN yard_waiting_time >= 0 AND yard_waiting_time <= 24 THEN yard_waiting_time END) AS yard_le24
       FROM cnt_performance
       WHERE report_date BETWEEN ? AND ? AND ${CENTER}`,
      [from, to]
    );
    holdCentre = round2(c?.hold_le24);
    centreYard = round2(c?.yard_le24);
  } catch {
    /* optional */
  }

  let gateYard = null;
  try {
    const [[g]] = await conn.query(
      `SELECT AVG(CASE WHEN ${GATE_HRS} >= 0 AND ${GATE_HRS} <= 24 THEN ${GATE_HRS} END) AS wait_le24
       FROM g_ctc WHERE m_date BETWEEN ? AND ? AND ${GATE}`,
      [from, to]
    );
    gateYard = round2(g?.wait_le24);
  } catch {
    /* optional */
  }

  return {
    indentLqDay: display(indentLqDay),
    crushLqDay: display(crushLqDay),
    maturity: display(maturity),
    holdCentre: display(holdCentre),
    gateYard: display(gateYard),
    centreYard: display(centreYard),
  };
}

async function polOnDate(conn, iso) {
  try {
    const [rows] = await conn.query(
      `SELECT \`Plant POL IN CANE DS\` AS pol FROM dmr_daily WHERE \`Date\` = ? LIMIT 1`,
      [iso]
    );
    const v = rows?.[0]?.pol;
    return v == null || v === '' ? null : round2(Number(v));
  } catch {
    return null;
  }
}

async function fieldBrix(conn, from, to) {
  try {
    const [[r]] = await conn.query(
      `SELECT AVG(MiddleBrix) AS avg_brix, COUNT(*) AS n
       FROM brix_field_sampling WHERE \`Date\` BETWEEN ? AND ?`,
      [from, to]
    );
    if (!r || !Number(r.n)) return null;
    return round2(r.avg_brix);
  } catch {
    return null;
  }
}

function fmtPct(v) {
  return v == null ? null : `${v}%`;
}

function fmtH(v) {
  if (v == null) return null;
  const s = Number(v).toFixed(2);
  return `${s} h`;
}

function subline(lw, td, unit = '') {
  if (lw == null && td == null) return '';
  const a = lw == null ? '' : `${lw}${unit}`;
  const b = td == null ? '' : `${td}${unit}`;
  return `Last week: ${a} · till date ${b}`;
}

/** Deep-merge manual overrides: non-null / non-empty override wins. */
function mergeOverrides(base, override) {
  if (override == null || typeof override !== 'object' || Array.isArray(override)) {
    return base;
  }
  const out = Array.isArray(base) ? [...base] : { ...(base || {}) };
  for (const [k, v] of Object.entries(override)) {
    if (v === null || v === '') continue;
    if (v && typeof v === 'object' && !Array.isArray(v) && typeof out[k] === 'object' && out[k] && !Array.isArray(out[k])) {
      out[k] = mergeOverrides(out[k], v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

function collectNullPaths(obj, prefix = '', out = []) {
  if (obj == null) {
    out.push({ path: prefix || '(root)', reason: 'missing DigiLog value — needs manual override or leave blank' });
    return out;
  }
  if (typeof obj !== 'object') return out;
  if (Array.isArray(obj)) {
    obj.forEach((v, i) => collectNullPaths(v, `${prefix}[${i}]`, out));
    return out;
  }
  for (const [k, v] of Object.entries(obj)) {
    const p = prefix ? `${prefix}.${k}` : k;
    if (v == null || v === '') out.push({ path: p, reason: 'null/empty after DigiLog extract' });
    else if (typeof v === 'object') collectNullPaths(v, p, out);
  }
  return out;
}

async function writeManualChecklist(xlsxPath, rows, meta) {
  const ExcelJS = require('exceljs');
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Manual checklist');
  ws.addRow(['Monday Review — fields still empty after DigiLog extract']);
  ws.addRow([`Season: ${meta.seasonUsed}`, `CW: ${meta.cw}`, `Generated: ${new Date().toISOString()}`]);
  ws.addRow([]);
  ws.addRow(['Path', 'Action']);
  for (const r of rows) ws.addRow([r.path, r.reason]);
  ws.getColumn(1).width = 48;
  ws.getColumn(2).width = 56;
  await wb.xlsx.writeFile(xlsxPath);
}

(async () => {
  const root = path.join(__dirname, '..');
  const env = loadEnv(path.join(root, '.env'));
  if (!env.DATABASE_URL) {
    console.error('DATABASE_URL missing');
    process.exit(1);
  }

  const conn = await mysql.createConnection({ uri: env.DATABASE_URL, dateStrings: true });
  await conn.query('SET SESSION TRANSACTION READ ONLY');
  await conn.query('START TRANSACTION READ ONLY');

  const [[meta]] = await conn.query('SELECT DATABASE() AS db, @@hostname AS host');
  console.log('DB', meta.db, 'host', meta.host, 'uri', maskUri(env.DATABASE_URL));

  const windows = buildPreferredWindows(FIXED_WEEK_END);
  const seasonUsed = 'SS26-27 (fixed PPT week)';
  const fallback = 'none';

  // Hard-assert fixed review windows (reject any drift / fallback)
  const expected = {
    cw: { from: '2026-11-28', to: '2026-12-04' },
    lw: { from: '2026-11-21', to: '2026-11-27' },
    td: { from: '2026-11-01', to: '2026-12-04' },
  };
  for (const key of ['cw', 'lw', 'td']) {
    if (windows[key].from !== expected[key].from || windows[key].to !== expected[key].to) {
      console.error('Window mismatch', key, windows[key], 'expected', expected[key]);
      process.exit(1);
    }
  }
  console.log('Season used:', seasonUsed, '(no fallback)');
  console.log('CW', windows.cw, 'LW', windows.lw, 'TD', windows.td);

  function addDaysIsoLocal(iso, days) {
    const d = new Date(`${iso}T00:00:00`);
    d.setDate(d.getDate() + days);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  // Slide 2 month windows inside the fixed season (bounded by CW end)
  const cmWin = {
    from: `${windows.cw.to.slice(0, 7)}-01`,
    to: windows.cw.to,
  }; // Dec 2026-12-01 → 2026-12-04
  const lmTo = addDaysIsoLocal(cmWin.from, -1);
  const lmWin = {
    from: `${lmTo.slice(0, 7)}-01`,
    to: lmTo,
  }; // Nov 2026-11-01 → 2026-11-30

  async function metricsFor(win) {
    const dmrRows = await fetchDmr(conn, win.from, win.to);
    const powerRows = await fetchRange(conn, 'ph_power', win.from, win.to);
    const steamRows = await fetchRange(conn, 'ph_steam', win.from, win.to);
    const distilleryRows = await fetchRange(conn, 'distillery_operations', win.from, win.to);
    // Guard: every fetched row Date must lie inside [from, to]
    for (const [label, rows] of [
      ['dmr', dmrRows],
      ['ph_power', powerRows],
      ['ph_steam', steamRows],
      ['distillery', distilleryRows],
    ]) {
      for (const r of rows) {
        const d = String(r.Date || '').slice(0, 10);
        if (d && (d < win.from || d > win.to)) {
          console.error(`Date leak in ${label}: ${d} outside ${win.from}→${win.to}`);
          process.exit(1);
        }
      }
    }
    return {
      dmrRows,
      powerRows,
      distilleryRows,
      spe: computeSpeWindowMetrics({
        dmrRows,
        powerRows,
        steamRows,
        distilleryRows,
        from: win.from,
        to: win.to,
        baggingCapacityQtl: null,
      }),
      loss: computeLossWindow(dmrRows),
      pol: polBalance(dmrRows),
    };
  }

  const cwM = await metricsFor(windows.cw);
  const lwM = await metricsFor(windows.lw);
  const tdM = await metricsFor(windows.td);
  const cmM = await metricsFor(cmWin);
  const lmM = await metricsFor(lmWin);

  console.log('Date-range coverage (row counts):');
  for (const [name, win, m] of [
    ['CW', windows.cw, cwM],
    ['LW', windows.lw, lwM],
    ['TD', windows.td, tdM],
    ['CM', cmWin, cmM],
    ['LM', lmWin, lmM],
  ]) {
    console.log(
      `  ${name} ${win.from}→${win.to} | dmr=${m.dmrRows.length} power=${m.powerRows.length} dist=${m.distilleryRows.length}`
    );
  }
  const grid = buildSpeGrid({ cw: cwM.spe, lw: lwM.spe, td: tdM.spe }).map((r) => ({
    ...r,
    cw: display(r.cw),
    lw: display(r.lw),
    td: display(r.td),
  }));

  const daily = buildLossDailySeries(tdM.dmrRows).map((d) => ({
    ...d,
    label: formatTrendLabel(d.date),
  }));

  // Slide 2 — CM/LM/YTD all from fixed-season windows (budgets stay null → blank)
  const slide2 = {
    production: {
      sugar: {
        cmBudget: null,
        cmActual: display(cmM.spe.sugarLq),
        lmBudget: null,
        lmActual: display(lmM.spe.sugarLq),
        ytdBudget: null,
        ytdActual: display(tdM.spe.sugarLq),
      },
      power: {
        cmBudget: null,
        cmActual: display(cmM.spe.powerGenLu),
        lmBudget: null,
        lmActual: display(lmM.spe.powerGenLu),
        ytdBudget: null,
        ytdActual: display(tdM.spe.powerGenLu),
      },
      ethanol: {
        cmBudget: null,
        cmActual: display(cmM.spe.ethanolLl),
        lmBudget: null,
        lmActual: display(lmM.spe.ethanolLl),
        ytdBudget: null,
        ytdActual: display(tdM.spe.ethanolLl),
      },
    },
    sales: {
      sugar: { cmBudget: null, cmActual: null, lmBudget: null, lmActual: null, ytdBudget: null, ytdActual: null },
      power: {
        cmBudget: null,
        cmActual: display(cmM.spe.powerExportLu),
        lmBudget: null,
        lmActual: display(lmM.spe.powerExportLu),
        ytdBudget: null,
        ytdActual: display(tdM.spe.powerExportLu),
      },
      ethanol: { cmBudget: null, cmActual: null, lmBudget: null, lmActual: null, ytdBudget: null, ytdActual: null },
    },
  };

  const distCw = polDist(cwM.pol);
  const distLw = polDist(lwM.pol);

  const caneCw = await caneWindowMetrics(conn, windows.cw.from, windows.cw.to, cwM.spe.crushLq);
  const caneLw = await caneWindowMetrics(conn, windows.lw.from, windows.lw.to, lwM.spe.crushLq);
  const caneTd = await caneWindowMetrics(conn, windows.td.from, windows.td.to, tdM.spe.crushLq);

  const polDay = await polOnDate(conn, windows.cw.to);
  const polDayLy = await polOnDate(conn, shiftIsoYears(windows.cw.to, -1));
  const brix = await fieldBrix(conn, windows.cw.from, windows.cw.to);

  const airaTd = {
    polInCane: display(tdM.pol.polInCane),
    polInMixedJuice: display(tdM.pol.polInMixedJuice),
    polInBagasse: display(tdM.pol.polInBagasse),
    polInFilterCake: display(tdM.pol.polInFilterCake),
    polInFinalMolasses: display(tdM.pol.polInFinalMolasses),
    undeterminedLoss: display(tdM.pol.undeterminedLoss),
    totalLoss: display(tdM.loss.total),
    recovery: display(tdM.spe.sugarRecovery ?? tdM.pol.polInSugar),
  };

  const payload = {
    seasonUsed,
    fallback,
    windows,
    weekLabel: fmtWeekLabel(windows.cw.from, windows.cw.to),
    slide2,
    slide3: { grid },
    slide4: {
      totals: {
        cw: display(cwM.loss.total),
        lw: display(lwM.loss.total),
        td: display(tdM.loss.total),
      },
      components: {
        bagasse: { cw: display(cwM.loss.bagasse), lw: display(lwM.loss.bagasse), td: display(tdM.loss.bagasse) },
        fCake: { cw: display(cwM.loss.fCake), lw: display(lwM.loss.fCake), td: display(tdM.loss.fCake) },
        fMol: { cw: display(cwM.loss.fMol), lw: display(lwM.loss.fMol), td: display(tdM.loss.fMol) },
        unknown: { cw: display(cwM.loss.unknown), lw: display(lwM.loss.unknown), td: display(tdM.loss.unknown) },
      },
      daily,
    },
    slide5: {
      thisWeek: cwM.pol,
      lastWeek: lwM.pol,
      flowThisWeek: flowLabels(cwM.pol),
      flowLastWeek: flowLabels(lwM.pol),
    },
    slide6: {
      thisWeek: distCw,
      lastWeek: distLw,
    },
    slide7: {
      thisWeek: {
        polInCane: display(cwM.pol.polInCane),
        mixJuice: display(cwM.pol.polInMixedJuice),
        bagasse: display(cwM.pol.polInBagasse),
        pressMud: display(cwM.pol.polInFilterCake),
        finalMolasses: display(cwM.pol.polInFinalMolasses),
        undetermined: display(cwM.pol.undeterminedLoss),
        sugar: display(cwM.pol.polInSugar),
      },
      lastWeek: {
        polInCane: display(lwM.pol.polInCane),
        mixJuice: display(lwM.pol.polInMixedJuice),
        bagasse: display(lwM.pol.polInBagasse),
        pressMud: display(lwM.pol.polInFilterCake),
        finalMolasses: display(lwM.pol.polInFinalMolasses),
        undetermined: display(lwM.pol.undeterminedLoss),
        sugar: display(lwM.pol.polInSugar),
      },
    },
    slide8: {
      asOn: windows.cw.to,
      title: `Pol Balance Comparison with Nearby as on ${windows.cw.to.slice(8, 10)}.${windows.cw.to.slice(5, 7)}.${windows.cw.to.slice(0, 4)} (To Date)`,
      aira: airaTd,
      // Peer mills not in DigiLog
      gola: null,
      kumbhi: null,
      hargaon: null,
    },
    slide10: {
      periodBanner: fmtScorecardPeriod(windows.cw.from, windows.cw.to),
      dailyIndent: {
        value: caneCw.indentLqDay,
        sub: subline(caneLw.indentLqDay, caneTd.indentLqDay),
      },
      dailyCrush: {
        value: caneCw.crushLqDay,
        sub: subline(caneLw.crushLqDay, caneTd.crushLqDay),
      },
      maturity: {
        value: caneCw.maturity == null ? null : `${caneCw.maturity}%`,
        sub: subline(
          caneLw.maturity == null ? null : `${caneLw.maturity}%`,
          caneTd.maturity == null ? null : `${caneTd.maturity}%`
        ),
      },
      polInCaneDay: {
        value: fmtPct(polDay),
        sub: polDayLy == null ? '' : `Last season, same crop day: ${polDayLy}%`,
      },
      holdCentre: {
        value: fmtH(caneCw.holdCentre),
        sub: subline(
          caneLw.holdCentre == null ? null : Number(caneLw.holdCentre).toFixed(2),
          caneTd.holdCentre == null ? null : Number(caneTd.holdCentre).toFixed(2),
          ' h'
        ),
      },
      gateYard: {
        value: fmtH(caneCw.gateYard),
        sub: subline(
          caneLw.gateYard == null ? null : Number(caneLw.gateYard).toFixed(2),
          caneTd.gateYard == null ? null : Number(caneTd.gateYard).toFixed(2),
          ' h'
        ),
      },
      centreYard: {
        value: fmtH(caneCw.centreYard),
        sub: subline(
          caneLw.centreYard == null ? null : Number(caneLw.centreYard).toFixed(2),
          caneTd.centreYard == null ? null : Number(caneTd.centreYard).toFixed(2),
          ' h'
        ),
      },
      fieldBrix: {
        value: fmtPct(brix),
      },
    },
  };

  // Shared DigiLog blocks for later bands (slides clear template numbers; fillers use these when wired)
  payload.shared = {
    spe: { cw: cwM.spe, lw: lwM.spe, td: tdM.spe, cm: cmM.spe, lm: lmM.spe },
    pol: { cw: cwM.pol, lw: lwM.pol, td: tdM.pol },
    loss: { cw: cwM.loss, lw: lwM.loss, td: tdM.loss },
    cane: { cw: caneCw, lw: caneLw, td: caneTd },
    dailyLoss: daily,
    grid,
    monthWindows: { cm: cmWin, lm: lmWin },
  };

  // LY compare only (slide 10 subtitle) — explicitly prior-year same calendar day
  payload.datePolicy = {
    fixedWeekEnd: FIXED_WEEK_END,
    windows,
    monthWindows: { cm: cmWin, lm: lmWin },
    allowedOutsideWindows: ['slide10.polInCaneDay.sub → dmr_daily on cw.to − 1 year (last-season compare)'],
  };

  // Placeholder slide keys 11–95 so checklist / overrides have stable paths
  for (let i = 11; i <= 95; i += 1) {
    const key = `slide${i}`;
    if (payload[key] == null) payload[key] = {};
  }

  await conn.query('ROLLBACK');
  await conn.end();

  const exportsDir = path.join(root, 'exports');
  fs.mkdirSync(exportsDir, { recursive: true });

  const manualPath = path.join(root, 'manual', 'manual_overrides.json');
  let merged = payload;
  if (fs.existsSync(manualPath)) {
    try {
      const manual = JSON.parse(fs.readFileSync(manualPath, 'utf8'));
      merged = mergeOverrides(payload, manual);
      console.log('Merged manual overrides from', manualPath);
    } catch (e) {
      console.warn('manual_overrides.json ignored:', e.message);
    }
  }

  const jsonPath = path.join(exportsDir, 'monday-slides-data.json');
  fs.writeFileSync(jsonPath, JSON.stringify(merged, null, 2));
  console.log('Wrote', jsonPath);

  const nullRows = collectNullPaths(merged).filter((r) => {
    // Focus checklist on slide KPI paths + known human buckets (skip huge shared object internals noise a bit)
    return (
      r.path.startsWith('slide') ||
      r.path.includes('Budget') ||
      r.path.includes('gola') ||
      r.path.includes('kumbhi') ||
      r.path.includes('hargaon') ||
      r.path.includes('cane_payment')
    );
  });
  const checklistPath = path.join(exportsDir, 'monday_manual_checklist.xlsx');
  await writeManualChecklist(checklistPath, nullRows, {
    seasonUsed,
    cw: `${windows.cw.from} → ${windows.cw.to}`,
  });
  console.log('Wrote', checklistPath, `(${nullRows.length} empty paths listed)`);

  const template = path.join(root, 'templates', 'monday-review-template.pptx');
  if (!fs.existsSync(template)) {
    console.error('Missing template:', template);
    process.exit(1);
  }
  const outPptx = path.join(exportsDir, 'Monday_Review_Slides_1_95.pptx');
  const pyScript = path.join(__dirname, 'fill_monday_review_slides.py');
  const candidates =
    process.platform === 'win32'
      ? [
          ['python', [pyScript, template, jsonPath, outPptx]],
          ['py', ['-3', pyScript, template, jsonPath, outPptx]],
        ]
      : [
          ['python3', [pyScript, template, jsonPath, outPptx]],
          ['python', [pyScript, template, jsonPath, outPptx]],
        ];

  let ok = false;
  for (const [cmd, args] of candidates) {
    const py = spawnSync(cmd, args, { encoding: 'utf8' });
    if (py.error) continue;
    if (py.stdout) process.stdout.write(py.stdout);
    if (py.stderr) process.stderr.write(py.stderr);
    if (py.status === 0) {
      ok = true;
      break;
    }
  }
  if (!ok) {
    console.error('Python fill failed');
    process.exit(1);
  }

  console.log('PPT data date ranges:');
  console.log(`  Season used : ${seasonUsed}`);
  console.log(`  Current Week: ${windows.cw.from} → ${windows.cw.to}`);
  console.log(`  Last Week   : ${windows.lw.from} → ${windows.lw.to}`);
  console.log(`  Till Date   : ${windows.td.from} → ${windows.td.to}`);
  console.log('Wrote', outPptx);
})().catch((e) => {
  console.error('ERR', e.message);
  process.exit(1);
});
