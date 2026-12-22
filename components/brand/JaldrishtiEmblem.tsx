import React from "react";
import { cn } from "@/lib/utils";

export type EmblemVariant = "primary" | "mono-dark" | "mono-light" | "favicon";

/**
 * Pure flat-vector brand emblem for JALDRISHTI on a 64x64 geometric grid.
 * Depicts bilateral Indian stepwell (Vav/Baoli) terraces, a central water droplet,
 * and two concentric geospatial measurement arcs. Zero gradients or shadows.
 */
export function JaldrishtiEmblem({
  variant = "primary",
  size = 36,
  className,
}: {
  variant?: EmblemVariant;
  size?: number;
  className?: string;
}) {
  const isFavicon = variant === "favicon";

  const outerArcColor =
    variant === "mono-light"
      ? "#F4EBD8"
      : variant === "mono-dark"
        ? "#1E2F2A"
        : "#294C40";

  const innerArcColor =
    variant === "mono-light"
      ? "#F4EBD8"
      : variant === "mono-dark"
        ? "#1E2F2A"
        : "#5B9E9E";

  const stepwellFill =
    variant === "mono-light"
      ? "#F4EBD8"
      : variant === "mono-dark"
        ? "#1E2F2A"
        : "#294C40";

  const dropletFill =
    variant === "mono-light"
      ? "#F4EBD8"
      : variant === "mono-dark"
        ? "#1E2F2A"
        : "#D7B66C";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={cn("shrink-0", className)}
    >
      {/* Outer Geospatial Measurement Arc (Heritage Green / Mono) */}
      <path
        d="M 10 34 A 22 22 0 1 1 54 34"
        stroke={outerArcColor}
        strokeWidth={isFavicon ? 4.2 : 2.5}
        strokeLinecap="round"
        strokeOpacity={variant === "mono-light" ? 0.9 : 1}
      />

      {/* Inner Concentric Measurement Arc (Water Teal / Mono) */}
      {!isFavicon ? (
        <path
          d="M 15.5 34 A 16.5 16.5 0 1 1 48.5 34"
          stroke={innerArcColor}
          strokeWidth={2}
          strokeLinecap="round"
          strokeOpacity={variant === "mono-light" ? 0.65 : 0.9}
        />
      ) : null}

      {/* Symmetrical Bilateral Indian Stepwell (Vav/Baoli) Terraced Arch */}
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M 14 26 H 21 V 32 H 26 V 38 H 29 V 44 H 20 V 50 H 14 Z M 50 26 H 43 V 32 H 38 V 38 H 35 V 44 H 44 V 50 H 50 Z M 22 50 H 42 V 54 H 22 Z"
        fill={stepwellFill}
      />

      {/* Single Centered Geometric Water Droplet */}
      <path
        d="M 32 23 C 32 23 39 32.5 39 37.5 A 7 7 0 1 1 25 37.5 C 25 32.5 32 23 32 23 Z"
        fill={dropletFill}
      />
    </svg>
  );
}

export function JaldrishtiBrandLockup({
  tone = "dark",
  emblemVariant,
  size = 36,
  compact = false,
}: {
  tone?: "dark" | "light";
  emblemVariant?: EmblemVariant;
  size?: number;
  compact?: boolean;
}) {
  const resolvedVariant: EmblemVariant =
    emblemVariant ?? (tone === "light" ? "mono-light" : "primary");

  return (
    <div className="flex items-center gap-2.5 shrink-0">
      <JaldrishtiEmblem variant={resolvedVariant} size={size} />
      <div className="leading-none">
        <span
          className={cn(
            "block font-serif font-semibold uppercase tracking-[0.14em]",
            size >= 40 ? "text-2xl" : "text-lg sm:text-xl",
            tone === "light" ? "text-[#F4EBD8]" : "text-[#294C40]"
          )}
        >
          JALDRISHTI
        </span>
        {!compact ? (
          <span
            className={cn(
              "hidden sm:block font-mono text-[9px] tracking-[0.22em] uppercase mt-0.5",
              tone === "light" ? "text-[#D7B66C]" : "text-[#5B9E9E]"
            )}
          >
            Hydro-MRV India
          </span>
        ) : null}
      </div>
    </div>
  );
}
