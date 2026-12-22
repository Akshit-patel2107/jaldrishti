"use client";

import {
  Compass,
  Map as MapIcon,
  Radar,
  SlidersHorizontal,
  ClipboardCheck,
  Settings,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const DOCK_ITEMS = [
  { href: "/", label: "Overview", icon: Compass },
  { href: "/detection", label: "Detect", icon: Radar },
  { href: "/map", label: "Map", icon: MapIcon },
  { href: "/pipeline", label: "Pipeline", icon: SlidersHorizontal },
  { href: "/validate", label: "Validate", icon: ClipboardCheck },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

export function VerticalDock() {
  const pathname = usePathname();

  return (
    <>
      {/* Desktop Vertical Rail */}
      <aside
        aria-label="Workspace Dock"
        className="hidden lg:flex fixed left-6 top-1/2 -translate-y-1/2 z-40 w-16 flex-col items-center gap-2 py-3 px-2 rounded-dock glass-dark"
      >
        {DOCK_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = item.href === "/" ? pathname === "/" : pathname?.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              title={item.label}
              aria-label={item.label}
              className={cn(
                "group relative w-11 h-11 rounded-control flex items-center justify-center transition-all",
                active
                  ? "bg-rechargeLime text-darkText shadow-[0_0_24px_rgba(163,230,53,0.45)]"
                  : "text-inkMuted hover:text-inkLight hover:bg-white/10"
              )}
            >
              <Icon className="w-5 h-5" aria-hidden="true" />
              <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity absolute left-14 whitespace-nowrap rounded-control bg-abyss/95 border border-white/15 px-2.5 py-1 font-mono text-[11px] text-inkLight">
                {item.label}
              </span>
            </Link>
          );
        })}
      </aside>

      {/* Mobile Bottom Safe-Area Bar */}
      <nav
        aria-label="Mobile Navigation Dock"
        className="lg:hidden fixed bottom-3 inset-x-3 z-40 glass-dark rounded-full px-2 py-1.5 flex items-center justify-around"
      >
        {DOCK_ITEMS.slice(0, 5).map((item) => {
          const Icon = item.icon;
          const active = item.href === "/" ? pathname === "/" : pathname?.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-label={item.label}
              className={cn(
                "min-w-[44px] min-h-[44px] rounded-full flex flex-col items-center justify-center gap-0.5 px-2",
                active ? "bg-rechargeLime text-darkText" : "text-inkMuted"
              )}
            >
              <Icon className="w-4 h-4" aria-hidden="true" />
              <span className="font-mono text-[9px] uppercase">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
