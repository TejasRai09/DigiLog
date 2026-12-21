import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  MdAdd,
  MdAutoFixHigh,
  MdClose,
  MdCloudUpload,
  MdDelete,
  MdExpandLess,
  MdExpandMore,
  MdSave,
  MdSlideshow,
} from 'react-icons/md';
import toast from 'react-hot-toast';
import api from '../../api/axios';
import DdMmYyyyDateInput from '../DdMmYyyyDateInput';
import {
  DEPT_TABS,
  EMPTY_3X3,
  EMPTY_SLIDE8_NEARBY,
  PHOTO_SLOTS_BY_DEPT,
  SLIDE8_ROWS,
  TABLE_COLUMNS,
  TABLE_DEFAULTS,
  generateRandomManualData,
} from './mondayReviewDeptConfig';

const getLastSatFri = () => {
  const now = new Date();
  const day = now.getDay();
  const diffToFri = (day + 2) % 7;
  const fri = new Date(now);
  fri.setDate(now.getDate() - diffToFri);
  const sat = new Date(fri);
  sat.setDate(fri.getDate() - 6);
  const fmt = (d) => d.toISOString().slice(0, 10);
  return { start: fmt(sat), end: fmt(fri) };
};

const buildInitialManualState = (m = {}) => ({
  cane_payment: { cw: '', lw: '', td: '', ...(m.cane_payment || {}) },
  gps: { feeding: '', installed: '', active: '', ...(m.gps || {}) },
  bagasse: { opening_stock: '', sale_td: '', lw_stock: '', ...(m.bagasse || {}) },
  distillery: { downtime_cw: '', downtime_lw: '', downtime_td: '', power_kwh_bl: '', power_kwh_bl_lw: '', power_kwh_bl_td: '', ...(m.distillery || {}) },
  engg: { prep_index: '', primary_ext: '', ...(m.engg || {}) },
  engg_unlogged_38_39: {
    hrs_util_pct: '',
    planned_stop_hrs: '',
    forced_stop_hrs: '',
    cap_util_excl_pct: '',
    cap_util_incl_pct: '',
    steam_kg_qtl: '',
    power_kw_tc: '',
    lubricant_kg: '',
    crush_rate_excl: '',
    ...(m.engg_unlogged_38_39 || {}),
  },
  prod_50_steam_power: {
    stm_qtl_lw: '',
    stm_qtl_td: '',
    stm_cane_lw: '',
    stm_cane_td: '',
    pwr_t_lw: '',
    pwr_t_td: '',
    ...(m.prod_50_steam_power || {}),
  },
  last_season_11: { total: '', same_day: '', ...(m.last_season_11 || {}) },
  road_accidents_21: {
    count: m.road_accidents_21?.count || '',
    ratio: m.road_accidents_21?.ratio || '',
    rows: m.road_accidents_21?.rows?.length ? m.road_accidents_21.rows : TABLE_DEFAULTS.road_accidents_rows,
  },
  call_centre_pct: m.call_centre_pct || '',
  slide25_till: m.slide25_till || '',
  captions: {
    slide25: '', slide29: '', slide30: '', slide43: '', slide44: '', slide74: '', slide86: '', slide87: '',
    ...(m.captions || {}),
  },
  engg_commentary: { s32: '', s33_1: '', s33_2: '', s33_3: '', s33_4: '', ...(m.engg_commentary || {}) },
  engg_season_comp: {
    s35_note: m.engg_season_comp?.s35_note || '',
    s36_note: m.engg_season_comp?.s36_note || '',
    s37_note: m.engg_season_comp?.s37_note || '',
    rows: m.engg_season_comp?.rows?.length ? m.engg_season_comp.rows : TABLE_DEFAULTS.engg_season_comp_rows,
  },
  engg_chart_40: {
    notes: m.engg_chart_40?.notes || '',
    rows: m.engg_chart_40?.rows?.length ? m.engg_chart_40.rows : TABLE_DEFAULTS.engg_chart_40_rows,
  },
  long_delivery_46: m.long_delivery_46 || '',
  prod_48_kpi: { target: '', actual: '', remarks: '', ...(m.prod_48_kpi || {}) },
  prod_48_obs: { obs1: '', obs2: '', ...(m.prod_48_obs || {}) },
  prod_56_capex: m.prod_56_capex?.length ? m.prod_56_capex : TABLE_DEFAULTS.prod_56_capex,
  prod_58_roi: { cane_mt: '', a1_pct: '', stm_pct: '', stm_req_mt: '', stm_saved_pct: '', stm_saved_mt: '', bag_saved_mt: '', savings_lakh: '', investment_lakh: '', ...(m.prod_58_roi || {}) },
  prod_59_roi: { existing_stm: '', delta_pts: '', after_stm: '', stm_saved_mt: '', bag_saved_mt: '', benefit_lakh: '', investment_lakh: '', ...(m.prod_59_roi || {}) },
  prod_61_roi: { invested: '', gross_benefit: '', net_saving: '', business_case: '', ...(m.prod_61_roi || {}) },
  prod_62_roi: { bagacillo: '', sugar_loss: '', bagasse_save: '', gross_total: '', mud_ded: '', chem_cost: '', maint_cost: '', operators: '', ded_total: '', net_saving: '', ...(m.prod_62_roi || {}) },
  prod_52: {
    proj_crush: '',
    proj_recovery: '',
    proj_sugar: '',
    m31_pct: '',
    s31_pct: '',
    remarks: '',
    ...(m.prod_52 || {}),
  },
  prod_54_55: {
    molasses_stock: '',
    b_heavy: '',
    c_heavy: '',
    nov26_val: '',
    remarks: '',
    ...(m.prod_54_55 || {}),
  },
  prod_56_62: {
    s56_capex: '',
    s57_steam: '',
    s58_decanter: '',
    s59_note: '',
    s60_note: '',
    s61_note: '',
    s62_note: '',
    ...(m.prod_56_62 || {}),
  },
  power_commentary_64: { c1: '', c2: '', c3: '', c4: '', ...(m.power_commentary_64 || {}) },
  power_65_avail: {
    remark: m.power_65_avail?.remark || '',
    rows: m.power_65_avail?.rows?.length ? m.power_65_avail.rows : TABLE_DEFAULTS.power_65_avail_rows,
  },
  power_68_note: m.power_68_note || '',
  power_70_shr: {
    gross_shr_lw: '',
    gross_shr_cw: '',
    gross_shr_todate: '',
    target_shr: '',
    ...(m.power_70_shr || {}),
  },
  power_72_energy: {
    note1: m.power_72_energy?.note1 || '',
    note2: m.power_72_energy?.note2 || '',
    note3: m.power_72_energy?.note3 || '',
    rows: m.power_72_energy?.rows?.length ? m.power_72_energy.rows : TABLE_DEFAULTS.power_72_energy_rows,
  },
  power_74_obs: { obs1: '', obs2: '', obs3: '', ...(m.power_74_obs || {}) },
  power_75_summary: { s1: '', s2: '', s3: '', ...(m.power_75_summary || {}) },
  power_79_unlogged: {
    boiler_150_tph: '',
    boiler_70_tph: '',
    boiler_35_tph: '',
    export_mw: '',
    ...(m.power_79_unlogged || {}),
  },
  slide8_nearby: Object.fromEntries(
    SLIDE8_ROWS.map((r) => [r.key, { gola: '', kumbhi: '', hargaon: '', ...(m.slide8_nearby?.[r.key] || {}) }])
  ),
  neighbouring_pol: m.neighbouring_pol?.length ? m.neighbouring_pol : TABLE_DEFAULTS.neighbouring_pol,
  loader_breakdowns: m.loader_breakdowns?.length ? m.loader_breakdowns : TABLE_DEFAULTS.loader_breakdowns,
  loader_centres: m.loader_centres?.length ? m.loader_centres : TABLE_DEFAULTS.loader_centres,
  call_centre: m.call_centre?.length ? m.call_centre : TABLE_DEFAULTS.call_centre,
  cane_payment_mills: m.cane_payment_mills?.length ? m.cane_payment_mills : TABLE_DEFAULTS.cane_payment_mills,
  autumn_planting: m.autumn_planting?.length ? m.autumn_planting : TABLE_DEFAULTS.autumn_planting,
  saksham_queries: m.saksham_queries?.length ? m.saksham_queries : TABLE_DEFAULTS.saksham_queries,
  kolhu_crushers: m.kolhu_crushers?.length ? m.kolhu_crushers : TABLE_DEFAULTS.kolhu_crushers,
  engg_stoppages_45: m.engg_stoppages_45?.length ? m.engg_stoppages_45 : TABLE_DEFAULTS.engg_stoppages_45,
  prod_50_rows: m.prod_50_rows?.length ? m.prod_50_rows : TABLE_DEFAULTS.prod_50_rows,
  qc_91_rows: m.qc_91_rows?.length ? m.qc_91_rows : TABLE_DEFAULTS.qc_91_rows,
  qc_94_certs: m.qc_94_certs?.length ? m.qc_94_certs : TABLE_DEFAULTS.qc_94_certs,
  power_67_eff: m.power_67_eff?.length ? m.power_67_eff : TABLE_DEFAULTS.power_67_eff_rows,
  power_76_77_capex: m.power_76_77_capex?.length ? m.power_76_77_capex : TABLE_DEFAULTS.power_76_77_capex,
  power_78_capex: m.power_78_capex?.length ? m.power_78_capex : TABLE_DEFAULTS.power_78_capex,
  near_miss_obs: m.near_miss_obs?.length ? m.near_miss_obs : TABLE_DEFAULTS.near_miss_obs,
});

const SlideSection = ({ title, subtitle, defaultOpen = false, children }) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between bg-slate-50 px-4 py-2.5 text-left hover:bg-slate-100"
      >
        <div>
          <span className="text-xs font-bold text-slate-800">{title}</span>
          {subtitle && <span className="ml-2 text-[11px] text-slate-500">{subtitle}</span>}
        </div>
        {open ? <MdExpandLess className="h-4 w-4 text-slate-500" /> : <MdExpandMore className="h-4 w-4 text-slate-500" />}
      </button>
      {open && <div className="space-y-3 p-4 border-t border-slate-100">{children}</div>}
    </div>
  );
};

const ScalarGrid = ({ fields, values, onChange, cols = 3 }) => (
  <div className={`grid gap-3 ${cols === 2 ? 'grid-cols-2' : cols === 4 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-1 sm:grid-cols-3'}`}>
    {fields.map(([k, lbl, placeholder]) => (
      <label key={k} className="block text-[11px] font-medium text-slate-600">
        {lbl}
        <input
          type="text"
          value={values?.[k] || ''}
          placeholder={placeholder || ''}
          onChange={(e) => onChange(k, e.target.value)}
          className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
        />
      </label>
    ))}
  </div>
);

const TextAreaField = ({ label, value, onChange, rows = 2, placeholder = '' }) => (
  <label className="block text-[11px] font-medium text-slate-600">
    {label}
    <textarea
      rows={rows}
      value={value || ''}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
    />
  </label>
);

const EditableTable = ({ tableKey, rows, onChange }) => {
  const cols = TABLE_COLUMNS[tableKey] || [];
  const addRow = () => {
    const blank = Object.fromEntries(cols.map((c) => [c.key, c.key === 'sno' ? String(rows.length + 1) : '']));
    onChange([...rows, blank]);
  };
  const updateCell = (idx, key, val) => {
    onChange(rows.map((r, i) => (i === idx ? { ...r, [key]: val } : r)));
  };
  const removeRow = (idx) => {
    if (rows.length <= 1) {
      onChange([Object.fromEntries(cols.map((c) => [c.key, c.key === 'sno' ? '1' : '']))]);
      return;
    }
    onChange(rows.filter((_, i) => i !== idx));
  };

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-slate-50 text-left text-[11px] font-semibold text-slate-600">
              {cols.map((c) => (
                <th key={c.key} className="px-2 py-1.5 whitespace-nowrap">{c.label}</th>
              ))}
              <th className="w-8 px-1 py-1.5" />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row, idx) => (
              <tr key={idx}>
                {cols.map((c) => (
                  <td key={c.key} className="p-1">
                    <input
                      type="text"
                      value={row[c.key] ?? ''}
                      onChange={(e) => updateCell(idx, c.key, e.target.value)}
                      className="w-full min-w-[70px] rounded border border-slate-300 px-2 py-1 text-xs"
                    />
                  </td>
                ))}
                <td className="p-1 text-center">
                  <button
                    type="button"
                    onClick={() => removeRow(idx)}
                    title="Remove row"
                    className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <MdDelete className="h-3.5 w-3.5" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button
        type="button"
        onClick={addRow}
        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
      >
        <MdAdd className="h-3.5 w-3.5" /> Add Row
      </button>
    </div>
  );
};

const DeptPhotoSection = ({ deptKey, photos, captions, onCaptionChange, onUpload, onClear }) => {
  const slots = PHOTO_SLOTS_BY_DEPT[deptKey] || [];
  if (!slots.length) return null;
  return (
    <SlideSection title="Department Photos, Screenshots & Headings" subtitle={`${slots.length} slot(s)`} defaultOpen={deptKey === 'engineering'}>
      <div className="space-y-3">
        {slots.map(({ key, label, max }) => {
          const uploaded = photos[key] || [];
          return (
            <div key={key} className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-slate-800">{label}</div>
                  <div className="text-[11px] text-slate-500">
                    {uploaded.length ? `${uploaded.length}/${max} uploaded` : 'No files uploaded — slide shows placeholder'}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100">
                    <MdCloudUpload className="h-3.5 w-3.5" /> Upload
                    <input type="file" accept="image/*" multiple={max > 1} className="hidden" onChange={(e) => onUpload(key, e.target.files)} />
                  </label>
                  {uploaded.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onClear(key)}
                      className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                    >
                      <MdDelete className="h-3.5 w-3.5" /> Clear
                    </button>
                  )}
                </div>
              </div>
              <input
                type="text"
                value={captions?.[key] || ''}
                placeholder={`Heading / caption for ${key.replace('slide', 'Slide ')}`}
                onChange={(e) => onCaptionChange(key, e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
              />
            </div>
          );
        })}
      </div>
    </SlideSection>
  );
};

export default function MondayReviewExportModal({ open, onClose }) {
  const defaults = getLastSatFri();
  const [startDate, setStartDate] = useState(defaults.start);
  const [endDate, setEndDate] = useState(defaults.end);
  const [tab, setTab] = useState('preview');
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [preview, setPreview] = useState(null);

  const [manualState, setManualState] = useState(() => buildInitialManualState({}));
  const [salesBudgets, setSalesBudgets] = useState(EMPTY_3X3);
  const [salesActuals, setSalesActuals] = useState(EMPTY_3X3);
  const [monthlyBudgets, setMonthlyBudgets] = useState(EMPTY_3X3);
  const [photos, setPhotos] = useState({});

  const loadPreview = async (s = startDate, e = endDate) => {
    setLoadingPreview(true);
    try {
      const { data } = await api.get('/bi/monday-review/preview', { params: { startDate: s, endDate: e } });
      setPreview(data);
      const m = data.manual || {};
      setManualState(buildInitialManualState(m));
      setSalesBudgets(m.sales_budgets?.length === 3 ? m.sales_budgets : (m.monthly_budgets?.length === 3 ? m.monthly_budgets : EMPTY_3X3));
      setSalesActuals(m.sales_actuals?.length === 3 ? m.sales_actuals : EMPTY_3X3);
      setMonthlyBudgets(m.monthly_budgets?.length === 3 ? m.monthly_budgets : EMPTY_3X3);
      setPhotos(m.photos || {});
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load Monday Review preview.');
    } finally {
      setLoadingPreview(false);
    }
  };

  useEffect(() => {
    if (open) loadPreview(startDate, endDate);
  }, [open, startDate, endDate]);

  if (!open) return null;

  const setObjField = (section, key, val) => {
    setManualState((prev) => ({
      ...prev,
      [section]: { ...(prev[section] || {}), [key]: val },
    }));
  };

  const setNestedRows = (section, rows) => {
    setManualState((prev) => ({
      ...prev,
      [section]: { ...(prev[section] || {}), rows },
    }));
  };

  const setTopField = (key, val) => {
    setManualState((prev) => ({ ...prev, [key]: val }));
  };

  const buildManualObj = () => ({
    ...(preview?.manual || {}),
    ...manualState,
    sales_budgets: salesBudgets,
    sales_actuals: salesActuals,
    monthly_budgets: monthlyBudgets,
    photos,
  });

  const handleSaveManual = async () => {
    setSaving(true);
    try {
      await api.post('/bi/monday-review/manual-inputs', { startDate, endDate, data: buildManualObj() });
      toast.success('Manual inputs saved for this review week.');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to save manual inputs.');
    } finally {
      setSaving(false);
    }
  };

  const handleFillRandom = () => {
    const sample = generateRandomManualData();
    setManualState(buildInitialManualState(sample.manual));
    setSalesBudgets(sample.sales_budgets);
    setSalesActuals(sample.sales_actuals);
    setMonthlyBudgets(sample.monthly_budgets);
    toast.success('Filled all 6 department tabs with random test inputs.');
  };

  const handleUploadPhotos = async (slot, files) => {
    if (!files?.length) return;
    const fd = new FormData();
    fd.append('startDate', startDate);
    fd.append('endDate', endDate);
    fd.append('slot', slot);
    Array.from(files).forEach((f) => fd.append('files', f));
    try {
      const { data } = await api.post('/bi/monday-review/upload-photo', fd);
      setPhotos(data.photos || {});
      toast.success(`Uploaded ${files.length} image(s) to ${slot}.`);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Photo upload failed.');
    }
  };

  const handleClearPhotos = async (slot) => {
    try {
      const { data } = await api.delete('/bi/monday-review/photo', { data: { startDate, endDate, slot } });
      setPhotos(data.photos || {});
      toast.success(`Cleared ${slot}.`);
    } catch {
      toast.error('Failed to clear photos.');
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const res = await api.post(
        '/bi/monday-review/export',
        { startDate, endDate, manualOverride: buildManualObj() },
        { responseType: 'blob' }
      );
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a');
      a.href = url;
      a.download = `Monday_Review_${startDate}_to_${endDate}.pptx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      toast.success('Monday Review PPT downloaded.');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to generate PPT.');
    } finally {
      setExporting(false);
    }
  };

  const updateGrid = (setter, r, col, val) =>
    setter((prev) => prev.map((row, ri) => (ri === r ? row.map((v, ci) => (ci === col ? val : v)) : row)));

  const c = preview?.completeness;
  const h = preview?.highlights;
  const ehsTbtCount = preview?.ehsCounts?.tbt || 0;
  const incompleteLogs = c
    ? [
        ['DMR', c.dmrDays],
        ['Power', c.powerDays],
        ['Steam', c.steamDays],
        ['Distillery', c.distilleryDays],
      ].filter(([, days]) => (days ?? 0) < 7)
    : [];
  const allLogsComplete = c && incompleteLogs.length === 0;
  const allTabs = [{ id: 'preview', label: 'Preview & Export' }, ...DEPT_TABS];

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-3 sm:p-4 backdrop-blur-sm">
      <div className="flex h-[94vh] w-[96vw] max-w-7xl flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <MdSlideshow className="h-6 w-6 text-blue-600" />
            <div>
              <h2 className="text-lg font-bold text-slate-900">Monday Review PPT Generator</h2>
              <p className="text-xs text-slate-500">All non-DigiLog inputs organized department-wise — enter directly in UI and export PPT</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
            <MdClose className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-1 min-h-0 flex-col md:flex-row overflow-hidden">
          <aside className="w-full md:w-56 shrink-0 border-b md:border-b-0 md:border-r border-slate-200 bg-slate-50/80 p-3 flex md:flex-col gap-1 overflow-x-auto md:overflow-y-auto">
            {allTabs.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`whitespace-nowrap rounded-lg px-3.5 py-2.5 text-left text-xs font-semibold transition-colors ${
                  tab === id
                    ? 'border border-blue-200 bg-blue-50 text-blue-700 shadow-sm'
                    : 'border border-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </aside>

          <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <label className="block text-xs font-semibold text-slate-700">
              Week Start (Saturday)
              <DdMmYyyyDateInput value={startDate} onChange={(e) => setStartDate(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm" />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Week End (Friday)
              <DdMmYyyyDateInput value={endDate} onChange={(e) => setEndDate(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm" />
            </label>
          </div>

          {tab === 'preview' && (
            loadingPreview ? <p className="text-xs text-slate-500">Checking DigiLog data completeness...</p> : preview && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                <div className="flex flex-wrap gap-2 text-xs">
                  <span className={`rounded-full px-2.5 py-0.5 font-semibold ${c.dmrDays >= 7 ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>DMR: {c.dmrDays}/7d</span>
                  <span className={`rounded-full px-2.5 py-0.5 font-semibold ${c.powerDays >= 7 ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>Power: {c.powerDays}/7d</span>
                  <span className={`rounded-full px-2.5 py-0.5 font-semibold ${c.steamDays >= 7 ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>Steam: {c.steamDays}/7d</span>
                  <span className={`rounded-full px-2.5 py-0.5 font-semibold ${c.distilleryDays >= 7 ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>Distillery: {c.distilleryDays}/7d</span>
                  <span className="rounded-full bg-blue-100 px-2.5 py-0.5 font-semibold text-blue-800">EHS TBT: {ehsTbtCount}</span>
                </div>
                <div
                  className={`rounded-lg border px-3 py-2 text-xs ${
                    allLogsComplete
                      ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                      : 'border-amber-200 bg-amber-50/70 text-amber-900'
                  }`}
                >
                  <span className="font-semibold">
                    {allLogsComplete
                      ? 'All 4 daily DigiLog sources (DMR, Power, Steam, Distillery) are complete (7/7 days).'
                      : `Incomplete DigiLog data: ${incompleteLogs.map(([name, days]) => `${name} (${days ?? 0}/7d)`).join(', ')}.`}
                  </span>{' '}
                  <span className="text-slate-700">
                    {ehsTbtCount > 0
                      ? `${ehsTbtCount} EHS Toolbox Talk record(s) found for Slides 86–87.`
                      : 'No EHS TBT records logged this week — upload fallback photos in Distillery & EHS if needed for Slides 86–87.'}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs sm:grid-cols-6">
                  <div className="rounded-lg border border-slate-200 bg-white p-2"><div className="text-slate-500">Crush</div><div className="font-bold text-slate-900">{h.crushLq} LQ</div></div>
                  <div className="rounded-lg border border-slate-200 bg-white p-2"><div className="text-slate-500">Recovery</div><div className="font-bold text-slate-900">{h.recoveryPct}%</div></div>
                  <div className="rounded-lg border border-slate-200 bg-white p-2"><div className="text-slate-500">Sugar</div><div className="font-bold text-slate-900">{h.sugarLq} LQ</div></div>
                  <div className="rounded-lg border border-slate-200 bg-white p-2"><div className="text-slate-500">Power Gen</div><div className="font-bold text-slate-900">{h.powerGenLu} LU</div></div>
                  <div className="rounded-lg border border-slate-200 bg-white p-2"><div className="text-slate-500">Export</div><div className="font-bold text-slate-900">{h.powerExportLu} LU</div></div>
                  <div className="rounded-lg border border-slate-200 bg-white p-2"><div className="text-slate-500">Ethanol</div><div className="font-bold text-slate-900">{h.ethanolLl} LL</div></div>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700">
                  <span className="font-semibold text-slate-900">Weekly Highlights ({startDate} to {endDate}):</span>{' '}
                  {h.crushLq} LQ cane crushed at {h.recoveryPct}% avg recovery producing {h.sugarLq} LQ sugar; {h.powerGenLu} LU power generated ({h.powerExportLu} LU exported to grid); {h.ethanolLl} LL ethanol produced.{' '}
                  <span className="text-slate-500">(LQ = Lakh Quintals, LU = Lakh Units, LL = Lakh Litres)</span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Switch across the 6 department tabs in the left sidebar to enter any non-DigiLog figures, tables, commentary, or photos directly before exporting.
                </p>
              </div>
            )
          )}

          {tab === 'overview' && (() => {
            const endDt = endDate ? new Date(`${endDate}T00:00:00`) : new Date();
            const fmtMon = (d) => `${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
            const curMonLbl = fmtMon(endDt);
            const prevDt = new Date(endDt.getFullYear(), endDt.getMonth() - 1, 1);
            const lastMonLbl = fmtMon(prevDt);
            const tillEndLbl = `${String(endDt.getDate()).padStart(2, '0')}-${String(endDt.getMonth() + 1).padStart(2, '0')}-${endDt.getFullYear()}`;
            const fyStartYr = endDt.getMonth() >= 3 ? endDt.getFullYear() : endDt.getFullYear() - 1;
            const fyLbl = `F.Y. ${fyStartYr}-${String(fyStartYr + 1).slice(-2)}`;
            const divMeta = [
              { label: 'Sugar (LQ)', key: 'sugar' },
              { label: 'Power (LU)', key: 'power' },
              { label: 'Ethanol (LL)', key: 'ethanol' },
            ];
            const s2Act = preview?.slide2Actuals || {};
            return (
            <div className="space-y-3">
              <SlideSection title={`Slide 2 — Production & Sales (Budget vs Actual · ${fyLbl})`} subtitle="Matches Slide 2 PPT tables verbatim" defaultOpen>
                <div className="space-y-4">
                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <div className="bg-slate-800 px-3 py-1.5 text-xs font-bold text-white">
                      Sales ({fyLbl}) — Enter Budgeted &amp; Actual
                    </div>
                    <table className="w-full border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-100 text-center text-[11px] font-bold text-slate-700 border-b border-slate-200">
                          <th rowSpan={2} className="border-r border-slate-200 px-2.5 py-2 text-left">Particulars</th>
                          <th colSpan={2} className="border-r border-slate-200 px-2 py-1.5">Current Month ({curMonLbl})</th>
                          <th colSpan={2} className="border-r border-slate-200 px-2 py-1.5">Last Month ({lastMonLbl})</th>
                          <th colSpan={2} className="px-2 py-1.5">YTD Till Last Month</th>
                        </tr>
                        <tr className="bg-slate-50 text-center text-[10px] font-semibold text-slate-600 border-b border-slate-200">
                          <th className="border-r border-slate-200 px-2 py-1">Budgeted</th>
                          <th className="border-r border-slate-200 px-2 py-1">Actual (till {tillEndLbl})</th>
                          <th className="border-r border-slate-200 px-2 py-1">Budgeted</th>
                          <th className="border-r border-slate-200 px-2 py-1">Actual</th>
                          <th className="border-r border-slate-200 px-2 py-1">Budgeted</th>
                          <th className="px-2 py-1">Actual</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {divMeta.map(({ label }, ri) => (
                          <tr key={label} className="bg-white">
                            <td className="border-r border-slate-200 px-2.5 py-1.5 font-semibold text-slate-800 whitespace-nowrap">{label}</td>
                            {[1, 2, 3].map((ci) => (
                              <React.Fragment key={ci}>
                                <td className="border-r border-slate-200 p-1">
                                  <input
                                    type="text"
                                    placeholder="Budget"
                                    value={salesBudgets[ri]?.[ci] || ''}
                                    onChange={(e) => updateGrid(setSalesBudgets, ri, ci, e.target.value)}
                                    className="w-full min-w-[72px] rounded border border-amber-300 bg-amber-50/40 px-2 py-1 text-center text-xs focus:border-blue-500 focus:outline-none"
                                  />
                                </td>
                                <td className={`${ci < 3 ? 'border-r border-slate-200' : ''} p-1`}>
                                  <input
                                    type="text"
                                    placeholder="Actual"
                                    value={salesActuals[ri]?.[ci] || ''}
                                    onChange={(e) => updateGrid(setSalesActuals, ri, ci, e.target.value)}
                                    className="w-full min-w-[72px] rounded border border-slate-300 px-2 py-1 text-center text-xs focus:border-blue-500 focus:outline-none"
                                  />
                                </td>
                              </React.Fragment>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="overflow-x-auto rounded-lg border border-slate-200">
                    <div className="bg-slate-800 px-3 py-1.5 text-xs font-bold text-white">
                      Production ({fyLbl}) — Enter Budgeted (Actuals auto-filled from DigiLog)
                    </div>
                    <table className="w-full border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-100 text-center text-[11px] font-bold text-slate-700 border-b border-slate-200">
                          <th rowSpan={2} className="border-r border-slate-200 px-2.5 py-2 text-left">Particulars</th>
                          <th colSpan={2} className="border-r border-slate-200 px-2 py-1.5">Current Month ({curMonLbl})</th>
                          <th colSpan={2} className="border-r border-slate-200 px-2 py-1.5">Last Month ({lastMonLbl})</th>
                          <th colSpan={2} className="px-2 py-1.5">YTD Till Last Month</th>
                        </tr>
                        <tr className="bg-slate-50 text-center text-[10px] font-semibold text-slate-600 border-b border-slate-200">
                          <th className="border-r border-slate-200 px-2 py-1">Budgeted</th>
                          <th className="border-r border-slate-200 px-2 py-1 text-emerald-700">Actual (Auto)</th>
                          <th className="border-r border-slate-200 px-2 py-1">Budgeted</th>
                          <th className="border-r border-slate-200 px-2 py-1 text-emerald-700">Actual (Auto)</th>
                          <th className="border-r border-slate-200 px-2 py-1">Budgeted</th>
                          <th className="px-2 py-1 text-emerald-700">Actual (Auto)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {divMeta.map(({ label, key }, ri) => (
                          <tr key={label} className="bg-white">
                            <td className="border-r border-slate-200 px-2.5 py-1.5 font-semibold text-slate-800 whitespace-nowrap">{label}</td>
                            {[1, 2, 3].map((ci) => (
                              <React.Fragment key={ci}>
                                <td className="border-r border-slate-200 p-1">
                                  <input
                                    type="text"
                                    placeholder="Budget"
                                    value={monthlyBudgets[ri]?.[ci] || ''}
                                    onChange={(e) => updateGrid(setMonthlyBudgets, ri, ci, e.target.value)}
                                    className="w-full min-w-[72px] rounded border border-amber-300 bg-amber-50/40 px-2 py-1 text-center text-xs focus:border-blue-500 focus:outline-none"
                                  />
                                </td>
                                <td className={`${ci < 3 ? 'border-r border-slate-200' : ''} bg-emerald-50/50 px-2 py-1 text-center font-semibold text-emerald-800 whitespace-nowrap`}>
                                  {s2Act[key]?.[ci - 1] !== undefined ? s2Act[key][ci - 1] : 'Auto'}
                                </td>
                              </React.Fragment>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </SlideSection>

              <SlideSection title="Slide 3 — Cane Payment Summary" subtitle="Fills Row 8 (Cane Payment Cr) — all other Slide 3 KPIs come from DigiLog">
                <ScalarGrid
                  fields={[
                    ['cw', 'Current Week (Cr)', 'e.g. 12.50'],
                    ['lw', 'Last Week (Cr)', 'e.g. 11.80'],
                    ['td', 'Till Date (Cr)', 'e.g. 42.50'],
                  ]}
                  values={manualState.cane_payment}
                  onChange={(k, v) => setObjField('cane_payment', k, v)}
                />
              </SlideSection>

              <SlideSection title="Slides 8 & 17 — Pol Balance Comparison with Nearby Mills (To Date)" subtitle="Matches Slide 8 verbatim · Aira is auto-filled from DigiLog">
                <div className="overflow-x-auto rounded-lg border border-slate-200">
                  <table className="w-full border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-800 text-center text-[11px] font-bold text-white">
                        <th className="border-r border-slate-700 px-2.5 py-2 text-left">Factory / Parameter</th>
                        <th className="border-r border-slate-700 px-2.5 py-2 text-emerald-300">Aira (Auto)</th>
                        <th className="border-r border-slate-700 px-2.5 py-2">Gola</th>
                        <th className="border-r border-slate-700 px-2.5 py-2">Kumbhi</th>
                        <th className="px-2.5 py-2">Hargaon</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {SLIDE8_ROWS.map(({ key, label }) => {
                        const rowVals = manualState.slide8_nearby?.[key] || {};
                        const airaVal = preview?.slide8Aira?.[key];
                        return (
                          <tr key={key} className={key === 'ly_pol_cane' ? 'bg-slate-50/80' : 'bg-white'}>
                            <td className="border-r border-slate-200 px-2.5 py-1.5 font-semibold text-slate-800 whitespace-nowrap">{label}</td>
                            <td className="border-r border-slate-200 bg-emerald-50/50 px-2.5 py-1.5 text-center font-semibold text-emerald-800 whitespace-nowrap">
                              {airaVal !== undefined ? airaVal : 'Auto'}
                            </td>
                            {['gola', 'kumbhi', 'hargaon'].map((mill, mi) => (
                              <td key={mill} className={`${mi < 2 ? 'border-r border-slate-200' : ''} p-1`}>
                                <input
                                  type="text"
                                  placeholder="%"
                                  value={rowVals[mill] || ''}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setManualState((prev) => ({
                                      ...prev,
                                      slide8_nearby: {
                                        ...(prev.slide8_nearby || EMPTY_SLIDE8_NEARBY),
                                        [key]: { ...(prev.slide8_nearby?.[key] || {}), [mill]: val },
                                      },
                                    }));
                                  }}
                                  className="w-full min-w-[72px] rounded border border-slate-300 px-2 py-1 text-center text-xs focus:border-blue-500 focus:outline-none"
                                />
                              </td>
                            ))}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </SlideSection>
            </div>
            );
          })()}

          {tab === 'cane' && (
            <div className="space-y-3">
              <SlideSection title="Slide 11 — Last Season Reference">
                <ScalarGrid
                  cols={2}
                  fields={[
                    ['total', 'Last Season Total Crush', 'e.g. 125.4 LQ'],
                    ['same_day', 'Last Season Same-Day Crush', 'e.g. 34.2 LQ'],
                  ]}
                  values={manualState.last_season_11}
                  onChange={(k, v) => setObjField('last_season_11', k, v)}
                />
              </SlideSection>

              <SlideSection title="Slide 20 — Loader Breakdowns & Centre Status">
                <div className="space-y-3">
                  <div>
                    <div className="mb-1 text-xs font-semibold text-slate-700">Loader Breakdowns</div>
                    <EditableTable tableKey="loader_breakdowns" rows={manualState.loader_breakdowns} onChange={(rows) => setTopField('loader_breakdowns', rows)} />
                  </div>
                  <div>
                    <div className="mb-1 text-xs font-semibold text-slate-700">Centre Loader Summary</div>
                    <EditableTable tableKey="loader_centres" rows={manualState.loader_centres} onChange={(rows) => setTopField('loader_centres', rows)} />
                  </div>
                </div>
              </SlideSection>

              <SlideSection title="Slide 21 — Logistics Road Accidents">
                <ScalarGrid
                  cols={2}
                  fields={[
                    ['count', 'Accident Count', 'e.g. 2'],
                    ['ratio', 'Accident Ratio / Remarks', 'e.g. 0.04%'],
                  ]}
                  values={manualState.road_accidents_21}
                  onChange={(k, v) => setObjField('road_accidents_21', k, v)}
                />
                <EditableTable tableKey="road_accidents_rows" rows={manualState.road_accidents_21.rows} onChange={(rows) => setNestedRows('road_accidents_21', rows)} />
              </SlideSection>

              <SlideSection title="Slide 22 — Call Centre Summary">
                <ScalarGrid
                  cols={2}
                  fields={[['pct', 'Resolution %', 'e.g. 96.4%']]}
                  values={{ pct: manualState.call_centre_pct }}
                  onChange={(_, v) => setTopField('call_centre_pct', v)}
                />
                <EditableTable tableKey="call_centre" rows={manualState.call_centre} onChange={(rows) => setTopField('call_centre', rows)} />
              </SlideSection>

              <SlideSection title="Slide 23 — Cane Payment Comparison (Mills)">
                <EditableTable tableKey="cane_payment_mills" rows={manualState.cane_payment_mills} onChange={(rows) => setTopField('cane_payment_mills', rows)} />
              </SlideSection>

              <SlideSection title="Slide 24 — Autumn Planting Progress">
                <EditableTable tableKey="autumn_planting" rows={manualState.autumn_planting} onChange={(rows) => setTopField('autumn_planting', rows)} />
              </SlideSection>

              <SlideSection title="Slide 26 — GPS Fleet Tracking">
                <ScalarGrid
                  fields={[
                    ['feeding', 'GPS Feeding Centres', 'e.g. 88'],
                    ['installed', 'GPS Installed', 'e.g. 340'],
                    ['active', 'GPS Active', 'e.g. 328'],
                  ]}
                  values={manualState.gps}
                  onChange={(k, v) => setObjField('gps', k, v)}
                />
              </SlideSection>

              <SlideSection title="Slide 27 — Saksham App Queries">
                <EditableTable tableKey="saksham_queries" rows={manualState.saksham_queries} onChange={(rows) => setTopField('saksham_queries', rows)} />
              </SlideSection>

              <SlideSection title="Slide 28 — Kolhu / Crusher Survey">
                <EditableTable tableKey="kolhu_crushers" rows={manualState.kolhu_crushers} onChange={(rows) => setTopField('kolhu_crushers', rows)} />
              </SlideSection>

              <SlideSection title="Slides 25, 29 & 30 — Ganna Doctor Date & Event Captions">
                <ScalarGrid
                  fields={[
                    ['slide25_till', 'Slide 25 — Till Date Label', 'e.g. Till 04 Dec 2026'],
                    ['slide29', 'Slide 29 — Event / Reflector Caption', 'Caption for Slide 29'],
                    ['slide30', 'Slide 30 — Field / DCO Visit Caption', 'Caption for Slide 30'],
                  ]}
                  values={{ slide25_till: manualState.slide25_till, slide29: manualState.captions.slide29, slide30: manualState.captions.slide30 }}
                  onChange={(k, v) => (k === 'slide25_till' ? setTopField(k, v) : setObjField('captions', k, v))}
                />
              </SlideSection>

              <DeptPhotoSection deptKey="cane" photos={photos} captions={manualState.captions} onCaptionChange={(k, v) => setObjField('captions', k, v)} onUpload={handleUploadPhotos} onClear={handleClearPhotos} />
            </div>
          )}

          {tab === 'engineering' && (
            <div className="space-y-3">
              <SlideSection title="Slides 32 & 33 — Engineering Commentary & Highlights" defaultOpen>
                <TextAreaField label="Slide 32 — Engineering Overview Commentary" value={manualState.engg_commentary.s32} onChange={(v) => setObjField('engg_commentary', 's32', v)} />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <TextAreaField label="Slide 33 — Highlight 1" value={manualState.engg_commentary.s33_1} onChange={(v) => setObjField('engg_commentary', 's33_1', v)} />
                  <TextAreaField label="Slide 33 — Highlight 2" value={manualState.engg_commentary.s33_2} onChange={(v) => setObjField('engg_commentary', 's33_2', v)} />
                  <TextAreaField label="Slide 33 — Highlight 3" value={manualState.engg_commentary.s33_3} onChange={(v) => setObjField('engg_commentary', 's33_3', v)} />
                  <TextAreaField label="Slide 33 — Highlight 4" value={manualState.engg_commentary.s33_4} onChange={(v) => setObjField('engg_commentary', 's33_4', v)} />
                </div>
              </SlideSection>

              <SlideSection title="Slides 35–37 — Multi-Season Engineering Comparison">
                <ScalarGrid
                  fields={[
                    ['s35_note', 'Slide 35 Note', ''],
                    ['s36_note', 'Slide 36 Note', ''],
                    ['s37_note', 'Slide 37 Note', ''],
                  ]}
                  values={manualState.engg_season_comp}
                  onChange={(k, v) => setObjField('engg_season_comp', k, v)}
                />
                <EditableTable tableKey="engg_season_comp_rows" rows={manualState.engg_season_comp.rows} onChange={(rows) => setNestedRows('engg_season_comp', rows)} />
              </SlideSection>

              <SlideSection title="Slides 38, 39, 40 & 41 — Milling KPIs, Unlogged Metrics & Chart">
                <ScalarGrid
                  cols={2}
                  fields={[
                    ['prep_index', 'Slide 39 — Preparatory Index %', 'e.g. 88.5'],
                    ['primary_ext', 'Slide 41 — Primary Extraction %', 'e.g. 74.2'],
                  ]}
                  values={manualState.engg}
                  onChange={(k, v) => setObjField('engg', k, v)}
                />
                <ScalarGrid
                  fields={[
                    ['hrs_util_pct', 'Hours Utilized (%)', 'e.g. 98.1'],
                    ['planned_stop_hrs', 'Planned Stoppage (Hrs)', 'e.g. 2.5'],
                    ['forced_stop_hrs', 'Forced Shutdown (Hrs)', 'e.g. 1.0'],
                    ['cap_util_excl_pct', 'Capacity Util. Excl. Stop (%)', 'e.g. 100.5'],
                    ['cap_util_incl_pct', 'Capacity Util. Incl. Stop (%)', 'e.g. 98.2'],
                    ['crush_rate_excl', 'Crush Rate Excl. Stop (Qtls)', 'e.g. 101200'],
                    ['steam_kg_qtl', 'Steam Cons. (Kg/Qtl)', 'e.g. 5.5'],
                    ['power_kw_tc', 'Power Cons. (KW/T Cane)', 'e.g. 31.8'],
                    ['lubricant_kg', 'Grease & Lubricants (Kg/10T)', 'e.g. 0.04'],
                  ]}
                  values={manualState.engg_unlogged_38_39}
                  onChange={(k, v) => setObjField('engg_unlogged_38_39', k, v)}
                />
                <TextAreaField label="Slide 40 — Chart Notes" value={manualState.engg_chart_40.notes} onChange={(v) => setObjField('engg_chart_40', 'notes', v)} />
                <EditableTable tableKey="engg_chart_40_rows" rows={manualState.engg_chart_40.rows} onChange={(rows) => setNestedRows('engg_chart_40', rows)} />
              </SlideSection>

              <SlideSection title="Slide 45 — Major Engineering Stoppages (> 30 min)">
                <EditableTable tableKey="engg_stoppages_45" rows={manualState.engg_stoppages_45} onChange={(rows) => setTopField('engg_stoppages_45', rows)} />
              </SlideSection>

              <SlideSection title="Slide 46 — Long Delivery Items / Capex Commentary">
                <TextAreaField label="Long Delivery / Pending Procurement Details" rows={3} value={manualState.long_delivery_46} onChange={(v) => setTopField('long_delivery_46', v)} />
              </SlideSection>

              <DeptPhotoSection deptKey="engineering" photos={photos} captions={manualState.captions} onCaptionChange={(k, v) => setObjField('captions', k, v)} onUpload={handleUploadPhotos} onClear={handleClearPhotos} />
            </div>
          )}

          {tab === 'production' && (
            <div className="space-y-3">
              <SlideSection title="Slides 48 & 50 — Production Observations & Utilities" defaultOpen>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <TextAreaField label="Slide 48 — General Observation 1" value={manualState.prod_48_obs.obs1} onChange={(v) => setObjField('prod_48_obs', 'obs1', v)} />
                  <TextAreaField label="Slide 48 — General Observation 2" value={manualState.prod_48_obs.obs2} onChange={(v) => setObjField('prod_48_obs', 'obs2', v)} />
                </div>
                <EditableTable tableKey="prod_50_rows" rows={manualState.prod_50_rows} onChange={(rows) => setTopField('prod_50_rows', rows)} />
                <ScalarGrid
                  fields={[
                    ['stm_qtl_lw', 'Slide 50 — Steam/Qtl Sugar (LW)', ''],
                    ['stm_qtl_td', 'Slide 50 — Steam/Qtl Sugar (TD)', ''],
                    ['stm_cane_lw', 'Slide 50 — Steam % Cane (LW)', ''],
                    ['stm_cane_td', 'Slide 50 — Steam % Cane (TD)', ''],
                    ['pwr_t_lw', 'Slide 50 — Power/T Sugar (LW)', ''],
                    ['pwr_t_td', 'Slide 50 — Power/T Sugar (TD)', ''],
                  ]}
                  values={manualState.prod_50_steam_power}
                  onChange={(k, v) => setObjField('prod_50_steam_power', k, v)}
                />
              </SlideSection>

              <SlideSection title="Slides 51–52 — Sugar Projections & Grade Mix">
                <ScalarGrid
                  fields={[
                    ['proj_crush', 'Projected Crush', ''],
                    ['proj_recovery', 'Projected Recovery %', ''],
                    ['proj_sugar', 'Projected Sugar', ''],
                    ['m31_pct', 'M-31 Grade %', ''],
                    ['s31_pct', 'S-31 Grade %', ''],
                    ['remarks', 'Remarks', ''],
                  ]}
                  values={manualState.prod_52}
                  onChange={(k, v) => setObjField('prod_52', k, v)}
                />
              </SlideSection>

              <SlideSection title="Slides 54–55 — Molasses Stock & B/C-Heavy">
                <ScalarGrid
                  fields={[
                    ['molasses_stock', 'Molasses Stock (Qtls)', ''],
                    ['b_heavy', 'B-Heavy Molasses', ''],
                    ['c_heavy', 'C-Heavy Molasses', ''],
                    ['nov26_val', 'Nov-26 Chart Value', ''],
                    ['remarks', 'Remarks', ''],
                  ]}
                  values={manualState.prod_54_55}
                  onChange={(k, v) => setObjField('prod_54_55', k, v)}
                />
              </SlideSection>

              <SlideSection title="Slide 56 — CAPEX Status: Spend & Benefits" subtitle="Auto-sums spend total, updates bar chart & benefit list">
                <EditableTable tableKey="prod_56_capex" rows={manualState.prod_56_capex} onChange={(rows) => setTopField('prod_56_capex', rows)} />
              </SlideSection>

              <SlideSection title="Slides 58 & 59 — Second & Third Vapour Steam Saving ROI">
                <div className="text-xs font-semibold text-slate-700">Slide 58 — A1 Massecuite Second Vapour</div>
                <ScalarGrid
                  fields={[
                    ['cane_mt', 'Cane Crushed Basis (MT)', 'e.g. 820,000'],
                    ['a1_pct', 'A1 Massecuite %', 'e.g. 4%'],
                    ['stm_pct', 'Steam Cons. % Massecuite', 'e.g. 40%'],
                    ['stm_req_mt', 'Steam Required (MT)', 'e.g. 13,120'],
                    ['stm_saved_pct', 'Steam Saved %', 'e.g. 40%'],
                    ['stm_saved_mt', 'Steam Saved (MT)', 'e.g. 5,248 MT'],
                    ['bag_saved_mt', 'Bagasse Saved (MT)', 'e.g. 2,385 MT'],
                    ['savings_lakh', 'Savings (₹ Lacs/season)', 'e.g. ₹71.56'],
                    ['investment_lakh', 'Investment (₹ Lacs)', 'e.g. ₹0.1 Lacs'],
                  ]}
                  values={manualState.prod_58_roi}
                  onChange={(k, v) => setObjField('prod_58_roi', k, v)}
                />
                <div className="text-xs font-semibold text-slate-700 pt-2">Slide 59 — Third Vapour Raw Massecuite</div>
                <ScalarGrid
                  fields={[
                    ['existing_stm', 'Existing Steam % Cane', 'e.g. 43.5%'],
                    ['delta_pts', 'Reduction (pts)', 'e.g. -0.5 pts'],
                    ['after_stm', 'Steam % After Mod', 'e.g. 43.0%'],
                    ['stm_saved_mt', 'Steam Saved (MT)', 'e.g. 4,100 MT'],
                    ['bag_saved_mt', 'Bagasse Saved (MT)', 'e.g. 1,864 MT'],
                    ['benefit_lakh', 'Cost Benefit (₹ Lacs)', 'e.g. ₹55.91'],
                    ['investment_lakh', 'Investment (₹ Lacs)', 'e.g. ₹53 Lacs'],
                  ]}
                  values={manualState.prod_59_roi}
                  onChange={(k, v) => setObjField('prod_59_roi', k, v)}
                />
              </SlideSection>

              <SlideSection title="Slides 61 & 62 — Decanter Installation ROI & Financial Impact">
                <div className="text-xs font-semibold text-slate-700">Slide 61 — ROI Summary</div>
                <ScalarGrid
                  fields={[
                    ['invested', 'Invested Cost', 'e.g. ₹285 lakh'],
                    ['gross_benefit', 'Gross Annual Benefit', 'e.g. ₹258 lakh'],
                    ['net_saving', 'Net Annual Saving', 'e.g. ₹194.46 lakh'],
                  ]}
                  values={manualState.prod_61_roi}
                  onChange={(k, v) => setObjField('prod_61_roi', k, v)}
                />
                <TextAreaField label="Slide 61 — Business Case Summary" value={manualState.prod_61_roi.business_case} onChange={(v) => setObjField('prod_61_roi', 'business_case', v)} />
                <div className="text-xs font-semibold text-slate-700 pt-2">Slide 62 — Annual Financial Impact Breakdown</div>
                <ScalarGrid
                  fields={[
                    ['bagacillo', 'Reduced Bagacillo', 'e.g. ₹114.10 lakh'],
                    ['sugar_loss', 'Lower Sugar Loss in Mud', 'e.g. ₹78.62 lakh'],
                    ['bagasse_save', 'Bagasse Saving', 'e.g. ₹64.83 lakh'],
                    ['gross_total', 'Total Gross Benefit', 'e.g. ₹257.55 lakh'],
                    ['mud_ded', 'Mud Deduction', 'e.g. ₹9.49 lakh'],
                    ['chem_cost', 'Chemical Cost', 'e.g. ₹21.00 lakh'],
                    ['maint_cost', 'Annual Maintenance', 'e.g. ₹20.00 lakh'],
                    ['operators', 'Trained Operators', 'e.g. ₹12.60 lakh'],
                    ['ded_total', 'Total Deductions', 'e.g. ₹63.09 lakh'],
                    ['net_saving', 'Net Annual Saving', 'e.g. ₹194.46 lakh'],
                  ]}
                  values={manualState.prod_62_roi}
                  onChange={(k, v) => setObjField('prod_62_roi', k, v)}
                />
              </SlideSection>

              <SlideSection title="Slide 64 — Production / Power Executive Commentary">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <TextAreaField label="Commentary Box 1" value={manualState.power_commentary_64.c1} onChange={(v) => setObjField('power_commentary_64', 'c1', v)} />
                  <TextAreaField label="Commentary Box 2" value={manualState.power_commentary_64.c2} onChange={(v) => setObjField('power_commentary_64', 'c2', v)} />
                  <TextAreaField label="Commentary Box 3" value={manualState.power_commentary_64.c3} onChange={(v) => setObjField('power_commentary_64', 'c3', v)} />
                  <TextAreaField label="Commentary Box 4" value={manualState.power_commentary_64.c4} onChange={(v) => setObjField('power_commentary_64', 'c4', v)} />
                </div>
              </SlideSection>

              <SlideSection title="Slides 91 & 94 — Quality Control & Certifications">
                <EditableTable tableKey="qc_91_rows" rows={manualState.qc_91_rows} onChange={(rows) => setTopField('qc_91_rows', rows)} />
                <EditableTable tableKey="qc_94_certs" rows={manualState.qc_94_certs} onChange={(rows) => setTopField('qc_94_certs', rows)} />
              </SlideSection>
            </div>
          )}

          {tab === 'power' && (
            <div className="space-y-3">
              <SlideSection title="Slide 65 — Boiler & Turbine Availability / PLF" defaultOpen>
                <TextAreaField label="Slide 65 Remark" value={manualState.power_65_avail.remark} onChange={(v) => setObjField('power_65_avail', 'remark', v)} />
                <EditableTable tableKey="power_65_avail_rows" rows={manualState.power_65_avail.rows} onChange={(rows) => setNestedRows('power_65_avail', rows)} />
              </SlideSection>

              <SlideSection title="Slides 67 & 68 — Boiler Efficiency & Notes">
                <EditableTable tableKey="power_67_eff_rows" rows={manualState.power_67_eff} onChange={(rows) => setTopField('power_67_eff', rows)} />
                <TextAreaField label="Slide 68 — Power Plant Note" value={manualState.power_68_note} onChange={(v) => setTopField('power_68_note', v)} />
              </SlideSection>

              <SlideSection title="Slide 70 — Gross Specific Heat Rate (SHR)">
                <ScalarGrid
                  cols={4}
                  fields={[
                    ['gross_shr_lw', 'LW Gross SHR', ''],
                    ['gross_shr_cw', 'CW Gross SHR', ''],
                    ['gross_shr_todate', 'To-Date Gross SHR', ''],
                    ['target_shr', 'Target SHR', ''],
                  ]}
                  values={manualState.power_70_shr}
                  onChange={(k, v) => setObjField('power_70_shr', k, v)}
                />
              </SlideSection>

              <SlideSection title="Slide 71 — Bagasse Stock">
                <ScalarGrid
                  fields={[
                    ['opening_stock', 'Opening Stock (MT)', 'e.g. 12500'],
                    ['sale_td', 'Sale To-Date (MT)', 'e.g. 850'],
                    ['lw_stock', 'LW Closing Stock (MT)', 'e.g. 11900'],
                  ]}
                  values={manualState.bagasse}
                  onChange={(k, v) => setObjField('bagasse', k, v)}
                />
              </SlideSection>

              <SlideSection title="Slide 72 — Energy Saving Initiatives">
                <ScalarGrid
                  fields={[
                    ['note1', 'Highlight 1', ''],
                    ['note2', 'Highlight 2', ''],
                    ['note3', 'Highlight 3', ''],
                  ]}
                  values={manualState.power_72_energy}
                  onChange={(k, v) => setObjField('power_72_energy', k, v)}
                />
                <EditableTable tableKey="power_72_energy_rows" rows={manualState.power_72_energy.rows} onChange={(rows) => setNestedRows('power_72_energy', rows)} />
              </SlideSection>

              <SlideSection title="Slides 74–78 — Thermal Observations & Power Capex">
                <ScalarGrid
                  fields={[
                    ['obs1', 'Slide 74 — Thermal Obs 1', ''],
                    ['obs2', 'Slide 74 — Thermal Obs 2', ''],
                    ['obs3', 'Slide 74 — Thermal Obs 3', ''],
                    ['s1', 'Slide 75 — Summary 1', ''],
                    ['s2', 'Slide 75 — Summary 2', ''],
                    ['s3', 'Slide 75 — Summary 3', ''],
                  ]}
                  values={{ ...manualState.power_74_obs, ...manualState.power_75_summary }}
                  onChange={(k, v) => (k.startsWith('obs') ? setObjField('power_74_obs', k, v) : setObjField('power_75_summary', k, v))}
                />
                <EditableTable tableKey="power_76_77_capex" rows={manualState.power_76_77_capex} onChange={(rows) => setTopField('power_76_77_capex', rows)} />
                <EditableTable tableKey="power_78_capex" rows={manualState.power_78_capex} onChange={(rows) => setTopField('power_78_capex', rows)} />
              </SlideSection>

              <DeptPhotoSection deptKey="power" photos={photos} captions={manualState.captions} onCaptionChange={(k, v) => setObjField('captions', k, v)} onUpload={handleUploadPhotos} onClear={handleClearPhotos} />
            </div>
          )}

          {tab === 'distillery' && (
            <div className="space-y-3">
              <SlideSection title="Slide 82 — Distillery Downtime & Specific Power" defaultOpen>
                <ScalarGrid
                  fields={[
                    ['downtime_cw', 'CW Downtime (Hrs)', 'e.g. 4.5'],
                    ['downtime_lw', 'LW Downtime (Hrs)', 'e.g. 3.0'],
                    ['downtime_td', 'To-Date Downtime (Hrs)', 'e.g. 18.2'],
                    ['power_kwh_bl', 'CW Specific Power (kWh/BL)', 'e.g. 0.48'],
                    ['power_kwh_bl_lw', 'LW Specific Power (kWh/BL)', 'e.g. 0.49'],
                    ['power_kwh_bl_td', 'TD Specific Power (kWh/BL)', 'e.g. 0.50'],
                  ]}
                  values={manualState.distillery}
                  onChange={(k, v) => setObjField('distillery', k, v)}
                />
              </SlideSection>

              <SlideSection title="Slides 88 & 89 — EHS Near-Miss Observations">
                <EditableTable tableKey="near_miss_obs" rows={manualState.near_miss_obs} onChange={(rows) => setTopField('near_miss_obs', rows)} />
              </SlideSection>

              <DeptPhotoSection deptKey="distillery" photos={photos} captions={manualState.captions} onCaptionChange={(k, v) => setObjField('captions', k, v)} onUpload={handleUploadPhotos} onClear={handleClearPhotos} />
            </div>
          )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-6 py-3.5 rounded-b-2xl shrink-0">
          <div className="text-[11px] text-slate-500">
            Save Inputs persists all 6 department tabs to this review week so you can export anytime.
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleFillRandom}
              className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100"
              title="Populate all department tabs with random test values"
            >
              <MdAutoFixHigh className="h-4 w-4" />
              Fill Random (Test)
            </button>
            <button
              type="button"
              onClick={handleSaveManual}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              <MdSave className="h-4 w-4" />
              {saving ? 'Saving...' : 'Save Inputs'}
            </button>
            <button
              type="button"
              onClick={handleExport}
              disabled={exporting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <MdSlideshow className="h-4 w-4" />
              {exporting ? 'Generating PPT...' : 'Generate & Download PPT'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
