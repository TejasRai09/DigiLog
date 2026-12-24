import { useEffect, useMemo, useState } from 'react';
import { MdArrowBack, MdDarkMode, MdLightMode, MdDashboard, MdCloud, MdScience, MdShoppingCart } from 'react-icons/md';
import { Download } from 'lucide-react';
import toast from 'react-hot-toast';
import BiDashboardHeader from '../../components/bi/BiDashboardHeader';
import { BiKeyMetricBox, BiFilterBarLayout, BiCurrentSeasonChip } from '../../components/bi/BiLayoutElements';
import usePurchyFilters from '../../hooks/usePurchyFilters';
import usePurchyGrowerPerformance from '../../hooks/usePurchyGrowerPerformance';
import usePurchyDishonour from '../../hooks/usePurchyDishonour';
import usePurchyTabPrefetch from '../../hooks/usePurchyTabPrefetch';
import PurchyFilterBar from '../../components/bi/purchy/PurchyFilterBar';
import PurchySummaryTable from '../../components/bi/purchy/PurchySummaryTable';
import PurchyDetailTable from '../../components/bi/purchy/PurchyDetailTable';
import PurchyKpiGrid from '../../components/bi/purchy/PurchyKpiGrid';
import PurchyDishonourDrilldownTab from '../../components/bi/purchy/PurchyDishonourDrilldownTab';
import PurchyHierarchyDrilldownTab from '../../components/bi/purchy/PurchyHierarchyDrilldownTab';
import PurchyFailureDateDrilldownTab from '../../components/bi/purchy/PurchyFailureDateDrilldownTab';
import {
  resolveFilterOptions,
} from '../../utils/purchyStaticFilters';
import useTrackBiInteraction from '../../hooks/useTrackBiInteraction';
import { BI_DASHBOARDS } from '../../utils/activityPath';
import { loyaltySlicerLabel, normalizeSeasonYear, seasonLabel } from '../../utils/purchySeason';
import PurchyExcelDownloadButton from '../../components/bi/purchy/PurchyExcelDownloadButton';
import { exportGrowerPerformanceWorkbook, exportPurchyDishonourWorkbook } from '../../utils/growerPerformanceExport';

const TABS = [
  { id: 'grower', label: 'Grower Performance' },
  { id: 'dishonour', label: 'Purchy Dishonour' },
  { id: 'dishonour-drill', label: 'Dishonour Drilldown' },
  { id: 'hierarchy-drill', label: 'Staff Drilldown' },
  { id: 'failure-date', label: 'Failure by Date' },
];

const GROWER_SLICERS = [
  { key: 'societyName', label: 'Society', optionKey: 'societyName' },
  { key: 'loyaltySlicer', label: 'Loyalty', optionKey: 'loyaltySlicer' },
];

const DISHONOUR_SLICERS = [
  { key: 'overallHead', label: 'Overall Head', optionKey: 'overallHead' },
  { key: 'head', label: 'Head', optionKey: 'head' },
  { key: 'zoneHead', label: 'Zone Head', optionKey: 'zoneHead' },
  { key: 'zonalManager', label: 'Zonal Manager', optionKey: 'zonalManager' },
  { key: 'zonalIncharge', label: 'Zonal Incharge', optionKey: 'zonalIncharge' },
  { key: 'villageStaff', label: 'Village Staff', optionKey: 'villageStaff' },
  { key: 'dishonourBucket', label: 'Dishonour Bucket', optionKey: 'dishonourBucket' },
  { key: 'loyaltySlicer', label: 'Loyalty', optionKey: 'loyaltySlicer' },
];

function growerDetailColumns(seasonYear) {
  const year = normalizeSeasonYear(seasonYear);
  return [
    { key: 'grower_name_key', label: 'Grower_name_Key', kind: 'text' },
    { key: 'village_name_key', label: 'Village_name_Key', kind: 'text' },
    { key: 'society_name', label: 'Society Name', kind: 'text' },
    { key: 'total_bond', label: `Total Bond_${year}`, kind: 'int' },
    { key: 'indent_qty', label: `Indent Qty_${year}`, kind: 'int' },
    { key: 'weight_qty_2025', label: `Weight Qty ${year}`, kind: 'num' },
    { key: 'indent_failer_qty', label: 'Indent Failer Qty', kind: 'int' },
    { key: 'loyalty_slicer', label: loyaltySlicerLabel(year), kind: 'text' },
  ];
}

function dishonourDetailColumns(seasonYear) {
  const year = normalizeSeasonYear(seasonYear);
  return [
    { key: 'societyName', label: 'Society', kind: 'text' },
    { key: 'villageNameKey', label: 'Village', kind: 'text' },
    { key: 'growerNameKey', label: 'Grower', kind: 'text' },
    { key: 'villageStaff', label: 'Village Staff', kind: 'text' },
    { key: 'noOfPurchyIndent', label: 'No of Purchy Indent', kind: 'int' },
    { key: 'noOfIndentFailerPurchy', label: 'No of Indent Failer purchy', kind: 'int' },
    { key: 'supplyCount2025', label: seasonLabel('Supply Count', year), kind: 'int' },
    { key: 'indentQty2025', label: seasonLabel('Indent Qty', year), kind: 'num' },
    { key: 'supplyQty2025', label: seasonLabel('Supply Qty', year), kind: 'num' },
    { key: 'dishonourQty2025', label: seasonLabel('Dishonour Qty', year), kind: 'num' },
    { key: 'dishonourPctQty', label: seasonLabel('Dishonour % (Qty)', year), kind: 'pct' },
  ];
}

export default function PurchyAnalysisDashboard() {
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [activeTab, setActiveTab] = useState('grower');
  const [visitedTabs, setVisitedTabs] = useState({ grower: true });
  const [exportingGrower, setExportingGrower] = useState(false);
  const [exportingDishonour, setExportingDishonour] = useState(false);

  useEffect(() => {
    setVisitedTabs((prev) => (prev[activeTab] ? prev : { ...prev, [activeTab]: true }));
  }, [activeTab]);

  useEffect(() => {
    const id = window.setTimeout(() => window.dispatchEvent(new Event('resize')), 60);
    return () => window.clearTimeout(id);
  }, [activeTab]);

  const needsGrowerData = activeTab === 'grower';
  const needsDishonourData = activeTab === 'dishonour';

  const {
    options,
    filters,
    setFilter,
    clearFilters,
    queryParams,
    loading: filtersLoading,
    error: filtersError,
  } = usePurchyFilters({ enabled: true });

  useTrackBiInteraction({
    dashboardLabel: BI_DASHBOARDS['/bi/purchy-analysis'],
    activeTab,
    extraFilters: filters,
  });

  const [debouncedParams, setDebouncedParams] = useState(queryParams);
  useEffect(() => {
    const t = setTimeout(() => setDebouncedParams(queryParams), 300);
    return () => clearTimeout(t);
  }, [queryParams]);

  const grower = usePurchyGrowerPerformance(debouncedParams, { enabled: needsGrowerData });
  const dishonour = usePurchyDishonour(debouncedParams, { enabled: needsDishonourData });

  usePurchyTabPrefetch(debouncedParams, {
    enabled: !filtersLoading && !grower.loadingSummary && grower.summary.length > 0,
    dateFrom: options?.seasonDateFrom || null,
    dateTo: options?.seasonDateTo || null,
  });

  const filterOptions = useMemo(
    () => resolveFilterOptions(options, { preferStatic: false }),
    [options],
  );
  const seasonYear = normalizeSeasonYear(options?.seasonYear);

  const summaryRows = useMemo(() => {
    const rows = grower.summary || [];
    return rows.filter((r) => r.year !== '2020');
  }, [grower.summary]);

  const growerDetail = grower.detail;
  const dishonourKpis = dishonour.kpis;
  const dishonourDetail = dishonour.detail;

  const pageBg = isDarkMode ? 'bg-slate-900' : 'bg-transparent text-slate-800';

  const loadError = filtersError || grower.error || dishonour.error;

  const summaryLoading = grower.loadingSummary;
  const growerDetailLoading = grower.loadingDetail;
  const kpiLoading = dishonour.loadingKpis;
  const dishonourDetailLoading = dishonour.loadingDetail;
  const growerExportDisabled = exportingGrower || growerDetailLoading || !(growerDetail?.total > 0);
  const dishonourExportDisabled = exportingDishonour || dishonourDetailLoading || !(dishonourDetail?.total > 0);

  const handleGrowerExport = async () => {
    if (growerExportDisabled) return;
    setExportingGrower(true);
    try {
      await exportGrowerPerformanceWorkbook({
        columns: growerDetailColumns(seasonYear),
        queryParams: debouncedParams,
        seasonYear,
      });
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Could not download Excel.');
    } finally {
      setExportingGrower(false);
    }
  };

  const handleDishonourExport = async () => {
    if (dishonourExportDisabled) return;
    setExportingDishonour(true);
    try {
      await exportPurchyDishonourWorkbook({
        columns: dishonourDetailColumns(seasonYear),
        queryParams: debouncedParams,
        seasonYear,
      });
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Could not download Excel.');
    } finally {
      setExportingDishonour(false);
    }
  };

  return (
    <div className={`flex h-[calc(100dvh-3.75rem)] min-h-0 flex-col overflow-hidden ${pageBg}`}>
      <div className="mb-2 flex shrink-0 flex-col gap-2 p-2 sm:p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <BiDashboardHeader
            title="Grower Intelligence"
            subtitle="Grower Performance & Dishonour Intelligence"
            icon={MdShoppingCart}
            iconColor="#7c3aed"
            isDarkMode={isDarkMode}
            help
          />
          <div className="flex min-w-0 shrink items-center gap-4">
            <BiCurrentSeasonChip label={options?.seasonChip || `${seasonYear}-${seasonYear + 1}`} isDarkMode={isDarkMode} />
            <BiKeyMetricBox
              value={growerDetail?.total ?? 0}
              title="Total Growers"
              subtitle="All"
              isDarkMode={isDarkMode}
            />
          </div>
        </div>

        <BiFilterBarLayout isDarkMode={isDarkMode} setIsDarkMode={setIsDarkMode}>
          <div className={`flex min-w-0 w-full basis-full flex-wrap items-center gap-0.5 rounded-xl border p-0.5 sm:w-auto sm:basis-auto sm:flex-nowrap ${isDarkMode ? 'border-slate-700 bg-slate-800' : 'border-slate-200 bg-white'}`}>
            {TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`shrink-0 whitespace-nowrap rounded-lg px-2 py-1 text-[10px] font-black transition-all sm:px-2.5 sm:py-1.5 sm:text-[11px] ${
                  activeTab === tab.id
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20'
                    : `text-slate-500 hover:text-slate-700 ${isDarkMode ? 'hover:bg-slate-700' : 'hover:bg-slate-50'}`
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

        </BiFilterBarLayout>
      </div>

      <main className="flex min-h-0 w-full flex-1 flex-col gap-2 overflow-y-auto overflow-x-hidden px-3 py-2 sm:px-4">

        {loadError && (
          <div className="shrink-0 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {loadError}
          </div>
        )}

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden">
        {visitedTabs.grower && (
          <div className={activeTab === 'grower' ? 'flex min-h-0 flex-1 flex-col gap-2' : 'hidden'}>
            <PurchyFilterBar
              compact
              slicers={GROWER_SLICERS}
              options={filterOptions}
              filters={filters}
              onFilterChange={setFilter}
              onClear={clearFilters}
              isDarkMode={isDarkMode}
              loading={filtersLoading}
            />
            <PurchySummaryTable compact rows={summaryRows} loading={summaryLoading} isDarkMode={isDarkMode} />
            <PurchyDetailTable
              fillHeight
              compact
              className="min-h-[240px] flex-1"
              title="Current Sugar Season Data"
              columns={growerDetailColumns(seasonYear)}
              rows={growerDetail?.rows || []}
              loading={growerDetailLoading}
              total={growerDetail?.total}
              totals={growerDetail?.totals}
              page={grower.page}
              pageSize={grower.pageSize}
              onPageChange={grower.setPage}
              onPageSizeChange={grower.setPageSize}
              isDarkMode={isDarkMode}
              headerRight={(
                <button
                  type="button"
                  onClick={handleGrowerExport}
                  disabled={growerExportDisabled}
                  title="Download current sugar season data (Excel)"
                  className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-black ${
                    growerExportDisabled
                      ? 'cursor-not-allowed bg-slate-200 text-slate-400'
                      : 'bg-emerald-600 text-white shadow-sm hover:bg-emerald-700'
                  }`}
                >
                  <Download className="h-3.5 w-3.5" />
                  {exportingGrower ? 'Exporting…' : 'Download Excel'}
                </button>
              )}
            />
          </div>
        )}

        {visitedTabs.dishonour && (
          <div className={activeTab === 'dishonour' ? 'flex min-h-0 flex-1 flex-col gap-2' : 'hidden'}>
            <PurchyKpiGrid compact kpis={dishonourKpis} loading={kpiLoading} isDarkMode={isDarkMode} seasonYear={seasonYear} />
            <PurchyFilterBar
              compact
              slicers={DISHONOUR_SLICERS}
              options={filterOptions}
              filters={filters}
              onFilterChange={setFilter}
              onClear={clearFilters}
              isDarkMode={isDarkMode}
              loading={filtersLoading}
            />
            <PurchyDetailTable
              fillHeight
              compact
              className="min-h-[240px] flex-1"
              title="Dishonour Detail"
              columns={dishonourDetailColumns(seasonYear)}
              rows={dishonourDetail?.rows || []}
              loading={dishonourDetailLoading}
              total={dishonourDetail?.total}
              totals={dishonourDetail?.totals}
              page={dishonour.page}
              pageSize={dishonour.pageSize}
              onPageChange={dishonour.setPage}
              onPageSizeChange={dishonour.setPageSize}
              isDarkMode={isDarkMode}
              emptyMessage="No growers with indent failures for the selected filters."
              headerRight={(
                <PurchyExcelDownloadButton
                  onClick={handleDishonourExport}
                  disabled={dishonourExportDisabled}
                  exporting={exportingDishonour}
                  title="Download dishonour detail (Excel)"
                />
              )}
            />
            <p className={`shrink-0 text-center text-[10px] italic leading-tight ${isDarkMode ? 'text-slate-500' : 'text-slate-500'}`}>
              Note: Indent − Supply ≠ Failure — some purchys are within the 5-day window.
            </p>
          </div>
        )}

        {visitedTabs['dishonour-drill'] && (
          <div className={activeTab === 'dishonour-drill' ? 'flex min-h-0 flex-1 flex-col' : 'hidden'}>
            <PurchyDishonourDrilldownTab
              isDarkMode={isDarkMode}
              isActive={activeTab === 'dishonour-drill'}
              useLiveData={true}
              globalQueryParams={debouncedParams}
              filterOptions={filterOptions}
              seasonYear={seasonYear}
            />
          </div>
        )}

        {visitedTabs['hierarchy-drill'] && (
          <div className={activeTab === 'hierarchy-drill' ? 'flex min-h-0 flex-1 flex-col' : 'hidden'}>
            <PurchyHierarchyDrilldownTab
              isDarkMode={isDarkMode}
              isActive={activeTab === 'hierarchy-drill'}
              useLiveData={true}
              globalQueryParams={debouncedParams}
              seasonYear={seasonYear}
            />
          </div>
        )}

        {visitedTabs['failure-date'] && (
          <div className={activeTab === 'failure-date' ? 'flex min-h-0 flex-1 flex-col' : 'hidden'}>
            <PurchyFailureDateDrilldownTab
              isDarkMode={isDarkMode}
              useLiveData={true}
              globalQueryParams={debouncedParams}
              filterOptions={filterOptions}
              seasonDateFrom={options?.seasonDateFrom || ''}
              seasonDateTo={options?.seasonDateTo || ''}
              failureDateMax={options?.failureDateMax || ''}
            />
          </div>
        )}
        </div>
      </main>
    </div>
  );
}
