/**
 * Maps DB column keys → section heading + field label (matching data-entry forms).
 * Order follows each form layout (not INSERT column order unless same).
 */

import { formatDistilleryDerivedNumber } from '../utils/distilleryCalculations';
import { formatPurity, isLabPurityKey } from '../utils/labPurity';
import { formatDdMmYyyy, formatDdMmYyyyDateTime } from '../utils/formatDdMmYyyy';

const push = (arr, dbKey, heading, subheading) => {
  arr.push({ dbKey, heading, subheading });
};

/** Single CSV / compact header; View Data modal uses split heading rows. */
export function headerLabel({ heading, subheading }) {
  if (subheading) return `${heading} | ${subheading}`;
  return heading;
}

/**
 * VIEW DATA / CSV: show calendar dates as YYYY-MM-DD (not ISO midnight UTC strings).
 * Distillery calculated numeric columns use a compact decimal format (see formatDistilleryDerivedNumber).
 */
export const DISTILLERY_CALCULATED_DB_KEYS = new Set([
  'fs',
  'FS%',
  'fs_quantity',
  'theoretical_yield',
  'alcohol_prod_fermentation',
  'fe',
  'actual_prod_al',
  'de',
  'oe',
  'rec_bl',
  'rec_al',
  'trs_qty',
  'ufs_qty',
  'total_mol_in_store_qtls',
]);

const HIDDEN_FILE_BLOB_KEYS = new Set([
  'documents',
  'incident_photos',
  'hod_signoff_file',
  'hod_signoff_file_name',
  'stoppage_photos',
]);

export const EHS_NEAR_MISS_FILE_SLOT_KEYS = new Set([
  'image_1', 'image_2', 'image_3',
  'document_1', 'document_2', 'document_3',
]);

export const VIRTUAL_FILE_SLOT_KEYS = new Set([
  ...EHS_NEAR_MISS_FILE_SLOT_KEYS,
  'photo_1', 'photo_2',
]);

const FILE_KEY_RE = /(?:^|_)(?:photo|photos|file|image|document|documents)(?:_\d+)?$/i;

function parseJsonList(raw) {
  if (raw == null || raw === '') return [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw !== 'string') return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function parseFileItems(raw) {
  if (raw == null || raw === '') return [];
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'object') return [raw];
  if (typeof raw !== 'string') return [];
  const s = raw.trim();
  if (s.startsWith('data:')) return [s];
  if (s.startsWith('[') || s.startsWith('{')) {
    try {
      const parsed = JSON.parse(s);
      if (Array.isArray(parsed)) return parsed;
      if (parsed && typeof parsed === 'object') return [parsed];
    } catch {
      return [];
    }
  }
  return [];
}

function extFromDataUrl(dataUrl, fallbackExt) {
  const mime = String(dataUrl || '').match(/^data:([^;,]+)/i)?.[1]?.toLowerCase() || '';
  if (mime.includes('jpeg') || mime.includes('jpg')) return 'jpg';
  if (mime.includes('png')) return 'png';
  if (mime.includes('pdf')) return 'pdf';
  if (mime.includes('wordprocessingml') || mime.includes('officedocument')) return 'docx';
  if (mime.includes('msword')) return 'doc';
  return fallbackExt;
}

function normalizeFileSlot(item, fallbackName, fallbackExt) {
  if (!item) return null;
  if (typeof item === 'string') {
    if (!item.startsWith('data:')) return null;
    const ext = extFromDataUrl(item, fallbackExt);
    return { name: `${fallbackName}.${ext}`, src: item };
  }
  if (typeof item === 'object') {
    const src = item.file || item.src || item.dataUrl || '';
    if (!src) return null;
    const name = String(item.name || item.fileName || '').trim()
      || `${fallbackName}.${extFromDataUrl(src, fallbackExt)}`;
    return { name, src };
  }
  return null;
}

function looksLikeStoredFile(value) {
  if (value == null || value === '') return false;
  if (typeof value === 'object') {
    return Boolean(value.file || value.src || value.dataUrl || (Array.isArray(value) && value.length));
  }
  if (typeof value !== 'string') return false;
  const s = value.trim();
  return s.startsWith('data:') || s.startsWith('[{') || s.startsWith('{') || s.startsWith('["data:');
}

/** True for image/document columns in View Data (filename + eye, never the URL). */
export function isRecordFileColumn(formKey, dbKey, value) {
  if (!dbKey) return false;
  if (HIDDEN_FILE_BLOB_KEYS.has(dbKey)) return false;
  if (VIRTUAL_FILE_SLOT_KEYS.has(dbKey)) return true;
  if (FILE_KEY_RE.test(dbKey) && !dbKey.endsWith('_name') && !dbKey.endsWith('_names')) return true;
  return looksLikeStoredFile(value);
}

/** Image 1–3 / Document 1–3 slots for Accident Report View Data (filename + preview src). */
export function ehsNearMissFileSlot(row, dbKey) {
  if (!row || !EHS_NEAR_MISS_FILE_SLOT_KEYS.has(dbKey)) return null;
  const photos = [...parseJsonList(row.incident_photos)];
  const docs = [...parseJsonList(row.documents)];
  if (!docs.length && row.hod_signoff_file) {
    docs.push({ file: row.hod_signoff_file, name: row.hod_signoff_file_name || 'Document 1' });
  }
  const map = {
    image_1: normalizeFileSlot(photos[0], 'Image 1', 'jpg'),
    image_2: normalizeFileSlot(photos[1], 'Image 2', 'jpg'),
    image_3: normalizeFileSlot(photos[2], 'Image 3', 'jpg'),
    document_1: normalizeFileSlot(docs[0], 'Document 1', 'pdf'),
    document_2: normalizeFileSlot(docs[1], 'Document 2', 'pdf'),
    document_3: normalizeFileSlot(docs[2], 'Document 3', 'pdf'),
  };
  return map[dbKey] || null;
}

export function isEhsNearMissFileSlot(dbKey) {
  return EHS_NEAR_MISS_FILE_SLOT_KEYS.has(dbKey);
}

/** Filename + data-URL src for a View Data file column, or null when empty. */
export function getRecordFileSlot(formKey, row, dbKey, fallbackName = '') {
  const label = fallbackName || String(dbKey || 'file').replace(/_/g, ' ');
  if (formKey === 'ehs_near_miss' && EHS_NEAR_MISS_FILE_SLOT_KEYS.has(dbKey)) {
    return ehsNearMissFileSlot(row, dbKey);
  }
  if (formKey === 'ph_stoppage' && (dbKey === 'photo_1' || dbKey === 'photo_2')) {
    const photos = parseFileItems(row?.stoppage_photos);
    const idx = dbKey === 'photo_1' ? 0 : 1;
    return normalizeFileSlot(photos[idx], `Photo ${idx + 1}`, 'jpg');
  }
  if (!row) return null;
  const value = row[dbKey];
  const companion = row[`${dbKey}_name`] || row[`${dbKey}_file_name`];
  const items = parseFileItems(value);
  if (!items.length) return null;
  const item = items[0];
  if (companion && typeof item === 'string') {
    return normalizeFileSlot({ file: item, name: companion }, label, 'jpg');
  }
  return normalizeFileSlot(item, label, 'jpg');
}

/** mysql2 reads TIMESTAMP in the UTC session. Show it on the India clock. */
function formatUtcMysqlDateTimeAsIst(value) {
  const s = String(value).trim();
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})/.exec(s);
  if (!m) return s;
  const d = new Date(`${m[1]}T${m[2]}Z`);
  if (Number.isNaN(d.getTime())) return s;
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(d);
  const get = (type) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('day')}-${get('month')}-${get('year')} ${get('hour')}:${get('minute')}:${get('second')}`;
}

export function formatRecordCellForDisplay(dbKey, value, formKey = null, row = null) {
  if (isRecordFileColumn(formKey, dbKey, value) || VIRTUAL_FILE_SLOT_KEYS.has(dbKey)) {
    return getRecordFileSlot(formKey, row, dbKey)?.name || '';
  }
  if (value === null || value === undefined) return '';
  if (typeof value === 'string' && value.startsWith('data:image/')) return 'Photo attached';
  if (typeof value === 'string' && value.startsWith('data:')) {
    if (dbKey === 'hod_signoff_file') return 'File attached';
    if (value.startsWith('data:application/')) return 'File attached';
  }
  if (
    formKey === 'distillery_ops' &&
    DISTILLERY_CALCULATED_DB_KEYS.has(dbKey) &&
    (typeof value === 'number' ||
      (typeof value === 'string' && value !== '' && Number.isFinite(Number(value))))
  ) {
    return formatDistilleryDerivedNumber(value);
  }
  if (isLabPurityKey(dbKey) && value !== '' && Number.isFinite(Number(value))) {
    return formatPurity(value);
  }
  const s = typeof value === 'string' ? value : String(value);
  if (
    (formKey === 'brix_yard_sampling' || formKey === 'brix_field_sampling') &&
    (dbKey === 'timestamp' || dbKey === 'timestamp_col')
  ) {
    return formatUtcMysqlDateTimeAsIst(s);
  }
  /* MySQL DATE often arrives as ISO instant from APIs / older responses */
  if (dbKey === 'Date') {
    const isoMidnight = s.match(/^(\d{4}-\d{2}-\d{2})T00:00:00(?:\.000)?Z$/);
    if (isoMidnight) return formatDdMmYyyy(isoMidnight[1]);
    const isoDate = s.match(/^(\d{4}-\d{2}-\d{2})T/);
    if (isoDate) return formatDdMmYyyy(isoDate[1]);
    return formatDdMmYyyy(s) || s;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(s) && /date/i.test(String(dbKey))) {
    return formatDdMmYyyy(s);
  }
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(s) && /date|time|timestamp/i.test(String(dbKey))) {
    return formatDdMmYyyyDateTime(s);
  }
  return s;
}

// ─── mill_logbook1 (EquipmentTemp) ────────────────────────────
const M1_EQUIP = [
  { key: 'CaneKeig', label: 'Cane Kicker' },
  { key: 'CardDrum1', label: 'Cardian Drum 1' },
  { key: 'CardDrum2', label: 'Cardian Drum 2' },
  { key: 'FeedDrum', label: 'Feeder Drum' },
  { key: 'CaneCar', label: 'Cane Carrier' },
  { key: 'ShredCar', label: 'Shred. Carrier' },
  { key: 'BeltConvy', label: 'Belt Convy' },
  { key: 'IRC1', label: 'IRC 1' },
  { key: 'IRC2', label: 'IRC 2' },
  { key: 'IRC3', label: 'IRC 3' },
  { key: 'IRC4', label: 'IRC 4' },
  { key: 'Mill0', label: 'Mill 0' },
  { key: 'Mill4', label: 'Mill 4' },
];
const M1_TEMPS = [
  ['MtrTemp', 'Motor Temp (DE)'],
  ['GearTempDE', 'Gear Box BRG Temp (DE)'],
  ['GearTempNDE', 'Gear Box BRG Temp (NDE)'],
  ['BearTempDE', 'PB BRG Temp (DE)'],
  ['BearTempNDE', 'PB BRG Temp (NDE)'],
];

function schemaMillLogbook1() {
  const a = [];
  push(a, 'Date', 'GSMA Mill Logbook', 'Report Date');
  push(a, 'Shift', 'GSMA Mill Logbook', 'Shift');
  push(a, 'Time', 'GSMA Mill Logbook', 'Time');
  for (const { key, label } of M1_EQUIP) {
    for (const [suf, sub] of M1_TEMPS) {
      push(a, `${key}_${suf}`, label, sub);
    }
  }
  push(a, 'timestamp', 'System', 'Recorded at');
  return a;
}

// ─── mill_logbook2 (ShreddarOTG) ───────────────────────────────
function schemaMillLogbook2() {
  const a = [];
  push(a, 'Date', 'GSMA Mill Logbook', 'Report Date');
  push(a, 'Shift', 'GSMA Mill Logbook', 'Shift');
  push(a, 'Time', 'GSMA Mill Logbook', 'Time');
  const sr = [
    ['shredR_MtrTemp', 'Motor BRG Temp [RHS]'],
    ['shredR_BearTempSite', 'Bearing Temp (DCS) [RHS]'],
    ['shredR_BearTempDCS', 'Bearing Temp (Site) [RHS]'],
    ['shredR_VibH', 'Vibrations-H [RHS]'],
    ['shredR_VibV', 'Vibrations-V [RHS]'],
    ['shredR_VibA', 'Vibrations-A [RHS]'],
  ];
  const sl = [
    ['shredL_MtrTemp', 'Motor BRG Temp [LHS]'],
    ['shredL_BearTempSite', 'Bearing Temp (DCS) [LHS]'],
    ['shredL_BearTempDCS', 'Bearing Temp (Site) [LHS]'],
    ['shredL_VibH', 'Vibrations-H [LHS]'],
    ['shredL_VibV', 'Vibrations-V [LHS]'],
    ['shredL_VibA', 'Vibrations-A [LHS]'],
  ];
  for (const [k, s] of sr) push(a, k, 'Shredder RHS', s);
  for (const [k, s] of sl) push(a, k, 'Shredder LHS', s);
  const rollers = [
    ['InpM', 'Input - Mill Side'],
    ['InpT', 'Input - Turbine Side'],
    ['IntM', 'Intermediate - Mill Side'],
    ['IntT', 'Intermediate - Turbine Side'],
    ['OutM', 'Output - Mill Side'],
    ['OutT', 'Output - Turbine Side'],
  ];
  for (let n = 1; n <= 4; n++) {
    for (const [suf, sub] of rollers) {
      push(a, `M${n}_${suf}`, 'OTG Bearing Temperature', `Mill ${n} — ${sub}`);
    }
  }
  push(a, 'timestamp', 'System', 'Recorded at');
  return a;
}

// ─── mill_logbook3 (LubePressure) ──────────────────────────────
function schemaMillLogbook3() {
  const a = [];
  push(a, 'Date', 'GSMA Mill Logbook', 'Date');
  push(a, 'Shift', 'GSMA Mill Logbook', 'Shift');
  push(a, 'Time', 'GSMA Mill Logbook', 'Time');
  push(a, 'LubePressure_ACC', 'Lube Pump Pressure', 'ACC (Kg/Sq.Cm)');
  push(a, 'LubePressure_MCC', 'Lube Pump Pressure', 'MCC (Kg/Sq.Cm)');
  push(a, 'LubePressure_Shred', 'Lube Pump Pressure', 'Shredder (Kg/Sq.Cm)');
  push(a, 'LubePressure_M0', 'Lube Pump Pressure', 'Mill 0 (Kg/Sq.Cm)');
  const roller = [
    ['gsT', 'Gear Side (T)'],
    ['gsB', 'Gear Side (B)'],
    ['gsUF', 'Gear Side (U/F)'],
    ['psT', 'Pintal Side (T)'],
    ['psB', 'Pintal Side (B)'],
    ['psUF', 'Pintal Side (U/F)'],
  ];
  for (const m of ['M0', 'M1', 'M2', 'M3', 'M4']) {
    for (const [suf, sub] of roller) {
      push(a, `${m}_${suf}`, 'Mill Roller Temperature', `Mill ${m.slice(1)} — ${sub}`);
    }
  }
  push(a, 'timestamp', 'System', 'Recorded at');
  return a;
}

// ─── mill_stoppages ────────────────────────────────────────────
function schemaMillStoppages() {
  const a = [];
  push(a, 'Date', 'GSMA Milling — Stoppages', 'Report Date');
  push(a, 'start_time', 'GSMA Milling — Stoppages', 'From');
  push(a, 'end_time', 'GSMA Milling — Stoppages', 'To');
  push(a, 'section', 'GSMA Milling — Stoppages', 'Section');
  push(a, 'machinery', 'GSMA Milling — Stoppages', 'Machinery');
  push(a, 'remarks', 'GSMA Milling — Stoppages', 'Remark');
  push(a, 'timestamp', 'System', 'Recorded at');
  return a;
}

// ─── DS logbook ────────────────────────────────────────────────
const DS_POL_BRIX = [
  { key: 'PJ', label: 'Primary Juice (PJ)' },
  { key: 'MJ', label: 'Mixed Juice (MJ)' },
  { key: 'LMJ', label: 'Last Mill Juice (LMJ)' },
  { key: 'CJ', label: 'Clarified Juice (CJ)' },
  { key: 'FJ', label: 'Final Juice (FJ)' },
  { key: 'USul_Syrp', label: 'Unsulphited Syrup' },
  { key: 'Sul_Syrp', label: 'Sulphited Syrup' },
  { key: 'A_Mc', label: 'A Massecuite' },
  { key: 'B_Mc', label: 'B Massecuite' },
  { key: 'A1_Mc', label: 'A1 Massecuite' },
  { key: 'C_Mc', label: 'C Massecuite' },
  { key: 'AH_Mol', label: 'AH Molasses' },
  { key: 'AL_Mol', label: 'AL Molasses' },
  { key: 'BH_Mol', label: 'BH Molasses' },
  { key: 'CL_Mol', label: 'CL Molasses' },
  { key: 'FMol', label: 'Final Molasses' },
  { key: 'A1_Mol', label: 'A1 Molasses' },
];

function schemaDSLogbook() {
  const a = [];
  push(a, 'Date', 'Report Header', 'Date');
  push(a, 'Shift', 'Report Header', 'Shift');
  push(a, 'Sampling_time', 'Report Header', 'Sampling Time');
  push(a, 'op_mode', 'Report Header', 'Mode of Operation');
  for (const { key, label } of DS_POL_BRIX) {
    push(a, `${key}_Brix`, label, 'Brix');
    push(a, `${key}_Pol`, label, 'Pol');
    push(a, `${key}_Purity`, label, 'Purity');
  }
  push(a, 'Bag_Pol', 'Bagasse', 'Pol');
  push(a, 'Bag_Moisture', 'Bagasse', 'Moisture');
  push(a, 'FCake_Pol', 'Filter Cake', 'Filter Cake Pol');
  push(a, 'DecanterMud_Pol', 'Decanter Mud Pol', 'Decanter Mud Pol');
  push(a, 'MillDrain_Pol', 'Drains', 'Mill Drain Pol');
  push(a, 'BoilHouseDrain_Pol', 'Drains', 'Boil House Drain Pol');
  push(a, 'timestamp', 'System', 'Recorded at');
  return a;
}

// ─── RS logbook ────────────────────────────────────────────────
function schemaRSLogbook() {
  const a = [];
  push(a, 'Date', 'Report Header', 'Date');
  push(a, 'Shift', 'Report Header', 'Shift');
  push(a, 'Sampling_time', 'Report Header', 'Sampling Time');
  push(a, 'op_mode', 'Report Header', 'Mode of Operation');
  push(a, 'CJ_Brix', 'Juices', 'CJ Brix');
  push(a, 'CJ_Pol', 'Juices', 'CJ Pol');
  push(a, 'CJ_Purity', 'Juices', 'CJ Purity');
  push(a, 'FJ_Brix', 'Juices', 'FJ Brix');
  push(a, 'FJ_Pol', 'Juices', 'FJ Pol');
  push(a, 'FJ_Purity', 'Juices', 'FJ Purity');
  push(a, 'UtrSyrp_Brix', 'Juices', 'Untr. Syrup Brix');
  push(a, 'UtrSyrp_Pol', 'Juices', 'Untr. Syrup Pol');
  push(a, 'UtrSyrp_Purity', 'Juices', 'Untr. Syrup Purity');
  push(a, 'RawMc_Brix', 'Massecuites', 'Raw Mc Brix');
  push(a, 'RawMc_Pol', 'Massecuites', 'Raw Mc Pol');
  push(a, 'RawMc_Purity', 'Massecuites', 'Raw Mc Purity');
  push(a, 'R1Mc_Brix', 'Massecuites', 'R1 Mc Brix');
  push(a, 'R1Mc_Pol', 'Massecuites', 'R1 Mc Pol');
  push(a, 'R1Mc_Purity', 'Massecuites', 'R1 Mc Purity');
  push(a, 'R1Mc_IU', 'Massecuites', 'R1 Mc IU');
  push(a, 'R2Mc_Brix', 'Massecuites', 'R2 Mc Brix');
  push(a, 'R2Mc_Pol', 'Massecuites', 'R2 Mc Pol');
  push(a, 'R2Mc_Purity', 'Massecuites', 'R2 Mc Purity');
  push(a, 'R2Mc_IU', 'Massecuites', 'R2 Mc IU');
  push(a, 'BMc_Brix', 'Massecuites', 'B Mc Brix');
  push(a, 'BMc_Pol', 'Massecuites', 'B Mc Pol');
  push(a, 'BMc_Purity', 'Massecuites', 'B Mc Purity');
  push(a, 'CMc_Brix', 'Massecuites', 'C Mc Brix');
  push(a, 'CMc_Pol', 'Massecuites', 'C Mc Pol');
  push(a, 'CMc_Purity', 'Massecuites', 'C Mc Purity');
  push(a, 'AH_Mol_Brix', 'Molasses', 'AH Mol Brix');
  push(a, 'AH_Mol_Pol', 'Molasses', 'AH Mol Pol');
  push(a, 'AH_Mol_Purity', 'Molasses', 'AH Mol Purity');
  push(a, 'AL_Mol_Brix', 'Molasses', 'AL Mol Brix');
  push(a, 'AL_Mol_Pol', 'Molasses', 'AL Mol Pol');
  push(a, 'AL_Mol_Purity', 'Molasses', 'AL Mol Purity');
  push(a, 'R1_Mol_Brix', 'Molasses', 'R1 Mol Brix');
  push(a, 'R1_Mol_Pol', 'Molasses', 'R1 Mol Pol');
  push(a, 'R1_Mol_Purity', 'Molasses', 'R1 Mol Purity');
  push(a, 'R1Mol_IU', 'Molasses', 'R1 Mol IU');
  push(a, 'R2_Mol_Brix', 'Molasses', 'R2 Mol Brix');
  push(a, 'R2_Mol_Pol', 'Molasses', 'R2 Mol Pol');
  push(a, 'R2_Mol_Purity', 'Molasses', 'R2 Mol Purity');
  push(a, 'R2Mol_IU', 'Molasses', 'R2 Mol IU');
  push(a, 'BH_Mol_Brix', 'Molasses', 'BH Mol Brix');
  push(a, 'BH_Mol_Pol', 'Molasses', 'BH Mol Pol');
  push(a, 'BH_Mol_Purity', 'Molasses', 'BH Mol Purity');
  push(a, 'CL_Mol_Brix', 'Molasses', 'CL Mol Brix');
  push(a, 'CL_Mol_Pol', 'Molasses', 'CL Mol Pol');
  push(a, 'CL_Mol_Purity', 'Molasses', 'CL Mol Purity');
  push(a, 'FMol_Brix', 'Molasses', 'F Mol Brix');
  push(a, 'FMol_Pol', 'Molasses', 'F Mol Pol');
  push(a, 'FMol_Purity', 'Molasses', 'F Mol Purity');
  push(a, 'RawMlt_Brix', 'Melt', 'Raw Melt Brix');
  push(a, 'RawMlt_Pol', 'Melt', 'Raw Melt Pol');
  push(a, 'RawMlt_Purity', 'Melt', 'Raw Melt Purity');
  push(a, 'RawMlt_IU', 'Melt', 'Raw Melt IU');
  push(a, 'ClearMlt_Brix', 'Melt', 'Clear Melt Brix');
  push(a, 'ClearMlt_Pol', 'Melt', 'Clear Melt Pol');
  push(a, 'ClearMlt_Purity', 'Melt', 'Clear Melt Purity');
  push(a, 'ClearMlt_IU', 'Melt', 'Clear Melt IU');
  push(a, 'Brix_FineLiqourMelt', 'Melt', 'Fine Liquor Brix');
  push(a, 'Pol_FineLiqourMelt', 'Melt', 'Fine Liquor Pol');
  push(a, 'Purity_FineLiqourMelt', 'Melt', 'Fine Liquor Purity');
  push(a, 'IU_FineLiqourMelt', 'Melt', 'Fine Liquor IU');
  push(a, 'IERInlet_IU', 'IER', 'IER Inlet IU');
  push(a, 'IERInlet_PH', 'IER', 'IER Inlet PH');
  push(a, 'IEROutlet_IU', 'IER', 'IER Outlet IU');
  push(a, 'IEROutlet_PH', 'IER', 'IER Outlet PH');
  push(a, 'FCake_Pol', 'Misc', 'Filter Cake Pol');
  push(a, 'timestamp', 'System', 'Recorded at');
  return a;
}

// ─── ops_logbook ───────────────────────────────────────────────
function schemaOpsLogbook() {
  const a = [];
  push(a, 'Date', 'Report Header', 'Date');
  push(a, 'Shift', 'Report Header', 'Shift');
  push(a, 'Sampling_time', 'Report Header', 'Sampling Time');
  push(a, 'yard_bal', 'General', 'Yard Balance');
  push(a, 'crush', 'General', 'Crush');
  push(a, 'imb_wtr', 'General', 'Imbibition Water');
  push(a, 'imb_temp', 'General', 'Imbibition Temp');
  push(a, 'mixj_ds', 'Mix Juice & Molasses', 'Mix Juice DS');
  push(a, 'mixj_rs', 'Mix Juice & Molasses', 'Mix Juice RS');
  push(a, 'mol_ds', 'Mix Juice & Molasses', 'Molasses DS');
  push(a, 'mol_rs', 'Mix Juice & Molasses', 'Molasses RS');
  push(a, 'fcake_ds', 'Mix Juice & Molasses', 'Filter Cake DS');
  push(a, 'fcake_rs', 'Mix Juice & Molasses', 'Filter Cake RS');
  const sugar = [
    ['dsl', 'DS Large'],
    ['dsm', 'DS Medium'],
    ['dss', 'DS Small'],
    ['rsl', 'RS Large'],
    ['rsm', 'RS Medium'],
    ['rss', 'RS Small'],
  ];
  for (const [suf, title] of sugar) {
    push(a, `qty_${suf}`, `Sugar \u2013 ${title}`, 'Qty');
    push(a, `mesh_${suf}`, `Sugar \u2013 ${title}`, 'Mesh');
    push(a, `bagtemp_${suf}`, `Sugar \u2013 ${title}`, 'Bag Temp');
  }
  const pharma = [
    ['p20', 'Pharma 20'],
    ['p30', 'Pharma 30'],
    ['p40', 'Pharma 40'],
  ];
  for (const [suf, title] of pharma) {
    push(a, `qty_${suf}`, `Sugar \u2013 ${title}`, 'Qty');
    push(a, `bagtemp_${suf}`, `Sugar \u2013 ${title}`, 'Bag Temp');
  }
  push(a, 'FBDInlet_TempDS', 'FBD – DS', 'Inlet Temp');
  push(a, 'FBDInlet_MoistDS', 'FBD – DS', 'Inlet Moist');
  push(a, 'FBDOutlet_TempDS', 'FBD – DS', 'Outlet Temp');
  push(a, 'FBDOutlet_MoistDS', 'FBD – DS', 'Outlet Moist');
  push(a, 'Hopper_TempDS', 'FBD – DS', 'Hopper Temp');
  push(a, 'Hopper_MoistDS', 'FBD – DS', 'Hopper Moist');
  push(a, 'FBDInlet_TempRS', 'FBD – RS', 'Inlet Temp');
  push(a, 'FBDInlet_MoistRS', 'FBD – RS', 'Inlet Moist');
  push(a, 'FBDOutlet_TempRS', 'FBD – RS', 'Outlet Temp');
  push(a, 'FBDOutlet_MoistRS', 'FBD – RS', 'Outlet Moist');
  push(a, 'Hopper_TempRS', 'FBD – RS', 'Hopper Temp');
  push(a, 'Hopper_MoistRS', 'FBD – RS', 'Hopper Moist');
  push(a, 'RSDInlet_Temp', 'RSD', 'Inlet Temp');
  push(a, 'RSDInlet_Moist', 'RSD', 'Inlet Moist');
  push(a, 'RSDOutlet_Temp', 'RSD', 'Outlet Temp');
  push(a, 'RSDOutlet_Moist', 'RSD', 'Outlet Moist');
  push(a, 'timestamp', 'System', 'Recorded at');
  return a;
}

// ─── sa_logbook ────────────────────────────────────────────────
const SA_PRODUCTS = ['DSL', 'DSM', 'DSS', 'RSL', 'RSM', 'RSS', 'Pharma20', 'Pharma30', 'Pharma40'];

function schemaSALogbook() {
  const a = [];
  push(a, 'Date', 'Report Header', 'Date');
  push(a, 'Shift', 'Report Header', 'Shift');
  push(a, 'Sampling_time', 'Report Header', 'Sampling Time');
  for (const p of SA_PRODUCTS) push(a, `retn_${p}`, 'Retention (%)', p);
  for (const p of SA_PRODUCTS) push(a, `moist_${p}`, 'Moisture (%)', p);
  for (const p of SA_PRODUCTS) push(a, `col_${p}`, 'Colour (IU)', p);
  push(a, 'col_ClrJDS', 'Colour (IU)', 'Clr Juice DS');
  push(a, 'col_RawMeltRS', 'Colour (IU)', 'Raw Melt RS');
  push(a, 'col_ClrMeltRS', 'Colour (IU)', 'Clear Melt RS');
  push(a, 'col_FineLqrRS', 'Colour (IU)', 'Fine Liquor RS');
  push(a, 'timestamp_col', 'System', 'Recorded at');
  return a;
}

// ─── syrp_logbook ──────────────────────────────────────────────
function schemaSyrpLogbook() {
  const a = [];
  push(a, 'Date', 'Report Header', 'Date');
  push(a, 'Shift', 'Report Header', 'Shift');
  push(a, 'syrp_prodDS', 'Syrup Production', 'Syrup Prod DS');
  push(a, 'syrp_prodRS', 'Syrup Production', 'Syrup Prod RS');
  push(a, 'div_mode', 'Diversion', 'Diversion Mode');
  push(a, 'syrp_div', 'Diversion', 'Syrup Diversion');
  push(a, 'MoLtoDist_DS', 'Molasses Production', 'From DS');
  push(a, 'MoLtoDist_RS', 'Molasses Production', 'From RS');
  push(a, 'syrp_trs', 'Quality', 'Avg Syrup TRS');
  push(a, 'bh_trs', 'Quality', 'Avg B-Heavy TRS');
  push(a, 'ch_trs', 'Quality', 'Avg C-Heavy TRS');
  push(a, 'timestamp', 'System', 'Recorded at');
  return a;
}

// ─── stoppage_logbook ──────────────────────────────────────────
function schemaStoppageLogbook() {
  const a = [];
  push(a, 'Date', 'GSMA Lab — Stoppages', 'Report Date');
  push(a, 'start_time', 'GSMA Lab — Stoppages', 'From');
  push(a, 'end_time', 'GSMA Lab — Stoppages', 'To');
  push(a, 'department', 'GSMA Lab — Stoppages', 'Reason');
  push(a, 'remarks', 'GSMA Lab — Stoppages', 'Remark');
  push(a, 'timestamp', 'System', 'Recorded at');
  return a;
}

// ─── ph_power ──────────────────────────────────────────────────
function schemaPhPower() {
  const a = [];
  push(a, 'Date', 'GSMA Power Logbook', 'Report Date');
  push(a, 'Time', 'GSMA Power Logbook', 'Time');
  push(a, 'Crush', 'Crushing', 'Cane Crushed (Qtls)');
  push(a, 'Baggase', 'Crushing', 'Bagasse Produced (Qtls)');
  push(a, 'Hours30', 'Operating Hours', '30.85MW STG');
  push(a, 'Hours3Old', 'Operating Hours', '3MW STG (O)');
  push(a, 'Hours3New', 'Operating Hours', '3MW STG (N)');
  push(a, 'Hours4', 'Operating Hours', '4MW STG');
  push(a, 'PowerGen30', 'Power Generation', '30.85MW STG');
  push(a, 'PowerGen3Old', 'Power Generation', '3MW STG (O)');
  push(a, 'PowerGen3New', 'Power Generation', '3MW STG (N)');
  push(a, 'PowerGen4MW', 'Power Generation', '4MW STG');
  push(a, 'GenDG30', 'Power Gen by DG Set', '625KVA DG Set 1');
  push(a, 'GenDG3Old', 'Power Gen by DG Set', '625KVA DG Set 2');
  push(a, 'GenDG3New', 'Power Gen by DG Set', '625KVA DG Set 3');
  push(a, 'GenDG4', 'Power Gen by DG Set', '380KVA DG Set 4');
  push(a, 'Imp_Grid', 'Power Import', 'Grid');
  push(a, 'Imp_3MWOld', 'Power Import', '3MW Old');
  push(a, 'Imp_3MWNew', 'Power Import', '3MW New');
  push(a, 'Imp_4MW', 'Power Import', '4MW');
  push(a, 'ExportGrid30', 'Power Export to Grid', '30.85MW STG');
  push(a, 'ExportGrid3Old', 'Power Export to Grid', '3MW STG (O)');
  push(a, 'ExportGrid3New', 'Power Export to Grid', '3MW STG (N)');
  push(a, 'ExportGrid4', 'Power Export to Grid', '4MW STG');
  push(a, 'ExportSug30', 'Power to Sugar', '30.85MW STG');
  push(a, 'ExportSug3Old', 'Power to Sugar', '3MW STG (O)');
  push(a, 'ExportSug3New', 'Power to Sugar', '3MW STG (N)');
  push(a, 'ExportSug4', 'Power to Sugar', '4MW STG');
  push(a, 'PowerConMillHouse', 'Power to Sugar (Breakup)', 'Power Consumption Mill');
  push(a, 'PowerConDSHouse', 'Power to Sugar (Breakup)', 'Power Consumption DS');
  push(a, 'PowerConRaw_Ref', 'Power to Sugar (Breakup)', 'Power Consp. Raw & Ref.');
  push(a, 'PowerCon70TPH', 'Power to Sugar (Breakup)', 'Power Consumption 70TPH');
  push(a, 'PowerConETP', 'Power to Sugar (Breakup)', 'Power Consp. ETP');
  push(a, 'PowerConColony', 'Power to Sugar (Breakup)', 'Power Consp. Colony');
  push(a, 'PowerConSugarCPU', 'Power to Sugar (Breakup)', 'Sugar CPU');
  push(a, 'PowerConOthers', 'Power to Sugar (Breakup)', 'Power Consp. Others');
  push(a, 'ExportCogen30', 'Power to Cogen (Aux Consp)', '30.85MW STG');
  push(a, 'ExportCogen3Old', 'Power to Cogen (Aux Consp)', '3MW STG (O)');
  push(a, 'ExportCogen3New', 'Power to Cogen (Aux Consp)', '3MW STG (N)');
  push(a, 'ExportCogen4', 'Power to Cogen (Aux Consp)', '4MW STG');
  push(a, 'ExportDist30', 'Power to Distillery from 30MW', '30.85MW STG');
  push(a, 'remark', 'Remark', 'General remarks');
  push(a, 'timestamp', 'System', 'Recorded at');
  return a;
}

// ─── distillery_ops ────────────────────────────────────────────
function schemaDistilleryOps() {
  const a = [];
  push(a, 'Date', 'GSMA Distillery Operations', 'Operation Date');
  push(a, 'operation_mode', 'GSMA Distillery Operations', 'Operation Mode');
  push(a, 'syrup_molasses_qtls', 'Throughput & quality', 'Syrup/Molasses Used (Qtls)');
  push(a, 'wash_distilled', 'Throughput & quality', 'Wash Distilled');
  push(a, 'trs', 'Throughput & quality', 'TRS');
  push(a, 'ufs', 'Throughput & quality', 'UFS');
  push(a, 'alcohol_pct', 'Throughput & quality', 'Alcohol %');
  push(a, 'actual_ethanol_bl', 'Production', 'Actual Ethanol Production (BL)');
  push(a, 'al_bl_ratio_pct', 'Production', 'AL/BL Ratio (%)');
  push(a, 'total_bh_molasses_qtls', 'Storage', 'Total BH Molasses in Storage — Qtls');
  push(a, 'total_ch_molasses_qtls', 'Storage', 'Total CH Molasses in Storage — Qtls');
  push(a, 'ethanol_storage_bl', 'Storage', 'Ethanol in Storage (BL)');
  push(a, 'fs', 'Calculated', 'FS');
  push(a, 'FS%', 'Calculated', 'FS%');
  push(a, 'fs_quantity', 'Calculated', 'FS Quantity');
  push(a, 'theoretical_yield', 'Calculated', 'Theoretical yield');
  push(a, 'alcohol_prod_fermentation', 'Calculated', 'Alcohol prod in fermentation');
  push(a, 'fe', 'Calculated', 'FE');
  push(a, 'actual_prod_al', 'Calculated', 'Actual prod. AL');
  push(a, 'de', 'Calculated', 'DE');
  push(a, 'oe', 'Calculated', 'OE');
  push(a, 'rec_bl', 'Calculated', 'REC BL');
  push(a, 'rec_al', 'Calculated', 'REC AL');
  push(a, 'trs_qty', 'Calculated', 'TRS QTY');
  push(a, 'ufs_qty', 'Calculated', 'UFS QTY');
  push(a, 'total_mol_in_store_qtls', 'Calculated', 'Total mol in store (Qtls)');
  push(a, 'timestamp', 'System', 'Recorded at');
  return a;
}

// ─── ph_steam (order matches PhSteam.jsx / PHReport_Steam.html) ─────────
function schemaPhSteam() {
  const a = [];
  push(a, 'Date', 'GSMA Power Logbook', 'Report Date');
  push(a, 'Time', 'GSMA Power Logbook', 'Time');
  push(a, 'SteamGen150', '150 TPH — Stage 1', 'Steam Generation');
  push(a, 'SteamCon30MW', '150 TPH — Stage 2', 'Steam Consumption');
  push(a, 'SteamtoSugar110_3ATAPRDS', '150 TPH — Stage 2', 'Steam to Sugar through 110/3 ATA PRDS');
  push(a, 'Stmto3Old110_45ATAPRDS', '150 TPH — Stage 2', 'Steam to 3 MW TG Old through 110/45 ATA PRDS');
  push(a, 'Stmto3New110_45ATAPRDS', '150 TPH — Stage 2', 'Steam to 3 MW TG New through 110/45 ATA PRDS');
  push(a, 'StmMillTurbine110_45ATAPRDS', '150 TPH — Stage 2', 'Steam to Mill Turbine through 110/45 ATA PRDS');
  push(a, 'StmtoDistil110_45ATAPRDS_o', '150 TPH — Stage 2', 'Steam to Distillery Process through 110/45 ATA PRDS');
  push(a, 'Stm4MWTG110_45ATAPRDS', '150 TPH — Stage 2', 'Steam to 4MW TG through 110/45 ATA PRDS');
  push(a, 'DSHWater110_3ATA', '150 TPH — Stage 2', 'DSH Water to 110/3 ATA Steam');
  push(a, 'DSHWater110_45ATA', '150 TPH — Stage 2', 'DSH Water to 110/45 ATA Steam');
  push(a, 'ExtractionStm30MW', '150 TPH — Stage 3', 'Extraction Steam from 30MW TG');
  push(a, 'Bleed2HPH1Stm', '150 TPH — Stage 3', 'Bleed 2 to HP H1 Steam');
  push(a, 'Bleed1HPH2Stm', '150 TPH — Stage 3', 'Bleed 1 to HP H2 Steam');
  push(a, 'TotalStmtoSug150', '150 TPH — Stage 4', 'Total Steam to Sugar Process');
  push(a, 'Stmtodeareator150', '150 TPH — Stage 4', 'Steam to Deareator (150 TPH)');
  push(a, 'Firewood150', '150 TPH — Fuel Consumption', 'Firewood (MT)');
  push(a, 'Baggase150', '150 TPH — Fuel Consumption', 'Baggase (MT)');
  push(a, 'SteamGen70', '70 TPH — Stage 1', 'Steam Generation');
  push(a, 'StmCons3Old35', '70 TPH — Stage 2', 'Steam Consp. 3 MW TG Old');
  push(a, 'StmCons3New35', '70 TPH — Stage 2', 'Steam Consp. 3 MW TG New');
  push(a, 'StmDist70', '70 TPH — Stage 2', 'Steam to Distillery Process from 70 TPH');
  push(a, 'Stmto4_70TPH', '70 TPH — Stage 2', 'Steam to 4 MW Turbine from 70 TPH');
  push(a, 'DSHWater2ATA', '70 TPH — Stage 2', 'DSH Water to 2 ATA Steam');
  push(a, 'TotalStmtoSug70', '70 TPH — Stage 3', 'Total Steam to Sugar');
  push(a, 'Firewood70', '70 TPH — Fuel Consumption', 'Firewood (MT)');
  push(a, 'Baggase70', '70 TPH — Fuel Consumption', 'Baggase (MT)');
  push(a, 'SteamGen35', '35 TPH — Stage 1', 'Steam Generation');
  push(a, 'StmCons4', '35 TPH — Stage 2', 'Steam Consumption 4 MW Turbine');
  push(a, 'StmCons45_55ATAPRDS', '35 TPH — Stage 2', 'Steam through 45/5.5 ATA Process PRDS');
  push(a, 'Stm45_55ATADeareatorEjectorPRDS', '35 TPH — Stage 2', 'Steam through 45/5.5 ATA Deareator & Ejector PRDS');
  push(a, 'DSHWater5_5ATA', '35 TPH — Stage 2', 'DSH Water to 5.5 ATA Steam');
  push(a, 'Extractionstm4', '35 TPH — Stage 3', 'Extraction steam from 4MW TG');
  push(a, 'TotalStmdistil', '35 TPH — Stage 4', 'Total Steam to distillery process');
  push(a, 'StmtoEjector', '35 TPH — Stage 4', 'Steam to Ejector');
  push(a, 'Stm35TDeareator', '35 TPH — Stage 4', 'Steam to 35T Boiler Deareator from TG');
  push(a, 'StmtoSugDisti', '35 TPH — Stage 4', 'Steam to Sugar from Distillery');
  push(a, 'Firewood35', '35 TPH — Fuel Consumption', 'Firewood (MT)');
  push(a, 'Baggase35', '35 TPH — Fuel Consumption', 'Baggase (MT)');
  push(a, 'SlopCon', '35 TPH — Fuel Consumption', 'Slop Consumption (MT)');
  push(a, 'timestamp', 'System', 'Recorded at');
  return a;
}

// ─── ph_stoppage ───────────────────────────────────────────────
function schemaPhStoppage() {
  const a = [];
  push(a, 'Date', 'GSMA Power — Stoppages', 'Report Date');
  push(a, 'start_time', 'GSMA Power — Stoppages', 'From');
  push(a, 'end_Time', 'GSMA Power — Stoppages', 'To');
  push(a, 'section', 'GSMA Power — Stoppages', 'Section');
  push(a, 'section_specify', 'GSMA Power — Stoppages', 'Please specify Section');
  push(a, 'sub_section', 'GSMA Power — Stoppages', 'Sub-Section');
  push(a, 'sub_section_specify', 'GSMA Power — Stoppages', 'Please specify Sub-Section');
  push(a, 'machinery', 'GSMA Power — Stoppages', 'Machinery');
  push(a, 'machinery_specify', 'GSMA Power — Stoppages', 'Please specify Machinery');
  push(a, 'category', 'GSMA Power — Stoppages', 'Category');
  push(a, 'category_specify', 'GSMA Power — Stoppages', 'Please specify Category');
  push(a, 'remarks', 'GSMA Power — Stoppages', 'General remarks');
  push(a, 'photo_1', 'GSMA Power — Stoppages', 'Photo 1');
  push(a, 'photo_2', 'GSMA Power — Stoppages', 'Photo 2');
  push(a, 'created_at', 'System', 'Created at');
  push(a, 'timestamp', 'System', 'Recorded at');
  return a;
}

// ─── ehs_near_miss ─────────────────────────────────────────────
function schemaEhsNearMiss() {
  const a = [];
  push(a, 'Date',             'EHS — Accident / Near Miss', 'Date');
  push(a, 'Time',             'EHS — Accident / Near Miss', 'Time');
  push(a, 'incident_category','Incident Type',              'Incident type');
  push(a, 'name',             'Person Involved',        'Name');
  push(a, 'contact_no',       'Person Involved',        'Contact No.');
  push(a, 'department',       'Person Involved',        'Dept / Section');
  push(a, 'person_type',      'Person Involved',        'Type');
  push(a, 'person_type_other','Person Involved',        'Other (specify)');
  push(a, 'location',         'Incident Details',       'Location');
  push(a, 'severity',         'Incident Details',       'Severity');
  push(a, 'treatment',        'Treatment',              'Treatment Type');
  push(a, 'treatment_given',  'Treatment',              'What was given');
  push(a, 'treatment_by',     'Treatment',              'By Whom');
  push(a, 'description',      'Incident Details',       'Description / Cause');
  push(a, 'hazard_identified',      'Follow-up',     'Significant Hazard Identified');
  push(a, 'image_1',                'Incident Photos', 'Image 1');
  push(a, 'image_2',                'Incident Photos', 'Image 2');
  push(a, 'image_3',                'Incident Photos', 'Image 3');
  push(a, 'document_1',             'Document Upload', 'Document 1');
  push(a, 'document_2',             'Document Upload', 'Document 2');
  push(a, 'document_3',             'Document Upload', 'Document 3');
  push(a, 'timestamp',              'System',        'Recorded at');
  return a;
}

// ─── ehs_water_gwa ──────────────────────────────────────────────
function schemaEhsWaterGwa() {
  const a = [];
  push(a, 'Date',               'Water Dashboard',            'Date');
  push(a, 'gw_pump1_meter',     'GW Pump 1 (Truck Yard)',     'Meter Reading');
  push(a, 'gw_pump1_ext_kl',   'GW Pump 1 (Truck Yard)',     'Extracted (KL)');
  push(a, 'gw_pump2_meter',     'GW Pump 2 (36 Block)',       'Meter Reading');
  push(a, 'gw_pump2_ext_kl',   'GW Pump 2 (36 Block)',       'Extracted (KL)');
  push(a, 'gw_pump3_meter',     'GW Pump 3 (Admin)',          'Meter Reading');
  push(a, 'gw_pump3_ext_kl',   'GW Pump 3 (Admin)',          'Extracted (KL)');
  push(a, 'total_ext_kl',       'Total Bore Well',            'Total Ext. (KL)');
  push(a, 'dom_colony',         'Domestic Uses',              'Colony (KL)');
  push(a, 'dom_fire',           'Domestic Uses',              'Fire & Labour (KL)');
  push(a, 'ind_distillery',     'Industrial Uses',            'Distillery (KL)');
  push(a, 'ind_power_plant',    'Industrial Uses',            'Power Plant (KL)');
  push(a, 'ind_refinery',       'Industrial Uses',            'Refinery (KL)');
  push(a, 'ind_ds',             'Industrial Uses',            'DS (KL)');
  push(a, 'ind_mill',           'Industrial Uses',            'Mill (KL)');
  push(a, 'total_industrial',   'Industrial Uses',            'Total Industrial (KL)');
  push(a, 'cane_crush_ondate',  'Cane Crushing',              'On Date (TCD)');
  push(a, 'cane_crush_todate',  'Cane Crushing',              'To Date (TCD)');
  push(a, 'sugar_total_lt',     'Water per Tonne Cane',       'Sugar + Dist (L/T)');
  push(a, 'industrial_lt',      'Water per Tonne Cane',       'Industrial (L/T)');
  push(a, 'total_ext_sugar_lt', 'Water per Tonne Cane',       'Total Sugar Ext (L/T)');
  push(a, 'remarks',            'Remarks',                    'Remarks');
  push(a, 'timestamp',          'System',                     'Recorded at');
  return a;
}

// ─── ehs_water_etp ──────────────────────────────────────────────
function schemaEhsWaterEtp() {
  const a = [];
  push(a, 'Date',              'ETP Working',          'Date');
  push(a, 'cane_crush_ondate', 'Cane Crushing',        'On Date (TCD)');
  push(a, 'cane_crush_todate', 'Cane Crushing',        'To Date (TCD)');
  push(a, 'etp_inlet_meter',   'ETP Inlet',            'Meter Reading');
  push(a, 'etp_inlet_kl',      'ETP Inlet',            'KL');
  push(a, 'etp_outlet_meter',  'ETP Outlet',           'Meter Reading');
  push(a, 'etp_outlet_kl',     'ETP Outlet',           'KL');
  push(a, 'effluent_200ltcd',  'Effluent',             '200 L/TCD On Date');
  push(a, 'ph_g_shift',        'Quality Parameters',   'pH (G Shift)');
  push(a, 'tss',               'Quality Parameters',   'TSS <30 ppm');
  push(a, 'cod',               'Quality Parameters',   'COD <250 ppm');
  push(a, 'bod',               'Quality Parameters',   'BOD <30 ppm');
  push(a, 'tds',               'Quality Parameters',   'TDS <2100 mg/L');
  push(a, 'oil_grease',        'Quality Parameters',   'Oil & Grease <10 mg/L');
  push(a, 'ondate_kld',        'Effluent',             'On Date (KLD)');
  push(a, 'remarks',           'Remarks',              'Remarks');
  push(a, 'timestamp',         'System',               'Recorded at');
  return a;
}

// ─── ehs_water_cpu ──────────────────────────────────────────────
function schemaEhsWaterCpu() {
  const a = [];
  push(a, 'Date',                    'CPU Water Recycle',  'Date');
  push(a, 'cane_crush_ondate',       'Cane Crushing',      'On Date (TCD)');
  push(a, 'cane_crush_todate',       'Cane Crushing',      'To Date (TCD)');
  push(a, 'cpu_inlet_ondate',        'CPU Inlet',          'On Date (KL)');
  push(a, 'cpu_inlet_todate',        'CPU Inlet',          'To Date (KL)');
  push(a, 'cpu_outlet_ondate',       'CPU Outlet',         'On Date (KL)');
  push(a, 'cpu_outlet_todate',       'CPU Outlet',         'To Date (KL)');
  push(a, 'effluent_200ltcd_ondate', 'Effluent 200 L/TCD', 'On Date');
  push(a, 'effluent_200ltcd_todate', 'Effluent 200 L/TCD', 'To Date');
  push(a, 'inlet_ph_a',              'Inlet pH',           'A Shift');
  push(a, 'inlet_ph_b',              'Inlet pH',           'B Shift');
  push(a, 'inlet_ph_c',              'Inlet pH',           'C Shift');
  push(a, 'outlet_ph',               'Outlet Quality',     'pH (5.5–8.5)');
  push(a, 'outlet_tss',              'Outlet Quality',     'TSS <30 ppm');
  push(a, 'outlet_cod',              'Outlet Quality',     'COD <250 ppm');
  push(a, 'outlet_bod',              'Outlet Quality',     'BOD <30 ppm');
  push(a, 'outlet_tds',              'Outlet Quality',     'TDS <2100 mg/L');
  push(a, 'oil_grease',              'Outlet Quality',     'Oil & Grease <10 mg/L');
  push(a, 'transmittance',           'Outlet Quality',     'Transmittance >85');
  push(a, 'remarks',                 'Remarks',            'Remarks');
  push(a, 'timestamp',               'System',             'Recorded at');
  return a;
}

// ─── ehs_toolbox_talk ───────────────────────────────────────────
function schemaEhsToolboxTalk() {
  const a = [];
  push(a, 'Date',                   'Toolbox Talk', 'Date');
  push(a, 'Shift',                  'Toolbox Talk', 'Shift');
  push(a, 'start_time',             'Toolbox Talk', 'Time From');
  push(a, 'end_time',               'Toolbox Talk', 'Time To');
  push(a, 'report_prepared_by',     'Report',       'Prepared By');
  push(a, 'topic_discussed',        'Report',       'Topic Discussed');
  push(a, 'no_of_attendees',        'Report',       'No. of Attendees');
  push(a, 'attendance_sheet_photo','Photos',       'Attendance Sheet');
  push(a, 'session_photo',          'Photos',       'Session Photo 1');
  push(a, 'session_photo_2',        'Photos',       'Session Photo 2');
  push(a, 'timestamp',              'System',       'Recorded at');
  return a;
}

// ─── prod_shift_chemist ─────────────────────────────────────────
function schemaProdShiftChemist() {
  const a = [];
  push(a, 'Date',                 'General',        'Date');
  push(a, 'season',               'General',        'Season');
  push(a, 'instructions',         'General',        'Instructions / Remarks');
  push(a, 'shift8_4_jobs_done',   'Shift 8–4',      'Jobs Done');
  push(a, 'shift8_4_jobs_todo',   'Shift 8–4',      'Jobs To Be Done');
  push(a, 'shift8_4_sign',        'Shift 8–4',      'Chemist Sign');
  push(a, 'shift4_12_jobs_done',  'Shift 4–12',     'Jobs Done');
  push(a, 'shift4_12_jobs_todo',  'Shift 4–12',     'Jobs To Be Done');
  push(a, 'shift4_12_sign',       'Shift 4–12',     'Chemist Sign');
  push(a, 'shift12_8_jobs_done',  'Shift 12–8',     'Jobs Done');
  push(a, 'shift12_8_jobs_todo',  'Shift 12–8',     'Jobs To Be Done');
  push(a, 'shift12_8_sign',       'Shift 12–8',     'Chemist Sign');
  push(a, 'timestamp',            'System',         'Recorded at');
  return a;
}

// ─── prod_centrifugal ──────────────────────────────────────────
function schemaProdCentrifugal() {
  const a = [];
  push(a, 'Date',               'General',      'Date');
  push(a, 'Shift',              'General',      'Shift');
  push(a, 'shw_temp',           'Parameters',   'S.H.W. Temp (°C)');
  push(a, 'shw_pressure',       'Parameters',   'S.H.W. Pressure (Kg/cm²)');
  push(a, 'air_pressure',       'Parameters',   'Air Pressure (Kg/cm²)');
  ['m1','m2','m3','m4'].forEach((m) => {
    const label = { m1:'No.1', m2:'No.2', m3:'No.3 NHEC', m4:'No.4 WB' }[m];
    push(a, `${m}_basket_cleaning`,  label, 'Basket Cleaning');
    push(a, `${m}_screen_condition`, label, 'Screen Condition');
    push(a, `${m}_from`,             label, 'From');
    push(a, `${m}_to`,               label, 'To');
    push(a, `${m}_duration`,         label, 'Duration');
    push(a, `${m}_reasons`,          label, 'Reasons');
    push(a, `${m}_separator`,        label, 'Separator');
    push(a, `${m}_remarks`,          label, 'Remarks');
  });
  push(a, 'operator_sign',      'Sign-off',     'Operator');
  push(a, 'chemist_sign',       'Sign-off',     'Chemist');
  push(a, 'section_head_sign',  'Sign-off',     'Section Head');
  push(a, 'timestamp',          'System',       'Recorded at');
  return a;
}

// ─── prod_pan_logbook ──────────────────────────────────────────
function schemaProdPanLogbook() {
  const a = [];
  push(a, 'Date',          'General',   'Date');
  push(a, 'season',        'General',   'Season');
  push(a, 'grade',         'Strike',    'Massecuite Grade');
  push(a, 'strike_no',     'Strike',    'Strike No.');
  push(a, 'pan_no',        'Strike',    'Pan No.');
  push(a, 'start_time',    'Strike',    'Start Time');
  push(a, 'drop_time',     'Strike',    'Drop Time');
  push(a, 'boil_time',     'Strike',    'Boiling Time (Hrs)');
  push(a, 'down_time',     'Strike',    'Down Time (Mins)');
  push(a, 'qty',           'Strike',    'Massecuite Qty');
  push(a, 'cry_no',        'Strike',    'Cry No.');
  push(a, 'sample_purity', 'Lab',       'Key Sample Purity (%)');
  push(a, 'brix',          'Lab',       'Massecuite Brix (%)');
  push(a, 'purity',        'Lab',       'Massecuite Purity (%)');
  push(a, 'remarks',       'Remarks',   'Remarks');
  push(a, 'timestamp',     'System',    'Recorded at');
  return a;
}

// ─── prod_decanter ─────────────────────────────────────────────
function schemaProdDecanter() {
  const a = [];
  push(a, 'Date',             'General',          'Date');
  push(a, 'season',           'General',          'Season');
  push(a, 'crop_day',         'General',          'Crop Day');
  push(a, 'time_slot',        'General',          'Time Slot');
  push(a, 'st1_mud',          '1st Stage',        'Mud (m³/h)');
  push(a, 'st1_centrate',     '1st Stage',        'Centrate (m³/h)');
  push(a, 'st1_floc',         '1st Stage',        'Floc (PPM)');
  push(a, 'st1_water',        '1st Stage',        'Water (m³/h)');
  push(a, 'st1_load',         '1st Stage',        'Load (A)');
  push(a, 'st1_torque',       '1st Stage',        'Torque (%)');
  push(a, 'st1_vib',          '1st Stage',        'Vib (mm/s)');
  push(a, 'st1_diff_speed',   '1st Stage',        'Diff Speed (rpm)');
  push(a, 'st2_mud',          '2nd Stage',        'Mud (m³/h)');
  push(a, 'st2_centrate',     '2nd Stage',        'Centrate (m³/h)');
  push(a, 'st2_floc',         '2nd Stage',        'Floc (PPM)');
  push(a, 'st2_water',        '2nd Stage',        'Water (m³/h)');
  push(a, 'st2_load',         '2nd Stage',        'Load (A)');
  push(a, 'st2_torque',       '2nd Stage',        'Torque (%)');
  push(a, 'st2_vib',          '2nd Stage',        'Vib (mm/s)');
  push(a, 'st2_diff_speed',   '2nd Stage',        'Diff Speed (rpm)');
  push(a, 'timestamp',        'System',           'Recorded at');
  return a;
}

// ─── prod_clarification ────────────────────────────────────────
function schemaProdClarification() {
  const a = [];
  push(a, 'Date',                 'General',       'Date');
  push(a, 'season',               'General',       'Season');
  push(a, 'crop_day',             'General',       'Crop Day');
  push(a, 'inst_hod',             'Instructions',  'HOD');
  push(a, 'inst_dy_hod',          'Instructions',  'Dy HOD');
  push(a, 'inst_sectional_head',  'Instructions',  'Sectional Head');
  push(a, 'time_slot',            'Hourly',        'Time Slot');
  push(a, 'juice_flow',           'Hourly',        'Juice Flow (T/Hr)');
  push(a, 'mol_dose',             'Hourly',        'MOL Dose (L/Min)');
  push(a, 'mol_set_be',           'MOL',           'Set Be');
  push(a, 'mol_std_wt',           'MOL',           'Std Wt');
  push(a, 'mol_meas_be',          'MOL',           'Meas Be');
  push(a, 'mol_meas_wt',          'MOL',           'Meas Wt');
  push(a, 'vessel_std_time',      'Vessel',        'Std Time (min)');
  push(a, 'vessel_meas_time',     'Vessel',        'Meas Time (min)');
  push(a, 'ph_pre',               'pH',            'Pre');
  push(a, 'ph_shock',             'pH',            'Shock');
  push(a, 'ph_sulphured',         'pH',            'Sulphured');
  push(a, 'sulphur_temp',         'Temperatures',  'Sulphur (°C)');
  push(a, 'boiler_temp',          'Temperatures',  'Boiler (°C)');
  push(a, 'boiler_press',         'Temperatures',  'Boiler Press');
  push(a, 'op_sign',              'Sign-off',      'Operator');
  push(a, 'chem_sign',            'Sign-off',      'Chemist');
  push(a, 'remarks',              'Remarks',       'Remarks');
  push(a, 'timestamp',            'System',        'Recorded at');
  return a;
}

// ─── brix_yard_sampling ─────────────────────────────────────────
const schemaBrixYardSampling = () => [
  { dbKey: 'Date', heading: 'Record Info', subheading: 'Sampling Date' },
  { dbKey: 'Time', heading: 'Record Info', subheading: 'Sampling Time' },
  { dbKey: 'Name', heading: 'Record Info', subheading: 'Submitted By' },
  { dbKey: 'DeliveryPoint', heading: 'Origin', subheading: 'Delivery Point' },
  { dbKey: 'VillageOrCenterCode', heading: 'Origin', subheading: 'Village/Center Code' },
  { dbKey: 'GrowerCode', heading: 'Origin', subheading: 'Grower Code' },
  { dbKey: 'TruckNumber', heading: 'Transport', subheading: 'Truck Number' },
  { dbKey: 'VehicleType', heading: 'Transport', subheading: 'Vehicle Type' },
  { dbKey: 'VarietyOfCane', heading: 'Cane Details', subheading: 'Variety' },
  { dbKey: 'CropType', heading: 'Cane Details', subheading: 'Crop Type' },
  { dbKey: 'MiddleBrix', heading: 'Quality', subheading: 'Middle Brix %' },
  { dbKey: 'DiseasedCane', heading: 'Quality', subheading: 'Diseased Cane' },
  { dbKey: 'StaleCane', heading: 'Quality', subheading: 'Stale Cane' },
  { dbKey: 'ConsignmentConditions', heading: 'Quality', subheading: 'Conditions' },
];

// ─── brix_field_sampling ─────────────────────────────────────────
const schemaBrixFieldSampling = () => [
  { dbKey: 'Date', heading: 'Record Info', subheading: 'Sampling Date' },
  { dbKey: 'Time', heading: 'Record Info', subheading: 'Sampling Time' },
  { dbKey: 'Name', heading: 'Record Info', subheading: 'Submitted By' },
  { dbKey: 'TestType', heading: 'Record Info', subheading: 'Test Type' },
  { dbKey: 'GrowerName', heading: 'Origin', subheading: 'Grower Name' },
  { dbKey: 'VillageName', heading: 'Origin', subheading: 'Village Name' },
  { dbKey: 'Variety', heading: 'Cane Details', subheading: 'Variety' },
  { dbKey: 'LandType', heading: 'Field Details', subheading: 'Land Type' },
  { dbKey: 'SoilType', heading: 'Field Details', subheading: 'Soil Type' },
  { dbKey: 'CropType', heading: 'Cane Details', subheading: 'Crop Type' },
  { dbKey: 'FieldCondition', heading: 'Field Details', subheading: 'Field Condition' },
  { dbKey: 'CropCondition', heading: 'Field Details', subheading: 'Crop Condition' },
  { dbKey: 'SamplingPoint', heading: 'Quality', subheading: 'Sampling Point' },
  { dbKey: 'BottomBrix', heading: 'Quality', subheading: 'Bottom Brix %' },
  { dbKey: 'MiddleBrix', heading: 'Quality', subheading: 'Middle Brix %' },
  { dbKey: 'TopBrix', heading: 'Quality', subheading: 'Top Brix %' },
];

const BUILDERS = {
  mill_logbook1: schemaMillLogbook1,
  mill_logbook2: schemaMillLogbook2,
  mill_logbook3: schemaMillLogbook3,
  mill_stoppages: schemaMillStoppages,
  ds_logbook: schemaDSLogbook,
  rs_logbook: schemaRSLogbook,
  ops_logbook: schemaOpsLogbook,
  sa_logbook: schemaSALogbook,
  syrp_logbook: schemaSyrpLogbook,
  stoppage_logbook: schemaStoppageLogbook,
  ph_power: schemaPhPower,
  ph_steam: schemaPhSteam,
  ph_stoppage: schemaPhStoppage,
  distillery_ops:  schemaDistilleryOps,
  ehs_near_miss:   schemaEhsNearMiss,
  ehs_water_gwa:   schemaEhsWaterGwa,
  ehs_water_etp:   schemaEhsWaterEtp,
  ehs_water_cpu:   schemaEhsWaterCpu,
  ehs_toolbox_talk: schemaEhsToolboxTalk,
  prod_shift_chemist:  schemaProdShiftChemist,
  prod_centrifugal:    schemaProdCentrifugal,
  prod_pan_logbook:    schemaProdPanLogbook,
  prod_decanter:       schemaProdDecanter,
  prod_clarification:  schemaProdClarification,
  brix_yard_sampling:  schemaBrixYardSampling,
  brix_field_sampling: schemaBrixFieldSampling,
};

export function getColumnDescriptors(formKey) {
  const fn = BUILDERS[formKey];
  return fn ? fn() : [];
}

/** Schema order first, then any extra keys on the API row (e.g. primary key). */
export function getDisplayColumns(formKey, sampleRow) {
  const known = getColumnDescriptors(formKey);
  const seen = new Set(known.map((d) => d.dbKey));
  const extras = [];
  if (sampleRow && typeof sampleRow === 'object') {
    for (const k of Object.keys(sampleRow)) {
      if (HIDDEN_FILE_BLOB_KEYS.has(k)) continue;
      if (k.endsWith('_file_name') || k.endsWith('_photo_names')) continue;
      if (!seen.has(k)) {
        extras.push({ dbKey: k, heading: 'Additional', subheading: k });
        seen.add(k);
      }
    }
  }
  return [...known, ...extras];
}

/** Runs of contiguous columns sharing the same heading (for merged header row). */
export function headingRuns(columns) {
  const runs = [];
  let i = 0;
  while (i < columns.length) {
    const heading = columns[i].heading;
    let j = i + 1;
    while (j < columns.length && columns[j].heading === heading) j += 1;
    runs.push({ heading, start: i, colSpan: j - i });
    i = j;
  }
  return runs;
}
