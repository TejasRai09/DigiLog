/**
 * One sheet: each Management Dashboard KPI card → logbook form and upload section.
 *
 * Usage (from backend/):
 *   node scripts/export-management-dashboard-logbook-sources.js
 */
const path = require('path');
const ExcelJS = require('exceljs');

const OUT_FILE = path.resolve(
  __dirname,
  '../../docs/Management-Dashboard-KPI-Logbook-Sources.xlsx',
);

const ROWS = [
  {
    row: 'Cane',
    kpi: 'Cane Indent (Q)',
    form: '—',
    upload: 'Data Upload → Management Dashboard data → Centre Indent & Purchase (indent sheet)',
    how: 'Upload only. Sum of indent quantity.',
  },
  {
    row: 'Cane',
    kpi: 'Cane Purchase (Q)',
    form: '—',
    upload: 'Data Upload → Management Dashboard data → Centre Indent & Purchase (purchase sheet)',
    how: 'Upload only. Sum of purchase quantity.',
  },
  {
    row: 'Cane',
    kpi: 'Yard Bal. (8AM)',
    form: 'Forms Hub → Lab Logbook → Operations Logbook',
    upload: 'Data Upload → Management Dashboard data → DMR workbook. Overrun Gate and Overrun Center on this card: Centre Indent & Purchase.',
    how: 'Yard balance: DMR workbook first. Operations Logbook (yard balance at 7–8 or 8–9) only when the DMR yard figure is blank. Overrun % on this card comes from the indent and purchase upload, not the logbook.',
  },
  {
    row: 'Cane',
    kpi: 'Pol in Cane %',
    form: 'Forms Hub → Lab Logbook → DS Logbook',
    upload: 'Data Upload → Management Dashboard data → DMR workbook',
    how: 'DMR workbook first. DS Logbook (primary juice pol) only when the DMR has no pol.',
  },
  {
    row: 'Milling',
    kpi: 'Cane Crush (Q)',
    form: 'Forms Hub → Lab Logbook → Operations Logbook',
    upload: 'Data Upload → Management Dashboard data → DMR workbook',
    how: 'DMR workbook first (DS crush + refinery crush). Operations Logbook crush only when DMR crush is zero.',
  },
  {
    row: 'Milling',
    kpi: 'Masceration %',
    form: 'Forms Hub → Lab Logbook → Operations Logbook',
    upload: 'Data Upload → Management Dashboard data → DMR workbook',
    how: 'DMR workbook first. Operations Logbook (imbibition water and crush) only when the DMR has no maceration.',
  },
  {
    row: 'Milling',
    kpi: 'Mixed Juice (Q)',
    form: 'Forms Hub → Lab Logbook → Operations Logbook',
    upload: 'Data Upload → Management Dashboard data → DMR workbook',
    how: 'DMR workbook first. Operations Logbook mixed juice (DS + RS) only when the DMR mixed-juice total is zero.',
  },
  {
    row: 'Milling',
    kpi: 'DMF %',
    form: '—',
    upload: 'Data Upload → Management Dashboard data → DMR workbook',
    how: 'Upload only. No logbook fallback.',
  },
  {
    row: 'Milling',
    kpi: 'Bag Pol % Cane',
    form: 'Forms Hub → Lab Logbook → DS Logbook',
    upload: 'Data Upload → Management Dashboard data → DMR workbook',
    how: 'DMR workbook first. DS Logbook (bagasse pol and bagasse moisture) only when the DMR figure is missing. Pol % Bagasse and Bagasse Moisture on this card use the same two sources.',
  },
  {
    row: 'Milling',
    kpi: 'Power/Cane (KWH/Q)',
    form: 'Forms Hub → Power Logbook → Power Details',
    upload: 'Data Upload → Management Dashboard data → DMR workbook (cane divisor)',
    how: 'Power is from Power Details (mill house). Cane is from the DMR workbook. If DMR cane is zero, Crush on Power Details is used.',
  },
  {
    row: 'Milling',
    kpi: 'Steam/Cane (KG/Q)',
    form: 'Forms Hub → Power Logbook → Steam Details',
    upload: 'Data Upload → Management Dashboard data → DMR workbook (cane divisor)',
    how: 'Steam is from Steam Details. Cane is from the DMR workbook.',
  },
  {
    row: 'Sugar',
    kpi: 'Cane DS (Q)',
    form: 'Forms Hub → Lab Logbook → Operations Logbook',
    upload: 'Data Upload → Management Dashboard data → DMR workbook',
    how: 'DMR workbook first (cane crushed DS). Operations Logbook DS sugar grades only when that DMR sum is zero.',
  },
  {
    row: 'Sugar',
    kpi: 'Cane RS (Q)',
    form: 'Forms Hub → Lab Logbook → Operations Logbook',
    upload: 'Data Upload → Management Dashboard data → DMR workbook',
    how: 'DMR workbook first (cane crushed refinery). Operations Logbook RS sugar grades only when that DMR sum is zero.',
  },
  {
    row: 'Sugar',
    kpi: 'Sugar Total (Q)',
    form: 'Forms Hub → Lab Logbook → Operations Logbook',
    upload: 'Data Upload → Management Dashboard data → DMR workbook',
    how: 'DMR workbook first (DS + refinery sugar production). Operations Logbook sugar grades only when the DMR has no sugar.',
  },
  {
    row: 'Sugar',
    kpi: 'Sugar Recovery %',
    form: 'Forms Hub → Lab Logbook → Operations Logbook',
    upload: 'Data Upload → Management Dashboard data → DMR workbook',
    how: 'DMR workbook first (recovery %). If the DMR has no recovery, the card is sugar total ÷ cane crush. Those two figures can fall back to the Operations Logbook.',
  },
  {
    row: 'Sugar',
    kpi: 'Pol In F Cake',
    form: 'Forms Hub → Lab Logbook → DS Logbook. F Mol Purity (RS) on this card: Forms Hub → Lab Logbook → RS Logbook.',
    upload: 'Data Upload → Management Dashboard data → DMR workbook',
    how: 'DMR workbook first. If the DMR figure is missing: DS Logbook for filter-cake pol, molasses pol, and DS molasses purity; RS Logbook for refinery molasses purity.',
  },
  {
    row: 'Sugar',
    kpi: 'Power/Sugar (KWH/Q)',
    form: 'Forms Hub → Power Logbook → Power Details. Sugar fallback: Forms Hub → Lab Logbook → Operations Logbook.',
    upload: 'Data Upload → Management Dashboard data → DMR workbook (sugar divisor)',
    how: 'Power is from Power Details (raw/refinery + DS house). Sugar is from the DMR workbook. If the DMR has no sugar, Operations Logbook sugar grades are used.',
  },
  {
    row: 'Sugar',
    kpi: 'Steam/Sugar (KG/Q)',
    form: 'Forms Hub → Power Logbook → Steam Details. Sugar fallback: Forms Hub → Lab Logbook → Operations Logbook.',
    upload: 'Data Upload → Management Dashboard data → DMR workbook (sugar divisor)',
    how: 'Steam is from Steam Details (steam to sugar). Sugar is from the DMR workbook. If the DMR has no sugar, Operations Logbook sugar grades are used.',
  },
  {
    row: 'Power',
    kpi: 'Power Gen (KWH)',
    form: 'Forms Hub → Power Logbook → Power Details',
    upload: '—',
    how: 'Form only. 30 MW + 3 MW new + 3 MW old + 4 MW.',
  },
  {
    row: 'Power',
    kpi: 'Export (KWH)',
    form: 'Forms Hub → Power Logbook → Power Details',
    upload: '—',
    how: 'Form only. Grid export on Power Details.',
  },
  {
    row: 'Power',
    kpi: 'Inhouse Consp (KWH)',
    form: 'Forms Hub → Power Logbook → Power Details',
    upload: '—',
    how: 'Form only. Power generation minus grid export, both from Power Details.',
  },
  {
    row: 'Power',
    kpi: 'Total Steam Gen (MT)',
    form: 'Forms Hub → Power Logbook → Steam Details',
    upload: '—',
    how: 'Form only. 150 TPH + 70 TPH + 35 TPH.',
  },
  {
    row: 'Power',
    kpi: 'Total Steam to Sugar (MT)',
    form: 'Forms Hub → Power Logbook → Steam Details',
    upload: '—',
    how: 'Form only.',
  },
  {
    row: 'Power',
    kpi: 'Steam/Bag 150 TPH',
    form: 'Forms Hub → Power Logbook → Steam Details',
    upload: '—',
    how: 'Form only. Steam/Bag 70 TPH and Steam/Bag 35 TPH on this card are the same form.',
  },
  {
    row: 'Power',
    kpi: 'Sp. Steam 30MW',
    form: 'Forms Hub → Power Logbook → Power Details and Steam Details',
    upload: '—',
    how: 'Form only. Steam from Steam Details divided by generation from Power Details. Sp. Steam 3(O+N) and Sp. Steam 4MW on this card use the same two forms.',
  },
  {
    row: 'Distillery',
    kpi: 'Syrup+Mol Used (Q)',
    form: 'Forms Hub → Distillery Operations → Distillery Operations Form',
    upload: '—',
    how: 'Form only.',
  },
  {
    row: 'Distillery',
    kpi: 'Ethanol Prod. (BL)',
    form: 'Forms Hub → Distillery Operations → Distillery Operations Form',
    upload: '—',
    how: 'Form only.',
  },
  {
    row: 'Distillery',
    kpi: 'Recovery BL',
    form: 'Forms Hub → Distillery Operations → Distillery Operations Form',
    upload: '—',
    how: 'Form only.',
  },
  {
    row: 'Distillery',
    kpi: 'Ethanol Stored (BL)',
    form: 'Forms Hub → Distillery Operations → Distillery Operations Form',
    upload: '—',
    how: 'Form only.',
  },
  {
    row: 'Distillery',
    kpi: 'B Mol in Store (Q)',
    form: 'Forms Hub → Distillery Operations → Distillery Operations Form',
    upload: '—',
    how: 'Form only. C Mol in Store on this card is the same form.',
  },
  {
    row: 'Distillery',
    kpi: 'Distillation Eff.',
    form: 'Forms Hub → Distillery Operations → Distillery Operations Form',
    upload: '—',
    how: 'Form only. Fermentation Eff. on this card is the same form.',
  },
  {
    row: 'Distillery',
    kpi: 'TRS & FS %',
    form: 'Forms Hub → Distillery Operations → Distillery Operations Form',
    upload: '—',
    how: 'Form only. TRS is the card value; FS % on this card is the same form.',
  },
];

const HEADERS = ['S.No', 'Row', 'KPI card', 'Logbook form', 'Upload section', 'How this card is filled'];

const ROW_FILL = {
  Cane: 'FFCCE0FF',
  Milling: 'FFF5CBB3',
  Sugar: 'FFFEF0B3',
  Power: 'FFCCFFCC',
  Distillery: 'FFF5C2D6',
};

async function main() {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'DigiLog';
  wb.created = new Date();
  const ws = wb.addWorksheet('KPI sources', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  ws.columns = [
    { key: 'sno', width: 6 },
    { key: 'row', width: 14 },
    { key: 'kpi', width: 28 },
    { key: 'form', width: 62 },
    { key: 'upload', width: 78 },
    { key: 'how', width: 78 },
  ];

  const headerRow = ws.addRow(HEADERS);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
  headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A5F' } };
  headerRow.alignment = { vertical: 'middle', wrapText: true };
  headerRow.height = 22;

  ROWS.forEach((item, i) => {
    const row = ws.addRow([i + 1, item.row, item.kpi, item.form, item.upload, item.how]);
    row.alignment = { vertical: 'top', wrapText: true };
    row.eachCell((cell) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ROW_FILL[item.row] } };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFD0D7E2' } },
        left: { style: 'thin', color: { argb: 'FFD0D7E2' } },
        bottom: { style: 'thin', color: { argb: 'FFD0D7E2' } },
        right: { style: 'thin', color: { argb: 'FFD0D7E2' } },
      };
    });
    row.getCell(1).alignment = { vertical: 'top', horizontal: 'center' };
    row.getCell(2).font = { bold: true };
    row.getCell(3).font = { bold: true };
  });

  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: HEADERS.length } };
  ws.pageSetup = { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 1 };

  await wb.xlsx.writeFile(OUT_FILE);
  console.log(`Wrote ${ROWS.length} KPI cards → ${OUT_FILE}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
