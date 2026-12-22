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
      className="glass-dark rounded-card p-6 border border-critical/35 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
    >
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-control bg-critical/15 border border-critical/30 flex items-center justify-center shrink-0">
          <AlertTriangle className="w-5 h-5 text-critical" aria-hidden="true" />
        </div>
        <div>
          <h3 className="text-sm font-semibold text-inkLight">{title}</h3>
          <p className="text-sm text-inkMuted mt-0.5">{message}</p>
        </div>
      </div>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="min-h-[44px] inline-flex items-center gap-2 rounded-control border border-white/20 bg-panel/80 px-4 py-2 text-xs font-mono uppercase tracking-wider text-inkLight hover:border-cyanEnergy transition-colors shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          Retry
        </button>
      ) : null}
    </div>
  );
}
