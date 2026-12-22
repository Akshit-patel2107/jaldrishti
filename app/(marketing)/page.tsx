"use client";

import { useEffect, useState } from "react";
import { GlassNav } from "@/components/glass/GlassNav";
import {
  HeritageAndCrisisChapters,
  type OverviewSummarySubset,
} from "@/components/hero/HeritageAndCrisisChapters";
import { HeroChapter, type OverviewPayloadHero } from "@/components/hero/HeroChapter";
import { SystemRestorationFooter } from "@/components/hero/SystemRestorationFooter";
import type { HomepageWaterBodyItem } from "@/components/hero/WorkedExampleSection";

interface CombinedOverview extends OverviewPayloadHero, OverviewSummarySubset {}

export default function HomePage() {
  const [overview, setOverview] = useState<CombinedOverview | null>(null);
  const [maduraiItems, setMaduraiItems] = useState<HomepageWaterBodyItem[]>([]);

  useEffect(() => {
    let mounted = true;

    async function loadHomepageData() {
      try {
        const [ovRes, wbRes] = await Promise.all([
          fetch("/api/overview", { cache: "no-store" }),
          fetch("/api/waterbodies?pageSize=60", { cache: "no-store" }),
        ]);
        if (ovRes.ok && mounted) {
          setOverview((await ovRes.json()) as CombinedOverview);
        }
        if (wbRes.ok && mounted) {
          const wbJson = (await wbRes.json()) as { items?: HomepageWaterBodyItem[] };
          const all = wbJson.items ?? [];
          const maduraiOnly = all.filter((i) =>
            i.districtName.toLowerCase().includes("madurai")
          );
          setMaduraiItems(maduraiOnly.length > 0 ? maduraiOnly : all);
        }
      } catch {
        // Pending and illustrative states stay explicit without error banners
      }
    }

    void loadHomepageData();
    return () => {
      mounted = false;
    };
  }, []);

  return (
    <div className="min-h-dvh bg-[#F5F8F2] text-[#1E2F2A] relative overflow-x-clip">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[100] focus:rounded-full focus:bg-[#E9B94D] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[#1E2F2A]"
      >
        Skip to main content
      </a>
      <GlassNav />
      <main id="main-content">
        <HeroChapter overview={overview} />
        <HeritageAndCrisisChapters overview={overview} maduraiItems={maduraiItems} />
        <SystemRestorationFooter overview={overview} maduraiItems={maduraiItems} />
      </main>
    </div>
  );
}
