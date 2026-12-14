const DB_NAME = "deepterview_local_videos_v1";
const DB_VERSION = 1;
const STORE_NAME = "videos";

export const MAX_LOCAL_VIDEOS = 5;
export const MAX_LOCAL_VIDEO_TOTAL_BYTES = 300 * 1024 * 1024; // 300 MB
export const CURRENT_SEEK_METADATA_VERSION = 2;

export interface VideoChapter {
  questionId: number;
  orderNum: number;
  questionText: string;
  startOffsetSec: number;
}

export interface LocalInterviewVideoRecord {
  sessionId: number;
  userId?: number;
  jobTitle: string;
  mimeType: string;
  durationSec: number;
  sizeBytes: number;
  createdAt: string;
  chapters: VideoChapter[];
  blob: Blob;
  seekMetadataVersion?: number;
}

export interface LocalStorageUsage {
  count: number;
  totalBytes: number;
  maxCount: number;
  maxBytes: number;
}

export interface SaveSessionVideoResult {
  saved: boolean;
  prunedCount: number;
  error?: string;
}

function isIndexedDbAvailable(): boolean {
  return typeof indexedDB !== "undefined";
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "sessionId" });
      }
    };

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onerror = () => {
      reject(request.error ?? new Error("Failed to open IndexedDB"));
    };
  });
}

function getAllRecords(db: IDBDatabase): Promise<LocalInterviewVideoRecord[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const store = tx.objectStore(STORE_NAME);
    const request = store.getAll();

    request.onsuccess = () => {
      resolve((request.result as LocalInterviewVideoRecord[]) ?? []);
    };
    request.onerror = () => {
      reject(request.error ?? new Error("Failed to read local videos"));
    };
  });
}

function getRecordById(
  db: IDBDatabase,
  sessionId: number,
): Promise<LocalInterviewVideoRecord | null> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const store = tx.objectStore(STORE_NAME);
    const request = store.get(sessionId);

    request.onsuccess = () => {
      resolve((request.result as LocalInterviewVideoRecord | undefined) ?? null);
    };
    request.onerror = () => {
      reject(request.error ?? new Error("Failed to get local video"));
    };
  });
}

function deleteRecordIds(db: IDBDatabase, sessionIds: number[]): Promise<void> {
  if (sessionIds.length === 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    for (const id of sessionIds) {
      store.delete(id);
    }

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Failed to delete local videos"));
    tx.onabort = () => reject(tx.error ?? new Error("Delete transaction aborted"));
  });
}

function putRecord(
  db: IDBDatabase,
  record: LocalInterviewVideoRecord,
): Promise<void> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const fail = (err: unknown) => {
      if (settled) return;
      settled = true;
      reject(err);
    };

    const tx = db.transaction(STORE_NAME, "readwrite");
    const store = tx.objectStore(STORE_NAME);
    const request = store.put(record);

    request.onerror = () => {
      fail(request.error ?? new Error("Failed to store local video"));
    };
    tx.onabort = () => {
      fail(tx.error ?? request.error ?? new Error("Storage transaction aborted"));
    };
    tx.onerror = () => {
      fail(tx.error ?? request.error ?? new Error("Storage transaction failed"));
    };
    tx.oncomplete = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
  });
}

function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const name = "name" in err ? String((err as { name: unknown }).name) : "";
  return (
    name === "QuotaExceededError" ||
    name === "NS_ERROR_DOM_QUOTA_REACHED"
  );
}

function parseCreatedAtMs(iso: string): number {
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

export async function saveSessionVideo(
  record: LocalInterviewVideoRecord,
): Promise<SaveSessionVideoResult> {
  if (!isIndexedDbAvailable()) {
    return { saved: false, prunedCount: 0, error: "indexeddb_unavailable" };
  }

  let db: IDBDatabase | null = null;
  let prunedCount = 0;

  try {
    db = await openDatabase();
    const existing = await getAllRecords(db);
    const others = existing
      .filter((item) => item.sessionId !== record.sessionId)
      .sort((a, b) => {
        const diff = parseCreatedAtMs(a.createdAt) - parseCreatedAtMs(b.createdAt);
        return diff !== 0 ? diff : a.sessionId - b.sessionId;
      });

    let remainingBytes = others.reduce(
      (sum, item) => sum + Math.max(0, item.sizeBytes),
      0,
    );
    const idsToPrune: number[] = [];

    while (
      others.length > 0 &&
      (others.length + 1 > MAX_LOCAL_VIDEOS ||
        remainingBytes + Math.max(0, record.sizeBytes) >
          MAX_LOCAL_VIDEO_TOTAL_BYTES)
    ) {
      const oldest = others.shift();
      if (!oldest) break;
      idsToPrune.push(oldest.sessionId);
      remainingBytes -= Math.max(0, oldest.sizeBytes);
    }

    if (idsToPrune.length > 0) {
      await deleteRecordIds(db, idsToPrune);
      prunedCount += idsToPrune.length;
    }

    try {
      await putRecord(db, record);
      return { saved: true, prunedCount };
    } catch (firstErr) {
      if (!isQuotaExceededError(firstErr)) {
        return {
          saved: false,
          prunedCount,
          error:
            firstErr instanceof Error ? firstErr.message : "storage_write_failed",
        };
      }

      // Retry once after pruning one additional oldest remaining record
      const extraVictim = others.shift();
      if (!extraVictim) {
        return { saved: false, prunedCount, error: "quota_exceeded" };
      }

      await deleteRecordIds(db, [extraVictim.sessionId]);
      prunedCount += 1;

      try {
        await putRecord(db, record);
        return { saved: true, prunedCount };
      } catch {
        return { saved: false, prunedCount, error: "quota_exceeded" };
      }
    }
  } catch (err) {
    return {
      saved: false,
      prunedCount,
      error: err instanceof Error ? err.message : "indexeddb_error",
    };
  } finally {
    db?.close();
  }
}

export async function getSessionVideo(
  sessionId: number,
  userId?: number,
): Promise<LocalInterviewVideoRecord | null> {
  if (!isIndexedDbAvailable()) {
    return null;
  }

  let db: IDBDatabase | null = null;
  try {
    db = await openDatabase();
    const record = await getRecordById(db, sessionId);
    if (!record) return null;
    if (record.userId != null && userId != null && record.userId !== userId) {
      return null;
    }
    return record;
  } catch {
    return null;
  } finally {
    db?.close();
  }
}

export async function deleteSessionVideo(sessionId: number): Promise<void> {
  if (!isIndexedDbAvailable()) {
    return;
  }

  let db: IDBDatabase | null = null;
  try {
    db = await openDatabase();
    await deleteRecordIds(db, [sessionId]);
  } catch {
    /* noop */
  } finally {
    db?.close();
  }
}

export async function getLocalVideoUsage(
  userId?: number,
): Promise<LocalStorageUsage> {
  const emptyUsage: LocalStorageUsage = {
    count: 0,
    totalBytes: 0,
    maxCount: MAX_LOCAL_VIDEOS,
    maxBytes: MAX_LOCAL_VIDEO_TOTAL_BYTES,
  };

  if (!isIndexedDbAvailable()) {
    return emptyUsage;
  }

  let db: IDBDatabase | null = null;
  try {
    db = await openDatabase();
    const allRecords = await getAllRecords(db);
    const matching =
      userId != null
        ? allRecords.filter(
            (record) => record.userId == null || record.userId === userId,
          )
        : allRecords;

    const totalBytes = matching.reduce(
      (sum, record) => sum + Math.max(0, record.sizeBytes),
      0,
    );

    return {
      count: matching.length,
      totalBytes,
      maxCount: MAX_LOCAL_VIDEOS,
      maxBytes: MAX_LOCAL_VIDEO_TOTAL_BYTES,
    };
  } catch {
    return emptyUsage;
  } finally {
    db?.close();
  }
}

export function downloadLocalVideo(record: LocalInterviewVideoRecord): void {
  if (typeof document === "undefined" || typeof URL === "undefined") {
    return;
  }

  const ext = record.mimeType.toLowerCase().includes("mp4") ? "mp4" : "webm";
  const parsedDate = new Date(record.createdAt);
  const safeDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
  const year = safeDate.getFullYear();
  const month = String(safeDate.getMonth() + 1).padStart(2, "0");
  const day = String(safeDate.getDate()).padStart(2, "0");
  const filename = `deepterview-session-${record.sessionId}-${year}${month}${day}.${ext}`;

  const objectUrl = URL.createObjectURL(record.blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
  }, 1000);
}

export function formatBytes(bytes: number): string {
  const safe = Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
  if (safe < 1024) {
    return `${Math.round(safe)} B`;
  }
  if (safe < 1024 * 1024) {
    return `${Math.round(safe / 1024)} KB`;
  }
  if (safe < 1024 * 1024 * 1024) {
    return `${(safe / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${(safe / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function formatVideoTimestamp(seconds: number): string {
  const safe = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}
