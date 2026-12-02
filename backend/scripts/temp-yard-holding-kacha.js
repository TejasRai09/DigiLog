/**
 * Temporary: farmer yard holding by mode using KACHATOKENDATETIME → Grossdatetime
 * (compare side-by-side with Tokendatetime → Grossdatetime).
 *
 * Usage: node scripts/temp-yard-holding-kacha.js [from] [to]
 */
const { pool } = require('../config/mysql');

const GATE =
  "sup_mod IN ('18 QCART','36 QTROLLY','45 QTROLLY','63 QTROLLY','99 QTROLLY','99 QTRUCK') AND v_code IS NOT NULL";

const tokenHrs = 'TIMESTAMPDIFF(MINUTE, token_datetime, gross_datetime) / 60.0';
const kachaHrs = 'TIMESTAMPDIFF(MINUTE, kacha_token_datetime, gross_datetime) / 60.0';
const tokenOk = `token_datetime IS NOT NULL AND gross_datetime IS NOT NULL AND ${tokenHrs} >= 0`;
const kachaOk = `kacha_token_datetime IS NOT NULL AND gross_datetime IS NOT NULL AND ${kachaHrs} >= 0`;

async function main() {
  const [[rng]] = await pool.query(
    `SELECT DATE_FORMAT(MIN(m_date), '%Y-%m-%d') AS mn,
            DATE_FORMAT(MAX(m_date), '%Y-%m-%d') AS mx
     FROM g_ctc WHERE m_date IS NOT NULL`,
  );
  const [[cur]] = await pool.query(
    `SELECT season_label,
            DATE_FORMAT(start_date, '%Y-%m-%d') AS s,
            DATE_FORMAT(end_date, '%Y-%m-%d') AS e
     FROM season_mapping
     ORDER BY start_date DESC
     LIMIT 1`,
  );

  const from = process.argv[2] || cur.s;
  const to = process.argv[3] || rng.mx;

  const [rows] = await pool.query(
    `SELECT IFNULL(sup_mod, 'Unknown') AS mode,
      COUNT(purchyno) AS vehicles,
      ROUND(SUM(purchase_qtl), 1) AS cane_qtl,
      ROUND(AVG(CASE WHEN ${tokenOk} THEN ${tokenHrs} END), 2) AS avg_token_to_gross_hrs,
      ROUND(MIN(CASE WHEN ${tokenOk} THEN ${tokenHrs} END), 2) AS min_token_to_gross_hrs,
      ROUND(MAX(CASE WHEN ${tokenOk} THEN ${tokenHrs} END), 2) AS max_token_to_gross_hrs,
      SUM(CASE WHEN ${tokenOk} AND ${tokenHrs} > 8 THEN 1 ELSE 0 END) AS over8_token,
      SUM(CASE WHEN ${tokenOk} THEN 1 ELSE 0 END) AS rows_with_token,
      ROUND(AVG(CASE WHEN ${kachaOk} THEN ${kachaHrs} END), 2) AS avg_kacha_to_gross_hrs,
      ROUND(MIN(CASE WHEN ${kachaOk} THEN ${kachaHrs} END), 2) AS min_kacha_to_gross_hrs,
      ROUND(MAX(CASE WHEN ${kachaOk} THEN ${kachaHrs} END), 2) AS max_kacha_to_gross_hrs,
      SUM(CASE WHEN ${kachaOk} AND ${kachaHrs} > 8 THEN 1 ELSE 0 END) AS over8_kacha,
      SUM(CASE WHEN ${kachaOk} THEN 1 ELSE 0 END) AS rows_with_kacha
    FROM g_ctc
    WHERE m_date >= ? AND m_date <= ? AND ${GATE}
    GROUP BY sup_mod
    ORDER BY FIELD(sup_mod,
      '18 QCART','36 QTROLLY','45 QTROLLY','63 QTROLLY','99 QTROLLY','99 QTRUCK'),
      vehicles DESC`,
    [from, to],
  );

  const [[tot]] = await pool.query(
    `SELECT COUNT(purchyno) AS vehicles,
      ROUND(SUM(purchase_qtl), 1) AS cane_qtl,
      ROUND(AVG(CASE WHEN ${tokenOk} THEN ${tokenHrs} END), 2) AS avg_token_to_gross_hrs,
      ROUND(AVG(CASE WHEN ${kachaOk} THEN ${kachaHrs} END), 2) AS avg_kacha_to_gross_hrs,
      ROUND(MIN(CASE WHEN ${kachaOk} THEN ${kachaHrs} END), 2) AS min_kacha_to_gross_hrs,
      ROUND(MAX(CASE WHEN ${kachaOk} THEN ${kachaHrs} END), 2) AS max_kacha_to_gross_hrs,
      SUM(CASE WHEN ${kachaOk} AND ${kachaHrs} > 8 THEN 1 ELSE 0 END) AS over8_kacha,
      SUM(CASE WHEN ${tokenOk} AND ${tokenHrs} > 8 THEN 1 ELSE 0 END) AS over8_token
    FROM g_ctc
    WHERE m_date >= ? AND m_date <= ? AND ${GATE}`,
    [from, to],
  );

  console.log(
    JSON.stringify(
      {
        note: 'Temporary Yard Holding (farmer / gate). Proposed = KACHATOKENDATETIME → Grossdatetime. Current app = Tokendatetime → Grossdatetime.',
        window: { from, to, season: cur.season_label },
        modes: rows,
        total: tot,
      },
      null,
      2,
    ),
  );
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
