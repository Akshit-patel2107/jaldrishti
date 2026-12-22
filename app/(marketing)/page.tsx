"use client";

import { MotionConfig, motion, useScroll, useSpring } from "framer-motion";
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
  const { scrollYProgress } = useScroll();
  const scrollScaleX = useSpring(scrollYProgress, {
    stiffness: 140,
    damping: 26,
    restDelta: 0.001,
  });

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
    <MotionConfig reducedMotion="user">
      <div className="min-h-dvh bg-[#F5F8F2] text-[#1E2F2A] relative overflow-x-clip">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[100] focus:rounded-full focus:bg-[#E9B94D] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[#1E2F2A]"
        >
          Skip to main content
        </a>

        {/* Top GPU scroll-progress hairline */}
        <motion.div
          aria-hidden="true"
          style={{ scaleX: scrollScaleX }}
          className="fixed top-0 left-0 right-0 z-[60] h-[3px] origin-left bg-gradient-to-r from-[#398B78] via-[#E9B94D] to-[#398B78] pointer-events-none"
        />

        <GlassNav />
        <main id="main-content">
          <HeroChapter overview={overview} />
          <HeritageAndCrisisChapters overview={overview} maduraiItems={maduraiItems} />
          <SystemRestorationFooter overview={overview} maduraiItems={maduraiItems} />
        </main>
      </div>
    </MotionConfig>
  );
}
