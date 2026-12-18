/**
 * Department-wise configuration and default templates for Monday Review Modal.
 * Covers all 6 department tabs and every non-DigiLog input across the 95-slide deck.
 */

export const DEPT_TABS = [
  { id: 'overview', label: 'Overview & SPE' },
  { id: 'cane', label: 'Cane' },
  { id: 'engineering', label: 'Engineering' },
  { id: 'production', label: 'Production & QC' },
  { id: 'power', label: 'Power Plant' },
  { id: 'distillery', label: 'Distillery & EHS' },
];

export const SLIDE8_ROWS = [
  { key: 'pol_cane', label: 'Pol in Cane (%)' },
  { key: 'pol_mj', label: 'Pol in Mixed Juice (%)' },
  { key: 'pol_bag', label: 'Pol in Bagasse (%)' },
  { key: 'pol_fc', label: 'Pol in Filter Cake (%)' },
  { key: 'pol_fm', label: 'Pol in Final Molasses (%)' },
  { key: 'pol_unk', label: 'Undetermined Loss (%)' },
  { key: 'total_losses', label: 'Total Loss (%)' },
  { key: 'rec_ds_avg', label: 'Recovery (%)' },
  { key: 'ly_pol_cane', label: 'Pol in Cane — Last Season 25-26 (%) [Slide 17]' },
];

export const EMPTY_SLIDE8_NEARBY = Object.fromEntries(
  SLIDE8_ROWS.map((r) => [r.key, { gola: '', kumbhi: '', hargaon: '' }])
);

export const EMPTY_3X3 = [
  ['Sugar', '', '', ''],
  ['Power', '', '', ''],
  ['Ethanol', '', '', ''],
];

export const PHOTO_SLOTS_BY_DEPT = {
  cane: [
    { key: 'slide25', label: 'Slide 25 — Ganna Doctor App (2 screenshots: Dashboard + ML Queue)', max: 2 },
    { key: 'slide29', label: 'Slide 29 — Cane Event / Reflector Drive Photos (up to 6)', max: 6 },
    { key: 'slide30', label: 'Slide 30 — Cane Field / DCO Visit Photos (up to 3)', max: 3 },
  ],
  engineering: [
    { key: 'slide43', label: 'Slide 43 — Engineering RCA Photos (up to 5)', max: 5 },
    { key: 'slide44', label: 'Slide 44 — Engineering SCADA / Control Logic (1 screenshot)', max: 1 },
  ],
  power: [
    { key: 'slide74', label: 'Slide 74 — Power Thermal Camera Photos (up to 2)', max: 2 },
  ],
  distillery: [
    { key: 'slide86', label: 'Slide 86 — Distillery TBT Fallback (2 photos if EHS form empty)', max: 2 },
    { key: 'slide87', label: 'Slide 87 — Distillery TBT Fallback (2 photos if EHS form empty)', max: 2 },
  ],
};

export const TABLE_DEFAULTS = {
  neighbouring_pol: [
    { mill: 'Gola', lw_pol: '', cw_pol: '', todate_pol: '', recovery_pct: '' },
    { mill: 'Kumbhi', lw_pol: '', cw_pol: '', todate_pol: '', recovery_pct: '' },
    { mill: 'Hargaon', lw_pol: '', cw_pol: '', todate_pol: '', recovery_pct: '' },
  ],
  loader_breakdowns: [
    { centre: '', loader: '', date: '', hours: '', reason: '' },
  ],
  loader_centres: [
    { centre: '', loaders: '', working: '', breakdown: '' },
  ],
  road_accidents_rows: [
    { sno: '1', truck_no: '', date: '', location: '', reason: '', action: '' },
  ],
  call_centre: [
    { category: 'Indent / Purchy', calls: '', resolved: '', pending: '', remarks: '' },
    { category: 'Weighment / Payment', calls: '', resolved: '', pending: '', remarks: '' },
    { category: 'Others', calls: '', resolved: '', pending: '', remarks: '' },
  ],
  cane_payment_mills: [
    { mill: 'Aira', season_24_25: '', season_25_26: '', season_26_27: '', remarks: '' },
    { mill: 'Gola', season_24_25: '', season_25_26: '', season_26_27: '', remarks: '' },
    { mill: 'Kumbhi', season_24_25: '', season_25_26: '', season_26_27: '', remarks: '' },
    { mill: 'Hargaon', season_24_25: '', season_25_26: '', season_26_27: '', remarks: '' },
  ],
  autumn_planting: [
    { zone: 'Zone A', target_ha: '', lw_ha: '', cw_ha: '', todate_ha: '', pct: '' },
    { zone: 'Zone B', target_ha: '', lw_ha: '', cw_ha: '', todate_ha: '', pct: '' },
  ],
  saksham_queries: [
    { category: 'Survey / Plot', received: '', resolved: '', pending: '', remarks: '' },
    { category: 'Purchy / Payment', received: '', resolved: '', pending: '', remarks: '' },
  ],
  kolhu_crushers: [
    { zone: 'Zone A', total_kolhus: '', running: '', rate_qtl: '', remarks: '' },
    { zone: 'Zone B', total_kolhus: '', running: '', rate_qtl: '', remarks: '' },
  ],
  engg_season_comp_rows: [
    { kpi: 'Crush Rate (TCD)', s24_25: '', s25_26: '', s26_27: '' },
    { kpi: 'Total Hours Lost (Mechanical)', s24_25: '', s25_26: '', s26_27: '' },
    { kpi: 'Total Hours Lost (Electrical)', s24_25: '', s25_26: '', s26_27: '' },
  ],
  engg_chart_40_rows: [
    { week: 'CW', mill_pol: '', bagasse_pol: '' },
  ],
  engg_stoppages_45: [
    { date: '', station: '', equipment: '', duration_min: '', reason: '', action: '' },
  ],
  prod_50_rows: [
    { kpi: 'Sugar Bagged (Qtls)', lw: '', cw: '', todate: '' },
    { kpi: 'Molasses Produced (Qtls)', lw: '', cw: '', todate: '' },
  ],
  prod_56_capex: [
    { item: 'IER Column (80 m3)', spend: '', benefit: '' },
    { item: 'Modular Pan', spend: '', benefit: '' },
    { item: 'Raw Massecuite 3rd Vapour', spend: '', benefit: '' },
  ],
  qc_91_rows: [
    { parameter: 'ICUMSA Colour', target: '', lw: '', cw: '', todate: '' },
    { parameter: 'Moisture %', target: '', lw: '', cw: '', todate: '' },
  ],
  qc_94_certs: [
    { cert: 'FSSC: 22000:2018', implementation: '', validity: '', status: '', remarks: '' },
    { cert: 'ISO: 9001:2015', implementation: '', validity: '', status: '', remarks: '' },
    { cert: 'EnMS, ISO: 50001:2018', implementation: '', validity: '', status: '', remarks: '' },
    { cert: 'KOSHER', implementation: '', validity: '', status: '', remarks: '' },
    { cert: 'ISO 17025', implementation: '', validity: '', status: '', remarks: '' },
    { cert: 'IP License', implementation: '', validity: '', status: '', remarks: '' },
  ],
  power_65_avail_rows: [
    { equipment: '150 TPH Boiler', avail_pct: '', plf_pct: '' },
    { equipment: '70 TPH Boiler', avail_pct: '', plf_pct: '' },
    { equipment: '35 TPH Boiler', avail_pct: '', plf_pct: '' },
    { equipment: '30.85 MW TG', avail_pct: '', plf_pct: '' },
    { equipment: '3 MW TG-1', avail_pct: '', plf_pct: '' },
    { equipment: '3 MW TG-2', avail_pct: '', plf_pct: '' },
    { equipment: '4 MW TG', avail_pct: '', plf_pct: '' },
  ],
  power_67_eff_rows: [
    { unit: '150 TPH Boiler', lw_eff: '', cw_eff: '', todate_eff: '', target_eff: '' },
    { unit: '70 TPH Boiler', lw_eff: '', cw_eff: '', todate_eff: '', target_eff: '' },
    { unit: '35 TPH Boiler', lw_eff: '', cw_eff: '', todate_eff: '', target_eff: '' },
  ],
  power_72_energy_rows: [
    { initiative: '', target_kw: '', actual_kw: '', saving_mwh: '' },
  ],
  power_76_77_capex: [
    { item: '', budget: '', actual: '', status: '' },
  ],
  power_78_capex: [
    { item: '', actual: '', remarks: '' },
  ],
  near_miss_obs: [
    { sno: '1', date: '', area: '', observation: '', severity: '', action: '', status: '' },
  ],
};

export const TABLE_COLUMNS = {
  neighbouring_pol: [
    { key: 'mill', label: 'Mill' },
    { key: 'lw_pol', label: 'LW Pol %' },
    { key: 'cw_pol', label: 'CW Pol %' },
    { key: 'todate_pol', label: 'To-Date Pol %' },
    { key: 'recovery_pct', label: 'Recovery %' },
  ],
  loader_breakdowns: [
    { key: 'centre', label: 'Centre' },
    { key: 'loader', label: 'Loader No.' },
    { key: 'date', label: 'Date' },
    { key: 'hours', label: 'Hrs Lost' },
    { key: 'reason', label: 'Reason' },
  ],
  loader_centres: [
    { key: 'centre', label: 'Centre' },
    { key: 'loaders', label: 'Total Loaders' },
    { key: 'working', label: 'Working' },
    { key: 'breakdown', label: 'Breakdown' },
  ],
  road_accidents_rows: [
    { key: 'sno', label: 'S.No.' },
    { key: 'truck_no', label: 'Truck No.' },
    { key: 'date', label: 'Date' },
    { key: 'location', label: 'Location' },
    { key: 'reason', label: 'Reason' },
    { key: 'action', label: 'Action Taken' },
  ],
  call_centre: [
    { key: 'category', label: 'Category' },
    { key: 'calls', label: 'Total Calls' },
    { key: 'resolved', label: 'Resolved' },
    { key: 'pending', label: 'Pending' },
    { key: 'remarks', label: 'Remarks' },
  ],
  cane_payment_mills: [
    { key: 'mill', label: 'Mill' },
    { key: 'season_24_25', label: '2024-25' },
    { key: 'season_25_26', label: '2025-26' },
    { key: 'season_26_27', label: '2026-27' },
    { key: 'remarks', label: 'Remarks' },
  ],
  autumn_planting: [
    { key: 'zone', label: 'Zone / Variety' },
    { key: 'target_ha', label: 'Target (Ha)' },
    { key: 'lw_ha', label: 'LW (Ha)' },
    { key: 'cw_ha', label: 'CW (Ha)' },
    { key: 'todate_ha', label: 'To-Date (Ha)' },
    { key: 'pct', label: 'Achievement %' },
  ],
  saksham_queries: [
    { key: 'category', label: 'Category' },
    { key: 'received', label: 'Received' },
    { key: 'resolved', label: 'Resolved' },
    { key: 'pending', label: 'Pending' },
    { key: 'remarks', label: 'Remarks' },
  ],
  kolhu_crushers: [
    { key: 'zone', label: 'Zone' },
    { key: 'total_kolhus', label: 'Total Kolhus' },
    { key: 'running', label: 'Running' },
    { key: 'rate_qtl', label: 'Rate (Rs/Qtl)' },
    { key: 'remarks', label: 'Remarks' },
  ],
  engg_season_comp_rows: [
    { key: 'kpi', label: 'KPI' },
    { key: 's24_25', label: '2024-25' },
    { key: 's25_26', label: '2025-26' },
    { key: 's26_27', label: '2026-27' },
  ],
  engg_chart_40_rows: [
    { key: 'week', label: 'Week / Label' },
    { key: 'mill_pol', label: 'Mill Extraction / Pol' },
    { key: 'bagasse_pol', label: 'Bagasse Pol %' },
  ],
  engg_stoppages_45: [
    { key: 'date', label: 'Date' },
    { key: 'station', label: 'Station' },
    { key: 'equipment', label: 'Equipment' },
    { key: 'duration_min', label: 'Duration (Min)' },
    { key: 'reason', label: 'Reason' },
    { key: 'action', label: 'Corrective Action' },
  ],
  prod_50_rows: [
    { key: 'kpi', label: 'Parameter' },
    { key: 'lw', label: 'LW' },
    { key: 'cw', label: 'CW' },
    { key: 'todate', label: 'To-Date' },
  ],
  prod_56_capex: [
    { key: 'item', label: 'CAPEX Item / Equipment' },
    { key: 'spend', label: 'Spend (₹ Lakh)' },
    { key: 'benefit', label: 'Benefit' },
  ],
  qc_91_rows: [
    { key: 'parameter', label: 'Parameter' },
    { key: 'target', label: 'Target' },
    { key: 'lw', label: 'LW' },
    { key: 'cw', label: 'CW' },
    { key: 'todate', label: 'To-Date' },
  ],
  qc_94_certs: [
    { key: 'cert', label: 'Certification' },
    { key: 'implementation', label: 'Implementation' },
    { key: 'validity', label: 'Validity' },
    { key: 'status', label: 'Next Audit' },
    { key: 'remarks', label: 'Remark' },
  ],
  power_65_avail_rows: [
    { key: 'equipment', label: 'Boiler / TG' },
    { key: 'avail_pct', label: 'Availability %' },
    { key: 'plf_pct', label: 'PLF %' },
  ],
  power_67_eff_rows: [
    { key: 'unit', label: 'Boiler Unit' },
    { key: 'lw_eff', label: 'LW Eff %' },
    { key: 'cw_eff', label: 'CW Eff %' },
    { key: 'todate_eff', label: 'To-Date Eff %' },
    { key: 'target_eff', label: 'Target %' },
  ],
  power_72_energy_rows: [
    { key: 'initiative', label: 'Initiative' },
    { key: 'target_kw', label: 'Target (kW)' },
    { key: 'actual_kw', label: 'Actual (kW)' },
    { key: 'saving_mwh', label: 'Saving (MWh)' },
  ],
  power_76_77_capex: [
    { key: 'item', label: 'Capex Item' },
    { key: 'budget', label: 'Budget' },
    { key: 'actual', label: 'Actual / Progress' },
    { key: 'status', label: 'Status' },
  ],
  power_78_capex: [
    { key: 'item', label: 'Capex / Job' },
    { key: 'actual', label: 'Actual' },
    { key: 'remarks', label: 'Remarks' },
  ],
  near_miss_obs: [
    { key: 'sno', label: 'S.No.' },
    { key: 'date', label: 'Date' },
    { key: 'area', label: 'Area' },
    { key: 'observation', label: 'Observation' },
    { key: 'severity', label: 'Severity' },
    { key: 'action', label: 'Action' },
    { key: 'status', label: 'Status' },
  ],
};

const rndInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const rndDec = (min, max, dp = 2) => (Math.random() * (max - min) + min).toFixed(dp);

const fillTableRows = (tableKey, minRows = 2) => {
  const cols = TABLE_COLUMNS[tableKey] || [];
  const base = TABLE_DEFAULTS[tableKey] || [{}];
  const count = Math.max(base.length, minRows);
  return Array.from({ length: count }, (_, idx) => {
    const tpl = base[idx] || {};
    const row = {};
    cols.forEach(({ key, label }) => {
      if (tpl[key]) {
        row[key] = tpl[key];
      } else if (key === 'sno') {
        row[key] = String(idx + 1);
      } else if (key === 'date') {
        row[key] = `0${rndInt(1, 7)}-12-2026`;
      } else if (key.includes('pol')) {
        row[key] = rndDec(10.5, 13.2, 2);
      } else if (key.includes('pct') || label.includes('%')) {
        row[key] = `${rndDec(72, 99, 1)}%`;
      } else if (key.includes('status')) {
        row[key] = ['Valid', 'Closed', 'Completed', 'On Track'][idx % 4];
      } else if (key.includes('severity')) {
        row[key] = ['Low', 'Medium'][idx % 2];
      } else if (key.includes('remark') || key.includes('reason') || key.includes('action') || key.includes('observation') || key.includes('location') || key.includes('area') || key.includes('station') || key.includes('equipment') || key.includes('initiative') || key.includes('item') || key.includes('centre') || key.includes('loader') || key.includes('truck_no') || key.includes('week')) {
        row[key] = `Test ${label} ${idx + 1}`;
      } else {
        row[key] = String(rndInt(10, 450));
      }
    });
    return row;
  });
};

export const generateRandomManualData = () => ({
  sales_budgets: [
    ['Sugar', `${rndDec(2.0, 3.5)}`, `${rndDec(5.5, 7.5)}`, `${rndDec(18, 22)}`],
    ['Power', `${rndDec(130, 165)}`, `${rndDec(320, 380)}`, `${rndDec(780, 860)}`],
    ['Ethanol', `${rndDec(20, 28)}`, `${rndDec(70, 90)}`, `${rndDec(190, 230)}`],
  ],
  sales_actuals: [
    ['Sugar', `${rndDec(0.4, 0.9)}`, `${rndDec(3.5, 5.0)}`, `${rndDec(11, 15)}`],
    ['Power', `${rndDec(30, 48)}`, `${rndDec(140, 200)}`, `${rndDec(440, 520)}`],
    ['Ethanol', `${rndDec(4, 8)}`, `${rndDec(22, 35)}`, `${rndDec(75, 105)}`],
  ],
  monthly_budgets: [
    ['Sugar', `${rndDec(2.0, 3.5)}`, `${rndDec(5.5, 7.5)}`, `${rndDec(18, 22)}`],
    ['Power', `${rndDec(130, 165)}`, `${rndDec(320, 380)}`, `${rndDec(780, 860)}`],
    ['Ethanol', `${rndDec(20, 28)}`, `${rndDec(70, 90)}`, `${rndDec(190, 230)}`],
  ],
  manual: {
    cane_payment: {
      cw: rndDec(5, 15),
      lw: rndDec(5, 15),
      td: rndDec(35, 65),
    },
    gps: {
      feeding: String(rndInt(80, 100)),
      installed: String(rndInt(320, 355)),
      active: String(rndInt(300, 340)),
    },
    bagasse: {
      opening_stock: String(rndInt(10000, 15000)),
      sale_td: String(rndInt(400, 1200)),
      lw_stock: String(rndInt(9500, 14500)),
    },
    distillery: {
      downtime_cw: rndDec(1, 8, 1),
      downtime_lw: rndDec(1, 8, 1),
      downtime_td: rndDec(10, 30, 1),
      power_kwh_bl: rndDec(0.35, 0.65, 3),
      power_kwh_bl_lw: rndDec(0.35, 0.65, 3),
      power_kwh_bl_td: rndDec(0.35, 0.65, 3),
    },
    engg: {
      prep_index: rndDec(86, 91, 1),
      primary_ext: rndDec(72, 76, 1),
    },
    engg_unlogged_38_39: {
      hrs_util_pct: rndDec(94, 99, 2),
      planned_stop_hrs: rndDec(0, 8, 2),
      forced_stop_hrs: rndDec(0, 5, 2),
      cap_util_excl_pct: rndDec(95, 102, 2),
      cap_util_incl_pct: rndDec(93, 100, 2),
      steam_kg_qtl: rndDec(4.8, 6.2, 2),
      power_kw_tc: rndDec(30.5, 33.0, 2),
      lubricant_kg: rndDec(0.03, 0.05, 3),
      crush_rate_excl: String(rndInt(98000, 104000)),
    },
    prod_50_steam_power: {
      stm_qtl_lw: String(rndInt(360, 410)),
      stm_qtl_td: String(rndInt(365, 415)),
      stm_cane_lw: rndDec(39, 44, 2),
      stm_cane_td: rndDec(39, 44, 2),
      pwr_t_lw: rndDec(9.5, 11.5, 2),
      pwr_t_td: rndDec(9.5, 11.5, 2),
    },
    last_season_11: {
      total: `${rndDec(115, 135, 1)} LQ`,
      same_day: `${rndDec(28, 38, 1)} LQ`,
    },
    road_accidents_21: {
      count: String(rndInt(0, 2)),
      ratio: `${rndDec(0.0, 0.05, 2)}%`,
      rows: fillTableRows('road_accidents_rows', 2),
    },
    call_centre_pct: `${rndDec(92, 99, 1)}%`,
    slide25_till: 'Till 04 Dec 2026 (Test)',
    captions: {
      slide25: 'Ganna Doctor App — Till 04 Dec 2026',
      slide29: 'Reflector drive & cane safety awareness camp completed.',
      slide30: 'DCO field visit & varietal inspection across zones.',
      slide43: 'Truck Tippler — Guide Shaft Crack RCA & Repair',
      slide44: 'New Control Logic — IRC No. 1 Jamming Prevention',
      slide74: 'Thermal Radiation Monitoring — Steam & MCC Panels',
      slide86: 'Distillery Toolbox Talk (TBT) — Safety Briefing',
      slide87: 'Distillery Toolbox Talk (TBT) — Attendance Sheet',
    },
    engg_commentary: {
      s32: 'Test: Milling tandem ran smoothly at target TCD with minimal stoppages.',
      s33_1: 'Test: Mill #2 hydraulic pressure stabilized.',
      s33_2: 'Test: Fibrizer hammer tip replacement completed.',
      s33_3: 'Test: Imbibition water temperature maintained at 75°C.',
      s33_4: 'Test: Zero major electrical breakdowns during CW.',
    },
    engg_season_comp: {
      s35_note: 'Test: Season 26-27 crush rate ahead of last 2 seasons.',
      s36_note: 'Test: Mechanical stoppage hours reduced by 12%.',
      s37_note: 'Test: Bagasse pol & moisture within target band.',
      rows: fillTableRows('engg_season_comp_rows', 3),
    },
    engg_chart_40: {
      notes: 'Test: Mill extraction trend steady across weeks.',
      rows: fillTableRows('engg_chart_40_rows', 3),
    },
    long_delivery_46: 'Test: All critical mill & boiler spares received; zero pending POs.',
    prod_48_kpi: {
      target: `${rndDec(0.7, 1.0)} LQ`,
      actual: `${rndDec(0.65, 0.95)} LQ`,
      remarks: 'Test: On track vs weekly plan.',
    },
    prod_52: {
      proj_crush: `${rndDec(120, 132, 1)} LQ`,
      proj_recovery: `${rndDec(11.1, 11.6, 2)}%`,
      proj_sugar: `${rndDec(13.5, 15.0, 2)} LQ`,
      m31_pct: `${rndInt(45, 55)}%`,
      s31_pct: `${rndInt(45, 55)}%`,
      remarks: 'Test: Grade mix aligned to sales demand.',
    },
    prod_54_55: {
      molasses_stock: `${rndInt(35000, 50000)} Qtl`,
      b_heavy: `${rndInt(20000, 30000)} Qtl`,
      c_heavy: `${rndInt(12000, 20000)} Qtl`,
      nov26_val: rndDec(2.1, 2.8, 2),
      remarks: 'Test: Molasses stock sufficient for distillery.',
    },
    prod_48_obs: {
      obs1: 'Steam saving project shifting evaporator body for raw massecuite boiling with third vapour running successfully.',
      obs2: 'All other CAPEX projects are operating satisfactorily.',
    },
    prod_56_capex: [
      { item: 'IER Column (80 m3)', spend: '67.08', benefit: 'Colour reduction of refined sugar from 30-50 IU to 20-30 IU' },
      { item: 'Modular Pan', spend: '58.06', benefit: 'Efficiency and capacity improvement' },
      { item: 'Raw Massecuite 3rd Vapour', spend: '53.00', benefit: 'Steam saving across refinery' },
      { item: 'DBF with Automation', spend: '22.00', benefit: 'Capacity enhancement & quality improvement' },
    ],
    prod_58_roi: {
      cane_mt: '820,000',
      a1_pct: '4%',
      stm_pct: '40%',
      stm_req_mt: '13,120',
      stm_saved_pct: '40%',
      stm_saved_mt: '5,248 MT',
      bag_saved_mt: '2,385 MT',
      savings_lakh: '₹71.56',
      investment_lakh: '₹0.1 Lacs',
    },
    prod_59_roi: {
      existing_stm: '43.5%',
      delta_pts: '-0.5 pts',
      after_stm: '43.0%',
      stm_saved_mt: '4,100 MT',
      bag_saved_mt: '1,864 MT',
      benefit_lakh: '₹55.91',
      investment_lakh: '₹53 Lacs',
    },
    prod_61_roi: {
      invested: '₹285 lakh',
      gross_benefit: '₹258 lakh',
      net_saving: '₹194.46 lakh',
      business_case: 'Net saving of ₹1.94 crore per season against project cost of ₹2.85 crore.',
    },
    prod_62_roi: {
      bagacillo: '₹114.10 lakh',
      sugar_loss: '₹78.62 lakh',
      bagasse_save: '₹64.83 lakh',
      gross_total: '₹257.55 lakh',
      mud_ded: '₹9.49 lakh',
      chem_cost: '₹21.00 lakh',
      maint_cost: '₹20.00 lakh',
      operators: '₹12.60 lakh',
      ded_total: '₹63.09 lakh',
      net_saving: '₹194.46 lakh',
    },
    prod_56_62: {
      s56_capex: 'Test: Pan automation 90% complete.',
      s57_steam: 'Test: 2nd vapour bleeding saving 1.8% steam on cane.',
      s58_decanter: 'Test: Decanter cake pol < 1.2%.',
      s59_note: 'Test: 3rd vapour utilization active.',
      s60_note: 'Test: Decanter ROI tracking ahead of estimate.',
      s61_note: 'Test: Annualized savings on target.',
      s62_note: 'Test: Process house parameters nominal.',
    },
    power_commentary_64: {
      c1: 'Test: 150 TPH boiler operated at 97% PLF.',
      c2: 'Test: Grid export stable with zero tripping.',
      c3: 'Test: Bagasse moisture controlled below 50%.',
      c4: 'Test: Auxiliary power consumption within norm.',
    },
    power_65_avail: {
      remark: 'Test: All boilers and TGs maintained > 95% availability.',
      rows: fillTableRows('power_65_avail_rows', 7),
    },
    power_68_note: 'Test: Boiler efficiency improved by 0.4% over LW.',
    power_70_shr: {
      gross_shr_lw: String(rndInt(2420, 2480)),
      gross_shr_cw: String(rndInt(2400, 2460)),
      gross_shr_todate: String(rndInt(2415, 2470)),
      target_shr: '2450',
    },
    power_72_energy: {
      note1: 'Test: ID fan VFD commissioning completed.',
      note2: 'Test: Cooling tower fan blade pitch optimized.',
      note3: 'Test: Condensate recovery > 92%.',
      rows: fillTableRows('power_72_energy_rows', 2),
    },
    power_74_obs: {
      obs1: 'Test: Steam header insulation hotspots rectified.',
      obs2: 'Test: MCC panel thermal scan normal (< 48°C).',
      obs3: 'Test: TG bearing temperatures within normal limits.',
    },
    power_75_summary: {
      s1: 'Test: Power capex utilization at 78%.',
      s2: 'Test: ESP upgrade delivering < 30 mg/Nm3.',
      s3: 'Test: Zero statutory non-compliance.',
    },
    power_79_unlogged: {
      boiler_150_tph: rndDec(142, 152, 1),
      boiler_70_tph: rndDec(64, 71, 1),
      boiler_35_tph: rndDec(30, 35, 1),
      export_mw: rndDec(20, 26, 2),
    },
    slide8_nearby: {
      pol_cane: { gola: rndDec(10.6, 11.8), kumbhi: rndDec(10.8, 12.0), hargaon: rndDec(10.8, 12.0) },
      pol_mj: { gola: rndDec(10.1, 11.3), kumbhi: rndDec(10.3, 11.5), hargaon: rndDec(10.3, 11.5) },
      pol_bag: { gola: rndDec(0.38, 0.52), kumbhi: rndDec(0.36, 0.50), hargaon: rndDec(0.38, 0.50) },
      pol_fc: { gola: rndDec(0.05, 0.09), kumbhi: rndDec(0.05, 0.09), hargaon: rndDec(0.05, 0.09) },
      pol_fm: { gola: rndDec(1.15, 1.45), kumbhi: rndDec(1.20, 1.85), hargaon: rndDec(1.15, 1.40) },
      pol_unk: { gola: rndDec(0.07, 0.12), kumbhi: rndDec(0.07, 0.12), hargaon: rndDec(0.07, 0.12) },
      total_losses: { gola: rndDec(1.75, 2.05), kumbhi: rndDec(1.80, 2.40), hargaon: rndDec(1.75, 2.00) },
      rec_ds_avg: { gola: rndDec(8.8, 9.6), kumbhi: rndDec(8.8, 9.6), hargaon: rndDec(9.0, 9.8) },
      ly_pol_cane: { gola: rndDec(11.2, 12.4), kumbhi: rndDec(11.4, 12.6), hargaon: rndDec(11.3, 12.5) },
    },
    neighbouring_pol: fillTableRows('neighbouring_pol', 3),
    loader_breakdowns: fillTableRows('loader_breakdowns', 2),
    loader_centres: fillTableRows('loader_centres', 2),
    call_centre: fillTableRows('call_centre', 3),
    cane_payment_mills: fillTableRows('cane_payment_mills', 4),
    autumn_planting: fillTableRows('autumn_planting', 2),
    saksham_queries: fillTableRows('saksham_queries', 2),
    kolhu_crushers: fillTableRows('kolhu_crushers', 2),
    engg_stoppages_45: fillTableRows('engg_stoppages_45', 2),
    prod_50_rows: fillTableRows('prod_50_rows', 2),
    qc_91_rows: fillTableRows('qc_91_rows', 2),
    qc_94_certs: fillTableRows('qc_94_certs', 6),
    power_67_eff: fillTableRows('power_67_eff_rows', 3),
    power_76_77_capex: fillTableRows('power_76_77_capex', 2),
    power_78_capex: fillTableRows('power_78_capex', 2),
    near_miss_obs: fillTableRows('near_miss_obs', 2),
  },
});

