import { useState, useEffect } from "react";
import {
  Plus,
  Search,
  Edit2,
  Loader2,
  Trash2,
  FileText,
  RefreshCw,
  CheckCircle2,
  EyeOff,
} from "lucide-react";
import { supabase } from "@/app/utils/supabase/client";
import { useAuth } from "@/app/context/AuthContext";
import { demoSandbox } from "@/app/services/demoSandbox";
import { refreshResidentCacheInBackground } from "@/app/services/syncService";
import { canDeleteContent } from "@/app/utils/permissions";
import {
  ARTICLE_CATEGORIES,
  FIELD_LIMITS,
  SEARCH_MAX_LENGTH,
  focusFirstInvalidField,
  validateArticleForm,
  type ArticleField,
  type FieldErrors,
} from "@/app/utils/adminValidation";
import { AccessibleModal } from "@/app/components/ui/AccessibleModal";
import { toast } from "sonner";

interface Article {
  id: string;
  title: string;
  category: string;
  status: "Published" | "Draft";
  date: string;
  content: string;
  created_by: string;
}

type ArticleForm = Pick<Article, "title" | "content" | "category" | "status">;

const categories = ARTICLE_CATEGORIES;

const ARTICLE_FIELD_IDS: Record<ArticleField, string> = {
  title: "article-title",
  content: "article-content",
  category: "articles-category",
  status: "articles-status",
};

function normalizeCategory(raw: string | null | undefined): string {
  if (!raw) return "Prevention";
  if (raw === "Chronic") return "Chronic Care";
  return raw;
}

const emptyForm: ArticleForm = { title: "", content: "", category: "Prevention", status: "Draft" };

export function ArticlesPage() {
  const { user, role, isDemoMode } = useAuth();
  const allowDelete = canDeleteContent(role);
  const [articles, setArticles] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState("");
  const [filterCategory, setFilterCategory] = useState("All");
  const [filterStatus, setFilterStatus] = useState<"All" | "Published" | "Draft">("All");
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<ArticleField>>({});
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // 1. Fetch articles (Demo Sandbox or Supabase health_articles)
  const fetchArticles = async (options?: { background?: boolean }) => {
    const isBg = options?.background === true;
    try {
      if (isBg) setRefreshing(true);
      else setLoading(true);
      if (isDemoMode) {
        const formattedDemo = demoSandbox.getArticles().map((item) => ({
          id: item.id,
          title: item.title,
          content: item.content,
          category: normalizeCategory(item.category),
          status: item.status,
          date: new Date(item.created_at).toISOString().split("T")[0],
          created_by: item.created_by,
        }));
        setArticles(formattedDemo);
        return;
      }

      const { data, error } = await supabase
        .from("health_articles")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) throw error;

      const formattedData = data.map((item) => ({
        id: item.id,
        title: item.title,
        content: item.content,
        category: normalizeCategory(item.category),
        status: item.status as "Published" | "Draft",
        date: new Date(item.created_at).toISOString().split("T")[0],
        created_by: item.created_by,
      }));

      setArticles(formattedData);
    } catch (error) {
      console.error("Error fetching articles:", error);
      toast.error("Failed to load articles. Check your connection.");
    } finally {
      if (isBg) setRefreshing(false);
      else setLoading(false);
    }
  };

  useEffect(() => {
    void fetchArticles();
  }, [isDemoMode]);

  const filtered = articles.filter((a) => {
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      (a.title ?? "").toLowerCase().includes(q) ||
      (a.content ?? "").toLowerCase().includes(q);
    const matchCategory = filterCategory === "All" || a.category === filterCategory;
    const matchStatus = filterStatus === "All" || a.status === filterStatus;
    return matchSearch && matchCategory && matchStatus;
  });

  const openAdd = () => {
    setForm(emptyForm);
    setFieldErrors({});
    setEditingId(null);
    setShowModal(true);
  };

  const openEdit = (article: Article) => {
    setForm({
      title: article.title,
      content: article.content,
      category: normalizeCategory(article.category),
      status: article.status,
    });
    setFieldErrors({});
    setEditingId(article.id);
    setShowModal(true);
  };

  // 2. Save or Update Article to Supabase
  const handleSave = async () => {
    const validation = validateArticleForm(form);
    if (!validation.ok) {
      setFieldErrors(validation.errors);
      focusFirstInvalidField(ARTICLE_FIELD_IDS, validation.firstErrorField);
      return;
    }
    if (!user) {
      toast.error("You must be logged in to save.");
      return;
    }
    if (saving) return;

    const { title, content, category, status } = validation.value;
    setFieldErrors({});
    setSaving(true);
    try {
      if (isDemoMode) {
        demoSandbox.saveArticle(
          {
            title,
            content,
            category,
            status,
            created_by: user.id,
          },
          editingId,
          { id: user.id, email: user.email, role: user.role },
        );
        await fetchArticles({ background: true });
        setShowModal(false);
        toast.success(
          editingId
            ? "Article updated in Demo Sandbox."
            : "Article saved in Demo Sandbox.",
        );
        return;
      }

      if (editingId) {
        // UPDATE existing article and verify a row was actually modified
        const { data: updatedRows, error } = await supabase
          .from("health_articles")
          .update({
            title,
            content,
            category,
            status,
          })
          .eq("id", editingId)
          .select("id");

        if (error) throw error;
        if (!updatedRows || updatedRows.length === 0) {
          throw new Error(
            "Update was rejected by database permissions or the article no longer exists.",
          );
        }
      } else {
        // INSERT new article
        const { data: insertedRows, error } = await supabase
          .from("health_articles")
          .insert([
            {
              title,
              content,
              category,
              status,
              created_by: user.id,
            },
          ])
          .select("id");

        if (error) throw error;
        if (!insertedRows || insertedRows.length === 0) {
          throw new Error("Insert was rejected by database permissions.");
        }
      }

      await fetchArticles({ background: true });
      refreshResidentCacheInBackground();
      setShowModal(false);
      toast.success(editingId ? "Article updated." : "Article saved.");
    } catch (error: unknown) {
      console.error("Error saving article:", error);
      const msg = error instanceof Error ? error.message : "Unknown error";
      toast.error(`Failed to save article: ${msg}`);
    } finally {
      setSaving(false);
    }
  };

  // 1-click Publish / Unpublish toggle with RLS verification and Sandbox parity
  const handleToggleStatus = async (article: Article) => {
    if (!user) {
      toast.error("You must be signed in to update article status.");
      return;
    }
    if (togglingId) return;

    const nextStatus: Article["status"] =
      article.status === "Published" ? "Draft" : "Published";

    setTogglingId(article.id);
    try {
      if (isDemoMode) {
        demoSandbox.toggleArticleStatus(article.id, {
          id: user.id,
          email: user.email,
          role: user.role,
        });
        await fetchArticles({ background: true });
        toast.success(
          nextStatus === "Published"
            ? "Article published in Demo Sandbox."
            : "Article moved to Draft in Demo Sandbox.",
        );
        return;
      }

      const { data: updatedRows, error } = await supabase
        .from("health_articles")
        .update({ status: nextStatus })
        .eq("id", article.id)
        .select("id");

      if (error) throw error;
      if (!updatedRows || updatedRows.length === 0) {
        throw new Error(
          "Status change was rejected by database permissions or the article no longer exists.",
        );
      }

      await fetchArticles({ background: true });
      refreshResidentCacheInBackground();
      toast.success(
        nextStatus === "Published"
          ? "Article published."
          : "Article moved to Draft.",
      );
    } catch (error: unknown) {
      console.error("Error toggling article status:", error);
      const msg = error instanceof Error ? error.message : "Unknown error";
      toast.error(`Failed to update article status: ${msg}`);
    } finally {
      setTogglingId(null);
    }
  };

  // 3. Delete Article (Super Admin only, enforced in both UI and PostgreSQL RLS)
  const handleDelete = async (id: string) => {
    if (!allowDelete || !user) {
      toast.error("Only Super Admins can permanently delete articles.");
      setDeleteConfirm(null);
      return;
    }
    if (deletingId) return;

    setDeletingId(id);
    try {
      if (isDemoMode) {
        demoSandbox.deleteArticle(id, {
          id: user.id,
          email: user.email,
          role: user.role,
        });
        await fetchArticles({ background: true });
        setDeleteConfirm(null);
        toast.success("Article deleted from Demo Sandbox.");
        return;
      }

      const { data: deletedRows, error } = await supabase
        .from("health_articles")
        .delete()
        .eq("id", id)
        .select("id");

      if (error) throw error;
      if (!deletedRows || deletedRows.length === 0) {
        throw new Error(
          "Delete was rejected by database permissions or the article no longer exists.",
        );
      }

      await fetchArticles({ background: true });
      refreshResidentCacheInBackground();
      setDeleteConfirm(null);
      toast.success("Article deleted.");
    } catch (error: unknown) {
      console.error("Error deleting article:", error);
      const msg = error instanceof Error ? error.message : "Unknown error";
      toast.error(`Failed to delete article: ${msg}`);
    } finally {
      setDeletingId(null);
    }
  };

  const publishedCount = articles.filter((a) => a.status === "Published").length;
  const draftCount = articles.filter((a) => a.status === "Draft").length;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full bg-[#F8FAFC]">
        <Loader2 className="w-7 h-7 animate-spin text-[#0F766E]" />
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 overflow-auto h-full bg-[#F8FAFC]">
      {/* Stats Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 bg-white border border-[#E2E8F0] rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#E2E8F0]">
        <div className="p-4 flex items-center gap-3">
          <FileText className="w-5 h-5 text-[#0F766E] shrink-0" aria-hidden="true" />
          <div>
            <p className="text-xs text-[#64748B]">Total Articles</p>
            <p className="text-xl font-bold font-mono text-[#0F172A]">{articles.length}</p>
          </div>
        </div>
        <div className="p-4 flex items-center gap-3">
          <FileText className="w-5 h-5 text-[#15803D] shrink-0" aria-hidden="true" />
          <div>
            <p className="text-xs text-[#64748B]">Published</p>
            <p className="text-xl font-bold font-mono text-[#0F172A]">{publishedCount}</p>
          </div>
        </div>
        <div className="p-4 flex items-center gap-3">
          <FileText className="w-5 h-5 text-[#B45309] shrink-0" aria-hidden="true" />
          <div>
            <p className="text-xs text-[#64748B]">Drafts</p>
            <p className="text-xl font-bold font-mono text-[#0F172A]">{draftCount}</p>
          </div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-0">
          <search className="relative flex-1 sm:flex-none sm:w-72 min-w-[200px]">
            <label htmlFor="articles-search" className="sr-only">
              Search articles
            </label>
            <Search
              className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="articles-search"
              type="search"
              maxLength={SEARCH_MAX_LENGTH}
              placeholder="Search articles..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full min-h-[44px] pl-10 pr-4 py-2 bg-white border border-[#E2E8F0] rounded-lg text-sm text-[#0F172A] placeholder:text-[#64748B] focus:border-[#0F766E] transition-colors"
            />
          </search>
          <label htmlFor="articles-filter-category" className="sr-only">
            Filter by category
          </label>
          <select
            id="articles-filter-category"
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="min-h-[44px] px-4 py-2 bg-white border border-[#E2E8F0] rounded-lg text-sm text-[#0F172A] focus:border-[#0F766E] cursor-pointer"
          >
            <option value="All">All Categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <label htmlFor="articles-filter-status" className="sr-only">
            Filter by status
          </label>
          <select
            id="articles-filter-status"
            value={filterStatus}
            onChange={(e) =>
              setFilterStatus(e.target.value as "All" | "Published" | "Draft")
            }
            className="min-h-[44px] px-4 py-2 bg-white border border-[#E2E8F0] rounded-lg text-sm text-[#0F172A] focus:border-[#0F766E] cursor-pointer"
          >
            <option value="All">All Statuses</option>
            <option value="Published">Published</option>
            <option value="Draft">Draft</option>
          </select>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={refreshing}
            onClick={() => void fetchArticles({ background: true })}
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
            <Plus className="w-4 h-4" aria-hidden="true" />
            Add Article
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] overflow-hidden">
        <div
          className="overflow-x-auto"
          role="region"
          aria-label="Health articles table"
          tabIndex={0}
        >
          <table className="w-full min-w-[640px] border-collapse">
            <caption className="sr-only">Health articles directory</caption>
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC]">
                <th scope="col" className="text-left px-6 py-3.5 text-xs font-semibold text-[#475569]">TITLE</th>
                <th scope="col" className="text-left px-6 py-3.5 text-xs font-semibold text-[#475569]">CATEGORY</th>
                <th scope="col" className="text-left px-6 py-3.5 text-xs font-semibold text-[#475569]">STATUS</th>
                <th scope="col" className="text-left px-6 py-3.5 text-xs font-semibold text-[#475569]">DATE</th>
                <th scope="col" className="text-right px-6 py-3.5 text-xs font-semibold text-[#475569]">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {filtered.map((article) => (
                <tr key={article.id} className="hover:bg-[#F8FAFC] transition-colors">
                  <td className="px-6 py-3.5">
                    <span className="text-sm text-[#0F172A] font-medium">{article.title}</span>
                  </td>
                  <td className="px-6 py-3.5">
                    <span className="inline-flex px-2.5 py-1 bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] rounded-md text-xs font-medium">
                      {article.category}
                    </span>
                  </td>
                  <td className="px-6 py-3.5">
                    <span
                      className={`inline-flex px-2.5 py-1 rounded-md text-xs font-medium border ${
                        article.status === "Published"
                          ? "bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]"
                          : "bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]"
                      }`}
                    >
                      {article.status}
                    </span>
                  </td>
                  <td className="px-6 py-3.5 text-xs font-mono text-[#64748B] whitespace-nowrap">{article.date}</td>
                  <td className="px-6 py-3.5">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        disabled={togglingId === article.id}
                        onClick={() => void handleToggleStatus(article)}
                        className={`inline-flex items-center gap-1.5 min-h-[44px] px-3 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap ${
                          article.status === "Published"
                            ? "bg-white border-[#E2E8F0] text-[#475569] hover:border-[#B45309] hover:text-[#92400E]"
                            : "bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D] hover:bg-[#DCFCE7]"
                        }`}
                      >
                        {togglingId === article.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        ) : article.status === "Published" ? (
                          <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        {article.status === "Published" ? "Unpublish" : "Publish"}
                      </button>
                      <button
                        type="button"
                        aria-label={`Edit ${article.title}`}
                        title="Edit Article"
                        onClick={() => openEdit(article)}
                        className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[#475569] hover:text-[#0F766E] hover:bg-[#F0FDFA] rounded-lg transition-colors cursor-pointer"
                      >
                        <Edit2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                      {allowDelete &&
                        (deleteConfirm === article.id ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={deletingId === article.id}
                              onClick={() => void handleDelete(article.id)}
                              className="inline-flex items-center gap-1 min-h-[44px] px-3 bg-[#DC2626] hover:bg-[#B91C1C] text-white rounded-lg cursor-pointer disabled:opacity-60 text-xs font-medium"
                            >
                              {deletingId === article.id && (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                              )}
                              Confirm
                            </button>
                            <button
                              type="button"
                              disabled={deletingId === article.id}
                              onClick={() => setDeleteConfirm(null)}
                              className="min-h-[44px] px-3 bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] hover:bg-[#F1F5F9] rounded-lg cursor-pointer disabled:opacity-60 text-xs font-medium"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            aria-label={`Delete ${article.title}`}
                            title="Delete Article (Super Admin)"
                            onClick={() => setDeleteConfirm(article.id)}
                            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-[#475569] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-lg transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        ))}
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-sm text-[#64748B]">
                    No articles found
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Article Modal */}
      <AccessibleModal
        open={showModal}
        onClose={() => setShowModal(false)}
        preventClose={saving}
        title={editingId ? "Edit Article" : "Add New Article"}
        maxWidthClassName="max-w-lg"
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
              form="article-modal-form"
              disabled={saving}
              className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2 bg-[#0F766E] text-white rounded-lg hover:bg-[#115E59] transition-colors cursor-pointer disabled:opacity-60 text-sm font-medium"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              {saving
                ? "Saving..."
                : editingId
                  ? "Save Changes"
                  : "Create Article"}
            </button>
          </>
        }
      >
        <form
          id="article-modal-form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void handleSave();
          }}
          className="space-y-4"
        >
          <div>
            <label
              htmlFor="article-title"
              className="block text-xs font-medium text-[#475569] mb-1.5"
            >
              Title <span className="text-[#DC2626]" aria-hidden="true">*</span>
            </label>
            <input
              id="article-title"
              name="title"
              type="text"
              required
              maxLength={FIELD_LIMITS.articleTitle.max}
              value={form.title}
              onChange={(e) => {
                setForm({ ...form, title: e.target.value });
                if (fieldErrors.title) {
                  setFieldErrors((prev) => ({ ...prev, title: undefined }));
                }
              }}
              placeholder="Enter article title"
              aria-invalid={Boolean(fieldErrors.title)}
              aria-describedby={fieldErrors.title ? "article-title-error" : undefined}
              className={`w-full min-h-[44px] px-3.5 py-2 bg-white border rounded-lg text-sm text-[#0F172A] placeholder:text-[#64748B] transition-colors ${
                fieldErrors.title
                  ? "border-[#DC2626] focus:border-[#DC2626]"
                  : "border-[#CBD5E1] focus:border-[#0F766E]"
              }`}
            />
            {fieldErrors.title && (
              <p
                id="article-title-error"
                role="alert"
                className="text-xs text-[#B91C1C] mt-1.5"
              >
                {fieldErrors.title}
              </p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="article-content"
                className="block text-xs font-medium text-[#475569]"
              >
                Content <span className="text-[#DC2626]" aria-hidden="true">*</span>
              </label>
              <span className="text-[11px] font-mono text-[#64748B]">
                {form.content.length.toLocaleString()} /{" "}
                {FIELD_LIMITS.articleContent.max.toLocaleString()}
              </span>
            </div>
            <textarea
              id="article-content"
              name="content"
              required
              maxLength={FIELD_LIMITS.articleContent.max}
              value={form.content}
              onChange={(e) => {
                setForm({ ...form, content: e.target.value });
                if (fieldErrors.content) {
                  setFieldErrors((prev) => ({ ...prev, content: undefined }));
                }
              }}
              placeholder="Write article content (at least 20 characters)..."
              rows={5}
              aria-invalid={Boolean(fieldErrors.content)}
              aria-describedby={
                fieldErrors.content ? "article-content-error" : undefined
              }
              className={`w-full px-3.5 py-2.5 bg-white border rounded-lg text-sm text-[#0F172A] placeholder:text-[#64748B] resize-y transition-colors ${
                fieldErrors.content
                  ? "border-[#DC2626] focus:border-[#DC2626]"
                  : "border-[#CBD5E1] focus:border-[#0F766E]"
              }`}
            />
            {fieldErrors.content && (
              <p
                id="article-content-error"
                role="alert"
                className="text-xs text-[#B91C1C] mt-1.5"
              >
                {fieldErrors.content}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="articles-category"
                className="block text-xs font-medium text-[#475569] mb-1.5"
              >
                Category
              </label>
              <select
                id="articles-category"
                name="category"
                value={form.category}
                onChange={(e) => {
                  setForm({ ...form, category: e.target.value });
                  if (fieldErrors.category) {
                    setFieldErrors((prev) => ({ ...prev, category: undefined }));
                  }
                }}
                aria-invalid={Boolean(fieldErrors.category)}
                aria-describedby={
                  fieldErrors.category ? "articles-category-error" : undefined
                }
                className="w-full min-h-[44px] px-3.5 py-2 bg-white border border-[#CBD5E1] rounded-lg text-sm text-[#0F172A] focus:border-[#0F766E] cursor-pointer"
              >
                {categories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              {fieldErrors.category && (
                <p
                  id="articles-category-error"
                  role="alert"
                  className="text-xs text-[#B91C1C] mt-1.5"
                >
                  {fieldErrors.category}
                </p>
              )}
            </div>
            <div>
              <label
                htmlFor="articles-status"
                className="block text-xs font-medium text-[#475569] mb-1.5"
              >
                Status
              </label>
              <select
                id="articles-status"
                name="status"
                value={form.status}
                onChange={(e) => {
                  setForm({
                    ...form,
                    status: e.target.value as "Published" | "Draft",
                  });
                  if (fieldErrors.status) {
                    setFieldErrors((prev) => ({ ...prev, status: undefined }));
                  }
                }}
                aria-invalid={Boolean(fieldErrors.status)}
                aria-describedby={
                  fieldErrors.status ? "articles-status-error" : undefined
                }
                className="w-full min-h-[44px] px-3.5 py-2 bg-white border border-[#CBD5E1] rounded-lg text-sm text-[#0F172A] focus:border-[#0F766E] cursor-pointer"
              >
                <option value="Draft">Draft</option>
                <option value="Published">Published</option>
              </select>
              {fieldErrors.status && (
                <p
                  id="articles-status-error"
                  role="alert"
                  className="text-xs text-[#B91C1C] mt-1.5"
                >
                  {fieldErrors.status}
                </p>
              )}
            </div>
          </div>
        </form>
      </AccessibleModal>
    </div>
  );
}