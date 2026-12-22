"use client";

import { motion, useReducedMotion } from "framer-motion";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Scroll-triggered GPU reveal using Framer Motion whileInView.
 * Preserves immediate visibility when prefers-reduced-motion is active.
 */
export function Reveal({
  children,
  className,
  delayMs = 0,
  direction = "up",
}: {
  children: ReactNode;
  className?: string;
  delayMs?: number;
  direction?: "up" | "left" | "right" | "none";
}) {
  const reduced = useReducedMotion();

  if (reduced) {
    return <div className={className}>{children}</div>;
  }

  const initialOffset =
    direction === "up"
      ? { y: 24, x: 0 }
      : direction === "left"
        ? { x: -24, y: 0 }
        : direction === "right"
          ? { x: 24, y: 0 }
          : { x: 0, y: 0 };

  return (
    <motion.div
      initial={{ opacity: 0, ...initialOffset }}
      whileInView={{ opacity: 1, x: 0, y: 0 }}
      viewport={{ once: true, amount: 0.14 }}
      transition={{
        duration: 0.65,
        delay: delayMs / 1000,
        ease: [0.22, 1, 0.36, 1],
      }}
      className={cn("will-change-transform", className)}
    >
      {children}
    </motion.div>
  );
}
