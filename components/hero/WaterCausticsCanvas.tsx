"use client";

import { useEffect, useRef } from "react";

export function WaterCausticsCanvas({ className }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let isVisible = true;
    let lastTime = performance.now();
    let phase = 0;

    const updateSize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(canvas);

    const io = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    io.observe(canvas);

    const renderFrame = (now: number) => {
      rafId = requestAnimationFrame(renderFrame);
      if (document.hidden || !isVisible) {
        lastTime = now;
        return;
      }

      const dt = Math.min(50, Math.max(0, now - lastTime));
      lastTime = now;
      phase += dt * 0.00055;

      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (w <= 0 || h <= 0) return;

      ctx.clearRect(0, 0, w, h);

      // Subtle layered caustic light filaments
      for (let band = 0; band < 4; band++) {
        ctx.beginPath();
        const baseY = h * (0.22 + band * 0.18);
        ctx.moveTo(0, baseY);
        for (let x = 0; x <= w; x += 28) {
          const y =
            baseY +
            Math.sin(x * 0.008 + phase * (1.2 + band * 0.25)) * 18 +
            Math.cos(x * 0.014 - phase * 0.9 + band) * 10;
          ctx.lineTo(x, y);
        }
        ctx.strokeStyle =
          band % 2 === 0 ? "rgba(94, 234, 212, 0.09)" : "rgba(56, 189, 248, 0.08)";
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }
    };

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      io.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={className ?? "pointer-events-none absolute inset-0 w-full h-full"}
    />
  );
}
