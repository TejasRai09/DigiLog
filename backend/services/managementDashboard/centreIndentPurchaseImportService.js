const fs = require('fs');
const xlsx = require('xlsx');
const { pool } = require('../../config/mysql');
const { runCentreIndentImport } = require('./centreIndentImportService');
const { runCentrePurchaseImport } = require('./centrePurchaseImportService');
const { backfillSeasonLabels } = require('./centreIndentPurchaseMeta');
const {
  INDENT_FIELD_DEFS,
  PURCHASE_FIELD_DEFS,
  findHeaderAndColumnMap,
  resolveIndentAndPurchaseSheets,
} = require('./centreIndentPurchaseParser');

function assertSheetColumns(wb, sheetName, fieldDefs, label) {
  const sheet = wb.Sheets[sheetName];
  if (!sheet) {
    throw new Error(`Workbook has no ${label} sheet ("${sheetName}").`);
  }
  const matrix = xlsx.utils.sheet_to_json(sheet, { header: 1, defval: null });
  findHeaderAndColumnMap(matrix, fieldDefs, `${label} sheet "${sheetName}"`);
}

function combineDateRange(a = {}, b = {}) {
  const mins = [a.dateMin, b.dateMin].filter(Boolean).sort();
  const maxs = [a.dateMax, b.dateMax].filter(Boolean).sort();
  return {
    dateMin: mins[0] || null,
    dateMax: maxs.length ? maxs[maxs.length - 1] : null,
  };
}

/**
 * One workbook: automatically identifies indent sheet and purchase sheet,
 * handles shuffled columns and sheets, and imports into centre_indent_data and centre_purchase_data.
 */
async function runCentreIndentPurchaseImport({ filePath, onProgress, fileUploadId = null }) {
  if (!fs.existsSync(filePath)) throw new Error(`File not found: ${filePath}`);

  const log = (stage, message, detail = {}) => {
    if (onProgress) onProgress(stage, detail, message);
  };

  log('read', 'Reading indent + purchase workbook…');
  const wb = xlsx.readFile(filePath);

  const { indentSheet, purchaseSheet } = resolveIndentAndPurchaseSheets(wb);
  log('read', `Resolved sheets: indent -> "${indentSheet}", purchase -> "${purchaseSheet}".`);

  log('validate', 'Checking required columns on indent and purchase sheets…');
  assertSheetColumns(wb, indentSheet, INDENT_FIELD_DEFS, 'indent');
  assertSheetColumns(wb, purchaseSheet, PURCHASE_FIELD_DEFS, 'purchase');

  log('clear', 'Clearing indent and purchase tables…');
  const clearConn = await pool.getConnection();
  try {
    await clearConn.query('TRUNCATE TABLE centre_indent_data');
    await clearConn.query('TRUNCATE TABLE centre_purchase_data');
  } finally {
    clearConn.release();
  }
  log('clear', 'Indent and purchase tables cleared.');

  const indent = await runCentreIndentImport({
    filePath,
    workbook: wb,
    sheetName: indentSheet,
    onProgress,
    fileUploadId,
    skipExistingDates: false,
  });

  const purchase = await runCentrePurchaseImport({
    filePath,
    workbook: wb,
    sheetName: purchaseSheet,
    onProgress,
    fileUploadId,
    skipExistingDates: false,
  });

  const conn = await pool.getConnection();
  try {
    await backfillSeasonLabels(conn);
  } finally {
    conn.release();
  }

  const { dateMin, dateMax } = combineDateRange(indent, purchase);
  const imported = (indent.imported || 0) + (purchase.imported || 0);
  const skipped = (indent.skipped || 0) + (purchase.skipped || 0);

  log('complete', `Indent + purchase imported ${imported} rows, skipped ${skipped} rows without a date.`, {
    imported,
    skipped,
    dateMin,
    dateMax,
    indent,
    purchase,
  });

  return {
    imported,
    skipped,
    dateMin,
    dateMax,
    totalRows: (indent.totalRows || 0) + (purchase.totalRows || 0),
    indent,
    purchase,
  };
}

module.exports = { runCentreIndentPurchaseImport };
