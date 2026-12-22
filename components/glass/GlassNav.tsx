"use client";

import { Droplets, LogOut, Menu, Shield, User, X } from "lucide-react";
import { signOut, useSession } from "next-auth/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { AuthModal } from "./AuthModal";

const NAV_LINKS = [
  { href: "/", label: "Overview" },
  { href: "/detection", label: "Detect" },
  { href: "/map", label: "Map" },
  { href: "/pipeline", label: "Pipeline" },
  { href: "/validate", label: "Validate" },
  { href: "/settings", label: "Settings" },
] as const;

export function GlassNav() {
  const pathname = usePathname();
  const { data: session } = useSession();
  const [clockText, setClockText] = useState<string>("--:--:-- IST");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      const ist = now.toLocaleTimeString("en-IN", {
        timeZone: "Asia/Kolkata",
        hour12: false,
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
      setClockText(`${ist} IST`);
    };
    updateClock();
    const id = setInterval(updateClock, 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <>
      <header className="fixed top-4 inset-x-4 z-50 mx-auto max-w-[1440px]">
        <nav
          aria-label="Primary Navigation"
          className={cn(
            "rounded-full h-16 px-4 sm:px-6 flex items-center justify-between gap-4 transition-all",
            scrolled ? "bg-abyss/85 backdrop-blur-2xl border border-white/20 shadow-2xl" : "glass-dark"
          )}
        >
          <Link href="/" className="flex items-center gap-2.5 shrink-0 min-h-[44px]">
            <span className="w-9 h-9 rounded-full bg-cyanEnergy/15 border border-cyanEnergy/40 flex items-center justify-center">
              <Droplets className="w-4 h-4 text-cyanEnergy" aria-hidden="true" />
            </span>
            <div className="leading-none">
              <span className="font-display text-2xl tracking-wider text-inkLight">JALDRISHTI</span>
              <span className="hidden sm:block font-mono text-[9px] tracking-[0.2em] text-aqua uppercase">
                Hydro-MRV India
              </span>
            </div>
          </Link>

          <ul className="hidden lg:flex items-center gap-1">
            {NAV_LINKS.map((item) => {
              const active =
                item.href === "/" ? pathname === "/" : pathname?.startsWith(item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className={cn(
                      "px-3.5 py-2 rounded-full text-xs font-mono uppercase tracking-wider transition-colors min-h-[44px] inline-flex items-center",
                      active
                        ? "bg-white/15 text-rechargeLime border border-rechargeLime/40"
                        : "text-inkMuted hover:text-inkLight hover:bg-white/5"
                    )}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>

          <div className="flex items-center gap-2.5 shrink-0">
            <span
              suppressHydrationWarning
              className="hidden md:inline-flex items-center font-mono text-xs tabular-metrics text-aqua bg-abyss/70 border border-white/10 rounded-full px-3 py-1.5"
            >
              {clockText}
            </span>

            {session?.user ? (
              <div className="hidden sm:flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-panel/80 border border-white/15 px-3 py-1.5 text-xs font-mono text-inkLight">
                  <Shield className="w-3.5 h-3.5 text-rechargeLime" aria-hidden="true" />
                  <span className="max-w-[110px] truncate">{session.user.role}</span>
                </span>
                <button
                  type="button"
                  onClick={() => signOut({ callbackUrl: "/" })}
                  aria-label="Sign out"
                  className="min-w-[44px] min-h-[44px] rounded-full border border-white/15 bg-panel/70 flex items-center justify-center text-inkMuted hover:text-inkLight hover:border-white/35 transition-colors"
                >
                  <LogOut className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-full bg-rechargeLime text-darkText px-4 py-2 text-xs font-semibold hover:bg-limeDeep transition-colors"
              >
                <User className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sign In</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label={mobileOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileOpen}
              className="lg:hidden min-w-[44px] min-h-[44px] rounded-full border border-white/15 bg-panel/80 flex items-center justify-center text-inkLight"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </nav>

        {mobileOpen ? (
          <div className="lg:hidden mt-2 glass-dark rounded-card p-4 space-y-2">
            {NAV_LINKS.map((item) => {
              const active =
                item.href === "/" ? pathname === "/" : pathname?.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "block px-4 py-3 rounded-control font-mono text-xs uppercase tracking-wider min-h-[44px]",
                    active
                      ? "bg-rechargeLime/15 text-rechargeLime border border-rechargeLime/35"
                      : "text-inkLight hover:bg-white/5"
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
            {session?.user ? (
              <button
                type="button"
                onClick={() => signOut({ callbackUrl: "/" })}
                className="w-full text-left px-4 py-3 rounded-control font-mono text-xs uppercase text-critical hover:bg-white/5 min-h-[44px]"
              >
                Sign Out ({session.user.role})
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  setAuthModalOpen(true);
                }}
                className="w-full text-left px-4 py-3 rounded-control font-mono text-xs uppercase text-rechargeLime hover:bg-white/5 min-h-[44px]"
              >
                Sign In
              </button>
            )}
          </div>
        ) : null}
      </header>

      <AuthModal open={authModalOpen} onClose={() => setAuthModalOpen(false)} />
    </>
  );
}
