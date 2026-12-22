"use client";

import { Activity, Save, Shield, UserPlus } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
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
  const [auditLogs, setAuditLogs] = useState<Array<{ id: string; action: string; entityType: string; createdAt: string; user: { email: string } | null }>>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [probing, setProbing] = useState(false);

  // Create user state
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
      if (rRes.status === 401 || aRes.status === 401) {
        setErrorMsg("Sign in as an authenticated operator (ADMIN for edits) to view Settings.");
        return;
      }
      if (rRes.ok) {
        const j = (await rRes.json()) as { rates: UnitRateRow[] };
        setRates(j.rates ?? []);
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
      setErrorMsg("Failed to load settings data.");
    }
  }, []);

  useEffect(() => {
    void loadAll(false);
  }, [loadAll]);

  async function handleSaveRate(rate: UnitRateRow) {
    setErrorMsg(null);
    const res = await fetch("/api/settings/rates", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(rate),
    });
    if (!res.ok) {
      const j = (await res.json()) as { error?: { message?: string } };
      setErrorMsg(j.error?.message ?? "Failed to update rate (ADMIN role required).");
      return;
    }
    await loadAll(false);
  }

  async function handleSaveAssumption(item: AssumptionRow) {
    setErrorMsg(null);
    const res = await fetch("/api/settings/assumptions", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(item),
    });
    if (!res.ok) {
      const j = (await res.json()) as { error?: { message?: string } };
      setErrorMsg(j.error?.message ?? "Failed to update assumption (ADMIN role required).");
      return;
    }
    await loadAll(false);
  }

  async function handleCreateUser(e: FormEvent) {
    e.preventDefault();
    setUserNotice(null);
    setErrorMsg(null);
    const res = await fetch("/api/settings/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: newEmail,
        name: newName,
        password: newPassword,
        role: newRole,
      }),
    });
    const j = (await res.json()) as { error?: { message?: string }; user?: { email: string; role: string } };
    if (!res.ok) {
      setErrorMsg(j.error?.message ?? "Failed to create user.");
      return;
    }
    setUserNotice(`Created ${j.user?.email} (${j.user?.role})`);
    setNewEmail("");
    setNewName("");
    setNewPassword("");
  }

  return (
    <div className="space-y-8">
      <div>
        <span className="font-mono text-xs uppercase tracking-[0.2em] text-aqua">
          06 // GOVERNANCE, RATES & PROVENANCE
        </span>
        <h1 className="font-display text-5xl uppercase leading-none mt-1">
          Settings & Transparency Registry
        </h1>
        <p className="text-sm text-inkMuted mt-2 max-w-2xl">
          All restoration cost unit rates and hydrological planning assumptions are explicitly cited,
          versioned, and audited here. Zero hidden parameters.
        </p>
      </div>

      {errorMsg ? <ErrorState message={errorMsg} onRetry={() => void loadAll(false)} /> : null}

      {/* Unit Rates */}
      <GlassCard variant="dark" className="space-y-4">
        <h2 className="text-xl font-semibold">Schedule of Unit Rates (SOR)</h2>
        <div className="space-y-3">
          {rates.map((r, idx) => (
            <div
              key={r.id}
              className="rounded-control bg-abyss/60 border border-white/10 p-4 grid grid-cols-1 lg:grid-cols-12 gap-3 items-center"
            >
              <div className="lg:col-span-4">
                <p className="font-mono text-xs text-aqua">{r.code}</p>
                <p className="text-sm font-semibold">{r.label}</p>
                <p className="text-[11px] text-inkMuted mt-0.5">{r.sourceCitation}</p>
              </div>
              <div className="lg:col-span-3">
                <label className="block font-mono text-[10px] text-inkMuted mb-1">
                  Rate ({r.unit})
                </label>
                <input
                  type="number"
                  value={r.rateInr}
                  onChange={(e) => {
                    const next = [...rates];
                    next[idx] = { ...r, rateInr: Number(e.target.value) };
                    setRates(next);
                  }}
                  className="w-full min-h-[40px] rounded-control bg-abyss border border-white/15 px-3 font-mono text-sm"
                />
              </div>
              <div className="lg:col-span-3 font-mono text-xs text-inkMuted">
                <span>Effective: {r.effectiveFrom.slice(0, 10)}</span>
                <span className="block text-inkLight">{formatInr(r.rateInr)}</span>
              </div>
              <div className="lg:col-span-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => void handleSaveRate(r)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-control bg-panel border border-cyanEnergy/40 px-3 text-xs font-mono text-cyanEnergy hover:bg-teal"
                >
                  <Save className="w-3.5 h-3.5" /> Save
                </button>
              </div>
            </div>
          ))}
        </div>
      </GlassCard>

      {/* Planning Assumptions */}
      <GlassCard variant="dark" className="space-y-4">
        <h2 className="text-xl font-semibold">Hydrological Planning Assumptions</h2>
        <div className="space-y-3">
          {assumptions.map((a, idx) => (
            <div
              key={a.id}
              className="rounded-control bg-abyss/60 border border-white/10 p-4 grid grid-cols-1 lg:grid-cols-12 gap-3 items-center"
            >
              <div className="lg:col-span-5">
                <p className="font-mono text-xs text-rechargeLime">{a.key}</p>
                <p className="text-xs text-inkMuted mt-0.5">{a.sourceNote}</p>
              </div>
              <div className="lg:col-span-3">
                <label className="block font-mono text-[10px] text-inkMuted mb-1">
                  Value ({a.unit})
                </label>
                <input
                  type="number"
                  step="any"
                  value={a.valueNumeric}
                  onChange={(e) => {
                    const next = [...assumptions];
                    next[idx] = { ...a, valueNumeric: Number(e.target.value) };
                    setAssumptions(next);
                  }}
                  className="w-full min-h-[40px] rounded-control bg-abyss border border-white/15 px-3 font-mono text-sm"
                />
              </div>
              <div className="lg:col-span-2 font-mono text-xs text-inkMuted">
                {a.effectiveFrom.slice(0, 10)}
              </div>
              <div className="lg:col-span-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => void handleSaveAssumption(a)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-control bg-panel border border-cyanEnergy/40 px-3 text-xs font-mono text-cyanEnergy hover:bg-teal"
                >
                  <Save className="w-3.5 h-3.5" /> Save
                </button>
              </div>
            </div>
          ))}
        </div>
      </GlassCard>

      {/* External Provider Status + User Management */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <GlassCard variant="dark" className="lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <Activity className="w-5 h-5 text-cyanEnergy" />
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
              className="min-h-[38px] rounded-control border border-white/20 px-3 font-mono text-xs text-aqua hover:border-cyanEnergy"
            >
              {probing ? "Probing..." : "Run Live Probe"}
            </button>
          </div>
          <div className="space-y-2 text-xs font-mono">
            {providers.map((p) => (
              <div
                key={p.id}
                className="rounded-control bg-abyss/60 border border-white/10 p-3 flex items-center justify-between gap-2"
              >
                <div>
                  <p className="text-inkLight font-semibold">{p.name}</p>
                  <p className="text-inkMuted text-[11px]">
                    Last cache:{" "}
                    {p.lastCache
                      ? `${p.lastCache.fetchedAt.slice(0, 16)} (HTTP ${p.lastCache.statusCode})`
                      : "None yet"}
                  </p>
                </div>
                {p.liveProbe ? (
                  <span className={p.liveProbe.ok ? "text-success" : "text-critical"}>
                    {p.liveProbe.ok
                      ? `HTTP ${p.liveProbe.statusCode} (${p.liveProbe.latencyMs}ms)`
                      : "UNREACHABLE"}
                  </span>
                ) : null}
              </div>
            ))}
          </div>
        </GlassCard>

        <GlassCard variant="dark" className="lg:col-span-6 space-y-4">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-rechargeLime" />
            Create RBAC Operator (ADMIN)
          </h2>
          {userNotice ? <p className="text-xs font-mono text-success">{userNotice}</p> : null}
          <form onSubmit={handleCreateUser} className="space-y-3">
            <input
              type="email"
              required
              placeholder="operator@agency.gov.in"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 text-sm"
            />
            <input
              required
              placeholder="Full Name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 text-sm"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="password"
                required
                minLength={10}
                placeholder="Password (min 10 chars)"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 text-sm"
              />
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value)}
                className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 text-sm"
              >
                {["GOVT_PLANNER", "CSR_FUNDER", "FIELD_VALIDATOR", "VIEWER", "ADMIN"].map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              className="min-h-[44px] w-full rounded-control bg-rechargeLime text-darkText font-semibold text-xs uppercase"
            >
              Create Account
            </button>
          </form>

          <div className="pt-3 border-t border-white/10">
            <h3 className="font-mono text-xs uppercase text-aqua mb-2 flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5" /> Recent Audit Log
            </h3>
            <div className="max-h-40 overflow-y-auto space-y-1.5 text-[11px] font-mono">
              {auditLogs.map((l) => (
                <p key={l.id} className="text-inkMuted">
                  {l.createdAt.slice(0, 16)} • <span className="text-inkLight">{l.action}</span> •{" "}
                  {l.entityType} ({l.user?.email ?? "system"})
                </p>
              ))}
            </div>
          </div>
        </GlassCard>
      </div>
    </div>
  );
}
