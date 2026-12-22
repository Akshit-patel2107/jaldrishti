"use client";

import { Activity, Lock, Save, Shield, UserPlus } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AuthModal } from "@/components/glass/AuthModal";
import { GlassCard } from "@/components/glass/GlassCard";
import { ErrorState } from "@/components/states/ErrorState";
import { formatInr } from "@/lib/utils";

interface UnitRateRow {
  id: string;
  code: string;
  label: string;
  unit: string;
  rateInr: number;
  state: string | null;
  effectiveFrom: string;
  sourceCitation: string;
  isActive: boolean;
}

interface AssumptionRow {
  id: string;
  key: string;
  valueNumeric: number;
  unit: string;
  sourceNote: string;
  effectiveFrom: string;
}

interface ProviderRow {
  id: string;
  name: string;
  lastCache: { fetchedAt: string; statusCode: number; errorText: string | null } | null;
  liveProbe: { ok: boolean; statusCode: number | null; latencyMs: number } | null;
}

export default function SettingsPage() {
  const [rates, setRates] = useState<UnitRateRow[]>([]);
  const [assumptions, setAssumptions] = useState<AssumptionRow[]>([]);
  const [providers, setProviders] = useState<ProviderRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<
    Array<{
      id: string;
      action: string;
      entityType: string;
      createdAt: string;
      user: { email: string } | null;
    }>
  >([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [dbConnected, setDbConnected] = useState(true);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [probing, setProbing] = useState(false);

  const [newEmail, setNewEmail] = useState("");
  const [newName, setNewName] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState("GOVT_PLANNER");
  const [userNotice, setUserNotice] = useState<string | null>(null);

  const loadAll = useCallback(async (probe = false) => {
    setErrorMsg(null);
    try {
      const [rRes, aRes, pRes, auRes] = await Promise.all([
        fetch("/api/settings/rates", { cache: "no-store" }),
        fetch("/api/settings/assumptions", { cache: "no-store" }),
        fetch(`/api/settings/providers${probe ? "?probe=1" : ""}`, { cache: "no-store" }),
        fetch("/api/audit?limit=20", { cache: "no-store" }),
      ]);

      if (rRes.ok) {
        const j = (await rRes.json()) as {
          rates: UnitRateRow[];
          isAdmin?: boolean;
          dbConnected?: boolean;
        };
        setRates(j.rates ?? []);
        setIsAdmin(Boolean(j.isAdmin));
        setDbConnected(j.dbConnected ?? true);
      }
      if (aRes.ok) {
        const j = (await aRes.json()) as { assumptions: AssumptionRow[] };
        setAssumptions(j.assumptions ?? []);
      }
      if (pRes.ok) {
        const j = (await pRes.json()) as { providers: ProviderRow[] };
        setProviders(j.providers ?? []);
      }
      if (auRes.ok) {
        const j = (await auRes.json()) as { logs: typeof auditLogs };
        setAuditLogs(j.logs ?? []);
      }
    } catch {
      setErrorMsg("Unable to reach settings API.");
    }
  }, []);

  useEffect(() => {
    void loadAll(false);
  }, [loadAll]);

  async function handleSaveRate(rate: UnitRateRow) {
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const res = await fetch("/api/settings/rates", {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(rate),
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
        setErrorMsg(j.error?.message ?? "Failed to update rate (ADMIN role required).");
        return;
      }
      setNoticeMsg(`Updated unit rate ${rate.code}.`);
      await loadAll(false);
    } catch {
      setErrorMsg("Network error updating unit rate.");
    }
  }

  async function handleSaveAssumption(item: AssumptionRow) {
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const res = await fetch("/api/settings/assumptions", {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item),
      });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
        setErrorMsg(j.error?.message ?? "Failed to update assumption (ADMIN role required).");
        return;
      }
      setNoticeMsg(`Updated planning assumption ${item.key}.`);
      await loadAll(false);
    } catch {
      setErrorMsg("Network error updating planning assumption.");
    }
  }

  async function handleCreateUser(e: FormEvent) {
    e.preventDefault();
    setUserNotice(null);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/settings/users", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: newEmail,
          name: newName,
          password: newPassword,
          role: newRole,
        }),
      });
      const j = (await res.json().catch(() => ({}))) as {
        error?: { message?: string };
        user?: { email: string; role: string };
      };
      if (!res.ok) {
        setErrorMsg(j.error?.message ?? "Failed to create user.");
        return;
      }
      setUserNotice(`Created ${j.user?.email} (${j.user?.role})`);
      setNewEmail("");
      setNewName("");
      setNewPassword("");
    } catch {
      setErrorMsg("Network error creating operator account.");
    }
  }

  return (
    <div className="space-y-8 min-w-0">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <span className="font-mono text-xs uppercase tracking-[0.2em] text-aqua">
            06 // GOVERNANCE, RATES & PROVENANCE
          </span>
          <h1 className="font-display text-5xl uppercase leading-none mt-1">
            Settings & Transparency Registry
          </h1>
          <p className="text-sm text-inkMuted mt-2 max-w-2xl">
            All restoration cost unit rates and hydrological planning assumptions are explicitly
            cited, versioned, and audited here. Zero hidden parameters.
          </p>
        </div>

        {!isAdmin ? (
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            className="min-h-[44px] inline-flex items-center gap-2 rounded-full border border-cyanEnergy/40 bg-panel/80 px-4 py-2 font-mono text-xs text-cyanEnergy hover:border-rechargeLime transition-colors shrink-0"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Read-Only • Sign in as Admin to Edit</span>
          </button>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-rechargeLime/40 bg-rechargeLime/15 px-3.5 py-1.5 font-mono text-xs text-rechargeLime">
            ADMIN EDIT MODE ACTIVE
          </span>
        )}
      </div>

      {!dbConnected ? (
        <div className="glass-dark rounded-card p-4 border border-cyanEnergy/35 font-mono text-xs text-aqua">
          Displaying documented FY 2025-26 baseline Schedule of Rates & Planning Assumptions.
          Connect PostgreSQL in .env to persist custom edits.
        </div>
      ) : null}

      {noticeMsg ? (
        <div className="glass-dark rounded-card p-4 border border-rechargeLime/40 font-mono text-xs text-rechargeLime">
          {noticeMsg}
        </div>
      ) : null}

      {errorMsg ? <ErrorState message={errorMsg} onRetry={() => void loadAll(false)} /> : null}

      {/* Unit Rates */}
      <GlassCard variant="dark" className="space-y-4 min-w-0">
        <h2 className="text-xl font-semibold">Schedule of Unit Rates (SOR)</h2>
        <div className="space-y-3">
          {rates.map((r, idx) => (
            <div
              key={r.id}
              className="rounded-control bg-abyss/60 border border-white/10 p-4 grid grid-cols-1 lg:grid-cols-12 gap-3 items-center"
            >
              <div className="lg:col-span-5 min-w-0">
                <p className="font-mono text-xs text-aqua break-words">{r.code}</p>
                <p className="text-sm font-semibold break-words">{r.label}</p>
                <p className="text-[11px] text-inkMuted mt-0.5 break-words">{r.sourceCitation}</p>
              </div>
              <div className="lg:col-span-3 min-w-0">
                <label htmlFor={`rate-${r.id}`} className="block font-mono text-[10px] text-inkMuted mb-1">
                  Rate ({r.unit})
                </label>
                <input
                  id={`rate-${r.id}`}
                  type="number"
                  disabled={!isAdmin}
                  value={r.rateInr}
                  onChange={(e) => {
                    const next = [...rates];
                    next[idx] = { ...r, rateInr: Number(e.target.value) };
                    setRates(next);
                  }}
                  className="w-full min-h-[40px] rounded-control bg-abyss border border-white/15 px-3 font-mono text-sm disabled:opacity-70"
                />
              </div>
              <div className="lg:col-span-2 font-mono text-xs text-inkMuted min-w-0">
                <span className="block">Eff: {r.effectiveFrom.slice(0, 10)}</span>
                <span className="block text-inkLight tabular-metrics">{formatInr(r.rateInr)}</span>
              </div>
              <div className="lg:col-span-2 flex lg:justify-end">
                <button
                  type="button"
                  disabled={!isAdmin}
                  onClick={() => void handleSaveRate(r)}
                  className="min-h-[40px] w-full lg:w-auto inline-flex items-center justify-center gap-1.5 rounded-control bg-panel border border-cyanEnergy/40 px-4 text-xs font-mono text-cyanEnergy hover:bg-teal disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Save className="w-3.5 h-3.5" /> Save
                </button>
              </div>
            </div>
          ))}
        </div>
      </GlassCard>

      {/* Planning Assumptions */}
      <GlassCard variant="dark" className="space-y-4 min-w-0">
        <h2 className="text-xl font-semibold">Hydrological Planning Assumptions</h2>
        <div className="space-y-3">
          {assumptions.map((a, idx) => (
            <div
              key={a.id}
              className="rounded-control bg-abyss/60 border border-white/10 p-4 grid grid-cols-1 lg:grid-cols-12 gap-3 items-center"
            >
              <div className="lg:col-span-5 min-w-0">
                <p className="font-mono text-xs text-rechargeLime break-words">{a.key}</p>
                <p className="text-xs text-inkMuted mt-0.5 break-words">{a.sourceNote}</p>
              </div>
              <div className="lg:col-span-3 min-w-0">
                <label htmlFor={`assump-${a.id}`} className="block font-mono text-[10px] text-inkMuted mb-1">
                  Value ({a.unit})
                </label>
                <input
                  id={`assump-${a.id}`}
                  type="number"
                  step="any"
                  disabled={!isAdmin}
                  value={a.valueNumeric}
                  onChange={(e) => {
                    const next = [...assumptions];
                    next[idx] = { ...a, valueNumeric: Number(e.target.value) };
                    setAssumptions(next);
                  }}
                  className="w-full min-h-[40px] rounded-control bg-abyss border border-white/15 px-3 font-mono text-sm disabled:opacity-70"
                />
              </div>
              <div className="lg:col-span-2 font-mono text-xs text-inkMuted">
                {a.effectiveFrom.slice(0, 10)}
              </div>
              <div className="lg:col-span-2 flex lg:justify-end">
                <button
                  type="button"
                  disabled={!isAdmin}
                  onClick={() => void handleSaveAssumption(a)}
                  className="min-h-[40px] w-full lg:w-auto inline-flex items-center justify-center gap-1.5 rounded-control bg-panel border border-cyanEnergy/40 px-4 text-xs font-mono text-cyanEnergy hover:bg-teal disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Save className="w-3.5 h-3.5" /> Save
                </button>
              </div>
            </div>
          ))}
        </div>
      </GlassCard>

      {/* Equal-Height Aligned 2-Column Grid for Providers & RBAC Operator Creation */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <GlassCard variant="dark" className="h-full min-w-0 flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold flex items-center gap-2">
                <Activity className="w-5 h-5 text-cyanEnergy shrink-0" />
                External Data Providers
              </h2>
              <button
                type="button"
                disabled={probing}
                onClick={async () => {
                  setProbing(true);
                  await loadAll(true);
                  setProbing(false);
                }}
                className="min-h-[38px] rounded-control border border-white/20 px-3 font-mono text-xs text-aqua hover:border-cyanEnergy shrink-0"
              >
                {probing ? "Probing..." : "Run Live Probe"}
              </button>
            </div>
            <div className="space-y-2.5 text-xs font-mono">
              {providers.map((p) => (
                <div
                  key={p.id}
                  className="rounded-control bg-abyss/60 border border-white/10 p-3 flex flex-wrap items-center justify-between gap-2 min-w-0"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-inkLight font-semibold truncate">{p.name}</p>
                    <p className="text-inkMuted text-[11px] truncate">
                      Last cache:{" "}
                      {p.lastCache
                        ? `${p.lastCache.fetchedAt.slice(0, 16)} (HTTP ${p.lastCache.statusCode})`
                        : "Ready for first scan"}
                    </p>
                  </div>
                  {p.liveProbe ? (
                    <span
                      className={`shrink-0 ${p.liveProbe.ok ? "text-success" : "text-critical"}`}
                    >
                      {p.liveProbe.ok
                        ? `HTTP ${p.liveProbe.statusCode} (${p.liveProbe.latencyMs}ms)`
                        : "UNREACHABLE"}
                    </span>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        </GlassCard>

        <GlassCard variant="dark" className="h-full min-w-0 flex flex-col justify-between space-y-4">
          <div className="space-y-4">
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <UserPlus className="w-5 h-5 text-rechargeLime shrink-0" />
              Create RBAC Operator (ADMIN)
            </h2>
            {userNotice ? <p className="text-xs font-mono text-success">{userNotice}</p> : null}
            <form onSubmit={handleCreateUser} className="space-y-3">
              <input
                type="email"
                required
                disabled={!isAdmin}
                placeholder="operator@agency.gov.in"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 text-sm disabled:opacity-60"
              />
              <input
                required
                disabled={!isAdmin}
                placeholder="Full Name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 text-sm disabled:opacity-60"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="password"
                  required
                  minLength={10}
                  disabled={!isAdmin}
                  placeholder="Password (min 10 chars)"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 text-sm disabled:opacity-60"
                />
                <select
                  aria-label="Operator Role"
                  disabled={!isAdmin}
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value)}
                  className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 text-sm disabled:opacity-60"
                >
                  {["GOVT_PLANNER", "CSR_FUNDER", "FIELD_VALIDATOR", "VIEWER", "ADMIN"].map(
                    (r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    )
                  )}
                </select>
              </div>
              <button
                type="submit"
                disabled={!isAdmin}
                className="min-h-[44px] w-full rounded-control bg-rechargeLime text-darkText font-semibold text-xs uppercase hover:bg-limeDeep disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {isAdmin ? "Create Account" : "Sign In as ADMIN to Create Operators"}
              </button>
            </form>
          </div>

          <div className="pt-4 border-t border-white/10">
            <h3 className="font-mono text-xs uppercase text-aqua mb-2 flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5" /> Recent Audit Log
            </h3>
            {auditLogs.length === 0 ? (
              <p className="text-xs font-mono text-inkMuted">
                {isAdmin ? "No audit events recorded yet." : "Audit trail visible to ADMIN sessions."}
              </p>
            ) : (
              <div className="max-h-36 overflow-y-auto space-y-1.5 text-[11px] font-mono">
                {auditLogs.map((l) => (
                  <p key={l.id} className="text-inkMuted break-words">
                    {l.createdAt.slice(0, 16)} • <span className="text-inkLight">{l.action}</span>{" "}
                    • {l.entityType} ({l.user?.email ?? "system"})
                  </p>
                ))}
              </div>
            )}
          </div>
        </GlassCard>
      </div>

      <AuthModal open={authModalOpen} onClose={() => setAuthModalOpen(false)} />
    </div>
  );
}
