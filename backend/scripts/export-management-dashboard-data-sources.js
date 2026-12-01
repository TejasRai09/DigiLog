/**
 * Single-sheet Excel: Management Dashboard KPI → data sources.
 *
 * Usage (from backend/):
 *   node scripts/export-management-dashboard-data-sources.js
 */
const path = require('path');
const ExcelJS = require('exceljs');

const OUT_FILE = path.resolve(
  __dirname,
  '../../docs/Management-Dashboard-KPI-Data-Sources.xlsx',
);

/** PBI fact table → DigiLog MySQL table(s). */
const DIGILOG_BY_PBI = {
  'Cane Indent': 'centre_indent_data (indent_date, indent_qty, category)',
  'Cane Purchase': 'centre_purchase_data (purchase_date, purchase_qty, category)',
  DMR_SS24: 'dmr_daily (Date + DMR columns); overlays from ops_logbook / ds_logbook / rs_logbook when needed',
  power: 'ph_power (Date + generator / export / consumption columns)',
  steam: 'ph_steam (Date + steam generation / consumption columns)',
  Distillery: 'distillery_operations (Date / Operation Date + ethanol & feedstock columns)',
};

const ROW_TITLE = {
  cane: 'Cane',
  milling: 'Milling',
  sugar: 'Sugar',
  power: 'Power',
  distillery: 'Distillery',
};

/** KPI catalog aligned to frontend/src/data/managementDashboardMeta.js */
const KPIS = [
  { rowId: 'cane', id: 'cane_indent', title: 'Cane Indent (Q)', sourceTable: 'Cane Indent', sourceField: 'Qty in Qtls', aggregation: 'sum', formula: 'SUM(Cane Indent[Qty in Qtls])', dateJoin: 'Cane Indent[Indent Date] → DMR_SS24[Date]', unit: 'Q' },
  { rowId: 'cane', id: 'cane_purchase', title: 'Cane Purchase (Q)', sourceTable: 'Cane Purchase', sourceField: 'Qty in Qtls', aggregation: 'sum', formula: 'SUM(Cane Purchase[Qty in Qtls])', dateJoin: 'Cane Purchase[Purchase Date] → DMR_SS24[Date]', unit: 'Q' },
  { rowId: 'cane', id: 'yard_bal', title: 'Yard Bal. (8AM)', sourceTable: 'DMR_SS24', sourceField: 'YARD BAL 8 AM', aggregation: 'avg', formula: 'AVG(DMR_SS24[YARD BAL 8 AM]); Overrun Gate/Center from Indent & Purchase by category', dateJoin: 'DMR_SS24[Date]', unit: 'Q' },
  { rowId: 'cane', id: 'pol_in_cane', title: 'Pol in Cane %', sourceTable: 'DMR_SS24', sourceField: 'Plant POL IN CANE DS', aggregation: 'wavg', formula: 'SUMX(DMR, [Plant POL IN CANE DS] * [Total Cane]) / SUM([Total Cane])', dateJoin: 'DMR_SS24[Date]', unit: '%' },

  { rowId: 'milling', id: 'cane_crush', title: 'Cane Crush (Q)', sourceTable: 'DMR_SS24', sourceField: 'Total Cane', aggregation: 'sum', formula: 'SUM(DMR_SS24[Total Cane])', dateJoin: 'DMR_SS24[Date]', unit: 'Q' },
  { rowId: 'milling', id: 'maceration', title: 'Masceration %', sourceTable: 'DMR_SS24', sourceField: 'MACERATION', aggregation: 'wavg', formula: 'SUMX(DMR, [MACERATION] * [Total Cane to Sugar]) / SUM([Total Cane to Sugar])', dateJoin: 'DMR_SS24[Date]', unit: '%' },
  { rowId: 'milling', id: 'mixed_juice', title: 'Mixed Juice (Q)', sourceTable: 'DMR_SS24', sourceField: 'Mixed Juice Cal', aggregation: 'sum', formula: 'SUM(DMR_SS24[Mixed Juice Cal])', dateJoin: 'DMR_SS24[Date]', unit: 'Q' },
  { rowId: 'milling', id: 'dmf', title: 'DMF %', sourceTable: 'DMR_SS24', sourceField: 'DMF', aggregation: 'wavg', formula: 'SUMX(DMR, [DMF] * [Total Cane to Sugar]) / SUM([Total Cane to Sugar])', dateJoin: 'DMR_SS24[Date]', unit: '%' },
  { rowId: 'milling', id: 'bag_pol_cane', title: 'Bag Pol % Cane', sourceTable: 'DMR_SS24', sourceField: 'Plant POL IN BAGASSE DS', aggregation: 'wavg', formula: 'SUMX(DMR, [Plant POL IN BAGASSE DS] * [Total Cane to Sugar]) / SUM([Total Cane to Sugar])', dateJoin: 'DMR_SS24[Date]', unit: '%' },
  { rowId: 'milling', id: 'power_per_cane', title: 'Power/Cane (KWH/Q)', sourceTable: 'power', sourceField: 'PowerConMillHouse / Crush', aggregation: 'avg', formula: 'PowerConMillHouse / Crush (daily avg; crush may fall back to DMR Total Cane)', dateJoin: 'power[Date] → DMR_SS24[Date]', unit: 'KWH/Q' },
  { rowId: 'milling', id: 'steam_per_cane', title: 'Steam/Cane (KG/Q)', sourceTable: 'steam', sourceField: 'Steam/Cane', aggregation: 'avg', formula: '(StmMillTurbine + StmConsMill&PRDS70) * 1000 / Crush', dateJoin: 'steam[Date] → DMR_SS24[Date]', unit: 'KG/Q' },

  { rowId: 'sugar', id: 'cane_ds', title: 'Cane DS (Q)', sourceTable: 'DMR_SS24', sourceField: 'CANE CRUSHED [DS]', aggregation: 'sum', formula: 'SUM(DMR_SS24[CANE CRUSHED [DS]])', dateJoin: 'DMR_SS24[Date]', unit: 'Q' },
  { rowId: 'sugar', id: 'cane_rs', title: 'Cane RS (Q)', sourceTable: 'DMR_SS24', sourceField: 'CANE CRUSHED [REF]', aggregation: 'sum', formula: 'SUM(DMR_SS24[CANE CRUSHED [REF]])', dateJoin: 'DMR_SS24[Date]', unit: 'Q' },
  { rowId: 'sugar', id: 'sugar_total', title: 'Sugar Total (Q)', sourceTable: 'DMR_SS24', sourceField: 'Total SUGAR PRODUCTION [DS] + [REF]', aggregation: 'sum', formula: 'SUM(Total SUGAR PRODUCTION [DS] + Total SUGAR PRODUCTION [REF])', dateJoin: 'DMR_SS24[Date]', unit: 'Q' },
  { rowId: 'sugar', id: 'sugar_recovery', title: 'Sugar Recovery %', sourceTable: 'DMR_SS24', sourceField: 'AV. RECOVERY%', aggregation: 'wavg', formula: 'SUMX(DMR, [AV. RECOVERY%] * [Total Cane to Sugar]) / SUM([Total Cane to Sugar])', dateJoin: 'DMR_SS24[Date]', unit: '%' },
  { rowId: 'sugar', id: 'pol_f_cake', title: 'Pol In F Cake', sourceTable: 'DMR_SS24', sourceField: 'Plant POL IN F CAKE DS', aggregation: 'wavg', formula: 'WAvgFCakePol (subs: F Mol Pol, Purity Mol DS/RS)', dateJoin: 'DMR_SS24[Date]', unit: '%' },
  { rowId: 'sugar', id: 'power_per_sugar', title: 'Power/Sugar (KWH/Q)', sourceTable: 'power', sourceField: 'Power/Sugar', aggregation: 'avg', formula: '(PowerConRaw_Ref + PowerConDSHouse) / DMR sugar production', dateJoin: 'power[Date] → DMR_SS24[Date]', unit: 'KWH/Q' },
  { rowId: 'sugar', id: 'steam_per_sugar', title: 'Steam/Sugar (KG/Q)', sourceTable: 'steam', sourceField: 'Steam/Sugar', aggregation: 'avg', formula: '(Steam to Sugar 70 + Extraction 3ATA) * 1000 / sugar production', dateJoin: 'steam[Date] → DMR_SS24[Date]', unit: 'KG/Q' },

  { rowId: 'power', id: 'power_gen', title: 'Power Gen (KWH)', sourceTable: 'power', sourceField: 'Total Power Gen', aggregation: 'sum', formula: 'PowerGen30 + PowerGen3New + PowerGen3Old + PowerGen4MW', dateJoin: 'power[Date] → DMR_SS24[Date]', unit: 'KWH' },
  { rowId: 'power', id: 'power_export', title: 'Export (KWH)', sourceTable: 'power', sourceField: 'ExportGrid30', aggregation: 'sum', formula: 'SUM(power[ExportGrid30])', dateJoin: 'power[Date] → DMR_SS24[Date]', unit: 'KWH' },
  { rowId: 'power', id: 'inhouse_consp', title: 'Inhouse Consp (KWH)', sourceTable: 'power', sourceField: 'Total Internal Consp', aggregation: 'sum', formula: 'Total Power Gen − ExportGrid30', dateJoin: 'power[Date] → DMR_SS24[Date]', unit: 'KWH' },
  { rowId: 'power', id: 'steam_gen', title: 'Total Steam Gen (MT)', sourceTable: 'steam', sourceField: 'TotalSteamGen', aggregation: 'sum', formula: 'SteamGen150 + SteamGen70 + SteamGen35', dateJoin: 'steam[Date] → DMR_SS24[Date]', unit: 'MT' },
  { rowId: 'power', id: 'steam_to_sugar', title: 'Total Steam to Sugar (MT)', sourceTable: 'steam', sourceField: 'TotalSteamtoSug', aggregation: 'sum', formula: 'TotalStmtoSug150 + TotalStmtoSug70', dateJoin: 'steam[Date] → DMR_SS24[Date]', unit: 'MT' },
  { rowId: 'power', id: 'steam_bag', title: 'Steam/Bag 150 TPH', sourceTable: 'steam', sourceField: 'StmtoBaggase150', aggregation: 'avg', formula: 'SteamGen150 / Baggase150 (subs: 70 TPH, 35 TPH)', dateJoin: 'steam[Date] → DMR_SS24[Date]', unit: '' },
  { rowId: 'power', id: 'spec_steam', title: 'Sp. Steam 30MW', sourceTable: 'power', sourceField: 'SpecSteam30', aggregation: 'avg', formula: 'SteamCon30MW / (PowerGen30/1000) (subs: 3MW O+N, 4MW)', dateJoin: 'power[Date] → DMR_SS24[Date]', unit: '' },

  { rowId: 'distillery', id: 'syrup_mol', title: 'Syrup+Mol Used (Q)', sourceTable: 'Distillery', sourceField: 'Syrup or Molasses Used (Qtls)', aggregation: 'sum', formula: 'SUM(Distillery[Syrup or Molasses Used (Qtls)])', dateJoin: 'Distillery[Operation Date] → DMR_SS24[Date]', unit: 'Q' },
  { rowId: 'distillery', id: 'ethanol_prod', title: 'Ethanol Prod. (BL)', sourceTable: 'Distillery', sourceField: 'Actual Ethanol Production (BL)', aggregation: 'sum', formula: 'SUM(Distillery[Actual Ethanol Production (BL)])', dateJoin: 'Distillery[Operation Date] → DMR_SS24[Date]', unit: 'BL' },
  { rowId: 'distillery', id: 'recovery_bl', title: 'Recovery BL', sourceTable: 'Distillery', sourceField: 'REC BL', aggregation: 'avg', formula: 'AVG(Distillery[REC BL])', dateJoin: 'Distillery[Operation Date] → DMR_SS24[Date]', unit: '%' },
  { rowId: 'distillery', id: 'ethanol_store', title: 'Ethanol Stored (BL)', sourceTable: 'Distillery', sourceField: 'Ethanol in Storage (BL)', aggregation: 'avg', formula: 'AVG(Distillery[Ethanol in Storage (BL)])', dateJoin: 'Distillery[Operation Date] → DMR_SS24[Date]', unit: 'BL' },
  { rowId: 'distillery', id: 'b_mol_store', title: 'B Mol in Store (Q)', sourceTable: 'Distillery', sourceField: 'Total BH Molasses in Storage (Distillery) - Qtls', aggregation: 'avg', formula: 'AVG(BH molasses storage); sub: CH molasses storage', dateJoin: 'Distillery[Operation Date] → DMR_SS24[Date]', unit: 'Q' },
  { rowId: 'distillery', id: 'dist_eff', title: 'Distillation Eff.', sourceTable: 'Distillery', sourceField: 'DE', aggregation: 'avg', formula: 'AVG(Distillery[DE]); sub: AVG(FE)', dateJoin: 'Distillery[Operation Date] → DMR_SS24[Date]', unit: '%' },
  { rowId: 'distillery', id: 'trs_fs', title: 'TRS & FS %', sourceTable: 'Distillery', sourceField: 'TRS (+ FS)', aggregation: 'avg', formula: 'AVG(Distillery[TRS]); companion AVG(FS)', dateJoin: 'Distillery[Operation Date] → DMR_SS24[Date]', unit: '%' },
];

const HEADERS = [
  'S.No',
  'Row',
  'KPI ID',
  'KPI Name',
  'Unit',
  'Aggregation',
  'Power BI Table',
  'Power BI Field / Measure',
  'DigiLog MySQL Source',
  'Date Join / Calendar',
  'Formula (summary)',
  'API',
];

async function main() {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'DigiLog';
  wb.created = new Date();
  const ws = wb.addWorksheet('KPI Data Sources', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  ws.columns = [
    { key: 'sno', width: 6 },
    { key: 'row', width: 12 },
    { key: 'id', width: 16 },
    { key: 'title', width: 28 },
    { key: 'unit', width: 10 },
    { key: 'agg', width: 12 },
    { key: 'pbiTable', width: 16 },
    { key: 'pbiField', width: 42 },
    { key: 'digilog', width: 58 },
    { key: 'dateJoin', width: 42 },
    { key: 'formula', width: 70 },
    { key: 'api', width: 55 },
  ];

  const headerRow = ws.addRow(HEADERS);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF1E3A5F' },
  };
  headerRow.alignment = { vertical: 'middle', wrapText: true };
  headerRow.height = 28;

  KPIS.forEach((k, i) => {
    const row = ws.addRow([
      i + 1,
      ROW_TITLE[k.rowId] || k.rowId,
      k.id,
      k.title,
      k.unit || '',
      k.aggregation,
      k.sourceTable,
      k.sourceField,
      DIGILOG_BY_PBI[k.sourceTable] || '',
      k.dateJoin || 'DMR_SS24[Date]',
      k.formula,
      'GET /api/bi/management-dashboard?from=&to=&dma=',
    ]);
    row.alignment = { vertical: 'top', wrapText: true };
    if (i % 2 === 1) {
      row.eachCell((c) => {
        c.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFF1F5F9' },
        };
      });
    }
  });

  ws.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: HEADERS.length },
  };

  await wb.xlsx.writeFile(OUT_FILE);
  console.log(`Wrote ${KPIS.length} KPIs → ${OUT_FILE}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
