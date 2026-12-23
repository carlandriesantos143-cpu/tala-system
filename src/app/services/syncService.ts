import type { Table } from "dexie";
import { supabase } from "@/app/utils/supabase/client";
import { projectId, publicAnonKey } from "@/app/utils/supabase/info";
import {
  FALLBACK_ALERTS,
  FALLBACK_ARTICLES,
  FALLBACK_CONTACTS,
  FALLBACK_TRIAGE_CONFIG,
} from "@/app/constants/fallbackSeed";
import { db, type PendingTriageSession } from "./localDB";
import {
  SIMULATED_OFFLINE_KEY,
  isSandboxUnlocked,
} from "@/app/utils/sandboxGate";

// localStorage / sessionStorage keys and custom window events.
export const LAST_SYNC_KEY = "tala_last_sync";
export { SIMULATED_OFFLINE_KEY };
export const SYNCED_EVENT = "tala:synced";
export const CONNECTIVITY_EVENT = "tala:connectivity";
export const SIMULATED_OFFLINE_EVENT = "tala:simulated-offline";

type QueryResult<T> = { data: T[] | null; error: { message: string } | null };

export function isSimulatedOffline(): boolean {
  try {
    if (!isSandboxUnlocked()) return false;
    return (
      typeof sessionStorage !== "undefined" &&
      sessionStorage.getItem(SIMULATED_OFFLINE_KEY) === "1"
    );
  } catch {
    return false;
  }
}

export async function setSimulatedOffline(
  enabled: boolean,
): Promise<{ online: boolean; flushedCount: number }> {
  if (enabled && !isSandboxUnlocked()) {
    const reachable = await checkRealConnectivity({ force: false });
    return { online: reachable, flushedCount: 0 };
  }
  try {
    if (typeof sessionStorage !== "undefined") {
      if (enabled) sessionStorage.setItem(SIMULATED_OFFLINE_KEY, "1");
      else sessionStorage.removeItem(SIMULATED_OFFLINE_KEY);
    }
  } catch {
    // ignore storage errors
  }

  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent(SIMULATED_OFFLINE_EVENT, { detail: { enabled } }),
    );
  }

  if (enabled) {
    notifyConnectivity(false);
    return { online: false, flushedCount: 0 };
  }

  const reachable = await checkRealConnectivity({ force: true });
  if (!reachable) {
    return { online: false, flushedCount: 0 };
  }

  const flushedCount = await flushPendingSessions();
  void fetchAndStore();
  return { online: true, flushedCount };
}

// ── Real Connectivity Ping (Captive-Portal / Zero-Load Safe) ────────────
// navigator.onLine alone returns true behind captive portals or zero-load mobile
// data. Perform a lightweight, short-timeout HEAD ping to Supabase REST before
// trusting network availability so the UI falls back to IndexedDB immediately.
const CONNECTIVITY_CACHE_MS = 5000;
let lastConnectivityResult: boolean =
  typeof navigator !== "undefined" ? navigator.onLine : true;
let lastConnectivityCheckedAt = 0;
let inFlightConnectivityCheck: Promise<boolean> | null = null;

function notifyConnectivity(online: boolean): void {
  lastConnectivityResult = online;
  lastConnectivityCheckedAt = Date.now();
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent(CONNECTIVITY_EVENT, { detail: { online } }),
    );
  }
}

export function getCachedConnectivity(): boolean {
  if (isSimulatedOffline()) return false;
  if (typeof navigator !== "undefined" && !navigator.onLine) return false;
  return lastConnectivityResult;
}

export async function checkRealConnectivity(options?: {
  timeoutMs?: number;
  force?: boolean;
}): Promise<boolean> {
  const timeoutMs = options?.timeoutMs ?? 3500;
  const force = options?.force ?? false;

  if (isSimulatedOffline()) {
    notifyConnectivity(false);
    return false;
  }

  if (typeof navigator !== "undefined" && !navigator.onLine) {
    notifyConnectivity(false);
    return false;
  }

  const now = Date.now();
  if (!force && now - lastConnectivityCheckedAt < CONNECTIVITY_CACHE_MS) {
    return lastConnectivityResult;
  }

  if (inFlightConnectivityCheck) {
    return inFlightConnectivityCheck;
  }

  inFlightConnectivityCheck = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const pingUrl = `https://${projectId}.supabase.co/rest/v1/triage_config?select=id&limit=1`;
      const response = await fetch(pingUrl, {
        method: "HEAD",
        headers: {
          apikey: publicAnonKey,
          Authorization: `Bearer ${publicAnonKey}`,
        },
        cache: "no-store",
        redirect: "error",
        signal: controller.signal,
      });
      const reachable = response.ok;
      notifyConnectivity(reachable);
      return reachable;
    } catch {
      notifyConnectivity(false);
      return false;
    } finally {
      clearTimeout(timer);
      inFlightConnectivityCheck = null;
    }
  })();

  return inFlightConnectivityCheck;
}

// ── Day-0 Bundled Fallback Seeding ──────────────────────────────────────
// Ensures a first-ever offline open (or browser storage eviction while offline)
// populates any empty IndexedDB table with verifiable public health defaults.
export async function seedFallbackIfEmpty(): Promise<boolean> {
  const [articleCount, alertCount, contactCount, triageCount] =
    await Promise.all([
      db.articles.count(),
      db.alerts.count(),
      db.contacts.count(),
      db.triageConfig.count(),
    ]);

  if (
    articleCount > 0 &&
    alertCount > 0 &&
    contactCount > 0 &&
    triageCount > 0
  ) {
    return false;
  }

  await db.transaction(
    "rw",
    [db.articles, db.alerts, db.contacts, db.triageConfig],
    async () => {
      if (articleCount === 0) await db.articles.bulkPut(FALLBACK_ARTICLES);
      if (alertCount === 0) await db.alerts.bulkPut(FALLBACK_ALERTS);
      if (contactCount === 0) await db.contacts.bulkPut(FALLBACK_CONTACTS);
      if (triageCount === 0) await db.triageConfig.put(FALLBACK_TRIAGE_CONFIG);
    },
  );

  console.info("[TALA Offline] Seeded empty IndexedDB tables from Day-0 fallback.");
  return true;
}

// Reconcile one Dexie table against fresh server data inside a single transaction.
// If the fetch failed (offline/server error), preserve the local cache untouched.
async function reconcileTable<T>(
  table: Table<T, string>,
  result: QueryResult<T>,
  options?: { preserveIfEmpty?: boolean },
): Promise<boolean> {
  if (result.error) {
    console.warn(
      `[TALA Sync] Skipped '${table.name}' reconcile (fetch error):`,
      result.error.message,
    );
    return false;
  }
  const rows = result.data ?? [];
  if (rows.length === 0 && options?.preserveIfEmpty) {
    return true;
  }
  await db.transaction("rw", table, async () => {
    await table.clear();
    if (rows.length) await table.bulkPut(rows);
  });
  return true;
}

// ── Pull Supabase -> IndexedDB ──────────────────────────────────────────
export async function fetchAndStore(options?: {
  forceCheck?: boolean;
}): Promise<boolean> {
  const reachable = await checkRealConnectivity({
    force: options?.forceCheck ?? false,
  });
  if (!reachable) {
    return false;
  }

  try {
    const [articles, alerts, contacts, triage] = await Promise.all([
      supabase.from("health_articles").select("*").eq("status", "Published"),
      supabase.from("health_alerts").select("*").eq("status", "Active"),
      supabase.from("emergency_contacts").select("*").eq("status", "Active"),
      supabase
        .from("triage_config")
        .select("*")
        .order("updated_at", { ascending: false })
        .limit(1),
    ]);

    const okArticles = await reconcileTable(
      db.articles,
      articles as QueryResult<any>,
    );
    const okAlerts = await reconcileTable(
      db.alerts,
      alerts as QueryResult<any>,
    );
    const okContacts = await reconcileTable(
      db.contacts,
      contacts as QueryResult<any>,
    );
    // Keep Day-0 fallback triage config if the remote table has 0 rows so
    // TriageFlow never renders a broken empty screen.
    const okTriage = await reconcileTable(
      db.triageConfig,
      triage as QueryResult<any>,
      { preserveIfEmpty: true },
    );

    const reachedServer = okArticles || okAlerts || okContacts || okTriage;
    if (reachedServer) {
      localStorage.setItem(LAST_SYNC_KEY, new Date().toISOString());
      window.dispatchEvent(new Event(SYNCED_EVENT));
    }

    return reachedServer;
  } catch (err) {
    console.error("[TALA Sync] fetchAndStore failed:", err);
    notifyConnectivity(false);
    return false;
  }
}

/**
 * Non-blocking cache refresh triggered after live Admin mutations so the
 * same-device Resident `/app` Dexie cache stays immediately up to date
 * without disrupting the Admin confirmation toast.
 */
export function refreshResidentCacheInBackground(): void {
  void fetchAndStore({ forceCheck: true }).catch((err) => {
    console.warn("[TALA Sync] Background resident cache refresh failed:", err);
  });
}

// ── Throttled Auto-Sync Trigger ─────────────────────────────────────────
let lastEligibleSyncAt = 0;
export async function syncIfEligible(minIntervalMs = 8000): Promise<void> {
  const now = Date.now();
  if (now - lastEligibleSyncAt < minIntervalMs) return;
  const reachable = await checkRealConnectivity();
  if (!reachable) return;
  lastEligibleSyncAt = now;
  await fetchAndStore();
  await flushPendingSessions();
}

// ── Triage Session Outbox (Offline-Durable Anonymous Logging) ───────────
let flushing = false;

export async function queueTriageSession(
  payload: Omit<PendingTriageSession, "id">,
): Promise<void> {
  try {
    await db.pendingSessions.add(payload);
  } catch (err) {
    console.error("[TALA Outbox] Failed to queue session:", err);
    return;
  }
  const reachable = await checkRealConnectivity();
  if (reachable) void flushPendingSessions();
}

export async function flushPendingSessions(): Promise<number> {
  if (flushing) return 0;
  const reachable = await checkRealConnectivity();
  if (!reachable) return 0;

  flushing = true;
  let flushedCount = 0;
  try {
    const pending = await db.pendingSessions.toArray();
    if (pending.length === 0) return 0;

    for (const row of pending) {
      const { id, ...payload } = row;
      const { error } = await supabase
        .from("triage_sessions")
        .insert([payload]);
      if (error) {
        console.error(
          "[TALA Outbox] Flush failed, will retry later:",
          error.message,
        );
        break;
      }
      if (id !== undefined) {
        await db.pendingSessions.delete(id);
        flushedCount++;
      }
    }
    return flushedCount;
  } catch (err) {
    console.error("[TALA Outbox] Flush error:", err);
    return flushedCount;
  } finally {
    flushing = false;
  }
}

// ── Self-Repair: Recover Evicted or Empty IndexedDB Stores ──────────────
// Checks all 4 resident content stores (articles, alerts, contacts, triageConfig).
// If online and reachable, tries Supabase first; if offline or any store remains
// empty, seeds from the bundled Day-0 fallback so residents never hit a dead end.
export async function selfRepair(options?: {
  skipNetworkFetch?: boolean;
}): Promise<void> {
  const [articleCount, alertCount, contactCount, triageCount] =
    await Promise.all([
      db.articles.count(),
      db.alerts.count(),
      db.contacts.count(),
      db.triageConfig.count(),
    ]);

  const hasEmptyStore =
    articleCount === 0 ||
    alertCount === 0 ||
    contactCount === 0 ||
    triageCount === 0;

  if (!hasEmptyStore) return;

  if (!options?.skipNetworkFetch) {
    const reachable = await checkRealConnectivity();
    if (reachable) {
      console.info(
        "[TALA Self-Repair] Empty local store detected while online. Re-syncing...",
      );
      await fetchAndStore();
    }
  }

  // Guarantee zero blank screens offline or if any remote table is empty.
  await seedFallbackIfEmpty();
}
