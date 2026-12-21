import { useCallback, useEffect, useMemo, useState } from 'react';
import { FaIndustry, FaLeaf, FaCubes } from 'react-icons/fa';
import {
  MdDownload,
  MdElectricBolt,
  MdFilterList,
  MdInsights,
  MdOutlineCalendarMonth,
  MdScience,
} from 'react-icons/md';
import toast from 'react-hot-toast';
import api from '../../api/axios';
import BiDashboardHeader from '../../components/bi/BiDashboardHeader';
import { BiFilterBarLayout, BiKeyMetricBox, BiCurrentSeasonChip } from '../../components/bi/BiLayoutElements';
import ManagementKpiCell from '../../components/bi/ManagementKpiCell';
import ManagementKpiExpandModal from '../../components/bi/ManagementKpiExpandModal';
import Spinner from '../../components/Spinner';
import { filterKpiSeries } from '../../data/managementDashboardStaticData';
import { MANAGEMENT_DATE_BOUNDS } from '../../data/managementDashboardMeta';
import { mergeManagementDashboardApi } from '../../utils/mergeManagementDashboardApi';
import { formatYMD } from '../../utils/distilleryBiDateRange';
import DdMmYyyyDateInput from '../../components/DdMmYyyyDateInput';
import {
  applyCockpitCompareSelection,
  buildCockpitComparisonOptions,
  getCockpitPresetDateRange,
  useDefaultPreviousSeasonCompare,
  getCockpitSeasonLabels,
  formatKpiComparePeriodLabel,
  formatExpandPeriodBadge,
  formatActiveComparisonContext,
  resolveCockpitCompareRange,
} from '../../utils/biCockpitDateFilters';
import { millOperatingDays } from '../../utils/millingBiComparison';
import useTrackBiInteraction from '../../hooks/useTrackBiInteraction';
import { BI_DASHBOARDS } from '../../utils/activityPath';

const PRESETS = [
  { id: 'WTD', label: 'WTD' },
  { id: 'MTD', label: 'MTD' },
  { id: 'STD', label: 'STD' },
  { id: 'Custom', label: 'Custom' },
];

function clampRange(from, to, min, max) {
  let f = from;
  let t = to;
  if (min && f && f < min) f = min;
  if (max && t && t > max) t = max;
  if (max && f && f > max) f = max;
  if (min && t && t < min) t = min;
  if (f && t && f > t) f = t;
  return { from: f, to: t };
}

function getPresetRange(preset, ref = new Date(), bounds = {}, seasonMapping = {}) {
  const min = bounds.min || bounds.from;
  const max = bounds.max || bounds.to || formatYMD(ref);
  if (preset === 'Custom') return { from: min, to: max };
  const { from, to } = getCockpitPresetDateRange(preset, ref, seasonMapping);
  return clampRange(from, to, min, max);
}

const ROW_ICON_FILES = {
  cane: '/images/dashboard-icons/sugarcane%20(3).png',
  milling: '/images/dashboard-icons/milling.png',
  sugar: '/images/dashboard-icons/sugar.png',
  power: '/images/dashboard-icons/power-industry.png',
  distillery: '/images/dashboard-icons/distillary.png',
};

function RowIcon({ iconName }) {
  const src = ROW_ICON_FILES[iconName];
  if (src) {
    return (
      <img
        src={src}
        alt=""
        className="h-10 w-10 object-contain drop-shadow-sm sm:h-11 sm:w-11 lg:h-12 lg:w-12"
        draggable={false}
      />
    );
  }
  switch (iconName) {
    case 'cane':
      return <FaLeaf className="h-10 w-10 text-green-700" />;
    case 'milling':
      return <FaIndustry className="h-10 w-10 text-orange-700" />;
    case 'sugar':
      return <FaCubes className="h-10 w-10 text-amber-600" />;
    case 'power':
      return <MdElectricBolt className="h-10 w-10 text-yellow-600" />;
    case 'distillery':
      return <MdScience className="h-10 w-10 text-pink-600" />;
    default:
      return <MdInsights className="h-10 w-10 text-slate-500" />;
  }
}

export default function ManagementDashboard() {
  const [dm, setDm] = useState(false);
  const [preset, setPreset] = useState('STD');
  const [from, setFrom] = useState(null);
  const [to, setTo] = useState(null);
  const [expandedKpi, setExpandedKpi] = useState(null);
  const [expandedSeries, setExpandedSeries] = useState([]);
  const [dashboardData, setDashboardData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Compare toggle — default is the season immediately before the current one.
  const [compareType, setCompareType] = useState('PP');
  // null follows the preset: STD is crop day, other presets are calendar date.
  const [compareAlignChoice, setCompareAlignChoice] = useState(null);
  const [pyData, setPyData] = useState(null);
  const [pyLoading, setPyLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [seasonMapping, setSeasonMapping] = useState({});

  useTrackBiInteraction({
    dashboardLabel: BI_DASHBOARDS['/bi/management-dashboard'],
    rangePreset: preset,
    comparisonType: compareType,
    dateFrom: from,
    dateTo: to,
  });

  const dateBounds = dashboardData?.dateBounds || MANAGEMENT_DATE_BOUNDS;
  const dma = dashboardData?.dma ?? 7;

  useEffect(() => {
    api.get('/bi/settings')
      .then((r) => {
        if (r.data?.seasonMapping && typeof r.data.seasonMapping === 'object') {
          setSeasonMapping(r.data.seasonMapping);
        }
      })
      .catch(() => { });
  }, []);

  const seasonLabels = useMemo(() => {
    const refIso = to || dateBounds.max || formatYMD(new Date());
    return getCockpitSeasonLabels(refIso, seasonMapping);
  }, [to, dateBounds.max, seasonMapping]);

  const compareOptions = useMemo(() => {
    const refIso = to || dateBounds.max || formatYMD(new Date());
    return buildCockpitComparisonOptions(preset, seasonMapping, refIso, { omitPpOnStd: true });
  }, [preset, seasonMapping, to, dateBounds.max]);

  const markCompareSelected = useDefaultPreviousSeasonCompare(compareType, compareOptions, setCompareType);

  const compareAlignMode = compareAlignChoice ?? (preset === 'STD' ? 'cropDay' : 'calendar');

  const onCompareSelect = useCallback((nextId) => {
    markCompareSelected();
    applyCockpitCompareSelection({
      nextId,
      fromDate: from,
      toDate: to,
      rangePreset: preset,
      seasonMapping,
      seasonLabels,
      dataMin: dateBounds.min,
      dataMax: dateBounds.max,
      setComparisonType: setCompareType,
      alignMode: compareAlignMode,
    });
  }, [from, to, preset, seasonMapping, seasonLabels, dateBounds.min, dateBounds.max, compareAlignMode, markCompareSelected]);

  const fetchDashboard = useCallback(async (fromDate, toDate) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (fromDate) params.set('from', fromDate);
      if (toDate) params.set('to', toDate);
      params.set('dma', String(dma));
      const { data } = await api.get(`/bi/management-dashboard?${params.toString()}`);
      const merged = mergeManagementDashboardApi(data);
      setDashboardData(merged);
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to load Management Dashboard.';
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [dma]);

  useEffect(() => {
    fetchDashboard(from, to);
  }, [from, to, fetchDashboard]);

  // ── Compare range (cockpit: STD = day-of-season offset) ─────────────
  const compareResolution = useMemo(() => {
    if (!from || !to) return null;
    return resolveCockpitCompareRange(
      from,
      to,
      compareType,
      seasonLabels,
      seasonMapping,
      preset,
      compareAlignMode,
    );
  }, [compareType, from, to, preset, seasonLabels, seasonMapping, compareAlignMode]);

  const priorRange = useMemo(() => {
    if (!compareResolution?.start || !compareResolution?.end) return null;
    return {
      start: compareResolution.start,
      end: compareResolution.end,
      label: compareResolution.label || (compareType === 'PP' ? 'Prev. Period' : ''),
    };
  }, [compareResolution, compareType]);

  const compareLabel = useMemo(
    () => (priorRange ? formatKpiComparePeriodLabel(priorRange) : null),
    [priorRange],
  );

  const comparisonContext = useMemo(
    () => formatActiveComparisonContext({
      from,
      to,
      alignMode: compareAlignMode,
      compareLabel: compareResolution?.label,
      seasonMapping,
      overlap: compareResolution?.overlap,
      compareStart: compareResolution?.start,
      compareEnd: compareResolution?.end,
    }),
    [from, to, compareAlignMode, compareResolution, seasonMapping],
  );

  // Fetch prior-period data whenever priorRange changes
  useEffect(() => {
    if (!priorRange) {
      setPyData(null);
      return;
    }
    let cancelled = false;
    setPyLoading(true);
    (async () => {
      try {
        const params = new URLSearchParams();
        params.set('from', priorRange.start);
        params.set('to', priorRange.end);
        params.set('dma', String(dma));
        const { data } = await api.get(`/bi/management-dashboard?${params.toString()}`);
        const merged = mergeManagementDashboardApi(data);
        if (!cancelled) setPyData(merged);
      } catch {
        if (!cancelled) setPyData(null);
      } finally {
        if (!cancelled) setPyLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [priorRange, dma]);

  const handleExportRawData = useCallback(async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const params = new URLSearchParams();
      if (from) params.set('from', from);
      if (to) params.set('to', to);
      params.set('dma', String(dma));
      if (priorRange?.start && priorRange?.end) {
        params.set('compareFrom', priorRange.start);
        params.set('compareTo', priorRange.end);
      }
      const res = await api.get(`/bi/management-dashboard/export?${params.toString()}`, {
        responseType: 'blob',
      });
      const disposition = res.headers?.['content-disposition'] || '';
      const match = disposition.match(/filename="?([^"]+)"?/i);
      const filename = match?.[1] || `Management_Dashboard_Raw_${from || 'all'}_to_${to || 'all'}.xlsx`;
      const blobUrl = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = blobUrl;
      link.setAttribute('download', filename);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(blobUrl);
      toast.success('Raw data exported to Excel.');
    } catch {
      toast.error('Failed to export raw data.');
    } finally {
      setExporting(false);
    }
  }, [exporting, from, to, dma, priorRange]);

  const calcDelta = useCallback((curValue, prevValue) => {
    const parseCompareNum = (value) => {
      if (value == null || value === '' || value === '(Blank)') return null;
      if (typeof value === 'number') return Number.isFinite(value) ? value : null;
      const n = Number(String(value).replace(/,/g, '').replace(/%/g, '').trim());
      return Number.isFinite(n) ? n : null;
    };
    const cur = parseCompareNum(curValue);
    const prev = parseCompareNum(prevValue);
    if (cur == null || prev == null || prev === 0) return null;
    return ((cur - prev) / Math.abs(prev)) * 100;
  }, []);

  // ── Rows with filtered series + compare delta injected ────────────────
  const rowsWithFilteredSeries = useMemo(() => {
    if (!dashboardData?.rows) return [];

    const pyRows = pyData?.rows ?? null;

    return dashboardData.rows.map((row) => {
      const pyRow = pyRows ? pyRows.find((r) => r.id === row.id) : null;

      return {
        ...row,
        kpis: row.kpis.map((kpi) => {
          const pyKpi = pyRow ? pyRow.kpis.find((k) => k.id === kpi.id) : null;

          const compareVal = pyKpi != null ? calcDelta(kpi.value, pyKpi.value) : null;
          const subValues = Array.isArray(kpi.subValues)
            ? kpi.subValues.map((sub) => {
                const prevSub = pyKpi?.subValues?.find((s) => s.label === sub.label);
                return {
                  ...sub,
                  compareVal: prevSub ? calcDelta(sub.value, prevSub.value) : null,
                };
              })
            : [];

          return {
            ...kpi,
            compareVal,
            subValues,
            filteredSeries: filterKpiSeries(kpi.series, from, to),
          };
        }),
      };
    });
  }, [dashboardData?.rows, pyData, from, to, calcDelta]);

  const applyPreset = useCallback(
    (p, customBounds) => {
      if (p === 'Custom') {
        setPreset('Custom');
        return;
      }
      setPreset(p);
      const bounds = customBounds || dateBounds;
      const anchor = bounds.purchaseMax || bounds.max;
      const ref = anchor ? new Date(`${anchor}T12:00:00`) : new Date();
      const r = getPresetRange(p, ref, bounds, seasonMapping);
      setFrom(r.from || bounds.min);
      setTo(r.to || anchor);
    },
    [dateBounds, seasonMapping],
  );

  // Synchronize 'from' and 'to' whenever dashboardData dateBounds loads or updates
  // (e.g. when an uploaded file is removed, 'to' automatically shifts back to the previous latest date)
  useEffect(() => {
    const curBounds = dashboardData?.dateBounds;
    if (!curBounds?.max && !curBounds?.min) return;

    if (preset !== 'Custom') {
      applyPreset(preset, curBounds);
    } else {
      if (to && curBounds.max && to > curBounds.max) {
        setTo(curBounds.max);
      }
      if (from && curBounds.min && from < curBounds.min) {
        setFrom(curBounds.min);
      }
    }
  }, [dashboardData?.dateBounds?.max, dashboardData?.dateBounds?.min, dashboardData?.dateBounds?.purchaseMax, preset, seasonMapping]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleExpand = useCallback(
    (kpi) => {
      setExpandedKpi(kpi);
      setExpandedSeries(filterKpiSeries(kpi.series, from, to));
    },
    [from, to],
  );

  const handleCloseExpand = useCallback(() => {
    setExpandedKpi(null);
    setExpandedSeries([]);
  }, []);

  useEffect(() => {
    if (expandedKpi) {
      setExpandedSeries(filterKpiSeries(expandedKpi.series, from, to));
    }
  }, [from, to, expandedKpi]);

  const shell = useMemo(
    () =>
      dm
        ? 'bg-slate-950 text-slate-100'
        : 'bg-transparent text-slate-900',
    [dm],
  );

  const dateRangeLabel = from && to ? `${from} → ${to}` : '';
  const daysElapsed = useMemo(() => millOperatingDays(from, to), [from, to]);
  const periodLabel = formatExpandPeriodBadge({
    days: daysElapsed,
    periodLabel: preset,
    comparisonLabel: compareLabel,
  });

  if (loading && !dashboardData) {
    return (
      <div className={`${shell} flex h-[calc(100dvh-3rem)] items-center justify-center`}>
        <Spinner size="lg" />
      </div>
    );
  }

  return (
    <div className={`${shell} flex h-[calc(100dvh-3rem)] flex-col overflow-hidden`}>
      <div className="shrink-0 space-y-1 px-1.5 py-1 sm:px-2">
        <BiDashboardHeader
          title="Management Dashboard"
          icon={MdInsights}
          iconColor="#6366f1"
          isDarkMode={dm}
          compact
          help="Tap a KPI cell to expand."
          trailing={<BiCurrentSeasonChip toDate={to} seasonMapping={seasonMapping} isDarkMode={dm} />}
          actions={
        <div className="flex w-full min-w-0 items-stretch gap-3">
          {comparisonContext && (
            <p
              className={`flex min-w-0 flex-1 items-center rounded-md border px-2.5 py-1.5 text-left text-xs font-semibold leading-snug shadow-sm backdrop-blur-md sm:text-sm ${
                dm
                  ? 'border-purple-500/30 bg-slate-800/80 text-slate-300 shadow-purple-900/20'
                  : 'border-purple-200 bg-white/80 text-slate-500 shadow-purple-100/50'
              }`}
            >
              {comparisonContext}
            </p>
          )}
        <BiFilterBarLayout isDarkMode={dm} setIsDarkMode={setDm} compact alignEnd>
          <div className="flex min-w-0 flex-wrap items-center justify-end gap-1">
            <div className={`flex min-w-0 flex-wrap items-center gap-0.5 rounded-lg border p-0.5 ${dm ? 'border-slate-700 bg-slate-800' : 'border-slate-200 bg-white'}`}>
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p.id)}
                  className={`shrink-0 whitespace-nowrap rounded-md px-2 py-0.5 text-[10px] font-black transition-all ${
                    preset === p.id
                      ? p.id === 'Custom'
                        ? 'bg-violet-600 text-white shadow-md shadow-violet-500/25'
                        : 'bg-blue-600 text-white shadow-md shadow-blue-500/20'
                      : `text-slate-500 hover:text-slate-700 ${dm ? 'hover:bg-slate-700' : 'hover:bg-slate-50'}`
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className={`hidden h-4 w-px sm:block ${dm ? 'bg-slate-600' : 'bg-slate-200'}`} />

            <label className={`flex items-center gap-0.5 text-[10px] font-bold ${dm ? 'text-slate-300' : 'text-slate-600'}`}>
              <MdOutlineCalendarMonth className="h-3.5 w-3.5" />
              <DdMmYyyyDateInput
                value={from || ''}
                min={dateBounds.min || dateBounds.from}
                max={to || dateBounds.max || dateBounds.to}
                onChange={(e) => {
                  setPreset('Custom');
                  setFrom(e.target.value);
                }}
                className={`bi-date-input rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${
                  dm ? 'border-slate-600 bg-slate-900 text-slate-100' : 'border-slate-200 bg-white text-slate-800'
                }`}
              />
            </label>
            <span className={`text-[10px] font-bold ${dm ? 'text-slate-500' : 'text-slate-400'}`}>to</span>
            <DdMmYyyyDateInput
              value={to || ''}
              min={from || dateBounds.min || dateBounds.from}
              max={dateBounds.max || dateBounds.to}
              onChange={(e) => {
                setPreset('Custom');
                setTo(e.target.value);
              }}
              className={`bi-date-input rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${
                dm ? 'border-slate-600 bg-slate-900 text-slate-100' : 'border-slate-200 bg-white text-slate-800'
              }`}
            />

            {loading && <Spinner size="sm" />}

            <div className={`hidden h-4 w-px sm:block ${dm ? 'bg-slate-600' : 'bg-slate-200'}`} />

            <div className="flex min-w-0 flex-col items-stretch gap-0.5">
            <div className={`flex min-w-0 flex-wrap items-center gap-0.5 rounded-lg border p-0.5 ${dm ? 'border-slate-700 bg-slate-800' : 'border-slate-200 bg-white'}`}>
              {[
                { id: 'calendar', label: 'Date Based Comparison' },
                { id: 'cropDay', label: 'Crop Day Comparison' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCompareAlignChoice(opt.id)}
                  className={`shrink-0 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[8px] font-black transition-all sm:text-[9px] ${
                    compareAlignMode === opt.id
                      ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20'
                      : `text-slate-500 hover:text-slate-700 ${dm ? 'hover:bg-slate-700' : 'hover:bg-slate-50'}`
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <div className={`flex min-w-0 flex-wrap items-center gap-0.5 rounded-lg border p-0.5 ${dm ? 'border-slate-700 bg-slate-800' : 'border-slate-200 bg-white'}`}>
              <span className={`ml-0.5 shrink-0 text-[8px] font-bold uppercase tracking-wider ${dm ? 'text-slate-400' : 'text-slate-500'}`}>
                Compare
              </span>
              {compareOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onCompareSelect(opt.id)}
                  className={`shrink-0 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[8px] font-black transition-all sm:text-[9px] ${
                    compareType === opt.id
                      ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20'
                      : `text-slate-500 hover:text-slate-700 ${dm ? 'hover:bg-slate-700' : 'hover:bg-slate-50'}`
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            </div>
            {pyLoading && <Spinner size="sm" />}
          </div>

          {daysElapsed != null && (
            <BiKeyMetricBox
              value={daysElapsed}
              title="Days"
              isDarkMode={dm}
              compact
              tooltip={`Days elapsed · ${dateRangeLabel || ''}`}
            />
          )}

          <button
            type="button"
            onClick={handleExportRawData}
            disabled={exporting || loading}
            title="Download multi-sheet Excel with KPI Summary, Daily Series, and all raw source tables for the selected date range"
            className={`flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1 text-[10px] font-bold transition-all disabled:cursor-not-allowed disabled:opacity-50 ${
              dm
                ? 'border-emerald-500/40 bg-emerald-600/20 text-emerald-300 hover:bg-emerald-600/30'
                : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
            }`}
          >
            {exporting ? <Spinner size="sm" /> : <MdDownload className="h-3.5 w-3.5" />}
            <span>{exporting ? 'Exporting…' : 'Export Raw'}</span>
          </button>
        </BiFilterBarLayout>
        </div>
          }
        />
      </div>

      {error && (
        <div className={`mx-3 mb-2 rounded-lg px-3 py-2 text-xs ${dm ? 'bg-red-950 text-red-300' : 'bg-red-50 text-red-700'}`}>
          {error}
        </div>
      )}

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-1.5 pb-1.5 sm:px-2 sm:pb-2">
        <div
          className={`flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border shadow-sm ${
            dm ? 'border-slate-700 bg-slate-900/50' : 'border-slate-200 bg-white'
          }`}
        >
          {/* Responsive zoom-out so all rows × KPIs fit without clutter on laptop/monitor */}
          <div className="min-h-0 flex-1 overflow-hidden">
            <div
              className={`flex h-[122%] w-[122%] origin-top-left scale-[0.82] flex-col gap-1 p-1 lg:h-[114%] lg:w-[114%] lg:scale-[0.88] xl:h-[109%] xl:w-[109%] xl:scale-[0.92] 2xl:h-[104%] 2xl:w-[104%] 2xl:scale-[0.96] ${
                dm ? 'bg-slate-950/40' : 'bg-slate-50/80'
              }`}
            >
              {rowsWithFilteredSeries.map((row) => (
                <div key={row.id} className="flex min-h-0 flex-1 gap-1">
                  <div
                    className={`${row.color} flex w-[4.25rem] shrink-0 flex-col items-center justify-center gap-1 rounded-lg px-1.5 py-1.5 shadow-sm sm:w-[4.75rem] lg:w-20`}
                  >
                    <RowIcon iconName={row.icon} />
                    <span className="text-center text-[8px] font-black capitalize leading-tight tracking-wide text-slate-800 sm:text-[9px]">
                      {row.title}
                    </span>
                  </div>
                  <div className="flex min-w-0 flex-1 gap-1">
                    {row.kpis.map((kpi) => (
                      <ManagementKpiCell
                        key={kpi.id}
                        kpi={kpi}
                        isDarkMode={dm}
                        onExpand={handleExpand}
                        filteredSeries={kpi.filteredSeries}
                        showCompare
                        compareLabel={compareLabel}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <ManagementKpiExpandModal
        kpi={expandedKpi}
        series={expandedSeries}
        periodLabel={periodLabel}
        compareLabel={compareLabel}
        isDarkMode={dm}
        onClose={handleCloseExpand}
      />
    </div>
  );
}
