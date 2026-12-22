import type { ReactNode } from "react";

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="glass-dark rounded-card p-8 text-center flex flex-col items-center justify-center gap-3 min-h-[220px]">
      {icon ? (
        <div className="w-12 h-12 rounded-full bg-panel border border-white/15 flex items-center justify-center text-cyanEnergy">
          {icon}
        </div>
      ) : null}
      <h3 className="text-lg font-semibold text-inkLight">{title}</h3>
      <p className="text-sm text-inkMuted max-w-md">{description}</p>
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}
