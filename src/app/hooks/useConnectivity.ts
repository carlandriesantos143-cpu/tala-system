import { useEffect, useState, useCallback } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../services/localDB";
import {
  CONNECTIVITY_EVENT,
  SIMULATED_OFFLINE_EVENT,
  checkRealConnectivity,
  getCachedConnectivity,
  isSimulatedOffline,
  setSimulatedOffline,
} from "../services/syncService";
import {
  SANDBOX_CHANGED_EVENT,
  isSandboxUnlocked,
} from "../utils/sandboxGate";

/**
 * Tracks verified connectivity (navigator.onLine + lightweight Supabase ping
 * + interactive Simulated Offline override).
 */
export function useConnectivity(): boolean {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    getCachedConnectivity(),
  );

  useEffect(() => {
    let active = true;

    const verify = async (force = false) => {
      const reachable = await checkRealConnectivity({ force });
      if (active) setIsOnline(reachable);
    };

    const onConnectivityEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ online: boolean }>).detail;
      if (detail && typeof detail.online === "boolean") {
        setIsOnline(detail.online);
      }
    };

    const onSimulatedChange = (event: Event) => {
      const detail = (event as CustomEvent<{ enabled: boolean }>).detail;
      if (detail?.enabled) {
        setIsOnline(false);
      } else {
        void verify(true);
      }
    };

    const onBrowserOnline = () => {
      if (!isSimulatedOffline()) {
        void verify(true);
      }
    };

    const onBrowserOffline = () => {
      setIsOnline(false);
    };

    void verify(false);
    window.addEventListener(CONNECTIVITY_EVENT, onConnectivityEvent);
    window.addEventListener(SIMULATED_OFFLINE_EVENT, onSimulatedChange);
    window.addEventListener("online", onBrowserOnline);
    window.addEventListener("offline", onBrowserOffline);

    return () => {
      active = false;
      window.removeEventListener(CONNECTIVITY_EVENT, onConnectivityEvent);
      window.removeEventListener(SIMULATED_OFFLINE_EVENT, onSimulatedChange);
      window.removeEventListener("online", onBrowserOnline);
      window.removeEventListener("offline", onBrowserOffline);
    };
  }, []);

  return isOnline;
}

/**
 * Extended offline hook exposing Simulated Offline controls and live Dexie
 * outbox queue count for resident trust bars and recruiter demos.
 */
export function useOfflineStatus() {
  const isOnline = useConnectivity();
  const [simulatedOffline, setSimState] = useState<boolean>(() =>
    isSimulatedOffline(),
  );
  const pendingOutboxCount =
    useLiveQuery(() => db.pendingSessions.count(), []) ?? 0;

  useEffect(() => {
    const onSimulatedChange = (event: Event) => {
      const detail = (event as CustomEvent<{ enabled: boolean }>).detail;
      if (detail && typeof detail.enabled === "boolean") {
        setSimState(detail.enabled);
      }
    };
    const onSandboxChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ unlocked: boolean }>).detail;
      if (detail && !detail.unlocked) {
        setSimState(false);
      }
    };
    window.addEventListener(SIMULATED_OFFLINE_EVENT, onSimulatedChange);
    window.addEventListener(SANDBOX_CHANGED_EVENT, onSandboxChanged);
    return () => {
      window.removeEventListener(SIMULATED_OFFLINE_EVENT, onSimulatedChange);
      window.removeEventListener(SANDBOX_CHANGED_EVENT, onSandboxChanged);
    };
  }, []);

  const toggleSimulatedOffline = useCallback(async (next?: boolean) => {
    const target = typeof next === "boolean" ? next : !isSimulatedOffline();
    return setSimulatedOffline(target);
  }, []);

  return {
    isOnline,
    simulatedOffline,
    pendingOutboxCount,
    toggleSimulatedOffline,
  };
}

/**
 * Reactive gate for recruiter/QA sandbox tools (`?sandbox=1` / `?sandbox=0`).
 * Pass `useLocation().search` inside routed views so URL param changes update
 * immediately across client-side navigations.
 */
export function useSandboxUnlocked(search?: string): boolean {
  const [unlocked, setUnlocked] = useState<boolean>(() =>
    isSandboxUnlocked(search),
  );

  useEffect(() => {
    setUnlocked(isSandboxUnlocked(search));
  }, [search]);

  useEffect(() => {
    const onSandboxChange = (event: Event) => {
      const detail = (event as CustomEvent<{ unlocked: boolean }>).detail;
      if (detail && typeof detail.unlocked === "boolean") {
        setUnlocked(detail.unlocked);
      }
    };
    window.addEventListener(SANDBOX_CHANGED_EVENT, onSandboxChange);
    return () => {
      window.removeEventListener(SANDBOX_CHANGED_EVENT, onSandboxChange);
    };
  }, []);

  return unlocked;
}
