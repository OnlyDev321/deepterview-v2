import { Suspense, useEffect, useState, type ReactNode } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { motion } from "motion/react";
import Header from "../components/Header";
import Sidebar from "../components/dashboard/Sidebar";
import Footer from "../components/Footer";
import { prefetchDashboardIdle } from "../lib/routePrefetch";

type DashboardLayoutProps = {
  children?: ReactNode;
};

const DashboardContentFallback = () => {
  const { t } = useTranslation();
  return (
    <div
      role="status"
      aria-label={t("common.loading")}
      className="min-h-[50vh] flex items-center justify-center"
    >
      <div
        aria-hidden="true"
        className="size-7 animate-spin rounded-full border-2 border-[#cebdff]/30 border-t-[#cebdff]"
      />
      <span className="sr-only">{t("common.loading")}</span>
    </div>
  );
};

const Dashboard = ({ children }: DashboardLayoutProps) => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const location = useLocation();
  const isPracticeRoom = location.pathname === "/dashboard/practice";
  const isPracticeFlow =
    isPracticeRoom || location.pathname === "/dashboard/practice/processing";

  useEffect(() => {
    if (isPracticeFlow) return;
    return prefetchDashboardIdle();
  }, [isPracticeFlow]);

  return (
    <motion.div
      className={
        isPracticeRoom
          ? "min-h-dvh lg:h-dvh lg:overflow-hidden bg-[#05070a] text-white flex flex-col"
          : "min-h-screen bg-[#05070a] text-white"
      }
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.22, ease: "easeOut" }}
    >
      <Header
        onToggleSidebar={() => setIsSidebarOpen((prev) => !prev)}
      />

      {/* Sidebar Backdrop Overlay for Mobile */}
      {isSidebarOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-30 lg:hidden"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      <motion.main
        id="main-content"
        tabIndex={-1}
        className={
          isPracticeRoom
            ? "lg:ml-20 ml-0 flex flex-col flex-1 lg:min-h-0 lg:overflow-hidden transition-[margin] duration-300"
            : "lg:ml-64 ml-0 flex flex-col min-h-[calc(100vh-4rem)] transition-[margin] duration-300"
        }
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.22 }}
      >
        {/* Sidebar (Left Navigation) */}
        <Sidebar
          isOpen={isSidebarOpen}
          compact={isPracticeRoom}
          onClose={() => setIsSidebarOpen(false)}
        />

        {/* Right Main Content Area */}
        <div
          className={
            isPracticeRoom
              ? "px-3 sm:px-5 lg:px-6 py-3 lg:py-3.5 max-w-[1600px] w-full mx-auto flex-1 lg:min-h-0 lg:h-full lg:overflow-hidden"
              : "mt-4 px-4 sm:px-6 md:px-12 max-w-7xl w-full mx-auto flex-1 min-h-[calc(100vh-12rem)]"
          }
        >
          <Suspense fallback={<DashboardContentFallback />}>
            {children ?? <Outlet />}
          </Suspense>
        </div>
        {!isPracticeFlow && <Footer />}
      </motion.main>
    </motion.div>
  );
};

export default Dashboard;
