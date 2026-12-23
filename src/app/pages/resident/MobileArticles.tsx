import { useState, useMemo, useEffect } from "react";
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
import { localizeFallbackArticle } from "../../constants/fallbackSeed";

interface MobileArticlesProps {
  onBack: () => void;
  initialArticleId?: string | null;
  onClearInitialArticle?: () => void;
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

export function MobileArticles({
  onBack,
  initialArticleId = null,
  onClearInitialArticle,
}: MobileArticlesProps) {
  const { lang, t } = useLanguage();
  const rawArticles = useLiveQuery(() => db.articles.toArray(), []) || [];

  const articles: Article[] = useMemo(
    () =>
      rawArticles
        .filter(
          (a) =>
            a.status.toLowerCase() === "published" ||
            a.status.toLowerCase() === "active",
        )
        .map((raw) => {
          const a = localizeFallbackArticle(raw, lang);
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
              lang === "fil" ? "fil-PH" : "en-PH",
              {
                month: "short",
                day: "numeric",
                year: "numeric",
              },
            ),
            readMinutes: Math.max(1, Math.ceil(words / 180)),
          };
        }),
    [rawArticles, lang],
  );

  const categories = useMemo(
    () => ["All", ...Array.from(new Set(articles.map((a) => a.category)))],
    [articles],
  );

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [selectedArticleId, setSelectedArticleId] = useState<string | null>(
    initialArticleId,
  );

  useEffect(() => {
    if (initialArticleId) {
      setSelectedArticleId(initialArticleId);
    }
  }, [initialArticleId]);

  const selectedArticle = useMemo(
    () =>
      selectedArticleId
        ? (articles.find((a) => a.id === selectedArticleId) ?? null)
        : null,
    [articles, selectedArticleId],
  );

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
            onClick={() => {
              setSelectedArticleId(null);
              onClearInitialArticle?.();
            }}
            className="min-h-[48px] min-w-[48px] px-2 -ml-2 rounded-lg hover:bg-[#F8FAFC] text-[#0F172A] cursor-pointer flex items-center gap-2 text-sm font-medium"
          >
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
            <span>{t.guides.backToGuides}</span>
          </button>
          <span className="font-mono text-xs text-[#64748B] flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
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
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          </button>
          <h1 className="text-base font-bold text-[#0F172A]">
            {t.guides.headerTitle}
          </h1>
        </div>

        {/* Instant offline bilingual search */}
        <search className="relative block">
          <Search
            className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            inputMode="search"
            maxLength={120}
            aria-label={t.guides.searchLabel}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.guides.searchPlaceholder}
            className="w-full min-h-[48px] bg-[#F8FAFC] border border-[#CBD5E1] rounded-lg pl-10 pr-12 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:border-[#0F766E] transition-colors duration-150"
          />
          {searchQuery && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setSearchQuery("")}
              className="min-w-[48px] min-h-[48px] flex items-center justify-center absolute right-0 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A] rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </search>
      </div>

      <div className="flex-1 px-4 py-4 space-y-4">
        <SyncIndicator />

        {/* Category Filter Pills (wrapped for full visibility, >= 48px touch targets) */}
        <div className="flex flex-wrap gap-2">
          {categories.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedCategory(cat)}
                className={`min-h-[48px] min-w-[48px] px-3.5 rounded-lg whitespace-nowrap text-xs font-semibold border transition-colors duration-150 cursor-pointer ${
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
                onClick={() => setSelectedArticleId(article.id)}
                className="w-full min-h-[48px] py-4 text-left hover:bg-[#F8FAFC] transition-colors duration-150 cursor-pointer flex items-start gap-3"
              >
                <div className="flex-1 min-w-0 space-y-1">
                  <h2 className="text-sm font-semibold text-[#0F172A] leading-snug">
                    {article.title}
                  </h2>
                  <p className="text-xs text-[#475569] line-clamp-2 leading-relaxed">
                    {article.summary}
                  </p>
                  <div className="flex items-center gap-2.5 pt-1 text-xs">
                    <span className="font-semibold text-[#0F766E]">
                      {article.category}
                    </span>
                    <span className="text-[#CBD5E1]" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono text-[#64748B] flex items-center gap-1">
                      <Clock className="w-3 h-3" aria-hidden="true" />
                      {article.readMinutes} {t.guides.minReadSuffix}
                    </span>
                  </div>
                </div>
                <ChevronRight
                  className="w-4 h-4 text-[#64748B] shrink-0 mt-1"
                  aria-hidden="true"
                />
              </button>
            ))}
          </div>
        ) : (
          <div className="text-center py-10 space-y-1.5">
            <FileText
              className="w-8 h-8 text-[#64748B] mx-auto"
              aria-hidden="true"
            />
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
