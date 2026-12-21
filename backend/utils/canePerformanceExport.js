/**
 * Cane Performance season workbook. One sheet per dashboard tab (named as in the app),
 * a Summary sheet when every tab is exported, and record sheets holding every
 * g_ctc / cnt_performance row the dashboard aggregates, so each figure can be
 * recomputed date by date. Record sheets list every live G_CTC / CntPerformance column
 * (live names, live order), then the values the dashboard derives from them.
 */
const ExcelJS = require('exceljs');
const { pool: mysqlPool } = require('../config/mysql');
const {
  getMysqlCanePerformanceData,
  gateWhere,
  cntWhere,
  GATE_OVERRUN,
  CNT_OVERRUN,
} = require('../controllers/canePerformanceMysql');
const { CANE_EXPORT_TABS, buildTabSections } = require('./canePerformanceExportSummary');
const { ensureCaneLiveExportColumns } = require('./caneLiveExportColumns');

const GATE_SHEET = 'Gate Records';
const CENTER_SHEET = 'Center Records';

/** MySQL stores live minute durations as hours (minutes / 60, 4 dp); this restores the live minutes exactly. */
const minutes = (hoursCol) => `ROUND(${hoursCol} * 60)`;
const stamp = (col) => `DATE_FORMAT(${col}, '%Y-%m-%d %H:%i:%s')`;
/** Renamed blue clocks keep the live name and the KPI event name: old/new. */
const dual = (oldName, newName) => `${oldName}/${newName}`;
const field = (key, header, rest) => ({ key, header, ...rest });

/** Header shown in Excel: letter or gap formula on the line below the name, e.g. (A) or (C-B). */
function fieldHeader(f) {
  if (f.spacer) return '';
  if (f.letter) return `${f.header}\n(${f.letter})`;
  if (f.gap) return `${f.header}\n(${f.gap})`;
  return f.header;
}

/** One blank column between the last blue (live) column and the first yellow (calc) column. */
function withBlueYellowGap(fields) {
  const out = [];
  let inserted = false;
  fields.forEach((f) => {
    if (!inserted && f.calc) {
      out.push({
        key: '__blue_yellow_gap__',
        header: '',
        spacer: true,
        sql: 'NULL',
        type: 'text',
        width: 3,
      });
      inserted = true;
    }
    out.push(f);
  });
  return out;
}

/**
 * Gate process clocks (letters):
 * A = KACHATOKENDATETIME, B = Tokendatetime, C = Grossdatetime, D = TAREdatetime
 */
const GATE_FIELDS = [
  field('v_code', 'v_code', { sql: 'v_code', type: 'id', width: 9 }),
  field('v_name', 'v_name', { sql: 'v_name', type: 'text', width: 18 }),
  field('g_code', 'g_code', { sql: 'g_code', type: 'id', width: 10 }),
  field('g_name', 'g_name', { sql: 'g_name', type: 'text', width: 18 }),
  field('g_father', 'g_father', { sql: 'g_father', type: 'text', width: 16 }),
  field('purchyno', 'purchyno', { sql: 'purchyno', type: 'id', width: 16 }),
  field('SUP_MOD', 'SUP_MOD', { sql: 'sup_mod', type: 'text', width: 13 }),
  field('m_date', 'm_date', { sql: "DATE_FORMAT(m_date, '%Y-%m-%d')", type: 'date', width: 12 }),
  field('PUR_ISSUE_DT', 'PUR_ISSUE_DT', { sql: stamp('pur_issue_dt'), type: 'text', width: 20 }),
  field('PUR_WEIGHT_DT', 'PUR_WEIGHT_DT', { sql: stamp('pur_weight_dt'), type: 'text', width: 20 }),
  field('CutDate', 'CutDate', { sql: stamp('cut_date'), type: 'text', width: 20 }),
  field('KACHATOKENDATETIME', dual('KACHATOKENDATETIME', 'Katchha Token at Yard (Farmers vehicles)'), {
    letter: 'A', sql: stamp('kacha_token_datetime'), type: 'text', width: 48,
  }),
  field('Tokendatetime', dual('Tokendatetime', 'Token at Yard (Farmers vehicles)'), {
    letter: 'B', sql: stamp('token_datetime'), type: 'text', width: 46,
  }),
  field('Grossdatetime', dual('Grossdatetime', 'Gross weighment at mill gate (Farmers vehicles)'), {
    letter: 'C', sql: stamp('gross_datetime'), type: 'text', width: 54,
  }),
  field('TAREdatetime', dual('TAREdatetime', 'Tare weighment at mill (Farmers vehicles)'), {
    letter: 'D', sql: stamp('tare_datetime'), type: 'text', width: 50,
  }),
  field('Purchase_QTL (Qtls)', 'Purchase_QTL (Qtls)', { sql: 'purchase_qtl', type: 'num', width: 18 }),
  field('CutToToken (Min)', 'CutToToken (Min)', { sql: minutes('cut_to_token_time'), type: 'int', width: 16 }),
  field('TokenToGross (Min)', 'TokenToGross (Min)', {
    gap: 'C-B', sql: minutes('yard_holding_time'), type: 'int', width: 22,
  }),
  field('GrossToTare (Min)', 'GrossToTare (Min)', {
    gap: 'D-C', sql: minutes('unloading_time'), type: 'int', width: 20,
  }),
  field('CTC (Min)', 'CTC (Min)', { sql: 'ctc_minutes', type: 'int', width: 12 }),
  field('Overrun (Qtls)', 'Overrun (Qtls)', {
    sql: `CASE WHEN purchase_qtl > 0 THEN purchase_qtl - (${GATE_OVERRUN}) END`,
    type: 'num',
    width: 14,
    calc: true,
  }),
  field('Yard Holding (Hrs)', 'Yard Holding (Hrs)', {
    gap: 'C-A',
    sql: `CASE
      WHEN kacha_token_datetime IS NOT NULL AND gross_datetime IS NOT NULL
      THEN TIMESTAMPDIFF(MINUTE, kacha_token_datetime, gross_datetime) / 60.0
    END`,
    type: 'num',
    width: 22,
    calc: true,
  }),
  field('Yard > 8 Hrs (1 = Yes)', 'Yard > 8 Hrs (1 = Yes)', {
    gap: 'C-A > 8',
    sql: `CASE
      WHEN kacha_token_datetime IS NOT NULL AND gross_datetime IS NOT NULL
        AND TIMESTAMPDIFF(MINUTE, kacha_token_datetime, gross_datetime) / 60.0 > 8
      THEN 1 ELSE 0 END`,
    type: 'int',
    width: 22,
    calc: true,
  }),
  field('Cane Holding (Hrs)', 'Cane Holding (Hrs)', {
    gap: 'C-A',
    sql: `CASE
      WHEN kacha_token_datetime IS NOT NULL AND gross_datetime IS NOT NULL
      THEN TIMESTAMPDIFF(MINUTE, kacha_token_datetime, gross_datetime) / 60.0
    END`,
    type: 'num',
    width: 22,
    calc: true,
  }),
  field('Time at Donga (Hrs)', 'Time at Donga (Hrs)', {
    gap: 'D-C', sql: 'unloading_time', type: 'num', width: 22, calc: true,
  }),
  field('Donga > 0.5 Hrs (1 = Yes)', 'Donga > 0.5 Hrs (1 = Yes)', {
    gap: 'D-C > 0.5',
    sql: 'CASE WHEN unloading_time > 0.5 THEN 1 ELSE 0 END',
    type: 'int',
    width: 24,
    calc: true,
  }),
];

/**
 * Center process clocks (letters):
 * A = Gross @ Centre, B = Tare @ Centre, C = CH_DEP_DATE, D = M_TokenDate_Time,
 * E = TT_TOKDATETIME, F = KTOKENDATETIME, G = TT_GRODATETIME, H = TT_DATE
 */
const CENTER_FIELDS = [
  field('C.Code', 'C.Code', { sql: 'c_code', type: 'id', width: 10 }),
  field('C.Name', 'C.Name', { sql: 'center', type: 'text', width: 20 }),
  field('V.Code', 'V.Code', { sql: 'v_code', type: 'id', width: 10 }),
  field('V.Name', 'V.Name', { sql: 'v_name', type: 'text', width: 18 }),
  field('G.Code', 'G.Code', { sql: 'g_code', type: 'id', width: 10 }),
  field('G.Name', 'G.Name', { sql: 'grower', type: 'text', width: 18 }),
  field('G.Father', 'G.Father', { sql: 'g_father', type: 'text', width: 16 }),
  field('Purchy No.', 'Purchy No.', { sql: 'purchy_no', type: 'id', width: 16 }),
  field('Mode Code of Transport', 'Mode Code of Transport', { sql: 'mode_code_of_transport', type: 'id', width: 14 }),
  field('Mode Name of Transport', 'Mode Name of Transport', { sql: 'transport_mode', type: 'text', width: 15 }),
  field('Purchy Issue Date (SMS Date)', 'Purchy Issue Date (SMS Date)', {
    sql: "DATE_FORMAT(purchy_issue_date, '%Y-%m-%d')", type: 'date', width: 16,
  }),
  field('Weighment Date (Purchy)', 'Weighment Date (Purchy)', {
    sql: "DATE_FORMAT(report_date, '%Y-%m-%d')", type: 'date', width: 15,
  }),
  field('Purchased Quantity (Qtl.)', 'Purchased Quantity (Qtl.)', { sql: 'cane_qty_qtls', type: 'num', width: 16 }),
  field('Harvest (Date/Time)', 'Harvest (Date/Time)', { sql: stamp('harvest_datetime'), type: 'text', width: 20 }),
  field(
    'Gross Weighment @ Centre (Grower) (Date/Time)',
    dual('Gross Weighment @ Centre (Grower) (Date/Time)', 'Gross Weighment at Center (Center vehicles)'),
    { letter: 'A', sql: stamp('gross_weighment_centre'), type: 'text', width: 54 },
  ),
  field(
    'Tare Weighment @ Centre (Grower) (Date/Time) (6)',
    dual('Tare Weighment @ Centre (Grower) (Date/Time) (6)', 'Tare Weighment at Center (Center vehicles)'),
    { letter: 'B', sql: stamp('tare_weighment_centre'), type: 'text', width: 54 },
  ),
  field('CHALLAN', 'CHALLAN', { sql: 'challan_no', type: 'id', width: 12 }),
  field('CH_DEP_DATE', dual('CH_DEP_DATE', 'Challan Issue at Center (Center trucks)'), {
    letter: 'C', sql: stamp('challan_issue_time'), type: 'text', width: 46,
  }),
  field('M_TokenDate_Time', dual('M_TokenDate_Time', 'Katchha Token at Center (Center trucks)'), {
    letter: 'D', sql: stamp('vehicle_arrival_center'), type: 'text', width: 50,
  }),
  field('TT_TOKDATETIME', dual('TT_TOKDATETIME', 'Token at Yard (Center trucks)'), {
    letter: 'E', sql: stamp('truck_yard_token_time'), type: 'text', width: 42,
  }),
  field('KTOKENDATETIME', dual('KTOKENDATETIME', 'Katchha Token at Yard (Center trucks)'), {
    letter: 'F', sql: stamp('truck_yard_kaccha_token'), type: 'text', width: 48,
  }),
  field('TT_GRODATETIME', dual('TT_GRODATETIME', 'Gross weighment at mill gate (Center trucks)'), {
    letter: 'G', sql: stamp('gate_weighment_time'), type: 'text', width: 54,
  }),
  field('TT_DATE', dual('TT_DATE', 'Tare weighment at mill (Center trucks)'), {
    letter: 'H', sql: stamp('tare_weighment_mill'), type: 'text', width: 46,
  }),
  field('TravelHrToCnt (Min)', 'TravelHrToCnt (Min)', { sql: 'travel_to_center_minutes', type: 'int', width: 16 }),
  field('WaitingTimeCnt (Min)', 'WaitingTimeCnt (Min)', {
    gap: 'C-A',
    sql: `COALESCE(truck_holding_time_center_minutes, ${minutes('holding_time_center')})`,
    type: 'int',
    width: 20,
  }),
  field('TravelHrCntYard (Min)', 'TravelHrCntYard (Min)', {
    gap: 'F-C', sql: minutes('truck_transit_time'), type: 'int', width: 20,
  }),
  field('WaitingTimeYard (Min)', 'WaitingTimeYard (Min)', {
    gap: 'G-F', sql: minutes('yard_waiting_time'), type: 'int', width: 22,
  }),
  field('WaitingTimeDonga (Min)', 'WaitingTimeDonga (Min)', {
    gap: 'H-G', sql: minutes('unloading_time'), type: 'int', width: 22,
  }),
  field('ToalTimeCTC (Min)', 'ToalTimeCTC (Min)', { sql: 'total_ctc_minutes', type: 'int', width: 16 }),
  field('CentreArr', 'CentreArr', { sql: stamp('centre_arr'), type: 'text', width: 20 }),
  field('Truck @ Yard (GPS Based) (Date/Time)', 'Truck @ Yard (GPS Based) (Date/Time)', {
    sql: stamp('truck_yard_gps_based'), type: 'text', width: 22,
  }),
  field('Overrun (Qtls)', 'Overrun (Qtls)', {
    sql: `CASE WHEN cane_qty_qtls > 0 AND transport_mode IS NOT NULL THEN cane_qty_qtls - (${CNT_OVERRUN}) END`,
    type: 'num',
    width: 14,
    calc: true,
  }),
  field('Center Holding (Hrs)', 'Center Holding (Hrs)', {
    gap: 'C-A', sql: 'NULL', type: 'num', width: 22, calc: true, formulaFrom: 'WaitingTimeCnt (Min)',
  }),
  field('Vehicle Holding (Hrs)', 'Vehicle Holding (Hrs)', {
    gap: 'B-A',
    sql: `CASE
      WHEN vehicle_arrival_center IS NOT NULL
        AND gross_weighment_centre IS NOT NULL
        AND TIMESTAMPDIFF(MINUTE, vehicle_arrival_center, gross_weighment_centre) >= 0
      THEN TIMESTAMPDIFF(MINUTE, vehicle_arrival_center, gross_weighment_centre) / 60.0
      ELSE NULL
    END`,
    type: 'num',
    width: 22,
    calc: true,
  }),
  field('Truck Transit (Hrs)', 'Truck Transit (Hrs)', {
    gap: 'F-C', sql: 'truck_transit_time', type: 'num', width: 20, calc: true,
  }),
  field('Yard Waiting (Hrs)', 'Yard Waiting (Hrs)', {
    gap: 'G-F', sql: 'yard_waiting_time', type: 'num', width: 20, calc: true,
  }),
  field('Time at Donga (Hrs)', 'Time at Donga (Hrs)', {
    gap: 'H-G', sql: 'unloading_time', type: 'num', width: 20, calc: true,
  }),
  field('Truck Holding (Hrs)', 'Truck Holding (Hrs)', {
    gap: 'C-A', sql: 'truck_holding_time_center', type: 'num', width: 20, calc: true,
  }),
  field('Truck Holding for KPI (Hrs)', 'Truck Holding for KPI (Hrs)', {
    gap: 'C-A',
    sql: `(SELECT MAX(m.truck_holding_time_center_minutes) / 60.0
      FROM cnt_performance m
      WHERE m.challan_no = cnt_performance.challan_no
        AND m.challan_issue_time <=> cnt_performance.challan_issue_time
        AND m.truck_holding_time_center_minutes IS NOT NULL)`,
    type: 'num',
    width: 28,
    calc: true,
  }),
  field('Cane Holding (Hrs)', 'Cane Holding (Hrs)', {
    gap: 'G-D',
    sql: `CASE
      WHEN vehicle_arrival_center IS NOT NULL AND gate_weighment_time IS NOT NULL
      THEN TIMESTAMPDIFF(MINUTE, vehicle_arrival_center, gate_weighment_time) / 60.0
    END`,
    type: 'num',
    width: 20,
    calc: true,
  }),
  field('Farmer Vehicle Holding Time (Hrs)', 'Farmer Vehicle Holding Time (Hrs)', {
    gap: 'A-D',
    sql: `CASE
      WHEN vehicle_arrival_center IS NOT NULL AND gross_weighment_centre IS NOT NULL
      THEN TIMESTAMPDIFF(MINUTE, vehicle_arrival_center, gross_weighment_centre) / 60.0
    END`,
    type: 'num',
    width: 36,
    calc: true,
  }),
];

/** Record sheets each dashboard tab aggregates. */
const TAB_RECORDS = {
  procurement: [GATE_SHEET, CENTER_SHEET],
  gate1: [GATE_SHEET],
  gate2: [GATE_SHEET],
  'center-purchase': [CENTER_SHEET],
  'vehicle-handling': [CENTER_SHEET],
  'vehicle-holding': [CENTER_SHEET],
  'vehicle-holding2': [CENTER_SHEET],
  'truck-transit': [CENTER_SHEET],
  'truck-holding': [CENTER_SHEET],
};

function recordSheetsOf(tabId) {
  return TAB_RECORDS[tabId] || [];
}

/**
 * Field keys each tab uses: raw blues (clocks, ids, group-bys, qty) plus yellow calcs.
 * Minute blues (WaitingTimeYard, etc.) stay unhighlighted and only show (G-F) formulas.
 * Export-all = union of these sets.
 */
const TAB_USED_KEYS = {
  procurement: [
    'v_code', 'purchyno', 'SUP_MOD', 'm_date',
    'KACHATOKENDATETIME', 'Grossdatetime', 'TAREdatetime', 'Purchase_QTL (Qtls)',
    'Yard Holding (Hrs)', 'Yard > 8 Hrs (1 = Yes)', 'Cane Holding (Hrs)', 'Time at Donga (Hrs)',
    'C.Name', 'Mode Name of Transport', 'Weighment Date (Purchy)', 'Purchy No.',
    'Purchased Quantity (Qtl.)', 'CHALLAN',
    'Gross Weighment @ Centre (Grower) (Date/Time)',
    'CH_DEP_DATE', 'M_TokenDate_Time', 'KTOKENDATETIME', 'TT_GRODATETIME', 'TT_DATE',
    'Center Holding (Hrs)', 'Truck Transit (Hrs)', 'Yard Waiting (Hrs)',
    'Truck Holding (Hrs)', 'Truck Holding for KPI (Hrs)',
    'Farmer Vehicle Holding Time (Hrs)',
  ],
  gate1: [
    'v_code', 'purchyno', 'SUP_MOD', 'm_date', 'Purchase_QTL (Qtls)', 'Overrun (Qtls)',
  ],
  gate2: [
    'v_code', 'purchyno', 'SUP_MOD', 'm_date',
    'KACHATOKENDATETIME', 'Grossdatetime',
    'Yard Holding (Hrs)', 'Yard > 8 Hrs (1 = Yes)',
  ],
  'center-purchase': [
    'C.Name', 'Purchy No.', 'Mode Name of Transport', 'Weighment Date (Purchy)',
    'Purchased Quantity (Qtl.)', 'CHALLAN', 'Overrun (Qtls)',
  ],
  'vehicle-handling': [
    'C.Name', 'Purchy No.', 'Mode Name of Transport', 'Weighment Date (Purchy)',
  ],
  'vehicle-holding': [
    'C.Name', 'Purchy No.', 'Mode Name of Transport', 'Weighment Date (Purchy)',
    'Gross Weighment @ Centre (Grower) (Date/Time)', 'CH_DEP_DATE',
    'Center Holding (Hrs)',
  ],
  'vehicle-holding2': [
    'C.Name', 'Purchy No.',
    'Gross Weighment @ Centre (Grower) (Date/Time)',
    'M_TokenDate_Time',
    'Vehicle Holding (Hrs)',
  ],
  'truck-transit': [
    'C.Name', 'Purchased Quantity (Qtl.)', 'CHALLAN',
    'CH_DEP_DATE', 'KTOKENDATETIME',
    'Truck Transit (Hrs)',
  ],
  'truck-holding': [
    'C.Name', 'Purchased Quantity (Qtl.)', 'CHALLAN', 'CH_DEP_DATE',
    'Gross Weighment @ Centre (Grower) (Date/Time)',
    'WaitingTimeCnt (Min)',
    'Truck Holding for KPI (Hrs)',
  ],
};

function usedKeysFor(tabs) {
  const keys = new Set();
  tabs.forEach((tab) => {
    (TAB_USED_KEYS[tab.id] || []).forEach((key) => keys.add(key));
  });
  return keys;
}

/** Dashboard query packs each summary builder reads. */
const SUMMARY_PACKS = {
  procurement: ['kpis', 'procFlow', 'gateYard', 'gateMill'],
  gate1: ['gateSidebar', 'gateCharts'],
  gate2: ['gateYard', 'gate2Charts'],
  'center-purchase': ['centerSidebar', 'centerPurchase'],
  'vehicle-handling': ['vehicleHandling'],
  'vehicle-holding': ['vehicleHolding'],
  'vehicle-holding2': ['holdingByCenter'],
  'truck-transit': ['transit'],
  'truck-holding': ['truckHold'],
};

const G = GATE_SHEET;
const C = CENTER_SHEET;

/** How each figure is recomputed from the record sheets. Averages skip blank cells. */
const AUDIT_GUIDE = {
  procurement: [
    ['Total Trips (Nos.)', C, 'Count of distinct CHALLAN'],
    ['Avg Transit Time (Hrs)', C, 'Average of Truck Transit (Hrs) = TravelHrCntYard / 60'],
    ['Truck Holding (Hrs)', C, 'Average of the longest WaitingTimeCnt (Min) inside each CHALLAN, divided by 60. The longest value uses every row of that challan.'],
    ['Waiting Time (Hrs)', `${C} / ${G}`, 'Sum of center Yard Waiting (Hrs) and gate hours from KACHATOKENDATETIME/Katchha Token at Yard (Farmers vehicles) to Grossdatetime/Gross weighment at mill gate (Farmers vehicles), divided by the number of those rows. Blank clocks and negative gaps (Gross before Katchha Token, or Yard Waiting < 0) are left out.'],
    [
      'Cane Holding Time (Hrs)',
      `${C} / ${G}`,
      'Center hours = (TT_GRODATETIME/Gross weighment at mill gate (Center trucks) − M_TokenDate_Time/Katchha Token at Center (Center trucks)) / 60 weighted by Purchased Quantity (Qtl.). Gate hours = (Grossdatetime/Gross weighment at mill gate (Farmers vehicles) − KACHATOKENDATETIME/Katchha Token at Yard (Farmers vehicles)) / 60 weighted by Purchase_QTL (Qtls.). KPI = (center sum + gate sum) ÷ (center cane + gate cane). Blank clocks and negative gaps are left out.',
    ],
    ['Time at Donga (Hrs)', C, 'Average of Time at Donga (Hrs) = WaitingTimeDonga / 60'],
    ['Gate Vehicles', G, 'Per SUP_MOD: row count, sum of Purchase_QTL (Qtls), Farmer Vehicle Holding Time (Hrs) = average of Yard Holding (Hrs)'],
    [
      'Center Vehicles / Center Holding',
      C,
      'Per Mode Name of Transport: row count, sum of Purchased Quantity (Qtl.), average of Farmer Vehicle Holding Time (Hrs). Center Holding still averages Center Holding (Hrs).',
    ],
    ['Yard', G, 'Per SUP_MOD: average of Yard Holding (Hrs) = (Grossdatetime/Gross weighment at mill gate (Farmers vehicles) − KACHATOKENDATETIME/Katchha Token at Yard (Farmers vehicles)) / 60; Dev. = sum of Yard > 8 Hrs'],
    ['Time at Donga — Gate vehicles', G, 'Average of GrossToTare (Min) / 60 across all modes'],
    ['Time at Donga — Center trucks', C, 'Average of WaitingTimeDonga (Min) / 60. WaitingTimeDonga is TT_GRODATETIME/Gross weighment at mill gate (Center trucks) to TT_DATE/Tare weighment at mill (Center trucks).'],
    ['Total rows', `${G} / ${C}`, 'Vehicle-weighted average of the mode rows'],
  ],
  gate1: [
    ['Total Cane Purchased (Qtls)', G, 'Sum of Purchase_QTL (Qtls)'],
    ['No. of Parchy (Nos.)', G, 'Row count'],
    ['Avg Parchy Size (Qtls)', G, 'Sum of Purchase_QTL (Qtls) / row count'],
    ['Overrun by Mode', G, 'Per SUP_MOD: average of Overrun (Qtls)'],
    ['Avg Parchy Overrun (Qtls)', G, 'Average of the Overrun by Mode values'],
    ['Purchase Split - Modewise', G, 'Per SUP_MOD: sum of Purchase_QTL (Qtls), row count'],
    ['Cane Purchase Trend', G, 'Per m_date: sum of Purchase_QTL (Qtls)'],
    ['Parchi Overrun Trend', G, 'Per m_date and SUP_MOD: average of Overrun (Qtls)'],
  ],
  gate2: [
    ['Total Vehicles (Nos.)', G, 'Row count'],
    [
      'Yard Holding by Mode',
      G,
      'Per SUP_MOD: row count, min / average / max of Yard Holding (Hrs), sum of Yard > 8 Hrs',
    ],
    ['Avg Yard Holding (Hrs)', G, 'Vehicle-weighted average of Yard Holding (Hrs) across modes (same as Procurement Yard Total)'],
    ['Max Yard Holding (Hrs)', G, 'Max of Yard Holding (Hrs) = (Grossdatetime/Gross weighment at mill gate (Farmers vehicles) − KACHATOKENDATETIME/Katchha Token at Yard (Farmers vehicles)) / 60'],
    ['Vehicles Exceeding >8 Hrs (Nos.)', G, 'Sum of Yard > 8 Hrs'],
    ['Average Yard Holding Time', G, 'Per m_date and SUP_MOD: average of Yard Holding (Hrs)'],
    ['Vehicles Exceeding Standard Holding Time', G, 'Per m_date and SUP_MOD: sum of Yard > 8 Hrs'],
  ],
  'center-purchase': [
    ['Cane Purchased (Qtls)', C, 'Sum of Purchased Quantity (Qtl.)'],
    ['No. of Purchy (Nos.)', C, 'Row count'],
    ['Avg Parchi Size (Qtls)', C, 'Sum of Purchased Quantity (Qtl.) / row count'],
    ['Trips C to G (Nos.)', C, 'Count of distinct CHALLAN'],
    ['Overrun by Mode', C, 'Per Mode Name of Transport: average of Overrun (Qtls)'],
    ['Avg Parchi Overrun (Qtls)', C, 'Average of the Overrun by Mode values'],
    ['Purchase Split - Modewise', C, 'Per Mode Name of Transport: sum of Purchased Quantity (Qtl.), row count'],
    ['Cane Purchase Trend', C, 'Per Weighment Date (Purchy): sum of Purchased Quantity (Qtl.)'],
    [
      'Parchi Overrun Trend',
      C,
      'Per Weighment Date (Purchy) and Mode Name of Transport: average of Overrun (Qtls)',
    ],
    [
      'Top / Bottom 10 Centers',
      C,
      'Per C.Name: row count (Trips), sum of Purchased Quantity (Qtl.), that sum / row count',
    ],
  ],
  'vehicle-handling': [
    ['Vehicles Handled (Nos.)', C, 'Row count'],
    ['Vehicles by Mode', C, 'Per Mode Name of Transport: row count'],
    ['Vehicle Handling Trend', C, 'Per Weighment Date (Purchy) and Mode Name of Transport: row count'],
    ['Most / Least Vehicle Handled', C, 'Per C.Name: row count by Mode Name of Transport and in total'],
  ],
  'vehicle-holding': [
    ['Holding by Mode', C, 'Per Mode Name of Transport: average of Center Holding (Hrs) = WaitingTimeCnt (Min) / 60, row count'],
    ['Avg Holding Time (Hrs)', C, 'Average of the Holding by Mode values'],
    [
      'Avg Holding Time at Centers - Trend',
      C,
      'Per Weighment Date (Purchy) and Mode Name of Transport: average of Center Holding (Hrs)',
    ],
    [
      'Vehicle vs Center Holding Time',
      C,
      'Per C.Name and Mode Name of Transport: average of Center Holding (Hrs), row count',
    ],
  ],
  'vehicle-holding2': [
    ['Centers by Holding Time', C, 'Per C.Name: average of minutes from M_TokenDate_Time/Katchha Token at Center (Center trucks) to Tare Weighment @ Centre (Grower) (Date/Time) (6)/Tare Weighment at Center (Center trucks) divided by 60, row count (Vehicles)'],
    ['KPIs', C, 'Count of centers, average of the center values, sum of Vehicles'],
  ],
  'truck-transit': [
    [
      'Centers by Transit Time',
      C,
      'Per C.Name: average of Truck Transit (Hrs), sum of Purchased Quantity (Qtl.), distinct CHALLAN (Trips)',
    ],
    ['KPIs', C, 'Count of centers, average of the center values, sum of Cane Qty'],
  ],
  'truck-holding': [
    [
      'Centers by Truck Holding',
      C,
      'Per C.Name: one Truck Holding for KPI (Hrs) per CHALLAN (+ CH_DEP_DATE), then average those challan values. Do not average every purchy row. Truck Holding for KPI (Hrs) = max WaitingTimeCnt (Min) on that challan ÷ 60. Volume = sum of Purchased Quantity (Qtl.).',
    ],
    [
      'KPIs',
      C,
      'Active yards = distinct C.Name. Avg Truck Holding Time = average of Truck Holding for KPI (Hrs) across all purchy rows (same as Procurement). Total cane = sum of Purchased Quantity (Qtl.).',
    ],
  ],
};

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const SHEET_WIDTHS = [34, 22, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20];
const SHEET_TITLE_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF065F46' } };
const TITLE_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD1FAE5' } };
const HEADER_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
const CALC_HEADER_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
const USED_HEADER_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFBBF7D0' } };
const MIN_GROSS_ROW_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF065F46' } };
const MIN_GROSS_ROW_FONT = { color: { argb: 'FFFFFFFF' } };
const GROSS_WEIGHMENT_KEY = 'Gross Weighment @ Centre (Grower) (Date/Time)';
const HEADER_BORDER = { bottom: { style: 'thin', color: { argb: 'FF94A3B8' } } };
const HEADER_ALIGNMENT = { wrapText: true, vertical: 'middle' };

function headerFillFor(field, usedKeys) {
  if (usedKeys.has(field.key)) return USED_HEADER_FILL;
  return field.calc ? CALC_HEADER_FILL : HEADER_FILL;
}

function toExcelDate(iso) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  if (!match) return null;
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
}

function columnLetter(index) {
  let n = index + 1;
  let letters = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
}

function cellValue(field, raw) {
  if (raw == null || raw === '') return null;
  switch (field.type) {
    case 'date':
      return toExcelDate(raw);
    case 'num':
    case 'int': {
      const x = Number(raw);
      return Number.isFinite(x) ? x : null;
    }
    case 'id': {
      const x = Number(raw);
      return Number.isSafeInteger(x) ? x : String(raw);
    }
    default: {
      const text = String(raw).trim();
      const stampMatch = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(text);
      if (stampMatch) {
        return new Date(Date.UTC(
          Number(stampMatch[1]),
          Number(stampMatch[2]) - 1,
          Number(stampMatch[3]),
          Number(stampMatch[4]),
          Number(stampMatch[5]),
          Number(stampMatch[6] || 0),
        ));
      }
      return text;
    }
  }
}

function numFmtFor(field) {
  if (field.type === 'date') return 'dd-mm-yyyy';
  if (field.type === 'num') return '0.00##';
  if (field.type === 'int' || field.type === 'id') return '0';
  return undefined;
}

/** ExcelJS caches style ids by object identity, so every cell in a column must share one style object. */
function columnStyles(fields, usedKeys) {
  const plain = {};
  const byKey = new Map();
  return fields.map((field) => {
    if (field.spacer) return plain;
    const highlight = usedKeys.has(field.key);
    const fmt = numFmtFor(field);
    if (!highlight && !fmt) return plain;
    const cacheKey = `${fmt || ''}|${highlight ? 'used' : ''}`;
    if (!byKey.has(cacheKey)) {
      const style = {};
      if (highlight) style.fill = USED_HEADER_FILL;
      if (fmt) style.numFmt = fmt;
      byKey.set(cacheKey, style);
    }
    return byKey.get(cacheKey);
  });
}

function summaryNumFmt(value) {
  return Number.isInteger(value) ? '#,##0' : '#,##0.00##';
}

function excelSummaryValue(value) {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return toExcelDate(value);
  return value ?? null;
}

function writeRow(sheet, values, style) {
  const row = sheet.addRow(values);
  row.eachCell((cell) => {
    if (style === 'sheet-title') {
      cell.font = { bold: true, size: 14, color: { argb: 'FFFFFFFF' } };
      cell.fill = SHEET_TITLE_FILL;
    } else if (style === 'title') {
      cell.font = { bold: true, size: 12 };
      cell.fill = TITLE_FILL;
    } else if (style === 'header') {
      cell.font = { bold: true };
      cell.fill = HEADER_FILL;
      cell.border = HEADER_BORDER;
      cell.alignment = HEADER_ALIGNMENT;
    } else if (cell.value instanceof Date) {
      const hasTime = cell.value.getUTCHours() || cell.value.getUTCMinutes() || cell.value.getUTCSeconds();
      cell.numFmt = hasTime ? 'dd-mm-yyyy hh:mm:ss' : 'dd-mm-yyyy';
    } else if (typeof cell.value === 'number') {
      cell.numFmt = summaryNumFmt(cell.value);
    }
  });
  row.commit();
}

function writeSection(sheet, section, tabLabel) {
  const title = [tabLabel, section.title].filter(Boolean);
  if (title.length) writeRow(sheet, title, 'title');
  if (section.headers?.length) {
    writeRow(sheet, section.headers, 'header');
    (section.rows || []).forEach((row) => {
      writeRow(sheet, section.headers.map((header) => excelSummaryValue(row?.[header])));
    });
  }
  sheet.addRow([]).commit();
}

function infoSection(title, { from, to, dataSource, recordSheets }) {
  const rows = [
    { Field: 'Season from', Value: toExcelDate(from) || from },
    { Field: 'Season to', Value: toExcelDate(to) || to },
    { Field: 'Exported at', Value: new Date() },
  ];
  if (dataSource) rows.push({ Field: 'Data source', Value: dataSource });
  if (recordSheets.includes(GATE_SHEET)) {
    rows.push({
      Field: GATE_SHEET,
      Value: 'Every G_CTC purchy with a valid transport mode and village code, all season dates',
    });
  }
  if (recordSheets.includes(CENTER_SHEET)) {
    rows.push({ Field: CENTER_SHEET, Value: 'Every CntPerformance purchy with a center, all season dates' });
  }
  if (recordSheets.length) {
    rows.push({
      Field: 'Record columns',
      Value: 'Green = columns this export uses (raw blues and yellow calcs). Clock letters and gap formulas sit under the name, e.g. (A) or (G-F). One blank column separates blue live columns from yellow calcs. Amber = unused yellow. Grey = unused live. Renamed clocks show as old/new.',
    });
  }
  return { title, headers: ['Field', 'Value'], rows };
}

function auditGuideSection(tabs, withTab) {
  const rows = [];
  tabs.forEach((tab) => {
    (AUDIT_GUIDE[tab.id] || []).forEach(([figure, sheet, how]) => {
      rows.push({ Tab: tab.label, Figure: figure, 'Records sheet': sheet, 'How to recompute': how });
    });
  });
  const headers = ['Figure', 'Records sheet', 'How to recompute'];
  return {
    title: 'Audit guide',
    headers: withTab ? ['Tab', ...headers] : headers,
    rows,
  };
}

function addSummaryStyleSheet(workbook, name) {
  const sheet = workbook.addWorksheet(name);
  sheet.columns = SHEET_WIDTHS.map((width) => ({ width }));
  return sheet;
}

function writeSummarySheet(workbook, { tabs, payloads, meta }) {
  const sheet = addSummaryStyleSheet(workbook, 'Summary');
  writeRow(sheet, ['Cane Performance - Season Summary'], 'sheet-title');
  sheet.addRow([]).commit();
  writeSection(sheet, infoSection('Cover', meta));
  writeSection(sheet, {
    title: 'Sheets',
    headers: ['Sheet', 'Contents'],
    rows: [
      ...tabs.map((tab) => ({ Sheet: tab.label, Contents: `${tab.label} tab tables and how to audit them` })),
      ...meta.recordSheets.map((name) => ({ Sheet: name, Contents: 'Record-level data behind the tab tables' })),
    ],
  });
  writeSection(sheet, auditGuideSection(tabs, true));
  payloads.forEach(({ tab, sections }) => {
    sections.forEach((section) => writeSection(sheet, section, tab.label));
  });
  sheet.commit();
}

function writeTabSheet(workbook, { tab, sections, meta, withInfo }) {
  const sheet = addSummaryStyleSheet(workbook, tab.label);
  writeRow(sheet, [tab.label], 'sheet-title');
  sheet.addRow([]).commit();
  const recordSheets = recordSheetsOf(tab.id);
  if (withInfo) {
    writeSection(sheet, infoSection('Cover', { ...meta, recordSheets }));
  } else {
    writeSection(sheet, {
      title: 'Season',
      headers: ['Field', 'Value'],
      rows: [
        { Field: 'Season from', Value: toExcelDate(meta.from) || meta.from },
        { Field: 'Season to', Value: toExcelDate(meta.to) || meta.to },
        { Field: 'Records sheet', Value: recordSheets.join(', ') },
      ],
    });
  }
  sections.forEach((section) => writeSection(sheet, section));
  writeSection(sheet, auditGuideSection([tab], false));
  sheet.commit();
}

async function listDays(table, dateCol, where) {
  const [rows] = await mysqlPool.execute(
    `SELECT DISTINCT DATE_FORMAT(${dateCol}, '%Y-%m-%d') AS d FROM ${table} WHERE ${where.sql} ORDER BY d`,
    where.params,
  );
  return rows.map((row) => row.d).filter(Boolean);
}

/** Earliest gross weighment time for each challan in the exported date range. */
async function earliestGrossByChallan(where) {
  const [rows] = await mysqlPool.execute(
    `SELECT challan_no AS challan,
            DATE_FORMAT(MIN(gross_weighment_centre), '%Y-%m-%d %H:%i:%s') AS minGross
     FROM cnt_performance
     WHERE ${where.sql}
       AND challan_no IS NOT NULL
       AND gross_weighment_centre IS NOT NULL
     GROUP BY challan_no`,
    where.params,
  );
  const map = new Map();
  rows.forEach((row) => {
    if (row.challan == null || row.minGross == null || row.minGross === '') return;
    map.set(String(row.challan).trim(), String(row.minGross).trim());
  });
  return map;
}

/** One shared style per base style, so every highlighted cell in a column reuses it. */
function highlightedColumnStyles(styles) {
  const cache = new Map();
  return styles.map((style) => {
    if (cache.has(style)) return cache.get(style);
    const next = { ...style, fill: MIN_GROSS_ROW_FILL, font: MIN_GROSS_ROW_FONT };
    cache.set(style, next);
    return next;
  });
}

function isEarliestGrossRow(raw, sqlIndexByKey, minGrossByChallan) {
  const challanIdx = sqlIndexByKey.get('CHALLAN');
  const grossIdx = sqlIndexByKey.get(GROSS_WEIGHMENT_KEY);
  if (challanIdx == null || grossIdx == null) return false;
  const challan = raw[`c${challanIdx}`];
  const gross = raw[`c${grossIdx}`];
  if (challan == null || challan === '' || gross == null || gross === '') return false;
  return minGrossByChallan.get(String(challan).trim()) === String(gross).trim();
}

/** Streams every record day by day so a full season never sits in memory at once. */
async function writeRecordSheet(workbook, {
  name, table, dateCol, fields, whereFor, from, to, usedKeys, minGrossByChallan = null,
}) {
  const columns = withBlueYellowGap(fields);
  const sheet = workbook.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
  sheet.columns = columns.map((f) => ({ width: f.width }));
  const header = sheet.addRow(columns.map((f) => fieldHeader(f)));
  header.height = 60;
  columns.forEach((f, i) => {
    const cell = header.getCell(i + 1);
    cell.font = { bold: true };
    cell.fill = f.spacer ? undefined : headerFillFor(f, usedKeys);
    cell.border = f.spacer ? undefined : HEADER_BORDER;
    cell.alignment = HEADER_ALIGNMENT;
  });
  header.commit();
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };

  const styles = columnStyles(columns, usedKeys);
  const minGrossStyles = minGrossByChallan ? highlightedColumnStyles(styles) : null;
  const dataFields = columns.filter((f) => !f.spacer);
  const select = dataFields.map((f, i) => `${f.sql} AS c${i}`).join(', ');
  const sqlIndexByKey = new Map(dataFields.map((f, i) => [f.key, i]));
  const days = await listDays(table, dateCol, whereFor(from, to));
  let count = 0;
  for (const day of days) {
    const where = whereFor(day, day);
    const [rows] = await mysqlPool.execute(
      `SELECT ${select} FROM ${table} WHERE ${where.sql} ORDER BY id`,
      where.params,
    );
    rows.forEach((raw) => {
      const row = sheet.addRow([]);
      const rowNumber = row.number;
      const rowStyles = minGrossStyles && isEarliestGrossRow(raw, sqlIndexByKey, minGrossByChallan)
        ? minGrossStyles
        : styles;
      columns.forEach((f, colIndex) => {
        const cell = row.getCell(colIndex + 1);
        if (f.spacer) {
          cell.value = null;
        } else if (f.formulaFrom) {
          const sourceKeyIndex = sqlIndexByKey.get(f.formulaFrom);
          const sourceColIndex = columns.findIndex((item) => item.key === f.formulaFrom);
          const mins = cellValue(dataFields[sourceKeyIndex], raw[`c${sourceKeyIndex}`]);
          const ref = `${columnLetter(sourceColIndex)}${rowNumber}`;
          cell.value = mins == null ? null : { formula: `${ref}/60`, result: mins / 60 };
        } else {
          const sqlIndex = sqlIndexByKey.get(f.key);
          cell.value = cellValue(f, raw[`c${sqlIndex}`]);
        }
        cell.style = rowStyles[colIndex];
        if (cell.value instanceof Date) {
          cell.numFmt = f.type === 'date' ? 'dd-mm-yyyy' : 'dd-mm-yyyy hh:mm:ss';
        }
      });
      row.commit();
    });
    count += rows.length;
  }
  sheet.commit();
  return count;
}

/**
 * Builds the workbook and streams it to `res`.
 * Summary payloads load before any bytes are written, so failures there still return JSON errors.
 */
async function streamCaneSeasonWorkbook(res, { scope, tabId, from, to, dataSource }) {
  const tabs = scope === 'all'
    ? CANE_EXPORT_TABS
    : CANE_EXPORT_TABS.filter((tab) => tab.id === tabId);
  if (!tabs.length) {
    const err = new Error('Unknown cane performance tab.');
    err.status = 400;
    throw err;
  }

  const payloads = [];
  for (const tab of tabs) {
    const data = await getMysqlCanePerformanceData(from, to, {
      tab: tab.id,
      packs: SUMMARY_PACKS[tab.id],
    });
    payloads.push({ tab, sections: buildTabSections(tab.id, data) });
  }

  const wanted = new Set(tabs.flatMap((tab) => recordSheetsOf(tab.id)));
  const recordSheets = [GATE_SHEET, CENTER_SHEET].filter((name) => wanted.has(name));
  const usedKeys = usedKeysFor(tabs);
  const meta = { from, to, dataSource, recordSheets };
  const filename = scope === 'all'
    ? `cane-performance-season-${from}-to-${to}.xlsx`
    : `cane-performance-${tabId}-${from}-to-${to}.xlsx`;
  res.setHeader('Content-Type', XLSX_MIME);
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

  const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({ stream: res, useStyles: true, useSharedStrings: false });
  if (scope === 'all') writeSummarySheet(workbook, { tabs, payloads, meta });
  payloads.forEach(({ tab, sections }) => {
    writeTabSheet(workbook, { tab, sections, meta, withInfo: scope !== 'all' });
  });

  if (wanted.size) await ensureCaneLiveExportColumns();

  if (wanted.has(GATE_SHEET)) {
    await writeRecordSheet(workbook, {
      name: GATE_SHEET,
      table: 'g_ctc',
      dateCol: 'm_date',
      fields: GATE_FIELDS,
      whereFor: (fromDate, toDate) => gateWhere({ fromDate, toDate }),
      from,
      to,
      usedKeys,
    });
  }
  if (wanted.has(CENTER_SHEET)) {
    const centerWhere = (fromDate, toDate) => cntWhere({ fromDate, toDate });
    const minGrossByChallan = scope !== 'all' && tabId === 'truck-holding'
      ? await earliestGrossByChallan(centerWhere(from, to))
      : null;
    await writeRecordSheet(workbook, {
      name: CENTER_SHEET,
      table: 'cnt_performance',
      dateCol: 'report_date',
      fields: CENTER_FIELDS,
      whereFor: centerWhere,
      from,
      to,
      usedKeys,
      minGrossByChallan,
    });
  }

  await workbook.commit();
  return filename;
}

/** Column keys for the logistics-tab single-sheet downloads (center records). */
const LOGISTICS_RECORD_KEYS = {
  'vehicle-holding2': [
    'C.Code',
    'C.Name',
    'V.Code',
    'V.Name',
    'G.Code',
    'G.Name',
    'G.Father',
    'Purchy No.',
    'Mode Code of Transport',
    'Mode Name of Transport',
    'Purchy Issue Date (SMS Date)',
    'Weighment Date (Purchy)',
    'Purchased Quantity (Qtl.)',
    'Gross Weighment @ Centre (Grower) (Date/Time)',
    'Tare Weighment @ Centre (Grower) (Date/Time) (6)',
    'M_TokenDate_Time',
    'Vehicle Holding (Hrs)',
  ],
  'truck-transit': [
    'C.Code',
    'C.Name',
    'V.Code',
    'V.Name',
    'G.Code',
    'Purchy No.',
    'Mode Code of Transport',
    'Mode Name of Transport',
    'Purchased Quantity (Qtl.)',
    'CHALLAN',
    'CH_DEP_DATE',
    'KTOKENDATETIME',
    'TT_GRODATETIME',
    'TT_DATE',
    'Truck Transit (Hrs)',
  ],
  'truck-holding': [
    'C.Code',
    'C.Name',
    'Purchy No.',
    'Mode Name of Transport',
    'Purchased Quantity (Qtl.)',
    'Gross Weighment @ Centre (Grower) (Date/Time)',
    'Tare Weighment @ Centre (Grower) (Date/Time) (6)',
    'CHALLAN',
    'CH_DEP_DATE',
    'KTOKENDATETIME',
    'TT_GRODATETIME',
    'TT_DATE',
    'Truck Holding for KPI (Hrs)',
  ],
  'center-purchase': [
    'C.Name',
    'Purchy No.',
    'Mode Name of Transport',
    'Weighment Date (Purchy)',
    'Purchased Quantity (Qtl.)',
    'CHALLAN',
    'Overrun (Qtls)',
  ],
  'vehicle-handling': [
    'C.Name',
    'Purchy No.',
    'Mode Name of Transport',
    'Weighment Date (Purchy)',
  ],
};

const LOGISTICS_CALC_USED_KEYS = {
  'vehicle-holding2': [
    'M_TokenDate_Time',
    'Gross Weighment @ Centre (Grower) (Date/Time)',
    'Vehicle Holding (Hrs)',
  ],
  'truck-transit': [
    'CH_DEP_DATE',
    'KTOKENDATETIME',
  ],
  'truck-holding': [
    'CHALLAN',
    'CH_DEP_DATE',
    'Gross Weighment @ Centre (Grower) (Date/Time)',
  ],
};

const LOGISTICS_SHEET_NAME = {
  'vehicle-holding2': 'Vehicle Holding 2',
  'truck-transit': 'Truck Transit',
  'truck-holding': 'Truck Holding at Center',
  'center-purchase': 'Center Purchase',
  'vehicle-handling': 'Centre Vehicle Handling',
};

function formatLogisticsExportDate(iso) {
  const s = String(iso || '').slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!match) return s || '—';
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${Number(match[3])}-${months[Number(match[2]) - 1]}-${match[1]}`;
}

/** Single-sheet center export with a title block, then column headers + rows. */
async function writeLogisticsCenterSheet(workbook, {
  name,
  fields,
  filters,
  from,
  to,
  tabLabel,
  centerName,
  dataSource,
  usedKeys,
}) {
  const columns = withBlueYellowGap(fields);
  const sheet = workbook.addWorksheet(name, {
    views: [{ state: 'frozen', ySplit: 6 }],
  });
  sheet.columns = columns.map((f, i) => ({
    width: i === 0 ? Math.max(f.width || 12, 18) : i === 1 ? Math.max(f.width || 12, 36) : f.width,
  }));

  const lastCol = Math.max(columns.length, 2);
  const lastLetter = columnLetter(lastCol - 1);
  const dateLabel = `${formatLogisticsExportDate(from)} to ${formatLogisticsExportDate(to)}`;

  const titleRow = sheet.addRow([`${tabLabel} — Center: ${centerName || 'All'}`]);
  titleRow.height = 26;
  sheet.mergeCells(`A1:${lastLetter}1`);
  const titleCell = titleRow.getCell(1);
  titleCell.font = { bold: true, size: 14, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = SHEET_TITLE_FILL;
  titleCell.alignment = { vertical: 'middle', horizontal: 'left' };
  for (let c = 1; c <= lastCol; c += 1) {
    titleRow.getCell(c).fill = SHEET_TITLE_FILL;
  }
  titleRow.commit();

  const metaRows = [
    ['Center', centerName || 'All'],
    ['Date range', dateLabel],
    ['Transport mode', filters.mode || 'All'],
    ['Source', dataSource || 'Database (MySQL)'],
  ];
  metaRows.forEach(([label, value], idx) => {
    const rowNumber = idx + 2;
    const row = sheet.addRow([label, value]);
    row.height = 20;
    sheet.mergeCells(`B${rowNumber}:${lastLetter}${rowNumber}`);
    row.getCell(1).font = { bold: true };
    row.getCell(1).fill = TITLE_FILL;
    row.getCell(1).alignment = { vertical: 'middle' };
    row.getCell(2).alignment = { vertical: 'middle', wrapText: true };
    row.commit();
  });

  const header = sheet.addRow(columns.map((f) => fieldHeader(f)));
  header.height = 60;
  columns.forEach((f, i) => {
    const cell = header.getCell(i + 1);
    cell.font = { bold: true };
    cell.fill = f.spacer ? undefined : headerFillFor(f, usedKeys);
    cell.border = f.spacer ? undefined : HEADER_BORDER;
    cell.alignment = HEADER_ALIGNMENT;
  });
  header.commit();
  sheet.autoFilter = {
    from: { row: 6, column: 1 },
    to: { row: 6, column: columns.length },
  };

  const styles = columnStyles(columns, usedKeys);
  const dataFields = columns.filter((f) => !f.spacer);
  const select = dataFields.map((f, i) => `${f.sql} AS c${i}`).join(', ');
  const sqlIndexByKey = new Map(dataFields.map((f, i) => [f.key, i]));
  const days = await listDays('cnt_performance', 'report_date', cntWhere(filters));
  let count = 0;
  for (const day of days) {
    const where = cntWhere({ ...filters, fromDate: day, toDate: day });
    const [rows] = await mysqlPool.execute(
      `SELECT ${select} FROM cnt_performance WHERE ${where.sql} ORDER BY id`,
      where.params,
    );
    rows.forEach((raw) => {
      const row = sheet.addRow([]);
      const rowNumber = row.number;
      columns.forEach((f, colIndex) => {
        const cell = row.getCell(colIndex + 1);
        if (f.spacer) {
          cell.value = null;
        } else if (f.formulaFrom) {
          const sourceKeyIndex = sqlIndexByKey.get(f.formulaFrom);
          const sourceColIndex = columns.findIndex((item) => item.key === f.formulaFrom);
          const mins = cellValue(dataFields[sourceKeyIndex], raw[`c${sourceKeyIndex}`]);
          const ref = `${columnLetter(sourceColIndex)}${rowNumber}`;
          cell.value = mins == null ? null : { formula: `${ref}/60`, result: mins / 60 };
        } else {
          const sqlIndex = sqlIndexByKey.get(f.key);
          cell.value = cellValue(f, raw[`c${sqlIndex}`]);
        }
        cell.style = styles[colIndex];
        if (cell.value instanceof Date) {
          cell.numFmt = f.type === 'date' ? 'dd-mm-yyyy' : 'dd-mm-yyyy hh:mm:ss';
        }
      });
      row.commit();
    });
    count += rows.length;
  }
  sheet.commit();
  return count;
}

/**
 * Single-sheet center-records download for logistics tabs.
 * Requires a specific center so each row download is center-only.
 */
async function streamLogisticsRecordsWorkbook(res, {
  tabId,
  from,
  to,
  mode,
  center,
  challan,
  dataSource,
}) {
  const keys = LOGISTICS_RECORD_KEYS[tabId];
  if (!keys) {
    const err = new Error('Download is only available for Center Purchase, Centre Vehicle Handling, Vehicle Holding 2, Truck Transit, and Truck Holding.');
    err.status = 400;
    throw err;
  }
  if (!center || center === 'All') {
    const err = new Error('Select a center row to download.');
    err.status = 400;
    throw err;
  }
  const byKey = new Map(CENTER_FIELDS.map((f) => [f.key, f]));
  const fields = keys.map((key) => {
    const f = byKey.get(key);
    if (!f) {
      const err = new Error(`Unknown export column: ${key}`);
      err.status = 500;
      throw err;
    }
    return f;
  });

  await ensureCaneLiveExportColumns();

  const filters = {
    fromDate: from,
    toDate: to,
    mode: mode && mode !== 'All' && mode !== 'Overall' ? mode : null,
    center,
    challan: challan || null,
  };
  const sheetName = LOGISTICS_SHEET_NAME[tabId] || 'Records';
  const safeCenter = String(center).replace(/[^\w\-]+/g, '_').slice(0, 40);
  const filename = `cane-${tabId}-${safeCenter}-${from}-to-${to}.xlsx`;
  res.setHeader('Content-Type', XLSX_MIME);
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

  const workbook = new ExcelJS.stream.xlsx.WorkbookWriter({
    stream: res,
    useStyles: true,
    useSharedStrings: false,
  });
  await writeLogisticsCenterSheet(workbook, {
    name: sheetName,
    fields,
    filters,
    from,
    to,
    tabLabel: sheetName,
    centerName: center,
    dataSource,
    usedKeys: new Set(LOGISTICS_CALC_USED_KEYS[tabId] || []),
  });
  await workbook.commit();
  return filename;
}

module.exports = {
  streamCaneSeasonWorkbook,
  streamLogisticsRecordsWorkbook,
  GATE_FIELDS,
  CENTER_FIELDS,
  TAB_RECORDS,
  LOGISTICS_RECORD_KEYS,
};
