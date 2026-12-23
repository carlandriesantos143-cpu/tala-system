import { useState, useEffect, useMemo } from "react";
import { supabase } from "@/app/utils/supabase/client";
import { useAuth } from "@/app/context/AuthContext";
import { demoSandbox } from "@/app/services/demoSandbox";
import { TALA_STAR_PATH } from "@/app/components/TalaLogo";
import { buildCsvContent, downloadCsvFile } from "@/app/utils/csvExport";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
  Area,
  AreaChart,
} from "recharts";
import {
  Activity,
  ClipboardCheck,
  AlertCircle,
  ShieldCheck,
  TrendingDown,
  CalendarDays,
  Info,
  ChevronDown,
  Loader2,
  BarChart3,
  Download,
  Printer,
} from "lucide-react";

// ── Session row shape (anonymous aggregate, zero resident PII) ──
interface TriageSession {
  id: string;
  urgency_result: string | null;
  age_group: string | null;
  user_type: string | null;
  red_flag_count: number | null;
  flagged_clusters: string[] | null;
  completed: boolean | null;
  is_offline: boolean | null;
  created_at: string;
}

const URGENCY_META: Record<string, { label: string; color: string }> = {
  Emergency: { label: "Emergency", color: "#DC2626" },
  Urgent: { label: "Urgent", color: "#EA580C" },
  "Semi-Urgent": { label: "Semi-Urgent", color: "#D97706" },
  "Non-Urgent": { label: "Non-Urgent", color: "#15803D" },
};
const URGENCY_ORDER = ["Emergency", "Urgent", "Semi-Urgent", "Non-Urgent"];

const timeRange = ["Last 7 Days", "Last 30 Days", "Last 90 Days", "All Time"];
const rangeDays: Record<string, number | null> = {
  "Last 7 Days": 7,
  "Last 30 Days": 30,
  "Last 90 Days": 90,
  "All Time": null,
};

// ── Aggregation helpers ──────────────────────────────────────
function computeWeekly(sessions: TriageSession[]) {
  const now = Date.now();
  const buckets = [0, 1, 2, 3].map(() => ({ assessments: 0, completed: 0 }));
  sessions.forEach((s) => {
    const w = Math.floor(
      (now - new Date(s.created_at).getTime()) / (7 * 24 * 60 * 60 * 1000),
    );
    if (w >= 0 && w < 4) {
      buckets[w].assessments++;
      if (s.completed) buckets[w].completed++;
    }
  });
  // Order oldest week (w=3) left to newest week (w=0) right
  return [3, 2, 1, 0].map((w, i) => ({
    week: `Week ${i + 1}`,
    assessments: buckets[w].assessments,
    completed: buckets[w].completed,
  }));
}

function computeMonthly(sessions: TriageSession[]) {
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const now = new Date();
  const months = [] as {
    key: string; month: string; emergency: number; urgent: number; semiUrgent: number; nonUrgent: number;
  }[];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push({ key: `${d.getFullYear()}-${d.getMonth()}`, month: monthNames[d.getMonth()], emergency: 0, urgent: 0, semiUrgent: 0, nonUrgent: 0 });
  }
  const idxByKey: Record<string, number> = {};
  months.forEach((m, i) => (idxByKey[m.key] = i));
  sessions.forEach((s) => {
    const d = new Date(s.created_at);
    const idx = idxByKey[`${d.getFullYear()}-${d.getMonth()}`];
    if (idx === undefined) return;
    if (s.urgency_result === "Emergency") months[idx].emergency++;
    else if (s.urgency_result === "Urgent") months[idx].urgent++;
    else if (s.urgency_result === "Semi-Urgent") months[idx].semiUrgent++;
    else if (s.urgency_result === "Non-Urgent") months[idx].nonUrgent++;
  });
  return months;
}

function computeStats(sessions: TriageSession[]) {
  const total = sessions.length;
  const completed = sessions.filter((s) => s.completed).length;
  const abandoned = total - completed;
  const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;
  const redFlagTriggers = sessions.filter((s) => (s.red_flag_count ?? 0) > 0).length;

  const outcomeCounts: Record<string, number> = { Emergency: 0, Urgent: 0, "Semi-Urgent": 0, "Non-Urgent": 0 };
  sessions.forEach((s) => {
    if (s.urgency_result && s.urgency_result in outcomeCounts) outcomeCounts[s.urgency_result]++;
  });
  const triageOutcomes = URGENCY_ORDER.map((u) => ({
    name: URGENCY_META[u].label, value: outcomeCounts[u], color: URGENCY_META[u].color,
  }));

  const ageMap: Record<string, number> = {};
  sessions.forEach((s) => {
    const g = s.age_group ?? "Unknown";
    ageMap[g] = (ageMap[g] ?? 0) + 1;
  });
  const ageDistribution = Object.entries(ageMap).map(([group, count]) => ({ group, count }));

  const symptomMap: Record<string, number> = {};
  sessions.forEach((s) => (s.flagged_clusters ?? []).forEach((c) => { symptomMap[c] = (symptomMap[c] ?? 0) + 1; }));
  const symptomEntries = Object.entries(symptomMap).sort((a, b) => b[1] - a[1]);
  const symptomTotal = symptomEntries.reduce((sum, [, c]) => sum + c, 0);
  const topSymptoms = symptomEntries.slice(0, 8).map(([symptom, count]) => ({
    symptom, count, pct: symptomTotal > 0 ? Math.round((count / symptomTotal) * 100) : 0,
  }));

  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const dayCounts = [0, 0, 0, 0, 0, 0, 0];
  sessions.forEach((s) => { dayCounts[new Date(s.created_at).getDay()]++; });
  const dailyVolume = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => ({
    day, count: dayCounts[dayNames.indexOf(day)],
  }));

  return {
    total, completed, abandoned, completionRate, redFlagTriggers,
    triageOutcomes, ageDistribution, topSymptoms, dailyVolume,
    weeklyTrend: computeWeekly(sessions),
    outcomeByMonth: computeMonthly(sessions),
  };
}

// ── Component ──
export function AnalyticsPage() {
  const { isDemoMode } = useAuth();
  const [range, setRange] = useState("Last 30 Days");
  const [rangeOpen, setRangeOpen] = useState(false);
  const [sessions, setSessions] = useState<TriageSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    if (!rangeOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setRangeOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [rangeOpen]);

  useEffect(() => {
    const fetchSessions = async () => {
      setLoading(true);
      setLoadError(false);
      const days = rangeDays[range];

      if (isDemoMode) {
        const cutoff = days ? Date.now() - days * 24 * 60 * 60 * 1000 : 0;
        const filteredDemo = demoSandbox
          .getSessions()
          .filter((s) => !days || new Date(s.created_at).getTime() >= cutoff);
        setSessions(filteredDemo);
        setLoading(false);
        return;
      }

      let query = supabase.from("triage_sessions").select("*").order("created_at", { ascending: false });
      if (days) {
        const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
        query = query.gte("created_at", since);
      }
      const { data, error } = await query;
      if (error) {
        console.error("Error loading analytics:", error);
        setLoadError(true);
      } else {
        setSessions((data ?? []) as TriageSession[]);
      }
      setLoading(false);
    };
    void fetchSessions();
  }, [range, isDemoMode]);

  const stats = useMemo(() => computeStats(sessions), [sessions]);

  // ── CSV export (formula-injection sanitized, respects date range) ──
  const downloadCsv = () => {
    if (!sessions.length) return;
    const headers = [
      "created_at",
      "urgency_result",
      "age_group",
      "user_type",
      "red_flag_count",
      "status",
      "connection",
      "flagged_clusters",
    ];
    const rows = sessions.map((s) => [
      s.created_at,
      s.urgency_result ?? "",
      s.age_group ?? "",
      s.user_type ?? "",
      s.red_flag_count ?? 0,
      s.completed ? "completed" : "abandoned",
      s.is_offline ? "offline" : "online",
      (s.flagged_clusters ?? []).join("; "),
    ]);
    const csv = buildCsvContent(headers, rows);
    const filename = `tala-triage-sessions_${range.replace(/\s+/g, "-").toLowerCase()}_${new Date().toISOString().slice(0, 10)}.csv`;
    downloadCsvFile(filename, csv);
  };

  // ── PDF report (dependency-free: styled HTML -> browser print/Save as PDF) ──
  // Uses local Inter/system-ui font stack so report printing works 100% offline.
  const printReport = () => {
    if (!sessions.length) return;
    const esc = (s: unknown) =>
      String(s).replace(/[&<>"']/g, (c) =>
        ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string),
      );
    const generated = new Date().toLocaleString("en-PH", { dateStyle: "long", timeStyle: "short" });
    // Browser uses <title> as the default filename for "Save as PDF".
    const stamp = new Date().toISOString().slice(0, 10);
    const reportName = `tala-triage-report_${range.replace(/\s+/g, "-").toLowerCase()}_${stamp}`;

    const kpis: [string, string | number][] = [
      ["Total Assessments", stats.total.toLocaleString()],
      ["Completed", stats.completed.toLocaleString()],
      ["Abandoned", stats.abandoned.toLocaleString()],
      ["Completion Rate", `${stats.completionRate}%`],
      ["Red Flags", stats.redFlagTriggers.toLocaleString()],
    ];
    const kpiHtml = kpis
      .map(([l, v]) => `<div class="kpi"><div class="lbl">${esc(l)}</div><div class="val">${esc(v)}</div></div>`)
      .join("");

    const outcomeRows = stats.triageOutcomes
      .map((o) => {
        const share = stats.completed ? Math.round((o.value / stats.completed) * 100) : 0;
        return `<tr><td><span class="dot" style="background:${o.color}"></span>${esc(o.name)}</td><td class="num">${o.value}</td><td class="num">${share}%</td></tr>`;
      })
      .join("");

    const ageRows =
      stats.ageDistribution
        .slice()
        .sort((a, b) => b.count - a.count)
        .map((a) => `<tr><td>${esc(a.group)}</td><td class="num">${a.count}</td></tr>`)
        .join("") || `<tr><td colspan="2" style="color:#94A3B8">No data</td></tr>`;

    const symptomRows =
      stats.topSymptoms
        .map((s) => `<tr><td>${esc(s.symptom)}</td><td class="num">${s.count}</td><td class="num">${s.pct}%</td></tr>`)
        .join("") || `<tr><td colspan="3" style="color:#94A3B8">No data</td></tr>`;

    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8" />
<title>${esc(reportName)}</title>
<style>
  *{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact;}
  @page{size:A4;margin:16mm 14mm;}
  body{font-family:'Inter',ui-sans-serif,system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;color:#0F172A;margin:0;background:#fff;}
  .head{display:flex;justify-content:space-between;align-items:flex-start;padding-bottom:14px;border-bottom:2px solid #0F766E;}
  .brand{display:flex;align-items:center;gap:10px;}
  .logo{width:34px;height:34px;border-radius:8px;background:#0F766E;display:flex;align-items:center;justify-content:center;}
  .brand h1{font-size:18px;font-weight:800;letter-spacing:-.02em;margin:0;color:#0F766E;}
  .brand p{margin:2px 0 0;font-size:11px;color:#64748B;font-weight:500;}
  .meta{text-align:right;font-size:10.5px;color:#64748B;line-height:1.5;}
  .range{display:inline-block;margin-top:5px;padding:3px 10px;border-radius:999px;background:rgba(16,185,129,.10);border:1px solid rgba(16,185,129,.28);color:#059669;font-weight:700;font-size:10px;}
  h2.section{font-size:12.5px;font-weight:700;color:#1E293B;margin:22px 0 10px;}
  h2.section span{color:#94A3B8;font-weight:500;font-size:10.5px;}
  .kpis{display:grid;grid-template-columns:repeat(5,1fr);gap:10px;margin-top:18px;}
  .kpi{border:1px solid #E2E8F0;border-radius:12px;padding:12px;}
  .kpi .lbl{font-size:8.5px;font-weight:600;letter-spacing:.04em;color:#94A3B8;text-transform:uppercase;}
  .kpi .val{font-size:20px;font-weight:800;color:#1E293B;margin-top:6px;}
  .card{border:1px solid #E2E8F0;border-radius:12px;padding:6px 14px;}
  table{width:100%;border-collapse:collapse;font-size:11px;}
  th{text-align:left;font-size:9px;text-transform:uppercase;letter-spacing:.04em;color:#94A3B8;font-weight:600;padding:8px;border-bottom:1px solid #E2E8F0;}
  td{padding:7px 8px;border-bottom:1px solid #F1F5F9;color:#334155;}
  td.num,th.num{text-align:right;}
  tr:last-child td{border-bottom:none;}
  .dot{display:inline-block;width:8px;height:8px;border-radius:999px;margin-right:8px;vertical-align:middle;}
  .cols{display:grid;grid-template-columns:1fr 1fr;gap:22px;}
  .note{margin-top:24px;padding:12px 14px;background:#F0FDF4;border:1px solid #DCFCE7;border-radius:12px;font-size:10px;color:#047857;line-height:1.5;}
  .foot{margin-top:14px;padding-top:12px;border-top:1px solid #E2E8F0;display:flex;justify-content:space-between;font-size:9px;color:#94A3B8;}
</style></head><body>
  <div class="head">
    <div class="brand">
      <div class="logo"><svg width="22" height="22" viewBox="0 0 40 40" fill="none"><path d="${TALA_STAR_PATH}" fill="#FFFFFF"/></svg></div>
      <div><h1>TALA</h1><p>Triage Analytics Report</p></div>
    </div>
    <div class="meta">Generated: ${esc(generated)}<br/>${isDemoMode ? "Sandbox Preview" : "TALA Offline Health Guide"}<br/><span class="range">${esc(range)}</span></div>
  </div>
  <div class="kpis">${kpiHtml}</div>
  <h2 class="section">Triage Outcomes <span>(of completed assessments)</span></h2>
  <div class="card"><table><thead><tr><th>Outcome</th><th class="num">Count</th><th class="num">Share</th></tr></thead><tbody>${outcomeRows}</tbody></table></div>
  <div class="cols">
    <div><h2 class="section">Age Distribution</h2><div class="card"><table><thead><tr><th>Age Group</th><th class="num">Assessments</th></tr></thead><tbody>${ageRows}</tbody></table></div></div>
    <div><h2 class="section">Top Symptom Categories</h2><div class="card"><table><thead><tr><th>Category</th><th class="num">Count</th><th class="num">Share</th></tr></thead><tbody>${symptomRows}</tbody></table></div></div>
  </div>
  <div class="note"><strong>Privacy:</strong> This report contains only aggregated, anonymous data for the selected period. TALA does not collect, store, or display any personally identifiable patient information.</div>
  <div class="foot"><span>${isDemoMode ? "TALA Offline Health Guide (Sandbox Preview)" : "TALA Offline Health Guide · Independent public health guide"}</span><span>Generated by TALA Admin</span></div>
</body></html>`;

    // Render inside a hidden iframe to print cleanly without pop-up blockers.
    const prev = document.getElementById("tala-report-frame");
    if (prev) prev.remove();

    const iframe = document.createElement("iframe");
    iframe.id = "tala-report-frame";
    iframe.setAttribute("aria-hidden", "true");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    document.body.appendChild(iframe);

    const idoc = iframe.contentWindow?.document;
    if (!idoc) {
      iframe.remove();
      return;
    }
    idoc.open();
    idoc.write(html);
    idoc.close();

    // Allow layout and fonts to settle briefly before printing.
    setTimeout(() => {
      const win = iframe.contentWindow;
      if (!win) return;
      win.onafterprint = () => setTimeout(() => iframe.remove(), 300);
      win.focus();
      win.print();
    }, 500);
  };

  return (
    <div className="h-full overflow-auto bg-[#F8FAFC]">
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Page header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-[#0F172A] font-semibold text-lg">
              Community Health Analytics
            </h2>
            <p className="text-[#64748B] mt-1 text-xs">
              Aggregated, anonymous insights · no personal patient data is collected or displayed.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Export buttons */}
            <button
              type="button"
              onClick={downloadCsv}
              disabled={loading || stats.total === 0}
              title="Download raw sessions as CSV"
              className="min-h-[44px] flex items-center gap-2 px-4 py-2 bg-white border border-[#E2E8F0] rounded-lg hover:border-[#0F766E] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium text-[#0F172A]"
            >
              <Download className="w-4 h-4 text-[#475569]" aria-hidden="true" />
              <span>CSV</span>
            </button>
            <button
              type="button"
              onClick={printReport}
              disabled={loading || stats.total === 0}
              title="Generate a printable PDF report"
              className="min-h-[44px] flex items-center gap-2 px-4 py-2 bg-[#0F766E] text-white rounded-lg hover:bg-[#115E59] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium"
            >
              <Printer className="w-4 h-4" aria-hidden="true" />
              <span>PDF Report</span>
            </button>

            {/* Time range selector */}
            <div className="relative">
              <button
                type="button"
                aria-expanded={rangeOpen}
                aria-haspopup="listbox"
                aria-label="Select analytics time range"
                onClick={() => setRangeOpen(!rangeOpen)}
                className="min-h-[44px] flex items-center gap-2 px-4 py-2 bg-white border border-[#E2E8F0] rounded-lg hover:border-[#0F766E] transition-colors cursor-pointer text-sm font-medium text-[#0F172A]"
              >
                <CalendarDays className="w-4 h-4 text-[#475569]" aria-hidden="true" />
                <span>{range}</span>
                <ChevronDown className="w-4 h-4 text-[#475569]" aria-hidden="true" />
              </button>
              {rangeOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setRangeOpen(false)} />
                  <div
                    role="listbox"
                    aria-label="Time range options"
                    className="absolute right-0 mt-2 bg-white border border-[#E2E8F0] rounded-xl z-50 py-1 min-w-[170px]"
                  >
                    {timeRange.map((t) => (
                      <button
                        key={t}
                        type="button"
                        role="option"
                        aria-selected={t === range}
                        onClick={() => { setRange(t); setRangeOpen(false); }}
                        className={`w-full min-h-[44px] text-left px-4 py-2 hover:bg-[#F8FAFC] transition-colors cursor-pointer text-xs ${t === range ? "text-[#0F766E] font-semibold" : "text-[#475569]"}`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Privacy banner */}
        <div className="bg-[#F0FDF4] border border-[#BBF7D0] rounded-xl p-3.5 flex items-center gap-3">
          <ShieldCheck className="w-4 h-4 text-[#15803D] shrink-0" aria-hidden="true" />
          <p className="text-[#15803D] text-xs leading-relaxed">
            <strong>Privacy Notice:</strong> All data shown is aggregated at the community level. TALA does not collect, store, or display any personally identifiable patient information.
          </p>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 bg-white rounded-xl border border-[#E2E8F0]">
            <Loader2 className="w-7 h-7 animate-spin text-[#0F766E] mb-3" aria-hidden="true" />
            <p className="text-[#475569] text-sm">Loading analytics...</p>
          </div>
        ) : loadError ? (
          <div className="flex flex-col items-center justify-center py-24 bg-white rounded-xl border border-[#E2E8F0]">
            <AlertCircle className="w-7 h-7 text-[#DC2626] mb-3" aria-hidden="true" />
            <p className="text-[#0F172A] font-medium text-sm">Failed to load analytics data.</p>
            <p className="text-[#64748B] mt-1 text-xs">Check your connection and try again.</p>
          </div>
        ) : stats.total === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 bg-white rounded-xl border border-[#E2E8F0]">
            <div className="bg-[#F8FAFC] border border-[#E2E8F0] p-4 rounded-full mb-3">
              <BarChart3 className="w-7 h-7 text-[#64748B]" aria-hidden="true" />
            </div>
            <p className="text-[#0F172A] font-medium text-sm">No triage data yet</p>
            <p className="text-[#64748B] mt-1 text-center max-w-[340px] text-xs leading-relaxed">
              Community health insights will appear here once residents complete triage sessions in the selected time range.
            </p>
          </div>
        ) : (
          <>
            {/* ── KPI Strip (hairline divided, responsive across tablet/desktop) ── */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 bg-white border border-[#E2E8F0] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#E2E8F0]">
              {[
                { label: "Total Assessments", value: stats.total.toLocaleString(), icon: Activity, iconColor: "text-[#0F766E]" },
                { label: "Completed", value: stats.completed.toLocaleString(), icon: ClipboardCheck, iconColor: "text-[#15803D]" },
                { label: "Completion Rate", value: `${stats.completionRate}%`, icon: BarChart3, iconColor: "text-[#0F766E]" },
                { label: "Red Flags Triggered", value: stats.redFlagTriggers.toString(), icon: AlertCircle, iconColor: "text-[#DC2626]" },
                { label: "Abandoned", value: stats.abandoned.toString(), icon: TrendingDown, iconColor: "text-[#B45309]" },
              ].map((card) => {
                const Icon = card.icon;
                return (
                  <div key={card.label} className="p-4 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <p className="text-xs text-[#64748B]">{card.label}</p>
                      <Icon className={`w-4 h-4 ${card.iconColor}`} aria-hidden="true" />
                    </div>
                    <p className="text-2xl font-bold font-mono text-[#0F172A]">{card.value}</p>
                  </div>
                );
              })}
            </div>

            {/* ── Row: Outcomes (Pie) + Outcomes over time (Bar) ── */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <figure className="bg-white rounded-xl border border-[#E2E8F0] p-5">
                <figcaption className="mb-4">
                  <span className="block text-[#0F172A] font-semibold text-sm">Triage Results Distribution</span>
                  <span className="block text-[#64748B] mt-0.5 text-xs">Breakdown of all assessment outcomes</span>
                </figcaption>
                <div className="h-64" aria-hidden="true">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={stats.triageOutcomes} cx="50%" cy="50%" innerRadius={55} outerRadius={90} paddingAngle={4} dataKey="value" nameKey="name" stroke="none">
                        {stats.triageOutcomes.map((entry, index) => (
                          <Cell key={`analytics-cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{ borderRadius: "8px", border: "1px solid #E2E8F0", boxShadow: "none", fontSize: "0.75rem" }}
                        formatter={(value: number, name: string) => [`${value} (${stats.total > 0 ? Math.round((value / stats.total) * 100) : 0}%)`, name]}
                      />
                      <Legend verticalAlign="bottom" iconType="circle" iconSize={8} formatter={(value: string) => <span className="text-xs text-[#475569]">{value}</span>} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3">
                  {stats.triageOutcomes.map((o) => (
                    <div key={o.name} className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 text-center">
                      <p className="font-bold font-mono text-base" style={{ color: o.color }}>{o.value}</p>
                      <p className="text-[#475569] mt-0.5 text-[11px]">{o.name}</p>
                    </div>
                  ))}
                </div>
                <table className="sr-only">
                  <caption>Triage results distribution summary</caption>
                  <thead>
                    <tr>
                      <th scope="col">Urgency Outcome</th>
                      <th scope="col">Assessments</th>
                      <th scope="col">Percentage</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.triageOutcomes.map((o) => (
                      <tr key={o.name}>
                        <td>{o.name}</td>
                        <td>{o.value}</td>
                        <td>{stats.total > 0 ? Math.round((o.value / stats.total) * 100) : 0}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </figure>

              <figure className="bg-white rounded-xl border border-[#E2E8F0] p-5">
                <figcaption className="mb-4">
                  <span className="block text-[#0F172A] font-semibold text-sm">Outcomes Over Time</span>
                  <span className="block text-[#64748B] mt-0.5 text-xs">Monthly triage results trend</span>
                </figcaption>
                <div className="h-72" aria-hidden="true">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stats.outcomeByMonth} barGap={2}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} allowDecimals={false} />
                      <Tooltip contentStyle={{ borderRadius: "8px", border: "1px solid #E2E8F0", boxShadow: "none", fontSize: "0.75rem" }} />
                      <Bar dataKey="nonUrgent" stackId="a" fill="#15803D" name="Non-Urgent" />
                      <Bar dataKey="semiUrgent" stackId="a" fill="#D97706" name="Semi-Urgent" />
                      <Bar dataKey="urgent" stackId="a" fill="#EA580C" name="Urgent" />
                      <Bar dataKey="emergency" stackId="a" fill="#DC2626" radius={[4, 4, 0, 0]} name="Emergency" />
                      <Legend iconType="circle" iconSize={8} formatter={(v: string) => <span className="text-xs text-[#475569]">{v}</span>} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <table className="sr-only">
                  <caption>Monthly triage outcomes over the last 6 months</caption>
                  <thead>
                    <tr>
                      <th scope="col">Month</th>
                      <th scope="col">Emergency</th>
                      <th scope="col">Urgent</th>
                      <th scope="col">Semi-Urgent</th>
                      <th scope="col">Non-Urgent</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.outcomeByMonth.map((m) => (
                      <tr key={m.key}>
                        <td>{m.month}</td>
                        <td>{m.emergency}</td>
                        <td>{m.urgent}</td>
                        <td>{m.semiUrgent}</td>
                        <td>{m.nonUrgent}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </figure>
            </div>

            {/* ── Row: Top Symptoms + Daily/Age ── */}
            <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
              <div className="lg:col-span-3 bg-white rounded-xl border border-[#E2E8F0] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <div>
                    <h3 className="text-[#0F172A] font-semibold text-sm">Most Common Symptom Categories</h3>
                    <p className="text-[#64748B] mt-0.5 text-xs">Ranked by frequency across all assessments</p>
                  </div>
                  <span className="text-[#475569] bg-[#F8FAFC] border border-[#E2E8F0] px-2.5 py-1 rounded-md font-mono text-xs">
                    {stats.topSymptoms.length} categories
                  </span>
                </div>
                {stats.topSymptoms.length === 0 ? (
                  <p className="text-[#64748B] text-center py-8 text-xs">No symptom data yet.</p>
                ) : (
                  <div className="space-y-3">
                    {stats.topSymptoms.map((s, i) => {
                      const barColor = i === 0 ? "bg-[#0F766E]" : i === 1 ? "bg-[#0D9488]" : "bg-[#475569]";
                      return (
                        <div key={s.symptom} className="flex items-center gap-3">
                          <span className="w-6 text-right text-[#64748B] font-mono font-semibold shrink-0 text-xs">#{i + 1}</span>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <span className="text-[#0F172A] text-xs font-medium truncate">{s.symptom}</span>
                              <span className="text-[#0F172A] font-mono font-semibold text-xs shrink-0">
                                {s.count} <span className="text-[#64748B] font-normal">({s.pct}%)</span>
                              </span>
                            </div>
                            <div className="h-2 bg-[#F1F5F9] rounded-full overflow-hidden">
                              <div className={`h-full ${barColor} rounded-full transition-all`} style={{ width: `${s.pct}%` }} />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="lg:col-span-2 space-y-4">
                <figure className="bg-white rounded-xl border border-[#E2E8F0] p-5">
                  <figcaption className="mb-3">
                    <span className="block text-[#0F172A] font-semibold text-sm">Daily Assessment Volume</span>
                    <span className="block text-[#64748B] mt-0.5 text-xs">Assessments per day of week</span>
                  </figcaption>
                  <div className="h-40" aria-hidden="true">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={stats.dailyVolume}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                        <XAxis dataKey="day" tick={{ fontSize: 10, fill: "#64748B" }} axisLine={false} tickLine={false} />
                        <YAxis tick={{ fontSize: 10, fill: "#64748B" }} axisLine={false} tickLine={false} allowDecimals={false} />
                        <Tooltip contentStyle={{ borderRadius: "8px", border: "1px solid #E2E8F0", boxShadow: "none", fontSize: "0.75rem" }} />
                        <Bar dataKey="count" fill="#0F766E" radius={[4, 4, 0, 0]} name="Assessments" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <table className="sr-only">
                    <caption>Daily assessment volume by day of week</caption>
                    <thead>
                      <tr>
                        <th scope="col">Day</th>
                        <th scope="col">Assessments</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stats.dailyVolume.map((d) => (
                        <tr key={d.day}>
                          <td>{d.day}</td>
                          <td>{d.count}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </figure>

                <figure className="bg-white rounded-xl border border-[#E2E8F0] p-5">
                  <figcaption className="mb-3">
                    <span className="block text-[#0F172A] font-semibold text-sm">Age Group Distribution</span>
                    <span className="block text-[#64748B] mt-0.5 text-xs">Assessments by age group</span>
                  </figcaption>
                  <div className="h-40" aria-hidden="true">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={stats.ageDistribution} layout="vertical">
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                        <XAxis type="number" tick={{ fontSize: 10, fill: "#64748B" }} axisLine={false} tickLine={false} allowDecimals={false} />
                        <YAxis type="category" dataKey="group" tick={{ fontSize: 10, fill: "#64748B" }} axisLine={false} tickLine={false} width={76} />
                        <Tooltip contentStyle={{ borderRadius: "8px", border: "1px solid #E2E8F0", boxShadow: "none", fontSize: "0.75rem" }} />
                        <Bar dataKey="count" fill="#0D9488" radius={[0, 4, 4, 0]} name="Assessments" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <table className="sr-only">
                    <caption>Assessments by age group</caption>
                    <thead>
                      <tr>
                        <th scope="col">Age Group</th>
                        <th scope="col">Assessments</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stats.ageDistribution.map((a) => (
                        <tr key={a.group}>
                          <td>{a.group}</td>
                          <td>{a.count}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </figure>
              </div>
            </div>

            {/* ── Row: Weekly Trend + Completion Rate ── */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <figure className="lg:col-span-2 bg-white rounded-xl border border-[#E2E8F0] p-5">
                <figcaption className="mb-4">
                  <span className="block text-[#0F172A] font-semibold text-sm">Weekly Assessment Trend</span>
                  <span className="block text-[#64748B] mt-0.5 text-xs">Total vs completed assessments (last 4 weeks)</span>
                </figcaption>
                <div className="h-52" aria-hidden="true">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={stats.weeklyTrend}>
                      <defs>
                        <linearGradient id="gradTotal" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#475569" stopOpacity={0.14} />
                          <stop offset="95%" stopColor="#475569" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="gradCompleted" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#0F766E" stopOpacity={0.18} />
                          <stop offset="95%" stopColor="#0F766E" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="week" tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: "#64748B" }} axisLine={false} tickLine={false} allowDecimals={false} />
                      <Tooltip contentStyle={{ borderRadius: "8px", border: "1px solid #E2E8F0", boxShadow: "none", fontSize: "0.75rem" }} />
                      <Area type="monotone" dataKey="assessments" stroke="#475569" strokeWidth={2} fill="url(#gradTotal)" name="Total" />
                      <Area type="monotone" dataKey="completed" stroke="#0F766E" strokeWidth={2} fill="url(#gradCompleted)" name="Completed" />
                      <Legend iconType="circle" iconSize={8} formatter={(v: string) => <span className="text-xs text-[#475569]">{v}</span>} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
                <table className="sr-only">
                  <caption>Weekly assessment trend for the last 4 weeks</caption>
                  <thead>
                    <tr>
                      <th scope="col">Week</th>
                      <th scope="col">Total Assessments</th>
                      <th scope="col">Completed Assessments</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stats.weeklyTrend.map((w) => (
                      <tr key={w.week}>
                        <td>{w.week}</td>
                        <td>{w.assessments}</td>
                        <td>{w.completed}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </figure>

              <figure className="bg-white rounded-xl border border-[#E2E8F0] p-5 flex flex-col">
                <figcaption>
                  <span className="block text-[#0F172A] font-semibold text-sm">Completion Rate</span>
                  <span className="block text-[#64748B] mt-0.5 text-xs">Assessments finished vs started</span>
                </figcaption>
                <div className="flex-1 flex items-center justify-center py-4">
                  <div className="relative w-36 h-36">
                    <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90" aria-hidden="true">
                      <circle cx="60" cy="60" r="50" fill="none" stroke="#F1F5F9" strokeWidth="10" />
                      <circle cx="60" cy="60" r="50" fill="none" stroke="#0F766E" strokeWidth="10" strokeLinecap="round" strokeDasharray={`${stats.completionRate * 3.14} ${314 - stats.completionRate * 3.14}`} />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-[#0F172A] font-bold font-mono text-2xl">{stats.completionRate}%</span>
                      <span className="text-[#64748B] text-[11px]">completed</span>
                    </div>
                  </div>
                </div>
                <div className="space-y-2 mt-2">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <div className="w-2.5 h-2.5 rounded-full bg-[#0F766E]" aria-hidden="true" />
                      <span className="text-[#475569]">Completed</span>
                    </div>
                    <span className="text-[#0F172A] font-mono font-semibold">{stats.completed}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <div className="w-2.5 h-2.5 rounded-full bg-[#D97706]" aria-hidden="true" />
                      <span className="text-[#475569]">Abandoned</span>
                    </div>
                    <span className="text-[#0F172A] font-mono font-semibold">{stats.abandoned}</span>
                  </div>
                </div>
              </figure>
            </div>

            {/* Footer disclaimer */}
            <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 flex items-start gap-3">
              <Info className="w-4 h-4 text-[#64748B] shrink-0 mt-0.5" aria-hidden="true" />
              <p className="text-[#475569] leading-relaxed text-xs">
                Data reflects aggregated community-level patterns only. Individual assessment details are not stored or retrievable. Assessments completed offline are queued locally and synced automatically once connectivity returns.
              </p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
