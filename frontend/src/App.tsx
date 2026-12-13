import { lazy, Suspense } from "react";
import { Routes, Route, BrowserRouter } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Landing from "./pages/Landing";
import ProtectedRoute from "./components/auth/ProtectedRoute";
import PublicRoute from "./components/auth/PublicRoute";

import { useDocumentTitle } from "./hooks/useDocumentTitle";

const SignIn = lazy(() => import("./pages/SignIn"));
const OAuth2Success = lazy(() => import("./pages/OAuth2Success"));
const DashboardLayout = lazy(() => import("./layouts/DashboardLayout/DashboardLayout"));
const Dashboard = lazy(() => import("./pages/Dashboard"));
const PracticeLayout = lazy(() => import("./layouts/DashboardLayout/PracticeLayout"));
const ProcessingLayout = lazy(() => import("./layouts/DashboardLayout/ProcessingLayout"));
const HistoryLayout = lazy(() => import("./layouts/DashboardLayout/HistoryLayout"));
const MyinfoLayout = lazy(() => import("./layouts/DashboardLayout/MyinfoLayout"));
const AnalyticsLayout = lazy(() => import("./layouts/DashboardLayout/AnalyticsLayout"));
const PublicReportPage = lazy(() => import("./pages/PublicReportPage"));

function AppContent() {
  useDocumentTitle();

  return (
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
    <BrowserRouter>
      <Suspense fallback={<AppFallback />}>
        <AppContent />
      </Suspense>
    </BrowserRouter>
  );
}

export default App;
