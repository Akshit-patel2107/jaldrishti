export interface QueuedValidationRecord {
  idempotencyKey: string;
  waterBodyId: string;
  waterBodyName: string;
  validatorName: string;
  role: string;
  lat: number;
  lng: number;
  gpsAccuracyM: number;
  encroachmentFlag: boolean;
  dependencyFlag: boolean;
  siltationObservedPct: string;
  encroachmentObservedPct: string;
  structuralCondition: string;
  communityDependency: string;
  notes: string;
  submittedOfflineAt: string;
  photoBlob: Blob;
  photoName: string;
}

const DB_NAME = "jaldrishti_offline_db";
const STORE_NAME = "validation_queue";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "idempotencyKey" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function enqueueOfflineValidation(item: QueuedValidationRecord): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function listOfflineValidations(): Promise<QueuedValidationRecord[]> {
  if (typeof indexedDB === "undefined") return [];
  const db = await openDb();
  const items = await new Promise<QueuedValidationRecord[]>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => resolve((req.result as QueuedValidationRecord[]) ?? []);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return items;
}

export async function removeOfflineValidation(idempotencyKey: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).delete(idempotencyKey);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}
