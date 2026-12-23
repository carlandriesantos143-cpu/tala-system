export interface AdminRouteMeta {
  path: string;
  title: string;
  documentTitle: string;
}

export const ADMIN_ROUTE_META: readonly AdminRouteMeta[] = [
  { path: "/admin", title: "Dashboard", documentTitle: "Dashboard · TALA Admin" },
  {
    path: "/admin/articles",
    title: "Articles Management",
    documentTitle: "Articles · TALA Admin",
  },
  {
    path: "/admin/contacts",
    title: "Emergency Contacts",
    documentTitle: "Emergency Contacts · TALA Admin",
  },
  { path: "/admin/alerts", title: "Alerts", documentTitle: "Alerts · TALA Admin" },
  {
    path: "/admin/triage",
    title: "Triage Protocol",
    documentTitle: "Triage Protocol · TALA Admin",
  },
  {
    path: "/admin/analytics",
    title: "Analytics",
    documentTitle: "Analytics · TALA Admin",
  },
  {
    path: "/admin/users",
    title: "Staff & Roles",
    documentTitle: "Staff & Roles · TALA Admin",
  },
  {
    path: "/admin/audit-logs",
    title: "Audit Logs",
    documentTitle: "Audit Logs · TALA Admin",
  },
  {
    path: "/admin/settings",
    title: "Settings",
    documentTitle: "Settings · TALA Admin",
  },
] as const;

function normalizePathname(pathname: string): string {
  if (!pathname || pathname === "/") return "/";
  return pathname.replace(/\/+$/, "");
}

export function getAdminPageTitle(pathname: string): string {
  const normalized = normalizePathname(pathname);
  const match = ADMIN_ROUTE_META.find((r) => r.path === normalized);
  return match?.title ?? "TALA Admin";
}

export function getDocumentTitleForPath(pathname: string): string {
  const normalized = normalizePathname(pathname);
  if (normalized === "/") return "TALA: Offline Health Guide";
  if (normalized === "/app") return "Health Guide · TALA";
  if (normalized === "/login") return "Staff Portal Sign In · TALA";
  const adminMatch = ADMIN_ROUTE_META.find((r) => r.path === normalized);
  if (adminMatch) return adminMatch.documentTitle;
  return "Page Not Found · TALA";
}
