import { useTranslation } from "react-i18next";
import { useState, useRef, useEffect } from "react";
import { Languages } from "lucide-react";

const LANGUAGES = [
  { code: "ko", label: "한국어" },
  { code: "en", label: "English" },
  { code: "vi", label: "Tiếng Việt" },
] as const;

type LangCode = (typeof LANGUAGES)[number]["code"];

type LanguageSwitcherProps = {
  restoredAppearance?: boolean;
};

const LanguageSwitcher = ({
  restoredAppearance = false,
}: LanguageSwitcherProps) => {
  const { i18n, t } = useTranslation();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    if (open) {
      document.addEventListener("mousedown", handleClick);
      document.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const normalizedLang = (i18n.resolvedLanguage || i18n.language || "ko").split("-")[0];
  const current = LANGUAGES.find((l) => l.code === normalizedLang) ?? LANGUAGES[0];

  const handleChange = (code: LangCode) => {
    i18n.changeLanguage(code);
    setOpen(false);
    triggerRef.current?.focus();
  };

  return (
    <div className="relative" ref={ref}>
      <button
        ref={triggerRef}
        type="button"
        aria-label={t("header.change_language")}
        aria-expanded={open}
        onClick={() => setOpen((p) => !p)}
        className={`flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-2 py-2 transition-colors hover:text-white cursor-pointer ${
          restoredAppearance
            ? "text-[#94A3B8] hover:bg-white/10"
            : "text-[#cbc3d7]/70 hover:bg-white/5"
        }`}
      >
        <Languages size={16} />
        <span className="hidden text-xs font-medium sm:inline">
          {current.label}
        </span>
        <span className="text-[0.65rem] font-semibold uppercase sm:hidden" aria-hidden="true">
          {current.code}
        </span>
      </button>
      {open && (
        <div
          role="group"
          aria-label={t("header.change_language")}
          className={`absolute right-0 mt-1 overflow-hidden rounded-xl border border-white/10 shadow-lg z-50 ${
            restoredAppearance
              ? "w-32 bg-[rgba(15,23,42,0.95)] backdrop-blur-md"
              : "w-36 bg-[#111417]"
          }`}
        >
          {LANGUAGES.map((lang) => (
            <button
              key={lang.code}
              type="button"
              aria-pressed={normalizedLang === lang.code}
              onClick={() => handleChange(lang.code)}
              className={`min-h-10 w-full px-4 py-2.5 text-left transition-colors cursor-pointer ${
                restoredAppearance ? "text-xs" : "text-sm"
              } ${
                normalizedLang === lang.code
                  ? "text-[#cebdff] bg-white/5"
                  : "text-white hover:bg-white/10"
              }`}
            >
              {lang.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default LanguageSwitcher;
