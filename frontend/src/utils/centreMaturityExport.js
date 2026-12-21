import ExcelJS from 'exceljs';

function maturityRange(rows, key) {
  if (!rows.length) return { min: 0, max: 0 };
  let min = Infinity;
  let max = -Infinity;
  rows.forEach((row) => {
    const value = Number(row[key]) || 0;
    if (value < min) min = value;
    if (value > max) max = value;
  });
  return { min, max };
}

function scalePosition(value, range) {
  if (!range || range.max === range.min) return 0.5;
  const position = ((Number(value) || 0) - range.min) / (range.max - range.min);
  return Math.max(0, Math.min(1, position));
}

function hslToArgb(h, s, l) {
  const sat = s / 100;
  const light = l / 100;
  const chroma = (1 - Math.abs(2 * light - 1)) * sat;
  const x = chroma * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = light - chroma / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) [r, g, b] = [chroma, x, 0];
  else if (h < 120) [r, g, b] = [x, chroma, 0];
  else if (h < 180) [r, g, b] = [0, chroma, x];
  else if (h < 240) [r, g, b] = [0, x, chroma];
  else if (h < 300) [r, g, b] = [x, 0, chroma];
  else [r, g, b] = [chroma, 0, x];
  const hex = (n) => Math.round((n + m) * 255).toString(16).padStart(2, '0');
  return `FF${hex(r)}${hex(g)}${hex(b)}`.toUpperCase();
}

/** Same pale-to-deep green as the dashboard badges. */
function greenFill(position) {
  const t = Math.max(0, Math.min(1, position));
  const light = Math.round(86 - t * 34);
  return {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: hslToArgb(142, 58, light) },
  };
}

function kpiChange(kpi) {
  if (!kpi || kpi.change == null) return '';
  const change = Number(kpi.change);
  const sign = change > 0 ? '+' : '';
  return `${sign}${change.toFixed(2)}%`;
}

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

function toExcelDate(iso) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  if (!match) return null;
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
}

function addDateRow(sheet, label, iso) {
  const row = sheet.addRow([label, '']);
  const cell = row.getCell(2);
  const date = toExcelDate(iso);
  if (date) {
    cell.value = date;
    cell.numFmt = 'dd-mm-yyyy';
  } else {
    cell.value = iso || '';
  }
}

function writeOverview(sheet, { dateFrom, dateTo, rangePreset, compareLabel, searchQuery, seasonKpi, kpiRows }) {
  const title = sheet.addRow(['Centre Maturity Dashboard']);
  title.font = { bold: true, size: 14 };

  addDateRow(sheet, 'From', dateFrom);
  addDateRow(sheet, 'To', dateTo);
  sheet.addRow(['Range', rangePreset || '']);
  if (compareLabel) sheet.addRow(['Compare', compareLabel]);
  if (searchQuery) sheet.addRow(['Search', searchQuery]);
  sheet.addRow([]);

  if (!kpiRows?.length) return;

  const kpiHeader = sheet.addRow(['KPI', 'Value', seasonKpi?.hasCompare ? 'Change' : '']);
  kpiHeader.font = { bold: true };
  kpiRows.forEach((row) => sheet.addRow(row));
  sheet.addRow([]);
}

function writeMaturitySheet(workbook, {
  sheetName,
  maturityKey,
  maturityHeader,
  countHeader,
  countKey,
  average,
  range,
  dateFrom,
  dateTo,
  rangePreset,
  compareLabel,
  searchQuery,
  seasonKpi,
  kpiRows,
  tableCenters,
}) {
  const sheet = workbook.addWorksheet(sheetName);
  sheet.columns = [
    { width: 28 },
    { width: 32 },
    { width: 16 },
    { width: 18 },
  ];

  writeOverview(sheet, { dateFrom, dateTo, rangePreset, compareLabel, searchQuery, seasonKpi, kpiRows });

  const headerRowNumber = sheet.rowCount + 1;
  const header = sheet.addRow(['Rank', 'Center Name', countHeader, maturityHeader]);
  header.font = { bold: true };
  header.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
  });

  const sorted = [...tableCenters].sort(
    (a, b) => (Number(b[maturityKey]) || 0) - (Number(a[maturityKey]) || 0)
      || String(a.center).localeCompare(String(b.center)),
  );

  sorted.forEach((row, index) => {
    const maturity = Number(row[maturityKey]) || 0;
    const excelRow = sheet.addRow([
      index + 1,
      row.center,
      Number(row[countKey]) || 0,
      maturity,
    ]);
    excelRow.getCell(3).numFmt = '#,##0';
    excelRow.getCell(4).numFmt = '0.0%';
    excelRow.getCell(4).fill = greenFill(scalePosition(maturity, range));
    excelRow.getCell(4).font = { color: { argb: 'FF000000' } };
  });

  const lastDataRow = sheet.rowCount;
  if (sorted.length) {
    sheet.autoFilter = {
      from: { row: headerRowNumber, column: 1 },
      to: { row: lastDataRow, column: 4 },
    };
  }

  const totalCount = sorted.reduce((sum, row) => sum + (Number(row[countKey]) || 0), 0);
  const totalRow = sheet.addRow(['', 'Total / Avg', totalCount, average(sorted)]);
  totalRow.font = { bold: true };
  totalRow.getCell(3).numFmt = '#,##0';
  totalRow.getCell(4).numFmt = '0.0%';
  totalRow.getCell(4).fill = greenFill(scalePosition(average(sorted), range));
}

/**
 * Current Centre Maturity view as two sheets.
 * Sheet 1 ranks centers by qty maturity. Sheet 2 ranks them by purchy maturity.
 * `centers` is the full date-range list used for the green scale.
 * `tableCenters` is the searched list written into each table.
 */
export async function exportCentreMaturityWorkbook({
  dateFrom,
  dateTo,
  rangePreset,
  compareLabel,
  searchQuery,
  seasonKpi,
  centers,
  tableCenters,
}) {
  const workbook = new ExcelJS.Workbook();
  const kpiRows = [
    ['Indent Qty (Qtl)', seasonKpi?.indentQty?.value ?? '', seasonKpi?.hasCompare ? kpiChange(seasonKpi.indentQty) : ''],
    ['Purchase Qty (Qtl)', seasonKpi?.purchaseQty?.value ?? '', seasonKpi?.hasCompare ? kpiChange(seasonKpi.purchaseQty) : ''],
    ['Maturity % (Qty-wise)', seasonKpi?.maturity?.value ?? '', seasonKpi?.hasCompare ? kpiChange(seasonKpi.maturity) : ''],
    ['Maturity % (Purchy-wise)', seasonKpi?.purchyMaturity?.value ?? '', seasonKpi?.hasCompare ? kpiChange(seasonKpi.purchyMaturity) : ''],
  ];
  const shared = {
    dateFrom,
    dateTo,
    rangePreset,
    compareLabel,
    searchQuery,
    seasonKpi,
    tableCenters,
    kpiRows,
  };

  writeMaturitySheet(workbook, {
    ...shared,
    sheetName: 'Qty Maturity',
    maturityKey: 'maturity',
    maturityHeader: 'Qty Maturity',
    countHeader: 'Indent',
    countKey: 'indent',
    range: maturityRange(centers, 'maturity'),
    average: (rows) => {
      const indent = rows.reduce((sum, row) => sum + (Number(row.indent) || 0), 0);
      const purchase = rows.reduce((sum, row) => sum + (Number(row.purchase) || 0), 0);
      return indent > 0 ? purchase / indent : 0;
    },
  });

  writeMaturitySheet(workbook, {
    ...shared,
    sheetName: 'Purchy Maturity',
    maturityKey: 'purchyMaturity',
    maturityHeader: 'Purchy Maturity',
    countHeader: 'Indent Purchy',
    countKey: 'indentPurchy',
    range: maturityRange(centers, 'purchyMaturity'),
    average: (rows) => {
      const indent = rows.reduce((sum, row) => sum + (Number(row.indentPurchy) || 0), 0);
      const purchase = rows.reduce((sum, row) => sum + (Number(row.purchasePurchy) || 0), 0);
      return indent > 0 ? purchase / indent : 0;
    },
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const from = dateFrom || 'start';
  const to = dateTo || 'end';
  downloadBuffer(buffer, `centre-maturity-${from}-to-${to}.xlsx`);
}
