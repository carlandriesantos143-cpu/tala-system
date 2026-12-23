import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  LANGUAGE_STORAGE_KEY,
  languageToHtmlLang,
  readInitialLanguage,
  syncDocumentHtmlLang,
} from "../LanguageContext";
import { initialData } from "../../triage/initialData";
import {
  localizeSeverityLabel,
  localizeTriageData,
  localizeUrgencyLabel,
} from "../../triage/triageTranslations";
import {
  FALLBACK_ALERTS,
  FALLBACK_ARTICLES,
  localizeFallbackAlert,
  localizeFallbackArticle,
} from "../../constants/fallbackSeed";

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

describe("LanguageContext <html lang> sync & bilingual clinical localization", () => {
  let memoryStorage: Storage;
  let fakeDoc: { documentElement: { lang: string } };

  beforeEach(() => {
    memoryStorage = createMemoryStorage();
    fakeDoc = { documentElement: { lang: "en" } };
    vi.stubGlobal("localStorage", memoryStorage);
    vi.stubGlobal("document", fakeDoc);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("maps fil -> tl and en -> en and syncs document.documentElement.lang on mount", () => {
    expect(languageToHtmlLang("fil")).toBe("tl");
    expect(languageToHtmlLang("en")).toBe("en");

    // Simulate reload with persisted Filipino preference
    memoryStorage.setItem(LANGUAGE_STORAGE_KEY, "fil");
    const restored = readInitialLanguage();
    expect(restored).toBe("fil");

    const applied = syncDocumentHtmlLang(restored);
    expect(applied).toBe("tl");
    expect(fakeDoc.documentElement.lang).toBe("tl");

    syncDocumentHtmlLang("en");
    expect(fakeDoc.documentElement.lang).toBe("en");
  });

  it("defaults safely to English when storage is empty or invalid", () => {
    expect(readInitialLanguage()).toBe("en");
    memoryStorage.setItem(LANGUAGE_STORAGE_KEY, "fr");
    expect(readInitialLanguage()).toBe("en");
  });

  it("localizes bundled triage protocol into Filipino while preserving custom admin edits", () => {
    const customConfig = {
      ...initialData,
      redFlags: initialData.redFlags.map((rf, i) =>
        i === 0 ? { ...rf, symptom: "Custom clinic red flag" } : rf,
      ),
    };

    const localized = localizeTriageData(customConfig, "fil");
    // Unedited default items translate to Filipino
    expect(localized.disclaimer).toContain("pangkalahatang gabay");
    expect(localized.ageGroups[0].label).toBe("Bagong Silang");
    expect(localized.redFlags[1].symptom).toContain("hirap sa paghinga");
    expect(localized.symptomClusters[0].name).toBe("Lagnat at Impeksyon");
    expect(localized.symptomClusters[0].questions[0].question).toContain("39°C");
    // Custom Super Admin edit is preserved untouched
    expect(localized.redFlags[0].symptom).toBe("Custom clinic red flag");

    expect(localizeUrgencyLabel("Emergency", "fil")).toBe("Emerhensya");
    expect(localizeSeverityLabel("Critical", "fil")).toBe("Kritikal");
  });

  it("localizes Day-0 bundled fallback guides and advisories in Filipino", () => {
    const filArticle = localizeFallbackArticle(FALLBACK_ARTICLES[0], "fil");
    expect(filArticle.title).toContain("Leptospirosis");
    expect(filArticle.title).toContain("Bagyo");

    const filAlert = localizeFallbackAlert(FALLBACK_ALERTS[0], "fil");
    expect(filAlert.title).toContain("Tag-ulan");

    // English mode leaves items untouched
    expect(localizeFallbackArticle(FALLBACK_ARTICLES[0], "en")).toEqual(
      FALLBACK_ARTICLES[0],
    );
  });
});
