const { pool: mysqlPool } = require('../config/mysql');

const VALID_MODE = `sup_mod IN ('18 QCART','36 QTROLLY','45 QTROLLY','63 QTROLLY','99 QTROLLY','99 QTRUCK')`;
const GATE = `${VALID_MODE} AND v_code IS NOT NULL`;
const CENTER = `center IS NOT NULL AND center != ''`;

const GATE_OVERRUN = `CASE
  WHEN sup_mod = '18 QCART' THEN 18 WHEN sup_mod = '36 QTROLLY' THEN 36
  WHEN sup_mod = '45 QTROLLY' THEN 45 WHEN sup_mod = '63 QTROLLY' THEN 63
  WHEN sup_mod IN ('99 QTROLLY','99 QTRUCK') THEN 99 ELSE NULL END`;

const CNT_OVERRUN = `CASE
  WHEN transport_mode = '18 QCART' THEN 18 WHEN transport_mode = '36 QTROLLY' THEN 36
  WHEN transport_mode = '45 QTROLLY' THEN 45 WHEN transport_mode = '63 QTROLLY' THEN 63
  ELSE NULL END`;

/** In-memory cache: identical filter+tab responses reuse for CACHE_TTL_MS */
const CACHE_TTL_MS = 120_000;
const cache = new Map();
const filterCache = new Map();
const FILTER_TTL_MS = 300_000;
const DATE_RANGE_TTL_MS = 300_000;
let dateRangeCache = null;

function toYmd(v) {
  if (!v) return null;
  if (typeof v === 'string') return v.slice(0, 10);
  if (v instanceof Date && !isNaN(v)) {
    const y = v.getFullYear();
    const m = String(v.getMonth() + 1).padStart(2, '0');
    const d = String(v.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return String(v).slice(0, 10);
}

/** Overall min/max dates present in cane tables (independent of current filters). */
async function getGlobalDateRange() {
  if (dateRangeCache && Date.now() - dateRangeCache.at < DATE_RANGE_TTL_MS) {
    return dateRangeCache.data;
  }
  const [[gate], [cnt]] = await Promise.all([
    mysqlPool.execute(
      `SELECT DATE_FORMAT(MIN(m_date), '%Y-%m-%d') AS minDate,
              DATE_FORMAT(MAX(m_date), '%Y-%m-%d') AS maxDate
       FROM g_ctc WHERE m_date IS NOT NULL`
    ),
    mysqlPool.execute(
      `SELECT DATE_FORMAT(MIN(report_date), '%Y-%m-%d') AS minDate,
              DATE_FORMAT(MAX(report_date), '%Y-%m-%d') AS maxDate
       FROM cnt_performance WHERE report_date IS NOT NULL`
    ),
  ]);
  const g = (gate && gate[0]) || {};
  const c = (cnt && cnt[0]) || {};
  const mins = [g.minDate, c.minDate].filter(Boolean).map(toYmd).filter(Boolean).sort();
  const maxs = [g.maxDate, c.maxDate].filter(Boolean).map(toYmd).filter(Boolean).sort();
  const minDate = mins[0] || null;
  const maxDate = maxs.length ? maxs[maxs.length - 1] : null;
  const data = {
    minDate,
    maxDate,
    effectiveFrom: minDate,
    effectiveTo: maxDate,
  };
  dateRangeCache = { at: Date.now(), data };
  return data;
}

function norm(v) {
  if (v == null || v === '' || v === 'All' || v === 'all') return null;
  return String(v);
}

function gateWhere(filters) {
  const parts = [`m_date >= ?`, `m_date <= ?`, GATE];
  const params = [filters.fromDate, filters.toDate];
  if (filters.mode) {
    if (filters.mode === '99 QTROLLY' || filters.mode === '99 QTRUCK') {
      parts.push(`sup_mod IN ('99 QTROLLY','99 QTRUCK')`);
    } else {
      parts.push(`sup_mod = ?`);
      params.push(filters.mode);
    }
  }
  return { sql: parts.join(' AND '), params };
}

function cntWhere(filters, { requireCenter = true } = {}) {
  const parts = [`report_date >= ?`, `report_date <= ?`];
  const params = [filters.fromDate, filters.toDate];
  if (requireCenter) parts.push(CENTER);
  if (filters.mode) {
    if (filters.mode === '99 QTROLLY' || filters.mode === '99 QTRUCK') {
      parts.push(`transport_mode IN ('99 QTROLLY','99 QTRUCK')`);
    } else {
      parts.push(`transport_mode = ?`);
      params.push(filters.mode);
    }
  }
  if (filters.center) {
    parts.push(`center = ?`);
    params.push(filters.center);
  }
  if (filters.challan) {
    parts.push(`challan_no = ?`);
    params.push(filters.challan);
  }
  return { sql: parts.join(' AND '), params };
}

/** Base query packs required by dashboard cards, KPI strips & sidebars across all tabs */
const BASE_PACKS = ['filters', 'kpis', 'procFlow', 'gateYard', 'gateMill', 'gateSidebar', 'centerSidebar'];

/** Which query packs each DigiLog tab needs */
const TAB_PACKS = {
  procurement: [...BASE_PACKS],
  gate: [...BASE_PACKS, 'gateCharts', 'gate2Charts'],
  // Legacy tab ids still used by season Excel export sheets.
  gate1: [...BASE_PACKS, 'gateCharts'],
  gate2: [...BASE_PACKS, 'gate2Charts'],
  'center-purchase': [...BASE_PACKS, 'centerPurchase'],
  'vehicle-handling': [...BASE_PACKS, 'vehicleHandling'],
  'vehicle-holding': [...BASE_PACKS, 'vehicleHolding'],
  'vehicle-holding2': [...BASE_PACKS, 'holdingByCenter'],
  'truck-transit': [...BASE_PACKS, 'transit'],
  'truck-holding': [...BASE_PACKS, 'truckHold'],
  database: [...BASE_PACKS, 'dbRows'],
};

function packsForTab(tab) {
  if (!tab || tab === 'all') {
    return [
      'filters', 'kpis', 'procFlow', 'gateYard', 'gateMill', 'gateSidebar', 'gateCharts', 'gate2Charts',
      'centerSidebar', 'centerPurchase', 'vehicleHandling', 'vehicleHolding',
      'holdingByCenter', 'transit', 'truckHold', 'dbRows',
    ];
  }
  return TAB_PACKS[tab] || TAB_PACKS.procurement;
}

async function runPack(name, ctx) {
  const { g, c, cAll, dateOnlyGate, dateOnlyCnt } = ctx;
  switch (name) {
    case 'filters': {
      const fKey = `${dateOnlyGate.params.join('|')}`;
      const fHit = filterCache.get(fKey);
      if (fHit && Date.now() - fHit.at < FILTER_TTL_MS) {
        return { filterOptions: fHit.data };
      }
      const [[modes], [centers]] = await Promise.all([
        mysqlPool.execute(
          `SELECT DISTINCT IFNULL(sup_mod,'Unknown') as mode FROM g_ctc WHERE ${dateOnlyGate.sql} ORDER BY mode`,
          dateOnlyGate.params
        ),
        mysqlPool.execute(
          `SELECT DISTINCT center FROM cnt_performance
           WHERE ${dateOnlyCnt.sql} AND center IS NOT NULL AND center != ''
           ORDER BY center`,
          dateOnlyCnt.params
        ),
      ]);
      const filterOptions = {
        modes: (modes || []).map((r) => r.mode).filter(Boolean),
        centers: (centers || []).map((r) => r.center).filter(Boolean),
      };
      filterCache.set(fKey, { at: Date.now(), data: filterOptions });
      return { filterOptions };
    }
    case 'kpis': {
      const [centerRes, gateRes] = await Promise.all([
        mysqlPool.execute(
          `SELECT
            COUNT(DISTINCT challan_no) as totalChallan,
            COUNT(DISTINCT CASE WHEN truck_yard_kaccha_token IS NOT NULL THEN challan_no END) as centerYardTrucks,
            IFNULL((
              SELECT SUM(challan_wait) FROM (
                SELECT AVG(CASE WHEN yard_waiting_time >= 0 THEN yard_waiting_time END) AS challan_wait
                FROM cnt_performance
                WHERE ${c.sql}
                  AND truck_yard_kaccha_token IS NOT NULL
                  AND challan_no IS NOT NULL
                GROUP BY challan_no
              ) yard_challans
            ), 0) as truckChallanWaitSum,
            IFNULL(AVG(unloading_time), 0) as dongaWait,
            IFNULL(AVG(truck_transit_time), 0) as truckTransit,
            IFNULL(AVG(mx.max_minutes / 60.0), 0) as truckHolding,
            IFNULL(AVG(holding_time_center), 0) as avgCenterWait,
            IFNULL(SUM(
              CASE
                WHEN vehicle_arrival_center IS NOT NULL
                  AND gate_weighment_time IS NOT NULL
                  AND cane_qty_qtls IS NOT NULL
                  AND TIMESTAMPDIFF(MINUTE, vehicle_arrival_center, gate_weighment_time) >= 0
                THEN (TIMESTAMPDIFF(MINUTE, vehicle_arrival_center, gate_weighment_time) / 60.0) * cane_qty_qtls
              END
            ), 0) as caneHoldSum,
            IFNULL(SUM(
              CASE
                WHEN vehicle_arrival_center IS NOT NULL
                  AND gate_weighment_time IS NOT NULL
                  AND cane_qty_qtls IS NOT NULL
                  AND TIMESTAMPDIFF(MINUTE, vehicle_arrival_center, gate_weighment_time) >= 0
                THEN cane_qty_qtls
              END
            ), 0) as caneHoldQty
          FROM cnt_performance
          LEFT JOIN (
            SELECT challan_no AS hold_challan_no,
                   challan_issue_time AS hold_issue_time,
                   MAX(truck_holding_time_center_minutes) AS max_minutes
            FROM cnt_performance
            WHERE challan_no IS NOT NULL
              AND truck_holding_time_center_minutes IS NOT NULL
            GROUP BY challan_no, challan_issue_time
          ) mx ON mx.hold_challan_no = cnt_performance.challan_no
              AND mx.hold_issue_time <=> cnt_performance.challan_issue_time
          WHERE ${c.sql}`,
          [...c.params, ...c.params]
        ),
        mysqlPool.execute(
          `SELECT
            IFNULL(SUM(
              CASE
                WHEN kacha_token_datetime IS NOT NULL
                  AND gross_datetime IS NOT NULL
                  AND TIMESTAMPDIFF(MINUTE, kacha_token_datetime, gross_datetime) >= 0
                THEN TIMESTAMPDIFF(MINUTE, kacha_token_datetime, gross_datetime) / 60.0
              END
            ), 0) as gateWaitSum,
            COUNT(
              CASE
                WHEN kacha_token_datetime IS NOT NULL
                  AND gross_datetime IS NOT NULL
                  AND TIMESTAMPDIFF(MINUTE, kacha_token_datetime, gross_datetime) >= 0
                THEN 1
              END
            ) as gateWaitRows,
            IFNULL(SUM(
              CASE
                WHEN kacha_token_datetime IS NOT NULL
                  AND gross_datetime IS NOT NULL
                  AND purchase_qtl IS NOT NULL
                  AND TIMESTAMPDIFF(MINUTE, kacha_token_datetime, gross_datetime) >= 0
                THEN (TIMESTAMPDIFF(MINUTE, kacha_token_datetime, gross_datetime) / 60.0) * purchase_qtl
              END
            ), 0) as gateCaneHoldSum,
            IFNULL(SUM(
              CASE
                WHEN kacha_token_datetime IS NOT NULL
                  AND gross_datetime IS NOT NULL
                  AND purchase_qtl IS NOT NULL
                  AND TIMESTAMPDIFF(MINUTE, kacha_token_datetime, gross_datetime) >= 0
                THEN purchase_qtl
              END
            ), 0) as gateCaneHoldQty
          FROM g_ctc
          WHERE ${g.sql}`,
          g.params
        ),
      ]);
      const r = centerRes[0][0] || {};
      const gate = gateRes[0][0] || {};
      // Weighted average. Farmers: one row each. Trucks: one weight per unique CHALLAN
      // that has a Katchha Token at the Yard. Each challan's wait is the average of its
      // non-negative Yard Waiting hours (Katchha Token at Yard → gross at the mill gate).
      const farmerCount = Number(gate.gateWaitRows || 0);
      const truckCount = Number(r.centerYardTrucks || 0);
      const waitRows = farmerCount + truckCount;
      const yardWaiting = waitRows
        ? (Number(gate.gateWaitSum || 0) + Number(r.truckChallanWaitSum || 0)) / waitRows
        : 0;
      const centerHoldQty = Number(r.caneHoldQty || 0);
      const gateHoldQty = Number(gate.gateCaneHoldQty || 0);
      const caneHoldQty = centerHoldQty + gateHoldQty;
      const caneHoldingCenter = centerHoldQty
        ? Number(r.caneHoldSum || 0) / centerHoldQty
        : 0;
      const caneHoldingGate = gateHoldQty
        ? Number(gate.gateCaneHoldSum || 0) / gateHoldQty
        : 0;
      const caneHolding = caneHoldQty
        ? (Number(r.caneHoldSum || 0) + Number(gate.gateCaneHoldSum || 0)) / caneHoldQty
        : 0;
      return {
        kpis: {
          totalChallan: r.totalChallan || 0,
          centerYardTrucks: Number(r.centerYardTrucks || 0),
          yardWaiting,
          waCane: Number(r.dongaWait || 0),
          truckTransit: Number(r.truckTransit || 0),
          truckHolding: Number(r.truckHolding || 0),
          caneHolding,
          caneHoldingCenter,
          caneHoldingGate,
          avgCenterWait: Number(r.avgCenterWait || 0),
        },
      };
    }
    case 'procFlow': {
      const [rows] = await mysqlPool.execute(
        `SELECT IFNULL(transport_mode,'Unknown') as mode, 1 as isCenter,
          COUNT(purchy_no) as trips, COUNT(DISTINCT challan_no) as challans,
          SUM(cane_qty_qtls) as cane,
          IFNULL(AVG(holding_time_center),0) as avgCenterWait,
          IFNULL(AVG(TIMESTAMPDIFF(MINUTE, vehicle_arrival_center, gross_weighment_centre) / 60.0), 0) as farmerVehicleHold,
          IFNULL(AVG(truck_transit_time),0) as avgTravelToYard,
          IFNULL(AVG(CASE WHEN yard_waiting_time >= 0 THEN yard_waiting_time END),0) as avgYardWait,
          IFNULL(MIN(CASE WHEN yard_waiting_time >= 0 THEN yard_waiting_time END),0) as minYardWait,
          IFNULL(MAX(CASE WHEN yard_waiting_time >= 0 THEN yard_waiting_time END),0) as maxYardWait,
          IFNULL(AVG(unloading_time),0) as avgDongaWait,
          0 as devGateYard, 0 as devCenterYard, 0 as devMill
        FROM cnt_performance WHERE ${c.sql}
        GROUP BY transport_mode`,
        c.params
      );
      return { procurementFlow: rows };
    }
    case 'gateYard': {
      // Yard Avg Time = KACHATOKENDATETIME → Grossdatetime (skip negative / reversed clocks)
      const yardHrs = `TIMESTAMPDIFF(MINUTE, kacha_token_datetime, gross_datetime) / 60.0`;
      const yardOk = `kacha_token_datetime IS NOT NULL AND gross_datetime IS NOT NULL AND ${yardHrs} >= 0`;
      const [rows] = await mysqlPool.execute(
        `SELECT IFNULL(sup_mod,'Unknown') as mode, COUNT(purchyno) as vehicles,
          SUM(purchase_qtl) as cane,
          IFNULL(AVG(CASE WHEN ${yardOk} THEN ${yardHrs} END), 0) as avgYardHrs,
          IFNULL(MIN(CASE WHEN ${yardOk} THEN ${yardHrs} END), 0) as minYardHrs,
          IFNULL(MAX(CASE WHEN ${yardOk} THEN ${yardHrs} END), 0) as maxYardHrs,
          SUM(CASE WHEN ${yardOk} AND ${yardHrs} > 8 THEN 1 ELSE 0 END) as devOver8H
        FROM g_ctc WHERE ${g.sql}
        GROUP BY sup_mod ORDER BY vehicles DESC`,
        g.params
      );
      return {
        gateYard: rows,
        vehiclesByMode: rows.map((r) => ({ mode: r.mode, vehicles: r.vehicles })),
      };
    }
    case 'gate2Charts': {
      // Yard holding trends for Gate 2 — same KACHATOKENDATETIME → Grossdatetime gap as the Yard table
      const yardHrs = `TIMESTAMPDIFF(MINUTE, kacha_token_datetime, gross_datetime) / 60.0`;
      const yardOk = `kacha_token_datetime IS NOT NULL AND gross_datetime IS NOT NULL AND ${yardHrs} >= 0`;
      const [[yardHoldingTrend], [yardExceedTrend]] = await Promise.all([
        mysqlPool.execute(
          `SELECT m_date as date, IFNULL(sup_mod,'Unknown') as mode,
            AVG(${yardHrs}) as holdingHrs
          FROM g_ctc WHERE m_date IS NOT NULL
            AND ${yardOk} AND ${g.sql}
          GROUP BY m_date, sup_mod ORDER BY date`,
          g.params
        ),
        mysqlPool.execute(
          `SELECT m_date as date, IFNULL(sup_mod,'Unknown') as mode,
            SUM(CASE WHEN ${yardHrs} > 8 THEN 1 ELSE 0 END) as exceedCount
          FROM g_ctc WHERE m_date IS NOT NULL AND ${yardOk} AND ${g.sql}
          GROUP BY m_date, sup_mod ORDER BY date`,
          g.params
        ),
      ]);
      return { yardHoldingTrend, yardExceedTrend };
    }
    case 'gateMill': {
      const [modeRes, overallRes] = await Promise.all([
        mysqlPool.execute(
          `SELECT IFNULL(sup_mod,'Unknown') as mode, COUNT(purchyno) as vehicles,
            AVG(unloading_time) as avgDongaHrs,
            SUM(CASE WHEN unloading_time > 0.5 THEN 1 ELSE 0 END) as devOver05H
          FROM g_ctc WHERE ${g.sql}
          GROUP BY sup_mod ORDER BY mode`,
          g.params
        ),
        mysqlPool.execute(
          `SELECT AVG(unloading_time) as gateDongaHrs
          FROM g_ctc WHERE ${g.sql}`,
          g.params
        ),
      ]);
      return {
        gateMill: modeRes[0],
        gateDongaHrs: Number(overallRes[0][0]?.gateDongaHrs || 0),
      };
    }
    case 'gateSidebar': {
      const [[sidebar], [overruns]] = await Promise.all([
        mysqlPool.execute(
          `SELECT SUM(purchase_qtl) as totalCanePurchased, COUNT(purchyno) as noOfPurchy,
            IFNULL(SUM(purchase_qtl)/NULLIF(COUNT(purchyno),0),0) as avgPurchySize
          FROM g_ctc WHERE ${g.sql}`,
          g.params
        ),
        mysqlPool.execute(
          `SELECT IFNULL(sup_mod,'Unknown') as mode,
            AVG(purchase_qtl) - ${GATE_OVERRUN} as avgOverrun
          FROM g_ctc WHERE purchase_qtl > 0 AND ${g.sql}
          GROUP BY sup_mod`,
          g.params
        ),
      ]);
      return {
        sidebar: {
          totalCanePurchased: Number(sidebar[0]?.totalCanePurchased || 0),
          noOfPurchy: sidebar[0]?.noOfPurchy || 0,
          avgPurchySize: Number(sidebar[0]?.avgPurchySize || 0),
        },
        overruns,
      };
    }
    case 'gateCharts': {
      const [[modeData], [trendData], [overrunTrend], [modeTrend]] = await Promise.all([
        mysqlPool.execute(
          `SELECT IFNULL(sup_mod,'Unknown') as mode, COUNT(purchyno) as purchy, SUM(purchase_qtl) as caneQty
          FROM g_ctc WHERE ${g.sql} GROUP BY sup_mod ORDER BY purchy DESC`,
          g.params
        ),
        mysqlPool.execute(
          `SELECT m_date as date, SUM(purchase_qtl) as qty
          FROM g_ctc WHERE m_date IS NOT NULL AND ${g.sql}
          GROUP BY m_date ORDER BY date`,
          g.params
        ),
        mysqlPool.execute(
          `SELECT m_date as date, IFNULL(sup_mod,'Unknown') as mode,
            AVG(purchase_qtl) - ${GATE_OVERRUN} as avgOverrun
          FROM g_ctc WHERE purchase_qtl > 0 AND ${g.sql}
          GROUP BY m_date, sup_mod ORDER BY date`,
          g.params
        ),
        mysqlPool.execute(
          `SELECT m_date as date, IFNULL(sup_mod,'Unknown') as mode, SUM(purchase_qtl) as qty
          FROM g_ctc WHERE m_date IS NOT NULL AND ${g.sql}
          GROUP BY m_date, sup_mod ORDER BY date`,
          g.params
        ),
      ]);
      // Gate 1 "No. of Vehicles" uses vehiclesByMode; previously only gateYard (Procurement) set it
      return {
        modeData,
        trendData,
        overrunTrend,
        modeTrend,
        vehiclesByMode: (modeData || []).map((r) => ({ mode: r.mode, vehicles: r.purchy })),
      };
    }
    case 'centerSidebar': {
      const [[sidebar], [overruns]] = await Promise.all([
        mysqlPool.execute(
          `SELECT
            SUM(cane_qty_qtls) as totalCanePurchased,
            COUNT(purchy_no) as noOfPurchy,
            IFNULL(SUM(cane_qty_qtls)/NULLIF(COUNT(purchy_no),0),0) as avgParchiSize,
            COUNT(DISTINCT challan_no) as trips
          FROM cnt_performance WHERE ${c.sql}`,
          c.params
        ),
        mysqlPool.execute(
          `SELECT IFNULL(transport_mode,'Unknown') as mode,
            AVG(cane_qty_qtls) - ${CNT_OVERRUN} as avgOverrun
          FROM cnt_performance
          WHERE cane_qty_qtls > 0 AND transport_mode IS NOT NULL AND ${c.sql}
          GROUP BY transport_mode`,
          c.params
        ),
      ]);
      return {
        centerSidebar: {
          totalCanePurchased: Number(sidebar[0]?.totalCanePurchased || 0),
          noOfPurchy: sidebar[0]?.noOfPurchy || 0,
          avgParchiSize: Number(sidebar[0]?.avgParchiSize || 0),
          trips: sidebar[0]?.trips || 0,
        },
        cntOverruns: overruns,
      };
    }
    case 'centerPurchase': {
      const [[topCenters], [bottomCenters], [centerPurchaseTrend], [centerModePie], [centerOverrunTrend]] =
        await Promise.all([
          mysqlPool.execute(
            `SELECT IFNULL(center,'Unknown') as c, COUNT(purchy_no) as trips, SUM(cane_qty_qtls) as cane,
              IFNULL(SUM(cane_qty_qtls)/NULLIF(COUNT(purchy_no),0),0) as avgParchi
            FROM cnt_performance WHERE ${c.sql}
            GROUP BY center ORDER BY cane DESC LIMIT 10`,
            c.params
          ),
          mysqlPool.execute(
            `SELECT IFNULL(center,'Unknown') as c, COUNT(purchy_no) as trips, SUM(cane_qty_qtls) as cane,
              IFNULL(SUM(cane_qty_qtls)/NULLIF(COUNT(purchy_no),0),0) as avgParchi
            FROM cnt_performance WHERE ${c.sql}
            GROUP BY center ORDER BY cane ASC LIMIT 10`,
            c.params
          ),
          mysqlPool.execute(
            `SELECT report_date as date, SUM(cane_qty_qtls) as qty
            FROM cnt_performance WHERE ${c.sql}
            GROUP BY report_date ORDER BY date`,
            c.params
          ),
          mysqlPool.execute(
            `SELECT IFNULL(transport_mode,'Unknown') as mode,
              COUNT(purchy_no) as purchy, SUM(cane_qty_qtls) as caneQty
            FROM cnt_performance WHERE ${c.sql}
            GROUP BY transport_mode`,
            c.params
          ),
          mysqlPool.execute(
            `SELECT report_date as date, IFNULL(transport_mode,'Unknown') as mode,
              AVG(cane_qty_qtls) - ${CNT_OVERRUN} as avgOverrun
            FROM cnt_performance
            WHERE cane_qty_qtls > 0 AND transport_mode IS NOT NULL AND ${c.sql}
            GROUP BY report_date, transport_mode ORDER BY date`,
            c.params
          ),
        ]);
      return { topCenters, bottomCenters, centerPurchaseTrend, centerModePie, centerOverrunTrend };
    }
    case 'vehicleHandling': {
      const [[centerSidebar], [centerVehiclesByMode], [vehicleHandlingTrend], [topCentersVehicles], [bottomCentersVehicles]] =
        await Promise.all([
          mysqlPool.execute(
            `SELECT COUNT(purchy_no) as noOfPurchy FROM cnt_performance WHERE ${c.sql}`,
            c.params
          ),
          mysqlPool.execute(
            `SELECT IFNULL(transport_mode,'Unknown') as mode, COUNT(purchy_no) as vehicles
            FROM cnt_performance WHERE ${c.sql}
            GROUP BY transport_mode ORDER BY vehicles DESC`,
            c.params
          ),
          mysqlPool.execute(
            `SELECT report_date as date, IFNULL(transport_mode,'Unknown') as mode,
              COUNT(purchy_no) as vehicles
            FROM cnt_performance WHERE ${c.sql}
            GROUP BY report_date, transport_mode ORDER BY date`,
            c.params
          ),
          mysqlPool.execute(
            `SELECT IFNULL(center,'Unknown') as c,
              SUM(CASE WHEN transport_mode LIKE '18%' THEN 1 ELSE 0 END) as m18,
              SUM(CASE WHEN transport_mode LIKE '36%' THEN 1 ELSE 0 END) as m36,
              SUM(CASE WHEN transport_mode LIKE '45%' THEN 1 ELSE 0 END) as m45,
              SUM(CASE WHEN transport_mode LIKE '63%' THEN 1 ELSE 0 END) as m63,
              COUNT(purchy_no) as total
            FROM cnt_performance WHERE ${c.sql}
            GROUP BY center ORDER BY total DESC LIMIT 10`,
            c.params
          ),
          mysqlPool.execute(
            `SELECT IFNULL(center,'Unknown') as c,
              SUM(CASE WHEN transport_mode LIKE '18%' THEN 1 ELSE 0 END) as m18,
              SUM(CASE WHEN transport_mode LIKE '36%' THEN 1 ELSE 0 END) as m36,
              SUM(CASE WHEN transport_mode LIKE '45%' THEN 1 ELSE 0 END) as m45,
              SUM(CASE WHEN transport_mode LIKE '63%' THEN 1 ELSE 0 END) as m63,
              COUNT(purchy_no) as total
            FROM cnt_performance WHERE ${c.sql}
            GROUP BY center ORDER BY total ASC LIMIT 10`,
            c.params
          ),
        ]);
      return {
        centerSidebar: {
          noOfPurchy: centerSidebar[0]?.noOfPurchy || 0,
          totalCanePurchased: 0,
          avgParchiSize: 0,
          trips: 0,
        },
        centerVehiclesByMode,
        vehicleHandlingTrend,
        topCentersVehicles,
        bottomCentersVehicles,
      };
    }
    case 'vehicleHolding': {
      // Same clock as Procurement center table (farmerVehicleHold):
      // Katchha Token at Center → Gross Weighment at Center. Purchy-level AVG
      // per mode (and overall KPI is trip-weighted — not AVG of mode/center AVGs).
      const holdHrs = `TIMESTAMPDIFF(MINUTE, vehicle_arrival_center, gross_weighment_centre) / 60.0`;
      const holdOk = `vehicle_arrival_center IS NOT NULL
        AND gross_weighment_centre IS NOT NULL
        AND ${holdHrs} >= 0`;
      const [[procurementFlow], [holdingTrend], [scatterData], [overallRows]] = await Promise.all([
        mysqlPool.execute(
          `SELECT IFNULL(transport_mode,'Unknown') as mode, 1 as isCenter,
            COUNT(purchy_no) as trips,
            IFNULL(AVG(CASE WHEN ${holdOk} THEN ${holdHrs} END),0) as avgCenterWait,
            IFNULL(AVG(CASE WHEN ${holdOk} THEN ${holdHrs} END),0) as farmerVehicleHold
          FROM cnt_performance WHERE ${c.sql}
          GROUP BY transport_mode`,
          c.params
        ),
        mysqlPool.execute(
          `SELECT report_date as date, IFNULL(transport_mode,'Unknown') as mode,
            IFNULL(AVG(CASE WHEN ${holdOk} THEN ${holdHrs} END),0) as holdingHrs
          FROM cnt_performance WHERE ${c.sql}
          GROUP BY report_date, transport_mode ORDER BY date`,
          c.params
        ),
        mysqlPool.execute(
          `SELECT IFNULL(center,'Unknown') as center, IFNULL(transport_mode,'Unknown') as mode,
            IFNULL(AVG(CASE WHEN ${holdOk} THEN ${holdHrs} END),0) as h, COUNT(purchy_no) as v
          FROM cnt_performance WHERE ${c.sql}
          GROUP BY center, transport_mode`,
          c.params
        ),
        mysqlPool.execute(
          `SELECT IFNULL(AVG(CASE WHEN ${holdOk} THEN ${holdHrs} END),0) as avgHoldingHrs
          FROM cnt_performance WHERE ${c.sql}`,
          c.params
        ),
      ]);
      return {
        procurementFlow,
        holdingTrend,
        scatterData,
        vehicleHoldingOverall: Number(overallRows?.[0]?.avgHoldingHrs || 0),
      };
    }
    case 'holdingByCenter': {
      // Overall = all modes per center; mode rows = 18/36/45/63 for Vehicle Holding 2 toggles.
      // holdingSummary.avgHoldingHrs = purchy-level AVG (not AVG of center averages).
      const holdHrs = `TIMESTAMPDIFF(MINUTE, vehicle_arrival_center, gross_weighment_centre) / 60.0`;
      const holdOk = `vehicle_arrival_center IS NOT NULL
        AND gross_weighment_centre IS NOT NULL
        AND ${holdHrs} >= 0`;
      const [[overall], [byMode], [summaryRows]] = await Promise.all([
        mysqlPool.execute(
          `SELECT IFNULL(center, 'Unknown') as center,
            'Overall' as mode,
            IFNULL(AVG(CASE WHEN ${holdOk} THEN ${holdHrs} END), 0) as holdingHrs,
            COUNT(purchy_no) as vehicles
          FROM cnt_performance WHERE ${c.sql}
          GROUP BY center
          ORDER BY center`,
          c.params,
        ),
        mysqlPool.execute(
          `SELECT IFNULL(center, 'Unknown') as center,
            IFNULL(transport_mode, 'Unknown') as mode,
            IFNULL(AVG(CASE WHEN ${holdOk} THEN ${holdHrs} END), 0) as holdingHrs,
            COUNT(purchy_no) as vehicles
          FROM cnt_performance
          WHERE ${c.sql}
            AND transport_mode IN ('18 QCART', '36 QTROLLY', '45 QTROLLY', '63 QTROLLY')
          GROUP BY center, transport_mode
          ORDER BY center, transport_mode`,
          c.params,
        ),
        mysqlPool.execute(
          `SELECT
            IFNULL(AVG(CASE WHEN ${holdOk} THEN ${holdHrs} END), 0) as avgHoldingHrs,
            COUNT(DISTINCT center) as centerCount,
            COUNT(purchy_no) as vehicleCount
          FROM cnt_performance WHERE ${c.sql}`,
          c.params,
        ),
      ]);
      const s = summaryRows[0] || {};
      return {
        holdingByCenter: [...overall, ...byMode],
        holdingSummary: {
          avgHoldingHrs: Number(s.avgHoldingHrs || 0),
          centerCount: Number(s.centerCount || 0),
          vehicleCount: Number(s.vehicleCount || 0),
        },
      };
    }
    case 'transit': {
      // Table = per-center AVG; KPI avg = row-level AVG (not AVG of center averages).
      const [[rows], [summaryRows]] = await Promise.all([
        mysqlPool.execute(
          `SELECT IFNULL(center,'Unknown') as center,
            IFNULL(AVG(truck_transit_time), 0) as transitHrs,
            0 as dist,
            COUNT(DISTINCT challan_no) as trips,
            IFNULL(SUM(cane_qty_qtls), 0) as challanQty
          FROM cnt_performance WHERE ${c.sql}
          GROUP BY center
          ORDER BY center`,
          c.params,
        ),
        mysqlPool.execute(
          `SELECT
            IFNULL(AVG(truck_transit_time), 0) as avgTransitHrs,
            COUNT(DISTINCT center) as centerCount,
            IFNULL(SUM(cane_qty_qtls), 0) as challanQty
          FROM cnt_performance WHERE ${c.sql}`,
          c.params,
        ),
      ]);
      const s = summaryRows[0] || {};
      return {
        transitByCenter: rows,
        transitSummary: {
          avgTransitHrs: Number(s.avgTransitHrs || 0),
          centerCount: Number(s.centerCount || 0),
          challanQty: Number(s.challanQty || 0),
        },
      };
    }
    case 'truckHold': {
      // Table: AVG of challan-max hours per center.
      // KPI avg: same as Procurement truckHolding — AVG of challan-max hours at purchy-row grain.
      const challanMaxJoin = `
        LEFT JOIN (
          SELECT challan_no AS hold_challan_no,
                 challan_issue_time AS hold_issue_time,
                 MAX(truck_holding_time_center_minutes) AS max_minutes
          FROM cnt_performance
          WHERE challan_no IS NOT NULL
            AND truck_holding_time_center_minutes IS NOT NULL
          GROUP BY challan_no, challan_issue_time
        ) mx ON mx.hold_challan_no = cnt_performance.challan_no
            AND mx.hold_issue_time <=> cnt_performance.challan_issue_time`;
      const [[rows], [summaryRows]] = await Promise.all([
        mysqlPool.execute(
          `SELECT center,
            IFNULL(AVG(challan_hold_hrs), 0) as holdingHrs,
            COUNT(*) as trips,
            IFNULL(SUM(challan_qty), 0) as challanQty
          FROM (
            SELECT IFNULL(center, 'Unknown') as center,
              challan_no,
              challan_issue_time,
              MAX(truck_holding_time_center_minutes) / 60.0 as challan_hold_hrs,
              SUM(cane_qty_qtls) as challan_qty
            FROM cnt_performance
            WHERE ${c.sql}
              AND challan_no IS NOT NULL
            GROUP BY center, challan_no, challan_issue_time
          ) t
          GROUP BY center
          ORDER BY holdingHrs DESC`,
          c.params,
        ),
        mysqlPool.execute(
          `SELECT
            IFNULL(AVG(mx.max_minutes / 60.0), 0) as avgHoldingHrs,
            COUNT(DISTINCT center) as centerCount,
            IFNULL(SUM(cane_qty_qtls), 0) as challanQty
          FROM cnt_performance
          ${challanMaxJoin}
          WHERE ${c.sql}`,
          c.params,
        ),
      ]);
      const s = summaryRows[0] || {};
      return {
        truckHoldByCenter: rows,
        truckHoldSummary: {
          avgHoldingHrs: Number(s.avgHoldingHrs || 0),
          centerCount: Number(s.centerCount || 0),
          challanQty: Number(s.challanQty || 0),
        },
      };
    }
    case 'dbRows': {
      const [rows] = await mysqlPool.execute(
        `SELECT purchy_no as purchyNo, IFNULL(center,'Gate') as center, grower, v_name as vehicle,
          cane_qty_qtls as caneQty, challan_no as challanNo, transport_mode as mode,
          report_date as arrival, yard_waiting_time as holding, unloading_time as truckH
        FROM cnt_performance WHERE ${cAll.sql}
        ORDER BY report_date DESC LIMIT 500`,
        cAll.params
      );
      return { dbRows: rows };
    }
    default:
      return {};
  }
}

const EMPTY = {
  filterOptions: { modes: [], centers: [] },
  modeData: [],
  trendData: [],
  kpis: {
    totalChallan: 0,
    yardWaiting: 0,
    waCane: 0,
    truckTransit: 0,
    truckHolding: 0,
    caneHolding: 0,
    caneHoldingCenter: 0,
    caneHoldingGate: 0,
    avgCenterWait: 0,
  },
  sidebar: { totalCanePurchased: 0, noOfPurchy: 0, avgPurchySize: 0 },
  centerSidebar: { totalCanePurchased: 0, noOfPurchy: 0, avgParchiSize: 0, trips: 0 },
  overruns: [],
  cntOverruns: [],
  procurementFlow: [],
  gateYard: [],
  gateMill: [],
  topCenters: [],
  bottomCenters: [],
  topCentersVehicles: [],
  bottomCentersVehicles: [],
  dbRows: [],
  vehiclesByMode: [],
  overrunTrend: [],
  modeTrend: [],
  centerPurchaseTrend: [],
  centerModePie: [],
  centerOverrunTrend: [],
  vehicleHandlingTrend: [],
  centerVehiclesByMode: [],
  holdingByCenter: [],
  holdingSummary: null,
  holdingTrend: [],
  yardHoldingTrend: [],
  yardExceedTrend: [],
  scatterData: [],
  transitByCenter: [],
  transitSummary: null,
  truckHoldByCenter: [],
  truckHoldSummary: null,
};

/**
 * MySQL queries aligned to Power BI.
 * opts.tab — DigiLog tab id; only runs needed query packs (much faster).
 * opts.tab = 'all' — full payload (legacy / verification).
 * opts.packs — explicit pack list (overrides opts.tab), e.g. for exports.
 */
async function getMysqlCanePerformanceData(from, to, opts = {}) {
  const fromDate = norm(from);
  const toDate = norm(to);
  const dateRange = await getGlobalDateRange().catch((err) => {
    console.error('[cane-perf] dateRange failed:', err.message);
    return { minDate: null, maxDate: null, effectiveFrom: null, effectiveTo: null };
  });
  // Never default to 2000–2100: that loads last season + current and paints it
  // under the STD date bar. Wait for an explicit from/to (current season filter).
  if (!fromDate || !toDate) {
    return { ...EMPTY, dateRange };
  }

  const filters = {
    fromDate,
    toDate,
    mode: norm(opts.mode),
    center: norm(opts.center),
    challan: norm(opts.challan),
  };
  const tab = opts.tab || 'procurement';
  const pyFrom = norm(opts.pyFrom);
  const pyTo = norm(opts.pyTo);
  const explicitPacks = Array.isArray(opts.packs) && opts.packs.length ? opts.packs : null;
  const packs = explicitPacks || packsForTab(tab);
  const cacheKey = JSON.stringify({ ...filters, tab, packs, pyFrom, pyTo });

  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) {
    return { ...hit.data, _cached: true };
  }

  const g = gateWhere(filters);
  const c = cntWhere(filters);
  const cAll = cntWhere(filters, { requireCenter: false });
  const dateOnlyGate = gateWhere({ ...filters, mode: null });
  const dateOnlyCnt = cntWhere({ ...filters, mode: null, center: null, challan: null });
  const ctx = { g, c, cAll, dateOnlyGate, dateOnlyCnt };

  const t0 = Date.now();
  const parts = await Promise.all(packs.map((p) => runPack(p, ctx)));
  // Partial pack requests must not fill EMPTY defaults — that would wipe other sections on merge.
  const data = explicitPacks ? { dateRange } : { ...EMPTY, dateRange };
  for (const part of parts) Object.assign(data, part);

  // Previous-year window (same MTD/QTD/YTD shifted −1 year) for % change badges
  if (pyFrom && pyTo) {
    const pyFilters = { ...filters, fromDate: pyFrom, toDate: pyTo };
    const pyG = gateWhere(pyFilters);
    const pyC = cntWhere(pyFilters);
    const pyCAll = cntWhere(pyFilters, { requireCenter: false });
    const pyDateOnlyGate = gateWhere({ ...pyFilters, mode: null });
    const pyDateOnlyCnt = cntWhere({ ...pyFilters, mode: null, center: null, challan: null });
    const pyCtx = {
      g: pyG,
      c: pyC,
      cAll: pyCAll,
      dateOnlyGate: pyDateOnlyGate,
      dateOnlyCnt: pyDateOnlyCnt,
    };
    // Skip expensive filter DISTINCT for prior — reuse current filterOptions
    const pyPacks = packs.filter((p) => p !== 'filters');
    const pyParts = await Promise.all(pyPacks.map((p) => runPack(p, pyCtx)));
    const prior = {};
    for (const part of pyParts) Object.assign(prior, part);
    data.prior = {
      from: pyFrom,
      to: pyTo,
      kpis: prior.kpis || EMPTY.kpis,
      sidebar: prior.sidebar || EMPTY.sidebar,
      centerSidebar: prior.centerSidebar || EMPTY.centerSidebar,
      overruns: prior.overruns || [],
      cntOverruns: prior.cntOverruns || [],
      procurementFlow: prior.procurementFlow || [],
      // Already computed above (pyPacks includes gateYard/gateMill for the procurement tab) —
      // forward them so the frontend can build real "vs last period" deltas for the summary KPI strip.
      gateYard: prior.gateYard || [],
      gateMill: prior.gateMill || [],
      // Vehicle Handling mode KPIs compare against prior mode vehicle counts.
      centerVehiclesByMode: prior.centerVehiclesByMode || [],
      vehicleHoldingOverall: prior.vehicleHoldingOverall,
      // Last-three logistics tabs (Holding 2 / Transit / Truck Holding).
      holdingSummary: prior.holdingSummary || null,
      holdingByCenter: prior.holdingByCenter || [],
      transitSummary: prior.transitSummary || null,
      transitByCenter: prior.transitByCenter || [],
      truckHoldSummary: prior.truckHoldSummary || null,
      truckHoldByCenter: prior.truckHoldByCenter || [],
    };
  }

  cache.set(cacheKey, { at: Date.now(), data });
  if (cache.size > 50) {
    const now = Date.now();
    for (const [k, v] of cache) {
      if (now - v.at > CACHE_TTL_MS) cache.delete(k);
    }
  }

  console.log(`[cane-perf] tab=${tab} packs=${packs.length}${pyFrom ? '+py' : ''} ${Date.now() - t0}ms`);
  return data;
}

function clearDateRangeCache() {
  dateRangeCache = null;
  cache.clear();
}

module.exports = {
  getMysqlCanePerformanceData,
  packsForTab,
  clearDateRangeCache,
  gateWhere,
  cntWhere,
  GATE_OVERRUN,
  CNT_OVERRUN,
};
