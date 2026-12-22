"use client";

import { Camera, CheckCircle2, CloudOff, LocateFixed, RefreshCw, Send } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { GlassCard } from "@/components/glass/GlassCard";
import { ErrorState } from "@/components/states/ErrorState";
import {
  enqueueOfflineValidation,
  listOfflineValidations,
  removeOfflineValidation,
  type QueuedValidationRecord,
} from "@/lib/offline/validationQueue";

interface QueueSite {
  id: string;
  name: string;
  type: string;
  districtName: string;
  state: string;
  lat: number;
  lng: number;
  status: string;
  missingFields: string[];
}

async function compressImageToJpeg(file: File): Promise<Blob> {
  if (typeof createImageBitmap === "undefined") return file;
  const bitmap = await createImageBitmap(file);
  const maxDim = 1400;
  const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return file;
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  return new Promise<Blob>((resolve) => {
    canvas.toBlob((blob) => resolve(blob ?? file), "image/jpeg", 0.85);
  });
}

function ValidatePageInner() {
  const searchParams = useSearchParams();
  const initialId = searchParams.get("waterBodyId") ?? searchParams.get("site") ?? "";

  const [sites, setSites] = useState<QueueSite[]>([]);
  const [selectedSiteId, setSelectedSiteId] = useState(initialId);
  const [validatorName, setValidatorName] = useState("");
  const [role, setRole] = useState("PANCHAYAT");
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [gpsAccuracyM, setGpsAccuracyM] = useState("15");
  const [encroachmentFlag, setEncroachmentFlag] = useState(false);
  const [dependencyFlag, setDependencyFlag] = useState(true);
  const [siltationObservedPct, setSiltationObservedPct] = useState("30");
  const [encroachmentObservedPct, setEncroachmentObservedPct] = useState("10");
  const [structuralCondition, setStructuralCondition] = useState("3");
  const [communityDependency, setCommunityDependency] = useState("4");
  const [notes, setNotes] = useState("");
  const [photoBlob, setPhotoBlob] = useState<Blob | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [photoName, setPhotoName] = useState("field-photo.jpg");

  const [offlineQueue, setOfflineQueue] = useState<QueuedValidationRecord[]>([]);
  const [isOnline, setIsOnline] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const refreshQueue = useCallback(async () => {
    try {
      const queued = await listOfflineValidations();
      setOfflineQueue(queued);
    } catch {
      // IndexedDB unavailable
    }
  }, []);

  const loadSites = useCallback(async () => {
    try {
      const res = await fetch("/api/waterbodies?pageSize=50", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as { items: QueueSite[] };
      setSites(json.items ?? []);
      if (!selectedSiteId && json.items?.[0]) {
        setSelectedSiteId(json.items[0].id);
      }
    } catch {
      // offline
    }
  }, [selectedSiteId]);

  useEffect(() => {
    setIsOnline(typeof navigator !== "undefined" ? navigator.onLine : true);
    const onUp = () => setIsOnline(true);
    const onDown = () => setIsOnline(false);
    window.addEventListener("online", onUp);
    window.addEventListener("offline", onDown);
    void loadSites();
    void refreshQueue();
    return () => {
      window.removeEventListener("online", onUp);
      window.removeEventListener("offline", onDown);
    };
  }, [loadSites, refreshQueue]);

  function captureGps() {
    setErrorMsg(null);
    if (!navigator.geolocation) {
      setErrorMsg("Geolocation API is not supported in this browser.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(6));
        setLng(pos.coords.longitude.toFixed(6));
        setGpsAccuracyM(pos.coords.accuracy.toFixed(1));
      },
      (err) => {
        setErrorMsg(`GPS capture failed: ${err.message}. Enter verified coordinates with reason in notes.`);
      },
      { enableHighAccuracy: true, timeout: 12000 }
    );
  }

  async function handlePhotoChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoName(file.name);
    const compressed = await compressImageToJpeg(file);
    setPhotoBlob(compressed);
    if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    setPhotoPreviewUrl(URL.createObjectURL(compressed));
  }

  async function sendRecordToServer(rec: QueuedValidationRecord): Promise<boolean> {
    const fd = new FormData();
    fd.set("validatorName", rec.validatorName);
    fd.set("role", rec.role);
    fd.set("lat", String(rec.lat));
    fd.set("lng", String(rec.lng));
    fd.set("gpsAccuracyM", String(rec.gpsAccuracyM));
    fd.set("encroachmentFlag", String(rec.encroachmentFlag));
    fd.set("dependencyFlag", String(rec.dependencyFlag));
    fd.set("siltationObservedPct", rec.siltationObservedPct);
    fd.set("encroachmentObservedPct", rec.encroachmentObservedPct);
    fd.set("structuralCondition", rec.structuralCondition);
    fd.set("communityDependency", rec.communityDependency);
    fd.set("notes", rec.notes);
    fd.set("submittedOfflineAt", rec.submittedOfflineAt);
    fd.set("idempotencyKey", rec.idempotencyKey);
    fd.set("photo", rec.photoBlob, rec.photoName);

    const res = await fetch(`/api/waterbodies/${rec.waterBodyId}/validate`, {
      method: "POST",
      body: fd,
    });
    if (!res.ok) {
      const j = (await res.json()) as { error?: { message?: string } };
      throw new Error(j.error?.message ?? `Server rejected validation (${res.status})`);
    }
    return true;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);

    if (!selectedSiteId || !photoBlob || !lat || !lng) {
      setErrorMsg("Select a structure, capture GPS coordinates, and attach a site photo.");
      return;
    }

    const site = sites.find((s) => s.id === selectedSiteId);
    const record: QueuedValidationRecord = {
      idempotencyKey: crypto.randomUUID(),
      waterBodyId: selectedSiteId,
      waterBodyName: site?.name ?? selectedSiteId,
      validatorName,
      role,
      lat: Number(lat),
      lng: Number(lng),
      gpsAccuracyM: Number(gpsAccuracyM),
      encroachmentFlag,
      dependencyFlag,
      siltationObservedPct,
      encroachmentObservedPct,
      structuralCondition,
      communityDependency,
      notes,
      submittedOfflineAt: new Date().toISOString(),
      photoBlob,
      photoName,
    };

    setSubmitting(true);
    try {
      if (!isOnline) {
        await enqueueOfflineValidation(record);
        await refreshQueue();
        setStatusMsg("Offline: validation queued in IndexedDB for automatic sync.");
        return;
      }
      await sendRecordToServer(record);
      setStatusMsg("Validation synced, photo SHA-256 recorded, and district cohort re-scored.");
      setNotes("");
      await loadSites();
    } catch (err) {
      // Queue offline only on network failures, otherwise surface real server/validation error
      if (!navigator.onLine) {
        await enqueueOfflineValidation(record);
        await refreshQueue();
        setStatusMsg("Network offline: saved safely to local IndexedDB queue.");
      } else {
        setErrorMsg(err instanceof Error ? err.message : "Validation submission failed.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSyncQueue() {
    setSyncing(true);
    setErrorMsg(null);
    try {
      for (const rec of offlineQueue) {
        await sendRecordToServer(rec);
        await removeOfflineValidation(rec.idempotencyKey);
      }
      await refreshQueue();
      setStatusMsg("All queued offline validations synced.");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Sync failed.");
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <div>
        <span className="font-mono text-xs uppercase tracking-[0.2em] text-aqua">
          04 // COMMUNITY GROUND-TRUTH
        </span>
        <h1 className="font-display text-4xl sm:text-5xl uppercase leading-none mt-1">
          Mobile Field Validation
        </h1>
        <p className="text-sm text-inkMuted mt-2">
          Capture GPS-verified site conditions and photos. Works offline via IndexedDB with
          idempotent sync.
        </p>
      </div>

      {(!isOnline || offlineQueue.length > 0) ? (
        <div className="glass-dark rounded-card p-4 border border-amber/40 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-mono text-amber">
            <CloudOff className="w-4 h-4 shrink-0" />
            <span>
              {isOnline
                ? `${offlineQueue.length} offline validation(s) ready to sync`
                : `Offline mode active (${offlineQueue.length} queued locally)`}
            </span>
          </div>
          {isOnline && offlineQueue.length > 0 ? (
            <button
              type="button"
              disabled={syncing}
              onClick={() => void handleSyncQueue()}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-control bg-amber text-darkText font-semibold text-xs px-4"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
              Sync Now
            </button>
          ) : null}
        </div>
      ) : null}

      {errorMsg ? <ErrorState message={errorMsg} onRetry={() => setErrorMsg(null)} /> : null}

      {statusMsg ? (
        <div
          role="status"
          className="glass-dark rounded-card p-4 border border-success/40 flex items-center gap-2.5 text-sm text-success"
        >
          <CheckCircle2 className="w-5 h-5 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      ) : null}

      <GlassCard variant="dark">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="v-site" className="block font-mono text-xs text-inkMuted mb-1">
              Target Water Body
            </label>
            <select
              id="v-site"
              value={selectedSiteId}
              onChange={(e) => setSelectedSiteId(e.target.value)}
              required
              className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 text-sm text-inkLight"
            >
              <option value="">Select structure...</option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.type} — {s.districtName})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="v-name" className="block font-mono text-xs text-inkMuted mb-1">
                Validator Name
              </label>
              <input
                id="v-name"
                value={validatorName}
                onChange={(e) => setValidatorName(e.target.value)}
                required
                placeholder="Sarpanch / Engineer Name"
                className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="v-role" className="block font-mono text-xs text-inkMuted mb-1">
                Community / Agency Role
              </label>
              <select
                id="v-role"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 text-sm"
              >
                {["PANCHAYAT", "NGO", "SHG", "GOVT", "CITIZEN"].map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs text-inkMuted">GPS Coordinates</span>
              <button
                type="button"
                onClick={captureGps}
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-control border border-cyanEnergy/45 bg-panel px-3 text-xs font-mono text-cyanEnergy"
              >
                <LocateFixed className="w-4 h-4" />
                Capture Live GPS
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                aria-label="Latitude"
                placeholder="Lat"
                value={lat}
                onChange={(e) => setLat(e.target.value)}
                required
                className="min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 font-mono text-xs"
              />
              <input
                aria-label="Longitude"
                placeholder="Lng"
                value={lng}
                onChange={(e) => setLng(e.target.value)}
                required
                className="min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 font-mono text-xs"
              />
              <input
                aria-label="GPS Accuracy (meters)"
                placeholder="Acc (m)"
                value={gpsAccuracyM}
                onChange={(e) => setGpsAccuracyM(e.target.value)}
                required
                className="min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 font-mono text-xs"
              />
            </div>
          </div>

          <div>
            <label htmlFor="v-photo" className="block font-mono text-xs text-inkMuted mb-1">
              Site Verification Photo (JPEG/PNG/WebP, max 10MB)
            </label>
            <label
              htmlFor="v-photo"
              className="min-h-[44px] w-full flex items-center justify-center gap-2 rounded-control border border-dashed border-white/25 bg-abyss/50 px-4 py-3 text-xs font-mono text-aqua cursor-pointer hover:border-cyanEnergy"
            >
              <Camera className="w-4 h-4" />
              <span>{photoBlob ? `Photo ready (${Math.round(photoBlob.size / 1024)} KB)` : "Capture or Upload Photo"}</span>
            </label>
            <input
              id="v-photo"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              onChange={handlePhotoChange}
              className="sr-only"
            />
            {photoPreviewUrl ? (
              <img
                src={photoPreviewUrl}
                alt="Preview of field validation photo"
                className="mt-2 h-40 w-full object-cover rounded-control border border-white/15"
              />
            ) : null}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label htmlFor="v-silt" className="block font-mono text-[11px] text-inkMuted mb-1">
                Siltation %
              </label>
              <input
                id="v-silt"
                type="number"
                min={0}
                max={95}
                value={siltationObservedPct}
                onChange={(e) => setSiltationObservedPct(e.target.value)}
                className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 font-mono text-xs"
              />
            </div>
            <div>
              <label htmlFor="v-enc" className="block font-mono text-[11px] text-inkMuted mb-1">
                Encroachment %
              </label>
              <input
                id="v-enc"
                type="number"
                min={0}
                max={95}
                value={encroachmentObservedPct}
                onChange={(e) => setEncroachmentObservedPct(e.target.value)}
                className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 font-mono text-xs"
              />
            </div>
            <div>
              <label htmlFor="v-cond" className="block font-mono text-[11px] text-inkMuted mb-1">
                Condition (1-5)
              </label>
              <input
                id="v-cond"
                type="number"
                min={1}
                max={5}
                value={structuralCondition}
                onChange={(e) => setStructuralCondition(e.target.value)}
                className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 font-mono text-xs"
              />
            </div>
            <div>
              <label htmlFor="v-dep" className="block font-mono text-[11px] text-inkMuted mb-1">
                Dependency (1-5)
              </label>
              <input
                id="v-dep"
                type="number"
                min={1}
                max={5}
                value={communityDependency}
                onChange={(e) => setCommunityDependency(e.target.value)}
                className="w-full min-h-[44px] rounded-control bg-abyss/80 border border-white/15 px-3 font-mono text-xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-6 py-1 text-sm">
            <label className="inline-flex items-center gap-2 min-h-[44px] cursor-pointer">
              <input
                type="checkbox"
                checked={encroachmentFlag}
                onChange={(e) => setEncroachmentFlag(e.target.checked)}
                className="w-4 h-4 accent-amber"
              />
              <span>Encroachment Observed</span>
            </label>
            <label className="inline-flex items-center gap-2 min-h-[44px] cursor-pointer">
              <input
                type="checkbox"
                checked={dependencyFlag}
                onChange={(e) => setDependencyFlag(e.target.checked)}
                className="w-4 h-4 accent-rechargeLime"
              />
              <span>Active Village Dependency</span>
            </label>
          </div>

          <div>
            <label htmlFor="v-notes" className="block font-mono text-xs text-inkMuted mb-1">
              Field Inspection Notes
            </label>
            <textarea
              id="v-notes"
              rows={3}
              required
              minLength={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Describe inlet channel condition, embankment masonry, or GPS override reason..."
              className="w-full rounded-control bg-abyss/80 border border-white/15 p-3 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="min-h-[44px] w-full inline-flex items-center justify-center gap-2 rounded-control bg-rechargeLime text-darkText font-semibold text-sm hover:bg-limeDeep disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            {submitting ? "Submitting Validation..." : "Submit Ground-Truth Validation"}
          </button>
        </form>
      </GlassCard>
    </div>
  );
}

export default function ValidatePage() {
  return (
    <Suspense fallback={<div className="font-mono text-xs text-inkMuted">Loading validation queue...</div>}>
      <ValidatePageInner />
    </Suspense>
  );
}
