import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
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
  resetDemoSandbox,
} from "../services/demoSandbox";

const DEMO_ROLE_STORAGE_KEY = "tala_demo_role";

export interface BHWUser {
  id: string;
  full_name: string;
  email: string;
  barangay: string;
  avatar_url?: string;
  role: UserRole;
  is_active: boolean;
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

  const clearAuthNotice = useCallback(() => setAuthNotice(null), []);

  /**
   * Loads and validates the staff member's `bhw_users` row.
   * Fail-closed security: if the row is missing, has `is_active === false`,
   * or has an unrecognized role, signs the user out immediately so deactivated
   * accounts cannot access the admin portal.
   */
  const loadAndValidateProfile = useCallback(
    async (userId: string): Promise<{ ok: boolean; error?: string }> => {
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
        ])) as { data: Record<string, unknown> | null; error: { message: string } | null };

        if (error) {
          console.error("[TALA Auth] Failed to verify staff profile:", error.message);
          await supabase.auth.signOut();
          setUser(null);
          setIsDemoMode(false);
          setAuthNotice(DEACTIVATED_ACCOUNT_MESSAGE);
          return { ok: false, error: DEACTIVATED_ACCOUNT_MESSAGE };
        }

        const parsedRole = normalizeUserRole(data?.role);
        const isActive = data?.is_active === true;

        if (!data || !isActive || !parsedRole) {
          await supabase.auth.signOut();
          setUser(null);
          setIsDemoMode(false);
          setAuthNotice(DEACTIVATED_ACCOUNT_MESSAGE);
          return { ok: false, error: DEACTIVATED_ACCOUNT_MESSAGE };
        }

        const validatedUser: BHWUser = {
          id: String(data.id),
          full_name: String(data.full_name || data.email || "Staff Member"),
          email: String(data.email || ""),
          barangay: String(data.barangay || "Demo Community"),
          avatar_url:
            typeof data.avatar_url === "string" ? data.avatar_url : undefined,
          role: parsedRole,
          is_active: true,
        };

        setUser(validatedUser);
        setIsDemoMode(false);
        setAuthNotice(null);
        return { ok: true };
      } catch (err) {
        console.error("[TALA Auth] Profile verification timeout or error:", err);
        // Fail closed: do not grant admin access without a verified active profile.
        setUser(null);
        return {
          ok: false,
          error: "Could not verify staff account status. Please check your connection.",
        };
      }
    },
    [],
  );

  useEffect(() => {
    let mounted = true;

    const initAuth = async () => {
      try {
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
          (resolve) => setTimeout(() => resolve({ data: { session: null } }), 5000),
        );

        const {
          data: { session },
        } = await Promise.race([sessionPromise, timeoutPromise]);

        if (session?.user && mounted) {
          await loadAndValidateProfile(session.user.id);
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
        await loadAndValidateProfile(session.user.id);
      } else if (event === "SIGNED_OUT") {
        setUser(null);
        setIsDemoMode(false);
      }
    });

    const handleVisibilityChange = async () => {
      if (readStoredDemoRole()) return;
      if (document.visibilityState === "visible") {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (session?.user) {
          await loadAndValidateProfile(session.user.id);
        }
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      mounted = false;
      subscription.unsubscribe();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [loadAndValidateProfile]);

  const enterDemoMode = useCallback((role: UserRole) => {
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
        // Exit demo sandbox before real Supabase sign-in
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
        if (!data.user) return { success: false, error: "Login failed. Try again." };

        const verified = await loadAndValidateProfile(data.user.id);
        if (!verified.ok) {
          return {
            success: false,
            error: verified.error || DEACTIVATED_ACCOUNT_MESSAGE,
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
