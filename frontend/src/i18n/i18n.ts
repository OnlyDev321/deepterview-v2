import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import ko from "./locales/ko.json";
import en from "./locales/en.json";
import vi from "./locales/vi.json";

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: {
      ko: { translation: ko },
      en: { translation: en },
      vi: { translation: vi },
    },
    supportedLngs: ["ko", "en", "vi"],
    nonExplicitSupportedLngs: true,
    load: "languageOnly",
    fallbackLng: "ko",
    interpolation: {
      escapeValue: false,
    },
  });

const syncDocumentLang = (lng?: string) => {
  if (typeof document !== "undefined") {
    const normalized = (lng || i18n.resolvedLanguage || i18n.language || "ko").split("-")[0];
    document.documentElement.lang = normalized;
  }
};

i18n.on("languageChanged", syncDocumentLang);
syncDocumentLang(i18n.resolvedLanguage || i18n.language);

export default i18n;
