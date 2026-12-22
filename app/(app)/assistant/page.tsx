"use client";

import { Bot, Send } from "lucide-react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { AuthModal } from "@/components/glass/AuthModal";
import { GlassCard } from "@/components/glass/GlassCard";

const SAMPLE_QUERIES = [
  "Highest priority water bodies in this district",
  "Compare restoration cost of top 5 tanks",
  "Show lost water bodies with high encroachment risk",
  "Analyse budget outcomes for 50 lakh",
] as const;

export default function AssistantPage() {
  const { data: session } = useSession();
  const [query, setQuery] = useState("");
  const [authOpen, setAuthOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<
    Array<{
      role: "user" | "assistant";
      text: string;
      records?: Array<Record<string, unknown>>;
      link?: string;
    }>
  >([]);

  async function submitQuery(qText: string) {
    if (!qText.trim()) return;
    if (!session?.user) {
      setAuthOpen(true);
      return;
    }

    setMessages((prev) => [...prev, { role: "user", text: qText }]);
    setQuery("");
    setLoading(true);
    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: qText }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        answer?: string;
        records?: Array<Record<string, unknown>>;
        suggestedFilterUrl?: string;
        error?: { message?: string };
      };
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text:
            json.answer ??
            json.error?.message ??
            `Assistant query failed (HTTP ${res.status}).`,
          records: json.records,
          link: json.suggestedFilterUrl,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: "Network error reaching the geospatial query endpoint.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void submitQuery(query);
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto min-w-0">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="font-mono text-xs uppercase tracking-[0.2em] text-aqua">
            15 // GROUNDED NLP GIS ASSISTANT
          </span>
          <h1 className="font-display text-5xl uppercase leading-none mt-1">
            Geospatial Query Assistant
          </h1>
          <p className="text-sm text-inkMuted mt-2">
            Executes deterministic queries and 0/1 knapsack allocations directly against live
            PostgreSQL/PostGIS records—zero fabricated figures.
          </p>
        </div>
        {!session?.user ? (
          <button
            type="button"
            onClick={() => setAuthOpen(true)}
            className="min-h-[44px] rounded-full bg-rechargeLime text-darkText font-semibold text-xs px-5"
          >
            Sign In to Query
          </button>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-2">
        {SAMPLE_QUERIES.map((sq) => (
          <button
            key={sq}
            type="button"
            onClick={() => void submitQuery(sq)}
            className="rounded-full border border-white/15 bg-panel/70 px-3.5 py-1.5 font-mono text-xs text-aqua hover:border-cyanEnergy"
          >
            {sq}
          </button>
        ))}
      </div>

      <GlassCard variant="dark" className="space-y-4">
        <div className="min-h-[260px] max-h-[420px] overflow-y-auto scrollbar-none space-y-3">
          {messages.length === 0 ? (
            <div className="h-[240px] flex flex-col items-center justify-center text-center text-inkMuted gap-2">
              <Bot className="w-8 h-8 text-cyanEnergy" />
              <p className="text-sm">Select a prompt above or enter a grounded spatial query.</p>
            </div>
          ) : (
            messages.map((m, idx) => (
              <div
                key={idx}
                className={`rounded-control p-3.5 text-sm ${
                  m.role === "user"
                    ? "bg-panel/80 border border-cyanEnergy/30 ml-8"
                    : "bg-abyss/80 border border-white/10 mr-8 space-y-2"
                }`}
              >
                <p className="font-mono text-[10px] uppercase text-aqua mb-1">
                  {m.role === "user" ? "Operator Query" : "Grounded DB Result"}
                </p>
                <p className="text-inkLight leading-relaxed">{m.text}</p>
                {m.link ? (
                  <Link href={m.link} className="inline-block font-mono text-xs text-rechargeLime hover:underline">
                    Open Linked View ({m.link}) →
                  </Link>
                ) : null}
              </div>
            ))
          )}
        </div>

        <form onSubmit={onSubmit} className="flex gap-2">
          <input
            aria-label="Geospatial query"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ask about top priority baolis, ₹50 lakh budget, or lost tanks..."
            className="flex-1 min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 text-sm"
          />
          <button
            type="submit"
            disabled={loading}
            className="min-h-[44px] rounded-control bg-rechargeLime text-darkText font-semibold text-xs uppercase px-5 inline-flex items-center gap-1.5"
          >
            <Send className="w-4 h-4" />
            Ask
          </button>
        </form>
      </GlassCard>

      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} />
    </div>
  );
}
