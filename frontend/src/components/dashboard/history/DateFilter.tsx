import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Calendar } from "lucide-react";
import { useTranslation } from "react-i18next";

interface Props {
  value: number | null;
  onChange: (days: number | null) => void;
}

const DateFilter = ({ value, onChange }: Props) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const options: { label: string; days: number | null }[] = [
    { label: t("history.date_filter_all"), days: null },
    { label: t("history.date_filter_today"), days: 0 },
    { label: t("history.date_filter_7d"), days: 7 },
    { label: t("history.date_filter_30d"), days: 30 },
    { label: t("history.date_filter_90d"), days: 90 },
  ];

  const currentLabel =
    options.find((o) => o.days === value)?.label ??
    t("history.date_filter_all");
  const menuId = "history-date-filter-options";

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((prev) => !prev)}
        className="flex items-center gap-2 px-4 py-3 bg-[#191c1f] border border-[#494454]/20 text-[#cbc3d7] rounded-xl text-sm font-medium hover:border-[#cebdff]/30 transition-colors cursor-pointer whitespace-nowrap max-w-[180px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff] focus-visible:ring-offset-2 focus-visible:ring-offset-[#05070a]"
      >
        <Calendar size={14} aria-hidden="true" />
        <span className="truncate">{currentLabel}</span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            id={menuId}
            className="absolute left-0 top-full mt-2 z-50 w-48 rounded-2xl border border-[#494454]/30 bg-[#191c1f] shadow-xl shadow-black/40 overflow-hidden"
            initial={{ opacity: 0, scale: 0.95, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: -4 }}
            transition={{ duration: 0.15 }}
          >
            {options.map((opt) => (
              <button
                key={opt.label}
                type="button"
                onClick={() => {
                  onChange(opt.days);
                  setOpen(false);
                }}
                aria-pressed={value === opt.days}
                className={`w-full text-left px-4 py-3 text-sm transition-colors hover:bg-[#24272b] cursor-pointer truncate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#cebdff] ${
                  value === opt.days
                    ? "text-[#cebdff] font-bold"
                    : "text-[#cbc3d7]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default DateFilter;
