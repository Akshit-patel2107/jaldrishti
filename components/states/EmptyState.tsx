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
    <div className="bg-[#EDF4EC] border border-[#B9D9CC] rounded-card p-8 text-center flex flex-col items-center justify-center gap-3 min-h-[220px]">
      {icon ? (
        <div className="w-12 h-12 rounded-full bg-[#FFFFFF] border border-[#B9D9CC] flex items-center justify-center text-[#398B78]">
          {icon}
        </div>
      ) : null}
      <h3 className="text-lg font-serif font-semibold text-[#1E2F2A]">{title}</h3>
      <p className="text-sm text-[#52645C] max-w-md">{description}</p>
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}
