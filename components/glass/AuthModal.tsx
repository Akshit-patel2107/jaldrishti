"use client";

import { AlertCircle, ArrowRight, Loader2, Lock, Mail, User, UserPlus, X } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { JaldrishtiBrandLockup } from "@/components/brand/JaldrishtiEmblem";
import { loginSchema, registerSchema } from "@/lib/zod-schemas";

export function AuthModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"LOGIN" | "REGISTER">("LOGIN");
  const [name, setName] = useState("");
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

  async function submitCredentials(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? "Enter a valid email and password.");
      return;
    }

    setSubmitting(true);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
        signal: controller.signal,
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
      const detail =
        err instanceof Error && err.name === "AbortError"
          ? "Sign-in request timed out after 10 seconds."
          : err instanceof Error
            ? err.message
            : "Request failed";
      console.error("[AuthModal] Login request failed:", detail, err);
      setErrorMsg(detail);
    } finally {
      clearTimeout(timer);
      setSubmitting(false);
    }
  }

  async function submitRegister(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    const parsed = registerSchema.safeParse({ name, email, password });
    if (!parsed.success) {
      setErrorMsg(parsed.error.issues[0]?.message ?? "Check your name, email, and password.");
      return;
    }

    setSubmitting(true);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);

    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
        signal: controller.signal,
      });
      const rawText = await res.text();
      let json: { error?: { message?: string }; token?: string } = {};
      try {
        json = JSON.parse(rawText) as typeof json;
      } catch {
        console.error("[AuthModal] Non-JSON register response:", res.status, rawText.slice(0, 300));
        setErrorMsg(`Registration returned HTTP ${res.status}.`);
        return;
      }
      if (!res.ok) {
        console.error("[AuthModal] Registration failed:", res.status, json);
        setErrorMsg(json.error?.message ?? `Registration failed (HTTP ${res.status}).`);
        return;
      }
      if (json.token && typeof window !== "undefined") {
        window.localStorage.setItem("jaldrishti_auth_token", json.token);
      }
      onClose();
      window.location.reload();
    } catch (err) {
      const detail =
        err instanceof Error && err.name === "AbortError"
          ? "Registration timed out after 10 seconds."
          : err instanceof Error
            ? err.message
            : "Request failed";
      console.error("[AuthModal] Register request failed:", detail, err);
      setErrorMsg(detail);
    } finally {
      clearTimeout(timer);
      setSubmitting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Operator and Citizen Authentication"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E2F2A]/65 backdrop-blur-sm p-4"
    >
      <div className="w-full max-w-md bg-[#FFFFFF] rounded-panel p-6 border border-[#B9D9CC] shadow-2xl space-y-5 relative text-[#1E2F2A]">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sign-in dialog"
          className="absolute top-4 right-4 min-w-[36px] min-h-[36px] rounded-full border border-[#B9D9CC] flex items-center justify-center text-[#52645C] hover:text-[#1E2F2A]"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="space-y-2 pr-8">
          <JaldrishtiBrandLockup tone="dark" size={32} compact />
          <h2 className="font-serif text-2xl font-semibold text-[#294C40]">
            {tab === "LOGIN" ? "Sign In to JALDRISHTI" : "Register Citizen Account"}
          </h2>
          <p className="text-xs text-[#52645C]">
            Database-verified authentication with RBAC permissions across planning, validation, and MRV.
          </p>
        </div>

        <div role="tablist" aria-label="Authentication mode" className="grid grid-cols-2 rounded-control bg-[#EDF4EC] border border-[#B9D9CC] p-1 gap-1">
          {(["LOGIN", "REGISTER"] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => {
                setTab(t);
                setErrorMsg(null);
              }}
              className={`min-h-[36px] rounded-control font-mono text-xs transition-colors ${
                tab === t
                  ? "bg-[#294C40] text-[#F4EBD8] font-semibold"
                  : "text-[#52645C] hover:text-[#1E2F2A]"
              }`}
            >
              {t === "LOGIN" ? "Sign In" : "Register Citizen"}
            </button>
          ))}
        </div>

        {errorMsg ? (
          <div
            role="alert"
            className="rounded-control border border-[#D97868]/60 bg-[#D97868]/10 p-3 flex items-start gap-2 text-xs text-[#9B3D2F]"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        ) : null}

        <form onSubmit={tab === "LOGIN" ? submitCredentials : submitRegister} className="space-y-3">
          {tab === "REGISTER" ? (
            <div>
              <label htmlFor="modal-name" className="block font-mono text-[11px] uppercase text-[#52645C] mb-1">
                Full Name
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-[#52645C] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="modal-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Meenakshi Sundaram"
                  className="w-full min-h-[42px] rounded-control bg-[#EDF4EC] border border-[#B9D9CC] pl-9 pr-3 text-sm text-[#1E2F2A]"
                />
              </div>
            </div>
          ) : null}

          <div>
            <label htmlFor="modal-email" className="block font-mono text-[11px] uppercase text-[#52645C] mb-1">
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#52645C] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="modal-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="operator@agency.gov.in"
                className="w-full min-h-[42px] rounded-control bg-[#EDF4EC] border border-[#B9D9CC] pl-9 pr-3 text-sm text-[#1E2F2A]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="modal-password" className="block font-mono text-[11px] uppercase text-[#52645C] mb-1">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#52645C] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="modal-password"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="w-full min-h-[42px] rounded-control bg-[#EDF4EC] border border-[#B9D9CC] pl-9 pr-3 text-sm text-[#1E2F2A]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-control bg-[#294C40] text-[#F4EBD8] font-semibold text-sm hover:bg-[#398B78] transition-colors disabled:opacity-55"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>{tab === "LOGIN" ? "Signing in..." : "Registering..."}</span>
              </>
            ) : tab === "LOGIN" ? (
              <>
                <span>Sign In</span>
                <ArrowRight className="w-4 h-4" />
              </>
            ) : (
              <>
                <UserPlus className="w-4 h-4" />
                <span>Create Citizen Account</span>
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
