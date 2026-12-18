const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const ExcelJS = require('exceljs');
const {
  buildMondayReviewPayload,
  getManualInputs,
  saveManualInputs,
} = require('../services/mondayReviewData.service');

const TEMPLATE_PATH = path.resolve(__dirname, '../monday-review/templates/monday_review_master.pptx');
const SCRIPT_PATH = path.resolve(__dirname, '../monday-review/generate_monday_ppt.py');
const UPLOADS_ROOT = path.resolve(__dirname, '../uploads/monday-review');

function resolvePythonBin() {
  if (process.env.PYTHON_BIN) return process.env.PYTHON_BIN;
  const candidates = process.platform === 'win32'
    ? [
        path.resolve(__dirname, '../monday-review/.venv/Scripts/python.exe'),
        path.resolve(__dirname, '../.venv/Scripts/python.exe'),
        'C:\\Users\\vivek.kumar\\AppData\\Local\\Python\\bin\\python.exe',
      ]
    : [
        path.resolve(__dirname, '../monday-review/.venv/bin/python3'),
        path.resolve(__dirname, '../.venv/bin/python3'),
        path.resolve(__dirname, '../venv/bin/python3'),
        '/usr/bin/python3',
        '/usr/local/bin/python3',
      ];
  for (const bin of candidates) {
    if (fs.existsSync(bin)) return bin;
  }
  return process.platform === 'win32' ? 'python' : 'python3';
}

function validateDates(startDate, endDate) {
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  return iso.test(String(startDate || '')) && iso.test(String(endDate || '')) && startDate <= endDate;
}

exports.previewMondayReview = async (req, res, next) => {
  try {
    const { startDate, endDate } = req.query;
    if (!validateDates(startDate, endDate)) {
      return res.status(400).json({ message: 'Valid startDate and endDate (YYYY-MM-DD) are required.' });
    }
    const payload = await buildMondayReviewPayload(startDate, endDate);
    const manual = await getManualInputs(startDate, endDate);
    return res.json({
      windows: payload.windows,
      completeness: payload.completeness,
      manual: manual.data,
      manualUpdatedAt: manual.updatedAt,
      ehsCounts: { tbt: payload.ehs.tbt.length, nearMiss: payload.ehs.nearMiss.length },
      highlights: {
        crushLq: Number(((payload.dmr.cw.crush_qtl || 0) / 1e5).toFixed(2)),
        recoveryPct: Number((payload.dmr.cw.rec_ds_avg || 0).toFixed(2)),
        sugarLq: Number(((payload.dmr.cw.sugar_prod_qtl || 0) / 1e5).toFixed(2)),
        powerGenLu: Number(((payload.power.cw.p.total_gen_mwh || 0) / 100).toFixed(2)),
        powerExportLu: Number(((payload.power.cw.p.export_grid_mwh || 0) / 100).toFixed(2)),
        ethanolLl: Number(((payload.distillery.cw.ethanol_bl || 0) / 1e5).toFixed(2)),
      },
      slide2Actuals: {
        sugar: [
          Number(((payload.dmr.mtd.sugar_prod_qtl || 0) / 1e5).toFixed(2)),
          Number(((payload.dmr.lm.sugar_prod_qtl || 0) / 1e5).toFixed(2)),
          Number(((payload.dmr.ytd.sugar_prod_qtl || 0) / 1e5).toFixed(2)),
        ],
        power: [
          Number(((payload.power.mtd.p.total_gen_mwh || 0) / 100).toFixed(2)),
          Number(((payload.power.lm.p.total_gen_mwh || 0) / 100).toFixed(2)),
          Number(((payload.power.ytd.p.total_gen_mwh || 0) / 100).toFixed(2)),
        ],
        ethanol: [
          Number(((payload.distillery.mtd.ethanol_bl || 0) / 1e5).toFixed(2)),
          Number(((payload.distillery.lm.ethanol_bl || 0) / 1e5).toFixed(2)),
          Number(((payload.distillery.ytd.ethanol_bl || 0) / 1e5).toFixed(2)),
        ],
      },
      slide8Aira: {
        pol_cane: Number((payload.dmr.td.pol_cane || 0).toFixed(2)),
        pol_mj: Number((payload.dmr.td.pol_mj || 0).toFixed(2)),
        pol_bag: Number((payload.dmr.td.pol_bag || 0).toFixed(2)),
        pol_fc: Number((payload.dmr.td.pol_fc || 0).toFixed(2)),
        pol_fm: Number((payload.dmr.td.pol_fm || 0).toFixed(2)),
        pol_unk: Number((payload.dmr.td.pol_unk || 0).toFixed(2)),
        total_losses: Number((payload.dmr.td.total_losses || 0).toFixed(2)),
        rec_ds_avg: Number((payload.dmr.td.rec_ds_avg || 0).toFixed(2)),
        ly_pol_cane: Number((payload.dmr.lyTd.pol_cane || 0).toFixed(2)),
      },
    });
  } catch (err) {
    return next(err);
  }
};

exports.saveMondayReviewManualInputs = async (req, res, next) => {
  try {
    const { startDate, endDate, data } = req.body || {};
    if (!validateDates(startDate, endDate)) {
      return res.status(400).json({ message: 'Valid startDate and endDate (YYYY-MM-DD) are required.' });
    }
    const existing = await getManualInputs(startDate, endDate);
    const merged = { ...(existing.data || {}), ...(data || {}) };
    const userLabel = req.user?.email || req.user?.name || 'user';
    const saved = await saveManualInputs(startDate, endDate, merged, userLabel);
    return res.json({ ok: true, manual: saved.data, updatedAt: saved.updatedAt });
  } catch (err) {
    return next(err);
  }
};

exports.downloadSupplementTemplate = async (req, res, next) => {
  try {
    const wb = new ExcelJS.Workbook();
    const addSheet = (name, headers, sampleRows) => {
      const ws = wb.addWorksheet(name);
      ws.addRow(headers);
      ws.getRow(1).font = { bold: true };
      for (const r of sampleRows) ws.addRow(r);
      headers.forEach((_, i) => { ws.getColumn(i + 1).width = 22; });
    };
    addSheet('Scalar_KPIs', ['Slide(s) & Section', 'Key', 'Value'], [
      ['Slide 3 & 23 - Cane Payment (Cr)', 'cane_payment.cw', ''],
      ['Slide 3 & 23 - Cane Payment (Cr)', 'cane_payment.lw', ''],
      ['Slide 3 & 23 - Cane Payment (Cr)', 'cane_payment.td', ''],
      ['Slide 26 - GPS Trucks', 'gps.feeding', ''],
      ['Slide 26 - GPS Trucks', 'gps.installed', ''],
      ['Slide 26 - GPS Trucks', 'gps.active', ''],
      ['Slide 71 - Bagasse (MT)', 'bagasse.opening_stock', ''],
      ['Slide 71 - Bagasse (MT)', 'bagasse.sale_td', ''],
      ['Slide 82 - Distillery Downtime', 'distillery.downtime_cw', ''],
      ['Slide 82 - Distillery Downtime', 'distillery.downtime_td', ''],
      ['Slide 39 & 41 - Engineering', 'engg.prep_index', ''],
      ['Slide 39 & 41 - Engineering', 'engg.primary_ext', ''],
    ]);
    addSheet('Monthly_Budgets', ['Metric', 'Current_Month_Budget', 'Last_Month_Budget', 'YTD_Budget'], [
      ['Sugar Production (LQ)', '', '', ''],
      ['Power Production (LU)', '', '', ''],
      ['Ethanol Production (LL)', '', '', ''],
    ]);
    addSheet('Sales_Actuals', ['Metric', 'Current_Month_Actual', 'Last_Month_Actual', 'YTD_Actual'], [
      ['Sugar Sales (LQ)', '', '', ''],
      ['Power Sales (LU)', '', '', ''],
      ['Ethanol Sales (LL)', '', '', ''],
    ]);
    addSheet('Loader_Breakdowns', ['Type', 'Cases', 'Remarks'], [
      ['Mechanical', '', ''],
      ['Pump & Hydraulic', '', ''],
      ['Electrical', '', ''],
      ['Other', '', ''],
    ]);
    addSheet('Call_Centre', ['Category', 'Cases', 'How_Resolved'], [
      ['Purchy / Bonding / Ratoon', '', ''],
      ['Truck Availability at Centre', '', ''],
      ['Weighment', '', ''],
      ['Payment', '', ''],
      ['Other', '', ''],
    ]);
    addSheet('Cane_Payment_Mills', ['Mill', 'Crushing_Started', 'Paid_Up_To', 'Days_Paid', 'Remarks'], [
      ['Aira', '', '', '', ''], ['Ajbapur', '', '', '', ''], ['Kumbhi', '', '', '', ''],
      ['Gularia', '', '', '', ''], ['Gola', '', '', '', ''], ['Palia', '', '', '', ''],
      ['Khambharkhera', '', '', '', ''], ['Belrayan', '', '', '', ''],
    ]);
    addSheet('Neighbouring_Pol', ['Mill', 'Pol_26_27', 'Pol_25_26'], [
      ['Ramgarh', '', ''], ['Gularia', '', ''], ['Kumbhi', '', ''], ['Rupapur', '', ''],
      ['Hariawan', '', ''], ['Biswan', '', ''], ['Jawaharpur', '', ''], ['Ajbapur', '', ''],
      ['Hargaon', '', ''], ['Rosa', '', ''], ['K. Khera', '', ''],
    ]);
    addSheet('Kolhu_Crushers', ['Particulars', 'Total_Nos', 'Rate_Qtl', 'Running_Wk', 'Running_TD', 'Crush_Wk', 'Crush_TD', 'Recovery_Pct'], [
      ['Kolhu', '', '', '', '', '', '', ''],
      ['Crushers', '', '', '', '', '', '', ''],
    ]);
    addSheet('Near_Miss_Obs', ['Date', 'Observation', 'Location', 'Action_Taken', 'Target_Date', 'Responsibility', 'Status'], [
      ['', '', '', '', '', '', ''],
    ]);

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="Monday_Review_Weekly_Inputs.xlsx"');
    await wb.xlsx.write(res);
    return res.end();
  } catch (err) {
    return next(err);
  }
};

exports.uploadSupplementExcel = async (req, res, next) => {
  try {
    const { startDate, endDate } = req.body || {};
    if (!validateDates(startDate, endDate)) {
      return res.status(400).json({ message: 'Valid startDate and endDate (YYYY-MM-DD) are required.' });
    }
    if (!req.file) {
      return res.status(400).json({ message: 'Excel file is required.' });
    }
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(req.file.buffer);
    const readRows = (name) => {
      const ws = wb.getWorksheet(name);
      if (!ws) return [];
      const rows = [];
      ws.eachRow((row, rn) => {
        if (rn === 1) return;
        const vals = row.values.slice(1).map((v) => (v == null ? '' : String(v).trim()));
        if (vals.some(Boolean)) rows.push(vals);
      });
      return rows;
    };

    const existing = await getManualInputs(startDate, endDate);
    const nextData = { ...(existing.data || {}) };

    for (const [, key, val] of readRows('Scalar_KPIs')) {
      if (!key || !val) continue;
      const [grp, fld] = key.split('.');
      if (grp && fld) {
        nextData[grp] = { ...(nextData[grp] || {}), [fld]: val };
      }
    }
    const mb = readRows('Monthly_Budgets');
    if (mb.length) nextData.monthly_budgets = mb;
    const sa = readRows('Sales_Actuals');
    if (sa.length) nextData.sales_actuals = sa;
    const lb = readRows('Loader_Breakdowns');
    if (lb.length) nextData.loader_breakdowns = lb;
    const cc = readRows('Call_Centre');
    if (cc.length) nextData.call_centre = cc;
    const cm = readRows('Cane_Payment_Mills');
    if (cm.length) nextData.cane_payment_mills = cm;
    const np = readRows('Neighbouring_Pol');
    if (np.length) nextData.neighbouring_pol = np;
    const kc = readRows('Kolhu_Crushers');
    if (kc.length) nextData.kolhu_crushers = kc;
    const nm = readRows('Near_Miss_Obs');
    if (nm.length) nextData.near_miss_obs = nm;

    const userLabel = req.user?.email || req.user?.name || 'user';
    const saved = await saveManualInputs(startDate, endDate, nextData, userLabel);
    return res.json({ ok: true, manual: saved.data });
  } catch (err) {
    return next(err);
  }
};

exports.uploadMondayPhoto = async (req, res, next) => {
  try {
    const { startDate, endDate, slot } = req.body || {};
    if (!validateDates(startDate, endDate) || !slot) {
      return res.status(400).json({ message: 'startDate, endDate, and slot are required.' });
    }
    if (!req.files || !req.files.length) {
      return res.status(400).json({ message: 'At least one image file is required.' });
    }
    const weekDir = path.join(UPLOADS_ROOT, `${startDate}_to_${endDate}`, String(slot).replace(/[^a-zA-Z0-9_-]/g, ''));
    fs.mkdirSync(weekDir, { recursive: true });
    const savedPaths = [];
    for (const f of req.files) {
      const ext = path.extname(f.originalname || '.jpg') || '.jpg';
      const dest = path.join(weekDir, `${Date.now()}_${Math.random().toString(36).slice(2, 7)}${ext}`);
      fs.writeFileSync(dest, f.buffer);
      savedPaths.push(dest);
    }
    const existing = await getManualInputs(startDate, endDate);
    const data = { ...(existing.data || {}) };
    const photos = { ...(data.photos || {}) };
    photos[slot] = [...(photos[slot] || []), ...savedPaths];
    data.photos = photos;
    const userLabel = req.user?.email || req.user?.name || 'user';
    const saved = await saveManualInputs(startDate, endDate, data, userLabel);
    return res.json({ ok: true, photos: saved.data.photos });
  } catch (err) {
    return next(err);
  }
};

exports.deleteMondayPhotoSlot = async (req, res, next) => {
  try {
    const { startDate, endDate, slot } = req.body || {};
    if (!validateDates(startDate, endDate) || !slot) {
      return res.status(400).json({ message: 'startDate, endDate, and slot are required.' });
    }
    const existing = await getManualInputs(startDate, endDate);
    const data = { ...(existing.data || {}) };
    const photos = { ...(data.photos || {}) };
    for (const p of photos[slot] || []) {
      if (p && fs.existsSync(p)) fs.unlinkSync(p);
    }
    delete photos[slot];
    data.photos = photos;
    const userLabel = req.user?.email || req.user?.name || 'user';
    const saved = await saveManualInputs(startDate, endDate, data, userLabel);
    return res.json({ ok: true, photos: saved.data.photos || {} });
  } catch (err) {
    return next(err);
  }
};

exports.exportMondayReviewPptx = async (req, res, next) => {
  const { startDate, endDate, manualOverride } = req.body || {};
  if (!validateDates(startDate, endDate)) {
    return res.status(400).json({ message: 'Valid startDate and endDate (YYYY-MM-DD) are required.' });
  }
  if (!fs.existsSync(TEMPLATE_PATH)) {
    return res.status(500).json({ message: 'Master PPT template not found on server.' });
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'monday-ppt-'));
  const dataPath = path.join(tmpDir, 'payload.json');
  const outPath = path.join(tmpDir, `Monday_Review_${startDate}_to_${endDate}.pptx`);

  try {
    const payload = await buildMondayReviewPayload(startDate, endDate);
    if (manualOverride && typeof manualOverride === 'object') {
      payload.manual = { ...(payload.manual || {}), ...manualOverride };
    }
    fs.writeFileSync(dataPath, JSON.stringify(payload), 'utf8');

    await new Promise((resolve, reject) => {
      const py = spawn(resolvePythonBin(), [SCRIPT_PATH, '--template', TEMPLATE_PATH, '--data', dataPath, '--out', outPath]);
      let stderr = '';
      py.stderr.on('data', (d) => { stderr += d.toString(); });
      py.on('close', (code) => {
        if (code === 0 && fs.existsSync(outPath)) return resolve();
        return reject(new Error(`PPT generator exited with code ${code}: ${stderr.slice(0, 400)}`));
      });
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.presentationml.presentation');
    res.setHeader('Content-Disposition', `attachment; filename="Monday_Review_${startDate}_to_${endDate}.pptx"`);
    const stream = fs.createReadStream(outPath);
    stream.pipe(res);
    stream.on('close', () => {
      fs.rm(tmpDir, { recursive: true, force: true }, () => {});
    });
  } catch (err) {
    fs.rm(tmpDir, { recursive: true, force: true }, () => {});
    return next(err);
  }
};
