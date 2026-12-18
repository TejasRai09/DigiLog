const { pool } = require('../config/mysql');

/** Ensure the manual inputs table exists for external/budget KPIs & weekly photos. */
async function ensureMondayReviewSchema() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS monday_review_manual_inputs (
      id INT AUTO_INCREMENT PRIMARY KEY,
      week_start DATE NOT NULL,
      week_end DATE NOT NULL,
      payload_json LONGTEXT NOT NULL,
      updated_by VARCHAR(120) NULL,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      UNIQUE KEY uq_week (week_start, week_end)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
}

function addDays(dateStr, days) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function shiftYear(dateStr, deltaYears) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y + deltaYears, m - 1, d));
  return dt.toISOString().slice(0, 10);
}

const num = (v, dec = 2) => (v == null || Number.isNaN(Number(v)) ? null : Number(Number(v).toFixed(dec)));

async function getManualInputs(weekStart, weekEnd) {
  await ensureMondayReviewSchema();
  const [rows] = await pool.query(
    'SELECT payload_json, updated_by, updated_at FROM monday_review_manual_inputs WHERE week_start = ? AND week_end = ? LIMIT 1',
    [weekStart, weekEnd]
  );
  if (!rows.length) return { data: {}, updatedBy: null, updatedAt: null };
  try {
    return { data: JSON.parse(rows[0].payload_json), updatedBy: rows[0].updated_by, updatedAt: rows[0].updated_at };
  } catch {
    return { data: {}, updatedBy: rows[0].updated_by, updatedAt: rows[0].updated_at };
  }
}

async function saveManualInputs(weekStart, weekEnd, data, updatedBy = null) {
  await ensureMondayReviewSchema();
  const json = JSON.stringify(data || {});
  await pool.query(
    `INSERT INTO monday_review_manual_inputs (week_start, week_end, payload_json, updated_by)
     VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE payload_json = VALUES(payload_json), updated_by = VALUES(updated_by)`,
    [weekStart, weekEnd, json, updatedBy]
  );
  return getManualInputs(weekStart, weekEnd);
}

async function resolveSeasonWindows(weekStart, weekEnd) {
  const [seasons] = await pool.query('SELECT season_label, start_date, end_date FROM season_mapping ORDER BY start_date ASC');
  const cur = seasons.find((s) => weekStart >= s.start_date && weekStart <= s.end_date) || seasons[seasons.length - 1];
  const curIdx = seasons.indexOf(cur);
  const prev = curIdx > 0 ? seasons[curIdx - 1] : null;
  const prev2 = curIdx > 1 ? seasons[curIdx - 2] : null;

  const [[dmrMin]] = await pool.query('SELECT MIN(`Date`) mn FROM dmr_daily WHERE `Date` >= ?', [cur ? cur.start_date : weekStart]);
  const tdStart = dmrMin?.mn || (cur ? cur.start_date : weekStart);

  let lyTdStart = shiftYear(tdStart, -1);
  if (prev) {
    const [[lyMin]] = await pool.query('SELECT MIN(`Date`) mn FROM dmr_daily WHERE `Date` >= ? AND `Date` <= ?', [prev.start_date, prev.end_date]);
    if (lyMin?.mn) lyTdStart = lyMin.mn;
  }
  let ly2TdStart = prev2 ? prev2.start_date : shiftYear(tdStart, -2);
  if (prev2) {
    const [[ly2Min]] = await pool.query('SELECT MIN(`Date`) mn FROM dmr_daily WHERE `Date` >= ? AND `Date` <= ?', [prev2.start_date, prev2.end_date]);
    if (ly2Min?.mn) ly2TdStart = ly2Min.mn;
  }

  return {
    cwStart: weekStart,
    cwEnd: weekEnd,
    lwStart: addDays(weekStart, -7),
    lwEnd: addDays(weekEnd, -7),
    tdStart,
    tdEnd: weekEnd,
    lyCwStart: shiftYear(weekStart, -1),
    lyCwEnd: shiftYear(weekEnd, -1),
    lyTdStart,
    lyTdEnd: shiftYear(weekEnd, -1),
    ly2TdStart,
    seasonLabel: cur?.season_label || '2026-2027',
    prevSeasonLabel: prev?.season_label || '2025-2026',
  };
}

async function aggDmr(start, end) {
  const [[r]] = await pool.query(`
    SELECT
      COUNT(*) days,
      MIN(\`Date\`) first_date,
      MAX(\`Date\`) last_date,
      SUM(\`CANE CRUSHED [DS]\` + \`CANE CRUSHED [REF]\`) crush_qtl,
      SUM(\`CANE CRUSHED [DS]\`) crush_ds_qtl,
      SUM(\`CANE CRUSHED [REF]\`) crush_ref_qtl,
      AVG(\`RECOVERY [DS] %\`) rec_ds_avg,
      AVG(\`RECOVERY [REF] %\`) rec_ref_avg,
      SUM(\`Total SUGAR PRODUCTION [DS]\` + \`Total SUGAR PRODUCTION [REF]\`) sugar_prod_qtl,
      SUM(\`Total SUGAR PRODUCTION [DS]\`) sugar_ds_qtl,
      SUM(\`Total SUGAR PRODUCTION [REF]\`) sugar_ref_qtl,
      SUM(\`SUGAR BAG PLANT\`) sugar_bag_qtl,
      SUM(\`FOR SYRUP(CANE QTY)\`) syrup_cane_qtl,
      AVG(\`BAGASSE POL\`) bag_pol,
      AVG(\`BAGASSE MOISTURE\`) bag_moist,
      AVG(\`DMF\`) dmf,
      AVG(\`MILL EXTRACTION\`) me,
      AVG(\`REDUCED MILL EXT.\`) rme,
      AVG(\`BAGASSE\`) bag_pct_cane,
      AVG(\`MACERATION\`) imb_pct_cane,
      AVG(\`ADDED WATER % FIBRE\`) imb_pct_fibre,
      AVG(\`Plant POL IN CANE DS\`) pol_cane,
      AVG(\`Plant POL IN MIXED JUICE DS\`) pol_mj,
      AVG(\`Plant POL IN BAGASSE DS\`) pol_bag,
      AVG(\`Plant POL IN F CAKE DS\`) pol_fc,
      AVG(\`Plant POL IN F MOL DS\`) pol_fm,
      AVG(\`Plant UNKNOWN  DS\`) pol_unk,
      AVG(\`Plant TOTAL LOSSES\`) total_losses,
      AVG(\`FILTER CAKE POL [PLANT]\`) fcake_pol_pct,
      SUM(\`BAGASSE\` * (\`CANE CRUSHED [DS]\` + \`CANE CRUSHED [REF]\`) / 100.0) / 10.0 bagasse_mt,
      SUM(COALESCE(\`GREASE\`, 0) + COALESCE(\`LUBRICANT\`, 0)) lube_kg,
      SUM(COALESCE(\`HRS. AVAILABLE\`, 24)) hrs_avail,
      SUM(COALESCE(\`HRS. WORKED\`, 24)) hrs_worked,
      SUM(COALESCE(\`HRS. LOST % AV.\`, 0)) hrs_lost_pct_sum
    FROM dmr_daily
    WHERE \`Date\` BETWEEN ? AND ?
  `, [start, end]);
  return r || {};
}

async function aggPower(start, end) {
  const [[p]] = await pool.query(`
    SELECT
      COUNT(*) days,
      SUM(Crush) crush_qtl,
      SUM(PowerGen30)/1000.0 gen30_mwh,
      SUM(PowerGen3Old)/1000.0 gen3old_mwh,
      SUM(PowerGen3New)/1000.0 gen3new_mwh,
      SUM(PowerGen4MW)/1000.0 gen4_mwh,
      SUM(PowerGen30 + PowerGen3Old + PowerGen3New + PowerGen4MW)/1000.0 total_gen_mwh,
      SUM(ExportGrid30 + ExportGrid3Old + ExportGrid3New + ExportGrid4)/1000.0 export_grid_mwh,
      SUM(ExportGrid30)/1000.0 export_grid30_mwh,
      SUM(ExportGrid4)/1000.0 export_grid4_mwh,
      SUM(ExportSug30 + ExportSug3Old + ExportSug3New + ExportSug4)/1000.0 export_sug_mwh,
      SUM(ExportSug30)/1000.0 export_sug30_mwh,
      SUM(ExportSug3Old)/1000.0 export_sug3old_mwh,
      SUM(ExportSug3New)/1000.0 export_sug3new_mwh,
      SUM(ExportDist30)/1000.0 export_dist30_mwh,
      SUM(PowerConMillHouse + PowerConDSHouse + PowerConRaw_Ref + PowerConSugarCPU)/1000.0 sugar_con_mwh,
      SUM(PowerConSugarCPU)/1000.0 sugar_cpu_mwh,
      SUM(PowerConETP + PowerConColony + PowerConOthers)/1000.0 other_con_mwh,
      SUM(Hours30) hrs30, SUM(Hours3Old) hrs3old, SUM(Hours3New) hrs3new, SUM(Hours4) hrs4
    FROM ph_power
    WHERE DATE(\`Date\`) BETWEEN ? AND ?
  `, [start, end]);

  const [[st]] = await pool.query(`
    SELECT
      COUNT(*) days,
      SUM(SteamGen150) stm150, SUM(SteamGen70) stm70, SUM(SteamGen35) stm35,
      SUM(SteamCon30MW) stm_con30, SUM(StmCons3Old35) stm_con3old, SUM(StmCons3New35) stm_con3new,
      SUM(StmCons4) stm_con4, SUM(StmMillTurbine110_45ATAPRDS) stm_mill,
      SUM(TotalStmtoSug150) sug_stm150, SUM(TotalStmtoSug70) sug_stm70,
      SUM(TotalStmdistil) dist_stm,
      SUM(Baggase150) bag150, SUM(Baggase70) bag70, SUM(Baggase35) bag35, SUM(SlopCon) slop35,
      SUM(Bleed2HPH1Stm) hph1, SUM(Bleed1HPH2Stm) hph2, SUM(Stmtodeareator150) dea150,
      SUM(ExtractionStm30MW) ext30, SUM(Extractionstm4) ext4
    FROM ph_steam
    WHERE DATE(\`Date\`) BETWEEN ? AND ?
  `, [start, end]);

  return { p: p || {}, st: st || {} };
}

async function aggDistillery(start, end) {
  const [[d]] = await pool.query(`
    SELECT
      COUNT(*) days,
      SUM(actual_ethanol_bl) ethanol_bl,
      SUM(syrup_molasses_qtls) molasses_qtl,
      AVG(rec_bl) rec_bl,
      AVG(trs) trs,
      AVG(fs) fs,
      AVG(ufs) ufs,
      AVG(fe) * 100.0 fe_pct,
      AVG(de) * 100.0 de_pct,
      MAX(operation_mode) last_mode
    FROM distillery_operations
    WHERE \`Date\` BETWEEN ? AND ?
  `, [start, end]);
  return d || {};
}

async function buildMondayReviewPayload(weekStart, weekEnd) {
  const w = await resolveSeasonWindows(weekStart, weekEnd);
  const manual = await getManualInputs(weekStart, weekEnd);

  // Core aggregates across CW, LW, TD, LY_CW, LY_TD
  const [dmrCW, dmrLW, dmrTD, dmrLYCW, dmrLYTD] = await Promise.all([
    aggDmr(w.cwStart, w.cwEnd),
    aggDmr(w.lwStart, w.lwEnd),
    aggDmr(w.tdStart, w.tdEnd),
    aggDmr(w.lyCwStart, w.lyCwEnd),
    aggDmr(w.lyTdStart, w.lyTdEnd),
  ]);

  const [pwrCW, pwrLW, pwrTD, pwrLYTD] = await Promise.all([
    aggPower(w.cwStart, w.cwEnd),
    aggPower(w.lwStart, w.lwEnd),
    aggPower(w.tdStart, w.tdEnd),
    aggPower(w.lyTdStart, w.lyTdEnd),
  ]);

  const [dstCW, dstLW, dstTD, dstLYCW, dstLYTD] = await Promise.all([
    aggDistillery(w.cwStart, w.cwEnd),
    aggDistillery(w.lwStart, w.lwEnd),
    aggDistillery(w.tdStart, w.tdEnd),
    aggDistillery(w.lyCwStart, w.lyCwEnd),
    aggDistillery(w.lyTdStart, w.lyTdEnd),
  ]);

  // Daily series for charts (DMR: season TD + 14-day + daily Pol/Rec TY vs LY)
  const [dmrDailySeason] = await pool.query(`
    SELECT \`Date\` d, \`Crop Day\` crop_day,
      (\`CANE CRUSHED [DS]\` + \`CANE CRUSHED [REF]\`) crush_qtl,
      \`RECOVERY [DS] %\` rec_ds, \`RECOVERY [REF] %\` rec_ref,
      \`Plant POL IN CANE DS\` pol_cane, \`Plant POL IN BAGASSE DS\` pol_bag,
      \`Plant POL IN F CAKE DS\` pol_fc, \`Plant POL IN F MOL DS\` pol_fm,
      \`Plant UNKNOWN  DS\` pol_unk, \`Plant TOTAL LOSSES\` total_losses,
      \`BAGASSE POL\` bag_pol, \`BAGASSE MOISTURE\` bag_moist, \`YARD BAL  8 AM\` yard_bal
    FROM dmr_daily WHERE \`Date\` BETWEEN ? AND ? ORDER BY \`Date\`
  `, [w.tdStart, w.tdEnd]);

  const [dmrDailyLY14] = await pool.query(`
    SELECT \`Date\` d, (\`CANE CRUSHED [DS]\` + \`CANE CRUSHED [REF]\`) crush_qtl,
      \`Plant POL IN CANE DS\` pol_cane, \`RECOVERY [DS] %\` rec_ds
    FROM dmr_daily WHERE \`Date\` BETWEEN ? AND ? ORDER BY \`Date\`
  `, [shiftYear(w.lwStart, -1), w.lyCwEnd]);

  // Cane Logistics & Supply (14-day + CW + TD)
  const [indentDaily14] = await pool.query(`
    SELECT DATE(indent_date) d, ROUND(SUM(indent_qty)/100000, 3) ind_lq
    FROM centre_indent_data WHERE indent_date BETWEEN ? AND ? GROUP BY DATE(indent_date) ORDER BY d
  `, [w.lwStart, w.cwEnd]);

  const [supplyDaily14] = await pool.query(`
    SELECT purchasedate d,
      ROUND(SUM(CASE WHEN purchsecentrename LIKE '%GATE%' OR purchsecentre IN ('0000','0') THEN netwt ELSE 0 END)/100000, 3) gate_lq,
      ROUND(SUM(CASE WHEN NOT (purchsecentrename LIKE '%GATE%' OR purchsecentre IN ('0000','0')) THEN netwt ELSE 0 END)/100000, 3) cnt_lq
    FROM purchy_supply WHERE purchasedate BETWEEN ? AND ? GROUP BY purchasedate ORDER BY d
  `, [w.lwStart, w.cwEnd]);

  const [gateWaitDaily14] = await pool.query(`
    SELECT DATE(m_date) d, ROUND(AVG(CASE WHEN yard_holding_time BETWEEN 0 AND 24 THEN yard_holding_time END), 2) h
    FROM g_ctc WHERE m_date BETWEEN ? AND ? GROUP BY DATE(m_date) ORDER BY d
  `, [w.lwStart, `${w.cwEnd} 23:59:59`]);

  const [cntWaitDaily14] = await pool.query(`
    SELECT DATE(report_date) d,
      ROUND(AVG(CASE WHEN yard_waiting_time BETWEEN 0 AND 24 THEN yard_waiting_time END), 2) wait_h,
      ROUND(AVG(CASE WHEN holding_time_center BETWEEN 0 AND 24 THEN holding_time_center END), 2) hold_h
    FROM cnt_performance WHERE report_date BETWEEN ? AND ? GROUP BY DATE(report_date) ORDER BY d
  `, [w.lwStart, w.cwEnd]);

  const [gateModeCW] = await pool.query(`
    SELECT sup_mod, ROUND(AVG(CASE WHEN yard_holding_time BETWEEN 0 AND 24 THEN yard_holding_time END), 2) h
    FROM g_ctc WHERE m_date BETWEEN ? AND ? GROUP BY sup_mod ORDER BY sup_mod
  `, [w.cwStart, `${w.cwEnd} 23:59:59`]);

  const [[brixCW]] = await pool.query(
    'SELECT ROUND(AVG(MiddleBrix), 2) avg_brix, COUNT(*) n FROM brix_yard_sampling WHERE `Date` BETWEEN ? AND ?',
    [w.cwStart, w.cwEnd]
  );

  // Slide 13: Society-wise Quota, Bond & Supply
  const [societyTable] = await pool.query(`
    SELECT g.society_name, ROUND(SUM(g.basic_quota), 0) basic_quota, ROUND(SUM(g.total_bond), 0) total_bond,
      COALESCE(s.sup_qtl, 0) supply_qtl
    FROM purchy_grower_summary g
    LEFT JOIN (
      SELECT societyname, ROUND(SUM(netwt), 0) sup_qtl
      FROM purchy_supply WHERE purchasedate BETWEEN ? AND ?
      GROUP BY societyname
    ) s ON UPPER(TRIM(s.societyname)) = UPPER(TRIM(g.society_name))
    WHERE g.society_name IS NOT NULL AND g.society_name <> ''
    GROUP BY g.society_name, s.sup_qtl
    ORDER BY supply_qtl DESC
  `, [w.tdStart, w.tdEnd]);

  // Slide 14: Zonal Incharge-wise Area & Supply
  const [ziTable] = await pool.query(`
    SELECT f.zone_head rh, f.zonal_manager zm, f.zonal_incharge zi,
      ROUND(SUM(f.sum_of_survey_area), 2) area_ha,
      ROUND(SUM(COALESCE(f.target_estimated_cane_availbility, 0)), 0) target_qtl,
      ROUND(COALESCE(SUM(s.sup_qtl), 0), 0) supply_qtl
    FROM purchy_field_staff f
    LEFT JOIN (
      SELECT villagecode, SUM(netwt) sup_qtl
      FROM purchy_supply WHERE purchasedate BETWEEN ? AND ?
      GROUP BY villagecode
    ) s ON s.villagecode = f.village_code
    GROUP BY f.zone_head, f.zonal_manager, f.zonal_incharge
    ORDER BY f.zone_head, f.zonal_manager, supply_qtl DESC
  `, [w.tdStart, w.tdEnd]);

  // Slide 15: Centre Indent Maturity Top 10 & Bottom 10
  const [centreMaturity] = await pool.query(`
    SELECT i.center_name, ROUND(SUM(i.indent_qty), 0) indent_qtl,
      ROUND(COALESCE(p.pur_qtl, 0), 0) purchase_qtl,
      ROUND(COALESCE(p.pur_qtl, 0) / NULLIF(SUM(i.indent_qty), 0) * 100, 2) maturity_pct
    FROM centre_indent_data i
    LEFT JOIN (
      SELECT center_name, SUM(purchase_qty) pur_qtl
      FROM centre_purchase_data WHERE purchase_date BETWEEN ? AND ?
      GROUP BY center_name
    ) p ON UPPER(TRIM(p.center_name)) = UPPER(TRIM(i.center_name))
    WHERE i.indent_date BETWEEN ? AND ?
    GROUP BY i.center_name, p.pur_qtl
    HAVING indent_qtl > 0
    ORDER BY maturity_pct ASC
  `, [w.cwStart, w.cwEnd, w.cwStart, w.cwEnd]);

  // Slide 42: Mill Stoppages
  const [millStoppages] = await pool.query(`
    SELECT \`Date\` d, start_time, end_time, section, machinery, remarks,
      ROUND(TIMESTAMPDIFF(MINUTE, start_time, end_time)/60.0, 2) hrs
    FROM mill_stoppages WHERE \`Date\` BETWEEN ? AND ? ORDER BY \`Date\`, start_time
  `, [w.cwStart, w.cwEnd]);

  // Slide 50, 51, 53: Lab Logbooks
  const [[opsCW]] = await pool.query(`
    SELECT ROUND(SUM(qty_dsl),0) dsl, ROUND(SUM(qty_dsm),0) dsm, ROUND(SUM(qty_dss),0) dss,
      ROUND(SUM(qty_rsl),0) rsl, ROUND(SUM(qty_rsm),0) rsm, ROUND(SUM(qty_rss),0) rss,
      ROUND(SUM(qty_p20+qty_p30+qty_p40),0) pharma
    FROM ops_logbook WHERE \`Date\` BETWEEN ? AND ?
  `, [w.cwStart, w.cwEnd]);

  const saQuery = async (s, e) => {
    const [[r]] = await pool.query(`
      SELECT ROUND(AVG(col_DSM),0) dsm, ROUND(AVG(col_DSS),0) dss,
        ROUND(AVG(col_RSL),0) rsl, ROUND(AVG(col_RSM),0) rsm, ROUND(AVG(col_RSS),0) rss,
        ROUND(AVG(col_Pharma20),0) p20, ROUND(AVG(col_Pharma30),0) p30, ROUND(AVG(col_Pharma40),0) p40
      FROM sa_logbook WHERE \`Date\` BETWEEN ? AND ?
    `, [s, e]);
    return r || {};
  };
  const [saCW, saLW, saTD, saLYCW, saLYTD] = await Promise.all([
    saQuery(w.cwStart, w.cwEnd), saQuery(w.lwStart, w.lwEnd), saQuery(w.tdStart, w.tdEnd),
    saQuery(w.lyCwStart, w.lyCwEnd), saQuery(w.lyTdStart, w.lyTdEnd),
  ]);

  const [[dsLabCW]] = await pool.query('SELECT ROUND(AVG(FMol_Purity),2) cmol_pur FROM ds_logbook WHERE `Date` BETWEEN ? AND ?', [w.cwStart, w.cwEnd]);
  const [[rsLabCW]] = await pool.query('SELECT ROUND(AVG(FMol_Purity),2) cmol_pur FROM rs_logbook WHERE `Date` BETWEEN ? AND ?', [w.cwStart, w.cwEnd]);

  // Slide 65: Power Stoppages + Slide 70: Power Daily 7d
  const [phStopCW] = await pool.query(`
    SELECT \`Date\` d, section, category, remarks, TIMESTAMPDIFF(MINUTE, start_time, end_Time) mins
    FROM ph_stoppage WHERE \`Date\` BETWEEN ? AND ? ORDER BY \`Date\`, start_time
  `, [w.cwStart, w.cwEnd]);

  const [phDailyCW] = await pool.query(`
    SELECT DATE(p.\`Date\`) d, p.Crush crush_qtl, ROUND(p.PowerGen30/24000.0, 2) mw30,
      ROUND(s.SteamGen150/24.0, 1) stm150_tph, dmr.\`BAGASSE MOISTURE\` bag_moist
    FROM ph_power p
    LEFT JOIN ph_steam s ON DATE(s.\`Date\`) = DATE(p.\`Date\`)
    LEFT JOIN dmr_daily dmr ON dmr.\`Date\` = DATE(p.\`Date\`)
    WHERE DATE(p.\`Date\`) BETWEEN ? AND ? ORDER BY d
  `, [w.cwStart, w.cwEnd]);

  const [[constants]] = await pool.query('SELECT * FROM season_bi_constants ORDER BY updated_at DESC LIMIT 1');

  // Slide 2: Current Month (MTD), Last Month, YTD (Apr-01..last month end)
  const curMonthStart = `${w.cwEnd.slice(0, 7)}-01`;
  const lmEnd = addDays(curMonthStart, -1);
  const lmStart = `${lmEnd.slice(0, 7)}-01`;
  const fyYear = Number(w.cwEnd.slice(0, 4)) - (Number(w.cwEnd.slice(5, 7)) < 4 ? 1 : 0);
  const fyStart = `${fyYear}-04-01`;

  const [dmrMTD, dmrLM, dmrYTD, pwrMTD, pwrLM, pwrYTD, dstMTD, dstLM, dstYTD] = await Promise.all([
    aggDmr(curMonthStart, w.cwEnd),
    aggDmr(lmStart, lmEnd),
    aggDmr(fyStart, lmEnd),
    aggPower(curMonthStart, w.cwEnd),
    aggPower(lmStart, lmEnd),
    aggPower(fyStart, lmEnd),
    aggDistillery(curMonthStart, w.cwEnd),
    aggDistillery(lmStart, lmEnd),
    aggDistillery(fyStart, lmEnd),
  ]);

  // Slide 10/11/12/19: Cane TD & LW aggregates + 3-week centre-to-crush stages
  const [[caneAgg]] = await pool.query(`
    SELECT
      (SELECT ROUND(SUM(indent_qty)/100000, 2) FROM centre_indent_data WHERE indent_date BETWEEN ? AND ?) ind_lw_lq,
      (SELECT ROUND(SUM(indent_qty)/100000, 2) FROM centre_indent_data WHERE indent_date BETWEEN ? AND ?) ind_td_lq,
      (SELECT ROUND(SUM(purchase_qty)/100000, 2) FROM centre_purchase_data WHERE purchase_date BETWEEN ? AND ?) pur_cw_lq,
      (SELECT ROUND(SUM(purchase_qty)/100000, 2) FROM centre_purchase_data WHERE purchase_date BETWEEN ? AND ?) pur_lw_lq,
      (SELECT ROUND(SUM(purchase_qty)/100000, 2) FROM centre_purchase_data WHERE purchase_date BETWEEN ? AND ?) pur_td_lq,
      (SELECT ROUND(SUM(netwt)/100000, 2) FROM purchy_supply WHERE purchasedate BETWEEN ? AND ?) sup_td_lq,
      (SELECT ROUND(SUM(CASE WHEN NOT (purchsecentrename LIKE '%GATE%' OR purchsecentre IN ('0000','0')) THEN netwt ELSE 0 END)/NULLIF(SUM(netwt),0)*100, 0) FROM purchy_supply WHERE purchasedate BETWEEN ? AND ?) cnt_pct_cw,
      (SELECT ROUND(SUM(CASE WHEN NOT (purchsecentrename LIKE '%GATE%' OR purchsecentre IN ('0000','0')) THEN netwt ELSE 0 END)/NULLIF(SUM(netwt),0)*100, 0) FROM purchy_supply WHERE purchasedate BETWEEN ? AND ?) cnt_pct_lw,
      (SELECT ROUND(AVG(CASE WHEN yard_holding_time BETWEEN 0 AND 24 THEN yard_holding_time END), 2) FROM g_ctc WHERE m_date BETWEEN ? AND ?) gate_wait_lw,
      (SELECT ROUND(AVG(CASE WHEN yard_holding_time BETWEEN 0 AND 24 THEN yard_holding_time END), 2) FROM g_ctc WHERE m_date BETWEEN ? AND ?) gate_wait_td,
      (SELECT ROUND(AVG(CASE WHEN yard_waiting_time BETWEEN 0 AND 24 THEN yard_waiting_time END), 2) FROM cnt_performance WHERE report_date BETWEEN ? AND ?) cnt_wait_lw,
      (SELECT ROUND(AVG(CASE WHEN yard_waiting_time BETWEEN 0 AND 24 THEN yard_waiting_time END), 2) FROM cnt_performance WHERE report_date BETWEEN ? AND ?) cnt_wait_td,
      (SELECT ROUND(AVG(CASE WHEN holding_time_center BETWEEN 0 AND 24 THEN holding_time_center END), 2) FROM cnt_performance WHERE report_date BETWEEN ? AND ?) cnt_hold_lw,
      (SELECT ROUND(AVG(CASE WHEN holding_time_center BETWEEN 0 AND 24 THEN holding_time_center END), 2) FROM cnt_performance WHERE report_date BETWEEN ? AND ?) cnt_hold_td
  `, [
    w.lwStart, w.lwEnd, w.tdStart, w.tdEnd,
    w.cwStart, w.cwEnd, w.lwStart, w.lwEnd, w.tdStart, w.tdEnd,
    w.tdStart, w.tdEnd, w.cwStart, w.cwEnd, w.lwStart, w.lwEnd,
    w.lwStart, `${w.lwEnd} 23:59:59`, w.tdStart, `${w.tdEnd} 23:59:59`,
    w.lwStart, w.lwEnd, w.tdStart, w.tdEnd, w.lwStart, w.lwEnd, w.tdStart, w.tdEnd,
  ]);

  const w2Start = addDays(w.lwStart, -7);
  const w2End = addDays(w.lwEnd, -7);
  const cntStages = await Promise.all([
    [w2Start, w2End], [w.lwStart, w.lwEnd], [w.cwStart, w.cwEnd],
  ].map(async ([s, e]) => {
    const [[r]] = await pool.query(`
      SELECT ROUND(AVG(CASE WHEN holding_time_center BETWEEN 0 AND 24 THEN holding_time_center END), 2) hold_h,
        ROUND(AVG(CASE WHEN truck_transit_time BETWEEN 0 AND 24 THEN truck_transit_time END), 2) transit_h,
        ROUND(AVG(CASE WHEN yard_waiting_time BETWEEN 0 AND 24 THEN yard_waiting_time END), 2) yard_h,
        ROUND(AVG(CASE WHEN unloading_time BETWEEN 0 AND 24 THEN unloading_time END), 2) unload_h
      FROM cnt_performance WHERE report_date BETWEEN ? AND ?
    `, [s, e]);
    return { label: `${s.slice(5)}..${e.slice(5)}`, ...(r || {}) };
  }));

  // Slide 16 & 35-37 & 54-55: LY & LY-2 daily recovery + monthly Nov comparisons
  const [dmrLyDailySeason] = await pool.query(`
    SELECT \`Date\` d, \`Crop Day\` crop_day, \`RECOVERY [DS] %\` rec_ds, (\`CANE CRUSHED [DS]\`+\`CANE CRUSHED [REF]\`) crush_qtl
    FROM dmr_daily WHERE \`Date\` BETWEEN ? AND ? ORDER BY \`Date\`
  `, [w.lyTdStart, w.lyTdEnd]);

  const [dmrLy2DailySeason] = await pool.query(`
    SELECT \`Date\` d, \`Crop Day\` crop_day, \`RECOVERY [DS] %\` rec_ds
    FROM dmr_daily WHERE \`Date\` BETWEEN ? AND ? ORDER BY \`Date\`
  `, [w.ly2TdStart, shiftYear(w.cwEnd, -2)]);

  // Mill stoppage hours across CW, LW, TD, LY_TD
  const stopSum = async (s, e) => {
    const [[r]] = await pool.query('SELECT ROUND(SUM(TIMESTAMPDIFF(MINUTE, start_time, end_time))/60.0, 2) hrs FROM mill_stoppages WHERE `Date` BETWEEN ? AND ?', [s, e]);
    return Number(r?.hrs || 0);
  };
  const [millStopHrsCW, millStopHrsLW, millStopHrsTD, millStopHrsLYTD] = await Promise.all([
    stopSum(w.cwStart, w.cwEnd), stopSum(w.lwStart, w.lwEnd), stopSum(w.tdStart, w.tdEnd), stopSum(w.lyTdStart, w.lyTdEnd),
  ]);

  // Power Plant availability TD + 3-season APC (Slide 65 & 73)
  const [phStopTD] = await pool.query(`
    SELECT section, SUM(TIMESTAMPDIFF(MINUTE, start_time, end_Time)) mins
    FROM ph_stoppage WHERE \`Date\` BETWEEN ? AND ? GROUP BY section
  `, [w.tdStart, w.tdEnd]);

  const [apcSeasons] = await pool.query(`
    SELECT s.season_label,
      COUNT(DISTINCT DATE(p.\`Date\`)) days,
      ROUND(SUM(p.PowerGen30+p.PowerGen3Old+p.PowerGen3New+p.PowerGen4MW - (p.ExportGrid30+p.ExportGrid3Old+p.ExportGrid3New+p.ExportGrid4+p.ExportSug30+p.ExportSug3Old+p.ExportSug3New+p.ExportSug4+p.ExportDist30))/NULLIF(COUNT(DISTINCT DATE(p.\`Date\`)),0), 0) apc_kwh_day,
      ROUND(SUM(p.PowerGen30+p.PowerGen3Old+p.PowerGen3New+p.PowerGen4MW - (p.ExportGrid30+p.ExportGrid3Old+p.ExportGrid3New+p.ExportGrid4+p.ExportSug30+p.ExportSug3Old+p.ExportSug3New+p.ExportSug4+p.ExportDist30))/NULLIF(SUM(p.PowerGen30+p.PowerGen3Old+p.PowerGen3New+p.PowerGen4MW),0)*100, 2) apc_pct
    FROM season_mapping s
    JOIN ph_power p ON DATE(p.\`Date\`) BETWEEN s.start_date AND LEAST(s.end_date, ?)
    WHERE s.start_date >= '2024-01-01'
    GROUP BY s.season_label, s.start_date ORDER BY s.start_date
  `, [w.cwEnd]);

  // Lab LW & TD C-Mol purity
  const [[dsLabLW]] = await pool.query('SELECT ROUND(AVG(FMol_Purity),2) cmol_pur FROM ds_logbook WHERE `Date` BETWEEN ? AND ?', [w.lwStart, w.lwEnd]);
  const [[dsLabTD]] = await pool.query('SELECT ROUND(AVG(FMol_Purity),2) cmol_pur FROM ds_logbook WHERE `Date` BETWEEN ? AND ?', [w.tdStart, w.tdEnd]);
  const [[rsLabLW]] = await pool.query('SELECT ROUND(AVG(FMol_Purity),2) cmol_pur FROM rs_logbook WHERE `Date` BETWEEN ? AND ?', [w.lwStart, w.lwEnd]);
  const [[rsLabTD]] = await pool.query('SELECT ROUND(AVG(FMol_Purity),2) cmol_pur FROM rs_logbook WHERE `Date` BETWEEN ? AND ?', [w.tdStart, w.tdEnd]);

  // EHS: Auto-pull Toolbox Talks (Slides 86-87) & Near-Misses (Slides 88-89) for the selected week
  const [ehsTbtCW] = await pool.query(`
    SELECT \`Date\` d, Shift, topic_discussed, no_of_attendees, attendance_sheet_photo, session_photo, session_photo_2
    FROM ehs_toolbox_talk WHERE \`Date\` BETWEEN ? AND ? ORDER BY \`Date\`, id
  `, [w.cwStart, w.cwEnd]);

  const [ehsNearMissCW] = await pool.query(`
    SELECT \`Date\` d, incident_category, location, description, hazard_identified, treatment_given
    FROM ehs_near_miss WHERE \`Date\` BETWEEN ? AND ? ORDER BY \`Date\`, id
  `, [w.cwStart, w.cwEnd]);

  // Completeness check for UI pre-flight
  const completeness = {
    dmrDays: Number(dmrCW.days || 0),
    powerDays: Number(pwrCW.p.days || 0),
    steamDays: Number(pwrCW.st.days || 0),
    distilleryDays: Number(dstCW.days || 0),
    saLabDays: saCW.dsm != null ? 1 : 0,
    manualInputsSaved: Boolean(manual.updatedAt),
  };

  return {
    windows: w,
    constants: constants || { power_tariff_rate: 4.62 },
    completeness,
    dmr: {
      cw: dmrCW, lw: dmrLW, td: dmrTD, lyCw: dmrLYCW, lyTd: dmrLYTD,
      mtd: dmrMTD, lm: dmrLM, ytd: dmrYTD,
      dailySeason: dmrDailySeason, dailyLY14: dmrDailyLY14,
      lyDailySeason: dmrLyDailySeason, ly2DailySeason: dmrLy2DailySeason,
    },
    cane: {
      indentDaily14, supplyDaily14, gateWaitDaily14, cntWaitDaily14, gateModeCW, brixCW,
      societyTable, ziTable, centreMaturity, agg: caneAgg || {}, cntStages,
    },
    lab: {
      opsCW: opsCW || {},
      sa: { cw: saCW, lw: saLW, td: saTD, lyCw: saLYCW, lyTd: saLYTD },
      dsLabCW: dsLabCW || {}, dsLabLW: dsLabLW || {}, dsLabTD: dsLabTD || {},
      rsLabCW: rsLabCW || {}, rsLabLW: rsLabLW || {}, rsLabTD: rsLabTD || {},
    },
    mill: { stoppages: millStoppages, hrsCW: millStopHrsCW, hrsLW: millStopHrsLW, hrsTD: millStopHrsTD, hrsLYTD: millStopHrsLYTD },
    power: {
      cw: pwrCW, lw: pwrLW, td: pwrTD, lyTd: pwrLYTD,
      mtd: pwrMTD, lm: pwrLM, ytd: pwrYTD,
      stoppagesCW: phStopCW, stoppagesTD: phStopTD, dailyCW: phDailyCW, apcSeasons,
    },
    distillery: {
      cw: dstCW, lw: dstLW, td: dstTD, lyCw: dstLYCW, lyTd: dstLYTD,
      mtd: dstMTD, lm: dstLM, ytd: dstYTD,
    },
    ehs: { tbt: ehsTbtCW, nearMiss: ehsNearMissCW },
    manual: manual.data,
  };
}

module.exports = {
  ensureMondayReviewSchema,
  getManualInputs,
  saveManualInputs,
  buildMondayReviewPayload,
  num,
};

