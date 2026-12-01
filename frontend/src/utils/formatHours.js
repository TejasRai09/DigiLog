/**
 * Display-only: decimal hours → H:MM (e.g. 2.5 → "2:30").
 * Keep raw decimal hours for sort / SLA / math / export.
 */
export function decimalHoursToHhMm(v) {
  const x = Number(v);
  if (!Number.isFinite(x) || x < 0) return "—";
  const totalMins = Math.round(x * 60);
  const h = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  return `${h}:${String(m).padStart(2, "0")}`;
}
