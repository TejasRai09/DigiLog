/**
 * SPE Weekly Snapshot (PPT Slide 3) measures.
 * Units: LQ/LL/LU = raw ÷ 1e5. Power PUF uses 40 MW nameplate.
 */

const { computeDmrKpis, n, sum, wavg, avg } = require('./dmrDailyMeasures');
const { computePowerKpis } = require('./managementDashboardMeasures');

const SCALE = 1e5;
const POWER_MW = 40;

function toLq(qtl) {
  if (qtl == null || !Number.isFinite(Number(qtl))) return null;
  return Number(qtl) / SCALE;
}

function inclusiveDays(fromIso, toIso) {
  if (!fromIso || !toIso) return 0;
  const a = new Date(`${fromIso}T00:00:00`);
  const b = new Date(`${toIso}T00:00:00`);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime()) || b < a) return 0;
  return Math.floor((b - a) / 86400000) + 1;
}

function shiftIsoYears(iso, years) {
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  return `${String(y + years).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function shiftWindow(win, years) {
  return {
    from: shiftIsoYears(win.from, years),
    to: shiftIsoYears(win.to, years),
  };
}

/** Saturday of the mill week containing `iso` (Sat–Fri). */
function startOfMillWeekSaturday(iso) {
  const d = new Date(`${iso}T00:00:00`);
  const day = d.getDay();
  const offset = day === 6 ? 0 : day + 1;
  d.setDate(d.getDate() - offset);
  return formatYmdLocal(d);
}

function endOfMillWeekFriday(satIso) {
  const d = new Date(`${satIso}T00:00:00`);
  d.setDate(d.getDate() + 6);
  return formatYmdLocal(d);
}

function formatYmdLocal(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDaysIso(iso, days) {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + days);
  return formatYmdLocal(d);
}

/**
 * Preferred PPT windows for a given week-end Friday (or any day in that mill week).
 * TD from mill start 01 Nov of that season year through CW end.
 */
function buildPreferredWindows(weekEndIso = '2026-12-04') {
  const cwFrom = startOfMillWeekSaturday(weekEndIso);
  const cwTo = endOfMillWeekFriday(cwFrom);
  const lwTo = addDaysIso(cwFrom, -1);
  const lwFrom = addDaysIso(lwTo, -6);
  const novYear = Number(String(cwTo).slice(0, 4));
  const tdFrom = `${novYear}-11-01`;
  return {
    cw: { from: cwFrom, to: cwTo },
    lw: { from: lwFrom, to: lwTo },
    td: { from: tdFrom <= cwTo ? tdFrom : cwFrom, to: cwTo },
  };
}

function caneForSyrupFromDmr(dmrRows) {
  return sum(dmrRows || [], 'FOR SYRUP(CANE QTY)');
}

function baggingActualFromDmr(dmrRows) {
  const bag = sum(dmrRows || [], 'SUGAR BAG PLANT');
  if (bag > 0) return bag;
  const k = computeDmrKpis(dmrRows);
  return k.sugarOutput || k.sugarTotal || 0;
}

/**
 * @param {object} opts
 * @param {object[]} opts.dmrRows
 * @param {object[]} opts.powerRows
 * @param {object[]} [opts.steamRows]
 * @param {object[]} opts.distilleryRows
 * @param {string} opts.from
 * @param {string} opts.to
 * @param {number|null} [opts.baggingCapacityQtl] capacity in quintals; null → N/A
 */
function computeSpeWindowMetrics({
  dmrRows = [],
  powerRows = [],
  steamRows = [],
  distilleryRows = [],
  from,
  to,
  baggingCapacityQtl = null,
}) {
  const dmr = computeDmrKpis(dmrRows);
  const power = computePowerKpis(powerRows, steamRows, {
    crush: dmr.crush,
    sugar: dmr.sugarOutput || dmr.sugarTotal,
    dmrRows,
  });
  const ethanolBl = sum(distilleryRows, 'actual_ethanol_bl');
  const caneSyrup = caneForSyrupFromDmr(dmrRows);
  const bagActual = baggingActualFromDmr(dmrRows);
  const days = inclusiveDays(from, to) || 1;
  const crush = dmr.crush || 0;
  const genKwh = power.Total_Power_Gen || 0;
  const exportKwh = power.ExportGrid30 || 0;

  const millingPuf = crush / (days * SCALE);
  const powerPuf = genKwh / 1000 / (days * 24 * POWER_MW);
  const distilleryPuf = ethanolBl / (days * SCALE);

  const bagPol =
    dmr.bagPol != null
      ? dmr.bagPol
      : wavg(dmrRows, 'BAGASSE POL', (r) => n(r['CANE CRUSHED [DS]']) + n(r['CANE CRUSHED [REF]'])) ??
        avg(dmrRows, 'BAGASSE POL');
  const bagMoisture =
    dmr.bagMoisture != null
      ? dmr.bagMoisture
      : wavg(dmrRows, 'BAGASSE MOISTURE', (r) => n(r['CANE CRUSHED [DS]']) + n(r['CANE CRUSHED [REF]'])) ??
        avg(dmrRows, 'BAGASSE MOISTURE');

  return {
    from,
    to,
    seasonDays: inclusiveDays(from, to),
    crushQtl: crush,
    crushLq: toLq(crush),
    sugarRecovery: dmr.sugarRecovery,
    caneForSyrupQtl: caneSyrup,
    caneForSyrupLq: toLq(caneSyrup),
    sugarQtl: dmr.sugarTotal || dmr.sugarOutput || 0,
    sugarLq: toLq(dmr.sugarTotal || dmr.sugarOutput || 0),
    ethanolBl,
    ethanolLl: toLq(ethanolBl),
    powerGenKwh: genKwh,
    powerGenLu: toLq(genKwh),
    powerExportKwh: exportKwh,
    powerExportLu: toLq(exportKwh),
    canePaymentCr: null,
    millingPuf,
    baggingActualQtl: bagActual,
    baggingActualLq: toLq(bagActual),
    baggingCapacityQtl: baggingCapacityQtl != null ? baggingCapacityQtl : null,
    baggingCapacityLq: baggingCapacityQtl != null ? toLq(baggingCapacityQtl) : null,
    powerPuf,
    distilleryPuf,
    bagassePol: bagPol,
    bagasseMoisture: bagMoisture,
  };
}

const SPE_KPI_DEFS = [
  { id: 'crush', label: 'Total Sugarcane Crush (LQ)', section: 'production', pick: (m) => m.crushLq, digits: 2 },
  {
    id: 'recovery',
    label: 'Sugar Recovery',
    section: 'production',
    pick: (m) => m.sugarRecovery,
    digits: 2,
    suffix: '%',
  },
  { id: 'cane_syrup', label: 'Cane for Syrup (LQ)', section: 'production', pick: (m) => m.caneForSyrupLq, digits: 1 },
  { id: 'sugar', label: 'Sugar Produced (LQ)', section: 'production', pick: (m) => m.sugarLq, digits: 2 },
  { id: 'ethanol', label: 'Ethanol Produced (LL)', section: 'production', pick: (m) => m.ethanolLl, digits: 2 },
  { id: 'power_gen', label: 'Power Generation (LU)', section: 'production', pick: (m) => m.powerGenLu, digits: 2 },
  { id: 'power_export', label: 'Power Export (LU)', section: 'production', pick: (m) => m.powerExportLu, digits: 2 },
  { id: 'cane_payment', label: 'Cane Payment (Cr)', section: 'production', pick: () => null, digits: 2, na: true },
  { id: 'season_days', label: 'Season Days', section: 'capacity', pick: (m) => m.seasonDays, digits: 0 },
  {
    id: 'milling_puf',
    label: 'Milling PUF',
    section: 'capacity',
    pick: (m) => (m.millingPuf != null ? m.millingPuf * 100 : null),
    digits: 2,
    suffix: '%',
  },
  {
    id: 'bagging',
    label: 'Sugar Bagging (Nos.) Actual/Capacity',
    section: 'capacity',
    pick: (m) => {
      const a = m.baggingActualQtl;
      const c = m.baggingCapacityQtl;
      if ((a == null || !Number.isFinite(a)) && (c == null || !Number.isFinite(c))) return null;
      const as = a != null && Number.isFinite(a) ? String(Math.round(a)) : 'N/A';
      const cs = c != null && Number.isFinite(c) ? String(Math.round(c)) : 'N/A';
      return `${as}/${cs}`;
    },
    digits: null,
  },
  {
    id: 'power_puf',
    label: 'Power PUF',
    section: 'capacity',
    pick: (m) => (m.powerPuf != null ? m.powerPuf * 100 : null),
    digits: 2,
  },
  {
    id: 'distillery_puf',
    label: 'Distillery PUF',
    section: 'capacity',
    pick: (m) => (m.distilleryPuf != null ? m.distilleryPuf * 100 : null),
    digits: 2,
    suffix: '%',
  },
  {
    id: 'bagasse_pol',
    label: 'Bagasse Pol %',
    section: 'capacity',
    pick: (m) => m.bagassePol,
    digits: 2,
    suffix: '%',
    valueTone: 'orange',
  },
  {
    id: 'bagasse_moisture',
    label: 'Bagasse Moisture',
    section: 'capacity',
    pick: (m) => m.bagasseMoisture,
    digits: 2,
    suffix: '%',
    valueTone: 'orange',
  },
];

function formatCell(def, metrics) {
  if (def.na) return 'N/A';
  const v = def.pick(metrics);
  if (v == null || (typeof v === 'number' && !Number.isFinite(v))) return null;
  if (typeof v === 'string') return v;
  if (def.digits == null) return v;
  const num = Number(v.toFixed(def.digits));
  return def.suffix ? `${num}${def.suffix}` : num;
}

function buildSpeGrid(windowsMetrics) {
  return SPE_KPI_DEFS.map((def) => ({
    id: def.id,
    label: def.label,
    section: def.section,
    valueTone: def.valueTone || (def.section === 'production' ? 'green' : 'blue'),
    cw: formatCell(def, windowsMetrics.cw),
    lw: formatCell(def, windowsMetrics.lw),
    td: formatCell(def, windowsMetrics.td),
  }));
}

/**
 * Prefer PPT week → −1y → latest crush week.
 * @param {{ preferredWeekEnd?: string, hasCrush: (from:string,to:string)=>Promise<boolean>, latestCrushDate: ()=>Promise<string|null> }} opts
 */
async function resolveSpeSeasonWindows({
  preferredWeekEnd = '2026-12-04',
  hasCrush,
  latestCrushDate,
}) {
  const preferred = buildPreferredWindows(preferredWeekEnd);
  if (await hasCrush(preferred.cw.from, preferred.cw.to)) {
    return { seasonUsed: 'SS26-27 (preferred PPT week)', windows: preferred, fallback: 'none' };
  }
  const prev = {
    cw: shiftWindow(preferred.cw, -1),
    lw: shiftWindow(preferred.lw, -1),
    td: shiftWindow(preferred.td, -1),
  };
  if (await hasCrush(prev.cw.from, prev.cw.to)) {
    return { seasonUsed: 'SS25-26 (−1 year fallback)', windows: prev, fallback: 'minus_1y' };
  }
  const latest = await latestCrushDate();
  if (!latest) {
    return { seasonUsed: 'none (no crush data)', windows: preferred, fallback: 'empty' };
  }
  const cwFrom = startOfMillWeekSaturday(latest);
  const cwTo = endOfMillWeekFriday(cwFrom);
  const lwTo = addDaysIso(cwFrom, -1);
  const lwFrom = addDaysIso(lwTo, -6);
  const y = Number(cwTo.slice(0, 4));
  let tdFrom = `${y}-11-01`;
  if (cwTo < tdFrom) tdFrom = `${y - 1}-11-01`;
  return {
    seasonUsed: `Latest data week ending ${cwTo}`,
    windows: {
      cw: { from: cwFrom, to: cwTo },
      lw: { from: lwFrom, to: lwTo },
      td: { from: tdFrom, to: cwTo },
    },
    fallback: 'latest_week',
  };
}

module.exports = {
  SCALE,
  POWER_MW,
  toLq,
  inclusiveDays,
  shiftWindow,
  buildPreferredWindows,
  startOfMillWeekSaturday,
  endOfMillWeekFriday,
  addDaysIso,
  computeSpeWindowMetrics,
  caneForSyrupFromDmr,
  baggingActualFromDmr,
  SPE_KPI_DEFS,
  buildSpeGrid,
  formatCell,
  resolveSpeSeasonWindows,
};
