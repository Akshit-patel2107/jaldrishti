"use client";

import { AlertCircle, ArrowRight, Loader2, Lock, Mail, User, UserPlus } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { JaldrishtiBrandLockup } from "@/components/brand/JaldrishtiEmblem";
import { loginSchema, registerSchema } from "@/lib/zod-schemas";

function LoginFormInner() {
  const searchParams = useSearchParams();
  const rawCallback = searchParams.get("callbackUrl") ?? "/detection";
  const callbackUrl = rawCallback.startsWith("/") ? rawCallback : "/detection";

  const [mode, setMode] = useState<"LOGIN" | "REGISTER">("LOGIN");
  const [name, setName] = useState("");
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
      window.location.assign(callbackUrl);
    } catch (err) {
      const detail =
        err instanceof Error && err.name === "AbortError"
          ? "Request timed out after 10 seconds while contacting auth service."
          : err instanceof Error
            ? err.message
            : "Request failed";
      console.error("[/login] Fetch error:", detail, err);
      setErrorMsg(detail);
    } finally {
      clearTimeout(timer);
      setSubmitting(false);
    }
  }

  async function submitRegister() {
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
        console.error("[/login] Non-JSON register response:", res.status, rawText.slice(0, 300));
        setErrorMsg(`Registration endpoint returned HTTP ${res.status}.`);
        return;
      }

      if (!res.ok) {
        console.error("[/login] Registration failed:", res.status, json);
        setErrorMsg(json.error?.message ?? `Registration failed (HTTP ${res.status}).`);
        return;
      }

      if (json.token && typeof window !== "undefined") {
        window.localStorage.setItem("jaldrishti_auth_token", json.token);
      }
      window.location.assign(callbackUrl === "/detection" ? "/citizen" : callbackUrl);
    } catch (err) {
      const detail =
        err instanceof Error && err.name === "AbortError"
          ? "Registration request timed out after 10 seconds."
          : err instanceof Error
            ? err.message
            : "Registration request failed";
      console.error("[/login] Register error:", detail, err);
      setErrorMsg(detail);
    } finally {
      clearTimeout(timer);
      setSubmitting(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (mode === "LOGIN") {
      void submitCredentials(email, password);
    } else {
      void submitRegister();
    }
  }

  return (
    <main className="min-h-dvh bg-[#F5F8F2] text-[#1E2F2A] flex items-center justify-center px-4 py-12 relative overflow-hidden">
      <div className="relative z-10 w-full max-w-md bg-[#FFFFFF] border border-[#B9D9CC] rounded-panel p-6 sm:p-8 space-y-6 shadow-[0_20px_50px_rgba(30,47,42,0.08)]">
        <div className="space-y-3">
          <Link href="/" className="inline-flex items-center">
            <JaldrishtiBrandLockup tone="dark" size={38} />
          </Link>
          <div>
            <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#5B9E9E]">
              Verified Session &amp; RBAC Access
            </span>
            <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#294C40] mt-1 leading-tight">
              {mode === "LOGIN" ? "Operator & Citizen Sign In" : "Create Citizen Account"}
            </h1>
            <p className="text-sm text-[#52645C] mt-1">
              {mode === "LOGIN"
                ? "Sign in with verified credentials to access geospatial detection, planning, and validation."
                : "Register to submit water-body complaints, upload geotagged photos, and track restoration."}
            </p>
          </div>
        </div>

        <div role="tablist" aria-label="Authentication mode" className="grid grid-cols-2 rounded-control bg-[#EDF4EC] border border-[#B9D9CC] p-1 gap-1">
          <button
            type="button"
            role="tab"
            aria-selected={mode === "LOGIN"}
            onClick={() => {
              setMode("LOGIN");
              setErrorMsg(null);
            }}
            className={`min-h-[38px] rounded-control font-mono text-xs transition-colors ${
              mode === "LOGIN"
                ? "bg-[#294C40] text-[#F4EBD8] font-semibold"
                : "text-[#52645C] hover:text-[#1E2F2A]"
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "REGISTER"}
            onClick={() => {
              setMode("REGISTER");
              setErrorMsg(null);
            }}
            className={`min-h-[38px] rounded-control font-mono text-xs transition-colors ${
              mode === "REGISTER"
                ? "bg-[#294C40] text-[#F4EBD8] font-semibold"
                : "text-[#52645C] hover:text-[#1E2F2A]"
            }`}
          >
            Register Citizen
          </button>
        </div>

        {errorMsg ? (
          <div
            role="alert"
            className="rounded-control border border-[#D97868]/60 bg-[#D97868]/10 p-3 flex items-start gap-2.5 text-sm text-[#9B3D2F]"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "REGISTER" ? (
            <div>
              <label
                htmlFor="login-name"
                className="block font-mono text-xs uppercase text-[#52645C] mb-1.5"
              >
                Full Name
              </label>
              <div className="relative">
                <User
                  className="w-4 h-4 text-[#52645C] absolute left-3.5 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  id="login-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Meenakshi Sundaram"
                  className="w-full min-h-[44px] rounded-control bg-[#EDF4EC] border border-[#B9D9CC] pl-10 pr-3 text-sm text-[#1E2F2A] placeholder:text-[#52645C]/70 focus:border-[#398B78] focus:outline-none"
                />
              </div>
            </div>
          ) : null}

          <div>
            <label
              htmlFor="login-email"
              className="block font-mono text-xs uppercase text-[#52645C] mb-1.5"
            >
              Email Address
            </label>
            <div className="relative">
              <Mail
                className="w-4 h-4 text-[#52645C] absolute left-3.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="operator@agency.gov.in"
                className="w-full min-h-[44px] rounded-control bg-[#EDF4EC] border border-[#B9D9CC] pl-10 pr-3 text-sm text-[#1E2F2A] placeholder:text-[#52645C]/70 focus:border-[#398B78] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="block font-mono text-xs uppercase text-[#52645C] mb-1.5"
            >
              Password
            </label>
            <div className="relative">
              <Lock
                className="w-4 h-4 text-[#52645C] absolute left-3.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                id="login-password"
                type="password"
                autoComplete={mode === "LOGIN" ? "current-password" : "new-password"}
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="w-full min-h-[44px] rounded-control bg-[#EDF4EC] border border-[#B9D9CC] pl-10 pr-3 text-sm text-[#1E2F2A] placeholder:text-[#52645C]/70 focus:border-[#398B78] focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-control bg-[#294C40] text-[#F4EBD8] font-semibold text-sm hover:bg-[#398B78] transition-colors disabled:opacity-55"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>{mode === "LOGIN" ? "Verifying credentials..." : "Creating account..."}</span>
              </>
            ) : mode === "LOGIN" ? (
              <>
                <span>Sign In</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </>
            ) : (
              <>
                <UserPlus className="w-4 h-4" aria-hidden="true" />
                <span>Create Account</span>
              </>
            )}
          </button>
        </form>

        <div className="pt-4 border-t border-[#DCEBDD] flex items-center justify-between text-xs font-mono text-[#52645C]">
          <span>Operators provisioned by Admin</span>
          <Link href="/" className="text-[#294C40] hover:underline">
            Back to Overview
          </Link>
        </div>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-dvh bg-[#F5F8F2] text-[#1E2F2A] flex items-center justify-center font-mono text-xs">
          Loading authentication...
        </div>
      }
    >
      <LoginFormInner />
    </Suspense>
  );
}
