import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { MdClose, MdDelete, MdDownload, MdPhotoLibrary, MdSave, MdSlideshow, MdUploadFile } from 'react-icons/md';
import toast from 'react-hot-toast';
import api from '../../api/axios';

function getDefaultSatFriWeek() {
  const now = new Date();
  const day = now.getDay();
  const daysSinceFri = (day - 5 + 7) % 7 || 7;
  const fri = new Date(now);
  fri.setDate(now.getDate() - daysSinceFri);
  const sat = new Date(fri);
  sat.setDate(fri.getDate() - 6);
  const fmt = (d) => d.toISOString().slice(0, 10);
  return { startDate: fmt(sat), endDate: fmt(fri) };
}

const PHOTO_SLOTS = [
  { key: 'slide25', label: 'Slide 25 — Ganna Doctor App (2 screenshots: Dashboard + ML Queue)', max: 2 },
  { key: 'slide29', label: 'Slide 29 — Cane Event / Reflector Drive Photos (up to 6)', max: 6 },
  { key: 'slide30', label: 'Slide 30 — Cane Field / DCO Visit Photos (up to 3)', max: 3 },
  { key: 'slide43', label: 'Slide 43 — Engineering RCA Photos (up to 5)', max: 5 },
  { key: 'slide44', label: 'Slide 44 — Engineering SCADA / Control Logic (1 screenshot)', max: 1 },
  { key: 'slide74', label: 'Slide 74 — Power Thermal Camera Photos (up to 2)', max: 2 },
  { key: 'slide86', label: 'Slide 86 — Distillery TBT Fallback (2 photos if EHS form empty)', max: 2 },
  { key: 'slide87', label: 'Slide 87 — Distillery TBT Fallback (2 photos if EHS form empty)', max: 2 },
];

const EMPTY_3X3 = [['Sugar', '', '', ''], ['Power', '', '', ''], ['Ethanol', '', '', '']];

export default function MondayReviewExportModal({ open, onClose }) {
  const def = getDefaultSatFriWeek();
  const [tab, setTab] = useState('preview');
  const [startDate, setStartDate] = useState(def.startDate);
  const [endDate, setEndDate] = useState(def.endDate);
  const [preview, setPreview] = useState(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [savingManual, setSavingManual] = useState(false);

  // Weekly manual fields
  const [canePay, setCanePay] = useState({ cw: '', lw: '', td: '' });
  const [gps, setGps] = useState({ feeding: '', installed: '', active: '' });
  const [bagasse, setBagasse] = useState({ opening_stock: '', sale_td: '' });
  const [distDt, setDistDt] = useState({ downtime_cw: '', downtime_td: '' });
  const [engg, setEngg] = useState({ prep_index: '', primary_ext: '' });
  const [salesActuals, setSalesActuals] = useState(EMPTY_3X3);
  const [monthlyBudgets, setMonthlyBudgets] = useState(EMPTY_3X3);
  const [photos, setPhotos] = useState({});

  const loadPreview = async (s, e) => {
    setLoadingPreview(true);
    try {
      const { data } = await api.get('/bi/monday-review/preview', { params: { startDate: s, endDate: e } });
      setPreview(data);
      const m = data?.manual || {};
      setCanePay({ cw: m.cane_payment?.cw ?? '', lw: m.cane_payment?.lw ?? '', td: m.cane_payment?.td ?? '' });
      setGps({ feeding: m.gps?.feeding ?? '', installed: m.gps?.installed ?? '', active: m.gps?.active ?? '' });
      setBagasse({ opening_stock: m.bagasse?.opening_stock ?? '', sale_td: m.bagasse?.sale_td ?? '' });
      setDistDt({ downtime_cw: m.distillery?.downtime_cw ?? '', downtime_td: m.distillery?.downtime_td ?? '' });
      setEngg({ prep_index: m.engg?.prep_index ?? '', primary_ext: m.engg?.primary_ext ?? '' });
      setSalesActuals(m.sales_actuals?.length === 3 ? m.sales_actuals : EMPTY_3X3);
      setMonthlyBudgets(m.monthly_budgets?.length === 3 ? m.monthly_budgets : EMPTY_3X3);
      setPhotos(m.photos || {});
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to load week preview.');
    } finally {
      setLoadingPreview(false);
    }
  };

  useEffect(() => {
    if (!open || !startDate || !endDate || startDate > endDate) return;
    loadPreview(startDate, endDate);
  }, [open, startDate, endDate]);

  if (!open) return null;

  const buildManualObj = () => ({
    ...(preview?.manual || {}),
    cane_payment: canePay,
    gps,
    bagasse,
    distillery: distDt,
    engg,
    sales_actuals: salesActuals,
    monthly_budgets: monthlyBudgets,
    photos,
  });

  const handleSaveManual = async () => {
    setSavingManual(true);
    try {
      await api.post('/bi/monday-review/manual-inputs', { startDate, endDate, data: buildManualObj() });
      toast.success('Weekly inputs & monthly budgets saved.');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to save manual inputs.');
    } finally {
      setSavingManual(false);
    }
  };

  const handleDownloadSupplement = async () => {
    try {
      const res = await api.get('/bi/monday-review/supplement-template', { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'Monday_Review_Weekly_Inputs.xlsx';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      toast.error('Failed to download Excel template.');
    }
  };

  const handleUploadSupplement = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('startDate', startDate);
    fd.append('endDate', endDate);
    fd.append('file', file);
    try {
      await api.post('/bi/monday-review/upload-supplement', fd);
      toast.success('Weekly Excel inputs imported.');
      loadPreview(startDate, endDate);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to import Excel.');
    }
    e.target.value = '';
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

  const c = preview?.completeness;
  const h = preview?.highlights;
  const updateGrid = (setter, r, col, val) =>
    setter((prev) => prev.map((row, ri) => (ri === r ? row.map((v, ci) => (ci === col ? val : v)) : row)));

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <MdSlideshow className="h-6 w-6 text-blue-600" />
            <div>
              <h2 className="text-lg font-bold text-slate-900">Monday Review PPT Generator</h2>
              <p className="text-xs text-slate-500">Select Saturday–Friday review week, supply external inputs/photos, and export</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700">
            <MdClose className="h-5 w-5" />
          </button>
        </div>

        <div className="flex gap-1 border-b border-slate-200 bg-slate-50 px-6 pt-2">
          {[
            ['preview', '1. Generate & Preview'],
            ['manual', '2. Weekly Manual Inputs'],
            ['photos', '3. Weekly Photos & Apps'],
            ['budgets', '4. Monthly Budgets'],
          ].map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`rounded-t-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                tab === k ? 'border border-b-0 border-slate-200 bg-white text-blue-700' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <label className="block text-xs font-semibold text-slate-700">
              Week Start (Saturday)
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm" />
            </label>
            <label className="block text-xs font-semibold text-slate-700">
              Week End (Friday)
              <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm" />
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
                  <span className="rounded-full bg-blue-100 px-2.5 py-0.5 font-semibold text-blue-800">EHS TBT: {preview.ehsCounts?.tbt || 0}</span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs sm:grid-cols-6">
                  <div className="rounded-lg border border-slate-200 bg-white p-2"><div className="text-slate-500">Crush</div><div className="font-bold text-slate-900">{h.crushLq} LQ</div></div>
                  <div className="rounded-lg border border-slate-200 bg-white p-2"><div className="text-slate-500">Recovery</div><div className="font-bold text-slate-900">{h.recoveryPct}%</div></div>
                  <div className="rounded-lg border border-slate-200 bg-white p-2"><div className="text-slate-500">Sugar</div><div className="font-bold text-slate-900">{h.sugarLq} LQ</div></div>
                  <div className="rounded-lg border border-slate-200 bg-white p-2"><div className="text-slate-500">Power Gen</div><div className="font-bold text-slate-900">{h.powerGenLu} LU</div></div>
                  <div className="rounded-lg border border-slate-200 bg-white p-2"><div className="text-slate-500">Export</div><div className="font-bold text-slate-900">{h.powerExportLu} LU</div></div>
                  <div className="rounded-lg border border-slate-200 bg-white p-2"><div className="text-slate-500">Ethanol</div><div className="font-bold text-slate-900">{h.ethanolLl} LL</div></div>
                </div>
              </div>
            )
          )}

          {tab === 'manual' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50/70 p-3">
                <div className="text-xs text-slate-700">
                  <strong>Multi-row tables via Excel:</strong> Loader Breakdowns (<strong>Slide 20</strong>), Call Centre (<strong>Slide 22</strong>), Cane Payment Mills (<strong>Slide 23</strong>), Neighbouring Pol (<strong>Slides 8 &amp; 17</strong>), Kolhus (<strong>Slide 28</strong>), Near-Miss (<strong>Slides 88–89</strong>).
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={handleDownloadSupplement} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                    <MdDownload className="h-3.5 w-3.5" /> Template
                  </button>
                  <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700">
                    <MdUploadFile className="h-3.5 w-3.5" /> Upload Excel
                    <input type="file" accept=".xlsx" onChange={handleUploadSupplement} className="hidden" />
                  </label>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 p-3">
                <div className="mb-2 text-xs font-bold text-slate-700">Slides 3 &amp; 23 — Cane Payment (₹ Cr)</div>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <input placeholder="Cane Payment CW (Cr)" value={canePay.cw} onChange={(e) => setCanePay({ ...canePay, cw: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-1.5" />
                  <input placeholder="Cane Payment LW (Cr)" value={canePay.lw} onChange={(e) => setCanePay({ ...canePay, lw: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-1.5" />
                  <input placeholder="Cane Payment TD (Cr)" value={canePay.td} onChange={(e) => setCanePay({ ...canePay, td: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-1.5" />
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 p-3">
                <div className="mb-2 text-xs font-bold text-slate-700">Slide 26 — Logistics GPS Tracking</div>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <input placeholder="GPS Feeding Trucks" value={gps.feeding} onChange={(e) => setGps({ ...gps, feeding: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-1.5" />
                  <input placeholder="GPS Installed" value={gps.installed} onChange={(e) => setGps({ ...gps, installed: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-1.5" />
                  <input placeholder="GPS Active" value={gps.active} onChange={(e) => setGps({ ...gps, active: e.target.value })} className="rounded-lg border border-slate-300 px-2.5 py-1.5" />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200 p-3 space-y-1.5 text-xs">
                  <div className="font-bold text-slate-700">Slide 71 — Bagasse Stock (MT)</div>
                  <input placeholder="Opening Stock (MT)" value={bagasse.opening_stock} onChange={(e) => setBagasse({ ...bagasse, opening_stock: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5" />
                  <input placeholder="Bagasse Sale TD (MT)" value={bagasse.sale_td} onChange={(e) => setBagasse({ ...bagasse, sale_td: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5" />
                </div>
                <div className="rounded-xl border border-slate-200 p-3 space-y-1.5 text-xs">
                  <div className="font-bold text-slate-700">Slide 82 — Distillery Downtime</div>
                  <input placeholder="Downtime CW (Hrs)" value={distDt.downtime_cw} onChange={(e) => setDistDt({ ...distDt, downtime_cw: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5" />
                  <input placeholder="Downtime TD (Hrs)" value={distDt.downtime_td} onChange={(e) => setDistDt({ ...distDt, downtime_td: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5" />
                </div>
                <div className="rounded-xl border border-slate-200 p-3 space-y-1.5 text-xs">
                  <div className="font-bold text-slate-700">Slides 39 &amp; 41 — Engineering</div>
                  <input placeholder="Preparatory Index %" value={engg.prep_index} onChange={(e) => setEngg({ ...engg, prep_index: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5" />
                  <input placeholder="Primary Extraction %" value={engg.primary_ext} onChange={(e) => setEngg({ ...engg, primary_ext: e.target.value })} className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5" />
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 p-3">
                <div className="mb-2 text-xs font-bold text-slate-700">Slide 2 — Sales Actuals (Sugar LQ / Power LU / Ethanol LL)</div>
                {salesActuals.map((row, ri) => (
                  <div key={row[0]} className="mb-1.5 grid grid-cols-4 gap-2 text-xs">
                    <span className="self-center font-semibold text-slate-600">{row[0]}</span>
                    <input placeholder="Curr Month" value={row[1]} onChange={(e) => updateGrid(setSalesActuals, ri, 1, e.target.value)} className="rounded border border-slate-300 px-2 py-1" />
                    <input placeholder="Last Month" value={row[2]} onChange={(e) => updateGrid(setSalesActuals, ri, 2, e.target.value)} className="rounded border border-slate-300 px-2 py-1" />
                    <input placeholder="YTD" value={row[3]} onChange={(e) => updateGrid(setSalesActuals, ri, 3, e.target.value)} className="rounded border border-slate-300 px-2 py-1" />
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'photos' && (
            <div className="space-y-2.5">
              {PHOTO_SLOTS.map((s) => {
                const cnt = (photos[s.key] || []).length;
                return (
                  <div key={s.key} className="flex items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs">
                    <div>
                      <div className="font-semibold text-slate-800">{s.label}</div>
                      <div className="text-slate-500">{cnt ? `${cnt} uploaded for this week` : 'No photo uploaded (placeholder will show)'}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      {cnt > 0 && (
                        <button type="button" onClick={() => handleClearPhotos(s.key)} className="rounded p-1 text-rose-600 hover:bg-rose-50" title="Clear">
                          <MdDelete className="h-4 w-4" />
                        </button>
                      )}
                      <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50">
                        <MdPhotoLibrary className="h-3.5 w-3.5" /> Upload
                        <input type="file" accept="image/*" multiple={s.max > 1} onChange={(e) => handleUploadPhotos(s.key, e.target.files)} className="hidden" />
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'budgets' && (
            <div className="rounded-xl border border-slate-200 p-4">
              <div className="mb-3 text-xs text-slate-600">
                <strong>Slide 2 — Monthly &amp; YTD Budgets</strong> (Season targets stay fixed; saved per week without changing <code>season_bi_constants</code>).
              </div>
              {monthlyBudgets.map((row, ri) => (
                <div key={row[0]} className="mb-2 grid grid-cols-4 gap-2 text-xs">
                  <span className="self-center font-semibold text-slate-700">{row[0]}</span>
                  <input placeholder="Curr Month Bud" value={row[1]} onChange={(e) => updateGrid(setMonthlyBudgets, ri, 1, e.target.value)} className="rounded border border-slate-300 px-2 py-1.5" />
                  <input placeholder="Last Month Bud" value={row[2]} onChange={(e) => updateGrid(setMonthlyBudgets, ri, 2, e.target.value)} className="rounded border border-slate-300 px-2 py-1.5" />
                  <input placeholder="YTD Bud" value={row[3]} onChange={(e) => updateGrid(setMonthlyBudgets, ri, 3, e.target.value)} className="rounded border border-slate-300 px-2 py-1.5" />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 px-6 py-4">
          <button type="button" onClick={handleSaveManual} disabled={savingManual} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
            <MdSave className="h-4 w-4" />
            {savingManual ? 'Saving...' : 'Save Inputs'}
          </button>
          <div className="flex items-center gap-3">
            <button type="button" onClick={onClose} className="rounded-lg px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100">Cancel</button>
            <button type="button" onClick={handleExport} disabled={exporting || startDate > endDate} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50">
              <MdDownload className="h-4 w-4" />
              {exporting ? 'Generating PPTX...' : 'Download Monday Review PPT'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
