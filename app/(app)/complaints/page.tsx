"use client";

import { Camera, CheckCircle2, Clock, LocateFixed, Send, ShieldAlert } from "lucide-react";
import { useSession } from "next-auth/react";
import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { AuthModal } from "@/components/glass/AuthModal";
import { GlassCard } from "@/components/glass/GlassCard";
import { EmptyState } from "@/components/states/EmptyState";
import { ErrorState } from "@/components/states/ErrorState";

interface ComplaintRow {
  id: string;
  title: string;
  description: string;
  category: string;
  photoPath: string;
  photoSha256: string;
  lat: number;
  lng: number;
  gpsAccuracyM: number;
  status: string;
  createdAt: string;
  citizen: { name: string; role: string };
  assignedValidator: { id: string; name: string } | null;
  waterBody: { id: string; name: string; type: string } | null;
  events: Array<{
    id: string;
    actorRole: string;
    fromStatus: string | null;
    toStatus: string;
    note: string;
    photoPath: string | null;
    createdAt: string;
    actor: { name: string };
  }>;
}

export default function ComplaintsPage() {
  const { data: session } = useSession();
  const [complaints, setComplaints] = useState<ComplaintRow[]>([]);
  const [validators, setValidators] = useState<Array<{ id: string; name: string; email: string }>>([]);
  const [sites, setSites] = useState<Array<{ id: string; name: string }>>([]);
  const [authOpen, setAuthOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Citizen complaint submission state
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("ENCROACHMENT");
  const [waterBodyId, setWaterBodyId] = useState("");
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [gpsAcc, setGpsAcc] = useState("15");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Transition state per complaint
  const [actionNote, setActionNote] = useState<Record<string, string>>({});
  const [assignValidatorId, setAssignValidatorId] = useState<Record<string, string>>({});

  const loadAll = useCallback(async () => {
    try {
      const [cRes, wRes] = await Promise.all([
        fetch("/api/complaints", { cache: "no-store" }),
        fetch("/api/waterbodies?pageSize=50", { cache: "no-store" }),
      ]);
      if (cRes.ok) {
        const j = (await cRes.json()) as {
          complaints: ComplaintRow[];
          validators: Array<{ id: string; name: string; email: string }>;
        };
        setComplaints(j.complaints ?? []);
        setValidators(j.validators ?? []);
      }
      if (wRes.ok) {
        const w = (await wRes.json()) as { items: Array<{ id: string; name: string }> };
        setSites(w.items ?? []);
      }
    } catch {
      // non-fatal
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  function captureGps() {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(6));
        setLng(pos.coords.longitude.toFixed(6));
        setGpsAcc(pos.coords.accuracy.toFixed(1));
      },
      (err) => setErrorMsg(`GPS error: ${err.message}`),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  async function handleCreateComplaint(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    if (!session?.user) {
      setAuthOpen(true);
      return;
    }
    if (!photoFile || !lat || !lng) {
      setErrorMsg("Capture GPS coordinates and attach an evidence photo.");
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.set("title", title);
      fd.set("description", description);
      fd.set("category", category);
      if (waterBodyId) fd.set("waterBodyId", waterBodyId);
      fd.set("lat", lat);
      fd.set("lng", lng);
      fd.set("gpsAccuracyM", gpsAcc);
      fd.set("idempotencyKey", crypto.randomUUID());
      fd.set("photo", photoFile);

      const res = await fetch("/api/complaints", {
        method: "POST",
        credentials: "include",
        body: fd,
      });
      const j = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
      if (!res.ok) {
        setErrorMsg(j.error?.message ?? `Failed to submit complaint (HTTP ${res.status}).`);
        return;
      }
      setStatusMsg("Complaint submitted and logged in immutable audit timeline.");
      setTitle("");
      setDescription("");
      setPhotoFile(null);
      await loadAll();
    } catch {
      setErrorMsg("Network error while submitting complaint.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleTransition(
    id: string,
    toStatus: string,
    file?: File | null
  ) {
    setErrorMsg(null);
    setStatusMsg(null);
    if (!session?.user) {
      setAuthOpen(true);
      return;
    }

    const note = (actionNote[id] ?? "").trim() || `Transitioned to ${toStatus}`;
    const validatorId = assignValidatorId[id] ?? validators[0]?.id;

    try {
      let res: Response;
      if (file) {
        const fd = new FormData();
        fd.set("toStatus", toStatus);
        fd.set("note", note);
        fd.set("photo", file);
        res = await fetch(`/api/complaints/${id}/transition`, {
          method: "POST",
          credentials: "include",
          body: fd,
        });
      } else {
        res = await fetch(`/api/complaints/${id}/transition`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            toStatus,
            note,
            ...(toStatus === "ASSIGNED" && validatorId ? { assignedValidatorId: validatorId } : {}),
          }),
        });
      }

      const j = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
      if (!res.ok) {
        setErrorMsg(j.error?.message ?? `State transition rejected (HTTP ${res.status}).`);
        return;
      }
      setStatusMsg(`Complaint transitioned to ${toStatus}.`);
      await loadAll();
    } catch {
      setErrorMsg("Network error updating complaint state.");
    }
  }

  return (
    <div className="space-y-8 min-w-0">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="font-mono text-xs uppercase tracking-[0.2em] text-aqua">
            07 // ACCOUNTABLE COMPLAINT STATE MACHINE
          </span>
          <h1 className="font-display text-5xl uppercase leading-none mt-1">
            Citizen & Official Complaint Loop
          </h1>
          <p className="text-sm text-inkMuted mt-2 max-w-2xl">
            Server-enforced transitions: SUBMITTED → VERIFIED → ASSIGNED → PROOF_UPLOADED →
            RESOLVED → REOPENED.
          </p>
        </div>
        {!session?.user ? (
          <button
            type="button"
            onClick={() => setAuthOpen(true)}
            className="min-h-[44px] rounded-full bg-rechargeLime text-darkText font-semibold text-xs px-5"
          >
            Sign In (Citizen / Official / Validator)
          </button>
        ) : null}
      </div>

      {errorMsg ? <ErrorState message={errorMsg} onRetry={() => setErrorMsg(null)} /> : null}
      {statusMsg ? (
        <div className="glass-dark rounded-card p-4 border border-rechargeLime/40 text-xs font-mono text-rechargeLime flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{statusMsg}</span>
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Submit Complaint */}
        <GlassCard variant="dark" className="lg:col-span-5 space-y-4">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-amber" />
            Report Encroachment / Damage
          </h2>
          <form onSubmit={handleCreateComplaint} className="space-y-3">
            <div>
              <label htmlFor="cmp-title" className="block font-mono text-[11px] text-inkMuted mb-1">
                Complaint Title
              </label>
              <input
                id="cmp-title"
                required
                placeholder="Complaint Title (e.g., Feeder channel blocked)"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 text-sm"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label htmlFor="cmp-cat" className="block font-mono text-[11px] text-inkMuted mb-1">
                  Category
                </label>
                <select
                  id="cmp-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 text-xs"
                >
                  {["ENCROACHMENT", "DUMPING", "SILTATION", "DRYING", "STRUCTURE_DAMAGE", "OTHER"].map(
                    (c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    )
                  )}
                </select>
              </div>
              <div>
                <label htmlFor="cmp-site" className="block font-mono text-[11px] text-inkMuted mb-1">
                  Linked Structure
                </label>
                <select
                  id="cmp-site"
                  value={waterBodyId}
                  onChange={(e) => setWaterBodyId(e.target.value)}
                  className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 text-xs"
                >
                  <option value="">New / Unmapped Location</option>
                  {sites.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="cmp-desc" className="block font-mono text-[11px] text-inkMuted mb-1">
                Field Description
              </label>
              <textarea
                id="cmp-desc"
                required
                rows={3}
                placeholder="Describe issue, inlet condition, or dumping location..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-control bg-abyss/80 border border-white/15 p-3 text-sm"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                aria-label="Latitude"
                required
                placeholder="Lat"
                value={lat}
                onChange={(e) => setLat(e.target.value)}
                className="min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-2.5 font-mono text-xs min-w-0"
              />
              <input
                aria-label="Longitude"
                required
                placeholder="Lng"
                value={lng}
                onChange={(e) => setLng(e.target.value)}
                className="min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-2.5 font-mono text-xs min-w-0"
              />
              <button
                type="button"
                onClick={captureGps}
                className="min-h-[44px] rounded-control border border-cyanEnergy/45 px-3 font-mono text-xs text-cyanEnergy inline-flex items-center justify-center gap-1"
              >
                <LocateFixed className="w-3.5 h-3.5" /> GPS
              </button>
            </div>
            <label className="min-h-[44px] w-full flex items-center justify-center gap-2 rounded-control border border-dashed border-white/25 bg-abyss/50 px-3 text-xs font-mono text-aqua cursor-pointer">
              <Camera className="w-4 h-4" />
              <span>{photoFile ? photoFile.name : "Attach Evidence Photo (JPEG/PNG/WebP)"}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={(e: ChangeEvent<HTMLInputElement>) =>
                  setPhotoFile(e.target.files?.[0] ?? null)
                }
              />
            </label>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] w-full rounded-control bg-rechargeLime text-darkText font-semibold text-xs uppercase inline-flex items-center justify-center gap-2"
            >
              <Send className="w-4 h-4" />
              {submitting ? "Submitting..." : "Submit Complaint"}
            </button>
          </form>
        </GlassCard>

        {/* Complaint Queue + Audit Timeline */}
        <div className="lg:col-span-7 space-y-4">
          {complaints.length === 0 ? (
            <EmptyState
              title="No citizen complaints filed yet"
              description="File an encroachment, siltation, or dumping report on the left to initiate the auditable official-to-validator resolution workflow."
            />
          ) : (
            complaints.map((c) => (
              <GlassCard key={c.id} variant="dark" className="space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex gap-3 min-w-0">
                    <img
                      src={c.photoPath}
                      alt={c.title}
                      className="w-16 h-16 rounded-control object-cover shrink-0 border border-white/15"
                    />
                    <div className="min-w-0">
                      <span className="font-mono text-[10px] text-amber uppercase">
                        {c.category} • {c.status}
                      </span>
                      <h3 className="text-base font-semibold text-inkLight break-words">{c.title}</h3>
                      <p className="text-xs text-inkMuted break-words">{c.description}</p>
                      <p className="font-mono text-[10px] text-aqua mt-1">
                        By {c.citizen.name} • {c.lat.toFixed(4)}, {c.lng.toFixed(4)}
                      </p>
                    </div>
                  </div>
                </div>

                {/* State Transition Controls */}
                <div className="rounded-control bg-abyss/60 border border-white/10 p-3 space-y-2.5">
                  <input
                    aria-label={`Transition note for ${c.title}`}
                    placeholder="Official / Validator / Citizen transition note..."
                    value={actionNote[c.id] ?? ""}
                    onChange={(e) => setActionNote({ ...actionNote, [c.id]: e.target.value })}
                    className="w-full min-h-[44px] rounded-control bg-abyss border border-white/15 px-3 text-xs"
                  />
                  <div className="flex flex-wrap gap-2">
                    {(c.status === "SUBMITTED" || c.status === "REOPENED") ? (
                      <button
                        type="button"
                        onClick={() => void handleTransition(c.id, "VERIFIED")}
                        className="min-h-[44px] rounded-control bg-cyanEnergy text-darkText font-semibold text-xs px-4"
                      >
                        Verify (Official)
                      </button>
                    ) : null}

                    {c.status === "VERIFIED" ? (
                      <>
                        <select
                          aria-label={`Select validator for ${c.title}`}
                          value={assignValidatorId[c.id] ?? validators[0]?.id ?? ""}
                          onChange={(e) =>
                            setAssignValidatorId({ ...assignValidatorId, [c.id]: e.target.value })
                          }
                          className="min-h-[44px] rounded-control bg-abyss border border-white/15 px-2.5 text-xs"
                        >
                          {validators.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.name}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => void handleTransition(c.id, "ASSIGNED")}
                          className="min-h-[44px] rounded-control bg-rechargeLime text-darkText font-semibold text-xs px-4"
                        >
                          Assign Validator
                        </button>
                      </>
                    ) : null}

                    {c.status === "ASSIGNED" ? (
                      <label className="min-h-[44px] rounded-control bg-amber text-darkText font-semibold text-xs px-4 inline-flex items-center gap-1.5 cursor-pointer">
                        <Camera className="w-3.5 h-3.5" />
                        Upload Geotagged Proof
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="sr-only"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleTransition(c.id, "PROOF_UPLOADED", f);
                          }}
                        />
                      </label>
                    ) : null}

                    {c.status === "PROOF_UPLOADED" ? (
                      <button
                        type="button"
                        onClick={() => void handleTransition(c.id, "RESOLVED")}
                        className="min-h-[44px] rounded-control bg-success text-darkText font-semibold text-xs px-4"
                      >
                        Mark Resolved (Official)
                      </button>
                    ) : null}

                    {c.status === "RESOLVED" ? (
                      <button
                        type="button"
                        onClick={() => void handleTransition(c.id, "REOPENED")}
                        className="min-h-[44px] rounded-control border border-critical/50 text-critical text-xs px-4"
                      >
                        Reopen Complaint (Citizen)
                      </button>
                    ) : null}
                  </div>
                </div>

                {/* Audit Timeline */}
                <div className="space-y-1.5 text-[11px] font-mono">
                  {c.events.map((ev) => (
                    <div key={ev.id} className="flex items-start gap-2 text-inkMuted">
                      <Clock className="w-3.5 h-3.5 text-aqua shrink-0 mt-0.5" />
                      <span>
                        <strong className="text-inkLight">{ev.toStatus}</strong> by {ev.actor.name} (
                        {ev.actorRole}) — {ev.note} ({ev.createdAt.slice(0, 16)})
                      </span>
                    </div>
                  ))}
                </div>
              </GlassCard>
            ))
          )}
        </div>
      </div>

      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} />
    </div>
  );
}
