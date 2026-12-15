import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Filter, ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { JobCategory } from "../../../types";

interface Props {
  categories: JobCategory[];
  selectedId: number | null;
  onChange: (categoryId: number | null) => void;
}

const JobCategoryFilter = ({ categories, selectedId, onChange }: Props) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [expandedParent, setExpandedParent] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
        setExpandedParent(null);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const selectedName =
    selectedId == null
      ? t("history.job_filter_all")
      : findCategoryName(categories, selectedId, t);
  const menuId = "history-job-filter-options";

  const handleSelect = (id: number | null) => {
    onChange(id);
    setOpen(false);
    setExpandedParent(null);
  };

  const handleParentClick = (parentId: number) => {
    setExpandedParent(expandedParent === parentId ? null : parentId);
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((prev) => !prev)}
        className="flex items-center gap-2 px-4 py-3 bg-[#191c1f] border border-[#494454]/20 text-[#cbc3d7] rounded-xl text-sm font-medium hover:border-[#cebdff]/30 transition-colors cursor-pointer whitespace-nowrap max-w-[200px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff] focus-visible:ring-offset-2 focus-visible:ring-offset-[#05070a]"
      >
        <Filter size={14} aria-hidden="true" />
        <span className="truncate">{selectedName}</span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            id={menuId}
            className="absolute left-0 top-full mt-2 z-50 w-56 max-h-80 overflow-y-auto rounded-2xl border border-[#494454]/30 bg-[#191c1f] shadow-xl shadow-black/40"
            initial={{ opacity: 0, scale: 0.95, y: -4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: -4 }}
            transition={{ duration: 0.15 }}
          >
            {/* Reset option */}
            <button
              type="button"
              onClick={() => handleSelect(null)}
              aria-pressed={selectedId == null}
              className={`w-full text-left px-4 py-3 text-sm transition-colors hover:bg-[#24272b] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#cebdff] ${
                selectedId == null
                  ? "text-[#cebdff] font-bold"
                  : "text-[#cbc3d7]"
              }`}
            >
              {t("history.job_filter_all")}
            </button>

            <div className="h-px bg-[#494454]/20" />

            {categories.map((parent) => (
              <div key={parent.id}>
                <button
                  type="button"
                  aria-expanded={
                    parent.children.length > 0
                      ? expandedParent === parent.id
                      : undefined
                  }
                  aria-controls={
                    expandedParent === parent.id && parent.children.length > 0
                      ? `history-job-category-${parent.id}`
                      : undefined
                  }
                  onClick={() => handleParentClick(parent.id)}
                  className="w-full flex items-center justify-between px-4 py-3 text-sm text-[#cbc3d7] hover:bg-[#24272b] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#cebdff]"
                >
                  <span className="truncate">{parent.name}</span>
                  <ChevronRight
                    size={14}
                    aria-hidden="true"
                    className={`transition-transform ${
                      expandedParent === parent.id ? "rotate-90" : ""
                    }`}
                  />
                </button>

                <AnimatePresence>
                  {expandedParent === parent.id &&
                    parent.children.length > 0 && (
                      <motion.div
                        id={`history-job-category-${parent.id}`}
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="overflow-hidden"
                      >
                        <div className="bg-[#13161a] py-1">
                          {parent.children.map((child: JobCategory) => (
                            <button
                              key={child.id}
                              type="button"
                              onClick={() => handleSelect(child.id)}
                              aria-pressed={selectedId === child.id}
                              className={`w-full text-left pl-8 pr-4 py-2 text-sm transition-colors hover:bg-[#24272b] cursor-pointer truncate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#cebdff] ${
                                selectedId === child.id
                                  ? "text-[#cebdff] font-bold"
                                  : "text-[#a09baa]"
                              }`}
                            >
                              {child.name}
                            </button>
                          ))}
                        </div>
                      </motion.div>
                    )}
                </AnimatePresence>
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

function findCategoryName(categories: JobCategory[], id: number, t: (key: string) => string): string {
  for (const cat of categories) {
    if (cat.id === id) return cat.name;
    for (const child of cat.children) {
      if (child.id === id) return child.name;
    }
  }
  return t("history.job_filter_all");
}

export default JobCategoryFilter;
