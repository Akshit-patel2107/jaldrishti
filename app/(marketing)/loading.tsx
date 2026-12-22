import { JaldrishtiEmblem } from "@/components/brand/JaldrishtiEmblem";

export default function MarketingLoadingFallback() {
  return (
    <div className="min-h-dvh bg-[#F5F8F2] text-[#294C40] flex flex-col items-center justify-center gap-3">
      <div className="animate-pulse">
        <JaldrishtiEmblem variant="primary" size={52} />
      </div>
      <span className="font-mono text-xs uppercase tracking-[0.22em] text-[#52645C]">
        JALDRISHTI · HYDRO-MRV INDIA
      </span>
    </div>
  );
}
