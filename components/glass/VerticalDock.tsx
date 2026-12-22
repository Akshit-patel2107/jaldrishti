"use client";

import {
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Compass,
  Map as MapIcon,
  MessageSquareWarning,
  Radar,
  Settings,
  SlidersHorizontal,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { JaldrishtiEmblem } from "@/components/brand/JaldrishtiEmblem";
import { cn } from "@/lib/utils";

const DOCK_ITEMS = [
  { href: "/", label: "Overview", icon: Compass },
  { href: "/detection", label: "Detect", icon: Radar },
  { href: "/map", label: "Map", icon: MapIcon },
  { href: "/pipeline", label: "Pipeline", icon: SlidersHorizontal },
  { href: "/validate", label: "Validate", icon: ClipboardCheck },
  { href: "/citizen", label: "Citizen", icon: MessageSquareWarning },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

export function VerticalDock() {
  const pathname = usePathname();
  const [expanded, setExpanded] = useState(false);

  return (
    <>
      {/* Desktop Collapsible Left Dock */}
      <aside
        aria-label="Platform Workspace Navigation"
        className={cn(
          "hidden lg:flex fixed left-4 top-1/2 -translate-y-1/2 z-40 rounded-dock bg-[#FFFFFF]/95 backdrop-blur-md border border-[#B9D9CC] shadow-[0_12px_32px_rgba(30,47,42,0.08)] flex-col py-3 px-2 gap-1.5 transition-all duration-200",
          expanded ? "w-44" : "w-14 items-center"
        )}
      >
        <div
          className={cn(
            "flex items-center w-full pb-1.5 mb-0.5 border-b border-[#DCEBDD]",
            expanded ? "justify-between px-1" : "flex-col gap-1.5 justify-center"
          )}
        >
          <Link href="/" aria-label="JALDRISHTI Home" className="flex items-center gap-2 shrink-0">
            <JaldrishtiEmblem variant="primary" size={24} />
            {expanded ? (
              <span className="font-serif text-xs font-semibold uppercase tracking-[0.14em] text-[#294C40]">
                JALDRISHTI
              </span>
            ) : null}
          </Link>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-label={expanded ? "Collapse sidebar" : "Expand sidebar"}
            className="w-8 h-7 rounded-control bg-[#EDF4EC] border border-[#B9D9CC] text-[#52645C] hover:text-[#1E2F2A] flex items-center justify-center"
          >
            {expanded ? <ChevronLeft className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
          </button>
        </div>

        {DOCK_ITEMS.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/"
              ? pathname === "/"
              : item.href === "/citizen"
                ? pathname?.startsWith("/citizen") || pathname?.startsWith("/complaints")
                : pathname?.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-label={item.label}
              title={item.label}
              className={cn(
                "min-h-[44px] rounded-control flex items-center transition-colors",
                expanded ? "px-3 gap-2.5 w-full" : "w-10 h-11 justify-center",
                active
                  ? "bg-[#344B45] text-[#F5F8F2] shadow-sm"
                  : "text-[#52645C] hover:text-[#1E2F2A] hover:bg-[#EDF4EC]"
              )}
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              {expanded ? (
                <span className="font-mono text-[11px] uppercase tracking-wider truncate">
                  {item.label}
                </span>
              ) : null}
            </Link>
          );
        })}
      </aside>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile Quick Navigation"
        className="lg:hidden fixed bottom-3 inset-x-3 z-40 rounded-dock bg-[#FFFFFF]/95 backdrop-blur-md border border-[#B9D9CC] shadow-[0_12px_28px_rgba(30,47,42,0.12)] px-1.5 py-1.5 flex items-center justify-around"
      >
        {DOCK_ITEMS.slice(0, 6).map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/"
              ? pathname === "/"
              : item.href === "/citizen"
                ? pathname?.startsWith("/citizen") || pathname?.startsWith("/complaints")
                : pathname?.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "min-w-[44px] min-h-[44px] px-2 rounded-control flex flex-col items-center justify-center gap-0.5 text-[10px] font-mono",
                active ? "bg-[#344B45] text-[#F5F8F2]" : "text-[#52645C]"
              )}
            >
              <Icon className="w-4 h-4" aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
