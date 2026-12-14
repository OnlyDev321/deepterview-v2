import { Check, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from "react";
import { useTranslation } from "react-i18next";
import { EASE_OUT_EXPO } from "../../../lib/motion";
import type { JobCategory, SessionType } from "../../../types";

type PositionDropdownProps = {
  categories: JobCategory[];
  value: string;
  selectedId?: number | null;
  onSelect: (name: string, id: number, sessionType: SessionType) => void;
};

type Point = {
  x: number;
  y: number;
};

type PointerSample = Point & {
  ts: number;
};

const HOVER_INTENT_DELAY_MS = 110;
const SAFE_TRIANGLE_GRACE_MS = 260;
const POINTER_WINDOW_MS = 180;
const MAX_POINTER_SAMPLES = 12;
const SUBMENU_TRIANGLE_PAD_PX = 14;

const COMPACT_MEDIA_QUERY = "(pointer: coarse), (max-width: 639px)";

const getIsCompactViewport = () =>
  typeof window !== "undefined" &&
  "matchMedia" in window &&
  window.matchMedia(COMPACT_MEDIA_QUERY).matches;

const crossProduct = (a: Point, b: Point, p: Point) =>
  (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);

const isPointInTriangle = (p: Point, a: Point, b: Point, c: Point) => {
  const d1 = crossProduct(a, b, p);
  const d2 = crossProduct(b, c, p);
  const d3 = crossProduct(c, a, p);
  const hasNeg = d1 < 0 || d2 < 0 || d3 < 0;
  const hasPos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(hasNeg && hasPos);
};

const isMovingTowardSubmenu = (
  prev: PointerSample | null,
  curr: PointerSample,
  subRect: DOMRect | null,
): boolean => {
  if (!prev || !subRect) return false;
  if (curr.ts - prev.ts > POINTER_WINDOW_MS) return false;
  if (curr.x <= prev.x + 1 || curr.x >= subRect.left + 8) return false;

  const topCorner = { x: subRect.left, y: subRect.top - SUBMENU_TRIANGLE_PAD_PX };
  const bottomCorner = { x: subRect.left, y: subRect.bottom + SUBMENU_TRIANGLE_PAD_PX };
  return isPointInTriangle(curr, prev, topCorner, bottomCorner);
};

const PositionDropdown = ({
  categories,
  value,
  selectedId = null,
  onSelect,
}: PositionDropdownProps) => {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [activeDeptId, setActiveDeptId] = useState<number | null>(null);
  const [isCompact, setIsCompact] = useState(getIsCompactViewport);

  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pointerHistoryRef = useRef<PointerSample[]>([]);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const subMenuRef = useRef<HTMLDivElement>(null);

  const clearHoverTimer = useCallback(() => {
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
  }, []);

  const selectedDept = useMemo(() => {
    if (selectedId !== null) {
      const byId = categories.find((dept) =>
        dept.children.some((child) => child.id === selectedId),
      );
      if (byId) return byId;
    }
    if (value) {
      return categories.find((dept) =>
        dept.children.some((child) => child.name === value),
      ) ?? null;
    }
    return null;
  }, [categories, selectedId, value]);

  const resolvedActiveDept = useMemo(() => {
    if (activeDeptId !== null) {
      const matched = categories.find((dept) => dept.id === activeDeptId);
      if (matched) return matched;
    }
    if (!isCompact && isOpen) {
      return selectedDept ?? categories.find((dept) => dept.children.length > 0) ?? null;
    }
    return null;
  }, [activeDeptId, categories, isCompact, isOpen, selectedDept]);

  useEffect(() => {
    if (typeof window === "undefined" || !("matchMedia" in window)) return;
    const mql = window.matchMedia(COMPACT_MEDIA_QUERY);
    const onChange = (e: MediaQueryListEvent) => setIsCompact(e.matches);
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        clearHoverTimer();
        setIsOpen(false);
        setActiveDeptId(null);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        clearHoverTimer();
        setIsOpen(false);
        setActiveDeptId(null);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, clearHoverTimer]);

  useEffect(() => clearHoverTimer, [clearHoverTimer]);

  const handleDeptListMouseMove = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (isCompact) return;
    const next: PointerSample = { x: e.clientX, y: e.clientY, ts: e.timeStamp };
    const history = pointerHistoryRef.current;
    history.push(next);
    while (
      history.length > MAX_POINTER_SAMPLES ||
      (history.length > 1 && next.ts - history[0].ts > POINTER_WINDOW_MS)
    ) {
      history.shift();
    }
  };

  const handleDeptMouseEnter = (dept: JobCategory, e: ReactMouseEvent<HTMLButtonElement>) => {
    if (isCompact) return;
    clearHoverTimer();

    if (resolvedActiveDept?.id === dept.id) return;

    const curr: PointerSample = { x: e.clientX, y: e.clientY, ts: e.timeStamp };
    const history = pointerHistoryRef.current;
    const prev =
      history.find((sample) => curr.ts - sample.ts <= POINTER_WINDOW_MS) ??
      history[0] ??
      null;

    const subRect = subMenuRef.current?.getBoundingClientRect() ?? null;
    const aimingAtSubmenu =
      resolvedActiveDept !== null && isMovingTowardSubmenu(prev, curr, subRect);
    const delayMs = aimingAtSubmenu ? SAFE_TRIANGLE_GRACE_MS : HOVER_INTENT_DELAY_MS;

    hoverTimerRef.current = setTimeout(() => {
      setActiveDeptId(dept.id);
      hoverTimerRef.current = null;
    }, delayMs);
  };

  const handleDeptListMouseLeave = () => {
    if (isCompact) return;
    clearHoverTimer();
  };

  const handleSubMouseEnter = () => {
    if (isCompact) return;
    clearHoverTimer();
  };

  const handleDeptClick = (dept: JobCategory) => {
    if (dept.children.length === 0) return;
    clearHoverTimer();
    setActiveDeptId(dept.id);
  };

  const handleSelect = (child: JobCategory) => {
    const department = categories.find((d) =>
      d.children.some((c) => c.id === child.id),
    );
    const sessionType = (department?.type ?? "TECHNICAL") as SessionType;
    clearHoverTimer();
    onSelect(child.name, child.id, sessionType);
    setIsOpen(false);
    setActiveDeptId(null);
  };

  const handleBack = () => {
    clearHoverTimer();
    setActiveDeptId(null);
  };

  const handleTriggerClick = () => {
    clearHoverTimer();
    pointerHistoryRef.current = [];
    setIsOpen((prev) => {
      if (prev) {
        setActiveDeptId(null);
        return false;
      }
      if (!isCompact) {
        const initialDept =
          selectedDept ?? categories.find((dept) => dept.children.length > 0) ?? null;
        setActiveDeptId(initialDept?.id ?? null);
      } else {
        setActiveDeptId(null);
      }
      return true;
    });
  };

  const isChildSelected = (child: JobCategory) =>
    selectedId !== null ? child.id === selectedId : Boolean(value && child.name === value);

  const showMobileSubMenu = isCompact && isOpen && resolvedActiveDept !== null;

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        className="w-full h-[58px] bg-[#0c0e12] border border-[#494454]/10 rounded-2xl px-5 flex items-center justify-between cursor-pointer hover:border-[#cebdff]/30 focus:ring-2 focus:ring-[#cebdff]/20 focus:border-[#cebdff]/30 transition-all select-none outline-none text-left"
        onClick={handleTriggerClick}
      >
        <span className={value ? "text-[#e1e2e7] truncate" : "text-[#cbc3d7]/50 truncate"}>
          {value || t("position.select_placeholder")}
        </span>
        <ChevronDown
          size={18}
          className={`text-[#cbc3d7] shrink-0 transition-transform duration-200 ${isOpen ? "rotate-180 text-[#cebdff]" : ""}`}
        />
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.99 }}
            transition={{ duration: 0.16, ease: EASE_OUT_EXPO }}
            className="absolute z-50 mt-2 left-0 max-w-[calc(100vw-2rem)] bg-[#191c1f] border border-[#494454]/25 rounded-2xl overflow-hidden shadow-[0_24px_48px_-12px_rgba(0,0,0,0.7)]"
          >
            {showMobileSubMenu ? (
              <div className="min-w-[260px] max-h-[340px] overflow-y-auto">
                <button
                  type="button"
                  onClick={handleBack}
                  className="w-full flex items-center gap-2 px-4 py-3 border-b border-[#494454]/20 text-[#cebdff] text-sm font-medium cursor-pointer hover:bg-[#cebdff]/10 transition-colors sticky top-0 bg-[#191c1f]"
                >
                  <ChevronLeft size={16} />
                  <span>{resolvedActiveDept.name}</span>
                </button>
                <div className="py-2">
                  {resolvedActiveDept.children.map((child) => {
                    const selected = isChildSelected(child);
                    return (
                      <button
                        type="button"
                        key={child.id}
                        onClick={() => handleSelect(child)}
                        className={`w-full flex items-center justify-between gap-2 px-4 py-2.5 text-left text-sm cursor-pointer transition-colors ${
                          selected
                            ? "bg-[#cebdff]/12 text-[#cebdff] font-medium"
                            : "text-[#e1e2e7] hover:bg-[#cebdff]/10"
                        }`}
                      >
                        <span className="leading-snug">{child.name}</span>
                        {selected && <Check size={14} className="shrink-0 text-[#cebdff]" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="flex">
                <div
                  className="w-[244px] max-h-[340px] overflow-y-auto py-2"
                  onMouseMove={handleDeptListMouseMove}
                  onMouseLeave={handleDeptListMouseLeave}
                >
                  {categories.map((dept) => {
                    const isActive = resolvedActiveDept?.id === dept.id;
                    const containsSelected = selectedDept?.id === dept.id;
                    return (
                      <button
                        type="button"
                        key={dept.id}
                        onMouseEnter={(e) => handleDeptMouseEnter(dept, e)}
                        onClick={() => handleDeptClick(dept)}
                        className={`w-full flex items-center justify-between gap-2 px-4 py-2.5 text-left cursor-pointer transition-colors duration-150 text-sm ${
                          isActive
                            ? "bg-[#cebdff]/12 text-[#cebdff] font-medium"
                            : "text-[#e1e2e7] hover:bg-[#cebdff]/[0.06]"
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0 leading-snug">
                          <span>{dept.name}</span>
                          {containsSelected && !isActive && (
                            <span
                              className="w-1.5 h-1.5 rounded-full bg-[#cebdff] shrink-0"
                              aria-hidden="true"
                            />
                          )}
                        </span>
                        {dept.children.length > 0 && (
                          <ChevronRight
                            size={14}
                            className={`shrink-0 transition-transform duration-150 ${
                              isActive ? "text-[#cebdff] translate-x-0.5" : "text-[#cbc3d7]/70"
                            }`}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>

                {!isCompact && resolvedActiveDept && resolvedActiveDept.children.length > 0 && (
                  <div
                    ref={subMenuRef}
                    onMouseEnter={handleSubMouseEnter}
                    className="w-[250px] max-h-[340px] overflow-y-auto border-l border-[#494454]/20 bg-[#0c0e12]"
                  >
                    <motion.div
                      key={resolvedActiveDept.id}
                      initial={{ opacity: 0, y: 3 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.14, ease: EASE_OUT_EXPO }}
                      className="py-2"
                    >
                      {resolvedActiveDept.children.map((child) => {
                        const selected = isChildSelected(child);
                        return (
                          <button
                            type="button"
                            key={child.id}
                            onClick={() => handleSelect(child)}
                            className={`w-full flex items-center justify-between gap-2 px-4 py-2.5 text-left cursor-pointer transition-colors duration-150 text-sm ${
                              selected
                                ? "bg-[#cebdff]/12 text-[#cebdff] font-medium"
                                : "text-[#e1e2e7] hover:bg-[#cebdff]/10"
                            }`}
                          >
                            <span className="leading-snug">{child.name}</span>
                            {selected && <Check size={14} className="shrink-0 text-[#cebdff]" />}
                          </button>
                        );
                      })}
                    </motion.div>
                  </div>
                )}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default PositionDropdown;
