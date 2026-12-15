import { lazy, Suspense } from "react";
import { Routes, Route, BrowserRouter } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { MotionConfig } from "motion/react";
import { Analytics } from "@vercel/analytics/react";
import Landing from "./pages/Landing";
import ProtectedRoute from "./components/auth/ProtectedRoute";
import PublicRoute from "./components/auth/PublicRoute";
import ScrollToTop from "./components/ScrollToTop";
import {
  loadSignIn,
  loadOAuth2Success,
  loadDashboard,
  loadDashboardHome,
  loadPractice,
  loadProcessing,
  loadHistory,
  loadMyInfo,
  loadAnalytics,
  loadPublicReport,
} from "./lib/routePrefetch";

import { useDocumentTitle } from "./hooks/useDocumentTitle";

const SignIn = lazy(loadSignIn);
const OAuth2Success = lazy(loadOAuth2Success);
const DashboardLayout = lazy(loadDashboardHome);
const Dashboard = lazy(loadDashboard);
const PracticeLayout = lazy(loadPractice);
const ProcessingLayout = lazy(loadProcessing);
const HistoryLayout = lazy(loadHistory);
const MyinfoLayout = lazy(loadMyInfo);
const AnalyticsLayout = lazy(loadAnalytics);
const PublicReportPage = lazy(loadPublicReport);

function AppContent() {
  const { t } = useTranslation();
  useDocumentTitle();

  return (
    <>
      <a className="skip-link" href="#main-content">
        {t("common.skip_to_content")}
      </a>
      <Routes>
        {/* Public Routes - Anyone can access */}
        <Route path="/" element={<Landing />} />
        <Route path="/oauth2/success" element={<OAuth2Success />} />
        <Route path="/report/:shareToken" element={<PublicReportPage />} />

        {/* Auth Routes - Only for non-logged in users */}
        <Route element={<PublicRoute />}>
          <Route path="/signin" element={<SignIn />} />
        </Route>

        {/* Protected Routes - Only for logged-in users */}
        <Route element={<ProtectedRoute />}>
          <Route path="/dashboard" element={<Dashboard />}>
            <Route index element={<DashboardLayout />} />
            <Route path="practice" element={<PracticeLayout />} />
            <Route path="practice/processing" element={<ProcessingLayout />} />
            <Route path="history" element={<HistoryLayout />} />
            <Route
              path="history/:sessionId/analytics"
              element={<AnalyticsLayout />}
            />
            <Route path="myinfo" element={<MyinfoLayout />} />
          </Route>
        </Route>
      </Routes>
    </>
  );
}

function AppFallback() {
  const { t } = useTranslation();
  return (
    <div
      role="status"
      aria-label={t("common.loading")}
      className="min-h-screen flex items-center justify-center bg-[#05070a] text-white"
    >
      <div
        aria-hidden="true"
        className="size-8 animate-spin rounded-full border-2 border-[#cebdff]/30 border-t-[#cebdff]"
      />
      <span className="sr-only">{t("common.loading")}</span>
    </div>
  );
}

function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <ScrollToTop />
        <Suspense fallback={<AppFallback />}>
          <AppContent />
        </Suspense>
        <Analytics
          beforeSend={(event) =>
            event.url.includes("/oauth2/success") ? null : event
          }
        />
      </BrowserRouter>
    </MotionConfig>
  );
}

export default App;
