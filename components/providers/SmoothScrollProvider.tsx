"use client";

import type { ReactNode } from "react";

/**
 * Preserves native browser scroll and anchor behavior without JS wheel interception
 * so embedded maps and keyboard/touch scrolling never conflict with page scroll.
 */
export function SmoothScrollProvider({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
