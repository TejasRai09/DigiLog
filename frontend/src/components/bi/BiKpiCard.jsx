import { createPortal } from 'react-dom';
import { formatDdMmYyyy } from '../../utils/formatDdMmYyyy';
import { useRef, useState, useCallback, useEffect } from 'react';
import { MdInfoOutline, MdRemove, MdTrendingDown, MdTrendingUp } from 'react-icons/md';
import {
  Area,
  AreaChart,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  YAxis,
} from 'recharts';

const FLOATING_LAYER_Z = 9999;

/** Portable anchor-position tracker for portaled overlays. */
function useAnchorPosition(anchorRef, active) {
  const [position, setPosition] = useState(null);
  const update = useCallback(() => {
    const el = anchorRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setPosition({
      top: rect.top,
      bottom: rect.bottom,
      left: rect.left,
      right: rect.right,
      centerX: rect.left + rect.width / 2,
      width: rect.width,
    });
  }, []);

  useEffect(() => {
    if (!active) { setPosition(null); return; }
    update();
    window.addEventListener('scroll', update, true);
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update, true);
      window.removeEventListener('resize', update);
    };
  }, [active, update]);

  return position;
}

const KpiInfoTooltip = ({ definition, isDarkMode, placement = 'top' }) => {
  const anchorRef = useRef(null);
  const [active, setActive] = useState(false);
  const pos = useAnchorPosition(anchorRef, active);

  const tooltip =
    active &&
    pos &&
    createPortal(
      <div
        role="tooltip"
        className={`pointer-events-none fixed w-64 rounded-lg p-3 text-center text-[11px] font-normal leading-relaxed text-white shadow-xl ${
          isDarkMode ? 'bg-slate-700' : 'bg-slate-800'
        }`}
        style={{
          zIndex: FLOATING_LAYER_Z,
          ...(placement === 'bottom'
            ? { top: pos.bottom + 8, left: pos.centerX, transform: 'translateX(-50%)' }
            : { top: pos.top - 8, left: pos.centerX, transform: 'translate(-50%, -100%)' }),
        }}
      >
        {definition}
      </div>,
      document.body,
    );

  return (
    <>
      <button
        ref={anchorRef}
        type="button"
        className="ml-2 inline-flex shrink-0 cursor-help items-center rounded p-0.5 text-slate-400 transition-colors hover:text-blue-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        aria-label="More information"
        onMouseEnter={() => setActive(true)}
        onMouseLeave={() => setActive(false)}
        onFocus={() => setActive(true)}
        onBlur={() => setActive(false)}
      >
        <MdInfoOutline className="h-3.5 w-3.5" />
      </button>
      {tooltip}
    </>
  );
};

const KpiSparklineTooltip = ({ active, payload, isDarkMode, unit }) => {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  const v = Number(payload[0].value);
  if (!Number.isFinite(v)) return null;
  const dateLabel = formatDdMmYyyy(row.dateIso || row.dateFull || row.date) || row.dateFull || row.date || row.dateIso || '';
  const valueLabel =
    unit === '%'
      ? `${v.toFixed(2)}%`
      : `${v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${unit || ''}`;

  return (
    <div
      className={`rounded-lg border px-2.5 py-1.5 text-[10px] font-bold shadow-lg ${
        isDarkMode ? 'border-slate-600 bg-slate-800 text-slate-100' : 'border-slate-200 bg-white text-slate-800'
      }`}
    >
      <div className={`mb-0.5 ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}>{dateLabel}</div>
      <div className="tabular-nums">{valueLabel}</div>
    </div>
  );
};

/**
 * Shared KPI card — matches the DistilleryAnalyticsDashboard MetricCard design.
 *
 * Props:
 *   title        – card heading (string)
 *   value        – current numeric value
 *   pyValue      – prior-period numeric value (for delta %)
 *   unit         – unit label string (e.g. 'BL', 'Q', '%')
 *   definition   – tooltip text
 *   timeFilter   – period label, e.g. 'MTD', 'YTD', 'Custom'
 *   comparisonLabel – e.g. 'Prev. Month (Apr 1 – Apr 10)'
 *   inverseColor – true when lower is better (red/green inverted)
 *   isDarkMode   – boolean
 *   chartData    – array of row objects for sparkline
 *   dataKey      – key on chartData rows to plot
 *   chartType    – 'area' | 'line'
 *   chartColor   – hex color for sparkline stroke
 *   formatValue  – optional custom formatter (number) => string
 */
const BiKpiCard = ({
  title,
  value,
  pyValue = 0,
  unit = '',
  definition = '',
  timeFilter = '',
  comparisonLabel = '',
  inverseColor = false,
  isDarkMode = false,
  chartData,
  dataKey,
  chartType = 'line',
  chartColor = '#3b82f6',
  formatValue,
  displayValue,
  hideComparison = false,
  showDelta = true,
  /** Formatted prior-period value shown on hover (e.g. "2:15", "12,450"). */
  priorDisplay = '',
}) => {
  const safeVal = Number.isFinite(Number(value)) ? Number(value) : 0;
  const safePy = Number.isFinite(Number(pyValue)) ? Number(pyValue) : 0;
  const delta = safePy !== 0 ? ((safeVal - safePy) / Math.abs(safePy)) * 100 : 0;
  const isPositive = delta > 0;
  const isNeutral = Math.abs(delta) < 0.005;
  const isGood = inverseColor ? !isPositive : isPositive;
  const compareHover =
    priorDisplay
      ? `${comparisonLabel ? `vs ${comparisonLabel}` : 'Prior'}: ${priorDisplay}${unit ? ` ${unit}` : ''}`
      : undefined;

  const cardClasses = isDarkMode
    ? 'border-slate-700 bg-slate-800 shadow-slate-900/50'
    : 'border-slate-200 bg-white shadow-sm';

  const textClasses = isDarkMode
    ? { title: 'text-slate-400', value: 'text-slate-100', unit: 'text-slate-500', vs: 'text-slate-500' }
    : { title: 'text-slate-500', value: 'text-slate-800', unit: 'text-slate-500', vs: 'text-slate-400' };

  const fmt =
    formatValue ||
    ((v) => v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
    
  const renderedValue = displayValue !== undefined ? displayValue : fmt(safeVal);

  const hasChart = chartData && chartData.length > 0 && dataKey;

  const chartMargin = { top: 6, right: 6, left: 6, bottom: 4 };
  const chartSeriesProps = {
    type: 'monotone',
    dataKey,
    stroke: chartColor,
    strokeWidth: 2,
    isAnimationActive: false,
    // Hide per-point dots on dense series so the full trend stays readable
    dot: chartData?.length > 24 ? false : { r: 2, fill: chartColor, strokeWidth: 0 },
    activeDot: { r: 3.5, fill: chartColor, stroke: '#fff', strokeWidth: 1 },
  };

  return (
    <div
      className={`relative flex min-w-0 flex-col overflow-hidden rounded-2xl border p-3 sm:p-4 transition-shadow hover:shadow-md ${cardClasses}`}
    >
      <div className="mb-1.5 flex min-w-0 items-start justify-between">
        <div className={`flex min-w-0 items-center text-xs font-bold ${textClasses.title}`}>
          {title}
          {definition && (
            <KpiInfoTooltip definition={definition} isDarkMode={isDarkMode} placement="top" />
          )}
        </div>
      </div>

      <div className="z-10 min-w-0">
        <div className="flex items-baseline gap-1">
          <span className={`text-2xl font-black ${textClasses.value}`}>{renderedValue}</span>
          {unit && <span className={`text-[10px] font-bold ${textClasses.unit}`}>{unit}</span>}
        </div>

        {!hideComparison && (showDelta || comparisonLabel) && (
          <div
            className="mt-1.5 flex min-w-0 flex-wrap items-center gap-2"
            title={compareHover}
          >
            {showDelta && (
              <div
                title={compareHover}
                className={`inline-flex min-w-[76px] items-center justify-center gap-1 whitespace-nowrap rounded px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                  isNeutral
                    ? isDarkMode
                      ? 'bg-slate-700 text-slate-300'
                      : 'bg-slate-100 text-slate-600'
                    : isGood
                      ? isDarkMode
                        ? 'bg-emerald-500/20 text-emerald-400'
                        : 'bg-emerald-100 text-emerald-700'
                      : isDarkMode
                        ? 'bg-rose-500/20 text-rose-400'
                        : 'bg-rose-100 text-rose-700'
                }`}
              >
                {isNeutral ? (
                  <MdRemove className="h-3 w-3" />
                ) : isPositive ? (
                  <MdTrendingUp className="h-3 w-3" />
                ) : (
                  <MdTrendingDown className="h-3 w-3" />
                )}
                {Math.abs(delta).toFixed(1)}%
              </div>
            )}
            {comparisonLabel && (
              <span
                title={compareHover}
                className={`min-w-0 truncate text-[10px] font-bold ${textClasses.vs}`}
              >
                vs {comparisonLabel} {timeFilter}
              </span>
            )}
          </div>
        )}
      </div>

      {hasChart && (
        <div className="relative mt-2 h-12 w-full min-w-0 shrink-0 overflow-hidden sm:h-14">
          <ResponsiveContainer width="100%" height="100%">
            {chartType === 'area' ? (
              <AreaChart data={chartData} margin={chartMargin}>
                <defs>
                  <linearGradient id={`bikpi-grad-${dataKey}-${chartColor.replace('#', '')}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={chartColor} stopOpacity={0.35} />
                    <stop offset="95%" stopColor={chartColor} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <YAxis domain={['dataMin', 'dataMax']} hide width={0} />
                <Tooltip
                  content={<KpiSparklineTooltip isDarkMode={isDarkMode} unit={unit} />}
                  cursor={{ stroke: chartColor, strokeWidth: 1, strokeDasharray: '4 4' }}
                  wrapperStyle={{ zIndex: 100, outline: 'none' }}
                />
                <Area
                  {...chartSeriesProps}
                  fill={`url(#bikpi-grad-${dataKey}-${chartColor.replace('#', '')})`}
                />
              </AreaChart>
            ) : (
              <LineChart data={chartData} margin={chartMargin}>
                <YAxis domain={['dataMin - 1', 'dataMax + 1']} hide width={0} />
                <Tooltip
                  content={<KpiSparklineTooltip isDarkMode={isDarkMode} unit={unit} />}
                  cursor={{ stroke: chartColor, strokeWidth: 1, strokeDasharray: '4 4' }}
                  wrapperStyle={{ zIndex: 100, outline: 'none' }}
                />
                <Line {...chartSeriesProps} />
              </LineChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
};

export default BiKpiCard;
