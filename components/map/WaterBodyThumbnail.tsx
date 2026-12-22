"use client";

import { Droplets, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";

export interface WaterBodyThumbnailSite {
  id: string;
  name: string;
  status: string;
  areaM2: number;
  lastSentinelDate?: string | null;
  lastSentinelSceneId?: string | null;
  verifiedPhotoUrl?: string | null;
  verifiedAt?: string | null;
  geometryGeoJson?: GeoJSON.Geometry | null;
  latestScore: unknown | null;
}

export function WaterBodyThumbnail({
  site,
  size = "sm",
}: {
  site: WaterBodyThumbnailSite;
  size?: "sm" | "md";
}) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [site.id, site.verifiedPhotoUrl]);

  const isFieldVerified = Boolean(site.verifiedPhotoUrl);
  const hasGeometryOrScore =
    Boolean(site.latestScore) ||
    (site.areaM2 > 0 && site.status !== "DETECTED") ||
    site.geometryGeoJson?.type === "Polygon" ||
    site.geometryGeoJson?.type === "MultiPolygon";
  const isPendingNoImagery = !isFieldVerified && (!hasGeometryOrScore || site.status === "DETECTED");

  const cornerTag = isFieldVerified
    ? `FIELD VERIFIED${site.verifiedAt ? ` · ${site.verifiedAt.slice(0, 7)}` : ""}`
    : site.lastSentinelDate
      ? `${site.lastSentinelSceneId ? "S2 + Esri" : "OSM + Esri"} · ${site.lastSentinelDate.slice(0, 7)}`
      : "OSM + Esri";

  const containerCls =
    size === "sm"
      ? "relative w-14 h-12 rounded-control overflow-hidden shrink-0 border border-white/15 bg-abyss/90"
      : "relative w-full sm:w-32 h-24 rounded-control overflow-hidden shrink-0 border border-white/15 bg-abyss/90";

  if (isPendingNoImagery || imgFailed) {
    return (
      <div
        className={`${containerCls} flex flex-col items-center justify-center p-1 text-center`}
        title="Pending field survey / no verified satellite imagery"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 40 28"
          className="w-6 h-4 text-cyanEnergy/65 mb-0.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        >
          <path d="M4 16 Q12 6, 22 10 T36 14 Q32 24, 18 23 T4 16 Z" />
        </svg>
        {size === "sm" ? (
          <span className="font-mono text-[7px] leading-tight uppercase text-inkMuted">
            NO IMAGERY
          </span>
        ) : (
          <span className="rounded-full bg-panel/90 border border-white/15 px-2 py-0.5 font-mono text-[8px] uppercase text-inkMuted">
            PENDING / NO IMAGERY
          </span>
        )}
      </div>
    );
  }

  const src = isFieldVerified
    ? (site.verifiedPhotoUrl as string)
    : `/api/waterbodies/${site.id}/thumbnail`;

  return (
    <div className={containerCls}>
      <img
        src={src}
        alt={`${site.name} ${isFieldVerified ? "field validation photo" : "satellite view"}`}
        loading="lazy"
        onError={() => setImgFailed(true)}
        className="w-full h-full object-cover"
      />
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#1E2F2A]/95 via-[#1E2F2A]/65 to-transparent px-1.5 py-1 flex items-center justify-between gap-1"
      >
        <span
          className={`font-mono leading-none truncate ${
            size === "sm" ? "text-[7px]" : "text-[8px]"
          } ${isFieldVerified ? "text-[#E9B94D] font-semibold" : "text-white"}`}
        >
          {isFieldVerified ? (
            <span className="inline-flex items-center gap-0.5">
              <ShieldCheck className="w-2.5 h-2.5 inline shrink-0" />
              {cornerTag}
            </span>
          ) : (
            <span className="inline-flex items-center gap-0.5">
              <Droplets className="w-2 h-2 inline shrink-0 text-[#B9D9CC]" />
              {cornerTag}
            </span>
          )}
        </span>
      </div>
      {size === "md" ? (
        <span
          className={`absolute top-1.5 left-1.5 rounded-full px-2 py-0.5 font-mono text-[8px] font-semibold ${
            isFieldVerified
              ? "bg-[#E9B94D] text-[#1E2F2A]"
              : "bg-[#1E2F2A]/85 border border-[#B9D9CC]/40 text-white"
          }`}
        >
          {isFieldVerified ? "FIELD VERIFIED" : site.status}
        </span>
      ) : null}
    </div>
  );
}
