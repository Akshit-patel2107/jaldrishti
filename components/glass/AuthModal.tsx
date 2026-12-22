"use client";

import { AlertCircle, ArrowRight, Lock, Mail, ShieldCheck, X } from "lucide-react";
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
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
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
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const json = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) {
        setErrorMsg(json.error?.message ?? "Authentication failed.");
        return;
      }
      onClose();
      window.location.reload();
    } catch {
      setErrorMsg("Network error while signing in.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void submitCredentials(email, password);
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

        <h2 id="auth-modal-title" className="font-display text-4xl uppercase leading-none mb-2">
          Sign In
        </h2>
        <p className="text-xs text-inkMuted mb-5">
          Authenticate with RBAC credentials or select a seeded local operator role.
        </p>

        {errorMsg ? (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2 rounded-control border border-critical/40 bg-critical/10 px-3 py-2.5 text-xs text-inkLight"
          >
            <AlertCircle className="w-4 h-4 text-critical shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="space-y-3" noValidate>
          <div>
            <label htmlFor="modal-email" className="block font-mono text-[11px] text-inkMuted mb-1">
              Email
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-inkMuted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="modal-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@jaldrishti.in"
                className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 pl-9 pr-3 text-sm text-inkLight"
              />
            </div>
          </div>

          <div>
            <label htmlFor="modal-pass" className="block font-mono text-[11px] text-inkMuted mb-1">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-inkMuted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="modal-pass"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 pl-9 pr-3 text-sm text-inkLight"
              />
            </div>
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
                  setPassword("Jaldrishti@2026");
                  void submitCredentials(op.email, "Jaldrishti@2026");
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
