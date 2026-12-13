import { useTranslation } from "react-i18next";
import { Home, BrainCircuit, History, User, Lock } from "lucide-react";
import { motion } from "motion/react";
import { useLocation, useNavigate } from "react-router-dom";
import { prefetchRoute } from "../../lib/routePrefetch";
import { prefetchDefaultSessions } from "../../lib/dashboardCache";

type SidebarProps = {
  isOpen?: boolean;
  compact?: boolean;
  onClose?: () => void;
};

const Sidebar = ({ isOpen = false, compact = false, onClose }: SidebarProps) => {
  const { t } = useTranslation();
  const navItems = [
    { icon: Home, label: t("sidebar.home"), link: "/dashboard" },
    {
      icon: BrainCircuit,
      label: t("sidebar.practice"),
      link: "/dashboard/practice",
    },
    {
      icon: History,
      label: t("sidebar.history"),
      link: "/dashboard/history",
    },
    { icon: User, label: t("sidebar.my_info"), link: "/dashboard/myinfo" },
  ];
  const navigate = useNavigate();
  const location = useLocation();
  const isPracticeFlow =
    location.pathname === "/dashboard/practice" ||
    location.pathname === "/dashboard/practice/processing";

  function handleClickSidebarNav(link: string) {
    if (isPracticeFlow) return false;

    if (
      link !== location.pathname &&
      sessionStorage.getItem("interviewActive") === "true"
    ) {
      const ok = window.confirm(t("header.confirm_leave_interview"));
      if (!ok) return false;
      sessionStorage.removeItem("interviewActive");
    }

    if (link === "/dashboard/practice") {
      const activeId = sessionStorage.getItem("activeSessionId");
      navigate(link, {
        state: { sessionId: activeId ? Number(activeId) : undefined },
      });
    } else {
      navigate(link);
    }
    return true;
  }

  function handlePrefetch(link: string, isNavDisabled: boolean) {
    if (isNavDisabled) return;
    prefetchRoute(link);
    if (link === "/dashboard/history") {
      prefetchDefaultSessions();
    }
  }

  return (
    <aside
      className={`h-screen w-64 fixed left-0 top-0 z-40 flex flex-col pt-20 pb-8 px-4 bg-[#111316] lg:bg-gradient-to-r lg:from-[#191c1f] lg:to-transparent border-r border-[#494454]/10 transition-[transform,width] duration-300 lg:translate-x-0 ${
        compact ? "lg:w-20 lg:px-2.5 lg:pt-24" : "lg:w-64"
      } ${isOpen ? "translate-x-0" : "-translate-x-full"}`}
    >
      <div className={compact ? "lg:hidden mb-6 px-2" : "mb-6 px-2"}>
        <h1 className="text-xl font-black text-[#cebdff] tracking-tighter">
          Deepterview
        </h1>
        <p className="font-sans text-sm text-[#cbc3d7]/40 mt-1.5">
          {t("sidebar.premium_ai_coach")}
        </p>
      </div>

      <nav className="flex-1 space-y-2">
        {navItems.map((item) => {
          const isNavActive =
            item.link === "/dashboard"
              ? location.pathname === "/dashboard"
              : item.link === "/dashboard/myinfo"
                ? location.pathname === "/dashboard/myinfo"
                : location.pathname === item.link ||
                  location.pathname.startsWith(`${item.link}/`);
          const isInPracticeRoom = location.pathname === "/dashboard/practice";
          const hasActiveSession = !!sessionStorage.getItem("activeSessionId");
          const isLockedByPractice =
            isPracticeFlow && item.link !== "/dashboard/practice";
          const isNavDisabled =
            isLockedByPractice ||
            (item.link === "/dashboard/practice" &&
              !hasActiveSession &&
              !isInPracticeRoom &&
              !isPracticeFlow);

          return (
            <motion.button
              key={item.link}
              type="button"
              disabled={isNavDisabled}
              aria-disabled={isNavDisabled || undefined}
              aria-current={isNavActive ? "page" : undefined}
              aria-label={item.label}
              title={
                isLockedByPractice
                  ? t("sidebar.locked_in_practice")
                  : compact
                    ? item.label
                    : undefined
              }
              onMouseEnter={() => handlePrefetch(item.link, isNavDisabled)}
              onFocus={() => handlePrefetch(item.link, isNavDisabled)}
              onClick={() => {
                if (isNavDisabled) return;
                if (location.pathname === item.link || isPracticeFlow) {
                  window.scrollTo({ top: 0, behavior: "smooth" });
                  onClose?.();
                  return;
                }
                if (handleClickSidebarNav(item.link)) {
                  onClose?.();
                }
              }}
              whileHover={isNavDisabled || compact ? undefined : { x: 4 }}
              className={`relative overflow-hidden flex items-center gap-3 px-4 py-3 rounded-xl transition-colors duration-300 group w-full ${
                compact ? "lg:justify-center lg:px-0 lg:gap-0" : ""
              } ${
                isNavActive
                  ? isNavDisabled
                    ? "text-[#cebdff] cursor-default"
                    : "text-[#cebdff] cursor-pointer"
                  : isNavDisabled
                    ? "opacity-35 cursor-not-allowed text-[#cbc3d7]/35"
                    : "text-[#cbc3d7]/70 hover:bg-[#323539]/30 cursor-pointer"
              }`}
            >
              {isNavActive && (
                <motion.span
                  layoutId="sidebar-active-indicator"
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  className="absolute inset-0 rounded-xl bg-[#cebdff]/10 border-r-2 border-[#cebdff]"
                  aria-hidden="true"
                />
              )}
              <item.icon
                size={20}
                className={`relative z-10 shrink-0 ${
                  isNavActive
                    ? "text-[#cebdff]"
                    : isNavDisabled
                      ? "text-[#cbc3d7]/35"
                      : "group-hover:text-[#cebdff] transition-colors"
                }`}
              />
              <span
                className={`relative z-10 font-sans tracking-widest text-sm font-bold whitespace-nowrap ${
                  compact ? "lg:hidden" : ""
                }`}
              >
                {item.label}
              </span>
              {isLockedByPractice && (
                <>
                  <Lock
                    size={13}
                    className={`relative z-10 ml-auto shrink-0 text-[#cbc3d7]/50 ${
                      compact ? "lg:hidden" : ""
                    }`}
                    aria-hidden="true"
                  />
                  {compact && (
                    <Lock
                      size={10}
                      className="hidden lg:block absolute top-1.5 right-1.5 z-10 text-[#cbc3d7]/50"
                      aria-hidden="true"
                    />
                  )}
                </>
              )}
            </motion.button>
          );
        })}
      </nav>
    </aside>
  );
};

export default Sidebar;
