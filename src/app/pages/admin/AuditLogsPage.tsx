import { useState, useEffect, useMemo } from "react";
import {
  ScrollText,
  Lock,
  RefreshCw,
  Loader2,
  Search,
  Download,
  Eye,
} from "lucide-react";
import { supabase } from "@/app/utils/supabase/client";
import { useAuth } from "@/app/context/AuthContext";
import { demoSandbox, type AuditLogRecord } from "@/app/services/demoSandbox";
import { getRoleLabel, normalizeUserRole } from "@/app/utils/permissions";
import { buildCsvContent, downloadCsvFile } from "@/app/utils/csvExport";
import { AccessibleModal } from "@/app/components/ui/AccessibleModal";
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
      return "bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]";
    case "DELETE":
      return "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]";
  }
}

const METADATA_LABELS: Record<string, string> = {
  old_role: "Previous Role",
  new_role: "New Role",
  old_is_active: "Previous Account Status",
  new_is_active: "New Account Status",
  old_status: "Previous Status",
  new_status: "New Status",
  password_reset: "Password Reset",
  full_name: "Display Name",
  email: "Email Address",
  title: "Title",
  name: "Name",
  category: "Category",
  status: "Status",
  priority: "Priority",
  area: "Affected Area",
  type: "Contact Type",
  phone: "Phone Number",
  schemaVersion: "Schema Version",
  clusterCount: "Symptom Categories",
  redFlagCount: "Red Flags",
  ageGroupCount: "Age Groups",
};

export interface AuditMetadataRow {
  key: string;
  label: string;
  value: string;
}

/**
 * Converts a raw JSONB `audit_logs.metadata` object into clean, readable
 * key-value rows for the Audit Log Details inspector.
 */
export function formatAuditMetadataEntries(
  metadata: Record<string, unknown> | null | undefined,
): AuditMetadataRow[] {
  if (!metadata || typeof metadata !== "object") return [];
  return Object.entries(metadata).map(([key, val]) => {
    const label =
      METADATA_LABELS[key] ??
      key
        .replace(/([a-z])([A-Z])/g, "$1 $2")
        .replace(/_/g, " ")
        .replace(/\b\w/g, (ch) => ch.toUpperCase());

    let formatted: string;
    if (val === null || val === undefined || val === "") {
      formatted = "None";
    } else if (key === "old_is_active" || key === "new_is_active") {
      formatted = val === true ? "Active" : "Deactivated";
    } else if (key === "old_role" || key === "new_role") {
      const normalized = normalizeUserRole(val);
      formatted = normalized ? getRoleLabel(normalized) : String(val);
    } else if (typeof val === "boolean") {
      formatted = val ? "Yes" : "No";
    } else if (typeof val === "object") {
      formatted = JSON.stringify(val);
    } else {
      formatted = String(val);
    }

    return { key, label, value: formatted };
  });
}

export function AuditLogsPage() {
  const { isDemoMode } = useAuth();
  const [logs, setLogs] = useState<AuditLogRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filterTable, setFilterTable] = useState("All");
  const [filterAction, setFilterAction] = useState<string>("All");
  const [search, setSearch] = useState("");
  const [selectedEntry, setSelectedEntry] = useState<AuditLogRecord | null>(null);

  const fetchLogs = async (options?: { background?: boolean }) => {
    const isBg = options?.background === true;
    if (isBg) setRefreshing(true);
    else setLoading(true);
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
      if (isBg) setRefreshing(false);
      else setLoading(false);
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

  const handleExportCsv = () => {
    if (filtered.length === 0) return;
    const headers = [
      "timestamp",
      "actor_email",
      "actor_role",
      "action",
      "target_table",
      "target_id",
      "summary",
      "metadata",
    ];
    const rows = filtered.map((entry) => [
      formatAuditTimestamp(entry.created_at),
      entry.actor_email || "system",
      entry.actor_role || "system",
      entry.action,
      entry.target_table,
      entry.target_id ?? "",
      entry.summary,
      entry.metadata && Object.keys(entry.metadata).length > 0
        ? JSON.stringify(entry.metadata)
        : "",
    ]);
    const csv = buildCsvContent(headers, rows);
    const stamp = new Date().toISOString().slice(0, 10);
    downloadCsvFile(`tala-audit-logs_${stamp}.csv`, csv);
    toast.success(`Exported ${filtered.length} audit log event${filtered.length === 1 ? "" : "s"} to CSV.`);
  };

  const selectedMetadataRows = useMemo(
    () => formatAuditMetadataEntries(selectedEntry?.metadata),
    [selectedEntry],
  );

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 overflow-auto h-full bg-[#F8FAFC]">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#E2E8F0]">
        <div>
          <h2 className="text-lg font-semibold text-[#0F172A]">
            Immutable Audit Trail
          </h2>
          <p className="text-sm text-[#475569] mt-0.5">
            Read-only record of content updates, clinical triage changes, and
            staff role or status modifications.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={loading || filtered.length === 0}
            className="min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white border border-[#E2E8F0] hover:border-[#0F766E] text-[#0F172A] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Download className="w-3.5 h-3.5 text-[#475569]" aria-hidden="true" />
            Export CSV
          </button>

          <button
            type="button"
            onClick={() => void fetchLogs({ background: true })}
            disabled={loading || refreshing}
            className="min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white border border-[#E2E8F0] hover:border-[#0F766E] text-[#0F172A] text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loading || refreshing ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            Refresh
          </button>
        </div>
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
        <search className="flex flex-wrap items-center gap-3 flex-1 min-w-0">
          <div className="relative w-full sm:w-64">
            <Search
              className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              maxLength={120}
              aria-label="Search audit logs"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search actor, summary, or ID..."
              className="pl-9 pr-4 py-2 min-h-[44px] bg-white border border-[#CBD5E1] rounded-lg text-sm text-[#0F172A] w-full focus:border-[#0F766E]"
            />
          </div>

          <select
            aria-label="Filter by table"
            value={filterTable}
            onChange={(e) => setFilterTable(e.target.value)}
            className="min-h-[44px] px-3.5 py-2 bg-white border border-[#CBD5E1] rounded-lg text-sm text-[#475569] focus:border-[#0F766E] cursor-pointer"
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
            className="min-h-[44px] px-3.5 py-2 bg-white border border-[#CBD5E1] rounded-lg text-sm text-[#475569] focus:border-[#0F766E] cursor-pointer"
          >
            {ACTION_OPTIONS.map((act) => (
              <option key={act} value={act}>
                {act === "All" ? "All Actions" : act}
              </option>
            ))}
          </select>
        </search>

        <span className="text-xs font-mono text-[#64748B]">
          Showing {filtered.length} of {logs.length} event
          {logs.length === 1 ? "" : "s"}
        </span>
      </div>

      {/* Audit Table */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div
          className="overflow-x-auto"
          role="region"
          aria-label="Audit logs table"
          tabIndex={0}
        >
          <table className="w-full text-left border-collapse">
            <caption className="sr-only">
              Immutable audit log events across governed tables
            </caption>
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0]">
                <th scope="col" className="px-4 py-3.5 text-xs font-semibold text-[#475569]">
                  Timestamp
                </th>
                <th scope="col" className="px-4 py-3.5 text-xs font-semibold text-[#475569]">
                  Actor
                </th>
                <th scope="col" className="px-4 py-3.5 text-xs font-semibold text-[#475569]">
                  Role
                </th>
                <th scope="col" className="px-4 py-3.5 text-xs font-semibold text-[#475569]">
                  Action
                </th>
                <th scope="col" className="px-4 py-3.5 text-xs font-semibold text-[#475569]">
                  Target Table
                </th>
                <th scope="col" className="px-4 py-3.5 text-xs font-semibold text-[#475569]">
                  Summary
                </th>
                <th scope="col" className="px-4 py-3.5 text-xs font-semibold text-[#475569] text-right">
                  Details
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center">
                    <div className="inline-flex items-center gap-2 text-sm text-[#475569]">
                      <Loader2 className="w-4 h-4 animate-spin text-[#0F766E]" aria-hidden="true" />
                      Loading audit trail...
                    </div>
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center">
                    <ScrollText className="w-7 h-7 text-[#64748B] mx-auto mb-2" aria-hidden="true" />
                    <p className="text-sm text-[#475569] font-medium">
                      No audit events match your filters
                    </p>
                  </td>
                </tr>
              ) : (
                filtered.map((entry) => {
                  const parsedRole = normalizeUserRole(entry.actor_role);
                  const metaCount = entry.metadata
                    ? Object.keys(entry.metadata).length
                    : 0;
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
                      <td className="px-4 py-2 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setSelectedEntry(entry)}
                          aria-label={`Inspect audit event details for ${entry.target_table}`}
                          className="inline-flex items-center gap-1.5 min-h-[44px] px-3 py-2 rounded-lg bg-white border border-[#E2E8F0] hover:border-[#0F766E] text-[#475569] hover:text-[#0F766E] text-xs font-medium transition-colors cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Inspect</span>
                          {metaCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-[#F8FAFC] border border-[#E2E8F0] font-mono text-[10px] text-[#475569]">
                              {metaCount}
                            </span>
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Audit Event Details Modal */}
      <AccessibleModal
        open={selectedEntry !== null}
        onClose={() => setSelectedEntry(null)}
        title="Audit Event Details"
        description={
          selectedEntry
            ? `${selectedEntry.action} on ${selectedEntry.target_table} · ${formatAuditTimestamp(selectedEntry.created_at)}`
            : undefined
        }
        maxWidthClassName="max-w-lg"
        footer={
          <button
            type="button"
            onClick={() => setSelectedEntry(null)}
            className="min-h-[44px] px-4 py-2 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-semibold cursor-pointer"
          >
            Close
          </button>
        }
      >
        {selectedEntry && (
          <div className="space-y-5">
            <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl divide-y divide-[#E2E8F0]">
              <div className="px-4 py-2.5 flex items-center justify-between gap-4">
                <span className="text-xs text-[#64748B]">Event ID</span>
                <code className="text-xs font-mono text-[#0F172A] truncate">
                  {selectedEntry.id}
                </code>
              </div>
              <div className="px-4 py-2.5 flex items-center justify-between gap-4">
                <span className="text-xs text-[#64748B]">Actor</span>
                <span className="text-xs font-mono text-[#0F172A]">
                  {selectedEntry.actor_email || "system"}
                </span>
              </div>
              <div className="px-4 py-2.5 flex items-center justify-between gap-4">
                <span className="text-xs text-[#64748B]">Role</span>
                <span className="text-xs font-medium text-[#0F172A]">
                  {(() => {
                    const parsed = normalizeUserRole(selectedEntry.actor_role);
                    return parsed
                      ? getRoleLabel(parsed)
                      : selectedEntry.actor_role || "System";
                  })()}
                </span>
              </div>
              <div className="px-4 py-2.5 flex items-center justify-between gap-4">
                <span className="text-xs text-[#64748B]">Target Record</span>
                <code className="text-xs font-mono text-[#0F172A] truncate">
                  {selectedEntry.target_table}
                  {selectedEntry.target_id ? ` (${selectedEntry.target_id})` : ""}
                </code>
              </div>
              <div className="px-4 py-2.5 space-y-1">
                <span className="text-xs text-[#64748B] block">Summary</span>
                <p className="text-xs text-[#0F172A] leading-relaxed">
                  {selectedEntry.summary}
                </p>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-[#0F172A] mb-2">
                Recorded Metadata Payload
              </h3>
              {selectedMetadataRows.length === 0 ? (
                <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl px-4 py-5 text-center">
                  <p className="text-xs text-[#64748B]">
                    No additional metadata fields recorded for this event.
                  </p>
                </div>
              ) : (
                <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
                  <dl className="divide-y divide-[#E2E8F0]">
                    {selectedMetadataRows.map((row) => (
                      <div
                        key={row.key}
                        className="px-4 py-2.5 flex items-start justify-between gap-4"
                      >
                        <dt className="text-xs text-[#475569] font-medium shrink-0">
                          {row.label}
                        </dt>
                        <dd className="text-xs font-mono text-[#0F172A] text-right break-all">
                          {row.value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}
            </div>
          </div>
        )}
      </AccessibleModal>
    </div>
  );
}
