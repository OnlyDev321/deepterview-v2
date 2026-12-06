import { useTranslation } from "react-i18next";
import { Home, BrainCircuit, History, User } from "lucide-react";
import { motion } from "motion/react";
import { useLocation, useNavigate } from "react-router-dom";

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
          const isNavActive = location.pathname === item.link;
          const isInPracticeRoom = location.pathname === "/dashboard/practice";
          const hasActiveSession = !!sessionStorage.getItem("activeSessionId");
          const isNavDisabled =
            item.link === "/dashboard/practice" &&
            !hasActiveSession &&
            !isInPracticeRoom;

          return (
            <motion.button
              key={item.label}
              onClick={() => {
                if (isNavDisabled) return;
                if (handleClickSidebarNav(item.link)) {
                  onClose?.();
                }
              }}
              whileHover={isNavDisabled ? {} : { x: 4 }}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-300 group w-full ${
                isNavDisabled
                  ? "opacity-30 cursor-not-allowed text-[#cbc3d7]/30"
                  : isNavActive
                  ? "text-[#cebdff] bg-[#cebdff]/10 border-r-2 border-[#cebdff] cursor-pointer"
                  : "text-[#cbc3d7]/70 hover:bg-[#323539]/30 cursor-pointer"
              }`}
            >
              <item.icon
                size={20}
                className={
                  isNavActive
                    ? "text-[#cebdff]"
                    : isNavDisabled
                    ? "text-[#cbc3d7]/30"
                    : "group-hover:text-[#cebdff] transition-colors"
                }
              />
              <span className="font-sans tracking-widest text-sm font-bold">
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
