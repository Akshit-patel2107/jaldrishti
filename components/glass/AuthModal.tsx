"use client";

import { AlertCircle, ArrowRight, Lock, Mail, Phone, ShieldCheck, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { loginSchema } from "@/lib/zod-schemas";

const QUICK_OPERATORS = [
  { label: "Admin Operator", email: "admin@jaldrishti.in", role: "ADMIN" },
  { label: "Govt Planner", email: "planner@jaldrishti.in", role: "GOVT_PLANNER" },
  { label: "CSR Funder", email: "csr@jaldrishti.in", role: "CSR_FUNDER" },
  { label: "Field Validator", email: "validator@jaldrishti.in", role: "FIELD_VALIDATOR" },
] as const;

export function AuthModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"PASSWORD" | "OTP">("PASSWORD");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  // Phone + Demo OTP state
  const [phone, setPhone] = useState("+919000000007");
  const [otpCode, setOtpCode] = useState("");
  const [demoOtpHint, setDemoOtpHint] = useState<string | null>(null);
  const [otpRequested, setOtpRequested] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  async function submitCredentials(targetEmail: string, targetPassword: string) {
    setErrorMsg(null);
    const parsed = loginSchema.safeParse({ email: targetEmail, password: targetPassword });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? "Enter a valid email and password.");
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
      let json: { error?: { message?: string }; token?: string } = {};
      try {
        json = JSON.parse(rawText) as typeof json;
      } catch {
        console.error("[AuthModal] Non-JSON response:", res.status, rawText.slice(0, 300));
        setErrorMsg(`Auth endpoint returned HTTP ${res.status}.`);
        return;
      }
      if (!res.ok) {
        console.error("[AuthModal] Auth failed:", res.status, json);
        setErrorMsg(json.error?.message ?? `Authentication failed (HTTP ${res.status}).`);
        return;
      }
      if (json.token && typeof window !== "undefined") {
        window.localStorage.setItem("jaldrishti_auth_token", json.token);
      }
      onClose();
      window.location.reload();
    } catch (err) {
      console.error("[AuthModal] Login request failed:", err);
      setErrorMsg(
        `Network error while signing in: ${err instanceof Error ? err.message : "Request failed"}`
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleQuickAccess(role: (typeof QUICK_OPERATORS)[number]["role"]) {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/quick-login", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });
      const rawText = await res.text();
      let json: { error?: { message?: string }; token?: string } = {};
      try {
        json = JSON.parse(rawText) as typeof json;
      } catch {
        console.error("[AuthModal] Quick-login non-JSON:", res.status, rawText.slice(0, 300));
        setErrorMsg(`Quick access returned HTTP ${res.status}.`);
        return;
      }
      if (!res.ok) {
        console.error("[AuthModal] Quick-login failed:", res.status, json);
        setErrorMsg(json.error?.message ?? `Quick access failed (HTTP ${res.status}).`);
        return;
      }
      if (json.token && typeof window !== "undefined") {
        window.localStorage.setItem("jaldrishti_auth_token", json.token);
      }
      onClose();
      window.location.reload();
    } catch (err) {
      console.error("[AuthModal] Quick-login network error:", err);
      setErrorMsg(
        `Network error during quick sign-in: ${err instanceof Error ? err.message : "Request failed"}`
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRequestOtp() {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/otp/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone }),
      });
      const j = (await res.json()) as {
        demoOtp?: string;
        isDemo?: boolean;
        error?: { message?: string };
      };
      if (!res.ok) {
        setErrorMsg(j.error?.message ?? "Failed to request OTP.");
        return;
      }
      setOtpRequested(true);
      if (j.demoOtp) {
        setDemoOtpHint(j.demoOtp);
        setOtpCode(j.demoOtp);
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleVerifyOtp(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, code: otpCode }),
      });
      const j = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) {
        setErrorMsg(j.error?.message ?? "OTP verification failed.");
        return;
      }
      onClose();
      window.location.reload();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
    >
      <div className="w-full max-w-md glass-dark rounded-panel p-6 sm:p-8 relative border border-white/20">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sign in dialog"
          className="absolute top-4 right-4 min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-inkMuted hover:text-inkLight hover:bg-white/10"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-widest text-aqua mb-2">
          <ShieldCheck className="w-4 h-4 text-rechargeLime" />
          <span>JALDRISHTI // OPERATOR AUTH</span>
        </div>

        <h2 id="auth-modal-title" className="font-display text-4xl uppercase leading-none mb-3">
          Sign In
        </h2>

        <div className="flex rounded-full bg-abyss/80 p-1 mb-4 font-mono text-xs">
          {(["PASSWORD", "OTP"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => {
                setTab(t);
                setErrorMsg(null);
              }}
              className={`flex-1 py-1.5 rounded-full transition-colors ${
                tab === t ? "bg-rechargeLime text-darkText font-bold" : "text-inkMuted"
              }`}
            >
              {t === "PASSWORD" ? "Credentials" : "Phone + Demo OTP"}
            </button>
          ))}
        </div>

        {errorMsg ? (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2 rounded-control border border-critical/40 bg-critical/10 px-3 py-2.5 text-xs text-inkLight"
          >
            <AlertCircle className="w-4 h-4 text-critical shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        ) : null}

        {tab === "PASSWORD" ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submitCredentials(email, password);
            }}
            className="space-y-3"
            noValidate
          >
            <div className="relative">
              <Mail className="w-4 h-4 text-inkMuted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                aria-label="Email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@jaldrishti.in"
                className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 pl-9 pr-3 text-sm text-inkLight"
              />
            </div>

            <div className="relative">
              <Lock className="w-4 h-4 text-inkMuted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                aria-label="Password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 pl-9 pr-3 text-sm text-inkLight"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-control bg-rechargeLime text-darkText font-semibold text-xs uppercase tracking-wider hover:bg-limeDeep disabled:opacity-60"
            >
              {submitting ? "Signing in..." : "Sign In"}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-3">
            <div className="flex items-center justify-between font-mono text-[10px] text-amber">
              <span>MOBILE AUTHENTICATION</span>
              <span className="rounded-full bg-amber/15 border border-amber/35 px-2 py-0.5">
                DEMO OTP ENABLED
              </span>
            </div>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Phone className="w-4 h-4 text-inkMuted absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  aria-label="Mobile Number"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+919876543210"
                  className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 pl-9 pr-3 font-mono text-xs"
                />
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleRequestOtp()}
                className="min-h-[44px] rounded-control border border-cyanEnergy/45 bg-panel px-3 font-mono text-xs text-cyanEnergy"
              >
                Send OTP
              </button>
            </div>

            {otpRequested ? (
              <>
                {demoOtpHint ? (
                  <p className="font-mono text-[11px] text-rechargeLime">
                    DEMO OTP Code: <strong>{demoOtpHint}</strong> (server-verified)
                  </p>
                ) : null}
                <input
                  aria-label="6-digit OTP Code"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="Enter 6-digit OTP"
                  maxLength={6}
                  className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 font-mono text-sm"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[44px] rounded-control bg-rechargeLime text-darkText font-semibold text-xs uppercase"
                >
                  Verify & Sign In
                </button>
              </>
            ) : null}
          </form>
        )}

        <div className="mt-5 pt-4 border-t border-white/10">
          <p className="font-mono text-[10px] uppercase tracking-widest text-aqua mb-2.5">
            Local Seeded Operator Quick Sign-In
          </p>
          <div className="grid grid-cols-2 gap-2">
            {QUICK_OPERATORS.map((op) => (
              <button
                key={op.email}
                type="button"
                disabled={submitting}
                onClick={() => {
                  setEmail(op.email);
                  void handleQuickAccess(op.role);
                }}
                className="min-h-[40px] rounded-control border border-white/15 bg-panel/70 px-2.5 py-1.5 text-left hover:border-cyanEnergy transition-colors disabled:opacity-50"
              >
                <span className="block text-xs font-semibold text-inkLight">{op.label}</span>
                <span className="block font-mono text-[10px] text-aqua">{op.role}</span>
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              onClose();
              router.push("/login");
            }}
            className="mt-3 w-full text-center font-mono text-[11px] text-inkMuted hover:text-inkLight"
          >
            Open Full /login Page →
          </button>
        </div>
      </div>
    </div>
  );
}
