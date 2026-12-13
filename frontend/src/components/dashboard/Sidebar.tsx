import { useTranslation } from "react-i18next";
import { Home, BrainCircuit, History, User } from "lucide-react";
import { motion } from "motion/react";
import { useLocation, useNavigate } from "react-router-dom";
import { prefetchRoute } from "../../lib/routePrefetch";
import { prefetchDefaultSessions } from "../../lib/dashboardCache";

type SidebarProps = {
  isOpen?: boolean;
  onClose?: () => void;
};

const Sidebar = ({ isOpen = false, onClose }: SidebarProps) => {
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

  function handleClickSidebarNav(link: string) {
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
    <aside className={`h-screen w-64 fixed left-0 top-0 z-40 flex flex-col py-8 px-4 bg-[#111316] lg:bg-gradient-to-r lg:from-[#191c1f] lg:to-transparent border-r border-[#494454]/10 transition-transform duration-300 lg:translate-x-0 ${
      isOpen ? "translate-x-0" : "-translate-x-full"
    }`}>
      <div className="mb-6 px-2">
        <h1 className="text-xl font-black text-[#cebdff] tracking-tighter">
          Deepterview
        </h1>
        <p className="font-sans text-sm text-[#cbc3d7]/40 mt-6">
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
          const isNavDisabled =
            item.link === "/dashboard/practice" &&
            !hasActiveSession &&
            !isInPracticeRoom;

          return (
            <motion.button
              key={item.link}
              type="button"
              aria-current={isNavActive ? "page" : undefined}
              onMouseEnter={() => handlePrefetch(item.link, isNavDisabled)}
              onFocus={() => handlePrefetch(item.link, isNavDisabled)}
              onClick={() => {
                if (isNavDisabled) return;
                if (location.pathname === item.link) {
                  window.scrollTo({ top: 0, behavior: "smooth" });
                  onClose?.();
                  return;
                }
                if (handleClickSidebarNav(item.link)) {
                  onClose?.();
                }
              }}
              whileHover={isNavDisabled ? undefined : { x: 4 }}
              className={`relative overflow-hidden flex items-center gap-3 px-4 py-3 rounded-xl transition-colors duration-300 group w-full ${
                isNavActive
                  ? isNavDisabled
                    ? "text-[#cebdff] cursor-default"
                    : "text-[#cebdff] cursor-pointer"
                  : isNavDisabled
                    ? "opacity-30 cursor-not-allowed text-[#cbc3d7]/30"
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
                className={`relative z-10 ${
                  isNavActive
                    ? "text-[#cebdff]"
                    : isNavDisabled
                      ? "text-[#cbc3d7]/30"
                      : "group-hover:text-[#cebdff] transition-colors"
                }`}
              />
              <span className="relative z-10 font-sans tracking-widest text-sm font-bold">
                {item.label}
              </span>
            </motion.button>
          );
        })}
      </nav>
    </aside>
  );
};

export default Sidebar;
