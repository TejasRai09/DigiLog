import ExcelJS from 'exceljs';
import api from '../api/axios';
import { seasonChipLabel } from './purchySeason';

const EXPORT_PAGE_SIZE = 500;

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

function addTotalRow(sheet, columns, totals) {
  const totalRow = sheet.addRow(
    columns.map((col, idx) => {
      if (idx === 0) return 'Total';
      if (!isNumericKind(col.kind)) return '';
      return excelNumber(totals[col.key] ?? 0, col.kind);
    }),
  );
  totalRow.font = { bold: true };
  columns.forEach((col, idx) => {
    if (!isNumericKind(col.kind)) return;
    const cell = totalRow.getCell(idx + 1);
    if (cell.value == null) return;
    cell.numFmt = col.kind === 'int' ? '#,##0' : '#,##0.00';
  });
  return totalRow;
}

async function fetchAllGrowerDetailRows(queryParams) {
  const rows = [];
  let page = 1;
  let total = 0;
  let totals = {};

  do {
    const { data } = await api.get('/bi/purchy/grower-performance/detail', {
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

export async function exportGrowerPerformanceWorkbook({ columns, queryParams, seasonYear }) {
  const { rows, totals } = await fetchAllGrowerDetailRows(queryParams);
  if (!rows.length) {
    throw new Error('No grower rows to export for the selected filters.');
  }

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Current Sugar Season Data');

  const header = sheet.addRow(columns.map((col) => col.label));
  header.font = { bold: true };
  header.alignment = { vertical: 'middle' };

  rows.forEach((row) => {
    const excelRow = sheet.addRow(columns.map((col) => cellValue(row, col)));
    columns.forEach((col, idx) => {
      if (!isNumericKind(col.kind)) return;
      const cell = excelRow.getCell(idx + 1);
      if (cell.value == null) return;
      cell.numFmt = col.kind === 'int' ? '#,##0' : '#,##0.00';
    });
  });

  addTotalRow(sheet, columns, totals);

  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: rows.length + 1, column: columns.length },
  };
  columns.forEach((col, idx) => {
    sheet.getColumn(idx + 1).width = Math.max(14, String(col.label).length + 2);
  });

  const season = seasonChipLabel(seasonYear);
  const buffer = await workbook.xlsx.writeBuffer();
  downloadBuffer(buffer, `grower-performance-current-season-${season}.xlsx`);
  return { rowCount: rows.length };
}
