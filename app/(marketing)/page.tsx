"use client";

import { useEffect, useState } from "react";
import { GlassNav } from "@/components/glass/GlassNav";
import { VerticalDock } from "@/components/glass/VerticalDock";
import {
  HeritageAndCrisisChapters,
  type OverviewSummarySubset,
} from "@/components/hero/HeritageAndCrisisChapters";
import { HeroChapter, type OverviewPayloadHero } from "@/components/hero/HeroChapter";
import { SystemRestorationFooter } from "@/components/hero/SystemRestorationFooter";
import type { MapWaterBodyItem } from "@/components/map/MapExplorer";

interface CombinedOverview extends OverviewPayloadHero, OverviewSummarySubset {}

export default function HomePage() {
  const [overview, setOverview] = useState<CombinedOverview | null>(null);
  const [maduraiItems, setMaduraiItems] = useState<MapWaterBodyItem[]>([]);

  useEffect(() => {
    let mounted = true;

    async function loadHomepageData() {
      try {
        const [ovRes, wbRes] = await Promise.all([
          fetch("/api/overview", { cache: "no-store" }),
          fetch("/api/waterbodies?pageSize=80", { cache: "no-store" }),
        ]);
        if (ovRes.ok && mounted) {
          setOverview((await ovRes.json()) as CombinedOverview);
        }
        if (wbRes.ok && mounted) {
          const wbJson = (await wbRes.json()) as { items?: MapWaterBodyItem[] };
          const all = wbJson.items ?? [];
          const maduraiOnly = all.filter((i) =>
            i.districtName.toLowerCase().includes("madurai")
          );
          setMaduraiItems(maduraiOnly.length > 0 ? maduraiOnly : all);
        }
      } catch {
        // Explicit pending/ready labels stay visible without error banners on initial load
      }
    }

    void loadHomepageData();
    return () => {
      mounted = false;
    };
  }, []);

  return (
    <div className="min-h-dvh bg-[#F5F8F2] text-[#1E2F2A] relative overflow-x-hidden">
      <GlassNav />
      <VerticalDock />
      <main>
        <HeroChapter overview={overview} />
        <HeritageAndCrisisChapters overview={overview} />
        <SystemRestorationFooter overview={overview} maduraiItems={maduraiItems} />
      </main>
    </div>
  );
}
