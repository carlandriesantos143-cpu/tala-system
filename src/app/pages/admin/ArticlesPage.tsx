import { useState, useEffect } from "react";
import { Plus, Search, Edit2, Loader2, Trash2, X, FileText } from "lucide-react";
import { supabase } from "@/app/utils/supabase/client";
import { useAuth } from "@/app/context/AuthContext";
import { demoSandbox } from "@/app/services/demoSandbox";
import { canDeleteContent } from "@/app/utils/permissions";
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

const categories = ["Prevention", "First Aid", "Nutrition", "Vaccination", "Chronic Care", "Maternal Health"];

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
  const [search, setSearch] = useState("");
  const [filterCategory, setFilterCategory] = useState("All");
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // 1. Fetch articles (Demo Sandbox or Supabase health_articles)
  const fetchArticles = async () => {
    try {
      setLoading(true);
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
        .from('health_articles')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;

      const formattedData = data.map(item => ({
        id: item.id,
        title: item.title,
        content: item.content,
        category: normalizeCategory(item.category),
        status: item.status as "Published" | "Draft",
        date: new Date(item.created_at).toISOString().split("T")[0],
        created_by: item.created_by
      }));

      setArticles(formattedData);
    } catch (error) {
      console.error('Error fetching articles:', error);
      toast.error("Failed to load articles. Check your connection.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchArticles();
  }, [isDemoMode]);

  const filtered = articles.filter((a) => {
    const matchSearch = a.title.toLowerCase().includes(search.toLowerCase());
    const matchCategory = filterCategory === "All" || a.category === filterCategory;
    return matchSearch && matchCategory;
  });

  const openAdd = () => {
    setForm(emptyForm);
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
    setEditingId(article.id);
    setShowModal(true);
  };

  // 2. Save or Update Article to Supabase
  const handleSave = async () => {
    const trimmedTitle = form.title.trim();
    const trimmedContent = form.content.trim();
    if (!trimmedTitle) {
      toast.error("Article title is required.");
      return;
    }
    if (!trimmedContent) {
      toast.error("Article content is required.");
      return;
    }
    if (!user) {
      toast.error("You must be logged in to save.");
      return;
    }
    if (saving) return;

    const normalizedCategory = normalizeCategory(form.category);
    setSaving(true);
    try {
      if (isDemoMode) {
        demoSandbox.saveArticle(
          {
            title: trimmedTitle,
            content: trimmedContent,
            category: normalizedCategory,
            status: form.status,
            created_by: user.id,
          },
          editingId,
          { id: user.id, email: user.email, role: user.role },
        );
        await fetchArticles();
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
            title: trimmedTitle,
            content: trimmedContent,
            category: normalizedCategory,
            status: form.status,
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
              title: trimmedTitle,
              content: trimmedContent,
              category: normalizedCategory,
              status: form.status,
              created_by: user.id,
            },
          ])
          .select("id");

        if (error) throw error;
        if (!insertedRows || insertedRows.length === 0) {
          throw new Error("Insert was rejected by database permissions.");
        }
      }

      await fetchArticles();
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

  // 3. Delete Article (Super Admin only — enforced in both UI and PostgreSQL RLS)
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
        await fetchArticles();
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

      await fetchArticles();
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
    <div className="p-8 space-y-6 overflow-auto h-full bg-[#F8FAFC]">
      {/* Stats Strip */}
      <div className="grid grid-cols-3 bg-white border border-[#E2E8F0] rounded-xl divide-x divide-[#E2E8F0]">
        <div className="p-4 flex items-center gap-3">
          <FileText className="w-5 h-5 text-[#0F766E] shrink-0" />
          <div>
            <p className="text-xs text-[#64748B]">Total Articles</p>
            <p className="text-xl font-bold font-mono text-[#0F172A]">{articles.length}</p>
          </div>
        </div>
        <div className="p-4 flex items-center gap-3">
          <FileText className="w-5 h-5 text-[#15803D] shrink-0" />
          <div>
            <p className="text-xs text-[#64748B]">Published</p>
            <p className="text-xl font-bold font-mono text-[#0F172A]">{publishedCount}</p>
          </div>
        </div>
        <div className="p-4 flex items-center gap-3">
          <FileText className="w-5 h-5 text-[#D97706] shrink-0" />
          <div>
            <p className="text-xs text-[#64748B]">Drafts</p>
            <p className="text-xl font-bold font-mono text-[#0F172A]">{draftCount}</p>
          </div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search articles..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-10 pr-4 py-2.5 bg-white border border-gray-200 rounded-xl w-72 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-400 transition-all"
              style={{ fontSize: "0.875rem" }}
            />
          </div>
          <select
            id="articles-filter-category"
            title="Filter Category"
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="px-4 py-2.5 bg-white border border-gray-200 rounded-xl text-gray-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-400 cursor-pointer"
            style={{ fontSize: "0.875rem" }}
          >
            <option value="All">All Categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
        <button
          type="button"
          title="Add Article"
          onClick={openAdd}
          className="flex items-center gap-2 px-4 py-2.5 bg-[#0F766E] text-white rounded-lg hover:bg-[#115E59] transition-colors cursor-pointer text-sm font-medium"
        >
          <Plus className="w-4 h-4" />
          Add Article
        </button>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-[#E2E8F0] overflow-hidden">
        <table className="w-full">
          <thead>
            <tr className="border-b border-gray-100">
              <th className="text-left px-6 py-4 text-gray-500" style={{ fontSize: "0.75rem", fontWeight: 500 }}>TITLE</th>
              <th className="text-left px-6 py-4 text-gray-500" style={{ fontSize: "0.75rem", fontWeight: 500 }}>CATEGORY</th>
              <th className="text-left px-6 py-4 text-gray-500" style={{ fontSize: "0.75rem", fontWeight: 500 }}>STATUS</th>
              <th className="text-left px-6 py-4 text-gray-500" style={{ fontSize: "0.75rem", fontWeight: 500 }}>DATE</th>
              <th className="text-right px-6 py-4 text-gray-500" style={{ fontSize: "0.75rem", fontWeight: 500 }}>ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((article) => (
              <tr key={article.id} className="border-b border-gray-50 hover:bg-gray-50/50 transition-colors">
                <td className="px-6 py-4">
                  <span className="text-gray-800" style={{ fontSize: "0.875rem" }}>{article.title}</span>
                </td>
                <td className="px-6 py-4">
                  <span className="px-3 py-1 bg-gray-100 text-gray-600 rounded-lg" style={{ fontSize: "0.75rem" }}>
                    {article.category}
                  </span>
                </td>
                <td className="px-6 py-4">
                  <span
                    className={`px-3 py-1 rounded-lg ${
                      article.status === "Published"
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-amber-50 text-amber-700"
                    }`}
                    style={{ fontSize: "0.75rem" }}
                  >
                    {article.status}
                  </span>
                </td>
                <td className="px-6 py-4 text-gray-500" style={{ fontSize: "0.8rem" }}>{article.date}</td>
                <td className="px-6 py-4">
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      title="Edit Article"
                      onClick={() => openEdit(article)}
                      className="p-2 text-gray-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    {allowDelete &&
                      (deleteConfirm === article.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={deletingId === article.id}
                            onClick={() => void handleDelete(article.id)}
                            className="inline-flex items-center gap-1 px-2 py-1 bg-[#DC2626] text-white rounded-lg cursor-pointer disabled:opacity-60"
                            style={{ fontSize: "0.7rem" }}
                          >
                            {deletingId === article.id && (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            )}
                            Confirm
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === article.id}
                            onClick={() => setDeleteConfirm(null)}
                            className="px-2 py-1 bg-gray-200 text-gray-600 rounded-lg cursor-pointer disabled:opacity-60"
                            style={{ fontSize: "0.7rem" }}
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          title="Delete Article (Super Admin)"
                          onClick={() => setDeleteConfirm(article.id)}
                          className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      ))}
                  </div>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={5} className="px-6 py-12 text-center text-gray-400" style={{ fontSize: "0.875rem" }}>
                  No articles found
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Modal */}
      {showModal && (
        <div
          className="fixed inset-0 bg-black/30 flex items-center justify-center z-50"
          onClick={() => !saving && setShowModal(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="bg-white rounded-xl border border-[#E2E8F0] w-full max-w-lg p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-gray-800">{editingId ? "Edit Article" : "Add New Article"}</h3>
              <button type="button" onClick={() => setShowModal(false)} className="p-2 hover:bg-gray-100 rounded-xl transition-colors cursor-pointer" aria-label="Close Modal">
                <X className="w-5 h-5 text-gray-400" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-gray-600 mb-1.5" style={{ fontSize: "0.8rem" }}>Title</label>
                <input
                  type="text"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="Enter article title"
                  className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-400"
                  style={{ fontSize: "0.875rem" }}
                />
              </div>

              <div>
                <label className="block text-gray-600 mb-1.5" style={{ fontSize: "0.8rem" }}>Content</label>
                <textarea
                  value={form.content}
                  onChange={(e) => setForm({ ...form, content: e.target.value })}
                  placeholder="Write article content..."
                  rows={4}
                  className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-400 resize-none"
                  style={{ fontSize: "0.875rem" }}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-gray-600 mb-1.5" style={{ fontSize: "0.8rem" }}>Category</label>
                  <select
                    id="articles-category"
                    title="Category"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-400 cursor-pointer"
                    style={{ fontSize: "0.875rem" }}
                  >
                    {categories.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-gray-600 mb-1.5" style={{ fontSize: "0.8rem" }}>Status</label>
                  <select title="Status" aria-label="Status"
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value as "Published" | "Draft" })}
                    className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-400 cursor-pointer"
                    style={{ fontSize: "0.875rem" }}
                  >
                    <option value="Draft">Draft</option>
                    <option value="Published">Published</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3 mt-6">
              <button
                type="button"
                disabled={saving}
                onClick={() => setShowModal(false)}
                className="px-5 py-2.5 bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] rounded-lg hover:bg-[#F1F5F9] transition-colors cursor-pointer disabled:opacity-60 text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                title="Save Article"
                disabled={saving}
                onClick={() => void handleSave()}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#0F766E] text-white rounded-lg hover:bg-[#115E59] transition-colors cursor-pointer disabled:opacity-60 text-sm font-medium"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                {saving
                  ? "Saving..."
                  : editingId
                    ? "Save Changes"
                    : "Create Article"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}