import { authSession } from "./api";
import { findReport } from "./sessionAnalysisPipeline";
import { sessionService } from "../services/sessionService";
import type {
  SessionDetail,
  SessionListItem,
  SessionReport,
  SessionStatus,
} from "../types";

const CACHE_TTL_MS = 60_000;

interface CacheEntry<T> {
  data: T;
  fetchedAt: number;
}

export interface SessionViewData {
  detail: SessionDetail;
  report: SessionReport | null;
}

let cachedForSession: string | null = null;
const listCache = new Map<string, CacheEntry<SessionListItem[]>>();
const listInFlight = new Map<string, Promise<SessionListItem[]>>();
const detailCache = new Map<string, CacheEntry<SessionViewData>>();
const detailInFlight = new Map<string, Promise<SessionViewData>>();

function ensureSessionScope(): string {
  const current = authSession();
  if (cachedForSession !== current) {
    listCache.clear();
    listInFlight.clear();
    detailCache.clear();
    detailInFlight.clear();
    cachedForSession = current;
  }
  return current;
}

function listKey(days: number | null, categoryId: number | null): string {
  return `${days ?? "all"}:${categoryId ?? "all"}`;
}

function detailKey(sessionId: number, lang: string): string {
  return `${sessionId}:${lang}`;
}

export function clearDashboardCache(): void {
  listCache.clear();
  listInFlight.clear();
  detailCache.clear();
  detailInFlight.clear();
  cachedForSession = authSession();
}

export function invalidateSessionList(): void {
  ensureSessionScope();
  listCache.clear();
  listInFlight.clear();
}

export function invalidateSessionDetail(sessionId: number): void {
  ensureSessionScope();
  const prefix = `${sessionId}:`;
  for (const key of detailCache.keys()) {
    if (key.startsWith(prefix)) detailCache.delete(key);
  }
  for (const key of detailInFlight.keys()) {
    if (key.startsWith(prefix)) detailInFlight.delete(key);
  }
}

export function removeCachedSession(sessionId: number): void {
  ensureSessionScope();
  for (const [key, entry] of listCache.entries()) {
    const next = entry.data.filter((item) => item.sessionId !== sessionId);
    if (next.length !== entry.data.length) {
      listCache.set(key, { data: next, fetchedAt: entry.fetchedAt });
    }
  }
  invalidateSessionDetail(sessionId);
}

export function getCachedSessions(
  days: number | null,
  categoryId: number | null,
): SessionListItem[] | null {
  ensureSessionScope();
  const entry = listCache.get(listKey(days, categoryId));
  return entry ? entry.data : null;
}

export function isSessionListFresh(
  days: number | null,
  categoryId: number | null,
): boolean {
  ensureSessionScope();
  const entry = listCache.get(listKey(days, categoryId));
  return Boolean(entry && Date.now() - entry.fetchedAt < CACHE_TTL_MS);
}

export function fetchSessionsCached(
  days: number | null,
  categoryId: number | null,
  options?: { force?: boolean },
): Promise<SessionListItem[]> {
  const session = ensureSessionScope();
  const key = listKey(days, categoryId);

  if (!options?.force) {
    const inFlight = listInFlight.get(key);
    if (inFlight) return inFlight;
  }

  const request = sessionService
    .getSessions(0, 50, undefined, categoryId ?? undefined, days ?? undefined)
    .then(({ content }) => {
      if (authSession() === session) {
        listCache.set(key, { data: content, fetchedAt: Date.now() });
      }
      return content;
    })
    .finally(() => {
      if (listInFlight.get(key) === request) {
        listInFlight.delete(key);
      }
    });

  listInFlight.set(key, request);
  return request;
}

export function prefetchDefaultSessions(): void {
  if (!localStorage.getItem("accesstoken")) return;
  let savedDays: string | null = null;
  let savedCategory: string | null = null;
  try {
    savedDays = sessionStorage.getItem("historyFilters.days");
    savedCategory = sessionStorage.getItem("historyFilters.category");
  } catch {
    /* ignore sessionStorage access errors */
  }

  const parsedDays =
    savedDays && savedDays !== "all" && savedDays !== "null"
      ? parseInt(savedDays, 10)
      : null;
  const parsedCategory =
    savedCategory && savedCategory !== "all" && savedCategory !== "null"
      ? parseInt(savedCategory, 10)
      : null;

  const days = parsedDays != null && !Number.isNaN(parsedDays) ? parsedDays : null;
  const categoryId =
    parsedCategory != null && !Number.isNaN(parsedCategory)
      ? parsedCategory
      : null;

  if (isSessionListFresh(days, categoryId)) return;
  void fetchSessionsCached(days, categoryId).catch(() => {
    /* silent background prefetch */
  });
}

export function getCachedSessionView(
  sessionId: number | null,
  lang: string,
): SessionViewData | null {
  if (!sessionId) return null;
  ensureSessionScope();
  const entry = detailCache.get(detailKey(sessionId, lang));
  return entry ? entry.data : null;
}

export function isSessionViewFresh(
  sessionId: number | null,
  lang: string,
): boolean {
  if (!sessionId) return false;
  ensureSessionScope();
  const entry = detailCache.get(detailKey(sessionId, lang));
  return Boolean(entry && Date.now() - entry.fetchedAt < CACHE_TTL_MS);
}

export function fetchSessionViewCached(
  sessionId: number,
  lang: string,
  status: SessionStatus,
  options?: { force?: boolean },
): Promise<SessionViewData> {
  const session = ensureSessionScope();
  const key = detailKey(sessionId, lang);

  if (!options?.force) {
    const inFlight = detailInFlight.get(key);
    if (inFlight) return inFlight;
  }

  const request = Promise.all([
    sessionService.getSessionDetail(sessionId, lang),
    status === "COMPLETED" ? findReport(sessionId) : Promise.resolve(null),
  ])
    .then(([detail, report]) => {
      if (detail.sessionId !== sessionId || (report && report.sessionId !== sessionId)) {
        throw new Error("Session mismatch");
      }
      const data: SessionViewData = { detail, report };
      if (authSession() === session) {
        detailCache.set(key, { data, fetchedAt: Date.now() });
      }
      return data;
    })
    .finally(() => {
      if (detailInFlight.get(key) === request) {
        detailInFlight.delete(key);
      }
    });

  detailInFlight.set(key, request);
  return request;
}

export function updateCachedSessionItem(
  sessionId: number,
  updater: (item: SessionListItem) => SessionListItem,
): void {
  ensureSessionScope();
  for (const [key, entry] of listCache.entries()) {
    let changed = false;
    const next = entry.data.map((item) => {
      if (item.sessionId !== sessionId) return item;
      changed = true;
      return updater(item);
    });
    if (changed) {
      listCache.set(key, { data: next, fetchedAt: entry.fetchedAt });
    }
  }
}

export function updateCachedSessionShare(
  sessionId: number,
  patch: { shareToken: string; shareEnabled: boolean },
): void {
  ensureSessionScope();
  const prefix = `${sessionId}:`;
  for (const [key, entry] of detailCache.entries()) {
    if (!key.startsWith(prefix)) continue;
    detailCache.set(key, {
      data: {
        ...entry.data,
        detail: { ...entry.data.detail, ...patch },
      },
      fetchedAt: entry.fetchedAt,
    });
  }
}
