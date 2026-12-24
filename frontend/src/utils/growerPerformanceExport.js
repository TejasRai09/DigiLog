import ExcelJS from 'exceljs';
import api from '../api/axios';
import { seasonChipLabel } from './purchySeason';

const EXPORT_PAGE_SIZE = 500;

export const FAILURE_DATE_TABLE_COLUMNS = [
  { key: 'name', label: 'Name', kind: 'text' },
  { key: 'totalPurchy', label: 'Total Purchy', kind: 'int' },
  { key: 'dishonourPurchy', label: 'Dishonour Purchy', kind: 'int' },
  { key: 'dishonourPct', label: 'Dishonour %', kind: 'pct' },
  { key: 'dishonourQty', label: 'Dishonour Qty', kind: 'num' },
  { key: 'totalBond', label: 'Total Bond', kind: 'int' },
  { key: 'totalSupply', label: 'Total Supply', kind: 'num' },
];

function downloadBuffer(buffer, filename) {
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function isNumericKind(kind) {
  return kind === 'num' || kind === 'int' || kind === 'pct';
}

function numberFormat(kind) {
  if (kind === 'int') return '#,##0';
  if (kind === 'pct') return '0.00%';
  return '#,##0.00';
}

function excelNumber(value, kind) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return kind === 'int' ? Math.round(n) : n;
}

function cellValue(row, col) {
  const raw = row?.[col.key];
  if (isNumericKind(col.kind)) return excelNumber(raw, col.kind);
  if (raw === null || raw === undefined || raw === '') return '';
  return String(raw);
}

function applyNumericFormats(excelRow, columns) {
  columns.forEach((col, idx) => {
    if (!isNumericKind(col.kind)) return;
    const cell = excelRow.getCell(idx + 1);
    if (cell.value == null) return;
    cell.numFmt = numberFormat(col.kind);
  });
}

function addTotalRow(sheet, columns, totals) {
  const totalRow = sheet.addRow(
    columns.map((col, idx) => {
      if (idx === 0) return 'Total';
      if (!isNumericKind(col.kind)) return '';
      return excelNumber(totals?.[col.key] ?? 0, col.kind);
    }),
  );
  totalRow.font = { bold: true };
  applyNumericFormats(totalRow, columns);
  return totalRow;
}

async function fetchAllDetailRows(path, queryParams) {
  const rows = [];
  let page = 1;
  let total = 0;
  let totals = {};

  do {
    const { data } = await api.get(path, {
      params: { ...queryParams, page, pageSize: EXPORT_PAGE_SIZE },
      paramsSerializer: { indexes: false },
    });
    const pageRows = Array.isArray(data?.rows) ? data.rows : [];
    total = Number(data?.total) || 0;
    totals = data?.totals || totals;
    rows.push(...pageRows);
    if (!pageRows.length) break;
    page += 1;
  } while (rows.length < total);

  return { rows, totals, total };
}

async function writeDetailWorkbook({ columns, rows, totals, sheetName, filename, emptyMessage }) {
  if (!rows.length) {
    throw new Error(emptyMessage);
  }

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(sheetName);

  const header = sheet.addRow(columns.map((col) => col.label));
  header.font = { bold: true };
  header.alignment = { vertical: 'middle' };

  rows.forEach((row) => {
    const excelRow = sheet.addRow(columns.map((col) => cellValue(row, col)));
    applyNumericFormats(excelRow, columns);
  });

  addTotalRow(sheet, columns, totals);

  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: rows.length + 1, column: columns.length },
  };
  columns.forEach((col, idx) => {
    sheet.getColumn(idx + 1).width = Math.max(14, String(col.label).length + 2);
  });

  const buffer = await workbook.xlsx.writeBuffer();
  downloadBuffer(buffer, filename);
  return { rowCount: rows.length };
}

export async function exportGrowerPerformanceWorkbook({ columns, queryParams, seasonYear }) {
  const { rows, totals } = await fetchAllDetailRows('/bi/purchy/grower-performance/detail', queryParams);
  const season = seasonChipLabel(seasonYear);
  return writeDetailWorkbook({
    columns,
    rows,
    totals,
    sheetName: 'Current Sugar Season Data',
    filename: `grower-performance-current-season-${season}.xlsx`,
    emptyMessage: 'No grower rows to export for the selected filters.',
  });
}

export async function exportPurchyDishonourWorkbook({ columns, queryParams, seasonYear }) {
  const { rows, totals } = await fetchAllDetailRows('/bi/purchy/dishonour/detail', queryParams);
  const season = seasonChipLabel(seasonYear);
  return writeDetailWorkbook({
    columns,
    rows,
    totals,
    sheetName: 'Dishonour Detail',
    filename: `purchy-dishonour-detail-${season}.xlsx`,
    emptyMessage: 'No dishonour rows to export for the selected filters.',
  });
}

export async function exportFailureDateTableWorkbook({ rows, totals, sheetName, filename }) {
  return writeDetailWorkbook({
    columns: FAILURE_DATE_TABLE_COLUMNS,
    rows: Array.isArray(rows) ? rows : [],
    totals: totals || {},
    sheetName,
    filename,
    emptyMessage: 'No rows to export for the selected dates.',
  });
}
