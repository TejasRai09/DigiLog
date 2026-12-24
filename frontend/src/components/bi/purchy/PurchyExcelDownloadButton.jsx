import { Download } from 'lucide-react';

export default function PurchyExcelDownloadButton({
  onClick,
  disabled,
  exporting,
  title = 'Download Excel',
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-black ${
        disabled
          ? 'cursor-not-allowed bg-slate-200 text-slate-400'
          : 'bg-emerald-600 text-white shadow-sm hover:bg-emerald-700'
      }`}
    >
      <Download className="h-3.5 w-3.5" />
      {exporting ? 'Exporting…' : 'Download Excel'}
    </button>
  );
}
