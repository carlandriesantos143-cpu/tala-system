import { useState, useEffect, useRef } from "react";
import { LogOut, User, Bell, CheckCircle2, Inbox } from "lucide-react";
import { useNavigate } from "react-router";
import { useAuth } from "../../context/AuthContext";
import { supabase } from "../../utils/supabase/client";
import { demoSandbox } from "../../services/demoSandbox";
import { getRoleLabel } from "../../utils/permissions";

interface HeaderProps {
  title: string;
  onNavigate: (page: string) => void;
}

interface Notif {
  id: string;
  title: string;
  message: string;
  createdAt: string;
  unread: boolean;
}

const NOTIF_LAST_SEEN_KEY = "tala_notif_last_seen";

function relativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diffMs / 60000);
  if (min < 1) return "Just now";
  if (min < 60) return `${min}m ago`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export function Header({ title, onNavigate }: HeaderProps) {
  const navigate = useNavigate();
  const { user, role, isDemoMode, logout } = useAuth();

  const [displayName, setDisplayName] = useState(
    user?.full_name || "Staff Member",
  );
  const [showNotifications, setShowNotifications] = useState(false);
  const [notifications, setNotifications] = useState<Notif[]>([]);
  const notifRef = useRef<HTMLDivElement>(null);

  const unreadCount = notifications.filter((n) => n.unread).length;
  const roleLabel = getRoleLabel(role);

  useEffect(() => {
    if (user?.full_name) {
      setDisplayName(user.full_name);
    }
  }, [user?.full_name]);

  const mapSessionsToNotifications = (
    rows: {
      id: string | number;
      urgency_result: string | null;
      red_flag_count: number | null;
      created_at: string;
      completed: boolean | null;
    }[],
  ): Notif[] => {
    const lastSeen =
      localStorage.getItem(NOTIF_LAST_SEEN_KEY) ?? "1970-01-01T00:00:00.000Z";
    const lastSeenMs = new Date(lastSeen).getTime();

    return rows.map((s) => {
      const flags = s.red_flag_count ?? 0;
      const abandoned = s.completed === false;
      return {
        id: String(s.id),
        title: abandoned
          ? "Triage left unfinished"
          : `New triage: ${s.urgency_result || "Completed"}`,
        message: abandoned
          ? "Resident exited before reaching a result"
          : flags > 0
            ? `${flags} red flag${flags > 1 ? "s" : ""} flagged during assessment`
            : "Assessment completed with no red flags",
        createdAt: s.created_at,
        unread: new Date(s.created_at).getTime() > lastSeenMs,
      };
    });
  };

  const fetchNotifications = async () => {
    try {
      if (isDemoMode) {
        setNotifications(
          mapSessionsToNotifications(demoSandbox.getSessions().slice(0, 8)),
        );
        return;
      }

      const { data, error } = await supabase
        .from("triage_sessions")
        .select("id, urgency_result, red_flag_count, created_at, completed")
        .order("created_at", { ascending: false })
        .limit(8);

      if (error || !data) return;
      setNotifications(mapSessionsToNotifications(data));
    } catch (err) {
      console.error("Error fetching notifications:", err);
    }
  };

  const fetchAdminProfile = async () => {
    if (!user?.id) return;
    if (isDemoMode) {
      const match = demoSandbox.getStaff().find((s) => s.id === user.id);
      if (match?.full_name) setDisplayName(match.full_name);
      return;
    }

    try {
      const { data, error } = await supabase
        .from("bhw_users")
        .select("full_name")
        .eq("id", user.id)
        .maybeSingle();

      if (!error && data?.full_name) {
        setDisplayName(data.full_name);
      }
    } catch (err) {
      console.error("Error fetching staff profile:", err);
    }
  };

  useEffect(() => {
    void fetchAdminProfile();
    void fetchNotifications();

    const handleProfileUpdate = () => {
      void fetchAdminProfile();
    };
    window.addEventListener("profileUpdated", handleProfileUpdate);

    const handleClickOutside = (event: MouseEvent) => {
      if (
        notifRef.current &&
        !notifRef.current.contains(event.target as Node)
      ) {
        setShowNotifications(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      window.removeEventListener("profileUpdated", handleProfileUpdate);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [user?.id, isDemoMode]);

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  const handleNotificationClick = () => {
    const opening = !showNotifications;
    setShowNotifications(opening);
    if (opening) void fetchNotifications();
  };

  const handleMarkAsRead = () => {
    localStorage.setItem(NOTIF_LAST_SEEN_KEY, new Date().toISOString());
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
  };

  return (
    <header className="h-16 bg-white border-b border-[#E2E8F0] flex items-center justify-between px-8 shrink-0 relative z-40">
      <div className="flex items-center gap-3">
        <h2 className="text-[#0F172A] font-semibold text-lg">{title}</h2>
        {isDemoMode && (
          <span className="px-2 py-0.5 rounded bg-[#FFFBEB] border border-[#FDE68A] text-[#D97706] font-mono text-[11px]">
            Sandbox Preview
          </span>
        )}
      </div>

      <div className="flex items-center gap-2">
        {/* Notifications dropdown */}
        <div className="relative mr-2" ref={notifRef}>
          <button
            type="button"
            onClick={handleNotificationClick}
            className={`relative p-2 rounded-lg transition-colors duration-150 cursor-pointer ${
              showNotifications
                ? "bg-[#F8FAFC] text-[#0F766E]"
                : "text-[#64748B] hover:text-[#0F172A] hover:bg-[#F8FAFC]"
            }`}
            aria-label="Notifications"
          >
            <Bell className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 bg-[#DC2626] rounded-full border-2 border-white" />
            )}
          </button>

          {showNotifications && (
            <div className="absolute right-0 mt-2 w-80 bg-white rounded-xl shadow-md border border-[#E2E8F0] overflow-hidden z-50">
              <div className="px-4 py-3 border-b border-[#E2E8F0] bg-[#F8FAFC] flex justify-between items-center">
                <span className="text-[#0F172A] font-semibold text-xs">
                  Recent Triage Activity
                </span>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={handleMarkAsRead}
                    className="text-[#0F766E] hover:text-[#115E59] text-xs font-medium cursor-pointer"
                  >
                    Mark all as read
                  </button>
                )}
              </div>

              <div className="max-h-80 overflow-y-auto">
                {notifications.length > 0 ? (
                  <div className="p-2 space-y-1">
                    {notifications.map((notif) => (
                      <div
                        key={notif.id}
                        className={`p-3 rounded-lg flex gap-3 transition-colors ${
                          notif.unread ? "bg-[#F0FDF4]" : "hover:bg-[#F8FAFC]"
                        }`}
                      >
                        <CheckCircle2
                          className={`w-4 h-4 shrink-0 mt-0.5 ${
                            notif.unread ? "text-[#15803D]" : "text-[#94A3B8]"
                          }`}
                        />
                        <div>
                          <p className="text-[#0F172A] font-medium text-xs">
                            {notif.title}
                          </p>
                          <p className="text-[#475569] leading-snug mt-0.5 text-[11px]">
                            {notif.message}
                          </p>
                          <p className="text-[#64748B] font-mono mt-1 text-[10px]">
                            {relativeTime(notif.createdAt)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-8 flex flex-col items-center justify-center text-center">
                    <div className="w-10 h-10 bg-[#F8FAFC] border border-[#E2E8F0] rounded-full flex items-center justify-center mb-3">
                      <Inbox className="w-5 h-5 text-[#94A3B8]" />
                    </div>
                    <p className="text-[#475569] font-medium text-sm">
                      All caught up
                    </p>
                    <p className="text-[#64748B] mt-0.5 text-xs">
                      No recent triage notifications
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="h-7 w-px bg-[#E2E8F0] mx-1" />

        {/* Profile info */}
        <button
          type="button"
          onClick={() => onNavigate("settings")}
          title="Go to Settings"
          className="flex items-center gap-3 p-1.5 pr-3 rounded-lg hover:bg-[#F8FAFC] transition-colors cursor-pointer text-left"
        >
          <div className="w-9 h-9 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] flex items-center justify-center shrink-0">
            <User className="w-4 h-4 text-[#0F766E]" />
          </div>
          <div className="leading-tight hidden sm:block">
            <span className="text-[#0F172A] font-semibold block truncate max-w-[160px] text-xs">
              {displayName}
            </span>
            <span
              className={`inline-block mt-0.5 text-[11px] font-medium ${
                role === "super_admin" ? "text-[#0F766E]" : "text-[#475569]"
              }`}
            >
              {roleLabel}
            </span>
          </div>
        </button>

        {/* Logout */}
        <button
          type="button"
          onClick={handleLogout}
          className="ml-1 flex items-center gap-2 px-3 py-2 text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] hover:bg-[#FEE2E2] rounded-lg transition-colors duration-150 cursor-pointer font-medium text-xs"
        >
          <LogOut className="w-4 h-4" />
          <span className="hidden sm:inline">
            {isDemoMode ? "Exit Sandbox" : "Logout"}
          </span>
        </button>
      </div>
    </header>
  );
}
