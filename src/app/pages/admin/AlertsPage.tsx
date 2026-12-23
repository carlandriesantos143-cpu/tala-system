import { useState, useEffect } from "react";
import {
  Plus,
  Search,
  Edit2,
  Trash2,
  Bell,
  AlertTriangle,
  AlertCircle,
  Info,
  Megaphone,
  Clock,
  MapPin,
  Loader2,
  RefreshCw,
  CheckCircle2,
  RotateCcw,
} from "lucide-react";
import { supabase } from "@/app/utils/supabase/client";
import { useAuth } from "@/app/context/AuthContext";
import { demoSandbox } from "@/app/services/demoSandbox";
import { refreshResidentCacheInBackground } from "@/app/services/syncService";
import { canDeleteContent } from "@/app/utils/permissions";
import {
  ALERT_DATE_MIN,
  ALERT_PRIORITIES,
  ALERT_STATUSES,
  FIELD_LIMITS,
  SEARCH_MAX_LENGTH,
  focusFirstInvalidField,
  formatSafeDate,
  getAlertDateMax,
  getLocalIsoDate,
  validateAlertForm,
  type AlertField,
  type FieldErrors,
} from "@/app/utils/adminValidation";
import { AccessibleModal } from "@/app/components/ui/AccessibleModal";
import { toast } from "sonner";

type Priority = "Critical" | "High" | "Medium" | "Low";
type AlertStatus = "Active" | "Resolved" | "Monitoring";

interface Alert {
  id: string;
  title: string;
  description: string;
  priority: Priority;
  status: AlertStatus;
  area: string;
  date: string;
  source: string;
}

type AlertForm = Omit<Alert, "id">;

const ALERT_FIELD_IDS: Record<AlertField, string> = {
  title: "alert-title",
  priority: "alert-priority",
  status: "alert-status",
  description: "alert-description",
  area: "alert-area",
  source: "alert-source",
  date: "alert-date",
};

function createEmptyAlertForm(): AlertForm {
  return {
    title: "",
    description: "",
    priority: "Medium",
    status: "Active",
    area: "",
    date: getLocalIsoDate(),
    source: "",
  };
}

const priorityColors: Record<Priority, { bg: string; text: string; icon: typeof Bell }> = {
  Critical: { bg: "bg-[#FEF2F2]", text: "text-[#B91C1C]", icon: AlertTriangle },
  High: { bg: "bg-[#FFFBEB]", text: "text-[#92400E]", icon: Bell },
  Medium: { bg: "bg-[#FFFBEB]", text: "text-[#92400E]", icon: AlertCircle },
  Low: { bg: "bg-[#F8FAFC]", text: "text-[#475569]", icon: Info },
};

const statusColors: Record<AlertStatus, { bg: string; text: string; dot: string }> = {
  Active: { bg: "bg-[#F0FDF4]", text: "text-[#15803D]", dot: "bg-[#15803D]" },
  Resolved: { bg: "bg-[#F8FAFC]", text: "text-[#475569]", dot: "bg-[#64748B]" },
  Monitoring: { bg: "bg-[#FFFBEB]", text: "text-[#92400E]", dot: "bg-[#B45309]" },
};

function getPriorityConfig(priority: string | null | undefined) {
  if (priority && priority in priorityColors) {
    return priorityColors[priority as Priority];
  }
  return priorityColors.Medium;
}

function getStatusConfig(status: string | null | undefined) {
  if (status && status in statusColors) {
    return statusColors[status as AlertStatus];
  }
  return statusColors.Active;
}

export function AlertsPage() {
  const { user, role, isDemoMode } = useAuth();
  const allowDelete = canDeleteContent(role);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filterPriority, setFilterPriority] = useState("All");
  const [filterStatus, setFilterStatus] = useState<"All" | AlertStatus>("All");
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<AlertForm>(createEmptyAlertForm);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<AlertField>>({});
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    void fetchAlerts();
  }, [isDemoMode]);

  const fetchAlerts = async (options?: { background?: boolean }) => {
    const isBg = options?.background === true;
    if (isBg) setRefreshing(true);
    else setLoading(true);
    try {
      if (isDemoMode) {
        setAlerts(demoSandbox.getAlerts());
        return;
      }

      const { data, error } = await supabase
        .from("health_alerts")
        .select("*")
        .order("date", { ascending: false });

      if (!error && data) {
        setAlerts(data as Alert[]);
      } else if (error) {
        console.error("Error loading alerts:", error);
        toast.error("Failed to load alerts. Check your connection.");
      }
    } finally {
      if (isBg) setRefreshing(false);
      else setLoading(false);
    }
  };

  const filtered = alerts.filter((a) => {
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      (a.title ?? "").toLowerCase().includes(q) ||
      (a.area ?? "").toLowerCase().includes(q) ||
      (a.description ?? "").toLowerCase().includes(q) ||
      (a.source ?? "").toLowerCase().includes(q);
    const matchPriority = filterPriority === "All" || a.priority === filterPriority;
    const matchStatus = filterStatus === "All" || a.status === filterStatus;
    return matchSearch && matchPriority && matchStatus;
  });

  const openAdd = () => {
    setForm(createEmptyAlertForm());
    setFieldErrors({});
    setEditingId(null);
    setShowModal(true);
  };

  const openEdit = (alert: Alert) => {
    setForm({
      title: alert.title,
      description: alert.description,
      priority: alert.priority,
      status: alert.status,
      area: alert.area ?? "",
      date: /^\d{4}-\d{2}-\d{2}$/.test(alert.date ?? "")
        ? alert.date
        : getLocalIsoDate(),
      source: alert.source ?? "",
    });
    setFieldErrors({});
    setEditingId(alert.id);
    setShowModal(true);
  };

  const handleSave = async () => {
    const validation = validateAlertForm(form);
    if (!validation.ok) {
      setFieldErrors(validation.errors);
      focusFirstInvalidField(ALERT_FIELD_IDS, validation.firstErrorField);
      return;
    }
    if (saving) return;

    const payload = validation.value;
    setFieldErrors({});
    setSaving(true);

    try {
      if (isDemoMode) {
        if (!user) {
          toast.error("You must be signed in to save.");
          return;
        }
        demoSandbox.saveAlert(payload, editingId, {
          id: user.id,
          email: user.email,
          role: user.role,
        });
        await fetchAlerts({ background: true });
        setShowModal(false);
        toast.success(
          editingId
            ? "Alert updated in Demo Sandbox."
            : "Alert published in Demo Sandbox.",
        );
        return;
      }

      if (editingId) {
        const { data: updatedRows, error } = await supabase
          .from("health_alerts")
          .update(payload)
          .eq("id", editingId)
          .select("id");

        if (error) throw error;
        if (!updatedRows || updatedRows.length === 0) {
          throw new Error(
            "Update was rejected by database permissions or the alert no longer exists.",
          );
        }
      } else {
        const { data: insertedRows, error } = await supabase
          .from("health_alerts")
          .insert([payload])
          .select("id");

        if (error) throw error;
        if (!insertedRows || insertedRows.length === 0) {
          throw new Error("Insert was rejected by database permissions.");
        }
      }

      await fetchAlerts({ background: true });
      refreshResidentCacheInBackground();
      setShowModal(false);
      toast.success(editingId ? "Alert updated." : "Alert published.");
    } catch (error: unknown) {
      console.error("Error saving alert:", error);
      const msg = error instanceof Error ? error.message : "Unknown error";
      toast.error(`Failed to save alert: ${msg}`);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (alert: Alert) => {
    if (!user) {
      toast.error("You must be signed in to update alert status.");
      return;
    }
    if (togglingId) return;

    const nextStatus: AlertStatus =
      alert.status === "Resolved" ? "Active" : "Resolved";

    setTogglingId(alert.id);
    try {
      if (isDemoMode) {
        demoSandbox.toggleAlertStatus(alert.id, {
          id: user.id,
          email: user.email,
          role: user.role,
        });
        await fetchAlerts({ background: true });
        toast.success(
          nextStatus === "Resolved"
            ? "Alert marked as Resolved in Demo Sandbox."
            : "Alert re-activated in Demo Sandbox.",
        );
        return;
      }

      const { data: updatedRows, error } = await supabase
        .from("health_alerts")
        .update({ status: nextStatus })
        .eq("id", alert.id)
        .select("id");

      if (error) throw error;
      if (!updatedRows || updatedRows.length === 0) {
        throw new Error(
          "Status update was rejected by database permissions or the alert no longer exists.",
        );
      }

      await fetchAlerts({ background: true });
      refreshResidentCacheInBackground();
      toast.success(
        nextStatus === "Resolved"
          ? "Alert marked as Resolved."
          : "Alert re-activated.",
      );
    } catch (error: unknown) {
      console.error("Error toggling alert status:", error);
      const msg = error instanceof Error ? error.message : "Unknown error";
      toast.error(`Failed to update alert status: ${msg}`);
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (!allowDelete || !user) {
      toast.error("Only Super Admins can permanently delete alerts.");
      setDeleteConfirm(null);
      return;
    }
    if (deletingId) return;

    setDeletingId(id);
    try {
      if (isDemoMode) {
        demoSandbox.deleteAlert(id, {
          id: user.id,
          email: user.email,
          role: user.role,
        });
        await fetchAlerts({ background: true });
        toast.success("Alert deleted from Demo Sandbox.");
        setDeleteConfirm(null);
        return;
      }

      const { data: deletedRows, error } = await supabase
        .from("health_alerts")
        .delete()
        .eq("id", id)
        .select("id");

      if (error) throw error;
      if (!deletedRows || deletedRows.length === 0) {
        throw new Error(
          "Delete was rejected by database permissions or the alert no longer exists.",
        );
      }

      await fetchAlerts({ background: true });
      refreshResidentCacheInBackground();
      toast.success("Alert deleted.");
      setDeleteConfirm(null);
    } catch (error: unknown) {
      console.error("Error deleting alert:", error);
      const msg = error instanceof Error ? error.message : "Unknown error";
      toast.error(`Failed to delete alert: ${msg}`);
    } finally {
      setDeletingId(null);
    }
  };

  const activeCount = alerts.filter((a) => a.status === "Active").length;
  const criticalCount = alerts.filter((a) => a.priority === "Critical" && a.status === "Active").length;

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 overflow-auto h-full bg-[#F8FAFC]">
      {/* Stats Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-[#E2E8F0] rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-[#E2E8F0]">
        {[
          { label: "Total Alerts", value: alerts.length, icon: Bell, iconColor: "text-[#0F766E]" },
          { label: "Active Now", value: activeCount, icon: Megaphone, iconColor: "text-[#15803D]" },
          { label: "Critical Priority", value: criticalCount, icon: AlertTriangle, iconColor: "text-[#B91C1C]" },
          { label: "High Priority", value: alerts.filter((a) => a.priority === "High" && a.status === "Active").length, icon: AlertCircle, iconColor: "text-[#B45309]" },
        ].map((s) => {
          const Icon = s.icon;
          return (
            <div key={s.label} className="p-4 flex items-center gap-3">
              <Icon className={`w-5 h-5 shrink-0 ${s.iconColor}`} aria-hidden="true" />
              <div>
                <p className="text-xs text-[#64748B]">{s.label}</p>
                <p className="text-xl font-bold font-mono text-[#0F172A]">{s.value}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-0">
          <search className="relative flex-1 sm:flex-none sm:w-72 min-w-[200px]">
            <label htmlFor="alerts-search" className="sr-only">
              Search alerts
            </label>
            <Search
              className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="alerts-search"
              type="search"
              maxLength={SEARCH_MAX_LENGTH}
              placeholder="Search alerts..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full min-h-[44px] pl-10 pr-4 py-2 bg-white border border-[#E2E8F0] rounded-lg text-sm text-[#0F172A] placeholder:text-[#64748B] focus:border-[#0F766E] transition-colors"
            />
          </search>
          <label htmlFor="alerts-filter-priority" className="sr-only">
            Filter by priority
          </label>
          <select
            id="alerts-filter-priority"
            value={filterPriority}
            onChange={(e) => setFilterPriority(e.target.value)}
            className="min-h-[44px] px-4 py-2 bg-white border border-[#E2E8F0] rounded-lg text-sm text-[#0F172A] focus:border-[#0F766E] cursor-pointer"
          >
            <option value="All">All Priorities</option>
            {["Critical", "High", "Medium", "Low"].map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
          <label htmlFor="alerts-filter-status" className="sr-only">
            Filter by status
          </label>
          <select
            id="alerts-filter-status"
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value as "All" | AlertStatus)}
            className="min-h-[44px] px-4 py-2 bg-white border border-[#E2E8F0] rounded-lg text-sm text-[#0F172A] focus:border-[#0F766E] cursor-pointer"
          >
            <option value="All">All Statuses</option>
            {(["Active", "Monitoring", "Resolved"] as const).map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void fetchAlerts({ background: true })}
            className="inline-flex items-center gap-2 min-h-[44px] px-3.5 py-2 bg-white border border-[#E2E8F0] hover:border-[#0F766E] text-[#0F172A] rounded-lg transition-colors cursor-pointer text-xs font-semibold disabled:opacity-50"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            Refresh
          </button>
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 bg-[#0F766E] text-white rounded-lg hover:bg-[#115E59] transition-colors cursor-pointer text-sm font-medium shrink-0"
          >
            <Plus className="w-4 h-4" aria-hidden="true" /> Create Alert
          </button>
        </div>
      </div>

      {/* Resident visibility note */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl px-4 py-3 flex items-start gap-2.5">
        <Info className="w-4 h-4 text-[#0F766E] shrink-0 mt-0.5" aria-hidden="true" />
        <p className="text-xs text-[#475569] leading-relaxed">
          Only <strong className="font-semibold text-[#0F172A]">Active</strong> alerts are synced and displayed to residents in the TALA PWA.{" "}
          <span className="font-medium text-[#0F172A]">Monitoring</span> and{" "}
          <span className="font-medium text-[#0F172A]">Resolved</span> advisories stay in the Admin console for staff reference.
        </p>
      </div>

      {/* Content Grid */}
      <div className="space-y-4">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-16 bg-white rounded-xl border border-[#E2E8F0]">
            <Loader2 className="w-7 h-7 animate-spin text-[#0F766E] mb-3" aria-hidden="true" />
            <p className="text-sm text-[#475569]">Loading health alerts...</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 bg-white rounded-xl border border-[#E2E8F0]">
            <div className="bg-[#F8FAFC] border border-[#E2E8F0] p-3.5 rounded-full mb-3">
              <Bell className="w-7 h-7 text-[#64748B]" aria-hidden="true" />
            </div>
            <p className="text-sm text-[#475569]">No alerts found matching your criteria.</p>
          </div>
        ) : (
          filtered.map((alert) => {
            const priorityConfig = getPriorityConfig(alert.priority);
            const statusConfig = getStatusConfig(alert.status);
            const PriorityIcon = priorityConfig.icon;

            return (
              <div key={alert.id} className="bg-white rounded-xl p-5 sm:p-6 border border-[#E2E8F0] transition-colors">
                <div className="flex flex-col sm:flex-row gap-4 sm:gap-5">
                  <div className={`${priorityConfig.bg} p-3.5 rounded-xl h-fit w-fit shrink-0`}>
                    <PriorityIcon className={`w-5 h-5 ${priorityConfig.text}`} aria-hidden="true" />
                  </div>
                  <div className="flex-1 min-w-0 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 mb-1.5">
                          <h3 className="text-base font-semibold text-[#0F172A]">{alert.title}</h3>
                          <span className={`px-2.5 py-0.5 rounded-md text-xs font-medium ${priorityConfig.bg} ${priorityConfig.text}`}>
                            {alert.priority} Priority
                          </span>
                          <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-medium ${statusConfig.bg} ${statusConfig.text}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${statusConfig.dot}`} aria-hidden="true" />
                            {alert.status}
                          </span>
                        </div>
                        <p className="text-sm text-[#475569] leading-relaxed">{alert.description}</p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={togglingId === alert.id}
                          onClick={() => void handleToggleStatus(alert)}
                          className={`inline-flex items-center gap-1.5 min-h-[44px] px-3 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap ${
                            alert.status === "Resolved"
                              ? "bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D] hover:bg-[#DCFCE7]"
                              : "bg-white border-[#E2E8F0] text-[#475569] hover:border-[#0F766E] hover:text-[#0F766E]"
                          }`}
                        >
                          {togglingId === alert.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                          ) : alert.status === "Resolved" ? (
                            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                          {alert.status === "Resolved" ? "Re-activate" : "Resolve"}
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(alert)}
                          aria-label={`Edit ${alert.title}`}
                          title="Edit Alert"
                          className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[#475569] hover:text-[#0F766E] hover:bg-[#F0FDFA] rounded-lg transition-colors cursor-pointer"
                        >
                          <Edit2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                        {allowDelete &&
                          (deleteConfirm === alert.id ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={deletingId === alert.id}
                                onClick={() => void handleDelete(alert.id)}
                                className="inline-flex items-center gap-1 min-h-[44px] px-3 bg-[#DC2626] hover:bg-[#B91C1C] text-white rounded-lg cursor-pointer disabled:opacity-60 text-xs font-medium"
                              >
                                {deletingId === alert.id && (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                                )}
                                Confirm
                              </button>
                              <button
                                type="button"
                                disabled={deletingId === alert.id}
                                onClick={() => setDeleteConfirm(null)}
                                className="min-h-[44px] px-3 bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] hover:bg-[#F1F5F9] rounded-lg cursor-pointer disabled:opacity-60 text-xs font-medium"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setDeleteConfirm(alert.id)}
                              aria-label={`Delete ${alert.title}`}
                              title="Delete Alert (Super Admin)"
                              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[#475569] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-lg transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" aria-hidden="true" />
                            </button>
                          ))}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-3.5 border-t border-[#E2E8F0] text-xs text-[#475569]">
                      <div className="flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5 text-[#64748B]" aria-hidden="true" />{alert.area}</div>
                      <div className="flex items-center gap-1.5 font-mono"><Clock className="w-3.5 h-3.5 text-[#64748B]" aria-hidden="true" />{formatSafeDate(alert.date)}</div>
                      <div className="flex items-center gap-1.5"><Info className="w-3.5 h-3.5 text-[#64748B]" aria-hidden="true" />Source: {alert.source}</div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Add / Edit Alert Modal */}
      <AccessibleModal
        open={showModal}
        onClose={() => setShowModal(false)}
        preventClose={saving}
        title={editingId ? "Edit Alert" : "Create New Alert"}
        maxWidthClassName="max-w-xl"
        footer={
          <>
            <button
              type="button"
              disabled={saving}
              onClick={() => setShowModal(false)}
              className="min-h-[44px] px-5 py-2 bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] rounded-lg hover:bg-[#F1F5F9] transition-colors cursor-pointer disabled:opacity-60 text-sm font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="alert-modal-form"
              disabled={saving}
              className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2 bg-[#0F766E] text-white rounded-lg hover:bg-[#115E59] transition-colors cursor-pointer disabled:opacity-60 text-sm font-medium"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              {editingId ? "Save Changes" : "Publish Alert"}
            </button>
          </>
        }
      >
        <form
          id="alert-modal-form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void handleSave();
          }}
          className="space-y-4"
        >
          <div>
            <label
              htmlFor="alert-title"
              className="block text-xs font-medium text-[#475569] mb-1.5"
            >
              Alert Title <span className="text-[#DC2626]" aria-hidden="true">*</span>
            </label>
            <input
              id="alert-title"
              name="title"
              type="text"
              required
              maxLength={FIELD_LIMITS.alertTitle.max}
              value={form.title}
              onChange={(e) => {
                setForm({ ...form, title: e.target.value });
                if (fieldErrors.title) {
                  setFieldErrors((prev) => ({ ...prev, title: undefined }));
                }
              }}
              placeholder="e.g. Dengue Season Preparedness (DOH 5S)"
              aria-invalid={Boolean(fieldErrors.title)}
              aria-describedby={fieldErrors.title ? "alert-title-error" : undefined}
              className={`w-full min-h-[44px] px-3.5 py-2 bg-white border rounded-lg text-sm text-[#0F172A] placeholder:text-[#64748B] transition-colors ${
                fieldErrors.title
                  ? "border-[#DC2626] focus:border-[#DC2626]"
                  : "border-[#CBD5E1] focus:border-[#0F766E]"
              }`}
            />
            {fieldErrors.title && (
              <p
                id="alert-title-error"
                role="alert"
                className="text-xs text-[#B91C1C] mt-1.5"
              >
                {fieldErrors.title}
              </p>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="alert-priority"
                className="block text-xs font-medium text-[#475569] mb-1.5"
              >
                Priority Level
              </label>
              <select
                id="alert-priority"
                name="priority"
                value={form.priority}
                onChange={(e) => {
                  setForm({ ...form, priority: e.target.value as Priority });
                  if (fieldErrors.priority) {
                    setFieldErrors((prev) => ({ ...prev, priority: undefined }));
                  }
                }}
                aria-invalid={Boolean(fieldErrors.priority)}
                aria-describedby={
                  fieldErrors.priority ? "alert-priority-error" : undefined
                }
                className="w-full min-h-[44px] px-3.5 py-2 bg-white border border-[#CBD5E1] rounded-lg text-sm text-[#0F172A] focus:border-[#0F766E] cursor-pointer"
              >
                {ALERT_PRIORITIES.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
              {fieldErrors.priority && (
                <p
                  id="alert-priority-error"
                  role="alert"
                  className="text-xs text-[#B91C1C] mt-1.5"
                >
                  {fieldErrors.priority}
                </p>
              )}
            </div>
            <div>
              <label
                htmlFor="alert-status"
                className="block text-xs font-medium text-[#475569] mb-1.5"
              >
                Status
              </label>
              <select
                id="alert-status"
                name="status"
                value={form.status}
                onChange={(e) => {
                  setForm({ ...form, status: e.target.value as AlertStatus });
                  if (fieldErrors.status) {
                    setFieldErrors((prev) => ({ ...prev, status: undefined }));
                  }
                }}
                aria-invalid={Boolean(fieldErrors.status)}
                aria-describedby={
                  fieldErrors.status ? "alert-status-error" : undefined
                }
                className="w-full min-h-[44px] px-3.5 py-2 bg-white border border-[#CBD5E1] rounded-lg text-sm text-[#0F172A] focus:border-[#0F766E] cursor-pointer"
              >
                {ALERT_STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              {fieldErrors.status && (
                <p
                  id="alert-status-error"
                  role="alert"
                  className="text-xs text-[#B91C1C] mt-1.5"
                >
                  {fieldErrors.status}
                </p>
              )}
            </div>
            <div>
              <label
                htmlFor="alert-date"
                className="block text-xs font-medium text-[#475569] mb-1.5"
              >
                Advisory Date <span className="text-[#DC2626]" aria-hidden="true">*</span>
              </label>
              <input
                id="alert-date"
                name="date"
                type="date"
                required
                min={ALERT_DATE_MIN}
                max={getAlertDateMax()}
                value={form.date}
                onChange={(e) => {
                  setForm({ ...form, date: e.target.value });
                  if (fieldErrors.date) {
                    setFieldErrors((prev) => ({ ...prev, date: undefined }));
                  }
                }}
                aria-invalid={Boolean(fieldErrors.date)}
                aria-describedby={fieldErrors.date ? "alert-date-error" : undefined}
                className={`w-full min-h-[44px] px-3.5 py-2 bg-white border rounded-lg text-sm font-mono text-[#0F172A] transition-colors ${
                  fieldErrors.date
                    ? "border-[#DC2626] focus:border-[#DC2626]"
                    : "border-[#CBD5E1] focus:border-[#0F766E]"
                }`}
              />
              {fieldErrors.date && (
                <p
                  id="alert-date-error"
                  role="alert"
                  className="text-xs text-[#B91C1C] mt-1.5"
                >
                  {fieldErrors.date}
                </p>
              )}
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="alert-description"
                className="block text-xs font-medium text-[#475569]"
              >
                Description & Instructions <span className="text-[#DC2626]" aria-hidden="true">*</span>
              </label>
              <span className="text-[11px] font-mono text-[#64748B]">
                {form.description.length.toLocaleString()} /{" "}
                {FIELD_LIMITS.alertDescription.max.toLocaleString()}
              </span>
            </div>
            <textarea
              id="alert-description"
              name="description"
              required
              maxLength={FIELD_LIMITS.alertDescription.max}
              value={form.description}
              onChange={(e) => {
                setForm({ ...form, description: e.target.value });
                if (fieldErrors.description) {
                  setFieldErrors((prev) => ({ ...prev, description: undefined }));
                }
              }}
              placeholder="Provide details and instructions for residents..."
              rows={3}
              aria-invalid={Boolean(fieldErrors.description)}
              aria-describedby={
                fieldErrors.description ? "alert-description-error" : undefined
              }
              className={`w-full px-3.5 py-2.5 bg-white border rounded-lg text-sm text-[#0F172A] placeholder:text-[#64748B] resize-y transition-colors ${
                fieldErrors.description
                  ? "border-[#DC2626] focus:border-[#DC2626]"
                  : "border-[#CBD5E1] focus:border-[#0F766E]"
              }`}
            />
            {fieldErrors.description && (
              <p
                id="alert-description-error"
                role="alert"
                className="text-xs text-[#B91C1C] mt-1.5"
              >
                {fieldErrors.description}
              </p>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="alert-area"
                className="block text-xs font-medium text-[#475569] mb-1.5"
              >
                Affected Area <span className="text-[#DC2626]" aria-hidden="true">*</span>
              </label>
              <input
                id="alert-area"
                name="area"
                type="text"
                required
                maxLength={FIELD_LIMITS.alertArea.max}
                value={form.area}
                onChange={(e) => {
                  setForm({ ...form, area: e.target.value });
                  if (fieldErrors.area) {
                    setFieldErrors((prev) => ({ ...prev, area: undefined }));
                  }
                }}
                placeholder="Nationwide"
                aria-invalid={Boolean(fieldErrors.area)}
                aria-describedby={fieldErrors.area ? "alert-area-error" : undefined}
                className={`w-full min-h-[44px] px-3.5 py-2 bg-white border rounded-lg text-sm text-[#0F172A] placeholder:text-[#64748B] transition-colors ${
                  fieldErrors.area
                    ? "border-[#DC2626] focus:border-[#DC2626]"
                    : "border-[#CBD5E1] focus:border-[#0F766E]"
                }`}
              />
              {fieldErrors.area && (
                <p
                  id="alert-area-error"
                  role="alert"
                  className="text-xs text-[#B91C1C] mt-1.5"
                >
                  {fieldErrors.area}
                </p>
              )}
            </div>
            <div>
              <label
                htmlFor="alert-source"
                className="block text-xs font-medium text-[#475569] mb-1.5"
              >
                Source <span className="text-[#DC2626]" aria-hidden="true">*</span>
              </label>
              <input
                id="alert-source"
                name="source"
                type="text"
                required
                maxLength={FIELD_LIMITS.alertSource.max}
                value={form.source}
                onChange={(e) => {
                  setForm({ ...form, source: e.target.value });
                  if (fieldErrors.source) {
                    setFieldErrors((prev) => ({ ...prev, source: undefined }));
                  }
                }}
                placeholder="DOH / NDRRMC"
                aria-invalid={Boolean(fieldErrors.source)}
                aria-describedby={
                  fieldErrors.source ? "alert-source-error" : undefined
                }
                className={`w-full min-h-[44px] px-3.5 py-2 bg-white border rounded-lg text-sm text-[#0F172A] placeholder:text-[#64748B] transition-colors ${
                  fieldErrors.source
                    ? "border-[#DC2626] focus:border-[#DC2626]"
                    : "border-[#CBD5E1] focus:border-[#0F766E]"
                }`}
              />
              {fieldErrors.source && (
                <p
                  id="alert-source-error"
                  role="alert"
                  className="text-xs text-[#B91C1C] mt-1.5"
                >
                  {fieldErrors.source}
                </p>
              )}
            </div>
          </div>
        </form>
      </AccessibleModal>
    </div>
  );
}