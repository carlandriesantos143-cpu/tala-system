import {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  type ReactNode,
} from "react";
import {
  TRANSLATIONS,
  type Language,
  type ResidentTranslations,
} from "../constants/i18n";

export const LANGUAGE_STORAGE_KEY = "tala_lang";

interface LanguageContextType {
  lang: Language;
  setLang: (lang: Language) => void;
  toggleLang: () => void;
  t: ResidentTranslations;
}

const LanguageContext = createContext<LanguageContextType | null>(null);

export function languageToHtmlLang(lang: Language): "tl" | "en" {
  return lang === "fil" ? "tl" : "en";
}

export function syncDocumentHtmlLang(lang: Language): "tl" | "en" {
  const htmlLang = languageToHtmlLang(lang);
  if (typeof document !== "undefined" && document.documentElement) {
    document.documentElement.lang = htmlLang;
  }
  return htmlLang;
}

export function readInitialLanguage(): Language {
  try {
    if (typeof localStorage === "undefined") return "en";
    const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (saved === "fil" || saved === "en") return saved;
  } catch {
    // localStorage unavailable
  }
  return "en";
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Language>(readInitialLanguage);

  // Sync `<html lang>` on initial mount (including restored `fil` sessions)
  // and on every subsequent language toggle (WCAG 3.1.1).
  useEffect(() => {
    syncDocumentHtmlLang(lang);
  }, [lang]);

  const setLang = useCallback((next: Language) => {
    setLangState(next);
    try {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
    } catch {
      // ignore
    }
    syncDocumentHtmlLang(next);
  }, []);

  const toggleLang = useCallback(() => {
    setLang(lang === "fil" ? "en" : "fil");
  }, [lang, setLang]);

  return (
    <LanguageContext.Provider
      value={{ lang, setLang, toggleLang, t: TRANSLATIONS[lang] }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextType {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error("useLanguage must be used within LanguageProvider");
  }
  return ctx;
}
