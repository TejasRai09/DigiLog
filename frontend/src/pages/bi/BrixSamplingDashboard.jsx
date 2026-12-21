import React, { useState, useMemo, useEffect, useLayoutEffect, useCallback, useRef } from 'react';
import api from '../../api/axios';
import { formatDdMmYyyy } from '../../utils/formatDdMmYyyy';
import DdMmYyyyDateInput from '../../components/DdMmYyyyDateInput';
import { MdArrowBack, MdGrass } from 'react-icons/md';
import BiDashboardHeader from '../../components/bi/BiDashboardHeader';
import { BiKeyMetricBox, BiFilterBarLayout, BiCurrentSeasonChip } from '../../components/bi/BiLayoutElements';
import BiKpiCard from '../../components/bi/BiKpiCard';
import BiInfoTooltip from '../../components/bi/BiInfoTooltip';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  Bar,
  BarChart,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
  ComposedChart
} from 'recharts';
import {
  TrendingUp,
  TrendingDown,
  Filter,
  Calendar,
  Info,
  Search,
  Sun,
  Moon,
  Sprout,
  Truck,
  X
} from 'lucide-react';
import {
  formatYMD,
  resolveDashboardToDate,
} from '../../utils/distilleryBiDateRange';
import {
  applyCockpitCompareSelection,
  buildCockpitComparisonOptions,
  useDefaultPreviousSeasonCompare,
  getCockpitPresetDateRange,
  getCockpitSeasonLabels,
  formatKpiComparePeriodLabel,
  resolveCockpitCompareRange,
} from '../../utils/biCockpitDateFilters';
import useTrackBiInteraction from '../../hooks/useTrackBiInteraction';
import { BI_DASHBOARDS } from '../../utils/activityPath';
import ChartCardToolbar from '../../components/bi/ChartCardToolbar';
import BiChartExpandModal from '../../components/bi/BiChartExpandModal';
import CompareRangeBadge from '../../components/bi/CompareRangeBadge';

// ─── Yard condition colours (Power BI palette) ───────────────────
const CONDITION_COLORS = {
  Clean: '#3b82f6',
  Roots: '#8b5cf6',
  'Dry Leaves': '#f59e0b',
  Muddy: '#ef4444',
};

// ─── Shared chart tooltip ────────────────────────────────────────
const CustomChartTooltip = ({ active, payload, label, darkMode }) => {
  if (active && payload && payload.length) {
    return (
      <div className={`p-2.5 rounded-lg shadow-xl text-sm backdrop-blur-md border ${darkMode
          ? 'bg-slate-900/95 text-white border-slate-700/50'
          : 'bg-white/95 text-slate-800 border-slate-200 shadow-slate-200/50'
        }`}>
        <p className={`font-semibold border-b pb-1 mb-1 ${darkMode ? 'text-slate-300 border-slate-700' : 'text-slate-600 border-slate-100'}`}>
          {formatDdMmYyyy(label) || label}
        </p>
        {payload.map((entry, index) => (
          <div key={`item-${index}`} className="flex items-center justify-between gap-3 py-0.5">
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color || entry.fill }} />
              <span className={darkMode ? 'text-slate-300' : 'text-slate-600'}>{entry.name}:</span>
            </span>
            <span className={`font-bold ${darkMode ? 'text-white' : 'text-slate-900'}`}>
              {typeof entry.value === 'number' && entry.value % 1 !== 0
                ? entry.value.toFixed(2)
                : entry.value}
            </span>
          </div>
        ))}
      </div>
    );
  }
  return null;
};

// ─── MetricCard (used in Field tab) ─────────────────────────────
const MetricCard = ({ title, value, unit, change, changeText, isNegative, sparklineData, sparklineKey, sparklineColor = '#3b82f6', subtitle }) => (
  <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-2.5 sm:p-3 shadow-sm hover:shadow-md transition-all duration-200 flex flex-col justify-between overflow-hidden min-w-0">
    <div className="min-w-0">
      <div className="flex items-center justify-between mb-1">
        <span className="text-sm font-semibold text-slate-600 dark:text-slate-400 tracking-wide uppercase flex items-center gap-1">
          {title}
          <Info className="w-3 h-3 text-slate-400 cursor-pointer hover:text-slate-600" />
        </span>
      </div>
      <div className="flex items-baseline justify-between gap-1 mt-0.5 min-w-0">
        <div className="flex items-baseline gap-1 min-w-0">
          <span className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">{value}</span>
          {unit && <span className="text-[13px] font-semibold text-slate-600 dark:text-slate-400">{unit}</span>}
        </div>
        {sparklineData && (
          <div className="w-16 sm:w-20 h-7 shrink-0 overflow-hidden">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={sparklineData} margin={{ top: 2, right: 2, left: 2, bottom: 2 }}>
                <defs>
                  <linearGradient id={`sparkGrad-${sparklineKey}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={sparklineColor} stopOpacity={0.4} />
                    <stop offset="95%" stopColor={sparklineColor} stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <Area type="monotone" dataKey={sparklineKey} stroke={sparklineColor} strokeWidth={1.5}
                  fillOpacity={1} fill={`url(#sparkGrad-${sparklineKey})`} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
    <div className="mt-2 pt-1.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-sm">
      {change !== undefined && (
        <div className={`flex items-center gap-0.5 px-1.5 py-0.5 rounded-full font-bold text-[13px] ${isNegative
            ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400'
            : 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400'
          }`}>
          {isNegative ? <TrendingDown className="w-2.5 h-2.5" /> : <TrendingUp className="w-2.5 h-2.5" />}
          <span>{change}</span>
        </div>
      )}
      <span className="text-slate-500 dark:text-slate-400 font-medium truncate ml-1 text-[13px]">
        {changeText || subtitle || 'vs Prev.'}
      </span>
    </div>
  </div>
);

const formatVariance = (v) => {
  if (v == null || Number.isNaN(Number(v))) return null;
  const n = Number(v);
  const abs = Math.abs(n).toLocaleString('en-IN', {
    minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `${n > 0 ? '+' : n < 0 ? '-' : ''}${abs}`;
};

const ChangeBadge = ({ change, variance, isUp, label }) => {
  if (change === undefined || change === null || Number.isNaN(Number(change))) {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[13px] font-medium bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
        No prior data
      </span>
    );
  }
  return (
    <span className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[13px] font-bold
      ${isUp
        ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400'
        : 'bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400'}`}>
      {isUp ? <TrendingUp className="w-2.5 h-2.5" /> : <TrendingDown className="w-2.5 h-2.5" />}
      {variance != null && <span className="mr-0.5">{formatVariance(variance)}</span>}
      ({Number(change).toFixed(2)}%)
      {label ? <span className="ml-1 font-medium opacity-80">{label}</span> : null}
    </span>
  );
};

function DashboardFit({ children, layoutKey }) {
  const hostRef = useRef(null);
  const innerRef = useRef(null);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1023px)');
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useLayoutEffect(() => {
    const host = hostRef.current;
    const inner = innerRef.current;
    if (!host || !inner) return undefined;

    // Mobile/tablet: natural stack + scroll so KPI/charts stay readable (no fit-scale).
    if (isMobile) {
      inner.style.transform = 'none';
      inner.style.width = '';
      inner.style.transformOrigin = '';
      return undefined;
    }

    const fit = () => {
      const hostH = host.clientHeight;
      const hostW = host.clientWidth;
      if (!hostH || !hostW) return;
      inner.style.transform = 'none';
      inner.style.width = `${hostW}px`;
      const contentH = inner.scrollHeight;
      const scale = contentH > 0 ? Math.max(0.35, Math.min(1, hostH / contentH)) : 1;
      inner.style.width = `${hostW / scale}px`;
      inner.style.transformOrigin = 'top left';
      inner.style.transform = `scale(${scale})`;
    };

    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(host);
    return () => ro.disconnect();
  }, [layoutKey, isMobile]);

  return (
    <div
      ref={hostRef}
      className={`absolute inset-0 ${isMobile ? 'overflow-x-hidden overflow-y-auto' : 'overflow-hidden'}`}
    >
      <div ref={innerRef} className="px-3 py-2 pb-8 sm:px-4 lg:pb-2">
        {children}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════
// Main Dashboard Component
// ═══════════════════════════════════════════════════════════════════
export default function BrixSamplingDashboard() {
  const [activeTab, setActiveTab] = useState('yard');
  const [darkMode, setDarkMode] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedChart, setExpandedChart] = useState(null);

  // ─── Shared Filter State ────────────────────────────────────────
  // Per-tab From/To so Field and Yard each show their own sampling span
  const [fieldDates, setFieldDates] = useState({ from: '', to: '' });
  const [yardDates, setYardDates] = useState({ from: '', to: '' });
  const [rangePreset, setRangePreset] = useState('STD'); // MTD | STD | WTD | Custom
  const [comparisonType, setComparisonType] = useState('PP');
  const [seasonMapping, setSeasonMapping] = useState({});
  // Per-tab sampling date bounds (field → brix_field_sampling.Date, yard → brix_yard_sampling.Date)
  const [fieldDateRange, setFieldDateRange] = useState({ min: '', max: '' });
  const [yardDateRange, setYardDateRange] = useState({ min: '', max: '' });
  const fieldRangeSeededRef = useRef(false);
  const yardRangeSeededRef = useRef(false);

  const toInputDate = (v) => {
    if (!v) return '';
    if (typeof v === 'string') return v.slice(0, 10);
    if (v instanceof Date && !isNaN(v)) {
      const y = v.getFullYear();
      const m = String(v.getMonth() + 1).padStart(2, '0');
      const d = String(v.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
    return String(v).slice(0, 10);
  };

  const activeDateRange = activeTab === 'field' ? fieldDateRange : yardDateRange;
  const dbMinDateStr = activeDateRange.min;
  const dbMaxDateStr = activeDateRange.max;
  const dbMaxDate = useMemo(
    () => (dbMaxDateStr ? new Date(`${dbMaxDateStr}T00:00:00`) : null),
    [dbMaxDateStr],
  );

  const activeDates = activeTab === 'field' ? fieldDates : yardDates;
  const dateFrom = activeDates.from;
  const dateTo = activeDates.to;
  const setActiveDates = activeTab === 'field' ? setFieldDates : setYardDates;

  useTrackBiInteraction({
    dashboardLabel: BI_DASHBOARDS['/bi/brix-sampling'],
    activeTab,
    rangePreset,
    comparisonType,
    dateFrom,
    dateTo,
  });

  const clampIso = (iso, minStr, maxStr) => {
    if (!iso) return iso;
    if (minStr && iso < minStr) return minStr;
    if (maxStr && iso > maxStr) return maxStr;
    return iso;
  };

  const clampToDb = useCallback((iso) => clampIso(iso, dbMinDateStr, dbMaxDateStr), [dbMinDateStr, dbMaxDateStr]);

  const setDateFrom = useCallback((value) => {
    const updateFn = (prev) => {
      const next = typeof value === 'function' ? value(prev.from) : value;
      const from = clampToDb(next);
      return prev.from === from ? prev : { ...prev, from };
    };
    setFieldDates(updateFn);
    setYardDates(updateFn);
  }, [clampToDb]);

  const setDateTo = useCallback((value) => {
    const updateFn = (prev) => {
      const next = typeof value === 'function' ? value(prev.to) : value;
      const to = clampToDb(next);
      return prev.to === to ? prev : { ...prev, to };
    };
    setFieldDates(updateFn);
    setYardDates(updateFn);
  }, [clampToDb]);

  const applyStatsDateRange = useCallback((dateRange, tab, mappingFromResponse) => {
    if (!dateRange || (tab !== 'field' && tab !== 'yard')) return;
    const minStr = toInputDate(dateRange.minDate);
    const maxStr = toInputDate(dateRange.maxDate);
    if (!minStr && !maxStr) return;

    const updateRange = (prev) => {
      const nextMin = [prev.min, minStr].filter(Boolean).sort()[0] || '';
      const nextMax = [prev.max, maxStr].filter(Boolean).sort().at(-1) || '';
      if (prev.min === nextMin && prev.max === nextMax) return prev;
      return { min: nextMin, max: nextMax };
    };
    setFieldDateRange(updateRange);
    setYardDateRange(updateRange);

    if (!fieldRangeSeededRef.current && minStr && maxStr) {
      fieldRangeSeededRef.current = true;
      yardRangeSeededRef.current = true;
      const mapping = mappingFromResponse && typeof mappingFromResponse === 'object' && Object.keys(mappingFromResponse).length
        ? mappingFromResponse
        : seasonMapping;
      const toIso = resolveDashboardToDate(null, maxStr);
      const ref = toIso ? new Date(`${toIso}T12:00:00`) : new Date();
      const std = getCockpitPresetDateRange('STD', ref, mapping);
      const next = {
        from: clampIso(std.from, minStr, maxStr),
        to: clampIso(std.to, minStr, maxStr),
      };
      setFieldDates(next);
      setYardDates(next);
      setRangePreset('STD');
      return;
    }

    const clampExisting = (prev) => {
      const from = prev.from ? clampIso(prev.from, minStr, maxStr) : minStr;
      const to = prev.to ? clampIso(prev.to, minStr, maxStr) : maxStr;
      if (prev.from === from && prev.to === to) return prev;
      return { from, to };
    };
    setFieldDates(clampExisting);
    setYardDates(clampExisting);
  }, [seasonMapping]);

  // Cockpit-style season compare labels from Season Mapping
  const seasonLabels = useMemo(() => {
    const refIso = dateTo || dbMaxDateStr || formatYMD(new Date());
    return getCockpitSeasonLabels(refIso, seasonMapping);
  }, [dateTo, dbMaxDateStr, seasonMapping]);

  /** Avoid setState when mapping is unchanged — otherwise params recreate and refetch forever. */
  const mergeSeasonMapping = useCallback((next) => {
    if (!next || typeof next !== 'object') return;
    setSeasonMapping((prev) => {
      try {
        if (JSON.stringify(prev) === JSON.stringify(next)) return prev;
      } catch {
        /* fall through */
      }
      return next;
    });
  }, []);

  useEffect(() => {
    api.get('/bi/settings')
      .then((r) => {
        if (r.data?.seasonMapping && typeof r.data.seasonMapping === 'object') {
          mergeSeasonMapping(r.data.seasonMapping);
        }
      })
      .catch(() => { });
  }, [mergeSeasonMapping]);

  const comparisonOptions = useMemo(() => {
    const refIso = dateTo || dbMaxDateStr || formatYMD(new Date());
    return buildCockpitComparisonOptions(rangePreset, seasonMapping, refIso, { omitPpOnStd: true });
  }, [rangePreset, seasonMapping, dateTo, dbMaxDateStr]);

  const markCompareSelected = useDefaultPreviousSeasonCompare(
    comparisonType,
    comparisonOptions,
    setComparisonType,
  );

  const onCompareSelect = useCallback((nextId) => {
    markCompareSelected();
    applyCockpitCompareSelection({
      nextId,
      fromDate: dateFrom,
      toDate: dateTo,
      rangePreset,
      seasonMapping,
      seasonLabels,
      dataMin: dbMinDateStr,
      dataMax: dbMaxDateStr,
      setComparisonType,
    });
  }, [dateFrom, dateTo, rangePreset, seasonMapping, seasonLabels, dbMinDateStr, dbMaxDateStr]);

  /** Resolve compare From–To (milling cockpit: STD = day 1→N). */
  const resolveCompareRange = useCallback((from, to) => {
    if (!from || !to) return null;
    const resolved = resolveCockpitCompareRange(
      from,
      to,
      comparisonType,
      seasonLabels,
      seasonMapping,
      rangePreset,
    );
    if (!resolved?.start || !resolved?.end) return null;
    return {
      from: resolved.start,
      to: resolved.end,
      label: resolved.label || (comparisonType === 'PP' ? 'Prev. Period' : ''),
    };
  }, [comparisonType, rangePreset, seasonLabels, seasonMapping]);

  const activeCompareRange = useMemo(
    () => resolveCompareRange(dateFrom, dateTo),
    [resolveCompareRange, dateFrom, dateTo],
  );

  const kpiCompareLabel = formatKpiComparePeriodLabel({
    label: activeCompareRange?.label,
    start: activeCompareRange?.from,
    end: activeCompareRange?.to,
  });
  const kpiTimeFilter = rangePreset === 'Custom' ? '' : rangePreset;
  const compareBadgeLabel = kpiCompareLabel ? `vs ${kpiCompareLabel}` : undefined;

  const cardPeriodInfo = useCallback((metric) => String(metric || '').trim(), []);

  // ─── Field live-data state ──────────────────────────────────────
  const [fieldTestType, setFieldTestType] = useState('All');
  const [testTypes, setTestTypes] = useState([]);
  const [fieldStats, setFieldStats] = useState(null);
  const [fieldTrend, setFieldTrend] = useState([]);
  const [fieldCondTrend, setFieldCondTrend] = useState([]);
  const [fieldCropCond, setFieldCropCond] = useState([]);
  const [fieldSoilType, setFieldSoilType] = useState([]);
  const [fieldLandType, setFieldLandType] = useState([]);
  const [fieldVariety, setFieldVariety] = useState([]);
  const [fieldLoading, setFieldLoading] = useState(false);

  const fieldParams = useMemo(() => {
    const p = new URLSearchParams();
    if (fieldDates.from) p.set('from', fieldDates.from);
    if (fieldDates.to) p.set('to', fieldDates.to);
    if (fieldTestType && fieldTestType !== 'All') p.set('testType', fieldTestType);
    const cmp = resolveCompareRange(fieldDates.from, fieldDates.to);
    if (cmp?.from) p.set('pyFrom', cmp.from);
    if (cmp?.to) p.set('pyTo', cmp.to);
    return p.toString() ? `?${p.toString()}` : '';
  }, [fieldDates.from, fieldDates.to, fieldTestType, resolveCompareRange]);

  const fetchFieldData = useCallback(async (signal) => {
    setFieldLoading(true);
    let keepLoading = false;
    try {
      const cfg = signal ? { signal } : undefined;
      const { data } = await api.get(`/bi/brix-field/dashboard${fieldParams}`, cfg);
      if (signal?.aborted) return;

      if (data.seasonMapping) mergeSeasonMapping(data.seasonMapping);
      if (data.dateRange) applyStatsDateRange(data.dateRange, 'field', data.seasonMapping);
      if (Array.isArray(data.testTypes) && data.testTypes.length) setTestTypes(data.testTypes);

      // First hit seeds From/To only — skip full chart work until dates exist
      if (data.seedOnly) {
        keepLoading = true;
        return;
      }

      setFieldStats(data.stats);
      setFieldTrend((data.trend || []).map((row) => ({ ...row, date: formatDdMmYyyy(row.date) || row.date })));
      setFieldCondTrend((data.conditionTrend || []).map((row) => ({ ...row, date: formatDdMmYyyy(row.date) || row.date })));

      const cropRaw = data.cropCondition || [];
      const colors = { Good: '#3b82f6', Diseased: '#ef4444', Dry: '#f59e0b' };
      setFieldCropCond(cropRaw.map((r) => ({
        ...r,
        name: r.condition,
        value: r.count,
        color: colors[r.condition] || '#94a3b8',
      })));

      setFieldSoilType(data.soilType || []);

      const landRaw = data.landType || [];
      const landColors = ['#1d4ed8', '#60a5fa', '#3b82f6', '#93c5fd'];
      setFieldLandType(landRaw.map((r, i) => ({
        ...r,
        value: r.samples,
        color: landColors[i % landColors.length],
      })));

      setFieldVariety(data.variety || []);
    } catch (e) {
      if (e?.name === 'CanceledError' || e?.code === 'ERR_CANCELED') return;
      console.error('Field data fetch failed', e);
    } finally {
      if (!signal?.aborted && !keepLoading) setFieldLoading(false);
    }
  }, [fieldParams, applyStatsDateRange, mergeSeasonMapping]);

  // Fetch Field charts only while that tab is active (debounced + abortable)
  useEffect(() => {
    if (activeTab !== 'field') return undefined;
    const ac = new AbortController();
    const t = setTimeout(() => {
      fetchFieldData(ac.signal);
    }, 80);
    return () => {
      clearTimeout(t);
      ac.abort();
    };
  }, [activeTab, fetchFieldData]);

  // ─── Yard live-data state ───────────────────────────────────────
  const [yardDelivery, setYardDelivery] = useState('All');
  const [deliveryPoints, setDeliveryPoints] = useState([]);
  const [yardStats, setYardStats] = useState(null);
  const [yardTrend, setYardTrend] = useState([]);
  const [yardVehicle, setYardVehicle] = useState([]);
  const [yardCondition, setYardCondition] = useState([]);
  const [yardCenters, setYardCenters] = useState([]);
  const [yardLoading, setYardLoading] = useState(false);

  // Build query string from filter state
  const yardParams = useMemo(() => {
    const p = new URLSearchParams();
    if (yardDates.from) p.set('from', yardDates.from);
    if (yardDates.to) p.set('to', yardDates.to);
    if (yardDelivery && yardDelivery !== 'All') p.set('deliveryPoint', yardDelivery);
    const cmp = resolveCompareRange(yardDates.from, yardDates.to);
    if (cmp?.from) p.set('pyFrom', cmp.from);
    if (cmp?.to) p.set('pyTo', cmp.to);
    return p.toString() ? `?${p.toString()}` : '';
  }, [yardDates.from, yardDates.to, yardDelivery, resolveCompareRange]);

  const fetchYardData = useCallback(async (signal) => {
    setYardLoading(true);
    let keepLoading = false;
    try {
      const cfg = signal ? { signal } : undefined;
      const { data } = await api.get(`/bi/brix-yard/dashboard${yardParams}`, cfg);
      if (signal?.aborted) return;

      if (data.seasonMapping) mergeSeasonMapping(data.seasonMapping);
      if (data.dateRange) applyStatsDateRange(data.dateRange, 'yard', data.seasonMapping);
      if (Array.isArray(data.deliveryPoints) && data.deliveryPoints.length) {
        setDeliveryPoints(data.deliveryPoints);
      }

      if (data.seedOnly) {
        keepLoading = true;
        return;
      }

      setYardStats(data.stats);
      setYardTrend((data.trend || []).map((row) => ({ ...row, date: formatDdMmYyyy(row.date) || row.date })));
      setYardVehicle(data.vehicle || []);

      const rawCond = data.condition || [];
      setYardCondition(rawCond.filter((r) => r.condition).map((r) => ({
        ...r,
        name: r.condition,
        value: r.count,
        color: CONDITION_COLORS[r.condition] || '#94a3b8',
      })));

      setYardCenters(data.centers || []);
    } catch (e) {
      if (e?.name === 'CanceledError' || e?.code === 'ERR_CANCELED') return;
      console.error('Yard data fetch failed', e);
    } finally {
      if (!signal?.aborted && !keepLoading) setYardLoading(false);
    }
  }, [yardParams, applyStatsDateRange, mergeSeasonMapping]);

  // Fetch Yard charts only while that tab is active (debounced + abortable)
  useEffect(() => {
    if (activeTab !== 'yard') return undefined;
    const ac = new AbortController();
    const t = setTimeout(() => {
      fetchYardData(ac.signal);
    }, 80);
    return () => {
      clearTimeout(t);
      ac.abort();
    };
  }, [activeTab, fetchYardData]);

  const handleQuickDate = (type) => {
    try {
      const toIso = resolveDashboardToDate(null, dbMaxDateStr);
      const today = toIso ? new Date(`${toIso}T12:00:00`) : new Date();
      if (type === 'Custom') {
        setRangePreset('Custom');
        return;
      }
      const { from, to } = getCockpitPresetDateRange(type, today, seasonMapping);
      setDateFrom(clampToDb(from));
      setDateTo(clampToDb(to));
      setRangePreset(type);
    } catch (err) {
      console.error('Error in handleQuickDate:', err);
    }
  };

  // ─── Shared chart colours ───────────────────────────────────────
  const tickColor = darkMode ? '#94a3b8' : '#64748b';
  const gridStroke = darkMode ? '#334155' : '#e2e8f0';
  const lineBlue = darkMode ? '#60a5fa' : '#2563eb';
  const lineDark = darkMode ? '#93c5fd' : '#1d4ed8';
  const brixExpandBase = {
    filePrefix: 'brix',
    dashboardLabel: BI_DASHBOARDS['/bi/brix-sampling'],
    periodLabel: rangePreset,
  };
  const openBrixChart = (cfg) => setExpandedChart({ ...brixExpandBase, ...cfg });

  // ─── Center-wise search ─────────────────────────────────────────
  const filteredCenters = useMemo(() =>
    yardCenters.filter(c =>
      (c.center || '').toLowerCase().includes(searchQuery.toLowerCase())
    ),
    [searchQuery, yardCenters]
  );

  return (
    <div className={`h-[calc(100vh-4rem)] max-h-[calc(100vh-4rem)] overflow-hidden flex flex-col ${darkMode ? 'dark bg-slate-950 text-slate-100' : 'bg-transparent text-slate-800'
      } transition-colors duration-200 font-sans`}>

      <div className="mb-2 flex shrink-0 flex-col gap-2 p-2 sm:p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <BiDashboardHeader
            title="Brix Sampling Analytics"
            subtitle="Field & Yard Intelligence · Crop Maturity"
            icon={MdGrass}
            iconColor="#059669"
            isDarkMode={darkMode}
            help
          />
          <div className="flex min-w-0 flex-wrap items-center gap-2 sm:gap-4">
            <BiCurrentSeasonChip toDate={dateTo} seasonMapping={seasonMapping} isDarkMode={darkMode} />
            <BiKeyMetricBox
              value={activeTab === 'field' ? (fieldStats?.totalSamples?.value ?? 0) : (yardStats?.totalSamples?.value ?? 0)}
              title={activeTab === 'field' ? "Field Samples" : "Yard Samples"}
              subtitle={rangePreset}
              isDarkMode={darkMode}
            />
          </div>
        </div>

        <BiFilterBarLayout isDarkMode={darkMode} setIsDarkMode={setDarkMode}>
          <div className={`flex min-w-0 w-full basis-full flex-wrap items-center gap-0.5 rounded-xl border p-0.5 sm:w-auto sm:basis-auto sm:flex-nowrap ${darkMode ? 'border-slate-700 bg-slate-800' : 'border-slate-200 bg-white'}`}>
            {[
              { id: 'field', icon: <Sprout className="w-3.5 h-3.5" />, label: 'Field Sampling' },
              { id: 'yard', icon: <Truck className="w-3.5 h-3.5" />, label: 'Yard Sampling' },
            ].map(t => (
              <button key={t.id} onClick={() => setActiveTab(t.id)}
                className={`shrink-0 flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1 text-[13px] font-black transition-all sm:px-2.5 sm:py-1.5 sm:text-sm ${
                  activeTab === t.id
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20'
                    : `text-slate-500 hover:text-slate-700 ${darkMode ? 'hover:bg-slate-700' : 'hover:bg-slate-50'}`
                }`}>
                {t.icon}{t.label}
              </button>
            ))}
          </div>

          <div className={`mx-0.5 hidden h-6 w-px shrink-0 sm:block ${darkMode ? 'bg-slate-600' : 'bg-slate-200'}`} />

          <div className={`flex shrink-0 flex-wrap items-center gap-1.5 rounded-xl border p-1 sm:gap-2 sm:p-1.5 ${darkMode ? 'border-slate-700 bg-slate-800' : 'border-slate-200 bg-white'}`}>
            {['WTD', 'MTD', 'STD'].map(type => (
              <button key={type} onClick={() => handleQuickDate(type)}
                className={`shrink-0 whitespace-nowrap rounded-lg px-2 py-1 text-[13px] font-black transition-all sm:px-2.5 sm:py-1.5 sm:text-sm ${
                  rangePreset === type
                    ? 'bg-blue-600 text-white shadow-md'
                    : `text-slate-500 hover:text-slate-700 ${darkMode ? 'hover:bg-slate-700' : 'hover:bg-slate-50'}`
                }`}>
                {type}
              </button>
            ))}
            <button type="button" onClick={() => handleQuickDate('Custom')}
              className={`shrink-0 whitespace-nowrap rounded-lg px-2 py-1 text-[13px] font-black transition-all sm:px-2.5 sm:py-1.5 sm:text-sm ${
                rangePreset === 'Custom'
                  ? 'bg-violet-600 text-white shadow-md shadow-violet-500/25'
                  : `text-slate-500 hover:text-slate-700 ${darkMode ? 'hover:bg-slate-700' : 'hover:bg-slate-50'}`
              }`}>
              Custom
            </button>
          </div>

          <div className="flex min-w-0 shrink-0 flex-wrap items-end gap-1.5 sm:gap-2">
            {activeTab === 'field' && (
              <div className="flex shrink-0 flex-col gap-0.5">
                <span className={`text-[12px] font-bold uppercase tracking-wide ${darkMode ? 'text-slate-500' : 'text-slate-400'}`}>Operation</span>
                <select value={fieldTestType} onChange={e => setFieldTestType(e.target.value)}
                  className={`w-[6rem] min-w-0 rounded-lg border px-1.5 py-1 text-[13px] font-semibold shadow-sm focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500 sm:w-[7.25rem] sm:px-2 sm:py-1.5 sm:text-sm ${
                    darkMode ? 'border-slate-600 bg-slate-900 text-slate-100' : 'border-slate-200 bg-white text-slate-800'
                  }`}>
                  <option value="All">All</option>
                  {testTypes.map(tt => <option key={tt} value={tt}>{tt}</option>)}
                </select>
              </div>
            )}

            {activeTab === 'yard' && (
              <div className="flex shrink-0 flex-col gap-0.5">
                <span className={`text-[12px] font-bold uppercase tracking-wide ${darkMode ? 'text-slate-500' : 'text-slate-400'}`}>Point</span>
                <select value={yardDelivery} onChange={e => setYardDelivery(e.target.value)}
                  className={`w-[6rem] min-w-0 rounded-lg border px-1.5 py-1 text-[13px] font-semibold shadow-sm focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500 sm:w-[7.25rem] sm:px-2 sm:py-1.5 sm:text-sm ${
                    darkMode ? 'border-slate-600 bg-slate-900 text-slate-100' : 'border-slate-200 bg-white text-slate-800'
                  }`}>
                  <option value="All">All</option>
                  {deliveryPoints.map(dp => <option key={dp} value={dp}>{dp}</option>)}
                </select>
              </div>
            )}

            <div className={`mx-0.5 hidden h-6 w-px shrink-0 sm:block ${darkMode ? 'bg-slate-600' : 'bg-slate-200'}`} />

            <div className="flex shrink-0 flex-col gap-0.5">
              <span className={`text-[12px] font-bold uppercase tracking-wide ${darkMode ? 'text-slate-500' : 'text-slate-400'}`}>From</span>
              <DdMmYyyyDateInput value={dateFrom}
                min={dbMinDateStr || undefined}
                max={(dateTo && dbMaxDateStr ? (dateTo < dbMaxDateStr ? dateTo : dbMaxDateStr) : (dateTo || dbMaxDateStr)) || undefined}
                onChange={e => { setDateFrom(clampToDb(e.target.value)); setRangePreset('Custom'); }}
                className={`bi-date-input min-w-0 rounded-lg border px-1.5 py-1 text-[13px] font-semibold shadow-sm focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500 sm:px-2 sm:py-1.5 sm:text-sm ${
                  darkMode ? 'border-slate-600 bg-slate-900 text-slate-100 [color-scheme:dark]' : 'border-slate-200 bg-white text-slate-800'
                }`} />
            </div>
            <div className="flex shrink-0 flex-col gap-0.5">
              <span className={`text-[12px] font-bold uppercase tracking-wide ${darkMode ? 'text-slate-500' : 'text-slate-400'}`}>To</span>
              <DdMmYyyyDateInput value={dateTo}
                min={(dateFrom && dbMinDateStr ? (dateFrom > dbMinDateStr ? dateFrom : dbMinDateStr) : (dateFrom || dbMinDateStr)) || undefined}
                max={dbMaxDateStr || undefined}
                onChange={e => { setDateTo(clampToDb(e.target.value)); setRangePreset('Custom'); }}
                className={`bi-date-input min-w-0 rounded-lg border px-1.5 py-1 text-[13px] font-semibold shadow-sm focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500 sm:px-2 sm:py-1.5 sm:text-sm ${
                  darkMode ? 'border-slate-600 bg-slate-900 text-slate-100 [color-scheme:dark]' : 'border-slate-200 bg-white text-slate-800'
                }`} />
            </div>
          </div>

          <div className={`flex min-w-0 shrink-0 flex-wrap items-center gap-1.5 rounded-xl border p-1 sm:gap-2 sm:p-1.5 ${darkMode ? 'border-slate-700 bg-slate-800' : 'border-slate-200 bg-white'}`}>
            <span className={`ml-0.5 shrink-0 text-[12px] font-bold uppercase tracking-wide sm:ml-1 sm:text-[13px] ${darkMode ? 'text-slate-500' : 'text-slate-400'}`}>
              Compare
            </span>
            <div className="flex min-w-0 flex-wrap gap-0.5 sm:gap-1">
              {comparisonOptions.map((comp) => (
                <button
                  key={comp.id}
                  type="button"
                  onClick={() => onCompareSelect(comp.id)}
                  className={`shrink-0 whitespace-nowrap rounded-lg px-2 py-1 text-[13px] font-black transition-all sm:px-2.5 sm:py-1.5 sm:text-sm ${
                    comparisonType === comp.id
                      ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20'
                      : `text-slate-500 hover:text-slate-700 ${darkMode ? 'hover:bg-slate-700' : 'hover:bg-slate-50'}`
                  }`}
                >
                  {comp.label}
                </button>
              ))}
            </div>
          </div>
        </BiFilterBarLayout>
      </div>

      {/* ── Main Dashboard Body ── */}
      <main className="relative min-h-0 w-full flex-1 overflow-hidden">

        {/* ── Loading Overlay ── */}
        {((activeTab === 'field' && fieldLoading) || (activeTab === 'yard' && yardLoading)) && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-white/70 dark:bg-slate-950/70 backdrop-blur-sm rounded-xl transition-opacity duration-300">
            <div className="relative">
              <div className="w-12 h-12 rounded-full border-4 border-slate-200 dark:border-slate-700 border-t-blue-500 dark:border-t-blue-400 animate-spin" />
            </div>
            <p className="mt-3 text-sm font-bold text-slate-500 dark:text-slate-400 tracking-wider uppercase animate-pulse">
              Loading {activeTab === 'field' ? 'Field' : 'Yard'} Data…
            </p>
          </div>
        )}

        <DashboardFit layoutKey={`${activeTab}-${fieldLoading}-${yardLoading}-${yardVehicle.length}-${fieldCropCond.length}`}>

            {/* ════════════════════════════════════════════════════
                FIELD TAB  — Matching reference mockup design
            ════════════════════════════════════════════════════ */}
            {activeTab === 'field' && (
              <div className="flex flex-col gap-2.5">

                {/* ── Top KPI Row ── */}
                <div className="shrink-0 grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-2.5">
                  <BiKpiCard
                    title="AVG MID BRIX %"
                    value={parseFloat(fieldStats?.avgMidBrix?.value ?? 0)}
                    pyValue={fieldStats?.avgMidBrix?.pyValue != null ? Number(fieldStats.avgMidBrix.pyValue) : undefined}
                    unit="%"
                    definition={cardPeriodInfo('Average Middle Brix % from field samples.')}
                    comparisonLabel={kpiCompareLabel || 'Prev. Period'}
                    timeFilter={kpiTimeFilter}
                    isDarkMode={darkMode}
                    chartData={fieldTrend}
                    dataKey="midBrix"
                    chartType="area"
                    chartColor="#10b981"
                    formatValue={(v) => v.toFixed(2)}
                  />
                  <BiKpiCard
                    title="AVERAGE MATURITY"
                    value={parseFloat(fieldStats?.avgMaturity?.value ?? 0)}
                    pyValue={fieldStats?.avgMaturity?.pyValue != null ? Number(fieldStats.avgMaturity.pyValue) : undefined}
                    unit="ratio"
                    definition={cardPeriodInfo('Average maturity ratio (Top Brix ÷ Bottom Brix) from field samples.')}
                    comparisonLabel={kpiCompareLabel || 'Prev. Period'}
                    timeFilter={kpiTimeFilter}
                    isDarkMode={darkMode}
                    chartData={fieldTrend}
                    dataKey="avgMaturity"
                    chartType="line"
                    chartColor="#6366f1"
                    formatValue={(v) => v.toFixed(2)}
                  />
                  <BiKpiCard
                    title="TOTAL SAMPLES"
                    value={parseFloat(fieldStats?.totalSamples?.value ?? 0)}
                    pyValue={fieldStats?.totalSamples?.pyValue != null ? Number(fieldStats.totalSamples.pyValue) : undefined}
                    unit="samples"
                    definition={cardPeriodInfo('Count of field brix sampling records.')}
                    comparisonLabel={kpiCompareLabel || 'Prev. Period'}
                    timeFilter={kpiTimeFilter}
                    isDarkMode={darkMode}
                    chartData={fieldTrend}
                    dataKey="totalSamples"
                    chartType="area"
                    chartColor="#3b82f6"
                    formatValue={(v) => Math.round(v).toLocaleString()}
                  />
                  <BiKpiCard
                    title={`BOTTOM BRIX < ${fieldStats?.brixThreshold ?? 18}%`}
                    value={parseFloat(fieldStats?.pctBottomBrixLt18?.value ?? 0)}
                    pyValue={fieldStats?.pctBottomBrixLt18?.pyValue != null ? Number(fieldStats.pctBottomBrixLt18.pyValue) : undefined}
                    unit="%"
                    inverseColor
                    definition={cardPeriodInfo(`% of field samples with Bottom Brix below ${fieldStats?.brixThreshold ?? 18}.`)}
                    comparisonLabel={kpiCompareLabel || 'Prev. Period'}
                    timeFilter={kpiTimeFilter}
                    isDarkMode={darkMode}
                    chartData={fieldTrend}
                    dataKey="pctBottomBrixLt18"
                    chartType="area"
                    chartColor="#f59e0b"
                    formatValue={(v) => v.toFixed(1)}
                  />
                </div>

                {/* ── Top Main Section Row (Brix Trend Across Sections + Crop Health & Land Classification) ── */}
                <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-12 lg:h-[300px]">

                  {/* Left: Brix Trend Across Plant Sections (~60% / col-span-7) */}
                  <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-3 shadow-sm flex flex-col justify-between min-h-[260px] lg:min-h-0">
                    <div className="flex flex-col gap-1.5 sm:flex-row sm:items-start sm:justify-between mb-1">
                      <div className="min-w-0">
                        <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                          <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0"></span>
                          Brix Trend Across Plant Sections
                          <BiInfoTooltip
                            definition={cardPeriodInfo('Daily average Top / Middle / Bottom Brix from field samples.')}
                            isDarkMode={darkMode}
                          />
                        </h3>
                        <p className="text-[13px] text-slate-500 dark:text-slate-400">Top, Middle &amp; Bottom cane stalk sweetness</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[12px] sm:text-[13px] font-bold shrink-0">
                        <span className="flex items-center gap-1 text-amber-500"><span className="w-2 h-2 rounded-full bg-amber-500"></span>Bottom</span>
                        <span className="flex items-center gap-1 text-emerald-500"><span className="w-2 h-2 rounded-full bg-emerald-500"></span>Middle</span>
                        <span className="flex items-center gap-1 text-indigo-500"><span className="w-2 h-2 rounded-full bg-indigo-500"></span>Top</span>
                        <CompareRangeBadge label={kpiCompareLabel} isDarkMode={darkMode} />
                        <ChartCardToolbar
                          compact
                          isDarkMode={darkMode}
                          onExpand={() => {
                            const rows = fieldTrend;
                            openBrixChart({
                              title: 'Brix Trend Across Plant Sections',
                              data: rows,
                              csvColumns: [
                                { key: 'date', label: 'Date' },
                                { key: 'bottomBrix', label: 'Bottom Brix' },
                                { key: 'midBrix', label: 'Mid Brix' },
                                { key: 'topBrix', label: 'Top Brix' },
                              ],
                              plot: (
                                <ResponsiveContainer width="100%" height="100%">
                                  <LineChart data={rows} margin={{ top: 5, right: 10, left: -25, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} opacity={0.5} />
                                    <XAxis dataKey="date" tickLine={false} tick={{ fontSize: 12, fill: tickColor }} tickFormatter={(d) => formatDdMmYyyy(d)} />
                                    <YAxis tickLine={false} tick={{ fontSize: 12, fill: tickColor }} domain={[0, 35]} />
                                    <Tooltip content={<CustomChartTooltip darkMode={darkMode} />} />
                                    <Line type="monotone" dataKey="bottomBrix" name="Bottom Brix" stroke="#eab308" strokeWidth={2.5} dot={{ r: 2 }} />
                                    <Line type="monotone" dataKey="midBrix" name="Mid Brix" stroke="#22c55e" strokeWidth={2.5} dot={{ r: 2.5 }} />
                                    <Line type="monotone" dataKey="topBrix" name="Top Brix" stroke="#6366f1" strokeWidth={2.5} dot={{ r: 2 }} />
                                  </LineChart>
                                </ResponsiveContainer>
                              ),
                            });
                          }}
                        />
                      </div>
                    </div>
                    <div className="flex-1 min-h-[200px] w-full lg:min-h-[140px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={fieldTrend} margin={{ top: 5, right: 10, left: -25, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} opacity={0.5} />
                          <XAxis dataKey="date" tickLine={false} tick={{ fontSize: 12, fill: tickColor }} tickFormatter={(d) => formatDdMmYyyy(d)} />
                          <YAxis tickLine={false} tick={{ fontSize: 12, fill: tickColor }} domain={[0, 35]} />
                          <Tooltip content={<CustomChartTooltip darkMode={darkMode} />} />
                          <Line type="monotone" dataKey="bottomBrix" name="Bottom Brix" stroke="#eab308" strokeWidth={2.5} dot={{ r: 2 }} />
                          <Line type="monotone" dataKey="midBrix" name="Mid Brix" stroke="#22c55e" strokeWidth={2.5} dot={{ r: 2.5 }} />
                          <Line type="monotone" dataKey="topBrix" name="Top Brix" stroke="#6366f1" strokeWidth={2.5} dot={{ r: 2 }} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  {/* Right: Crop Health & Land Classification (Divided Vertically into 2 Side-by-Side Cards) */}
                  <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-2.5 lg:min-h-0">
                    {/* Left Vertical Card: Crop Standing & Health */}
                    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-2.5 shadow-sm flex flex-col justify-between min-h-[260px] lg:min-h-0">
                      <div className="flex items-center justify-between mb-0.5">
                        <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5 truncate">
                          <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0"></span>
                          Crop Standing
                          <BiInfoTooltip
                            definition={cardPeriodInfo('Field sample counts by crop condition (Good / Diseased).')}
                            isDarkMode={darkMode}
                          />
                        </h3>
                        <div className="flex items-center gap-1">
                          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">HEALTH</span>
                          <CompareRangeBadge label={kpiCompareLabel} isDarkMode={darkMode} />
                        <ChartCardToolbar
                            compact
                            isDarkMode={darkMode}
                            onExpand={() => {
                              const rows = fieldCropCond;
                              openBrixChart({
                                title: 'Crop Standing',
                                data: rows,
                                csvColumns: [
                                  { key: 'name', label: 'Condition' },
                                  { key: 'value', label: 'Count' },
                                ],
                                plot: (
                                  <ResponsiveContainer width="100%" height="100%">
                                    <PieChart>
                                      <Pie data={rows} cx="50%" cy="50%" innerRadius={80} outerRadius={130} dataKey="value" nameKey="name">
                                        {rows.map((entry, i) => (
                                          <Cell key={`cc-m-${i}`} fill={entry.color || '#3b82f6'} />
                                        ))}
                                      </Pie>
                                      <Tooltip content={<CustomChartTooltip darkMode={darkMode} />} />
                                      <Legend />
                                    </PieChart>
                                  </ResponsiveContainer>
                                ),
                              });
                            }}
                          />
                        </div>
                      </div>

                      {(() => {
                        const cropTotal = fieldCropCond.reduce((s, r) => s + (Number(r.value) || 0), 0);
                        const goodRow = fieldCropCond.find((r) => String(r.name || r.condition || '').toLowerCase() === 'good');
                        const diseasedRow = fieldCropCond.find((r) => String(r.name || r.condition || '').toLowerCase() === 'diseased');
                        const goodCount = Number(goodRow?.value) || 0;
                        const diseasedCount = Number(diseasedRow?.value) || 0;
                        const goodPct = cropTotal > 0 ? (goodCount / cropTotal) * 100 : 0;
                        const diseasedPct = cropTotal > 0 ? (diseasedCount / cropTotal) * 100 : 0;
                        const fmtCount = (n) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 1 : 2).replace(/\.?0+$/, '')}K` : String(n));
                        return (
                          <>
                      <div className="flex-1 w-full relative flex items-center justify-center min-h-[175px] sm:min-h-[190px]">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie data={fieldCropCond.length ? fieldCropCond : [{ name: 'None', value: 1, color: '#e2e8f0' }]} cx="50%" cy="50%" innerRadius={62} outerRadius={95} dataKey="value">
                              {(fieldCropCond.length ? fieldCropCond : [{ color: '#e2e8f0' }]).map((entry, i) => (
                                <Cell key={`cc-${i}`} fill={entry.color || '#3b82f6'} />
                              ))}
                            </Pie>
                            <Tooltip content={<CustomChartTooltip darkMode={darkMode} />} />
                          </PieChart>
                        </ResponsiveContainer>
                        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                          <span className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                            {cropTotal > 0 ? `${goodPct.toFixed(1)}%` : '0%'}
                          </span>
                          <span className="text-[13px] font-bold text-emerald-600">{cropTotal > 0 ? 'Good' : 'No data'}</span>
                        </div>
                      </div>

                      <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800 space-y-1 text-[12px] font-bold">
                        <div className="flex items-center justify-between p-1 rounded bg-slate-50 dark:bg-slate-800/50">
                          <span className="text-slate-500 font-medium">Good:</span>
                          <span className="text-blue-600 font-extrabold">{fmtCount(goodCount)} ({goodPct.toFixed(1)}%)</span>
                        </div>
                        <div className="flex items-center justify-between p-1 rounded bg-slate-50 dark:bg-slate-800/50">
                          <span className="text-slate-500 font-medium">Diseased:</span>
                          <span className="text-rose-600 font-extrabold">{fmtCount(diseasedCount)} ({diseasedPct.toFixed(1)}%)</span>
                        </div>
                      </div>
                          </>
                        );
                      })()}
                    </div>

                    {/* Right Vertical Card: Land Topography */}
                    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-2.5 shadow-sm flex flex-col justify-between min-h-[260px] lg:min-h-0">
                      <div className="flex items-center justify-between mb-0.5">
                        <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5 truncate">
                          <span className="w-2 h-2 rounded-full bg-indigo-500 shrink-0"></span>
                          Land Topography
                          <BiInfoTooltip
                            definition={cardPeriodInfo('Field sample counts by land type (Upland / Lowland).')}
                            isDarkMode={darkMode}
                          />
                        </h3>
                        <div className="flex items-center gap-1">
                          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">TYPE</span>
                          <CompareRangeBadge label={kpiCompareLabel} isDarkMode={darkMode} />
                        <ChartCardToolbar
                            compact
                            isDarkMode={darkMode}
                            onExpand={() => {
                              const rows = fieldLandType;
                              openBrixChart({
                                title: 'Land Topography',
                                data: rows,
                                csvColumns: [
                                  { key: 'name', label: 'Type' },
                                  { key: 'value', label: 'Value' },
                                ],
                                plot: (
                                  <ResponsiveContainer width="100%" height="100%">
                                    <PieChart>
                                      <Pie data={rows} cx="50%" cy="50%" outerRadius={130} dataKey="value" nameKey="name">
                                        {rows.map((entry, i) => (
                                          <Cell key={`lt-m-${i}`} fill={entry.color || (i === 0 ? '#6366f1' : '#06b6d4')} />
                                        ))}
                                      </Pie>
                                      <Tooltip content={<CustomChartTooltip darkMode={darkMode} />} />
                                      <Legend />
                                    </PieChart>
                                  </ResponsiveContainer>
                                ),
                              });
                            }}
                          />
                        </div>
                      </div>

                      {(() => {
                        const landTotal = fieldLandType.reduce((s, r) => s + (Number(r.value) || Number(r.samples) || 0), 0);
                        const findLand = (label) => fieldLandType.find((r) => String(r.name || '').toLowerCase().includes(label));
                        const upland = findLand('upland');
                        const lowland = findLand('lowland');
                        const uplandCount = Number(upland?.value ?? upland?.samples) || 0;
                        const lowlandCount = Number(lowland?.value ?? lowland?.samples) || 0;
                        const uplandPct = landTotal > 0 ? (uplandCount / landTotal) * 100 : 0;
                        const lowlandPct = landTotal > 0 ? (lowlandCount / landTotal) * 100 : 0;
                        const fmtCount = (n) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 1 : 2).replace(/\.?0+$/, '')}K` : String(n));
                        const pieRows = fieldLandType.length
                          ? fieldLandType
                          : [{ name: 'None', value: 1, color: '#e2e8f0' }];
                        return (
                          <>
                      <div className="flex-1 w-full flex items-center justify-center min-h-[175px] sm:min-h-[190px]">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie data={pieRows} cx="50%" cy="50%" outerRadius={95} dataKey="value">
                              {pieRows.map((entry, i) => (
                                <Cell key={`lt-${i}`} fill={entry.color || (i === 0 ? '#6366f1' : '#06b6d4')} />
                              ))}
                            </Pie>
                            <Tooltip content={<CustomChartTooltip darkMode={darkMode} />} />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>

                      <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800 space-y-1 text-[12px] font-bold">
                        <div className="flex items-center justify-between p-1 rounded bg-slate-50 dark:bg-slate-800/50">
                          <span className="text-slate-500 font-medium">Upland:</span>
                          <span className="text-indigo-600 font-extrabold">{uplandPct.toFixed(0)}% ({fmtCount(uplandCount)})</span>
                        </div>
                        <div className="flex items-center justify-between p-1 rounded bg-slate-50 dark:bg-slate-800/50">
                          <span className="text-slate-500 font-medium">Lowland:</span>
                          <span className="text-cyan-600 font-extrabold">{lowlandPct.toFixed(0)}% ({fmtCount(lowlandCount)})</span>
                        </div>
                      </div>
                          </>
                        );
                      })()}
                    </div>
                  </div>
                </div>

                {/* ── Bottom Grid Row (3 Columns: Hydration Trend, Soil Type Combo, Variety Combo) ── */}
                <div className="shrink-0 grid grid-cols-1 gap-2.5 md:grid-cols-12 lg:h-[260px]">

                  {/* Col 1: Brix Trend - Hydration & Field Condition (~45% / col-span-5) */}
                  <div className="md:col-span-5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-2.5 shadow-sm flex flex-col justify-between min-h-[240px] lg:min-h-0">
                    <div className="flex flex-col gap-1.5 sm:flex-row sm:items-start sm:justify-between mb-0.5">
                      <div className="min-w-0">
                        <h3 className="text-sm font-extrabold text-slate-900 dark:text-white flex flex-wrap items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-cyan-500 shrink-0"></span>
                          Brix Trend - Hydration &amp; Field Condition
                          <BiInfoTooltip
                            definition={cardPeriodInfo('Daily mid-brix by field hydration (No Water / Waterlogged / Avg).')}
                            isDarkMode={darkMode}
                          />
                        </h3>
                        <p className="text-[12px] text-slate-500 dark:text-slate-400">Impact of Waterlogged vs Regular Irrigation</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[12px] font-bold shrink-0">
                        <span className="text-amber-500">■ No Water</span>
                        <span className="text-slate-400">-- Avg</span>
                        <span className="text-cyan-500">■ Waterlogged</span>
                        <CompareRangeBadge label={kpiCompareLabel} isDarkMode={darkMode} />
                        <ChartCardToolbar
                          compact
                          isDarkMode={darkMode}
                          onExpand={() => openBrixChart({
                            title: 'Brix Trend - Hydration & Field Condition',
                            data: fieldCondTrend,
                            csvColumns: [
                              { key: 'date', label: 'Date' },
                              { key: 'noWater', label: 'No Water' },
                              { key: 'overallAvg', label: 'Avg' },
                              { key: 'waterlogged', label: 'Waterlogged' },
                            ],
                            plot: (
                              <ResponsiveContainer width="100%" height="100%">
                                <LineChart data={fieldCondTrend} margin={{ top: 2, right: 10, left: -25, bottom: 0 }}>
                                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} opacity={0.5} />
                                  <XAxis dataKey="date" tickLine={false} tick={{ fontSize: 11, fill: tickColor }} tickFormatter={(d) => formatDdMmYyyy(d)} />
                                  <YAxis tickLine={false} tick={{ fontSize: 11, fill: tickColor }} domain={[0, 25]} />
                                  <Tooltip content={<CustomChartTooltip darkMode={darkMode} />} />
                                  <Line type="monotone" dataKey="noWater" name="No Water" stroke="#f59e0b" strokeWidth={2} dot={{ r: 2 }} connectNulls={true} />
                                  <Line type="monotone" dataKey="overallAvg" name="Avg" stroke="#94a3b8" strokeWidth={1.5} strokeDasharray="3 3" dot={false} />
                                  <Line type="monotone" dataKey="waterlogged" name="Waterlogged" stroke="#06b6d4" strokeWidth={2} dot={{ r: 2 }} connectNulls={true} />
                                </LineChart>
                              </ResponsiveContainer>
                            ),
                          })}
                        />
                      </div>
                    </div>
                    <div className="flex-1 w-full min-h-[180px] lg:min-h-0">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={fieldCondTrend} margin={{ top: 2, right: 10, left: -25, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} opacity={0.5} />
                          <XAxis dataKey="date" tickLine={false} tick={{ fontSize: 11, fill: tickColor }} tickFormatter={(d) => formatDdMmYyyy(d)} />
                          <YAxis tickLine={false} tick={{ fontSize: 11, fill: tickColor }} domain={[0, 25]} />
                          <Tooltip content={<CustomChartTooltip darkMode={darkMode} />} />
                          <Line type="monotone" dataKey="noWater" name="No Water" stroke="#f59e0b" strokeWidth={2} dot={{ r: 2 }} connectNulls={true} />
                          <Line type="monotone" dataKey="overallAvg" name="Avg" stroke="#94a3b8" strokeWidth={1.5} strokeDasharray="3 3" dot={false} />
                          <Line type="monotone" dataKey="waterlogged" name="Waterlogged" stroke="#06b6d4" strokeWidth={2} dot={{ r: 2 }} connectNulls={true} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  {/* Col 2: Maturity by Soil Type (~27% / col-span-3) */}
                  <div className="md:col-span-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-2.5 shadow-sm flex flex-col justify-between min-h-[240px] lg:min-h-0">
                    <div className="flex flex-wrap items-center justify-between gap-1 mb-0.5">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1">
                        Maturity by Soil Type
                        <BiInfoTooltip
                          definition={cardPeriodInfo('Sample count and average maturity by soil type.')}
                          isDarkMode={darkMode}
                        />
                      </h3>
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="text-[12px] text-slate-400">Count &amp; Ratio</span>
                        <CompareRangeBadge label={kpiCompareLabel} isDarkMode={darkMode} />
                        <ChartCardToolbar
                          compact
                          isDarkMode={darkMode}
                          onExpand={() => {
                            const rows = fieldSoilType;
                            openBrixChart({
                              title: 'Maturity by Soil Type',
                              data: rows,
                              csvColumns: [
                                { key: 'soil', label: 'Soil' },
                                { key: 'samples', label: 'Samples' },
                                { key: 'maturity', label: 'Maturity' },
                              ],
                              plot: (
                                <ResponsiveContainer width="100%" height="100%">
                                  <ComposedChart data={rows} margin={{ top: 4, right: 0, left: -25, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} opacity={0.5} />
                                    <XAxis dataKey="soil" tickLine={false} tick={{ fontSize: 11, fill: tickColor }} />
                                    <YAxis yAxisId="left" tickLine={false} tick={{ fontSize: 11, fill: tickColor }} />
                                    <YAxis yAxisId="right" orientation="right" domain={[0.8, 1.2]} tickLine={false} tick={{ fontSize: 11, fill: tickColor }} />
                                    <Tooltip content={<CustomChartTooltip darkMode={darkMode} />} />
                                    <Bar yAxisId="left" dataKey="samples" name="Samples" fill="#818cf8" opacity={0.3} radius={[3, 3, 0, 0]} />
                                    <Line yAxisId="right" type="monotone" dataKey="maturity" name="Maturity" stroke="#3b82f6" strokeWidth={2} dot={{ r: 3, fill: '#3b82f6' }} />
                                  </ComposedChart>
                                </ResponsiveContainer>
                              ),
                            });
                          }}
                        />
                      </div>
                    </div>
                    <div className="flex-1 w-full min-h-[180px] lg:min-h-0">
                      <ResponsiveContainer width="100%" height="100%">
                        <ComposedChart data={fieldSoilType} margin={{ top: 4, right: 0, left: -25, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} opacity={0.5} />
                          <XAxis dataKey="soil" tickLine={false} tick={{ fontSize: 11, fill: tickColor }} />
                          <YAxis yAxisId="left" tickLine={false} tick={{ fontSize: 11, fill: tickColor }} />
                          <YAxis yAxisId="right" orientation="right" domain={[0.8, 1.2]} tickLine={false} tick={{ fontSize: 11, fill: tickColor }} />
                          <Tooltip content={<CustomChartTooltip darkMode={darkMode} />} />
                          <Bar yAxisId="left" dataKey="samples" name="Samples" fill="#818cf8" opacity={0.3} radius={[3, 3, 0, 0]} />
                          <Line yAxisId="right" type="monotone" dataKey="maturity" name="Maturity" stroke="#3b82f6" strokeWidth={2} dot={{ r: 3, fill: '#3b82f6' }} />
                        </ComposedChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  {/* Col 3: Maturity by Crop Variety (~28% / col-span-4) */}
                  <div className="md:col-span-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-2.5 shadow-sm flex flex-col justify-between min-h-[240px] lg:min-h-0">
                    <div className="flex flex-wrap items-center justify-between gap-1 mb-0.5">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1">
                        Maturity by Crop Variety
                        <BiInfoTooltip
                          definition={cardPeriodInfo('Sample count and average maturity by crop variety.')}
                          isDarkMode={darkMode}
                        />
                      </h3>
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="text-[12px] text-slate-400">Cultivars</span>
                        <CompareRangeBadge label={kpiCompareLabel} isDarkMode={darkMode} />
                        <ChartCardToolbar
                          compact
                          isDarkMode={darkMode}
                          onExpand={() => {
                            const rows = fieldVariety;
                            openBrixChart({
                              title: 'Maturity by Crop Variety',
                              data: rows,
                              csvColumns: [
                                { key: 'variety', label: 'Variety' },
                                { key: 'samples', label: 'Samples' },
                                { key: 'maturity', label: 'Maturity' },
                              ],
                              plot: (
                                <ResponsiveContainer width="100%" height="100%">
                                  <ComposedChart data={rows} margin={{ top: 4, right: 0, left: -25, bottom: 0 }}>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} opacity={0.5} />
                                    <XAxis dataKey="variety" tickLine={false} tick={{ fontSize: 11, fill: tickColor }} />
                                    <YAxis yAxisId="left" tickLine={false} tick={{ fontSize: 11, fill: tickColor }} />
                                    <YAxis yAxisId="right" orientation="right" domain={[0.8, 1.2]} tickLine={false} tick={{ fontSize: 11, fill: tickColor }} />
                                    <Tooltip content={<CustomChartTooltip darkMode={darkMode} />} />
                                    <Bar yAxisId="left" dataKey="samples" name="Samples" fill="#818cf8" opacity={0.3} radius={[3, 3, 0, 0]} />
                                    <Line yAxisId="right" type="monotone" dataKey="maturity" name="Maturity" stroke="#3b82f6" strokeWidth={2} dot={{ r: 2.5, fill: '#3b82f6' }} />
                                  </ComposedChart>
                                </ResponsiveContainer>
                              ),
                            });
                          }}
                        />
                      </div>
                    </div>
                    <div className="flex-1 w-full min-h-[180px] lg:min-h-0">
                      <ResponsiveContainer width="100%" height="100%">
                        <ComposedChart data={fieldVariety} margin={{ top: 4, right: 0, left: -25, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} opacity={0.5} />
                          <XAxis dataKey="variety" tickLine={false} tick={{ fontSize: 11, fill: tickColor }} />
                          <YAxis yAxisId="left" tickLine={false} tick={{ fontSize: 11, fill: tickColor }} />
                          <YAxis yAxisId="right" orientation="right" domain={[0.8, 1.2]} tickLine={false} tick={{ fontSize: 11, fill: tickColor }} />
                          <Tooltip content={<CustomChartTooltip darkMode={darkMode} />} />
                          <Bar yAxisId="left" dataKey="samples" name="Samples" fill="#818cf8" opacity={0.3} radius={[3, 3, 0, 0]} />
                          <Line yAxisId="right" type="monotone" dataKey="maturity" name="Maturity" stroke="#3b82f6" strokeWidth={2} dot={{ r: 2.5, fill: '#3b82f6' }} />
                        </ComposedChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                </div>

              </div>
            )}

            {/* ════════════════════════════════════════════════════
                YARD TAB  — Live data from Power BI formulas
            ════════════════════════════════════════════════════ */}
            {activeTab === 'yard' && (
              <div className="flex flex-col gap-2.5">

                {/* KPI Cards — 5 primary measures */}
                <div className="shrink-0 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                  <BiKpiCard
                    title="TOTAL SAMPLES"
                    value={parseFloat(yardStats?.totalSamples?.value ?? 0)}
                    pyValue={yardStats?.totalSamples?.pyValue != null ? Number(yardStats.totalSamples.pyValue) : undefined}
                    unit="samples"
                    definition={cardPeriodInfo('Count of yard brix sampling records (one sample per form row).')}
                    comparisonLabel={kpiCompareLabel || 'Prev. Period'}
                    timeFilter={kpiTimeFilter}
                    isDarkMode={darkMode}
                    chartData={yardTrend}
                    dataKey="totalSamples"
                    chartType="area"
                    chartColor="#3b82f6"
                    formatValue={(v) => Math.round(v).toLocaleString()}
                  />
                  <BiKpiCard
                    title="AVG MIDDLE BRIX %"
                    value={parseFloat(yardStats?.avgBrix?.value ?? 0)}
                    pyValue={yardStats?.avgBrix?.pyValue != null ? Number(yardStats.avgBrix.pyValue) : undefined}
                    unit="%"
                    definition={cardPeriodInfo('Average Middle Brix % from yard samples.')}
                    comparisonLabel={kpiCompareLabel || 'Prev. Period'}
                    timeFilter={kpiTimeFilter}
                    isDarkMode={darkMode}
                    chartData={yardTrend}
                    dataKey="avgBrix"
                    chartType="line"
                    chartColor="#10b981"
                    formatValue={(v) => v.toFixed(2)}
                  />
                  <BiKpiCard
                    title={`MIDDLE BRIX > ${yardStats?.brixThreshold ?? 18}`}
                    value={parseFloat(yardStats?.pctBrixGt18?.value ?? 0)}
                    pyValue={yardStats?.pctBrixGt18?.pyValue != null ? Number(yardStats.pctBrixGt18.pyValue) : undefined}
                    unit="%"
                    definition={cardPeriodInfo(`% of yard samples with Middle Brix above ${yardStats?.brixThreshold ?? 18}.`)}
                    comparisonLabel={kpiCompareLabel || 'Prev. Period'}
                    timeFilter={kpiTimeFilter}
                    isDarkMode={darkMode}
                    chartData={yardTrend}
                    dataKey="pctBrixGt18"
                    chartType="area"
                    chartColor="#6366f1"
                    formatValue={(v) => v.toFixed(1)}
                  />
                  <BiKpiCard
                    title="DISEASED CANE"
                    value={parseFloat(yardStats?.pctDiseased?.value ?? 0)}
                    pyValue={yardStats?.pctDiseased?.pyValue != null ? Number(yardStats.pctDiseased.pyValue) : undefined}
                    unit="%"
                    inverseColor
                    definition={cardPeriodInfo('% of yard samples marked Diseased Cane = Yes.')}
                    comparisonLabel={kpiCompareLabel || 'Prev. Period'}
                    timeFilter={kpiTimeFilter}
                    isDarkMode={darkMode}
                    chartData={yardTrend}
                    dataKey="pctDiseased"
                    chartType="line"
                    chartColor="#ef4444"
                    formatValue={(v) => v.toFixed(1)}
                  />
                  <BiKpiCard
                    title="STALE CANE"
                    value={parseFloat(yardStats?.pctStale?.value ?? 0)}
                    pyValue={yardStats?.pctStale?.pyValue != null ? Number(yardStats.pctStale.pyValue) : undefined}
                    unit="%"
                    inverseColor
                    definition={cardPeriodInfo('% of yard samples marked Stale Cane = Yes.')}
                    comparisonLabel={kpiCompareLabel || 'Prev. Period'}
                    timeFilter={kpiTimeFilter}
                    isDarkMode={darkMode}
                    chartData={yardTrend}
                    dataKey="pctStale"
                    chartType="line"
                    chartColor="#f59e0b"
                    formatValue={(v) => v.toFixed(1)}
                  />
                </div>

                {/* Affected + Brix>18 rate row */}
                <div className="shrink-0 grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div className="bg-rose-50 dark:bg-rose-950/30 rounded-xl border border-rose-200 dark:border-rose-800/50 p-2.5 flex items-center justify-between gap-2">
                    <div>
                      <p className="text-[13px] font-semibold text-rose-600 dark:text-rose-400 uppercase tracking-wide flex items-center gap-1">
                        Total Affected Cane
                        <BiInfoTooltip
                          definition={cardPeriodInfo('% of yard samples with Diseased OR Stale = Yes.')}
                          isDarkMode={darkMode}
                        />
                      </p>
                      <p className="text-[12px] text-rose-500">Diseased OR Stale = Yes</p>
                    </div>
                    <div className="text-right">
                      <span className="text-2xl font-extrabold text-rose-700 dark:text-rose-300">
                        {yardLoading ? '…' : `${yardStats?.pctAffected?.value ?? 0}%`}
                      </span>
                      <div className="flex items-center gap-2 justify-end mt-1">
                        <ChangeBadge
                          change={yardStats?.pctAffected?.change}
                          variance={yardStats?.pctAffected?.variance}
                          isUp={yardStats?.pctAffected?.isUp}
                          label={compareBadgeLabel}
                        />
                      </div>
                    </div>
                  </div>
                  <div className="bg-emerald-50 dark:bg-emerald-950/30 rounded-xl border border-emerald-200 dark:border-emerald-800/50 p-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-emerald-700 dark:text-emerald-400 uppercase tracking-wide flex items-center gap-1">
                        Brix &gt; {yardStats?.brixThreshold ?? 18} Rate
                        <BiInfoTooltip
                          definition={cardPeriodInfo(`% of yard samples with Middle Brix above ${yardStats?.brixThreshold ?? 18}.`)}
                          isDarkMode={darkMode}
                        />
                      </p>
                      <p className="text-[12px] text-emerald-600">COUNT(MiddleBrix &gt; {yardStats?.brixThreshold ?? 18}) / Total</p>
                    </div>
                    <div className="text-right">
                      <span className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-300">
                        {yardLoading ? '…' : `${yardStats?.pctBrixGt18?.value ?? 0}%`}
                      </span>
                      <div className="flex items-center gap-2 justify-end mt-1">
                        <ChangeBadge
                          change={yardStats?.pctBrixGt18?.change}
                          variance={yardStats?.pctBrixGt18?.variance}
                          isUp={yardStats?.pctBrixGt18?.isUp}
                          label={compareBadgeLabel}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Charts row */}
                <div className="grid grid-cols-1 items-stretch gap-2.5 lg:grid-cols-3 lg:min-h-[360px]">

                  {/* Combo chart — Brix daily trend */}
                  <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-3 shadow-sm flex flex-col min-h-[280px] lg:min-h-0">
                    <div className="mb-1 flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1">
                          Middle Brix % Daily Trend
                          <BiInfoTooltip
                            definition={cardPeriodInfo('Daily count above threshold (bars) and average Middle Brix % (line).')}
                            isDarkMode={darkMode}
                          />
                        </h3>
                        <p className="text-[12px] sm:text-[13px] text-slate-500 dark:text-slate-400">
                          Bars = samples with Brix &gt; {yardStats?.brixThreshold ?? 18} · Line = avg Brix % (secondary axis, min 16)
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1 shrink-0">
                      <CompareRangeBadge label={kpiCompareLabel} isDarkMode={darkMode} />
                        <ChartCardToolbar
                        compact
                        isDarkMode={darkMode}
                        onExpand={() => openBrixChart({
                          title: 'Middle Brix % Daily Trend',
                          data: yardTrend,
                          csvColumns: [
                            { key: 'date', label: 'Date' },
                            { key: 'countAbove18', label: `Middle Brix > ${yardStats?.brixThreshold ?? 18}` },
                            { key: 'avgBrix', label: 'Avg Middle Brix %' },
                          ],
                          plot: (
                            <ResponsiveContainer width="100%" height="100%">
                              <ComposedChart data={yardTrend} margin={{ top: 4, right: 10, left: -25, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} opacity={0.6} />
                                <XAxis dataKey="date" tickLine={false} tick={{ fontSize: 12, fill: tickColor }} tickFormatter={(d) => formatDdMmYyyy(d)} />
                                <YAxis yAxisId="left" tickLine={false} tick={{ fontSize: 12, fill: tickColor }} />
                                <YAxis yAxisId="right" orientation="right" domain={[16, 'auto']} tickLine={false} tick={{ fontSize: 12, fill: tickColor }} />
                                <Tooltip content={<CustomChartTooltip darkMode={darkMode} />} />
                                <Legend wrapperStyle={{ fontSize: '13px' }} />
                                <Bar yAxisId="left" dataKey="countAbove18" name={`Middle Brix > ${yardStats?.brixThreshold ?? 18}`} fill="#ec4899" opacity={0.5} radius={[3, 3, 0, 0]} />
                                <Line yAxisId="right" type="monotone" dataKey="avgBrix" name="Avg Middle Brix %" stroke={lineDark} strokeWidth={2.5} dot={{ r: 2.5 }} />
                              </ComposedChart>
                            </ResponsiveContainer>
                          ),
                        })}
                      />
                      </div>
                    </div>
                    <div className="flex-1 min-h-[220px] w-full lg:min-h-[120px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <ComposedChart data={yardTrend} margin={{ top: 4, right: 10, left: -25, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} opacity={0.6} />
                          <XAxis dataKey="date" tickLine={false} tick={{ fontSize: 12, fill: tickColor }} tickFormatter={(d) => formatDdMmYyyy(d)} />
                          <YAxis yAxisId="left" tickLine={false} tick={{ fontSize: 12, fill: tickColor }} />
                          <YAxis yAxisId="right" orientation="right" domain={[16, 'auto']} tickLine={false} tick={{ fontSize: 12, fill: tickColor }} />
                          <Tooltip content={<CustomChartTooltip darkMode={darkMode} />} />
                          <Legend wrapperStyle={{ fontSize: '13px' }} />
                          <Bar yAxisId="left" dataKey="countAbove18" name={`Middle Brix > ${yardStats?.brixThreshold ?? 18}`} fill="#ec4899" opacity={0.5} radius={[3, 3, 0, 0]} />
                          <Line yAxisId="right" type="monotone" dataKey="avgBrix" name="Avg Middle Brix %" stroke={lineDark} strokeWidth={2.5} dot={{ r: 2.5 }} />
                        </ComposedChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  {/* Right column */}
                  <div className="flex min-h-0 flex-col gap-2 lg:min-h-[340px]">

                    {/* Vehicle bar chart */}
                    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-2.5 shadow-sm flex min-h-[220px] flex-1 flex-col overflow-hidden lg:min-h-0">
                      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1">
                          Middle Brix % by Carrier
                          <BiInfoTooltip
                            definition={cardPeriodInfo('Average Middle Brix % by vehicle / carrier type.')}
                            isDarkMode={darkMode}
                          />
                        </h3>
                        <div className="flex flex-wrap items-center gap-1">
                        <CompareRangeBadge label={kpiCompareLabel} isDarkMode={darkMode} />
                        <ChartCardToolbar
                          compact
                          isDarkMode={darkMode}
                          onExpand={() => openBrixChart({
                            title: 'Middle Brix % by Carrier',
                            data: yardVehicle,
                            csvColumns: [
                              { key: 'vehicleType', label: 'Carrier' },
                              { key: 'avgBrix', label: 'Avg Brix %' },
                              { key: 'samples', label: 'Samples' },
                            ],
                            plot: (
                              <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={yardVehicle} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridStroke} opacity={0.5} />
                                  <XAxis dataKey="vehicleType" tickLine={false} tick={{ fontSize: 13, fill: tickColor }} />
                                  <YAxis tickLine={false} tick={{ fontSize: 13, fill: tickColor }} />
                                  <Tooltip content={<CustomChartTooltip darkMode={darkMode} />} />
                                  <Bar dataKey="avgBrix" name="Avg Brix %" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                                </BarChart>
                              </ResponsiveContainer>
                            ),
                          })}
                        />
                        </div>
                      </div>
                      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto">
                        {yardVehicle.map(item => (
                          <div key={item.vehicleType}>
                            <div className="flex justify-between text-sm font-semibold mb-0.5">
                              <span className="text-slate-700 dark:text-slate-300">{item.vehicleType}</span>
                              <span className="text-blue-600 dark:text-blue-400 font-bold">{item.avgBrix}%</span>
                            </div>
                            <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                              <div className="h-full bg-gradient-to-r from-blue-500 to-indigo-600 rounded-full"
                                style={{ width: `${Math.min((item.avgBrix / 25) * 100, 100)}%` }} />
                            </div>
                            <p className="text-[12px] text-slate-400 mt-0.5">{item.samples} samples</p>
                          </div>
                        ))}
                        {yardVehicle.length === 0 && !yardLoading &&
                          <p className="text-sm text-slate-400 text-center py-4">No data</p>}
                      </div>
                    </div>

                    {/* Condition pie — excl. affected cane */}
                    <div className="flex min-h-[140px] shrink-0 items-center justify-between gap-2 overflow-visible rounded-xl border border-slate-200/80 bg-white p-2.5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                      <div className="min-w-0 flex-1">
                        <div className="mb-1 flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1">
                              Consignment Condition
                              <BiInfoTooltip
                                definition={cardPeriodInfo('Yard sample condition mix excluding diseased/stale (affected) cane.')}
                                isDarkMode={darkMode}
                              />
                            </h3>
                            <p className="text-[12px] text-slate-500 dark:text-slate-400">Excl. affected cane (PBI formula)</p>
                            <div className="mt-1 flex justify-start">
                              <CompareRangeBadge label={kpiCompareLabel} isDarkMode={darkMode} />
                            </div>
                          </div>
                          <ChartCardToolbar
                            compact
                            isDarkMode={darkMode}
                            onExpand={() => openBrixChart({
                              title: 'Consignment Condition',
                              data: yardCondition,
                              csvColumns: [
                                { key: 'name', label: 'Condition' },
                                { key: 'value', label: 'Value' },
                                { key: 'count', label: 'Count' },
                              ],
                              plot: (
                                <ResponsiveContainer width="100%" height="100%">
                                  <PieChart>
                                    <Pie data={yardCondition} cx="50%" cy="50%" innerRadius={70} outerRadius={120} dataKey="value" nameKey="name">
                                      {yardCondition.map((e, i) => <Cell key={`cond-m-${i}`} fill={e.color} />)}
                                    </Pie>
                                    <Tooltip content={<CustomChartTooltip darkMode={darkMode} />} />
                                    <Legend />
                                  </PieChart>
                                </ResponsiveContainer>
                              ),
                            })}
                          />
                        </div>
                        <div className="space-y-0.5">
                          {yardCondition.map(c => {
                            const total = yardCondition.reduce((s, x) => s + x.count, 0);
                            return (
                              <div key={c.name} className="flex items-center gap-1 text-[13px]">
                                <span className="w-2 h-2 rounded-full shrink-0" style={{ background: c.color }} />
                                <span className="text-slate-600 dark:text-slate-400">{c.name}:</span>
                                <span className="font-bold text-slate-900 dark:text-white">
                                  {total ? Math.round(c.count / total * 100) : 0}%
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                      <div className="h-[112px] w-[112px] shrink-0">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie data={yardCondition} cx="50%" cy="50%" innerRadius={26} outerRadius={46} dataKey="value">
                              {yardCondition.map((e, i) => <Cell key={`cond-${i}`} fill={e.color} />)}
                            </Pie>
                            <Tooltip content={<CustomChartTooltip darkMode={darkMode} />} />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Center-wise pivot table */}
                <div className="shrink-0 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 p-2.5 shadow-sm min-h-[220px] h-[220px] lg:h-[150px] lg:min-h-0 flex flex-col">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">Center-wise Condition</h3>
                    <div className="relative w-full max-w-[12rem] sm:w-36">
                      <Search className="w-3 h-3 text-slate-400 absolute left-2 top-1.5" />
                      <input type="text" placeholder="Search center…" value={searchQuery}
                        onChange={e => setSearchQuery(e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-800 text-[13px] pl-6 pr-2 py-0.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 focus:outline-none" />
                    </div>
                  </div>
                  <div className="overflow-x-auto overflow-y-auto flex-1 text-sm">
                    <table className="w-full min-w-[480px] text-left">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 uppercase text-[12px] tracking-wider sticky top-0 bg-white dark:bg-slate-900">
                          <th className="pb-1 font-semibold">Center</th>
                          <th className="pb-1 font-semibold text-right text-emerald-600">Clean</th>
                          <th className="pb-1 font-semibold text-right text-amber-500">Dry Leaves</th>
                          <th className="pb-1 font-semibold text-right text-purple-600">Muddy</th>
                          <th className="pb-1 font-semibold text-right text-blue-600">Roots</th>
                          <th className="pb-1 font-semibold text-right">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 text-slate-700 dark:text-slate-300">
                        {filteredCenters.map(row => (
                          <tr key={row.center}>
                            <td className="py-0.5 font-bold text-slate-900 dark:text-slate-100 truncate max-w-[140px]">{row.center}</td>
                            <td className="py-0.5 text-right font-semibold text-emerald-600 dark:text-emerald-400">{row.Clean || '–'}</td>
                            <td className="py-0.5 text-right text-amber-600 dark:text-amber-400">{row.DryLeaves || '–'}</td>
                            <td className="py-0.5 text-right text-purple-600 dark:text-purple-400">{row.Muddy || '–'}</td>
                            <td className="py-0.5 text-right text-blue-600 dark:text-blue-400">{row.Roots || '–'}</td>
                            <td className="py-0.5 text-right font-extrabold text-slate-900 dark:text-white">{row.Total}</td>
                          </tr>
                        ))}
                        {filteredCenters.length === 0 && !yardLoading && (
                          <tr><td colSpan={6} className="py-3 text-center text-slate-400">No data</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

              </div>
            )}
        </DashboardFit>
      </main>
      <BiChartExpandModal
        config={expandedChart ? { ...expandedChart, compareBadge: kpiCompareLabel, periodLabel: rangePreset } : null}
        isDarkMode={darkMode}
        onClose={() => setExpandedChart(null)}
      />
    </div>
  );
}
