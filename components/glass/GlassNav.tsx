"use client";

import { Droplets, LogOut, MapPin, Menu, Shield, User, X } from "lucide-react";
import { signOut, useSession } from "next-auth/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { AuthModal } from "./AuthModal";

const APP_LINKS = [
  { href: "/", label: "Overview" },
  { href: "/detection", label: "Detect" },
  { href: "/map", label: "Map" },
  { href: "/pipeline", label: "Pipeline" },
  { href: "/validate", label: "Validate" },
  { href: "/citizen", label: "Citizen" },
  { href: "/settings", label: "Settings" },
] as const;

const STORY_LINKS = [
  { href: "#hero", id: "hero", label: "Home" },
  { href: "#heritage", id: "heritage", label: "Water Heritage" },
  { href: "#mission", id: "mission", label: "Our Mission" },
  { href: "#intelligence", id: "intelligence", label: "AI Intelligence" },
  { href: "#restoration", id: "restoration", label: "Restoration" },
  { href: "/map", id: "explore", label: "Explore Platform" },
] as const;

export function GlassNav() {
  const pathname = usePathname();
  const isHome = pathname === "/";
  const { data: session } = useSession();

  const [clockText, setClockText] = useState<string>("--:--:-- IST");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [activeSection, setActiveSection] = useState<string>("hero");

  useEffect(() => {
    const updateClock = () => {
      const ist = new Date().toLocaleTimeString("en-IN", {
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
    const onScroll = () => {
      setScrolled(window.scrollY > 40);
      if (isHome) {
        const ids = ["restoration", "intelligence", "mission", "heritage", "hero"];
        for (const id of ids) {
          const el = document.getElementById(id);
          if (el && el.getBoundingClientRect().top <= window.innerHeight * 0.45) {
            setActiveSection(id);
            break;
          }
        }
      }
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [isHome]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const overHero = isHome && !scrolled;

  return (
    <>
      <header className="fixed top-4 inset-x-4 z-50 mx-auto max-w-[1440px]">
        <nav
          aria-label="Primary Navigation"
          className={cn(
            "rounded-full h-16 px-4 sm:px-6 flex items-center justify-between gap-3 transition-all duration-300",
            overHero
              ? "bg-[#344B45]/82 text-[#F5F8F2] border border-[#B9D9CC]/30 backdrop-blur-md shadow-[0_14px_36px_rgba(16,28,24,0.28)]"
              : "bg-[#FFFFFF]/95 text-[#1E2F2A] border border-[#B9D9CC] backdrop-blur-md shadow-[0_10px_28px_rgba(30,47,42,0.08)]"
          )}
        >
          <Link href="/" className="flex items-center gap-2.5 shrink-0 min-h-[44px]">
            <span
              className={cn(
                "w-9 h-9 rounded-full flex items-center justify-center border",
                overHero
                  ? "bg-[#398B78]/30 border-[#B9D9CC]/45 text-[#DCEBDD]"
                  : "bg-[#DCEBDD] border-[#B9D9CC] text-[#344B45]"
              )}
            >
              <Droplets className="w-4 h-4" aria-hidden="true" />
            </span>
            <div className="leading-none">
              <span
                className={cn(
                  "font-serif text-xl sm:text-2xl font-semibold tracking-tight",
                  overHero ? "text-[#F5F8F2]" : "text-[#1E2F2A]"
                )}
              >
                JALDRISHTI
              </span>
              <span
                className={cn(
                  "hidden sm:block font-mono text-[9px] tracking-[0.2em] uppercase mt-0.5",
                  overHero ? "text-[#DCEBDD]/90" : "text-[#52645C]"
                )}
              >
                Hydro-MRV India
              </span>
            </div>
          </Link>

          <ul className="hidden lg:flex items-center gap-1">
            {isHome
              ? STORY_LINKS.map((item) => {
                  const isActive = item.href.startsWith("#") && activeSection === item.id;
                  const cls = cn(
                    "px-3.5 py-2 rounded-full text-xs font-medium tracking-wide transition-colors min-h-[44px] inline-flex items-center",
                    item.href === "/map"
                      ? overHero
                        ? "bg-[#DCEBDD]/15 text-[#F5F8F2] border border-[#B9D9CC]/40 hover:bg-[#DCEBDD]/25"
                        : "bg-[#DCEBDD] text-[#1E2F2A] border border-[#B9D9CC] hover:bg-[#B9D9CC]/70"
                      : isActive
                        ? overHero
                          ? "bg-[#F5F8F2] text-[#1E2F2A]"
                          : "bg-[#344B45] text-[#F5F8F2]"
                        : overHero
                          ? "text-[#DCEBDD] hover:text-white hover:bg-white/10"
                          : "text-[#52645C] hover:text-[#1E2F2A] hover:bg-[#EDF4EC]"
                  );
                  return (
                    <li key={item.id}>
                      {item.href.startsWith("#") ? (
                        <a href={item.href} className={cls}>
                          {item.label}
                        </a>
                      ) : (
                        <Link href={item.href} className={cls}>
                          {item.label}
                        </Link>
                      )}
                    </li>
                  );
                })
              : APP_LINKS.map((item) => {
                  const active =
                    item.href === "/"
                      ? pathname === "/"
                      : item.href === "/citizen"
                        ? pathname?.startsWith("/citizen") || pathname?.startsWith("/complaints")
                        : pathname?.startsWith(item.href);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        className={cn(
                          "px-3 py-2 rounded-full text-xs font-mono uppercase tracking-wider transition-colors min-h-[44px] inline-flex items-center",
                          active
                            ? "bg-[#344B45] text-[#F5F8F2] font-semibold"
                            : "text-[#52645C] hover:text-[#1E2F2A] hover:bg-[#EDF4EC]"
                        )}
                      >
                        {item.label}
                      </Link>
                    </li>
                  );
                })}
          </ul>

          <div className="flex items-center gap-2 shrink-0">
            {!isHome ? (
              <span className="hidden xl:inline-flex items-center gap-1.5 rounded-full bg-[#EDF4EC] border border-[#B9D9CC] px-3 py-1.5 font-mono text-[11px] text-[#344B45]">
                <MapPin className="w-3 h-3 text-[#398B78]" aria-hidden="true" />
                Madurai, TN
              </span>
            ) : null}

            <span
              suppressHydrationWarning
              className={cn(
                "hidden md:inline-flex items-center font-mono text-xs tabular-metrics rounded-full px-3 py-1.5 border",
                overHero
                  ? "bg-[#1E2F2A]/55 border-[#B9D9CC]/30 text-[#DCEBDD]"
                  : "bg-[#EDF4EC] border-[#B9D9CC] text-[#344B45]"
              )}
            >
              {clockText}
            </span>

            {session?.user ? (
              <div className="hidden sm:flex items-center gap-2">
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-mono",
                    overHero
                      ? "bg-[#1E2F2A]/70 border-[#B9D9CC]/35 text-[#F5F8F2]"
                      : "bg-[#DCEBDD] border-[#B9D9CC] text-[#1E2F2A]"
                  )}
                >
                  <Shield className="w-3.5 h-3.5 text-[#398B78]" aria-hidden="true" />
                  <span className="max-w-[120px] truncate">{session.user.role}</span>
                </span>
                <button
                  type="button"
                  onClick={() => signOut({ callbackUrl: "/" })}
                  aria-label="Sign out"
                  className={cn(
                    "min-w-[44px] min-h-[44px] rounded-full border flex items-center justify-center transition-colors",
                    overHero
                      ? "border-[#B9D9CC]/35 bg-[#1E2F2A]/60 text-[#F5F8F2] hover:bg-[#1E2F2A]"
                      : "border-[#B9D9CC] bg-[#EDF4EC] text-[#1E2F2A] hover:border-[#398B78]"
                  )}
                >
                  <LogOut className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className={cn(
                  "min-h-[44px] inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-colors",
                  overHero
                    ? "bg-[#E9B94D] text-[#1E2F2A] hover:bg-[#f0c766]"
                    : "bg-[#344B45] text-[#F5F8F2] hover:bg-[#398B78]"
                )}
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
              className={cn(
                "lg:hidden min-w-[44px] min-h-[44px] rounded-full border flex items-center justify-center",
                overHero
                  ? "border-[#B9D9CC]/35 bg-[#1E2F2A]/60 text-[#F5F8F2]"
                  : "border-[#B9D9CC] bg-[#EDF4EC] text-[#1E2F2A]"
              )}
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </nav>

        {mobileOpen ? (
          <div className="lg:hidden mt-2 bg-[#FFFFFF]/98 border border-[#B9D9CC] text-[#1E2F2A] rounded-card p-4 space-y-2 shadow-xl">
            <div className="flex flex-wrap gap-2 pb-2 border-b border-[#B9D9CC]">
              {APP_LINKS.map((item) => {
                const active =
                  item.href === "/" ? pathname === "/" : pathname?.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      "px-3 py-2 rounded-control text-xs font-mono uppercase tracking-wider min-h-[44px] inline-flex items-center",
                      active
                        ? "bg-[#344B45] text-[#F5F8F2]"
                        : "bg-[#EDF4EC] text-[#1E2F2A] border border-[#B9D9CC]"
                    )}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </div>
            <div className="pt-1 flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] text-[#52645C]">{clockText}</span>
              {session?.user ? (
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    void signOut({ callbackUrl: "/" });
                  }}
                  className="text-xs font-mono text-[#D97868] min-h-[44px] px-3"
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
                  className="rounded-full bg-[#344B45] text-[#F5F8F2] px-4 py-2 text-xs font-semibold min-h-[44px]"
                >
                  Official / Citizen Sign In
                </button>
              )}
            </div>
          </div>
        ) : null}
      </header>

      <AuthModal open={authModalOpen} onClose={() => setAuthModalOpen(false)} />
    </>
  );
}
