import React, { useState, useEffect } from "react";
import { supabase } from "@/app/utils/supabase/client";
import {
  User,
  Lock,
  MapPin,
  Wifi,
  WifiOff,
  RefreshCw,
  CheckCircle2,
  Trash2,
  Info,
  Save,
  Edit2,
  X,
  Eye,
  EyeOff,
  AlertTriangle,
  Shield,
  Clock,
  Database,
  HardDrive,
  ChevronRight,
  XCircle,
  Bell,
} from "lucide-react";
import { toast } from "sonner";

import { db } from "../../services/localDB";
import {
  fetchAndStore,
  flushPendingSessions,
  LAST_SYNC_KEY,
  SYNCED_EVENT,
} from "../../services/syncService";
import { useConnectivity } from "../../hooks/useConnectivity";
import { useAuth } from "../../context/AuthContext";
import { demoSandbox } from "../../services/demoSandbox";
import { getRoleLabel } from "../../utils/permissions";
import {
  FIELD_LIMITS,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  focusFirstInvalidField,
  validateChangePasswordForm,
  validateProfileNameForm,
  type ChangePasswordField,
  type FieldErrors,
} from "../../utils/adminValidation";
import { TalaLogo } from "../../components/TalaLogo";
import { AccessibleModal } from "../../components/ui/AccessibleModal";

const PW_FIELD_IDS: Record<ChangePasswordField, string> = {
  current: "settings-pw-current",
  newPw: "settings-pw-newPw",
  confirm: "settings-pw-confirm",
};

interface AccountData {
  name: string;
  email: string;
  role: string;
}

const Section = ({ children }: { children: React.ReactNode }) => (
  <div className="bg-white rounded-xl border border-[#E2E8F0] overflow-hidden">
    {children}
  </div>
);

const SectionHeader = ({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: React.ElementType;
  title: string;
  description: string;
  action?: React.ReactNode;
}) => (
  <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E8F0]">
    <div className="flex items-center gap-3">
      <div className="bg-[#F8FAFC] border border-[#E2E8F0] p-2 rounded-lg">
        <Icon className="w-4 h-4 text-[#0F766E]" />
      </div>
      <div>
        <h4 className="text-[#0F172A] font-semibold text-sm">{title}</h4>
        <p className="text-[#64748B] mt-0.5 text-xs">{description}</p>
      </div>
    </div>
    {action}
  </div>
);

const Field = ({
  label,
  value,
  isLoading,
}: {
  label: string;
  value: string;
  isLoading?: boolean;
}) => (
  <div>
    <p className="text-[#64748B] mb-1 text-xs font-medium">{label}</p>
    {isLoading ? (
      <div className="h-4 w-32 bg-[#F1F5F9] rounded animate-pulse mt-1" />
    ) : (
      <p className="text-[#0F172A] text-sm">{value}</p>
    )}
  </div>
);

export function SettingsPage() {
  const { user, role, isDemoMode } = useAuth();
  const roleDisplay = getRoleLabel(role);

  // Account Profile
  const [account, setAccount] = useState<AccountData>({
    name: user?.full_name || "Staff Member",
    email: user?.email || "",
    role: roleDisplay,
  });
  const [editingAccount, setEditingAccount] = useState(false);
  const [accountDraft, setAccountDraft] = useState(account);
  const [accountError, setAccountError] = useState<string | null>(null);
  const [isSavingAccount, setIsSavingAccount] = useState(false);

  // Password
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [pwForm, setPwForm] = useState({ current: "", newPw: "", confirm: "" });
  const [showPw, setShowPw] = useState({
    current: false,
    newPw: false,
    confirm: false,
  });
  const [pwSaved, setPwSaved] = useState(false);
  const [isSavingPassword, setIsSavingPassword] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwFieldErrors, setPwFieldErrors] = useState<
    FieldErrors<ChangePasswordField>
  >({});

  // Loading state
  const [isLoading, setIsLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);

  // Sync & Cache States
  const isOnline = useConnectivity();
  const [syncing, setSyncing] = useState(false);
  const [syncStatus, setSyncStatus] = useState<"idle" | "success" | "failed">(
    "idle",
  );
  const [lastSyncTime, setLastSyncTime] = useState<Date | null>(null);
  const [storagePersisted, setStoragePersisted] = useState<
    "granted" | "best-effort" | "unsupported"
  >("best-effort");
  const [requestingPersist, setRequestingPersist] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);

  const [cacheStats, setCacheStats] = useState({
    size: "0.00 MB",
    quota: "Unknown",
    articles: 0,
    alerts: 0,
    contacts: 0,
    triage: 0,
    pendingOutbox: 0,
  });

  // Load current staff account profile (Demo Sandbox or Supabase)
  useEffect(() => {
    const fetchSettings = async () => {
      setIsLoading(true);
      try {
        if (isDemoMode && user) {
          setUserId(user.id);
          const demoRow = demoSandbox.getStaff().find((s) => s.id === user.id);
          const fetchedAccount: AccountData = {
            name: demoRow?.full_name || user.full_name,
            email: demoRow?.email || user.email,
            role: getRoleLabel(user.role),
          };
          setAccount(fetchedAccount);
          setAccountDraft(fetchedAccount);
          return;
        }

        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session?.user) return;

        const currentUserId = session.user.id;
        setUserId(currentUserId);

        const { data, error } = await supabase
          .from("bhw_users")
          .select("full_name, email, role")
          .eq("id", currentUserId)
          .single();

        if (error && error.code !== "PGRST116") throw error;

        if (data) {
          const fetchedAccount: AccountData = {
            name: data.full_name || session.user.email || "Staff Member",
            email: data.email || session.user.email || "",
            role: getRoleLabel(data.role ?? role),
          };
          setAccount(fetchedAccount);
          setAccountDraft(fetchedAccount);
        }
      } catch (err) {
        console.error("Error fetching settings:", err);
        toast.error("Failed to load account settings.");
      } finally {
        setIsLoading(false);
      }
    };

    void fetchSettings();
    void loadCacheStats();

    const savedTime = localStorage.getItem(LAST_SYNC_KEY);
    if (savedTime) setLastSyncTime(new Date(savedTime));
  }, [isDemoMode, user?.id, role]);

  const loadCacheStats = async () => {
    try {
      const [articles, alerts, contacts, triage, pendingOutbox] =
        await Promise.all([
          db.articles.count(),
          db.alerts.count(),
          db.contacts.count(),
          db.triageConfig.count(),
          db.pendingSessions.count(),
        ]);

      let sizeStr = "0.00 MB";
      let quotaStr = "Unknown";
      if (navigator.storage?.estimate) {
        const estimate = await navigator.storage.estimate();
        if (typeof estimate.usage === "number") {
          sizeStr = `${(estimate.usage / (1024 * 1024)).toFixed(2)} MB`;
        }
        if (typeof estimate.quota === "number") {
          const quotaMb = estimate.quota / (1024 * 1024);
          quotaStr =
            quotaMb >= 1024
              ? `${(quotaMb / 1024).toFixed(1)} GB`
              : `${quotaMb.toFixed(0)} MB`;
        }
      }

      if (navigator.storage?.persisted) {
        const granted = await navigator.storage.persisted();
        setStoragePersisted(granted ? "granted" : "best-effort");
      } else {
        setStoragePersisted("unsupported");
      }

      setCacheStats({
        size: sizeStr,
        quota: quotaStr,
        articles,
        alerts,
        contacts,
        triage,
        pendingOutbox,
      });
    } catch (err) {
      console.error("Failed to load cache stats", err);
    }
  };

  const handleRequestPersistence = async () => {
    if (!navigator.storage?.persist) return;
    setRequestingPersist(true);
    try {
      const granted = await navigator.storage.persist();
      setStoragePersisted(granted ? "granted" : "best-effort");
      if (granted) {
        toast.success("Persistent storage granted by browser.");
      } else {
        toast.error(
          "Browser kept best-effort storage (install PWA to improve persistence).",
        );
      }
    } finally {
      setRequestingPersist(false);
    }
  };

  useEffect(() => {
    const onSynced = () => {
      const saved = localStorage.getItem(LAST_SYNC_KEY);
      if (saved) setLastSyncTime(new Date(saved));
      void loadCacheStats();
    };
    window.addEventListener(SYNCED_EVENT, onSynced);
    return () => window.removeEventListener(SYNCED_EVENT, onSynced);
  }, []);

  // Manual Sync: strictly isolated in Demo Sandbox Mode (zero live Supabase calls)
  const handleSync = async () => {
    if (isDemoMode) {
      setSyncing(true);
      setSyncStatus("idle");
      await new Promise((resolve) => setTimeout(resolve, 250));
      setLastSyncTime(new Date());
      setSyncStatus("success");
      setSyncing(false);
      toast.success(
        "Simulated local sync complete in Demo Sandbox (no live Supabase traffic).",
      );
      return;
    }

    if (!isOnline) return;
    setSyncing(true);
    setSyncStatus("idle");

    try {
      const ok = await fetchAndStore({ forceCheck: true });
      if (ok) {
        await flushPendingSessions();
      }
      await loadCacheStats();

      if (ok) {
        const now = new Date();
        setLastSyncTime(now);
        localStorage.setItem(LAST_SYNC_KEY, now.toISOString());
        setSyncStatus("success");
        toast.success("Offline data synced successfully.");
      } else {
        setSyncStatus("failed");
        toast.error("Sync failed. Server unreachable or offline.");
      }
    } catch {
      setSyncStatus("failed");
      toast.error("Sync failed. Check your connection.");
    } finally {
      setSyncing(false);
    }
  };

  const handleClear = async () => {
    try {
      await Promise.all([
        db.articles.clear(),
        db.alerts.clear(),
        db.contacts.clear(),
        db.triageConfig.clear(),
      ]);
      await loadCacheStats();
      setShowClearConfirm(false);
      toast.success("Offline cache cleared successfully.");
    } catch {
      toast.error("Failed to clear cache.");
    }
  };

  // Save Account Display Name (validated + 0-row RLS check)
  const saveAccount = async () => {
    if (!userId) return;
    const validation = validateProfileNameForm({ full_name: accountDraft.name });
    if (!validation.ok) {
      const msg = validation.errors.full_name ?? "Invalid display name.";
      setAccountError(msg);
      focusFirstInvalidField({ full_name: "settings-display-name" }, "full_name");
      return;
    }
    const trimmedName = validation.value.full_name;

    setAccountError(null);
    setIsSavingAccount(true);
    try {
      if (isDemoMode && user) {
        demoSandbox.updateStaff(
          userId,
          { full_name: trimmedName },
          { id: user.id, email: user.email, role: user.role },
          `UPDATE own profile name to "${trimmedName}" (Sandbox)`,
        );
        const updatedAccount = { ...accountDraft, name: trimmedName };
        setAccount(updatedAccount);
        setAccountDraft(updatedAccount);
        setEditingAccount(false);
        window.dispatchEvent(new Event("profileUpdated"));
        toast.success("Account profile saved in Demo Sandbox.");
        return;
      }

      const { data, error } = await supabase
        .from("bhw_users")
        .update({ full_name: trimmedName })
        .eq("id", userId)
        .select("id");

      if (error) throw error;
      if (!data || data.length === 0) {
        throw new Error(
          "Profile update was rejected by database permissions or your session expired.",
        );
      }

      const updatedAccount = { ...accountDraft, name: trimmedName };
      setAccount(updatedAccount);
      setAccountDraft(updatedAccount);
      setEditingAccount(false);
      window.dispatchEvent(new Event("profileUpdated"));
      toast.success("Account profile updated.");
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Failed to save account profile.";
      setAccountError(msg);
      toast.error(msg);
    } finally {
      setIsSavingAccount(false);
    }
  };

  // Change Own Password (live Supabase Auth or simulated in Demo Mode)
  const savePassword = async () => {
    const validation = validateChangePasswordForm(pwForm);
    if (!validation.ok) {
      setPwFieldErrors(validation.errors);
      setPwError(null);
      focusFirstInvalidField(PW_FIELD_IDS, validation.firstErrorField);
      return;
    }
    if (isSavingPassword) return;

    setPwFieldErrors({});
    setPwError(null);
    setIsSavingPassword(true);

    try {
      if (isDemoMode && user) {
        await new Promise((resolve) => setTimeout(resolve, 250));
        demoSandbox.resetStaffPassword(user.id, {
          id: user.id,
          email: user.email,
          role: user.role,
        });
        setPwSaved(true);
        setTimeout(() => {
          setShowPasswordForm(false);
          setPwForm({ current: "", newPw: "", confirm: "" });
          setPwFieldErrors({});
          setPwSaved(false);
          toast.success(
            "Password change simulated in Demo Sandbox (no live credentials modified).",
          );
        }, 600);
        return;
      }

      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.user?.email) throw new Error("No active session.");

      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: session.user.email,
        password: validation.value.current,
      });
      if (signInError) {
        setPwFieldErrors({ current: "Current password is incorrect." });
        focusFirstInvalidField(PW_FIELD_IDS, "current");
        return;
      }

      const { error: updateError } = await supabase.auth.updateUser({
        password: validation.value.newPw,
      });
      if (updateError) throw updateError;

      setPwSaved(true);
      setTimeout(() => {
        setShowPasswordForm(false);
        setPwForm({ current: "", newPw: "", confirm: "" });
        setPwFieldErrors({});
        setPwSaved(false);
        toast.success("Password updated successfully.");
      }, 800);
    } catch (err: unknown) {
      setPwError(
        err instanceof Error ? err.message : "Failed to update password.",
      );
    } finally {
      setIsSavingPassword(false);
    }
  };

  const getRelativeTime = (date: Date | null) => {
    if (!date) return "Never synced";
    const diffMin = Math.floor((Date.now() - date.getTime()) / 60000);
    if (diffMin < 1) return "Just now";
    if (diffMin < 60) return `${diffMin} minute${diffMin > 1 ? "s" : ""} ago`;
    const diffHrs = Math.floor(diffMin / 60);
    if (diffHrs < 24) return `${diffHrs} hour${diffHrs > 1 ? "s" : ""} ago`;
    const diffDays = Math.floor(diffHrs / 24);
    return `${diffDays} day${diffDays > 1 ? "s" : ""} ago`;
  };

  const formatTimestamp = (date: Date | null) =>
    date
      ? `${date.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        })} ${date.toLocaleTimeString("en-US", {
          hour: "numeric",
          minute: "2-digit",
          hour12: true,
        })}`
      : "No server sync recorded";

  const sideNavItems = [
    { id: "account", label: "My Account Profile", icon: User },
    { id: "offline", label: "Offline & Sync", icon: Wifi },
    { id: "data", label: "Data Management", icon: Database },
    { id: "about", label: "About TALA", icon: Info },
  ];

  const [activeSection, setActiveSection] = useState("account");

  const scrollTo = (id: string) => {
    setActiveSection(id);
    document
      .getElementById(`settings-${id}`)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="flex flex-col xl:flex-row h-full overflow-hidden bg-[#F8FAFC]">
      {/* Horizontal Section Bar (< 1280px tablet & narrow screens) */}
      <nav
        aria-label="Settings sections"
        className="xl:hidden bg-white border-b border-[#E2E8F0] px-4 py-2 flex items-center gap-2 overflow-x-auto hide-scrollbar shrink-0"
      >
        {sideNavItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={isActive ? "true" : undefined}
              onClick={() => scrollTo(item.id)}
              className={`min-h-[44px] px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap transition-colors duration-150 cursor-pointer shrink-0 ${
                isActive
                  ? "bg-[#F0FDFA] text-[#0F766E] border-[#0F766E] font-semibold"
                  : "bg-white text-[#475569] border-[#E2E8F0] hover:bg-[#F8FAFC]"
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Desktop Settings sidebar nav (>= 1280px) */}
      <div className="hidden xl:flex w-60 shrink-0 border-r border-[#E2E8F0] bg-white flex-col">
        <div className="p-5 border-b border-[#E2E8F0]">
          <h2 className="text-[#0F172A] font-semibold text-sm">Settings</h2>
          <p className="text-[#64748B] mt-1 text-xs">
            Manage your account and device storage
          </p>
        </div>
        <nav aria-label="Settings sections" className="flex-1 p-3 space-y-1">
          {sideNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? "true" : undefined}
                onClick={() => scrollTo(item.id)}
                className={`w-full min-h-[44px] flex items-center gap-3 px-3.5 py-2.5 rounded-lg transition-colors duration-150 cursor-pointer text-xs font-medium ${
                  isActive
                    ? "bg-[#F8FAFC] text-[#0F766E] border border-[#E2E8F0]"
                    : "text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A] border border-transparent"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
                {isActive && (
                  <ChevronRight
                    className="w-3.5 h-3.5 ml-auto"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Main content */}
      <div className="flex-1 overflow-auto">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
          {/* ── 1. My Account Profile ── */}
          <div id="settings-account">
            <Section>
              <SectionHeader
                icon={User}
                title="My Account Profile"
                description="Your staff display name, role, and password"
                action={
                  !editingAccount ? (
                    <button
                      type="button"
                      onClick={() => {
                        setAccountDraft(account);
                        setAccountError(null);
                        setEditingAccount(true);
                      }}
                      className="min-h-[44px] flex items-center gap-1.5 px-3.5 py-2 text-[#0F766E] bg-[#F8FAFC] border border-[#E2E8F0] hover:border-[#0F766E] rounded-lg transition-colors duration-150 cursor-pointer text-xs font-medium shrink-0"
                    >
                      <Edit2 className="w-3.5 h-3.5" aria-hidden="true" /> Edit Name
                    </button>
                  ) : undefined
                }
              />
              <div className="p-6">
                {editingAccount ? (
                  <form
                    noValidate
                    onSubmit={(e) => {
                      e.preventDefault();
                      void saveAccount();
                    }}
                    className="space-y-4"
                  >
                    <div>
                      <label
                        htmlFor="settings-display-name"
                        className="block text-[#475569] mb-1.5 text-xs font-medium"
                      >
                        Display Name{" "}
                        <span className="text-[#DC2626]" aria-hidden="true">*</span>
                      </label>
                      <input
                        id="settings-display-name"
                        name="full_name"
                        type="text"
                        required
                        maxLength={FIELD_LIMITS.personName.max}
                        autoComplete="name"
                        value={accountDraft.name}
                        onChange={(e) => {
                          setAccountDraft({
                            ...accountDraft,
                            name: e.target.value,
                          });
                          if (accountError) setAccountError(null);
                        }}
                        placeholder="Enter your full name"
                        aria-invalid={Boolean(accountError)}
                        aria-describedby={
                          accountError ? "settings-display-name-error" : undefined
                        }
                        className={`w-full min-h-[44px] px-3.5 py-2.5 bg-white border rounded-lg text-sm text-[#0F172A] transition-colors ${
                          accountError
                            ? "border-[#DC2626] focus:border-[#DC2626]"
                            : "border-[#CBD5E1] focus:border-[#0F766E]"
                        }`}
                      />
                      {accountError && (
                        <p
                          id="settings-display-name-error"
                          role="alert"
                          className="text-xs text-[#B91C1C] mt-1.5"
                        >
                          {accountError}
                        </p>
                      )}
                    </div>
                    <div>
                      <p className="block text-[#64748B] mb-1.5 text-xs font-medium">
                        Email Address
                      </p>
                      <div className="px-3.5 py-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-[#64748B] text-sm font-mono">
                        {accountDraft.email || "Not set"}{" "}
                        <span className="text-[#64748B] font-sans text-xs ml-1">
                          (locked)
                        </span>
                      </div>
                    </div>
                    <div>
                      <p className="block text-[#64748B] mb-1.5 text-xs font-medium">
                        Role
                      </p>
                      <div className="px-3.5 py-2.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg text-[#64748B] text-sm">
                        {accountDraft.role}{" "}
                        <span className="text-[#64748B] text-xs ml-1">
                          (managed by Super Admin)
                        </span>
                      </div>
                    </div>
                    <div className="flex justify-end gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingAccount(false);
                          setAccountError(null);
                        }}
                        className="min-h-[44px] flex items-center gap-1.5 px-4 py-2 bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] rounded-lg hover:bg-[#F1F5F9] cursor-pointer text-xs font-medium"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" /> Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={isSavingAccount}
                        className="min-h-[44px] flex items-center gap-1.5 px-4 py-2 bg-[#0F766E] text-white rounded-lg hover:bg-[#115E59] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed text-xs font-semibold"
                      >
                        {isSavingAccount ? (
                          <>
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />{" "}
                            Saving...
                          </>
                        ) : (
                          <>
                            <Save className="w-3.5 h-3.5" aria-hidden="true" /> Save Name
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                    <Field
                      label="Display Name"
                      value={account.name}
                      isLoading={isLoading}
                    />
                    <Field
                      label="Email"
                      value={account.email}
                      isLoading={isLoading}
                    />
                    <Field
                      label="Role"
                      value={account.role}
                      isLoading={isLoading}
                    />
                  </div>
                )}
              </div>

              {/* Change My Password section */}
              <div className="border-t border-[#E2E8F0]">
                <div className="flex items-center justify-between px-6 py-4">
                  <div className="flex items-center gap-3">
                    <div className="bg-[#FFFBEB] border border-[#FDE68A] p-2 rounded-lg">
                      <Lock className="w-4 h-4 text-[#D97706]" />
                    </div>
                    <div>
                      <span className="text-[#0F172A] font-medium text-sm">
                        Change My Password
                      </span>
                      <p className="text-[#64748B] text-xs">
                        {isDemoMode
                          ? "Simulated in Demo Sandbox Mode (no live credentials modified)"
                          : "Update your staff portal sign-in password"}
                      </p>
                    </div>
                  </div>
                  {!showPasswordForm && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowPasswordForm(true);
                        setPwError(null);
                        setPwFieldErrors({});
                      }}
                      className="min-h-[44px] px-3.5 py-2 text-[#0F172A] bg-white border border-[#E2E8F0] hover:border-[#0F766E] rounded-lg transition-colors duration-150 cursor-pointer text-xs font-medium shrink-0"
                    >
                      Change Password
                    </button>
                  )}
                </div>
                {showPasswordForm && (
                  <form
                    noValidate
                    onSubmit={(e) => {
                      e.preventDefault();
                      void savePassword();
                    }}
                    className="px-6 pb-6 space-y-4"
                  >
                    {(
                      [
                        {
                          key: "current" as const,
                          label: "Current Password",
                          autoComplete: "current-password",
                          minLength: undefined,
                        },
                        {
                          key: "newPw" as const,
                          label: "New Password (8–128 characters)",
                          autoComplete: "new-password",
                          minLength: PASSWORD_MIN_LENGTH,
                        },
                        {
                          key: "confirm" as const,
                          label: "Confirm New Password",
                          autoComplete: "new-password",
                          minLength: PASSWORD_MIN_LENGTH,
                        },
                      ] as const
                    ).map((f) => {
                      const fieldErr = pwFieldErrors[f.key];
                      const errorId = `settings-pw-${f.key}-error`;
                      return (
                        <div key={f.key}>
                          <label
                            htmlFor={`settings-pw-${f.key}`}
                            className="block text-[#475569] mb-1.5 text-xs font-medium"
                          >
                            {f.label}{" "}
                            <span className="text-[#DC2626]" aria-hidden="true">*</span>
                          </label>
                          <div className="relative">
                            <input
                              id={`settings-pw-${f.key}`}
                              name={f.key}
                              required
                              minLength={f.minLength}
                              maxLength={PASSWORD_MAX_LENGTH}
                              autoComplete={f.autoComplete}
                              placeholder={f.label}
                              type={showPw[f.key] ? "text" : "password"}
                              value={pwForm[f.key]}
                              onChange={(e) => {
                                setPwForm({ ...pwForm, [f.key]: e.target.value });
                                if (pwError) setPwError(null);
                                if (pwFieldErrors[f.key]) {
                                  setPwFieldErrors((prev) => ({
                                    ...prev,
                                    [f.key]: undefined,
                                  }));
                                }
                              }}
                              aria-invalid={Boolean(fieldErr)}
                              aria-describedby={fieldErr ? errorId : undefined}
                              className={`w-full min-h-[44px] px-3.5 py-2.5 bg-white border rounded-lg text-sm text-[#0F172A] pr-12 transition-colors ${
                                fieldErr
                                  ? "border-[#DC2626] focus:border-[#DC2626]"
                                  : "border-[#CBD5E1] focus:border-[#0F766E]"
                              }`}
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setShowPw({ ...showPw, [f.key]: !showPw[f.key] })
                              }
                              aria-label={
                                showPw[f.key]
                                  ? `Hide ${f.label}`
                                  : `Show ${f.label}`
                              }
                              aria-pressed={showPw[f.key]}
                              aria-controls={`settings-pw-${f.key}`}
                              className="min-h-[44px] min-w-[44px] flex items-center justify-center absolute right-1 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A] rounded-lg cursor-pointer"
                            >
                              {showPw[f.key] ? (
                                <EyeOff className="w-4 h-4" aria-hidden="true" />
                              ) : (
                                <Eye className="w-4 h-4" aria-hidden="true" />
                              )}
                            </button>
                          </div>
                          {fieldErr && (
                            <p
                              id={errorId}
                              role="alert"
                              className="text-xs text-[#B91C1C] mt-1.5"
                            >
                              {fieldErr}
                            </p>
                          )}
                        </div>
                      );
                    })}
                    {pwError && (
                      <div
                        role="alert"
                        className="flex items-center gap-2 px-3 py-2 bg-[#FEF2F2] border border-[#FECACA] rounded-lg"
                      >
                        <XCircle
                          className="w-3.5 h-3.5 text-[#DC2626] shrink-0"
                          aria-hidden="true"
                        />
                        <p className="text-[#B91C1C] text-xs">{pwError}</p>
                      </div>
                    )}
                    <div className="flex justify-end gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setShowPasswordForm(false);
                          setPwForm({ current: "", newPw: "", confirm: "" });
                          setPwError(null);
                          setPwFieldErrors({});
                        }}
                        className="min-h-[44px] px-4 py-2 bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] rounded-lg hover:bg-[#F1F5F9] cursor-pointer text-xs font-medium"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={isSavingPassword}
                        aria-busy={isSavingPassword}
                        className="min-h-[44px] flex items-center gap-1.5 px-4 py-2 bg-[#0F766E] text-white rounded-lg hover:bg-[#115E59] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed text-xs font-semibold"
                      >
                        {isSavingPassword ? (
                          <>
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />{" "}
                            Saving...
                          </>
                        ) : pwSaved ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" /> Saved
                          </>
                        ) : (
                          <>
                            <Lock className="w-3.5 h-3.5" aria-hidden="true" /> Update Password
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </Section>
          </div>

          {/* ── 2. Offline & Sync ── */}
          <div id="settings-offline">
            <Section>
              <SectionHeader
                icon={Wifi}
                title="Offline & Sync Settings"
                description="Manage this device's cached data and syncing"
              />
              <div className="p-6">
                {/* Connection status indicator */}
                <div
                  className={`flex items-center gap-3 mb-5 p-4 rounded-xl border ${
                    isOnline
                      ? "bg-[#F0FDF4] border-[#BBF7D0]"
                      : "bg-[#FFFBEB] border-[#FDE68A]"
                  }`}
                >
                  <div className="bg-white border border-[#E2E8F0] p-2.5 rounded-lg">
                    {isOnline ? (
                      <Wifi className="w-4 h-4 text-[#15803D]" />
                    ) : (
                      <WifiOff className="w-4 h-4 text-[#D97706]" />
                    )}
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <div
                        className={`w-2 h-2 rounded-full ${
                          isOnline ? "bg-[#15803D]" : "bg-[#D97706]"
                        }`}
                      />
                      <p className="font-semibold text-sm text-[#0F172A]">
                        {isOnline ? "Online" : "Offline"}
                      </p>
                    </div>
                    <p className="mt-0.5 text-xs text-[#475569]">
                      {isDemoMode
                        ? "Demo Sandbox Mode · Sync runs locally without contacting Supabase"
                        : isOnline
                          ? "Connected · Ready to sync data"
                          : "No internet connection · Using local data"}
                    </p>
                  </div>
                </div>

                {/* Sync controls row */}
                <div className="mb-5">
                  <div className="bg-[#F8FAFC] rounded-xl p-4 border border-[#E2E8F0]">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <RefreshCw
                          className={`w-4 h-4 text-[#0F766E] ${
                            syncing ? "animate-spin" : ""
                          }`}
                        />
                        <span className="text-[#0F172A] font-medium text-sm">
                          Manual Sync
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleSync()}
                        disabled={syncing || (!isDemoMode && !isOnline)}
                        className="min-h-[44px] flex items-center gap-1.5 px-3.5 py-2 bg-[#0F766E] text-white rounded-lg hover:bg-[#115E59] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold shrink-0"
                      >
                        <RefreshCw
                          className={`w-3 h-3 ${syncing ? "animate-spin" : ""}`}
                        />
                        {syncing
                          ? "Syncing..."
                          : isDemoMode
                            ? "Simulate Sync"
                            : "Sync Now"}
                      </button>
                    </div>
                    <p className="text-[#64748B] text-xs">
                      {isDemoMode
                        ? "Simulates a sync locally inside Demo Sandbox without querying live Supabase"
                        : "Fetch the latest data from the server into this device's local storage"}
                    </p>

                    {syncStatus === "success" && !syncing && (
                      <div className="flex items-center gap-1.5 mt-2.5 px-3 py-1.5 bg-[#F0FDF4] border border-[#BBF7D0] rounded-lg">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D]" />
                        <span className="text-[#15803D] text-xs font-medium">
                          {isDemoMode
                            ? "Sandbox sync simulated"
                            : "Sync successful"}
                        </span>
                      </div>
                    )}
                    {syncStatus === "failed" && !syncing && (
                      <div className="flex items-center gap-1.5 mt-2.5 px-3 py-1.5 bg-[#FEF2F2] border border-[#FECACA] rounded-lg">
                        <XCircle className="w-3.5 h-3.5 text-[#B91C1C]" aria-hidden="true" />
                        <span className="text-[#B91C1C] text-xs font-medium">
                          Sync failed
                        </span>
                      </div>
                    )}
                    {!isDemoMode && !isOnline && syncStatus === "idle" && (
                      <div className="flex items-center gap-1.5 mt-2.5 px-3 py-1.5 bg-[#FFFBEB] border border-[#FDE68A] rounded-lg">
                        <AlertTriangle className="w-3.5 h-3.5 text-[#D97706]" />
                        <span className="text-[#92400E] text-xs font-medium">
                          Unavailable offline
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Last synced & storage persistence readiness */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-5">
                  <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-4 flex items-center gap-3">
                    <div className="bg-white border border-[#E2E8F0] p-2 rounded-lg shrink-0">
                      <Clock className="w-4 h-4 text-[#0F766E]" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[#0F172A] font-semibold text-xs">
                        Last synced: {getRelativeTime(lastSyncTime)}
                      </p>
                      <p className="text-[#64748B] font-mono text-[11px] mt-0.5 truncate">
                        {formatTimestamp(lastSyncTime)}
                      </p>
                    </div>
                  </div>

                  <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-4 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="bg-white border border-[#E2E8F0] p-2 rounded-lg shrink-0">
                        <HardDrive className="w-4 h-4 text-[#0F766E]" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[#0F172A] font-semibold text-xs">
                          Storage Persistence:{" "}
                          <span
                            className={
                              storagePersisted === "granted"
                                ? "text-[#15803D]"
                                : "text-[#92400E]"
                            }
                          >
                            {storagePersisted === "granted"
                              ? "Protected"
                              : storagePersisted === "best-effort"
                                ? "Best-effort"
                                : "Unavailable"}
                          </span>
                        </p>
                        <p className="text-[#64748B] font-mono text-[11px] mt-0.5 truncate">
                          {cacheStats.size} used / {cacheStats.quota} quota
                        </p>
                      </div>
                    </div>
                    {storagePersisted === "best-effort" && (
                      <button
                        type="button"
                        onClick={() => void handleRequestPersistence()}
                        disabled={requestingPersist}
                        className="min-h-[44px] px-3 py-1.5 rounded-lg bg-white border border-[#E2E8F0] hover:border-[#0F766E] text-[#0F766E] text-xs font-semibold transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                      >
                        {requestingPersist ? "Checking..." : "Protect"}
                      </button>
                    )}
                  </div>
                </div>

                {/* Cache stats strip */}
                <p className="text-[#475569] font-medium mb-3 text-xs">
                  Local Storage & Outbox Readiness
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 bg-white border border-[#E2E8F0] rounded-xl divide-x divide-y lg:divide-y-0 divide-[#E2E8F0]">
                  {[
                    { label: "Cache Size", value: cacheStats.size, icon: HardDrive },
                    { label: "Articles", value: cacheStats.articles, icon: Database },
                    { label: "Alerts", value: cacheStats.alerts, icon: Bell },
                    { label: "Triage Config", value: cacheStats.triage, icon: Shield },
                    { label: "Contacts", value: cacheStats.contacts, icon: MapPin },
                    { label: "Pending Outbox", value: cacheStats.pendingOutbox, icon: RefreshCw },
                  ].map((stat) => {
                    const SIcon = stat.icon;
                    return (
                      <div key={stat.label} className="p-3.5">
                        <SIcon className="w-3.5 h-3.5 text-[#0F766E] mb-2" />
                        <p className="text-[#0F172A] font-bold font-mono text-sm">
                          {stat.value}
                        </p>
                        <p className="text-[#64748B] mt-0.5 text-[11px] whitespace-nowrap">
                          {stat.label}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </Section>
          </div>

          {/* ── 3. Data Management ── */}
          <div id="settings-data">
            <Section>
              <SectionHeader
                icon={Database}
                title="Data Management"
                description="Clear cached data from this device"
              />
              <div className="p-6">
                <div className="p-4 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0]">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="bg-[#FFFBEB] border border-[#FDE68A] p-2.5 rounded-lg">
                        <Trash2
                          className="w-4 h-4 text-[#B45309]"
                          aria-hidden="true"
                        />
                      </div>
                      <div>
                        <p className="text-[#0F172A] font-medium text-sm">
                          Clear Offline Cache
                        </p>
                        <p className="text-[#64748B] text-xs">
                          Remove cached articles, protocols, and contacts from
                          this device only
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowClearConfirm(true)}
                      className="min-h-[44px] px-4 py-2 text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] hover:bg-[#FEF3C7] rounded-lg transition-colors cursor-pointer shrink-0 text-xs font-semibold"
                    >
                      Clear This Device
                    </button>
                  </div>
                </div>
              </div>
            </Section>
          </div>

          {/* ── 4. About TALA ── */}
          <div id="settings-about">
            <Section>
              <SectionHeader
                icon={Info}
                title="About TALA"
                description="System version and information"
              />
              <div className="p-6">
                <div className="mb-5">
                  <TalaLogo size="lg" subtitle="Offline Health Guide" />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#E2E8F0] mb-5">
                  {[
                    {
                      label: "Environment",
                      value: isDemoMode ? "Sandbox Preview" : "Production",
                    },
                    { label: "Privacy Model", value: "Zero Resident PII" },
                    { label: "Offline Engine", value: "Dexie + Workbox" },
                  ].map((item) => (
                    <div key={item.label} className="p-3.5">
                      <p className="text-[#64748B] text-[11px] font-medium">
                        {item.label}
                      </p>
                      <p className="text-[#0F172A] font-medium mt-1 text-sm">
                        {item.value}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-4">
                  <p className="text-[#475569] leading-relaxed text-xs">
                    TALA is an offline-first Philippine public health guide for
                    symptom triage, first-aid guides, nationwide emergency
                    hotlines, and health advisories. It is an independent public
                    health tool and is not affiliated with DOH or any LGU. No
                    personally identifiable resident data is collected or stored.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 mt-4 pt-4 border-t border-[#E2E8F0]">
                  <p className="text-xs font-sans text-[#64748B] leading-relaxed">
                    Independent public health guide · Not affiliated with DOH or
                    any LGU.
                  </p>
                  <p className="text-xs font-sans text-[#64748B]">
                    Public Health Guidance Only
                  </p>
                </div>
              </div>
            </Section>
          </div>
        </div>
      </div>

      {/* Accessible Clear Cache Confirmation Modal */}
      <AccessibleModal
        open={showClearConfirm}
        onClose={() => setShowClearConfirm(false)}
        title="Clear this device's cache?"
        description="Only affects this device · content will re-download on next sync."
        titleId="clear-cache-modal-title"
        maxWidthClassName="max-w-sm"
        headerLeading={
          <div className="bg-[#FFFBEB] border border-[#FDE68A] p-2 rounded-lg shrink-0">
            <AlertTriangle
              className="w-5 h-5 text-[#B45309]"
              aria-hidden="true"
            />
          </div>
        }
        footer={
          <>
            <button
              type="button"
              autoFocus
              onClick={() => setShowClearConfirm(false)}
              className="min-h-[44px] px-4 py-2 bg-[#F8FAFC] border border-[#E2E8F0] text-[#0F172A] rounded-lg hover:bg-[#F1F5F9] cursor-pointer text-xs font-medium"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleClear()}
              className="min-h-[44px] px-4 py-2 bg-[#B45309] hover:bg-[#92400E] text-white rounded-lg cursor-pointer text-xs font-semibold"
            >
              Clear Data
            </button>
          </>
        }
      />
    </div>
  );
}
