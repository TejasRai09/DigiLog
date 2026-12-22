import { useRef } from 'react';
import { formatDdMmYyyy, toIsoDate } from '../utils/formatDdMmYyyy';

/**
 * Date field that shows dd-mm-yyyy and still reads/writes yyyy-mm-dd.
 * The native date input stays clickable so the calendar can open.
 */
export default function DdMmYyyyDateInput({
  value,
  onChange,
  name,
  className = '',
  min,
  max,
  required,
  disabled,
  id,
  onBlur,
  ...rest
}) {
  const pickerRef = useRef(null);
  const iso = toIsoDate(value);
  const display = iso ? formatDdMmYyyy(iso) : '';
  const fullWidth = /\bw-full\b/.test(className) || /\binput\b/.test(className);

  const emit = (nextIso) => {
    if (typeof onChange !== 'function') return;
    onChange({ target: { name: name || '', value: nextIso, type: 'date' } });
  };

  const openPicker = () => {
    if (disabled) return;
    const picker = pickerRef.current;
    if (!picker || typeof picker.showPicker !== 'function') return;
    try {
      picker.showPicker();
    } catch {
      /* The browser may already have the calendar open. */
    }
  };

  return (
    <span className={`relative inline-flex min-w-0 ${fullWidth ? 'w-full' : ''}`}>
      <input
        ref={pickerRef}
        id={id}
        type="date"
        name={name}
        value={iso}
        min={min || undefined}
        max={max || undefined}
        required={required}
        disabled={disabled}
        onBlur={onBlur}
        onClick={openPicker}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            openPicker();
          }
        }}
        onChange={(e) => emit(e.target.value)}
        className={`${className} dd-mm-yyyy-date-face`}
        {...rest}
      />
      <span
        aria-hidden="true"
        className={`${className} dd-mm-yyyy-date-display pointer-events-none absolute inset-0 flex items-center ${
          display ? '' : 'dd-mm-yyyy-date-placeholder'
        }`}
      >
        {display || 'dd-mm-yyyy'}
      </span>
    </span>
  );
}
