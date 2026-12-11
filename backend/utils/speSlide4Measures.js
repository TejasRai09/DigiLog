/**
 * SPE Weekly Snapshot — Total Losses (PPT Slide 4).
 * DMR columns: Plant POL IN BAGASSE / F CAKE / F MOL / UNKNOWN / CANE (DS).
 */

const { n, avg, wavg, computeDmrKpis } = require('./dmrDailyMeasures');
const {
  buildPreferredWindows,
  shiftWindow,
  resolveSpeSeasonWindows,
  startOfMillWeekSaturday,
  endOfMillWeekFriday,
  addDaysIso,
} = require('./speSlide3Measures');

const COL = {
  polInCane: 'Plant POL IN CANE DS',
  bagasse: 'Plant POL IN BAGASSE DS',
  fCake: 'Plant POL IN F CAKE DS',
  fMol: 'Plant POL IN F MOL DS',
  unknown: 'Plant UNKNOWN  DS',
};

function caneWeight(r) {
  const ds = n(r['CANE CRUSHED [DS]']);
  const rs = n(r['CANE CRUSHED [REF]']);
  const total = ds + rs;
  if (!total) return 1;
  const toSugar = total - n(r['FOR SYRUP(CANE QTY)']);
  return toSugar > 0 ? toSugar : total;
}

function wavgCol(rows, col) {
  return wavg(rows, col, caneWeight) ?? avg(rows, col);
}

function round2(v) {
  if (v == null || !Number.isFinite(Number(v))) return null;
  return Number(Number(v).toFixed(2));
}

function computeLossWindow(dmrRows) {
  const bagasse = wavgCol(dmrRows, COL.bagasse);
  const fCake = wavgCol(dmrRows, COL.fCake);
  const fMol = wavgCol(dmrRows, COL.fMol);
  const unknown = wavgCol(dmrRows, COL.unknown);
  const polInCane = wavgCol(dmrRows, COL.polInCane);
  const parts = [bagasse, fCake, fMol, unknown].filter((v) => v != null && Number.isFinite(v));
  const total = parts.length ? parts.reduce((a, b) => a + b, 0) : null;
  return {
    bagasse: round2(bagasse),
    fCake: round2(fCake),
    fMol: round2(fMol),
    unknown: round2(unknown),
    polInCane: round2(polInCane),
    total: round2(total),
    hasData: parts.length > 0 || (computeDmrKpis(dmrRows).crush || 0) > 0,
  };
}

function dateKey(d) {
  if (!d) return null;
  return String(d).slice(0, 10);
}

/** Daily series for trend chart (TD from → CW to). */
function buildLossDailySeries(dmrRows) {
  const byDate = new Map();
  for (const r of dmrRows || []) {
    const k = dateKey(r.Date);
    if (!k) continue;
    if (!byDate.has(k)) byDate.set(k, []);
    byDate.get(k).push(r);
  }
  const dates = Array.from(byDate.keys()).sort();
  return dates.map((d) => {
    const m = computeLossWindow(byDate.get(d));
    return {
      date: d,
      polInCane: m.polInCane,
      bagasse: m.bagasse,
      fCake: m.fCake,
      fMol: m.fMol,
      unknown: m.unknown,
      total: m.total,
    };
  });
}

function formatTrendLabel(iso) {
  const [y, m, d] = String(iso).split('-');
  return `${d}-${m}-${y}`;
}

module.exports = {
  COL,
  computeLossWindow,
  buildLossDailySeries,
  formatTrendLabel,
  buildPreferredWindows,
  shiftWindow,
  resolveSpeSeasonWindows,
  startOfMillWeekSaturday,
  endOfMillWeekFriday,
  addDaysIso,
};
