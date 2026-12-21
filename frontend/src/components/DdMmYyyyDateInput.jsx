import { useRef } from 'react';
import { formatDdMmYyyy, toIsoDate } from '../utils/formatDdMmYyyy';

/**
 * Date field that shows dd-mm-yyyy and still reads/writes yyyy-mm-dd.
 * The calendar is the native date picker, opened from the visible field.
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

  const emit = (nextIso) => {
    if (typeof onChange !== 'function') return;
    onChange({ target: { name: name || '', value: nextIso, type: 'date' } });
  };

  const openPicker = () => {
    if (disabled) return;
    const picker = pickerRef.current;
    if (!picker) return;
    if (typeof picker.showPicker === 'function') picker.showPicker();
    else picker.focus();
  };

  return (
    <span className={`relative inline-flex min-w-0 ${className.includes('w-full') ? 'w-full' : ''}`}>
      <input
        id={id}
        type="text"
        name={name}
        value={display}
        placeholder="dd-mm-yyyy"
        readOnly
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
        className={`${className} cursor-pointer`}
        aria-label={rest['aria-label']}
      />
      <input
        ref={pickerRef}
        type="date"
        tabIndex={-1}
        aria-hidden="true"
        value={iso}
        min={min || undefined}
        max={max || undefined}
        disabled={disabled}
        onChange={(e) => emit(e.target.value)}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
    </span>
  );
}
