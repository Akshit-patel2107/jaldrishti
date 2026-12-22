"use client";

import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { useEffect, useState } from "react";

export function AmbientGeospatialBackdrop() {
  const reducedMotion = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const contourY = useTransform(scrollYProgress, [0, 1], [0, -180]);
  const scanlineY = useTransform(scrollYProgress, [0, 1], ["5%", "92%"]);
  const [cursor, setCursor] = useState({ x: 50, y: 30 });

  useEffect(() => {
    if (reducedMotion) return;
    if (window.matchMedia("(pointer: coarse)").matches) return;

    let raf = 0;
    let targetX = 50;
    let targetY = 30;
    let curX = 50;
    let curY = 30;

    const onMove = (e: MouseEvent) => {
      targetX = (e.clientX / window.innerWidth) * 100;
      targetY = (e.clientY / window.innerHeight) * 100;
    };

    const tick = () => {
      curX += (targetX - curX) * 0.06;
      curY += (targetY - curY) * 0.06;
      setCursor({ x: curX, y: curY });
      raf = requestAnimationFrame(tick);
    };

    window.addEventListener("mousemove", onMove, { passive: true });
    raf = requestAnimationFrame(tick);
    return () => {
      window.removeEventListener("mousemove", onMove);
      cancelAnimationFrame(raf);
    };
  }, [reducedMotion]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {/* Interactive cursor-reactive cyan/lime underwater light bloom */}
      <div
        className="absolute inset-0 opacity-45 transition-opacity duration-300"
        style={{
          background: `radial-gradient(640px circle at ${cursor.x}% ${cursor.y}%, rgba(56,189,248,0.14), rgba(163,230,53,0.05) 38%, transparent 72%)`,
        }}
      />

      {/* Scroll-reactive topographic watershed contours */}
      <motion.svg
        style={reducedMotion ? undefined : { y: contourY }}
        viewBox="0 0 1440 1200"
        fill="none"
        className="absolute -top-24 inset-x-0 w-full h-[135vh] opacity-[0.14]"
        preserveAspectRatio="xMidYMid slice"
      >
        <path
          d="M-80,180 C240,120 420,260 740,210 C1060,160 1240,90 1520,170"
          stroke="#5EEAD4"
          strokeWidth="1.1"
          strokeDasharray="6 8"
        />
        <path
          d="M-60,340 C280,290 520,410 820,330 C1120,250 1290,340 1540,280"
          stroke="#38BDF8"
          strokeWidth="1"
        />
        <path
          d="M-100,540 C220,490 480,610 780,520 C1080,430 1280,560 1520,490"
          stroke="#5EEAD4"
          strokeWidth="0.9"
          strokeDasharray="4 10"
        />
        <path
          d="M-80,740 C260,670 500,820 840,710 C1140,610 1300,740 1540,680"
          stroke="#A3E635"
          strokeWidth="0.85"
          strokeOpacity="0.65"
        />
        <path
          d="M-40,960 C310,910 560,1040 880,930 C1160,835 1340,960 1520,910"
          stroke="#38BDF8"
          strokeWidth="1"
          strokeDasharray="8 8"
        />
      </motion.svg>

      {/* Subtle scroll-driven satellite sweep line */}
      {!reducedMotion ? (
        <motion.div
          style={{ top: scanlineY }}
          className="absolute inset-x-0 h-[1px] bg-gradient-to-r from-transparent via-cyanEnergy/35 to-transparent shadow-[0_0_16px_rgba(56,189,248,0.4)]"
        />
      ) : null}
    </div>
  );
}
