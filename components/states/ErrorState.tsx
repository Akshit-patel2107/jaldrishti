import { AlertTriangle, RefreshCw } from "lucide-react";

export function ErrorState({
  title = "Unable to load live data",
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="bg-[#FFFFFF] rounded-card p-6 border border-[#D97868]/60 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
    >
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-control bg-[#D97868]/15 border border-[#D97868]/40 flex items-center justify-center shrink-0">
          <AlertTriangle className="w-5 h-5 text-[#B44A39]" aria-hidden="true" />
        </div>
        <div>
          <h3 className="text-sm font-semibold text-[#1E2F2A]">{title}</h3>
          <p className="text-sm text-[#52645C] mt-0.5">{message}</p>
        </div>
      </div>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="min-h-[44px] inline-flex items-center gap-2 rounded-control border border-[#B9D9CC] bg-[#EDF4EC] px-4 py-2 text-xs font-mono uppercase tracking-wider text-[#1E2F2A] hover:border-[#398B78] transition-colors shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          Retry
        </button>
      ) : null}
    </div>
  );
}
