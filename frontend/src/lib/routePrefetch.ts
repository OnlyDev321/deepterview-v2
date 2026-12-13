export const loadSignIn = () => import("../pages/SignIn");
export const loadOAuth2Success = () => import("../pages/OAuth2Success");
export const loadDashboard = () => import("../pages/Dashboard");
export const loadDashboardHome = () =>
  import("../layouts/DashboardLayout/DashboardLayout");
export const loadPractice = () =>
  import("../layouts/DashboardLayout/PracticeLayout");
export const loadProcessing = () =>
  import("../layouts/DashboardLayout/ProcessingLayout");
export const loadHistory = () =>
  import("../layouts/DashboardLayout/HistoryLayout");
export const loadMyInfo = () =>
  import("../layouts/DashboardLayout/MyinfoLayout");
export const loadAnalytics = () =>
  import("../layouts/DashboardLayout/AnalyticsLayout");
export const loadPublicReport = () => import("../pages/PublicReportPage");

const ROUTE_LOADERS: Record<string, () => Promise<unknown>> = {
  "/signin": loadSignIn,
  "/dashboard": loadDashboardHome,
  "/dashboard/practice": loadPractice,
  "/dashboard/practice/processing": loadProcessing,
  "/dashboard/history": loadHistory,
  "/dashboard/myinfo": loadMyInfo,
};

const prefetched = new Set<string>();

function runPrefetch(key: string, loader: () => Promise<unknown>): void {
  if (prefetched.has(key)) return;
  prefetched.add(key);
  void loader().catch(() => {
    prefetched.delete(key);
  });
}

export function prefetchRoute(path: string): void {
  const cleanPath = path.split("?")[0].split("#")[0];
  const exact = ROUTE_LOADERS[cleanPath];
  if (exact) {
    runPrefetch(cleanPath, exact);
    return;
  }
  if (/^\/dashboard\/history\/\d+\/analytics$/.test(cleanPath)) {
    runPrefetch("/dashboard/history/:sessionId/analytics", loadAnalytics);
  }
}

export function prefetchDashboardIdle(): () => void {
  const warm = () => {
    prefetchRoute("/dashboard/history");
    prefetchRoute("/dashboard/myinfo");
    runPrefetch("/dashboard/history/:sessionId/analytics", loadAnalytics);
  };

  if (typeof window === "undefined") return () => {};

  const win = window as Window & {
    requestIdleCallback?: (
      callback: () => void,
      options?: { timeout: number },
    ) => number;
    cancelIdleCallback?: (handle: number) => void;
  };

  if (typeof win.requestIdleCallback === "function") {
    const id = win.requestIdleCallback(warm, { timeout: 1500 });
    return () => {
      win.cancelIdleCallback?.(id);
    };
  }

  const timer = window.setTimeout(warm, 600);
  return () => window.clearTimeout(timer);
}
