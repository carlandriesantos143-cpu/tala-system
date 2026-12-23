import { useState, useEffect, useCallback } from "react";
import { supabase } from "../../utils/supabase/client";
import { useAuth } from "../../context/AuthContext";
import { useConnectivity } from "../../hooks/useConnectivity";
import { demoSandbox } from "../../services/demoSandbox";
import { FileText, Phone, Bell, Activity, AlertTriangle, RefreshCw } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { toast } from "sonner";

const URGENCY_COLORS: Record<string, string> = {
  "Non-Urgent": "#15803D",
  "Semi-Urgent": "#D97706",
  Urgent: "#EA580C",
  Emergency: "#DC2626",
};
const URGENCY_ORDER = ["Non-Urgent", "Semi-Urgent", "Urgent", "Emergency"];

interface ActivityItem { action: string; detail: string; time: string; icon: typeof FileText; ts: number; }

interface TriageHealthState {
  ready: boolean;
  error: boolean;
}

export function deriveTriageStatusCard(params: {
  isLoading: boolean;
  isDemoMode: boolean;
  isOnline: boolean;
  hasLoadError: boolean;
  triageReady: boolean;
  triageError: boolean;
}): {
  value: string;
  detail: string;
  iconColor: string;
  valueColor: string;
} {
  if (!params.isDemoMode && !params.isOnline) {
    return {
      value: "Offline",
      detail: "Using local device cache",
      iconColor: "text-[#B45309]",
      valueColor: "text-[#92400E]",
    };
  }
  if (params.isLoading) {
    return {
      value: "…",
      detail: "Checking triage status",
      iconColor: "text-[#0F766E]",
      valueColor: "text-[#0F172A]",
    };
  }
  if (params.hasLoadError || params.triageError || !params.triageReady) {
    return {
      value: "Check Required",
      detail:
        params.hasLoadError || params.triageError
          ? "Unable to verify protocol"
          : "No protocol published",
      iconColor: "text-[#B91C1C]",
      valueColor: "text-[#B91C1C]",
    };
  }
  return {
    value: "Online",
    detail: params.isDemoMode ? "Sandbox protocol active" : "Protocol synced & active",
    iconColor: "text-[#15803D]",
    valueColor: "text-[#15803D]",
  };
}

function timeAgo(iso: string) {
  const min = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return "Just now";
  if (min < 60) return `${min} min ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} hour${hr > 1 ? "s" : ""} ago`;
  const d = Math.floor(hr / 24);
  return `${d} day${d > 1 ? "s" : ""} ago`;
}

export function DashboardPage() {
  const { isDemoMode } = useAuth();
  const isOnline = useConnectivity();
  const [stats, setStats] = useState({ articles: 0, contacts: 0, alerts: 0, isLoading: true });
  const [refreshing, setRefreshing] = useState(false);
  const [triageHealth, setTriageHealth] = useState<TriageHealthState>({
    ready: false,
    error: false,
  });
  const [triageData, setTriageData] = useState(() =>
    URGENCY_ORDER.map((u) => ({ name: u, value: 0, color: URGENCY_COLORS[u] })),
  );
  const [symptomData, setSymptomData] = useState<{ name: string; count: number }[]>([]);
  const [recentActivity, setRecentActivity] = useState<ActivityItem[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  const fetchAll = useCallback(async (options?: { background?: boolean }) => {
    const isBg = options?.background === true;
    setLoadError(null);
    if (isBg) setRefreshing(true);
    else setStats((prev) => ({ ...prev, isLoading: true }));

    try {
      if (isDemoMode) {
        const articles = demoSandbox.getArticles();
        const contacts = demoSandbox.getContacts();
        const alerts = demoSandbox.getAlerts();
        const sessions = demoSandbox.getSessions();
        const triageCfg = demoSandbox.getTriageConfig();

        setTriageHealth({
          ready: Boolean(triageCfg?.symptomClusters?.length),
          error: false,
        });
        setStats({
          articles: articles.length,
          contacts: contacts.length,
          alerts: alerts.filter((a) => a.status === "Active").length,
          isLoading: false,
        });

        const counts: Record<string, number> = { "Non-Urgent": 0, "Semi-Urgent": 0, Urgent: 0, Emergency: 0 };
        const symptomMap: Record<string, number> = {};
        sessions.forEach((s) => {
          if (s.urgency_result && s.urgency_result in counts) counts[s.urgency_result]++;
          (s.flagged_clusters ?? []).forEach((c) => { symptomMap[c] = (symptomMap[c] ?? 0) + 1; });
        });
        setTriageData(URGENCY_ORDER.map((u) => ({ name: u, value: counts[u], color: URGENCY_COLORS[u] })));
        setSymptomData(
          Object.entries(symptomMap).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([name, count]) => ({ name, count })),
        );

        const acts: ActivityItem[] = [
          ...articles.slice(0, 3).map((a) => ({
            action: a.status === "Draft" ? "Draft saved" : "Article published",
            detail: a.title,
            time: timeAgo(a.created_at),
            icon: FileText,
            ts: new Date(a.created_at).getTime(),
          })),
          ...alerts.slice(0, 3).map((a) => ({
            action: "Alert posted",
            detail: a.title,
            time: timeAgo(a.created_at),
            icon: Bell,
            ts: new Date(a.created_at).getTime(),
          })),
        ];
        acts.sort((a, b) => b.ts - a.ts);
        setRecentActivity(acts.slice(0, 4));
        return;
      }

      const [
        articlesRes,
        contactsRes,
        alertsRes,
        sessionsRes,
        recentArticlesRes,
        recentAlertsRes,
        triageConfigRes,
      ] = await Promise.all([
        supabase.from("health_articles").select("*", { count: "exact", head: true }),
        supabase.from("emergency_contacts").select("*", { count: "exact", head: true }),
        supabase.from("health_alerts").select("*", { count: "exact", head: true }).eq("status", "Active"),
        supabase.from("triage_sessions").select("urgency_result, flagged_clusters"),
        supabase.from("health_articles").select("title, status, created_at").order("created_at", { ascending: false }).limit(3),
        supabase.from("health_alerts").select("title, created_at").order("created_at", { ascending: false }).limit(3),
        supabase
          .from("triage_config")
          .select("id, updated_at")
          .order("updated_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);

      const queryErrors = [
        articlesRes.error && `Articles: ${articlesRes.error.message}`,
        contactsRes.error && `Contacts: ${contactsRes.error.message}`,
        alertsRes.error && `Alerts: ${alertsRes.error.message}`,
        sessionsRes.error && `Triage sessions: ${sessionsRes.error.message}`,
        recentArticlesRes.error && `Recent articles: ${recentArticlesRes.error.message}`,
        recentAlertsRes.error && `Recent alerts: ${recentAlertsRes.error.message}`,
        triageConfigRes.error && `Triage config: ${triageConfigRes.error.message}`,
      ].filter(Boolean) as string[];

      setTriageHealth({
        ready: !triageConfigRes.error && Boolean(triageConfigRes.data?.id),
        error: Boolean(triageConfigRes.error),
      });

      if (queryErrors.length > 0) {
        const message = queryErrors[0];
        setLoadError(
          queryErrors.length === 1
            ? message
            : `${queryErrors.length} dashboard queries failed (${message}).`,
        );
        toast.error("Some dashboard metrics failed to load.");
      }

      setStats({
        articles: articlesRes.error ? 0 : (articlesRes.count || 0),
        contacts: contactsRes.error ? 0 : (contactsRes.count || 0),
        alerts: alertsRes.error ? 0 : (alertsRes.count || 0),
        isLoading: false,
      });

      const sessions = (sessionsRes.data ?? []) as { urgency_result: string | null; flagged_clusters: string[] | null }[];
      const counts: Record<string, number> = { "Non-Urgent": 0, "Semi-Urgent": 0, Urgent: 0, Emergency: 0 };
      const symptomMap: Record<string, number> = {};
      sessions.forEach((s) => {
        if (s.urgency_result && s.urgency_result in counts) counts[s.urgency_result]++;
        (s.flagged_clusters ?? []).forEach((c) => { symptomMap[c] = (symptomMap[c] ?? 0) + 1; });
      });
      setTriageData(URGENCY_ORDER.map((u) => ({ name: u, value: counts[u], color: URGENCY_COLORS[u] })));
      setSymptomData(
        Object.entries(symptomMap).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([name, count]) => ({ name, count })),
      );

      const recentArticles = (recentArticlesRes.data ?? []) as { title: string; status?: string; created_at: string }[];
      const recentAlerts = (recentAlertsRes.data ?? []) as { title: string; created_at: string }[];
      const acts: ActivityItem[] = [
        ...recentArticles.map((a) => ({
          action: a.status === "Draft" ? "Draft saved" : "Article published",
          detail: a.title,
          time: timeAgo(a.created_at),
          icon: FileText,
          ts: new Date(a.created_at).getTime(),
        })),
        ...recentAlerts.map((a) => ({
          action: "Alert posted",
          detail: a.title,
          time: timeAgo(a.created_at),
          icon: Bell,
          ts: new Date(a.created_at).getTime(),
        })),
      ];
      acts.sort((a, b) => b.ts - a.ts);
      setRecentActivity(acts.slice(0, 4));
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : "Failed to load dashboard data.";
      console.error("Error fetching dashboard:", error);
      setLoadError(msg);
      setTriageHealth({ ready: false, error: true });
      toast.error(msg);
      setStats((prev) => ({ ...prev, isLoading: false }));
    } finally {
      setRefreshing(false);
    }
  }, [isDemoMode]);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  const triageStatus = deriveTriageStatusCard({
    isLoading: stats.isLoading,
    isDemoMode,
    isOnline: isOnline && (typeof navigator === "undefined" || navigator.onLine),
    hasLoadError: Boolean(loadError),
    triageReady: triageHealth.ready,
    triageError: triageHealth.error,
  });

  const dynamicSummaryCards = [
    {
      label: "Total Articles",
      value: stats.isLoading ? "…" : stats.articles,
      icon: FileText,
      iconColor: "text-[#0F766E]",
      valueColor: "text-[#0F172A]",
      change: "Published + drafts",
    },
    {
      label: "Total Contacts",
      value: stats.isLoading ? "…" : stats.contacts,
      icon: Phone,
      iconColor: "text-[#0F766E]",
      valueColor: "text-[#0F172A]",
      change: "Directory count",
    },
    {
      label: "Active Alerts",
      value: stats.isLoading ? "…" : stats.alerts,
      icon: Bell,
      iconColor: "text-[#B45309]",
      valueColor: "text-[#0F172A]",
      change: "Currently active",
    },
    {
      label: "Triage Status",
      value: triageStatus.value,
      icon: Activity,
      iconColor: triageStatus.iconColor,
      valueColor: triageStatus.valueColor,
      change: triageStatus.detail,
    },
  ];

  const hasTriageData = triageData.some((t) => t.value > 0);

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 overflow-auto h-full bg-[#F8FAFC]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[#0F172A]">Overview</h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Health content inventory, active advisories, and anonymous triage summary.
          </p>
        </div>
        <button
          type="button"
          disabled={stats.isLoading || refreshing}
          onClick={() => void fetchAll({ background: true })}
          className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-lg bg-white border border-[#E2E8F0] hover:border-[#0F766E] text-[#0F172A] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${stats.isLoading || refreshing ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          Refresh
        </button>
      </div>

      {loadError && (
        <div
          role="alert"
          className="bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 text-xs text-[#B91C1C]">
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              <strong className="font-semibold">Failed to load dashboard data:</strong>{" "}
              {loadError}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void fetchAll({ background: true })}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-lg bg-white border border-[#FECACA] hover:border-[#B91C1C] text-[#B91C1C] text-xs font-semibold transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            Retry
          </button>
        </div>
      )}

      {/* Summary Strip (hairline divided, zero card soup) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-[#E2E8F0] rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-[#E2E8F0]">
        {dynamicSummaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="p-5 flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-[#64748B] font-medium">{card.label}</p>
                <p className={`text-2xl font-bold font-mono mt-1 ${card.valueColor}`}>
                  {card.value}
                </p>
                <p className="text-xs text-[#475569] mt-1">{card.change}</p>
              </div>
              <Icon className={`w-5 h-5 shrink-0 mt-0.5 ${card.iconColor}`} aria-hidden="true" />
            </div>
          );
        })}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <figure className="bg-white rounded-xl p-6 border border-[#E2E8F0]">
          <figcaption className="text-sm font-semibold text-[#0F172A] mb-4">
            Most Common Symptom Categories
          </figcaption>
          {symptomData.length === 0 ? (
            <div className="h-[260px] flex items-center justify-center text-[#64748B] text-sm">
              No triage data recorded yet
            </div>
          ) : (
            <>
              <div aria-hidden="true">
                <ResponsiveContainer width="100%" height={260}>
                  <BarChart data={symptomData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="name" tick={{ fontSize: 12, fill: "#64748B" }} stroke="#CBD5E1" />
                    <YAxis tick={{ fontSize: 12, fill: "#64748B" }} stroke="#CBD5E1" allowDecimals={false} />
                    <Tooltip contentStyle={{ borderRadius: "8px", border: "1px solid #E2E8F0", boxShadow: "none" }} />
                    <Bar dataKey="count" fill="#0F766E" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <table className="sr-only">
                <caption>Most common symptom categories</caption>
                <thead>
                  <tr>
                    <th scope="col">Category</th>
                    <th scope="col">Count</th>
                  </tr>
                </thead>
                <tbody>
                  {symptomData.map((row) => (
                    <tr key={row.name}>
                      <td>{row.name}</td>
                      <td>{row.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </figure>

        <figure className="bg-white rounded-xl p-6 border border-[#E2E8F0]">
          <figcaption className="text-sm font-semibold text-[#0F172A] mb-4">
            Triage Result Counts
          </figcaption>
          {!hasTriageData ? (
            <div className="h-[260px] flex items-center justify-center text-[#64748B] text-sm">
              No triage data recorded yet
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-center gap-4">
              <div className="w-full sm:w-3/5" aria-hidden="true">
                <ResponsiveContainer width="100%" height={240}>
                  <PieChart>
                    <Pie data={triageData} cx="50%" cy="50%" innerRadius={55} outerRadius={90} paddingAngle={3} dataKey="value" nameKey="name" id="dashboard-pie">
                      {triageData.map((entry, index) => (
                        <Cell key={`dashboard-cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ borderRadius: "8px", border: "1px solid #E2E8F0", boxShadow: "none" }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-3 w-full sm:w-auto">
                {triageData.map((item) => (
                  <div key={item.name} className="flex items-center gap-2">
                    <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }} aria-hidden="true" />
                    <span className="text-xs text-[#475569]">{item.name}</span>
                    <span className="text-xs font-mono font-semibold text-[#0F172A] ml-1">{item.value}</span>
                  </div>
                ))}
              </div>
              <table className="sr-only">
                <caption>Triage result counts by urgency level</caption>
                <thead>
                  <tr>
                    <th scope="col">Urgency Level</th>
                    <th scope="col">Assessments</th>
                  </tr>
                </thead>
                <tbody>
                  {triageData.map((item) => (
                    <tr key={item.name}>
                      <td>{item.name}</td>
                      <td>{item.value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </figure>
      </div>

      {/* Recent Activity */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E2E8F0]">
          <h3 className="text-sm font-semibold text-[#0F172A]">Recent Activity</h3>
        </div>
        {recentActivity.length === 0 ? (
          <p className="text-[#64748B] py-8 text-center text-sm">No recent activity yet.</p>
        ) : (
          <div className="divide-y divide-[#E2E8F0]">
            {recentActivity.map((item, i) => {
              const Icon = item.icon;
              return (
                <div key={i} className="flex items-center gap-4 px-6 py-3.5 hover:bg-[#F8FAFC] transition-colors">
                  <Icon className="w-4 h-4 text-[#0F766E] shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-[#0F172A]">{item.action}</p>
                    <p className="text-xs text-[#64748B] truncate">{item.detail}</p>
                  </div>
                  <span className="text-xs font-mono text-[#64748B] shrink-0">{item.time}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
