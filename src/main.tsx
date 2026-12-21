import { createRoot } from "react-dom/client";
import App from "./app/App.tsx";
import "./styles/index.css";
import { syncSandboxFromUrl } from "./app/utils/sandboxGate";
import {
  checkRealConnectivity,
  fetchAndStore,
  flushPendingSessions,
  seedFallbackIfEmpty,
  selfRepair,
} from "./app/services/syncService";

// 0. Sync optional `?sandbox=1` / `?sandbox=0` query gate before rendering
syncSandboxFromUrl();

// 1. Render the React application immediately
createRoot(document.getElementById("root")!).render(<App />);

// 2. Offline-first bootstrap:
//    - Guarantee Day-0 fallback data immediately if IndexedDB is empty (zero blank screens offline).
//    - Verify real Supabase reachability (captive-portal safe), then pull fresh data,
//      run selfRepair() as a safety net, and flush any queued offline triage sessions.
async function bootstrapOfflineCore(): Promise<void> {
  await seedFallbackIfEmpty();

  const reachable = await checkRealConnectivity({ force: true });
  if (reachable) {
    const synced = await fetchAndStore();
    await selfRepair({ skipNetworkFetch: synced });
    await flushPendingSessions();
  } else {
    await selfRepair({ skipNetworkFetch: true });
  }
}

void bootstrapOfflineCore();

// 3. Reconnect handler: verify actual reachability before flushing outbox & resyncing
window.addEventListener("online", () => {
  void (async () => {
    const reachable = await checkRealConnectivity({ force: true });
    if (!reachable) return;
    await flushPendingSessions();
    const synced = await fetchAndStore();
    await selfRepair({ skipNetworkFetch: synced });
  })();
});

// 4. Request persistent browser storage so IndexedDB is protected from eviction
if (navigator.storage?.persist) {
  void navigator.storage.persist();
}
