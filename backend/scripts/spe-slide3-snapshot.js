/**
 * Read-only SPE Weekly Snapshot (PPT Slide 3) from DigiLog MySQL.
 * Fixed window only: Current Week 2026-11-28 → 2026-12-04 (no season fallback).
 *
 * Run: npm run spe:slide3
 * Output: backend/exports/SPE_Slide3_from_DigiLog.pptx (+ .xlsx)
 */
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const ExcelJS = require('exceljs');

const {
  buildPreferredWindows,
  computeSpeWindowMetrics,
  buildSpeGrid,
} = require('../utils/speSlide3Measures');
const { writeSpeSlide3Pptx } = require('../utils/speSlide3Pptx');

/** Fixed review week — do not fall back to other seasons. */
const FIXED_WEEK_END = '2026-12-04';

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

async function fetchRange(conn, table, dateCol, from, to) {
  const [rows] = await conn.query(
    `SELECT * FROM \`${table}\` WHERE \`${dateCol}\` IS NOT NULL AND \`${dateCol}\` BETWEEN ? AND ?`,
    [from, to]
  );
  return rows || [];
}

(async () => {
  const envPath = path.join(__dirname, '..', '.env');
  const env = loadEnv(envPath);
  if (!env.DATABASE_URL) {
    console.error('DATABASE_URL missing in DigiLog/backend/.env');
    process.exit(1);
  }

  const windows = buildPreferredWindows(FIXED_WEEK_END);
  const seasonUsed = 'Fixed review week 28 Nov 2026 – 04 Dec 2026 (no fallback)';
  const fallback = 'none';

  const conn = await mysql.createConnection({ uri: env.DATABASE_URL, dateStrings: true });
  await conn.query('SET SESSION TRANSACTION READ ONLY');
  await conn.query('START TRANSACTION READ ONLY');

  const [[meta]] = await conn.query('SELECT DATABASE() AS db, @@hostname AS host');
  console.log('DB', meta.db, 'host', meta.host, 'uri', maskUri(env.DATABASE_URL));
  console.log('Season used:', seasonUsed);
  console.log('CW', windows.cw);
  console.log('LW', windows.lw);
  console.log('TD', windows.td);

  async function metricsFor(win) {
    const dmrRows = await fetchRange(conn, 'dmr_daily', 'Date', win.from, win.to);
    const powerRows = await fetchRange(conn, 'ph_power', 'Date', win.from, win.to);
    let steamRows = [];
    try {
      steamRows = await fetchRange(conn, 'ph_steam', 'Date', win.from, win.to);
    } catch {
      steamRows = [];
    }
    const distilleryRows = await fetchRange(conn, 'distillery_operations', 'Date', win.from, win.to);
    return computeSpeWindowMetrics({
      dmrRows,
      powerRows,
      steamRows,
      distilleryRows,
      from: win.from,
      to: win.to,
      baggingCapacityQtl: null,
    });
  }

  const cwM = await metricsFor(windows.cw);
  const lwM = await metricsFor(windows.lw);
  const tdM = await metricsFor(windows.td);
  const grid = buildSpeGrid({ cw: cwM, lw: lwM, td: tdM });

  await conn.query('ROLLBACK');
  await conn.end();

  const exportsDir = path.join(__dirname, '..', 'exports');
  fs.mkdirSync(exportsDir, { recursive: true });

  const outPath = path.join(exportsDir, 'SPE_Slide3_from_DigiLog.xlsx');
  const wb = new ExcelJS.Workbook();
  wb.creator = 'DigiLog SPE Slide 3';
  const ws = wb.addWorksheet('SPE Weekly Snapshot');

  ws.addRow(['SPE Weekly Snapshot (PPT Slide 3) — DigiLog']);
  ws.addRow([`Season used: ${seasonUsed}`]);
  ws.addRow([`Fallback: ${fallback}`]);
  ws.addRow([`CW: ${windows.cw.from} → ${windows.cw.to}`]);
  ws.addRow([`LW: ${windows.lw.from} → ${windows.lw.to}`]);
  ws.addRow([`TD: ${windows.td.from} → ${windows.td.to}`]);
  ws.addRow([`DB: ${meta.db} @ ${meta.host}`]);
  ws.addRow([`Cane Payment: N/A (not in DigiLog)`]);
  ws.addRow([`Generated: ${new Date().toISOString()}`]);
  ws.addRow([]);
  ws.addRow(['KPI', 'Current Week', 'Last Week', 'Till Date', 'Section']);

  const display = (v) => (v == null || v === '' ? 'N/A' : v);
  for (const row of grid) {
    ws.addRow([row.label, display(row.cw), display(row.lw), display(row.td), row.section]);
  }

  ws.getRow(1).font = { bold: true, size: 14 };
  ws.getRow(11).font = { bold: true };
  ws.columns = [{ width: 36 }, { width: 16 }, { width: 16 }, { width: 16 }, { width: 12 }];

  await wb.xlsx.writeFile(outPath);
  console.log('Wrote', outPath);

  const pptxPrimary = path.join(exportsDir, 'SPE_Slide3_from_DigiLog.pptx');
  let pptxPath = pptxPrimary;
  try {
    await writeSpeSlide3Pptx({
      grid,
      windows,
      seasonUsed,
      fallback,
      outPath: pptxPath,
    });
  } catch (err) {
    if (err && (err.code === 'EBUSY' || /busy|locked/i.test(String(err.message)))) {
      pptxPath = path.join(exportsDir, 'SPE_Slide3_from_DigiLog_new.pptx');
      await writeSpeSlide3Pptx({
        grid,
        windows,
        seasonUsed,
        fallback,
        outPath: pptxPath,
      });
      console.warn('Primary PPTX locked; wrote alternate file instead.');
    } else {
      throw err;
    }
  }
  console.log('Wrote', pptxPath);
  console.log('PPT data date ranges:');
  console.log(`  Season used : ${seasonUsed}`);
  console.log(`  Current Week: ${windows.cw.from} → ${windows.cw.to}`);
  console.log(`  Last Week   : ${windows.lw.from} → ${windows.lw.to}`);
  console.log(`  Till Date   : ${windows.td.from} → ${windows.td.to}`);

  for (const row of grid) {
    console.log(
      String(row.label).padEnd(36),
      String(display(row.cw)).padStart(12),
      String(display(row.lw)).padStart(12),
      String(display(row.td)).padStart(12)
    );
  }
})().catch((e) => {
  console.error('ERR', e.message);
  process.exit(1);
});
