import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
  type ReactNode,
} from "react";
import { supabase } from "../utils/supabase/client";
import {
  DEACTIVATED_ACCOUNT_MESSAGE,
  isActiveStaffAccount,
  normalizeUserRole,
  type UserRole,
} from "../utils/permissions";
import {
  getDemoActorProfile,
  demoSandbox,
  resetDemoSandbox,
} from "../services/demoSandbox";
import {
  DEMO_ROLE_STORAGE_KEY,
  SANDBOX_CHANGED_EVENT,
  isSandboxUnlocked,
  syncSandboxFromUrl,
} from "../utils/sandboxGate";

export interface BHWUser {
  id: string;
  full_name: string;
  email: string;
  barangay: string;
  avatar_url?: string;
  role: UserRole;
  is_active: boolean;
}

export type ProfileCheckOutcome =
  | { status: "active"; user: BHWUser }
  | { status: "deactivated"; error: string }
  | { status: "transient_error"; error: string };

export const CONNECTION_VERIFY_ERROR_MESSAGE =
  "Could not verify staff account status. Please check your connection.";

/**
 * Pure classification of a `bhw_users` verification result so offline/network
 * or transient DB errors are NEVER misclassified as account deactivation.
 */
export function classifyProfileVerification(params: {
  data: Record<string, unknown> | null;
  error: { message?: string; code?: string; status?: number } | null;
  thrownError?: unknown;
}): ProfileCheckOutcome {
  if (params.thrownError) {
    return {
      status: "transient_error",
      error: CONNECTION_VERIFY_ERROR_MESSAGE,
    };
  }

  if (params.error) {
    // Only explicit PostgREST empty-row code (PGRST116) indicates missing/RLS-hidden row.
    // Network failures, 5xx, timeouts, or JWT transport errors are transient.
    if (params.error.code === "PGRST116") {
      return {
        status: "deactivated",
        error: DEACTIVATED_ACCOUNT_MESSAGE,
      };
    }
    return {
      status: "transient_error",
      error: CONNECTION_VERIFY_ERROR_MESSAGE,
    };
  }

  const parsedRole = normalizeUserRole(params.data?.role);
  const isActive = params.data?.is_active === true;

  if (!params.data || !isActive || !parsedRole) {
    return {
      status: "deactivated",
      error: DEACTIVATED_ACCOUNT_MESSAGE,
    };
  }

  return {
    status: "active",
    user: {
      id: String(params.data.id),
      full_name: String(
        params.data.full_name || params.data.email || "Staff Member",
      ),
      email: String(params.data.email || ""),
      barangay: String(params.data.barangay || ""),
      avatar_url:
        typeof params.data.avatar_url === "string"
          ? params.data.avatar_url
          : undefined,
      role: parsedRole,
      is_active: true,
    },
  };
}

/**
 * Resolves the next `BHWUser | null` state given a profile check outcome and
 * whether an existing verified session should be preserved on transient/offline errors.
 */
export function resolveSessionAfterProfileCheck(params: {
  outcome: ProfileCheckOutcome;
  currentUser: BHWUser | null;
  preserveOnTransientError: boolean;
}): {
  nextUser: BHWUser | null;
  shouldSignOut: boolean;
  notice: string | null;
  ok: boolean;
  error?: string;
} {
  const { outcome, currentUser, preserveOnTransientError } = params;

  if (outcome.status === "active") {
    return {
      nextUser: outcome.user,
      shouldSignOut: false,
      notice: null,
      ok: true,
    };
  }

  if (outcome.status === "deactivated") {
    return {
      nextUser: null,
      shouldSignOut: true,
      notice: outcome.error,
      ok: false,
      error: outcome.error,
    };
  }

  // Transient / offline error: never sign out or show DEACTIVATED_ACCOUNT_MESSAGE.
  if (preserveOnTransientError && currentUser) {
    return {
      nextUser: currentUser,
      shouldSignOut: false,
      notice: null,
      ok: true,
    };
  }

  return {
    nextUser: null,
    shouldSignOut: false,
    notice: null,
    ok: false,
    error: outcome.error,
  };
}

interface AuthContextType {
  user: BHWUser | null;
  role: UserRole | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isDemoMode: boolean;
  authNotice: string | null;
  clearAuthNotice: () => void;
  login: (
    email: string,
    password: string,
  ) => Promise<{ success: boolean; error?: string }>;
  enterDemoMode: (role: UserRole) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

function readStoredDemoRole(): UserRole | null {
  try {
    if (!isSandboxUnlocked()) {
      sessionStorage.removeItem(DEMO_ROLE_STORAGE_KEY);
      return null;
    }
    return normalizeUserRole(sessionStorage.getItem(DEMO_ROLE_STORAGE_KEY));
  } catch {
    return null;
  }
}

function buildDemoUser(role: UserRole): BHWUser {
  const profile = getDemoActorProfile(role);
  return {
    id: profile.id,
    full_name: profile.full_name,
    email: profile.email,
    barangay: profile.barangay,
    role: profile.role,
    is_active: true,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<BHWUser | null>(null);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const userRef = useRef<BHWUser | null>(null);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  const clearAuthNotice = useCallback(() => setAuthNotice(null), []);

  /**
   * Loads and validates the staff member's `bhw_users` row.
   * - Genuine deactivation (`is_active === false` or RLS-filtered missing row):
   *   signs out immediately and surfaces `DEACTIVATED_ACCOUNT_MESSAGE`.
   * - Offline / transient network errors: NEVER signs out or shows a fake
   *   deactivation notice; preserves an already-verified session during tab focus.
   */
  const loadAndValidateProfile = useCallback(
    async (
      userId: string,
      options?: { preserveOnTransientError?: boolean },
    ): Promise<{ ok: boolean; error?: string }> => {
      const preserveOnTransientError =
        options?.preserveOnTransientError ?? false;

      if (
        typeof navigator !== "undefined" &&
        navigator.onLine === false &&
        preserveOnTransientError &&
        userRef.current
      ) {
        return { ok: true };
      }

      let outcome: ProfileCheckOutcome;
      try {
        const fetchPromise = supabase
          .from("bhw_users")
          .select("*")
          .eq("id", userId)
          .maybeSingle();
        const timeoutPromise = new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error("profile_timeout")), 5000),
        );

        const { data, error } = (await Promise.race([
          fetchPromise,
          timeoutPromise,
        ])) as {
          data: Record<string, unknown> | null;
          error: { message?: string; code?: string; status?: number } | null;
        };

        outcome = classifyProfileVerification({ data, error });
      } catch (thrownError) {
        console.error(
          "[TALA Auth] Profile verification timeout or network error:",
          thrownError,
        );
        outcome = classifyProfileVerification({
          data: null,
          error: null,
          thrownError,
        });
      }

      const resolved = resolveSessionAfterProfileCheck({
        outcome,
        currentUser: userRef.current,
        preserveOnTransientError,
      });

      if (resolved.shouldSignOut) {
        await supabase.auth.signOut();
        setIsDemoMode(false);
      }

      if (resolved.nextUser !== userRef.current) {
        setUser(resolved.nextUser);
      }
      if (resolved.ok) {
        setIsDemoMode(false);
      }
      if (resolved.notice !== null) {
        setAuthNotice(resolved.notice);
      } else if (outcome.status === "active") {
        setAuthNotice(null);
      }

      return { ok: resolved.ok, error: resolved.error };
    },
    [],
  );

  useEffect(() => {
    let mounted = true;

    const initAuth = async () => {
      try {
        syncSandboxFromUrl();
        const storedDemoRole = readStoredDemoRole();
        if (storedDemoRole) {
          if (mounted) {
            setUser(buildDemoUser(storedDemoRole));
            setIsDemoMode(true);
            setAuthNotice(null);
          }
          return;
        }

        const sessionPromise = supabase.auth.getSession();
        const timeoutPromise = new Promise<{ data: { session: null } }>(
          (resolve) =>
            setTimeout(() => resolve({ data: { session: null } }), 5000),
        );

        const {
          data: { session },
        } = await Promise.race([sessionPromise, timeoutPromise]);

        if (session?.user && mounted) {
          await loadAndValidateProfile(session.user.id, {
            preserveOnTransientError: false,
          });
        }
      } catch (err) {
        console.error("[TALA Auth] Init error:", err);
        if (mounted) setUser(null);
      } finally {
        if (mounted) setIsLoading(false);
      }
    };

    void initAuth();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (readStoredDemoRole()) return;
      if (event === "SIGNED_IN" && session?.user) {
        await loadAndValidateProfile(session.user.id, {
          preserveOnTransientError: Boolean(userRef.current),
        });
      } else if (event === "SIGNED_OUT") {
        setUser(null);
        setIsDemoMode(false);
      }
    });

    const handleVisibilityChange = async () => {
      if (readStoredDemoRole()) return;
      if (document.visibilityState !== "visible") return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        return;
      }
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (session?.user) {
          await loadAndValidateProfile(session.user.id, {
            preserveOnTransientError: true,
          });
        }
      } catch (err) {
        console.warn("[TALA Auth] Skipping tab-focus recheck while offline:", err);
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    const handleProfileUpdated = () => {
      const current = userRef.current;
      if (!current) return;
      const demoRole = readStoredDemoRole();
      if (demoRole) {
        const refreshed = demoSandbox
          .getStaff()
          .find((s) => s.id === current.id);
        if (refreshed) {
          setUser((prev) =>
            prev
              ? {
                  ...prev,
                  full_name: refreshed.full_name,
                  barangay: refreshed.barangay,
                }
              : prev,
          );
        }
        return;
      }
      void loadAndValidateProfile(current.id, {
        preserveOnTransientError: true,
      });
    };
    window.addEventListener("profileUpdated", handleProfileUpdated);

    const handleSandboxChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ unlocked: boolean }>).detail;
      if (detail && !detail.unlocked) {
        resetDemoSandbox();
        setIsDemoMode((wasDemo) => {
          if (wasDemo) {
            setUser(null);
          }
          return false;
        });
      }
    };
    window.addEventListener(SANDBOX_CHANGED_EVENT, handleSandboxChanged);

    return () => {
      mounted = false;
      subscription.unsubscribe();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("profileUpdated", handleProfileUpdated);
      window.removeEventListener(SANDBOX_CHANGED_EVENT, handleSandboxChanged);
    };
  }, [loadAndValidateProfile]);

  const enterDemoMode = useCallback((role: UserRole) => {
    if (!isSandboxUnlocked()) return;
    try {
      sessionStorage.setItem(DEMO_ROLE_STORAGE_KEY, role);
    } catch {
      // sessionStorage unavailable; still allow in-memory demo session
    }
    setUser(buildDemoUser(role));
    setIsDemoMode(true);
    setAuthNotice(null);
    setIsLoading(false);
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      try {
        try {
          sessionStorage.removeItem(DEMO_ROLE_STORAGE_KEY);
        } catch {
          // ignore
        }
        setIsDemoMode(false);
        setAuthNotice(null);

        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password,
        });

        if (error) return { success: false, error: error.message };
        if (!data.user)
          return { success: false, error: "Login failed. Try again." };

        const verified = await loadAndValidateProfile(data.user.id, {
          preserveOnTransientError: false,
        });
        if (!verified.ok) {
          return {
            success: false,
            error: verified.error || CONNECTION_VERIFY_ERROR_MESSAGE,
          };
        }

        return { success: true };
      } catch {
        return {
          success: false,
          error: "Connection error. Please check your internet.",
        };
      }
    },
    [loadAndValidateProfile],
  );

  const logout = useCallback(async () => {
    const wasDemo = isDemoMode || readStoredDemoRole() !== null;
    try {
      sessionStorage.removeItem(DEMO_ROLE_STORAGE_KEY);
    } catch {
      // ignore
    }
    if (wasDemo) {
      resetDemoSandbox();
    } else {
      await supabase.auth.signOut();
    }
    setIsDemoMode(false);
    setUser(null);
  }, [isDemoMode]);

  const authenticated = isActiveStaffAccount(user);

  return (
    <AuthContext.Provider
      value={{
        user: authenticated ? user : null,
        role: authenticated && user ? user.role : null,
        isAuthenticated: authenticated,
        isLoading,
        isDemoMode,
        authNotice,
        clearAuthNotice,
        login,
        enterDemoMode,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
};
