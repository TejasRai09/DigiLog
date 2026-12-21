const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})/;
const DMY_DASH = /^(\d{1,2})-(\d{1,2})-(\d{4})$/;
const DMY_SLASH = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
const DMY_DOT = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/;
const MONTH_NUM = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
  may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9,
  september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};
const MON_D_Y = /^([A-Za-z]{3,9})\s+(\d{1,2})(?:,)?\s+(\d{4})$/;
const D_MON_Y = /^(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})$/;

function pad(n) {
  return String(n).padStart(2, '0');
}

function ymd(year, month, day) {
  const y = Number(year);
  const m = Number(month);
  const d = Number(day);
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return null;
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  return { y, m, d };
}

/** Calendar parts from yyyy-mm-dd, dd-mm-yyyy, dd/mm/yyyy, dd.mm.yyyy, or a Date. */
export function parseDisplayDate(value) {
  if (value == null || value === '') return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return { y: value.getFullYear(), m: value.getMonth() + 1, d: value.getDate() };
  }
  const s = String(value).trim();
  const iso = ISO_DATE.exec(s);
  if (iso) return ymd(iso[1], iso[2], iso[3]);
  const dash = DMY_DASH.exec(s);
  if (dash) return ymd(dash[3], dash[2], dash[1]);
  const slash = DMY_SLASH.exec(s);
  if (slash) return ymd(slash[3], slash[2], slash[1]);
  const dot = DMY_DOT.exec(s);
  if (dot) return ymd(dot[3], dot[2], dot[1]);
  const monFirst = MON_D_Y.exec(s);
  if (monFirst) return ymd(monFirst[3], MONTH_NUM[monFirst[1].toLowerCase()], monFirst[2]);
  const dayFirst = D_MON_Y.exec(s);
  if (dayFirst) return ymd(dayFirst[3], MONTH_NUM[dayFirst[2].toLowerCase()], dayFirst[1]);
  return null;
}

/** CSV / PDF text: format a date or date-time, otherwise leave the value unchanged. */
export function formatCsvDateValue(value) {
  if (value == null || value === '') return value;
  const s = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(s)) return formatDdMmYyyyDateTime(s);
  if (parseDisplayDate(s)) return formatDdMmYyyy(s);
  return value;
}

/** yyyy-mm-dd for inputs and APIs. Empty string when the value is not a date. */
export function toIsoDate(value) {
  const parts = parseDisplayDate(value);
  if (!parts) return '';
  return `${parts.y}-${pad(parts.m)}-${pad(parts.d)}`;
}

/** Visible date: dd-mm-yyyy. Unrecognized values are returned unchanged. */
export function formatDdMmYyyy(value) {
  if (value == null || value === '') return '';
  const parts = parseDisplayDate(value);
  if (!parts) return String(value);
  return `${pad(parts.d)}-${pad(parts.m)}-${parts.y}`;
}

/** Visible date-time: dd-mm-yyyy plus the original time text when present. */
export function formatDdMmYyyyDateTime(value, timeZone) {
  if (value == null || value === '') return '';
  const s = String(value).trim();
  const mysql = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2})?)/.exec(s);
  if (mysql && !timeZone) {
    return `${formatDdMmYyyy(mysql[1])} ${mysql[2]}`;
  }
  const d = value instanceof Date ? value : new Date(s);
  if (Number.isNaN(d.getTime())) {
    const dateOnly = formatDdMmYyyy(s);
    return dateOnly || s;
  }
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: timeZone || undefined,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: mysql || /\d{2}:\d{2}:\d{2}/.test(s) ? '2-digit' : undefined,
    hourCycle: 'h23',
  }).formatToParts(d);
  const get = (type) => parts.find((p) => p.type === type)?.value ?? '';
  const date = `${get('day')}-${get('month')}-${get('year')}`;
  const time = get('second')
    ? `${get('hour')}:${get('minute')}:${get('second')}`
    : `${get('hour')}:${get('minute')}`;
  return `${date} ${time}`;
}
