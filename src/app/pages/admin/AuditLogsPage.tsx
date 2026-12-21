import { useState, useEffect, useMemo } from "react";
import {
  ScrollText,
  Lock,
  RefreshCw,
  Loader2,
  Search,
} from "lucide-react";
import { supabase } from "@/app/utils/supabase/client";
import { useAuth } from "@/app/context/AuthContext";
import { demoSandbox, type AuditLogRecord } from "@/app/services/demoSandbox";
import { getRoleLabel, normalizeUserRole } from "@/app/utils/permissions";
import { toast } from "sonner";

const TABLE_OPTIONS = [
  "All",
  "health_articles",
  "health_alerts",
  "emergency_contacts",
  "triage_config",
  "bhw_users",
];

const ACTION_OPTIONS = ["All", "INSERT", "UPDATE", "DELETE"] as const;

/**
 * Formats an ISO timestamp using local timezone consistently for BOTH date and
 * time (`YYYY-MM-DD HH:mm:ss`) so midnight rollovers in UTC+8 never split UTC
 * date against local clock time.
 */
export function formatAuditTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, "0");
  const datePart = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const timePart = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  return `${datePart} ${timePart}`;
}

function actionBadgeStyle(action: AuditLogRecord["action"]): string {
  switch (action) {
    case "INSERT":
      return "bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]";
    case "UPDATE":
      return "bg-[#FFFBEB] text-[#D97706] border-[#FDE68A]";
    case "DELETE":
      return "bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]";
  }
}

export function AuditLogsPage() {
  const { isDemoMode } = useAuth();
  const [logs, setLogs] = useState<AuditLogRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterTable, setFilterTable] = useState("All");
  const [filterAction, setFilterAction] = useState<string>("All");
  const [search, setSearch] = useState("");

  const fetchLogs = async () => {
    setLoading(true);
    try {
      if (isDemoMode) {
        setLogs(demoSandbox.getAuditLogs());
        return;
      }

      const { data, error } = await supabase
        .from("audit_logs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(200);

      if (error) throw error;
      setLogs((data ?? []) as AuditLogRecord[]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Unknown error";
      console.error("[TALA AuditLogs] Load failed:", err);
      toast.error(`Failed to load audit logs: ${msg}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchLogs();
  }, [isDemoMode]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((entry) => {
      if (filterTable !== "All" && entry.target_table !== filterTable) {
        return false;
      }
      if (filterAction !== "All" && entry.action !== filterAction) {
        return false;
      }
      if (!q) return true;
      return (
        entry.summary.toLowerCase().includes(q) ||
        entry.actor_email.toLowerCase().includes(q) ||
        entry.target_table.toLowerCase().includes(q) ||
        (entry.target_id ?? "").toLowerCase().includes(q)
      );
    });
  }, [logs, filterTable, filterAction, search]);

  return (
    <div className="p-8 space-y-6 overflow-auto h-full bg-[#F8FAFC]">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#E2E8F0]">
        <div>
          <h3 className="text-lg font-semibold text-[#0F172A]">
            Immutable Audit Trail
          </h3>
          <p className="text-sm text-[#475569] mt-0.5">
            Read-only record of content updates, clinical triage changes, and
            staff role or status modifications.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void fetchLogs()}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white border border-[#E2E8F0] hover:border-[#0F766E] text-[#0F172A] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Immutability Notice */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl px-4 py-3 flex items-start gap-3">
        <Lock
          className="w-4 h-4 text-[#0F766E] shrink-0 mt-0.5"
          aria-hidden="true"
        />
        <p className="text-xs text-[#475569] leading-relaxed">
          <strong className="font-semibold text-[#0F172A]">
            Tamper-proof logging:
          </strong>{" "}
          Entries are recorded automatically by PostgreSQL triggers on governed
          tables. Client INSERT, UPDATE, and DELETE policies are disabled on{" "}
          <code className="font-mono text-[#0F172A]">public.audit_logs</code>.
        </p>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search actor, summary, or ID..."
              className="pl-9 pr-4 py-2 bg-white border border-[#E2E8F0] rounded-lg text-sm text-[#0F172A] w-64 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
            />
          </div>

          <select
            aria-label="Filter by table"
            value={filterTable}
            onChange={(e) => setFilterTable(e.target.value)}
            className="px-3.5 py-2 bg-white border border-[#E2E8F0] rounded-lg text-sm text-[#475569] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 cursor-pointer"
          >
            {TABLE_OPTIONS.map((tbl) => (
              <option key={tbl} value={tbl}>
                {tbl === "All" ? "All Tables" : tbl}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by action"
            value={filterAction}
            onChange={(e) => setFilterAction(e.target.value)}
            className="px-3.5 py-2 bg-white border border-[#E2E8F0] rounded-lg text-sm text-[#475569] focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 cursor-pointer"
          >
            {ACTION_OPTIONS.map((act) => (
              <option key={act} value={act}>
                {act === "All" ? "All Actions" : act}
              </option>
            ))}
          </select>
        </div>

        <span className="text-xs font-mono text-[#64748B]">
          Showing {filtered.length} of {logs.length} event
          {logs.length === 1 ? "" : "s"}
        </span>
      </div>

      {/* Audit Table */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0]">
                <th className="px-4 py-3.5 text-xs font-semibold text-[#475569]">
                  Timestamp
                </th>
                <th className="px-4 py-3.5 text-xs font-semibold text-[#475569]">
                  Actor
                </th>
                <th className="px-4 py-3.5 text-xs font-semibold text-[#475569]">
                  Role
                </th>
                <th className="px-4 py-3.5 text-xs font-semibold text-[#475569]">
                  Action
                </th>
                <th className="px-4 py-3.5 text-xs font-semibold text-[#475569]">
                  Target Table
                </th>
                <th className="px-4 py-3.5 text-xs font-semibold text-[#475569]">
                  Summary
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center">
                    <div className="inline-flex items-center gap-2 text-sm text-[#475569]">
                      <Loader2 className="w-4 h-4 animate-spin text-[#0F766E]" />
                      Loading audit trail...
                    </div>
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center">
                    <ScrollText className="w-7 h-7 text-[#94A3B8] mx-auto mb-2" />
                    <p className="text-sm text-[#475569] font-medium">
                      No audit events match your filters
                    </p>
                  </td>
                </tr>
              ) : (
                filtered.map((entry) => {
                  const parsedRole = normalizeUserRole(entry.actor_role);
                  return (
                    <tr
                      key={entry.id}
                      className="hover:bg-[#F8FAFC] transition-colors align-top"
                    >
                      <td className="px-4 py-3.5 text-xs font-mono text-[#64748B] whitespace-nowrap">
                        {formatAuditTimestamp(entry.created_at)}
                      </td>
                      <td className="px-4 py-3.5 text-xs font-mono text-[#0F172A] whitespace-nowrap">
                        {entry.actor_email || "system"}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded bg-[#F8FAFC] border border-[#E2E8F0] text-[11px] font-medium text-[#475569]">
                          {parsedRole ? getRoleLabel(parsedRole) : entry.actor_role || "System"}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-mono font-semibold border ${actionBadgeStyle(
                            entry.action,
                          )}`}
                        >
                          {entry.action}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <code className="text-xs font-mono text-[#0F172A]">
                          {entry.target_table}
                        </code>
                        {entry.target_id && (
                          <p className="text-[10px] font-mono text-[#64748B] truncate max-w-[140px]">
                            id: {entry.target_id}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[#475569] leading-relaxed max-w-md">
                        {entry.summary}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
