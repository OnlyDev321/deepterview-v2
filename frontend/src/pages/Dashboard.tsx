import { Suspense, useEffect, useState, type ReactNode } from "react";
import { Outlet } from "react-router-dom";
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

  useEffect(() => prefetchDashboardIdle(), []);

  return (
    <motion.div
      className="min-h-screen bg-[#05070a] text-white"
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
        className="lg:ml-64 ml-0 flex flex-col min-h-screen"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.22 }}
      >
        {/* Sidebar (Left Navigation) */}
        <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

        {/* Right Main Content Area */}
        <div className="mt-4 px-4 sm:px-6 md:px-12 max-w-7xl w-full mx-auto flex-1 min-h-[calc(100vh-12rem)]">
          <Suspense fallback={<DashboardContentFallback />}>
            {children ?? <Outlet />}
          </Suspense>
        </div>
        <Footer />
      </motion.main>
    </motion.div>
  );
};

export default Dashboard;
