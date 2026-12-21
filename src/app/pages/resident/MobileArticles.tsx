import { useState, useMemo } from "react";
import {
  ArrowLeft,
  Search,
  FileText,
  ChevronRight,
  X,
  Clock,
} from "lucide-react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../../services/localDB";
import { SyncIndicator } from "../../components/shared/SyncIndicator";
import { MedicalDisclaimer } from "../../components/shared/MedicalDisclaimer";
import { useLanguage } from "../../context/LanguageContext";
import { BILINGUAL_SEARCH_SYNONYMS } from "../../constants/i18n";

interface MobileArticlesProps {
  onBack: () => void;
}

interface Article {
  id: string;
  title: string;
  category: string;
  summary: string;
  content: string;
  date: string;
  readMinutes: number;
}

function expandSearchTerms(query: string): string[] {
  const tokens = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  const expanded = new Set<string>(tokens);
  for (const token of tokens) {
    for (const [key, synonyms] of Object.entries(BILINGUAL_SEARCH_SYNONYMS)) {
      if (token.includes(key) || key.includes(token)) {
        expanded.add(key);
        synonyms.forEach((s) => expanded.add(s));
      }
    }
  }
  return Array.from(expanded);
}

export function MobileArticles({ onBack }: MobileArticlesProps) {
  const { t } = useLanguage();
  const rawArticles = useLiveQuery(() => db.articles.toArray(), []) || [];

  const articles: Article[] = useMemo(
    () =>
      rawArticles
        .filter(
          (a) =>
            a.status.toLowerCase() === "published" ||
            a.status.toLowerCase() === "active",
        )
        .map((a) => {
          const words = a.content ? a.content.trim().split(/\s+/).length : 0;
          return {
            id: a.id,
            title: a.title,
            category: a.category || "General",
            summary: a.content
              ? a.content.replace(/\s+/g, " ").slice(0, 110).trim() + "..."
              : "",
            content: a.content,
            date: new Date(a.created_at || Date.now()).toLocaleDateString(
              "en-US",
              {
                month: "short",
                day: "numeric",
                year: "numeric",
              },
            ),
            readMinutes: Math.max(1, Math.ceil(words / 180)),
          };
        }),
    [rawArticles],
  );

  const categories = useMemo(
    () => ["All", ...Array.from(new Set(articles.map((a) => a.category)))],
    [articles],
  );

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [selectedArticle, setSelectedArticle] = useState<Article | null>(null);

  const filtered = useMemo(() => {
    const terms = expandSearchTerms(searchQuery);
    return articles.filter((article) => {
      const matchesCategory =
        selectedCategory === "All" || article.category === selectedCategory;
      if (!matchesCategory) return false;
      if (terms.length === 0) return true;
      const haystack =
        `${article.title} ${article.category} ${article.content}`.toLowerCase();
      return terms.some((term) => haystack.includes(term));
    });
  }, [articles, searchQuery, selectedCategory]);

  // Article Reader View
  if (selectedArticle) {
    return (
      <div className="flex min-h-full flex-col bg-white">
        <div className="sticky top-0 z-10 bg-white border-b border-[#E2E8F0] px-4 py-2 flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={() => setSelectedArticle(null)}
            className="min-h-[48px] px-2 -ml-2 rounded-lg hover:bg-[#F8FAFC] text-[#0F172A] cursor-pointer flex items-center gap-2 text-sm font-medium"
          >
            <ArrowLeft className="w-5 h-5" />
            <span>{t.guides.backToGuides}</span>
          </button>
          <span className="font-mono text-xs text-[#64748B] flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" />
            {selectedArticle.readMinutes} {t.guides.minReadSuffix}
          </span>
        </div>

        <article className="px-4 py-5 space-y-5 pb-10">
          <header className="space-y-2 pb-4 border-b border-[#E2E8F0]">
            <span className="inline-block px-2.5 py-0.5 rounded bg-[#F8FAFC] border border-[#E2E8F0] text-[#0F766E] text-xs font-semibold">
              {selectedArticle.category}
            </span>
            <h1 className="text-xl font-bold text-[#0F172A] leading-snug">
              {selectedArticle.title}
            </h1>
            <p className="text-xs font-mono text-[#64748B]">
              {selectedArticle.date} · {selectedArticle.readMinutes}{" "}
              {t.guides.minReadSuffix}
            </p>
          </header>

          <div className="text-sm text-[#475569] leading-relaxed whitespace-pre-line">
            {selectedArticle.content}
          </div>

          <MedicalDisclaimer compact />
        </article>
      </div>
    );
  }

  // Main Offline Guides List View
  return (
    <div className="flex min-h-full flex-col bg-white">
      <div className="bg-white border-b border-[#E2E8F0] px-4 py-3 space-y-3 shrink-0">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            aria-label={t.common.back}
            className="min-w-[48px] min-h-[48px] -ml-2 flex items-center justify-center rounded-lg hover:bg-[#F8FAFC] text-[#0F172A] cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-base font-bold text-[#0F172A]">
            {t.guides.headerTitle}
          </h1>
        </div>

        {/* Instant offline bilingual search */}
        <div className="relative">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            inputMode="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.guides.searchPlaceholder}
            className="w-full min-h-[48px] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg pl-10 pr-11 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:border-[#0F766E] focus:ring-2 focus:ring-[#0F766E]/15 transition-colors duration-150"
          />
          {searchQuery && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setSearchQuery("")}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center absolute right-1 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 px-4 py-4 space-y-4">
        <SyncIndicator />

        {/* Horizontal Category Filter Pills */}
        <div className="flex gap-2 overflow-x-auto pb-1 -mx-4 px-4 hide-scrollbar">
          {categories.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`min-h-[44px] px-3.5 rounded-lg whitespace-nowrap text-xs font-semibold border transition-colors duration-150 cursor-pointer ${
                  active
                    ? "bg-[#0F766E] text-white border-[#0F766E]"
                    : "bg-[#F8FAFC] text-[#475569] border-[#E2E8F0] hover:border-[#94A3B8]"
                }`}
              >
                {cat === "All" ? t.common.all : cat}
              </button>
            );
          })}
        </div>

        {/* Hairline Article List (zero nested box soup) */}
        {filtered.length > 0 ? (
          <div className="divide-y divide-[#E2E8F0] border-y border-[#E2E8F0]">
            {filtered.map((article) => (
              <button
                key={article.id}
                type="button"
                onClick={() => setSelectedArticle(article)}
                className="w-full py-4 text-left hover:bg-[#F8FAFC] transition-colors duration-150 cursor-pointer flex items-start gap-3"
              >
                <div className="flex-1 min-w-0 space-y-1">
                  <h2 className="text-sm font-semibold text-[#0F172A] leading-snug">
                    {article.title}
                  </h2>
                  <p className="text-xs text-[#475569] line-clamp-2 leading-relaxed">
                    {article.summary}
                  </p>
                  <div className="flex items-center gap-2.5 pt-1 text-[11px]">
                    <span className="font-semibold text-[#0F766E]">
                      {article.category}
                    </span>
                    <span className="text-[#CBD5E1]">·</span>
                    <span className="font-mono text-[#64748B] flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {article.readMinutes} {t.guides.minReadSuffix}
                    </span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0 mt-1" />
              </button>
            ))}
          </div>
        ) : (
          <div className="text-center py-10 space-y-1.5">
            <FileText className="w-8 h-8 text-[#94A3B8] mx-auto" />
            <p className="text-sm font-medium text-[#0F172A]">
              {t.guides.noGuidesTitle}
            </p>
            <p className="text-xs text-[#64748B]">
              {searchQuery || selectedCategory !== "All"
                ? t.guides.tryDifferentSearch
                : t.guides.noGuidesSynced}
            </p>
          </div>
        )}

        <MedicalDisclaimer compact />
      </div>
    </div>
  );
}
