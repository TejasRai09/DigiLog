const ExcelJS = require('exceljs');

const HEADER_FILL = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FF1E3A5F' },
};
const HEADER_FONT = {
  bold: true,
  color: { argb: 'FFFFFFFF' },
  size: 10,
};
const BANNER_FILL = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFE2E8F0' },
};
const BANNER_FONT = {
  bold: true,
  color: { argb: 'FF0F172A' },
  size: 10,
};
const ZEBRA_FILL = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFF8FAFC' },
};
const LINK_FONT = {
  color: { argb: 'FF1D4ED8' },
  underline: true,
  size: 10,
};

const USED_COLUMNS = {
  dmr_daily: [
    'Date',
    'Total Cane',
    'CANE CRUSHED [DS]',
    'CANE CRUSHED [REF]',
    'FOR SYRUP(CANE QTY)',
    'MIXED JUICE [AV]',
    'MIXED JUICE',
    'SUGAR OUTPUT[DS]',
    'SUGAR OUTPUT [REF]',
    'Total SUGAR PRODUCTION [DS]',
    'Total SUGAR PRODUCTION [DS] ',
    'Total SUGAR PRODUCTION [REF]',
    'Total SUGAR PRODUCTION [REF] ',
    'SUGAR BAG PLANT',
    'YARD BAL  8 AM',
    'Plant POL IN CANE DS',
    'MACERATION',
    'DMF',
    'AV. RECOVERY%',
    'RECOVERY [DS] %',
    'Plant POL IN BAGASSE DS',
    'BAGASSE POL',
    'BAGASSE MOISTURE',
    'Plant POL IN F CAKE DS',
    'Plant POL IN F MOL DS',
    'Purity B HEAVY Mol DS',
    'Purity C HEAVY MOL. Ref',
  ],
  ops_logbook: [
    'Date',
    'timestamp',
    'Sampling_time',
    'yard_bal',
    'crush',
    'imb_wtr',
    'mixj_ds',
    'mixj_rs',
    'qty_dsl',
    'qty_dsm',
    'qty_dss',
    'qty_rsl',
    'qty_rsm',
    'qty_rss',
    'qty_p20',
    'qty_p30',
    'qty_p40',
  ],
  ds_logbook: ['Date', 'timestamp', 'PJ_Pol', 'Bag_Pol', 'Bag_Moisture', 'FCake_Pol', 'FMol_Pol', 'FMol_Brix'],
  rs_logbook: ['Date', 'timestamp', 'FMol_Pol', 'FMol_Brix'],
  ph_power: [
    'Date',
    'timestamp',
    'PowerGen30',
    'PowerGen3Old',
    'PowerGen3New',
    'PowerGen4MW',
    'Hours30',
    'Hours3Old',
    'Hours3New',
    'Hours4',
    'Crush',
    'ExportGrid30',
    'ExportCogen30',
    'ExportCogen3New',
    'ExportCogen3Old',
    'ExportCogen4',
    'ExportSug30',
    'ExportSug3New',
    'ExportSug3Old',
    'ExportSug4',
    'ExportDist30',
    'Imp_4MW',
    'PowerConMillHouse',
    'PowerConDSHouse',
    'PowerConRaw_Ref',
  ],
  ph_steam: [
    'Date',
    'timestamp',
    'SteamGen150',
    'SteamGen70',
    'SteamGen35',
    'SteamCon30MW',
    'StmCons3Old35',
    'StmCons3New35',
    'StmCons4',
    'TotalStmtoSug150',
    'TotalStmtoSug70',
    'StmtoSugDisti',
    'TotalStmdistil',
    'StmDist70',
    'StmtoDistil110_45ATAPRDS_o',
    'StmMillTurbine110_45ATAPRDS',
    'Baggase150',
    'Baggase70',
    'Baggase35',
    'SlopCon',
  ],
  distillery_operations: [
    'Date',
    'syrup_molasses_qtls',
    'actual_ethanol_bl',
    'rec_bl',
    'ethanol_storage_bl',
    'total_bh_molasses_qtls',
    'total_ch_molasses_qtls',
    'de',
    'fe',
    'trs',
    'fs',
  ],
  centre_indent_data: ['indent_date', 'center_name', 'category', 'indent_qty'],
  centre_purchase_data: ['purchase_date', 'center_name', 'category', 'purchase_qty'],
};

const COLUMN_LABELS = {
  centre_indent_data: {
    indent_date: 'Indent Date',
    center_name: 'Centre Name',
    category: 'Category',
    indent_qty: 'Indent Qty (Qtls)',
  },
  centre_purchase_data: {
    purchase_date: 'Purchase Date',
    center_name: 'Centre Name',
    category: 'Category',
    purchase_qty: 'Purchase Qty (Qtls)',
  },
  ops_logbook: {
    Date: 'Date',
    timestamp: 'Recorded at',
    Sampling_time: 'Sampling Time',
    yard_bal: 'Yard Balance',
    crush: 'Crush',
    imb_wtr: 'Imbibition Water',
    mixj_ds: 'Mix Juice DS',
    mixj_rs: 'Mix Juice RS',
    qty_dsl: 'Sugar – DS Large — Qty',
    qty_dsm: 'Sugar – DS Medium — Qty',
    qty_dss: 'Sugar – DS Small — Qty',
    qty_rsl: 'Sugar – RS Large — Qty',
    qty_rsm: 'Sugar – RS Medium — Qty',
    qty_rss: 'Sugar – RS Small — Qty',
    qty_p20: 'Sugar – Pharma 20 — Qty',
    qty_p30: 'Sugar – Pharma 30 — Qty',
    qty_p40: 'Sugar – Pharma 40 — Qty',
  },
  ds_logbook: {
    Date: 'Date',
    timestamp: 'Recorded at',
    PJ_Pol: 'Primary Juice — Pol',
    Bag_Pol: 'Bagasse — Pol',
    Bag_Moisture: 'Bagasse — Moisture',
    FCake_Pol: 'Filter Cake Pol',
    FMol_Pol: 'Final Molasses — Pol',
    FMol_Brix: 'Final Molasses — Brix',
  },
  rs_logbook: {
    Date: 'Date',
    timestamp: 'Recorded at',
    FMol_Pol: 'F Mol Pol',
    FMol_Brix: 'F Mol Brix',
  },
  ph_power: {
    Date: 'Report Date',
    timestamp: 'Recorded at',
    PowerGen30: 'Power Generation — 30.85MW STG',
    PowerGen3Old: 'Power Generation — 3MW STG (O)',
    PowerGen3New: 'Power Generation — 3MW STG (N)',
    PowerGen4MW: 'Power Generation — 4MW STG',
    Hours30: 'Operating Hours — 30.85MW STG',
    Hours3Old: 'Operating Hours — 3MW STG (O)',
    Hours3New: 'Operating Hours — 3MW STG (N)',
    Hours4: 'Operating Hours — 4MW STG',
    Crush: 'Cane Crushed (Qtls)',
    ExportGrid30: 'Power Export to Grid — 30.85MW STG',
    ExportCogen30: 'Power to Cogen (Aux Consp) — 30.85MW STG',
    ExportCogen3New: 'Power to Cogen (Aux Consp) — 3MW STG (N)',
    ExportCogen3Old: 'Power to Cogen (Aux Consp) — 3MW STG (O)',
    ExportCogen4: 'Power to Cogen (Aux Consp) — 4MW STG',
    ExportSug30: 'Power to Sugar — 30.85MW STG',
    ExportSug3New: 'Power to Sugar — 3MW STG (N)',
    ExportSug3Old: 'Power to Sugar — 3MW STG (O)',
    ExportSug4: 'Power to Sugar — 4MW STG',
    ExportDist30: 'Power to Distillery from 30MW — 30.85MW STG',
    Imp_4MW: 'Power Import — 4MW',
    PowerConMillHouse: 'Power Consumption Mill',
    PowerConDSHouse: 'Power Consumption DS',
    PowerConRaw_Ref: 'Power Consp. Raw & Ref.',
  },
  ph_steam: {
    Date: 'Report Date',
    timestamp: 'Recorded at',
    SteamGen150: '150 TPH — Steam Generation',
    SteamGen70: '70 TPH — Steam Generation',
    SteamGen35: '35 TPH — Steam Generation',
    SteamCon30MW: '150 TPH — Steam Consumption',
    StmCons3Old35: '70 TPH — Steam Consp. 3 MW TG Old',
    StmCons3New35: '70 TPH — Steam Consp. 3 MW TG New',
    StmCons4: '35 TPH — Steam Consumption 4 MW Turbine',
    TotalStmtoSug150: '150 TPH — Total Steam to Sugar Process',
    TotalStmtoSug70: '70 TPH — Total Steam to Sugar',
    StmtoSugDisti: 'Steam to Sugar from Distillery',
    TotalStmdistil: 'Total Steam to distillery process',
    StmDist70: 'Steam to Distillery Process from 70 TPH',
    StmtoDistil110_45ATAPRDS_o: 'Steam to Distillery Process through 110/45 ATA PRDS',
    StmMillTurbine110_45ATAPRDS: 'Steam to Mill Turbine through 110/45 ATA PRDS',
    Baggase150: '150 TPH — Baggase (MT)',
    Baggase70: '70 TPH — Baggase (MT)',
    Baggase35: '35 TPH — Baggase (MT)',
    SlopCon: '35 TPH — Slop Consumption (MT)',
  },
  distillery_operations: {
    Date: 'Operation Date',
    syrup_molasses_qtls: 'Syrup/Molasses Used (Qtls)',
    actual_ethanol_bl: 'Actual Ethanol Production (BL)',
    rec_bl: 'REC BL',
    ethanol_storage_bl: 'Ethanol in Storage (BL)',
    total_bh_molasses_qtls: 'Total BH Molasses in Storage — Qtls',
    total_ch_molasses_qtls: 'Total CH Molasses in Storage — Qtls',
    de: 'DE',
    fe: 'FE',
    trs: 'TRS',
    fs: 'FS',
  },
};

const RAW_SHEET_META = [
  {
    key: 'indentRaw',
    allowedKey: 'centre_indent_data',
    sheetName: 'Cane Indent',
    tabColor: 'FF2563EB',
    banner: 'Section: Cane | KPIs: Cane Indent (Q), Yard Bal. (8AM) Overrun Gate & Center',
  },
  {
    key: 'purchaseRaw',
    allowedKey: 'centre_purchase_data',
    sheetName: 'Cane Purchase',
    tabColor: 'FF2563EB',
    banner: 'Section: Cane | KPIs: Cane Purchase (Q), Yard Bal. (8AM) Overrun Gate & Center',
  },
  {
    key: 'dmrRows',
    allowedKey: 'dmr_daily',
    sheetName: 'DMR Daily',
    tabColor: 'FFD97706',
    banner: 'Sections: Cane, Milling, Sugar | Primary source for Yard Bal, Pol in Cane, Crush, Mixed Juice, DMF, Sugar, Recovery & Losses',
  },
  {
    key: 'opsRows',
    allowedKey: 'ops_logbook',
    sheetName: 'Ops Logbook',
    tabColor: 'FFEA580C',
    banner: 'Sections: Cane, Milling, Sugar | Fallback source when DMR Daily is empty (Yard Bal, Crush, Maceration, Mixed Juice, Sugar)',
  },
  {
    key: 'dsRows',
    allowedKey: 'ds_logbook',
    sheetName: 'DS Lab Logbook',
    tabColor: 'FFCA8A04',
    banner: 'Sections: Cane, Milling, Sugar | Fallback source for Pol in Cane, Bagasse Pol/Moisture, F Cake Pol, F Mol Purity (DS)',
  },
  {
    key: 'rsRows',
    allowedKey: 'rs_logbook',
    sheetName: 'RS Lab Logbook',
    tabColor: 'FFCA8A04',
    banner: 'Section: Sugar | Fallback source for F Mol Purity (RS)',
  },
  {
    key: 'powerRowsRaw',
    allowedKey: 'ph_power',
    sheetName: 'Power Logbook',
    tabColor: 'FF16A34A',
    banner: 'Sections: Power, Milling, Sugar | KPIs: Power Gen, Export, Inhouse Consp, Power/Cane, Power/Sugar, Specific Steam',
  },
  {
    key: 'steamRowsRaw',
    allowedKey: 'ph_steam',
    sheetName: 'Steam Logbook',
    tabColor: 'FF16A34A',
    banner: 'Sections: Power, Milling, Sugar | KPIs: Total Steam Gen, Steam to Sugar, Steam/Bagasse, Specific Steam, Steam/Cane, Steam/Sugar',
  },
  {
    key: 'distilleryRows',
    allowedKey: 'distillery_operations',
    sheetName: 'Distillery Ops',
    tabColor: 'FFBE123C',
    banner: 'Section: Distillery | KPIs: Syrup+Mol Used, Ethanol Prod, Recovery BL, Ethanol Stored, B/C Mol in Store, Dist/Ferm Eff, TRS & FS %',
  },
];

const KPI_SOURCE_MAP = {
  'Cane Indent (Q)': {
    primarySheet: 'Cane Indent',
    sourceSheets: 'Cane Indent',
    sourceColumns: 'Indent Qty (Qtls)',
    formula: 'Sum of Indent Qty (Qtls) across selected dates',
  },
  'Cane Purchase (Q)': {
    primarySheet: 'Cane Purchase',
    sourceSheets: 'Cane Purchase',
    sourceColumns: 'Purchase Qty (Qtls)',
    formula: 'Sum of Purchase Qty (Qtls) across selected dates',
  },
  'Yard Bal. (8AM)': {
    primarySheet: 'DMR Daily',
    sourceSheets: 'DMR Daily (fallback: Ops Logbook)',
    sourceColumns: 'YARD BAL  8 AM (fallback: Yard Balance at 7-8/8-9 AM)',
    formula: 'Average of YARD BAL 8 AM in DMR Daily',
  },
  'Yard Bal. (8AM) — Overrun Gate (%)': {
    primarySheet: 'Cane Purchase',
    sourceSheets: 'Cane Purchase + Cane Indent',
    sourceColumns: 'Purchase Qty (Qtls), Indent Qty (Qtls) (Category = gate)',
    formula: '(Gate Purchase ÷ Gate Indent) × 100',
  },
  'Yard Bal. (8AM) — Overrun Center (%)': {
    primarySheet: 'Cane Purchase',
    sourceSheets: 'Cane Purchase + Cane Indent',
    sourceColumns: 'Purchase Qty (Qtls), Indent Qty (Qtls) (Category = center)',
    formula: '(Center Purchase ÷ Center Indent) × 100 (Right = excess qty)',
  },
  'Pol in Cane %': {
    primarySheet: 'DMR Daily',
    sourceSheets: 'DMR Daily (fallback: DS Lab Logbook)',
    sourceColumns: 'Plant POL IN CANE DS (fallback: Primary Juice — Pol)',
    formula: 'Weighted avg of Plant POL IN CANE DS by (Total Cane - For Syrup)',
  },
  'Cane Crush (Q)': {
    primarySheet: 'DMR Daily',
    sourceSheets: 'DMR Daily (fallback: Ops Logbook)',
    sourceColumns: 'CANE CRUSHED [DS] + CANE CRUSHED [REF] (fallback: Crush)',
    formula: 'Sum of Cane Crushed (DS + REF)',
  },
  'Masceration %': {
    primarySheet: 'DMR Daily',
    sourceSheets: 'DMR Daily (fallback: Ops Logbook)',
    sourceColumns: 'MACERATION (fallback: Imbibition Water / Crush)',
    formula: 'Weighted avg of MACERATION by (Total Cane - For Syrup)',
  },
  'Mixed Juice (Q)': {
    primarySheet: 'DMR Daily',
    sourceSheets: 'DMR Daily (fallback: Ops Logbook)',
    sourceColumns: 'MIXED JUICE [AV] * Total Cane / 100 (fallback: Mix Juice DS + Mix Juice RS)',
    formula: 'Sum of daily Mixed Juice',
  },
  'DMF %': {
    primarySheet: 'DMR Daily',
    sourceSheets: 'DMR Daily',
    sourceColumns: 'DMF',
    formula: 'Weighted avg of DMF by (Total Cane - For Syrup)',
  },
  'Bag Pol % Cane': {
    primarySheet: 'DMR Daily',
    sourceSheets: 'DMR Daily (fallback: DS Lab Logbook)',
    sourceColumns: 'Plant POL IN BAGASSE DS (fallback: Bagasse — Pol / Crush)',
    formula: 'Weighted avg of Plant POL IN BAGASSE DS by (Total Cane - For Syrup)',
  },
  'Bag Pol % Cane — Pol % Bagasse': {
    primarySheet: 'DMR Daily',
    sourceSheets: 'DMR Daily (fallback: DS Lab Logbook)',
    sourceColumns: 'BAGASSE POL (fallback: Bagasse — Pol)',
    formula: 'Weighted avg of BAGASSE POL by (Total Cane - For Syrup)',
  },
  'Bag Pol % Cane — Bagasse Moisture': {
    primarySheet: 'DMR Daily',
    sourceSheets: 'DMR Daily (fallback: DS Lab Logbook)',
    sourceColumns: 'BAGASSE MOISTURE (fallback: Bagasse — Moisture)',
    formula: 'Weighted avg of BAGASSE MOISTURE by (Total Cane - For Syrup)',
  },
  'Power/Cane (KWH/Q)': {
    primarySheet: 'Power Logbook',
    sourceSheets: 'Power Logbook + DMR Daily',
    sourceColumns: 'Power Consumption Mill, Cane Crushed (Qtls) (fallback: DMR Total Cane)',
    formula: 'Average daily (Power Consumption Mill ÷ Cane Crushed)',
  },
  'Steam/Cane (KG/Q)': {
    primarySheet: 'Steam Logbook',
    sourceSheets: 'Steam Logbook + DMR Daily',
    sourceColumns: 'Steam to Mill Turbine through 110/45 ATA PRDS, 70 TPH — Steam Generation, 70 TPH — Steam Consp. 3 MW TG Old/New, Steam to Distillery Process from 70 TPH, 70 TPH — Total Steam to Sugar',
    formula: 'Average daily (Mill Turbine + PRDS Steam in KG ÷ Crush)',
  },
  'Cane DS (Q)': {
    primarySheet: 'DMR Daily',
    sourceSheets: 'DMR Daily (fallback: Ops Logbook)',
    sourceColumns: 'CANE CRUSHED [DS] (fallback: Sugar – DS Large — Qty)',
    formula: 'Sum of CANE CRUSHED [DS]',
  },
  'Cane RS (Q)': {
    primarySheet: 'DMR Daily',
    sourceSheets: 'DMR Daily (fallback: Ops Logbook)',
    sourceColumns: 'CANE CRUSHED [REF] (fallback: Sugar – RS Large — Qty)',
    formula: 'Sum of CANE CRUSHED [REF]',
  },
  'Sugar Total (Q)': {
    primarySheet: 'DMR Daily',
    sourceSheets: 'DMR Daily (fallback: Ops Logbook)',
    sourceColumns: 'Total SUGAR PRODUCTION [DS] + [REF] (fallback: Sugar – DS/RS/Pharma Qty)',
    formula: 'Sum of Total Sugar Production (DS + REF)',
  },
  'Sugar Recovery %': {
    primarySheet: 'DMR Daily',
    sourceSheets: 'DMR Daily',
    sourceColumns: 'AV. RECOVERY%',
    formula: 'Weighted avg of AV. RECOVERY% by (Total Cane - For Syrup)',
  },
  'Pol In F Cake': {
    primarySheet: 'DMR Daily',
    sourceSheets: 'DMR Daily (fallback: DS Lab Logbook)',
    sourceColumns: 'Plant POL IN F CAKE DS (fallback: Filter Cake Pol)',
    formula: 'Weighted avg of Plant POL IN F CAKE DS by (Total Cane - For Syrup)',
  },
  'Pol In F Cake — Mol Pol % Cane': {
    primarySheet: 'DMR Daily',
    sourceSheets: 'DMR Daily (fallback: DS Lab Logbook)',
    sourceColumns: 'Plant POL IN F MOL DS (fallback: Final Molasses — Pol)',
    formula: 'Weighted avg of Plant POL IN F MOL DS by (Total Cane - For Syrup)',
  },
  'Pol In F Cake — F Mol Purity (DS)': {
    primarySheet: 'DMR Daily',
    sourceSheets: 'DMR Daily (fallback: DS Lab Logbook)',
    sourceColumns: 'Purity B HEAVY Mol DS (fallback: Final Molasses — Pol / Final Molasses — Brix)',
    formula: 'Weighted avg of Purity B HEAVY Mol DS by CANE CRUSHED [DS]',
  },
  'Pol In F Cake — F Mol Purity (RS)': {
    primarySheet: 'DMR Daily',
    sourceSheets: 'DMR Daily (fallback: RS Lab Logbook)',
    sourceColumns: 'Purity C HEAVY MOL. Ref (fallback: F Mol Pol / F Mol Brix)',
    formula: 'Weighted avg of Purity C HEAVY MOL. Ref by CANE CRUSHED [REF]',
  },
  'Power/Sugar (KWH/Q)': {
    primarySheet: 'Power Logbook',
    sourceSheets: 'Power Logbook + DMR Daily',
    sourceColumns: 'Power Consp. Raw & Ref., Power Consumption DS, DMR Sugar Output',
    formula: 'Average daily ((Power Consp. Raw & Ref. + Power Consumption DS) ÷ Sugar)',
  },
  'Steam/Sugar (KG/Q)': {
    primarySheet: 'Steam Logbook',
    sourceSheets: 'Steam Logbook + DMR Daily',
    sourceColumns: '150 TPH — Total Steam to Sugar Process, 70 TPH — Total Steam to Sugar, DMR Sugar Output',
    formula: 'Average daily (((150 TPH + 70 TPH Steam to Sugar) × 1000) ÷ Sugar)',
  },
  'Power Gen (KWH)': {
    primarySheet: 'Power Logbook',
    sourceSheets: 'Power Logbook',
    sourceColumns: 'Power Generation — 30.85MW STG, 3MW STG (O), 3MW STG (N), 4MW STG',
    formula: 'Sum of all 4 turbine power generation columns',
  },
  'Export (KWH)': {
    primarySheet: 'Power Logbook',
    sourceSheets: 'Power Logbook',
    sourceColumns: 'Power Export to Grid — 30.85MW STG',
    formula: 'Sum of Power Export to Grid — 30.85MW STG',
  },
  'Inhouse Consp (KWH)': {
    primarySheet: 'Power Logbook',
    sourceSheets: 'Power Logbook',
    sourceColumns: 'Power Generation (All 4 STGs), Power Export to Grid — 30.85MW STG',
    formula: 'Total Power Gen − Power Export to Grid (30.85MW STG)',
  },
  'Total Steam Gen (MT)': {
    primarySheet: 'Steam Logbook',
    sourceSheets: 'Steam Logbook',
    sourceColumns: '150 TPH / 70 TPH / 35 TPH — Steam Generation',
    formula: 'Sum of 150 TPH, 70 TPH, and 35 TPH Steam Generation',
  },
  'Total Steam to Sugar (MT)': {
    primarySheet: 'Steam Logbook',
    sourceSheets: 'Steam Logbook',
    sourceColumns: '150 TPH — Total Steam to Sugar Process, 70 TPH — Total Steam to Sugar',
    formula: 'Sum of 150 TPH and 70 TPH Steam to Sugar',
  },
  'Steam/Bag 150 TPH': {
    primarySheet: 'Steam Logbook',
    sourceSheets: 'Steam Logbook',
    sourceColumns: '150 TPH — Steam Generation, 150 TPH — Baggase (MT)',
    formula: 'Sum(150 TPH Steam Gen) ÷ Sum(150 TPH Baggase)',
  },
  'Steam/Bag 150 TPH — Steam/Bag 70 TPH': {
    primarySheet: 'Steam Logbook',
    sourceSheets: 'Steam Logbook',
    sourceColumns: '70 TPH — Steam Generation, 70 TPH — Baggase (MT)',
    formula: 'Sum(70 TPH Steam Gen) ÷ Sum(70 TPH Baggase)',
  },
  'Steam/Bag 150 TPH — Steam/Bag 35 TPH': {
    primarySheet: 'Steam Logbook',
    sourceSheets: 'Steam Logbook',
    sourceColumns: '35 TPH — Steam Generation, 35 TPH — Baggase (MT), 35 TPH — Slop Consumption (MT)',
    formula: 'Sum(35 TPH Steam Gen) ÷ Sum(35 TPH Baggase + Slop Consumption)',
  },
  'Sp. Steam 30MW': {
    primarySheet: 'Steam Logbook',
    sourceSheets: 'Steam Logbook + Power Logbook',
    sourceColumns: '150 TPH — Steam Consumption, Power Generation — 30.85MW STG',
    formula: 'Sum(150 TPH Steam Consumption) ÷ (Sum(Power Gen 30.85MW) ÷ 1000)',
  },
  'Sp. Steam 30MW — Sp. Steam 3(O+N)': {
    primarySheet: 'Steam Logbook',
    sourceSheets: 'Steam Logbook + Power Logbook',
    sourceColumns: '70 TPH — Steam Consp. 3 MW TG Old/New, Power Generation — 3MW STG (O)/(N)',
    formula: 'Sum(Steam Consp. 3 MW Old + New) ÷ ((Sum(Power Gen 3MW Old + New)) ÷ 1000)',
  },
  'Sp. Steam 30MW — Sp. Steam 4MW': {
    primarySheet: 'Steam Logbook',
    sourceSheets: 'Steam Logbook + Power Logbook',
    sourceColumns: '35 TPH — Steam Consumption 4 MW Turbine, Power Generation — 4MW STG',
    formula: 'Sum(Steam Consumption 4 MW Turbine) ÷ (Sum(Power Gen 4MW) ÷ 1000)',
  },
  'Syrup+Mol Used (Q)': {
    primarySheet: 'Distillery Ops',
    sourceSheets: 'Distillery Ops',
    sourceColumns: 'Syrup/Molasses Used (Qtls)',
    formula: 'Sum of Syrup/Molasses Used (Qtls)',
  },
  'Ethanol Prod. (BL)': {
    primarySheet: 'Distillery Ops',
    sourceSheets: 'Distillery Ops',
    sourceColumns: 'Actual Ethanol Production (BL)',
    formula: 'Sum of Actual Ethanol Production (BL)',
  },
  'Recovery BL': {
    primarySheet: 'Distillery Ops',
    sourceSheets: 'Distillery Ops',
    sourceColumns: 'REC BL (fallback: Actual Ethanol Production ÷ Syrup/Molasses Used)',
    formula: 'Average of REC BL',
  },
  'Ethanol Stored (BL)': {
    primarySheet: 'Distillery Ops',
    sourceSheets: 'Distillery Ops',
    sourceColumns: 'Ethanol in Storage (BL)',
    formula: 'Average of Ethanol in Storage (BL)',
  },
  'B Mol in Store (Q)': {
    primarySheet: 'Distillery Ops',
    sourceSheets: 'Distillery Ops',
    sourceColumns: 'Total BH Molasses in Storage — Qtls',
    formula: 'Average of Total BH Molasses in Storage — Qtls',
  },
  'B Mol in Store (Q) — C Mol in Store (Q)': {
    primarySheet: 'Distillery Ops',
    sourceSheets: 'Distillery Ops',
    sourceColumns: 'Total CH Molasses in Storage — Qtls',
    formula: 'Average of Total CH Molasses in Storage — Qtls',
  },
  'Distillation Eff.': {
    primarySheet: 'Distillery Ops',
    sourceSheets: 'Distillery Ops',
    sourceColumns: 'DE',
    formula: 'Average of DE (normalized to %)',
  },
  'Distillation Eff. — Fermentation Eff.': {
    primarySheet: 'Distillery Ops',
    sourceSheets: 'Distillery Ops',
    sourceColumns: 'FE',
    formula: 'Average of FE (normalized to %)',
  },
  'TRS & FS %': {
    primarySheet: 'Distillery Ops',
    sourceSheets: 'Distillery Ops',
    sourceColumns: 'TRS',
    formula: 'Average of TRS',
  },
  'TRS & FS % — FS % (%)': {
    primarySheet: 'Distillery Ops',
    sourceSheets: 'Distillery Ops',
    sourceColumns: 'FS',
    formula: 'Average of FS',
  },
};

function toExcelDate(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return new Date(Date.UTC(value.getFullYear(), value.getMonth(), value.getDate()));
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:$|[ T])/.exec(String(value || '').trim());
  if (!match) return null;
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
}

function toExcelDateTime(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  const s = String(value || '').trim();
  const mysql = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(s);
  if (!mysql) return null;
  return new Date(Date.UTC(
    Number(mysql[1]),
    Number(mysql[2]) - 1,
    Number(mysql[3]),
    Number(mysql[4]),
    Number(mysql[5]),
    Number(mysql[6] || 0),
  ));
}

function formatCellValue(v) {
  if (v === undefined || v === null) return null;
  return v;
}

function isDateHeader(header) {
  return /date$/i.test(String(header || '')) || String(header) === 'Date';
}

function isDateTimeHeader(header) {
  return /time|timestamp/i.test(String(header || ''));
}

function parseNumeric(val) {
  if (val == null || val === '' || val === '(Blank)') return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  const cleaned = Number(String(val).replace(/,/g, '').replace(/%/g, '').trim());
  return Number.isFinite(cleaned) ? cleaned : null;
}

function styleHeaderRow(ws, headerRowIdx = 1) {
  const row = ws.getRow(headerRowIdx);
  row.height = 22;
  row.eachCell((cell) => {
    cell.fill = HEADER_FILL;
    cell.font = HEADER_FONT;
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
  });
  ws.views = [{ state: 'frozen', ySplit: headerRowIdx }];
}

function autoFitColumns(ws, headers, rows) {
  headers.forEach((h, idx) => {
    let maxLen = String(h).length;
    const sampleLimit = Math.min(rows.length, 200);
    for (let i = 0; i < sampleLimit; i += 1) {
      const val = rows[i][h];
      if (val != null) {
        const display = typeof val === 'object' && val.text ? val.text : formatCellValue(val);
        const len = String(display ?? '').length;
        if (len > maxLen) maxLen = len;
      }
    }
    ws.getColumn(idx + 1).width = Math.min(Math.max(maxLen + 4, 12), 44);
  });
}

function pickColumns(rows, allowedCols, labelMap = null) {
  if (!rows || rows.length === 0) return [];
  const presentCols = allowedCols.filter((col) => Object.prototype.hasOwnProperty.call(rows[0], col));
  if (presentCols.length === 0) return rows;
  return rows.map((r) => {
    const obj = {};
    for (const col of presentCols) {
      const header = (labelMap && labelMap[col]) || col;
      obj[header] = r[col];
    }
    return obj;
  });
}

function addTableSheet(workbook, name, rows, { tabColor = null, banner = null } = {}) {
  const safeName = String(name).slice(0, 31);
  const ws = workbook.addWorksheet(safeName, tabColor ? { properties: { tabColor: { argb: tabColor } } } : undefined);

  let headerRowIdx = 1;
  if (banner) {
    const bannerRow = ws.addRow([banner]);
    bannerRow.height = 20;
    bannerRow.getCell(1).font = BANNER_FONT;
    bannerRow.getCell(1).fill = BANNER_FILL;
    headerRowIdx = 2;
  }

  if (!rows || rows.length === 0) {
    ws.addRow(['Info']);
    ws.addRow(['No rows found in the selected date range.']);
    styleHeaderRow(ws, headerRowIdx);
    ws.getColumn(1).width = 48;
    return ws;
  }

  const headers = Object.keys(rows[0]);
  ws.addRow(headers);

  if (banner) {
    const bannerRow = ws.getRow(1);
    for (let c = 1; c <= headers.length; c += 1) {
      bannerRow.getCell(c).fill = BANNER_FILL;
    }
  }

  for (let i = 0; i < rows.length; i += 1) {
    const src = rows[i];
    const rowVals = headers.map((h) => {
      const val = src[h];
      if (val && typeof val === 'object' && val.hyperlink && val.text) return val;
      if (isDateHeader(h)) return toExcelDate(val) || formatCellValue(val);
      if (isDateTimeHeader(h)) return toExcelDateTime(val) || formatCellValue(val);
      return formatCellValue(val);
    });
    const added = ws.addRow(rowVals);
    headers.forEach((h, colIdx) => {
      const val = src[h];
      const cell = added.getCell(colIdx + 1);
      if (val && typeof val === 'object' && val.hyperlink) {
        cell.font = LINK_FONT;
      }
      if (cell.value instanceof Date) {
        const hasTime = cell.value.getUTCHours() || cell.value.getUTCMinutes() || cell.value.getUTCSeconds();
        cell.numFmt = hasTime || isDateTimeHeader(h) ? 'dd-mm-yyyy hh:mm:ss' : 'dd-mm-yyyy';
      }
    });
    if (i % 2 === 1) {
      added.eachCell((cell) => {
        cell.fill = ZEBRA_FILL;
      });
    }
  }

  styleHeaderRow(ws, headerRowIdx);
  autoFitColumns(ws, headers, rows);
  if (headers.length > 0) {
    ws.autoFilter = {
      from: { row: headerRowIdx, column: 1 },
      to: { row: headerRowIdx, column: headers.length },
    };
  }
  return ws;
}

function makeSourceFields(kpiKey) {
  const meta = KPI_SOURCE_MAP[kpiKey];
  if (!meta) {
    return {
      'Source Sheet(s)': 'See Export Info',
      'Source Column(s)': '—',
      'Calculation Rule': '—',
    };
  }
  return {
    'Source Sheet(s)': {
      text: meta.sourceSheets,
      hyperlink: `#'${meta.primarySheet}'!A1`,
    },
    'Source Column(s)': meta.sourceColumns,
    'Calculation Rule': meta.formula,
  };
}

function buildKpiSummaryRows(currentRows, compareRows) {
  const out = [];
  const compareByRowId = new Map((compareRows || []).map((r) => [r.id, r]));

  for (const row of currentRows || []) {
    const compRow = compareByRowId.get(row.id);
    const compKpis = compRow?.kpis || [];
    for (const kpi of row.kpis || []) {
      const kpiName = kpi.title || kpi.label || kpi.id || 'KPI';
      const compKpi = compKpis.find((k) => k.id === kpi.id || (k.title || k.label) === kpiName);
      const curNum = parseNumeric(kpi.value);
      const prevNum = compKpi ? parseNumeric(compKpi.value) : null;
      const variance = curNum != null && prevNum != null ? Number((curNum - prevNum).toFixed(4)) : null;
      const changePct =
        variance != null && prevNum !== 0
          ? Number(((variance / Math.abs(prevNum)) * 100).toFixed(2))
          : null;

      out.push({
        Section: row.title || row.id,
        KPI: kpiName,
        'Current Value': kpi.value ?? null,
        'Right / 7DMA': kpi.rightVal ?? null,
        'Compare Value': compKpi?.value ?? null,
        Variance: variance,
        'Change %': changePct,
        ...makeSourceFields(kpiName),
      });

      if (Array.isArray(kpi.subValues)) {
        for (const sub of kpi.subValues) {
          const compSub = compKpi?.subValues?.find((s) => s.label === sub.label);
          const subCur = parseNumeric(sub.value);
          const subPrev = compSub ? parseNumeric(compSub.value) : null;
          const subVar = subCur != null && subPrev != null ? Number((subCur - subPrev).toFixed(4)) : null;
          const subChg =
            subVar != null && subPrev !== 0
              ? Number(((subVar / Math.abs(subPrev)) * 100).toFixed(2))
              : null;
          const subFullLabel = `${kpiName} — ${sub.label}${sub.unit ? ` (${sub.unit})` : ''}`;
          out.push({
            Section: row.title || row.id,
            KPI: subFullLabel,
            'Current Value': sub.value ?? null,
            'Right / 7DMA': sub.rightVal ?? null,
            'Compare Value': compSub?.value ?? null,
            Variance: subVar,
            'Change %': subChg,
            ...makeSourceFields(subFullLabel),
          });
        }
      }
    }
  }
  return out;
}

function buildDailySeriesRows(currentRows) {
  const byDate = new Map();
  const metricCols = [];

  for (const row of currentRows || []) {
    for (const kpi of row.kpis || []) {
      if (!Array.isArray(kpi.series) || kpi.series.length === 0) continue;
      const kpiName = kpi.title || kpi.label || kpi.id || 'KPI';
      const colName = `${row.title || row.id}: ${kpiName}`;
      metricCols.push(colName);
      for (const pt of kpi.series) {
        const d = pt.date || pt.d;
        if (!d) continue;
        if (!byDate.has(d)) byDate.set(d, { Date: d });
        byDate.get(d)[colName] = pt.v ?? pt.value ?? null;
      }
    }
  }

  return Array.from(byDate.values())
    .sort((a, b) => String(a.Date).localeCompare(String(b.Date)))
    .map((entry) => {
      const normalized = { Date: entry.Date };
      for (const col of metricCols) {
        normalized[col] = entry[col] ?? null;
      }
      return normalized;
    });
}

/**
 * Build a multi-sheet ExcelJS workbook containing Management Dashboard KPIs
 * (with clickable source sheet links, columns, and formulas), daily series,
 * and friendly-named raw source sheets for the selected date range.
 */
async function buildManagementExportWorkbook({ current, compare = null, user = null }) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'DigiLog Management Dashboard';
  workbook.created = new Date();

  const infoRows = [
    { Field: 'Selected From', Value: toExcelDate(current.from) || current.from || 'All' },
    { Field: 'Selected To', Value: toExcelDate(current.to) || current.to || 'All' },
    { Field: 'DMA Window', Value: `${current.dma || 7} Days` },
    { Field: 'Days Elapsed (DMR)', Value: current.daysElapsed ?? 0 },
    { Field: 'Compare From', Value: toExcelDate(compare?.from) || compare?.from || 'Not active' },
    { Field: 'Compare To', Value: toExcelDate(compare?.to) || compare?.to || 'Not active' },
    { Field: 'Exported At', Value: new Date() },
    { Field: 'Exported By', Value: user?.username || user?.email || user?.name || 'Authenticated User' },
    {
      Field: 'How to Navigate',
      Value: 'Open KPI Summary and click any blue Source Sheet(s) link to jump directly to the raw data sheet used for that KPI.',
    },
    {
      Field: 'Logbook Deduplication Rule',
      Value: 'Ops Logbook, DS/RS Lab Logbooks, Power Logbook, and Steam Logbook keep only the latest timestamp row per Date (matching dashboard KPIs 1:1).',
    },
    {
      Field: 'Centre Indent & Purchase Rule',
      Value: 'Cane Indent and Cane Purchase export every row in the selected date range.',
    },
    {
      Field: 'Column Scope',
      Value: 'Raw sheets include only the columns actually used by Management Dashboard KPIs and charts.',
    },
  ];

  addTableSheet(workbook, 'Export Info', infoRows, { tabColor: 'FF475569' });
  addTableSheet(workbook, 'KPI Summary', buildKpiSummaryRows(current.rows, compare?.rows), {
    tabColor: 'FF1E3A5F',
    banner: 'Click any blue Source Sheet(s) link to jump directly to the raw data sheet for that KPI.',
  });
  addTableSheet(workbook, 'Daily Series', buildDailySeriesRows(current.rows), {
    tabColor: 'FF0F766E',
    banner: 'Day-by-day calculated KPI values used to plot the mini sparkline charts on the Management Dashboard.',
  });

  const raw = current.rawTables || {};
  for (const meta of RAW_SHEET_META) {
    const filteredRows = pickColumns(
      raw[meta.key] || [],
      USED_COLUMNS[meta.allowedKey],
      COLUMN_LABELS[meta.allowedKey] || null,
    );
    addTableSheet(workbook, meta.sheetName, filteredRows, {
      tabColor: meta.tabColor,
      banner: meta.banner,
    });
  }

  return workbook;
}

module.exports = {
  buildManagementExportWorkbook,
};
