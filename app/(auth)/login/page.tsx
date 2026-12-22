"use client";

import { Lock, Mail, ShieldCheck, ArrowRight, AlertCircle } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { loginSchema } from "@/lib/zod-schemas";

const QUICK_OPERATORS = [
  { label: "Admin Operator", email: "admin@jaldrishti.in", role: "ADMIN" },
  { label: "Govt Planner", email: "planner@jaldrishti.in", role: "GOVT_PLANNER" },
  { label: "CSR Funder", email: "csr@jaldrishti.in", role: "CSR_FUNDER" },
  { label: "Field Validator", email: "validator@jaldrishti.in", role: "FIELD_VALIDATOR" },
] as const;

function LoginFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl") ?? "/detection";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function submitCredentials(targetEmail: string, targetPassword: string) {
    setErrorMsg(null);
    const parsed = loginSchema.safeParse({ email: targetEmail, password: targetPassword });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? "Please enter a valid email and password.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const rawText = await res.text();
      let json: { error?: { code?: string; message?: string }; user?: unknown; token?: string } = {};
      try {
        json = JSON.parse(rawText) as typeof json;
      } catch {
        console.error("[/login] Non-JSON auth response:", res.status, rawText.slice(0, 300));
        setErrorMsg(`Auth server returned HTTP ${res.status}. Check server logs.`);
        return;
      }
      if (!res.ok) {
        console.error("[/login] Authentication failed:", res.status, json);
        setErrorMsg(json.error?.message ?? `Authentication failed (HTTP ${res.status}).`);
        return;
      }
      if (json.token && typeof window !== "undefined") {
        window.localStorage.setItem("jaldrishti_auth_token", json.token);
      }
      router.push(callbackUrl);
      router.refresh();
    } catch (err) {
      console.error("[/login] Fetch error:", err);
      setErrorMsg(
        `Network error while signing in: ${err instanceof Error ? err.message : "Request failed"}`
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function submitQuickAccess(op: (typeof QUICK_OPERATORS)[number]) {
    setErrorMsg(null);
    setEmail(op.email);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/quick-login", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: op.role }),
      });
      const rawText = await res.text();
      let json: { error?: { message?: string }; user?: unknown; token?: string } = {};
      try {
        json = JSON.parse(rawText) as typeof json;
      } catch {
        console.error("[/login] Quick-login non-JSON response:", res.status, rawText.slice(0, 300));
        setErrorMsg(`Quick login returned HTTP ${res.status}.`);
        return;
      }
      if (!res.ok) {
        console.error("[/login] Quick access failed:", res.status, json);
        setErrorMsg(json.error?.message ?? `Quick access failed (HTTP ${res.status}).`);
        return;
      }
      if (json.token && typeof window !== "undefined") {
        window.localStorage.setItem("jaldrishti_auth_token", json.token);
      }
      router.push(callbackUrl);
      router.refresh();
    } catch (err) {
      console.error("[/login] Quick access network error:", err);
      setErrorMsg(
        `Network error during quick sign-in: ${err instanceof Error ? err.message : "Request failed"}`
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void submitCredentials(email, password);
  }

  return (
    <main className="min-h-dvh bg-abyss text-inkLight flex items-center justify-center px-4 py-12 relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-40"
        style={{
          background:
            "radial-gradient(circle at 20% 20%, rgba(56,189,248,0.18), transparent 45%), radial-gradient(circle at 80% 75%, rgba(163,230,53,0.14), transparent 50%)",
        }}
      />

      <div className="w-full max-w-md relative z-10 glass-dark rounded-panel p-8">
        <div className="flex items-center justify-between mb-6">
          <Link
            href="/"
            className="font-mono text-xs tracking-[0.2em] uppercase text-aqua hover:text-inkLight transition-colors"
          >
            JALDRISHTI // AUTH
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-panel/80 border border-white/15 px-3 py-1 font-mono text-[11px] text-cyanEnergy">
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            RBAC SECURED
          </span>
        </div>

        <h1 className="font-display text-5xl tracking-wide uppercase leading-none mb-2">
          Operator Sign In
        </h1>
        <p className="text-sm text-inkMuted mb-6">
          Sign in with your district planner, CSR funder, field validator, or administrator
          credentials.
        </p>

        {errorMsg ? (
          <div
            role="alert"
            className="mb-5 flex items-start gap-2.5 rounded-control border border-critical/40 bg-critical/10 px-4 py-3 text-sm text-inkLight"
          >
            <AlertCircle className="w-4 h-4 text-critical shrink-0 mt-0.5" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label htmlFor="email" className="block font-mono text-xs uppercase text-inkMuted mb-1.5">
              Email Address
            </label>
            <div className="relative">
              <Mail
                className="w-4 h-4 text-inkMuted absolute left-3.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@jaldrishti.in"
                className="w-full min-h-[44px] rounded-control bg-abyss/70 border border-white/15 pl-10 pr-4 text-sm text-inkLight placeholder:text-inkMuted/50 focus:border-cyanEnergy focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="password"
              className="block font-mono text-xs uppercase text-inkMuted mb-1.5"
            >
              Password
            </label>
            <div className="relative">
              <Lock
                className="w-4 h-4 text-inkMuted absolute left-3.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full min-h-[44px] rounded-control bg-abyss/70 border border-white/15 pl-10 pr-4 text-sm text-inkLight placeholder:text-inkMuted/50 focus:border-cyanEnergy focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[44px] mt-2 inline-flex items-center justify-center gap-2 rounded-control bg-rechargeLime text-darkText font-semibold text-sm hover:bg-limeDeep transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {submitting ? "Verifying session..." : "Sign In"}
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </form>

        <div className="mt-5 pt-4 border-t border-white/10">
          <p className="font-mono text-[10px] uppercase tracking-widest text-aqua mb-2.5">
            Local Operator Quick Access
          </p>
          <div className="grid grid-cols-2 gap-2">
            {QUICK_OPERATORS.map((op) => (
              <button
                key={op.email}
                type="button"
                disabled={submitting}
                onClick={() => {
                  void submitQuickAccess(op);
                }}
                className="min-h-[44px] rounded-control border border-white/15 bg-panel/70 px-3 py-2 text-left hover:border-cyanEnergy transition-colors disabled:opacity-50"
              >
                <span className="block text-xs font-semibold text-inkLight">{op.label}</span>
                <span className="block font-mono text-[10px] text-aqua">{op.role}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="mt-6 pt-5 border-t border-white/10 flex items-center justify-between text-xs text-inkMuted">
          <Link href="/" className="hover:text-inkLight transition-colors">
            Return to Overview
          </Link>
          <span className="font-mono">httpOnly • SameSite=Lax</span>
        </div>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-dvh bg-abyss text-inkLight flex items-center justify-center">
          <span className="font-mono text-xs text-inkMuted">Loading authentication...</span>
        </main>
      }
    >
      <LoginFormInner />
    </Suspense>
  );
}
