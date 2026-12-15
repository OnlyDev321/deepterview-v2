import { useEffect, useState, useCallback, useContext, useRef } from "react";
import { useTranslation } from "react-i18next";
import { motion } from "motion/react";
import {
  Sparkles,
  AlertCircle,
  RefreshCw,
  FileText,
  Loader,
} from "lucide-react";
import { useNavigate, useLocation, useSearchParams } from "react-router-dom";

import SessionList from "../../components/dashboard/history/SessionList";
import SessionDetailHeader from "../../components/dashboard/history/SessionDetailHeader";
import LocalVideoPlayerCard from "../../components/dashboard/history/LocalVideoPlayerCard";
import InterviewTimeline from "../../components/dashboard/history/InterviewTimeline";
import ShareModal from "../../components/dashboard/history/ShareModal";
import JobCategoryFilter from "../../components/dashboard/history/JobCategoryFilter";
import DateFilter from "../../components/dashboard/history/DateFilter";

import { sessionService } from "../../services/sessionService";
import { AuthContext } from "../../services/AuthContext";
import { jobCategoryService } from "../../services/jobCategoryService";
import {
  runSessionAnalysisPipeline,
  type PipelineProgress,
} from "../../lib/sessionAnalysisPipeline";
import { deleteSessionVideo } from "../../lib/localVideoStore";
import {
  EASE_OUT_EXPO,
  pageHeaderMotion,
  pageSectionMotion,
} from "../../lib/motion";
import {
  getCachedSessions,
  fetchSessionsCached,
  getCachedSessionView,
  isSessionViewFresh,
  fetchSessionViewCached,
  invalidateSessionList,
  invalidateSessionDetail,
  removeCachedSession,
  updateCachedSessionItem,
  updateCachedSessionShare,
} from "../../lib/dashboardCache";
import { prefetchRoute } from "../../lib/routePrefetch";
import type {
  SessionListItem,
  SessionDetail,
  SessionReport,
  SessionStatus,
  JobCategory,
} from "../../types";
import type { InterviewSession, QAPair } from "../../types/types";

const STORAGE_KEY = "historyFilters";

function loadFilter(key: string, fallback: string): string {
  try {
    return sessionStorage.getItem(`${STORAGE_KEY}.${key}`) || fallback;
  } catch {
    return fallback;
  }
}

function saveFilter(key: string, val: string): void {
  try {
    sessionStorage.setItem(`${STORAGE_KEY}.${key}`, val);
  } catch {
    /* noop */
  }
}

function parseDays(v: string): number {
  const n = parseInt(v, 10);
  return isNaN(n) ? 0 : n;
}

function parseCategory(v: string): number | null {
  const n = parseInt(v, 10);
  return isNaN(n) ? null : n;
}

const SessionDetailSkeleton = ({ ariaLabel }: { ariaLabel?: string }) => (
  <div
    role={ariaLabel ? "status" : undefined}
    aria-label={ariaLabel}
    className="min-h-[540px] space-y-8"
  >
    {ariaLabel && <span className="sr-only">{ariaLabel}</span>}

    {/* Skeleton SessionDetailHeader */}
    <div className="bg-[#191c1f]/70 border border-white/5 rounded-3xl sm:rounded-3xl p-6 sm:p-8 animate-pulse">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="flex items-start sm:items-center gap-5 sm:gap-6 flex-1 min-w-0">
          <div className="size-20 sm:size-24 rounded-full bg-white/5 shrink-0" />
          <div className="flex-1 min-w-0 space-y-3">
            <div className="h-6 sm:h-7 w-2/3 max-w-xs rounded-lg bg-white/10" />
            <div className="h-4 w-44 rounded-md bg-white/5" />
            <div className="flex items-center gap-3 pt-1">
              <div className="h-7 w-24 rounded-full bg-white/5" />
              <div className="h-7 w-28 rounded-full bg-white/5" />
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <div className="h-10 w-28 rounded-full bg-white/5" />
          <div className="h-10 w-36 rounded-full bg-[#cebdff]/10" />
          <div className="h-10 w-10 rounded-full bg-white/5" />
        </div>
      </div>
    </div>

    {/* Skeleton 2x2 Summary Grid */}
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      <div className="col-span-1 md:col-span-2 bg-[#191c1f]/70 border border-white/5 rounded-3xl p-8 space-y-3 animate-pulse">
        <div className="h-4 w-40 rounded-md bg-[#cebdff]/15" />
        <div className="h-3.5 w-full rounded bg-white/5" />
        <div className="h-3.5 w-5/6 rounded bg-white/5" />
      </div>
      <div className="bg-[#191c1f]/70 border border-white/5 rounded-3xl p-6 space-y-3 animate-pulse">
        <div className="h-4 w-28 rounded-md bg-white/10" />
        <div className="h-3.5 w-full rounded bg-white/5" />
        <div className="h-3.5 w-4/5 rounded bg-white/5" />
      </div>
      <div className="bg-[#191c1f]/70 border border-white/5 rounded-3xl p-6 space-y-3 animate-pulse">
        <div className="h-4 w-28 rounded-md bg-white/10" />
        <div className="h-3.5 w-full rounded bg-white/5" />
        <div className="h-3.5 w-3/4 rounded bg-white/5" />
      </div>
      <div className="col-span-1 md:col-span-2 bg-[#191c1f]/70 border border-white/5 rounded-3xl p-6 space-y-3 animate-pulse">
        <div className="h-4 w-36 rounded-md bg-white/10" />
        <div className="h-3.5 w-full rounded bg-white/5" />
        <div className="h-3.5 w-2/3 rounded bg-white/5" />
      </div>
    </div>

    {/* Skeleton Timeline Card */}
    <div className="relative pl-8 sm:pl-12 py-4">
      <div className="absolute left-4 sm:left-6 top-0 bottom-0 w-px bg-white/5" />
      <div className="bg-[#191c1f]/70 border border-white/5 rounded-3xl p-8 space-y-6 animate-pulse">
        <div className="flex items-center justify-between gap-4">
          <div className="flex gap-2">
            <div className="h-6 w-24 rounded-full bg-white/5" />
            <div className="h-6 w-20 rounded-full bg-white/5" />
          </div>
          <div className="h-4 w-28 rounded bg-white/5" />
        </div>
        <div className="flex gap-4">
          <div className="size-10 rounded-full bg-white/5 shrink-0" />
          <div className="flex-1 space-y-2 pt-1">
            <div className="h-4 w-11/12 rounded bg-white/10" />
            <div className="h-4 w-2/3 rounded bg-white/5" />
          </div>
        </div>
        <div className="flex gap-4">
          <div className="size-10 rounded-full bg-white/5 shrink-0" />
          <div className="flex-1 space-y-2 pt-1">
            <div className="h-3.5 w-full rounded bg-white/5" />
            <div className="h-3.5 w-5/6 rounded bg-white/5" />
          </div>
        </div>
      </div>
    </div>
  </div>
);

const HistoryPageSkeleton = ({ loadingLabel }: { loadingLabel: string }) => (
  <div
    role="status"
    aria-label={loadingLabel}
    className="flex flex-col xl:flex-row gap-10"
  >
    <span className="sr-only">{loadingLabel}</span>

    {/* Left Column: 4 rounded-3xl skeleton session cards */}
    <div className="w-full xl:w-80 shrink-0 flex flex-col gap-3 pb-6 xl:pb-2 xl:pr-4 border-b xl:border-b-0 xl:border-r border-[#494454]/10">
      <div className="px-2 mb-2">
        <div className="h-3 w-28 rounded bg-white/5 animate-pulse" />
      </div>
      {[0, 1, 2, 3].map((idx) => (
        <div
          key={idx}
          className="p-5 rounded-3xl bg-[#191c1f]/70 border border-white/5 space-y-2.5 animate-pulse"
        >
          <div className="h-2.5 w-16 rounded bg-[#cebdff]/15" />
          <div className="h-4 w-4/5 rounded bg-white/10" />
          <div className="flex items-center gap-2 pt-1">
            <div className="h-3 w-20 rounded bg-white/5" />
            <div className="h-3 w-12 rounded bg-white/5" />
          </div>
        </div>
      ))}
    </div>

    {/* Right Column: layout-matched detail skeleton */}
    <div className="flex-1 min-w-0">
      <SessionDetailSkeleton />
    </div>
  </div>
);

const HistoryLayout = () => {
  const { t, i18n } = useTranslation();
  const { user } = useContext(AuthContext);
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const focusSessionId = (location.state as { focusSessionId?: number } | null)
    ?.focusSessionId;
  const reportReadyNotice = (location.state as { reportReady?: boolean } | null)
    ?.reportReady;

  const normalizedLang = (i18n.resolvedLanguage || i18n.language || "ko").split("-")[0];
  const dateLocale =
    normalizedLang === "ko" ? "ko-KR" : normalizedLang === "vi" ? "vi-VN" : "en-US";

  // Filters: sessionStorage persists across navigation (not across tabs)
  const [daysParam, setDaysParamState] = useState(() => {
    const url = searchParams.get("days");
    if (url) return url;
    const saved = loadFilter("days", "all");
    return saved === "null" ? "all" : saved;
  });
  const [categoryParam, setCategoryParamState] = useState(() => {
    const url = searchParams.get("category");
    if (url) return url;
    const saved = loadFilter("category", "all");
    return saved === "null" ? "all" : saved;
  });

  const selectedDays =
    daysParam === "all" || daysParam === "null" ? null : parseDays(daysParam);
  const selectedJobCategoryId =
    categoryParam === "all" || categoryParam === "null"
      ? null
      : parseCategory(categoryParam);

  const [sessions, setSessions] = useState<SessionListItem[]>(
    () => getCachedSessions(selectedDays, selectedJobCategoryId) ?? [],
  );
  const [selectedSessionId, setSelectedSessionId] = useState<number | null>(() => {
    if (focusSessionId != null) return focusSessionId;
    return getCachedSessions(selectedDays, selectedJobCategoryId)?.[0]?.sessionId ?? null;
  });
  const [sessionDetail, setSessionDetail] = useState<SessionDetail | null>(() => {
    const targetId =
      focusSessionId ??
      getCachedSessions(selectedDays, selectedJobCategoryId)?.[0]?.sessionId ??
      null;
    const cachedView = getCachedSessionView(targetId, normalizedLang);
    return cachedView && cachedView.detail.sessionId === targetId
      ? cachedView.detail
      : null;
  });
  const [sessionReport, setSessionReport] = useState<SessionReport | null>(() => {
    const targetId =
      focusSessionId ??
      getCachedSessions(selectedDays, selectedJobCategoryId)?.[0]?.sessionId ??
      null;
    const cachedView = getCachedSessionView(targetId, normalizedLang);
    return cachedView &&
      cachedView.detail.sessionId === targetId &&
      (!cachedView.report || cachedView.report.sessionId === targetId)
      ? cachedView.report
      : null;
  });
  const [isLoadingList, setIsLoadingList] = useState(
    () => getCachedSessions(selectedDays, selectedJobCategoryId) === null,
  );
  const [isRefreshingList, setIsRefreshingList] = useState(false);
  const [isLoadingDetail, setIsLoadingDetail] = useState(() => {
    const targetId =
      focusSessionId ??
      getCachedSessions(selectedDays, selectedJobCategoryId)?.[0]?.sessionId ??
      null;
    if (!targetId) return false;
    const cachedView = getCachedSessionView(targetId, normalizedLang);
    return !(cachedView && cachedView.detail.sessionId === targetId);
  });
  const [creatingId, setCreatingId] = useState<number | null>(null);
  const [reportProgress, setReportProgress] = useState<{
    sessionId: number;
    progress: PipelineProgress;
  } | null>(null);
  const [reportError, setReportError] = useState<{
    sessionId: number;
    message: string;
  } | null>(null);
  const [failedId, setFailedId] = useState<number | null>(null);
  const [listRevision, setListRevision] = useState(0);
  const [detailRevision, setDetailRevision] = useState(0);
  const [confirmDeleteForSession, setConfirmDeleteForSession] = useState<
    number | null
  >(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const cancelled = useRef(false);
  const sharing = useRef(false);
  const selectedSessionIdRef = useRef<number | null>(selectedSessionId);
  const pendingFocusSessionIdRef = useRef<number | null>(focusSessionId ?? null);
  const lastListRevisionRef = useRef(0);
  const lastDetailRevisionRef = useRef(0);
  const [error, setError] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(
    reportReadyNotice ? t("history.ai_report_ready") : null,
  );
  const [showShareModal, setShowShareModal] = useState(false);
  const [shareState, setShareState] = useState<{
    sessionId: number;
    shareToken: string;
    shareEnabled: boolean;
  } | null>(null);
  const [jobCategories, setJobCategories] = useState<JobCategory[]>([]);

  const updateFilter = useCallback(
    (key: string, val: string) => {
      const params = new URLSearchParams(searchParams);
      params.set(key, val);
      setSearchParams(params, { replace: true });
      saveFilter(key, val);
    },
    [searchParams, setSearchParams],
  );

  const setDaysFilter = useCallback(
    (days: number | null) => {
      const val = days == null ? "all" : String(days);
      setDaysParamState(val);
      updateFilter("days", val);
    },
    [updateFilter],
  );

  const setCategoryFilter = useCallback(
    (categoryId: number | null) => {
      const val = categoryId == null ? "all" : String(categoryId);
      setCategoryParamState(val);
      updateFilter("category", val);
    },
    [updateFilter],
  );

  useEffect(() => {
    selectedSessionIdRef.current = selectedSessionId;
  }, [selectedSessionId]);

  useEffect(() => {
    if (focusSessionId == null && !reportReadyNotice) return;
    if (focusSessionId != null) {
      pendingFocusSessionIdRef.current = focusSessionId;
      setSelectedSessionId(focusSessionId);
    }
    if (reportReadyNotice) {
      setSuccessBanner(t("history.ai_report_ready"));
    }
    navigate(location.pathname + location.search, {
      replace: true,
      state: null,
    });
  }, [
    focusSessionId,
    reportReadyNotice,
    location.pathname,
    location.search,
    navigate,
    t,
  ]);

  useEffect(() => {
    if (confirmDeleteForSession === null || deletingId !== null) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setConfirmDeleteForSession(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [confirmDeleteForSession, deletingId]);

  useEffect(() => {
    cancelled.current = false;
    return () => {
      cancelled.current = true;
    };
  }, []);

  useEffect(() => {
    let ignore = false;
    const isForcedRefresh = listRevision !== lastListRevisionRef.current;
    lastListRevisionRef.current = listRevision;
    const cached = isForcedRefresh
      ? null
      : getCachedSessions(selectedDays, selectedJobCategoryId);

    async function loadSessions() {
      try {
        if (cached) {
          setSessions(cached);
          setSelectedSessionId((prev) => {
            if (pendingFocusSessionIdRef.current != null) {
              return pendingFocusSessionIdRef.current;
            }
            return cached.some((s) => s.sessionId === prev)
              ? prev
              : cached[0]?.sessionId ?? null;
          });
          setIsLoadingList(false);
          setIsRefreshingList(true);
          setError(null);
        } else {
          setIsLoadingList(true);
          setIsRefreshingList(false);
          setError(null);
        }

        const content = await fetchSessionsCached(
          selectedDays,
          selectedJobCategoryId,
          {
            force:
              isForcedRefresh || pendingFocusSessionIdRef.current != null,
          },
        );
        if (ignore) return;
        setSessions(content);
        setSelectedSessionId((prev) => {
          const pendingFocus = pendingFocusSessionIdRef.current;
          if (pendingFocus != null) {
            pendingFocusSessionIdRef.current = null;
            if (content.some((s) => s.sessionId === pendingFocus)) {
              return pendingFocus;
            }
          }
          return content.some((s) => s.sessionId === prev)
            ? prev
            : content[0]?.sessionId ?? null;
        });
      } catch {
        if (!ignore && !cached) setError(t("history.load_error"));
      } finally {
        if (!ignore) {
          setIsLoadingList(false);
          setIsRefreshingList(false);
        }
      }
    }
    void loadSessions();
    return () => {
      ignore = true;
    };
  }, [selectedJobCategoryId, selectedDays, listRevision, t]);

  const status = sessions.find((s) => s.sessionId === selectedSessionId)?.status;
  useEffect(() => {
    if (!selectedSessionId || !status) return;
    let ignore = false;
    const isForcedRefresh = detailRevision !== lastDetailRevisionRef.current;
    lastDetailRevisionRef.current = detailRevision;
    const cached = isForcedRefresh
      ? null
      : getCachedSessionView(selectedSessionId, normalizedLang);
    const validCached =
      cached &&
      cached.detail.sessionId === selectedSessionId &&
      (!cached.report || cached.report.sessionId === selectedSessionId)
        ? cached
        : null;

    async function loadDetail(id: number, sessionStatus: SessionStatus) {
      try {
        setFailedId(null);
        setShowShareModal(false);
        if (validCached) {
          setSessionDetail(validCached.detail);
          setSessionReport(validCached.report);
          setIsLoadingDetail(false);
          if (!isForcedRefresh && isSessionViewFresh(id, normalizedLang)) {
            return;
          }
        } else {
          setIsLoadingDetail(true);
        }

        const { detail, report } = await fetchSessionViewCached(
          id,
          normalizedLang,
          sessionStatus,
          { force: isForcedRefresh },
        );
        if (ignore) return;
        if (detail.sessionId !== id || (report && report.sessionId !== id)) {
          throw new Error("Session mismatch");
        }
        setSessionDetail(detail);
        setSessionReport(report);
      } catch {
        if (!ignore && !validCached) setFailedId(id);
      } finally {
        if (!ignore) setIsLoadingDetail(false);
      }
    }
    void loadDetail(selectedSessionId, status);
    return () => {
      ignore = true;
    };
  }, [selectedSessionId, normalizedLang, detailRevision, status]);

  useEffect(() => {
    let isCancelled = false;
    void jobCategoryService
      .getJobCategories(normalizedLang)
      .then((data) => {
        if (!isCancelled) setJobCategories(data);
      })
      .catch(console.error);
    return () => {
      isCancelled = true;
    };
  }, [normalizedLang]);

  const handleSelectSession = useCallback(
    (id: string) => {
      const nextId = Number(id);
      pendingFocusSessionIdRef.current = null;
      setSelectedSessionId(nextId);
      setFailedId(null);
      setShowShareModal(false);
      setConfirmDeleteForSession(null);
      setDeleteError(null);

      const cachedView = getCachedSessionView(nextId, normalizedLang);
      if (
        cachedView &&
        cachedView.detail.sessionId === nextId &&
        (!cachedView.report || cachedView.report.sessionId === nextId)
      ) {
        setSessionDetail(cachedView.detail);
        setSessionReport(cachedView.report);
        setIsLoadingDetail(false);
      } else {
        setIsLoadingDetail(true);
      }

      if (typeof window !== "undefined" && window.scrollY > 180) {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    },
    [normalizedLang],
  );

  const syncSessionDetailSilently = useCallback(
    async (id: number) => {
      try {
        const fresh = await fetchSessionViewCached(
          id,
          normalizedLang,
          "COMPLETED",
          { force: true },
        );
        if (cancelled.current || selectedSessionIdRef.current !== id) return;
        if (fresh.detail.sessionId === id) {
          setSessionDetail(fresh.detail);
          if (fresh.report && fresh.report.sessionId === id) {
            setSessionReport(fresh.report);
          }
        }
      } catch {
        /* keep current rendered detail intact on transient background sync failure */
      }
    },
    [normalizedLang],
  );

  const handleCreateReport = async () => {
    const targetSessionId = selectedSessionId;
    if (
      !targetSessionId ||
      creatingId ||
      sessionDetail?.sessionId !== targetSessionId
    ) {
      return;
    }
    setCreatingId(targetSessionId);
    setReportError((prev) =>
      prev?.sessionId === targetSessionId ? null : prev,
    );
    setReportProgress(null);
    try {
      const result = await runSessionAnalysisPipeline(targetSessionId, {
        cancelledRef: cancelled,
        regenerate: true,
        onProgress: (progress) => {
          if (cancelled.current) return;
          setReportProgress({ sessionId: targetSessionId, progress });
        },
      });
      if (cancelled.current) return;

      if (result.report) {
        const createdReport = result.report;
        updateCachedSessionItem(targetSessionId, (item) => ({
          ...item,
          overallScore: createdReport.overallScore ?? item.overallScore,
          grade: createdReport.grade ?? item.grade,
        }));
        setSessions((prev) =>
          prev.map((item) =>
            item.sessionId === targetSessionId
              ? {
                  ...item,
                  overallScore: createdReport.overallScore ?? item.overallScore,
                  grade: createdReport.grade ?? item.grade,
                }
              : item,
          ),
        );
      }

      invalidateSessionDetail(targetSessionId);

      const stillViewingTarget =
        selectedSessionIdRef.current === targetSessionId;
      if (result.report) {
        setReportError((prev) =>
          prev?.sessionId === targetSessionId ? null : prev,
        );
        if (stillViewingTarget) {
          setSessionReport(result.report);
          setSuccessBanner(t("history.ai_report_ready"));
          void syncSessionDetailSilently(targetSessionId);
        }
      } else if (!result.success) {
        setReportError({
          sessionId: targetSessionId,
          message: result.message ?? t("history.error_report"),
        });
        if (stillViewingTarget) {
          void syncSessionDetailSilently(targetSessionId);
        }
      } else if (stillViewingTarget) {
        void syncSessionDetailSilently(targetSessionId);
      }
    } finally {
      setCreatingId((prev) => (prev === targetSessionId ? null : prev));
      setReportProgress((prev) =>
        prev?.sessionId === targetSessionId ? null : prev,
      );
    }
  };

  const activeReportProgress =
    reportProgress && reportProgress.sessionId === selectedSessionId
      ? reportProgress.progress
      : null;
  const activeReportError =
    reportError && reportError.sessionId === selectedSessionId
      ? reportError
      : null;

  const activeReport =
    sessionReport && sessionReport.sessionId === selectedSessionId
      ? sessionReport
      : null;

  // Convert real API response to InterviewSession mock shape for components
  const formatSessionsForList = (): InterviewSession[] => {
    return sessions.map((s) => ({
      id: String(s.sessionId),
      company: t("common.company_name"),
      role: s.jobTitle,
      date: new Date(s.createdAt).toLocaleDateString(dateLocale, {
        year: "numeric",
        month: "long",
        day: "numeric",
      }),
      duration: (() => {
        const startTime = s.startedAt || s.createdAt;
        if (!s.endedAt || !startTime) return t("history.duration_zero");
        const diffMs = Math.max(
          0,
          new Date(s.endedAt).getTime() - new Date(startTime).getTime(),
        );
        const totalSeconds = Math.floor(diffMs / 1000);
        const minutes = Math.floor(totalSeconds / 60);
        const seconds = totalSeconds % 60;
        return t("history.duration_format", { minutes, seconds });
      })(),
      score: s.overallScore != null ? Math.round(s.overallScore) : 0,
      questionCount: 0,
      qaPairs: [],
    }));
  };

  const buildMappedQAPairs = (): QAPair[] => {
    if (!sessionDetail) return [];
    return sessionDetail.questions.map((q) => ({
      id: String(q.id),
      question: q.content,
      answer: q.answerText || t("history.no_answer_text"),
      tags: [
        q.questionType === "TECHNICAL"
          ? t("history.tag_technical")
          : t("history.tag_behavioral"),
      ],
      answerId: q.analysisEligible === false ? undefined : q.answerId,
      aiInsight: q.analysisReady
        ? t("history.ai_feedback_done")
        : t("history.ai_feedback_none"),
      aiInsightType: q.analysisReady ? "positive" : "negative",
    }));
  };

  const getMappedSelectedSession = (): InterviewSession | null => {
    if (!sessionDetail || sessionDetail.sessionId !== selectedSessionId) return null;
    const mappedPairs = buildMappedQAPairs();

    return {
      id: String(sessionDetail.sessionId),
      company: t("common.company_name"),
      role: sessionDetail.jobTitle,
      date: sessionDetail.startedAt
        ? new Date(sessionDetail.startedAt).toLocaleDateString(dateLocale, {
            year: "numeric",
            month: "long",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          })
        : t("history.no_duration"),
      duration: (() => {
        if (!sessionDetail.startedAt || !sessionDetail.endedAt)
          return t("history.duration_zero");
        const diffMs = Math.max(
          0,
          new Date(sessionDetail.endedAt).getTime() -
            new Date(sessionDetail.startedAt).getTime(),
        );
        const totalSeconds = Math.floor(diffMs / 1000);
        const minutes = Math.floor(totalSeconds / 60);
        const seconds = totalSeconds % 60;
        return t("history.duration_format", { minutes, seconds });
      })(),
      score:
        activeReport?.overallScore != null
          ? Math.round(activeReport.overallScore)
          : 0,
      questionCount: sessionDetail.totalQuestions,
      interviewerStyle: sessionDetail.interviewerStyle,
      qaPairs: mappedPairs,
    };
  };

  // Navigations
  const handleNavigateToAnalysis = (answerId: number) => {
    if (!selectedSessionId) return;
    navigate(
      `/dashboard/history/${selectedSessionId}/analytics?answerId=${answerId}`,
    );
  };

  const handleViewReport = () => {
    if (selectedSessionId) {
      if (sessionDetail?.questions && sessionDetail.questions.length > 0) {
        // Find the first question with a valid answerId
        const firstAnswered = sessionDetail.questions.find(
          (q) => q.answerId && q.analysisEligible !== false,
        );
        if (firstAnswered && firstAnswered.answerId) {
          navigate(
            `/dashboard/history/${selectedSessionId}/analytics?answerId=${firstAnswered.answerId}`,
          );
        } else {
          // Navigate anyway so the user can see the questions in the sidebar
          navigate(`/dashboard/history/${selectedSessionId}/analytics`);
        }
      } else {
        // Navigate anyway if there are no questions loaded yet
        navigate(`/dashboard/history/${selectedSessionId}/analytics`);
      }
    }
  };

  const handleShareClick = () => {
    if (!sessionDetail || sessionDetail.sessionId !== selectedSessionId) return;
    setShareState({
      sessionId: sessionDetail.sessionId,
      shareToken: sessionDetail.shareToken || "",
      shareEnabled: sessionDetail.shareEnabled || false,
    });
    setShowShareModal(true);
  };

  const handleShareToggle = async () => {
    const targetSessionId = selectedSessionId;
    if (
      !targetSessionId ||
      shareState?.sessionId !== targetSessionId ||
      sharing.current
    ) {
      return;
    }
    sharing.current = true;
    try {
      const res = await sessionService.toggleShare(targetSessionId);
      updateCachedSessionShare(targetSessionId, res);
      setShareState((prev) =>
        prev?.sessionId === targetSessionId ? { ...prev, ...res } : prev,
      );
      setSessionDetail((prev) =>
        prev?.sessionId === targetSessionId ? { ...prev, ...res } : prev,
      );
    } catch (err) {
      console.error("Failed to toggle share:", err);
    } finally {
      sharing.current = false;
    }
  };

  const getNextSessionAfterDelete = useCallback(
    (targetId: number, currentSessions: SessionListItem[]) => {
      const idx = currentSessions.findIndex((s) => s.sessionId === targetId);
      if (idx === -1) return currentSessions[0] ?? null;
      return currentSessions[idx + 1] ?? currentSessions[idx - 1] ?? null;
    },
    [],
  );

  const handleRequestDeleteSession = useCallback(() => {
    const targetId = selectedSessionId;
    if (!targetId || deletingId !== null) return;
    setDeleteError(null);

    if (confirmDeleteForSession === targetId) {
      setConfirmDeleteForSession(null);
      return;
    }

    setConfirmDeleteForSession(targetId);

    // Quietly prefetch the adjacent session while user reviews the inline bar
    // so switching after delete happens in a single frame with zero skeletons.
    const neighbor = getNextSessionAfterDelete(targetId, sessions);
    if (neighbor && !isSessionViewFresh(neighbor.sessionId, normalizedLang)) {
      void fetchSessionViewCached(
        neighbor.sessionId,
        normalizedLang,
        neighbor.status,
      ).catch(() => {
        /* silent background prefetch */
      });
    }
  }, [
    confirmDeleteForSession,
    deletingId,
    getNextSessionAfterDelete,
    normalizedLang,
    selectedSessionId,
    sessions,
  ]);

  const handleCancelDeleteSession = useCallback(() => {
    if (deletingId !== null) return;
    setConfirmDeleteForSession(null);
  }, [deletingId]);

  const handleConfirmDeleteSession = async () => {
    const targetSessionId = selectedSessionId;
    if (
      !targetSessionId ||
      deletingId !== null ||
      sessionDetail?.sessionId !== targetSessionId
    ) {
      return;
    }

    const neighbor = getNextSessionAfterDelete(targetSessionId, sessions);
    setDeleteError(null);
    setDeletingId(targetSessionId);

    try {
      const cachedNeighbor = neighbor
        ? getCachedSessionView(neighbor.sessionId, normalizedLang)
        : null;
      const neighborViewPromise = neighbor
        ? cachedNeighbor && isSessionViewFresh(neighbor.sessionId, normalizedLang)
          ? Promise.resolve(cachedNeighbor)
          : fetchSessionViewCached(
              neighbor.sessionId,
              normalizedLang,
              neighbor.status,
            ).catch(() => null)
        : Promise.resolve(null);

      const [, neighborView] = await Promise.all([
        sessionService.deleteSession(targetSessionId),
        neighborViewPromise,
      ]);
      if (cancelled.current) return;

      void deleteSessionVideo(targetSessionId);
      removeCachedSession(targetSessionId);

      const remainingSessions = sessions.filter(
        (item) => item.sessionId !== targetSessionId,
      );
      const resolvedNext =
        neighbor &&
        remainingSessions.some((item) => item.sessionId === neighbor.sessionId)
          ? neighbor
          : remainingSessions[0] ?? null;
      const resolvedView =
        resolvedNext &&
        neighborView &&
        neighborView.detail.sessionId === resolvedNext.sessionId
          ? neighborView
          : resolvedNext
            ? getCachedSessionView(resolvedNext.sessionId, normalizedLang)
            : null;

      setConfirmDeleteForSession((prev) =>
        prev === targetSessionId ? null : prev,
      );
      setShowShareModal(false);
      setFailedId(null);
      setSessions((prev) =>
        prev.filter((item) => item.sessionId !== targetSessionId),
      );

      if (selectedSessionIdRef.current === targetSessionId) {
        if (resolvedNext) {
          setSelectedSessionId(resolvedNext.sessionId);
          if (
            resolvedView &&
            resolvedView.detail.sessionId === resolvedNext.sessionId &&
            (!resolvedView.report ||
              resolvedView.report.sessionId === resolvedNext.sessionId)
          ) {
            setSessionDetail(resolvedView.detail);
            setSessionReport(resolvedView.report);
            setIsLoadingDetail(false);
          } else {
            setSessionDetail(null);
            setSessionReport(null);
            setIsLoadingDetail(true);
          }
        } else {
          setSelectedSessionId(null);
          setSessionDetail(null);
          setSessionReport(null);
          setIsLoadingDetail(false);
        }
      }
    } catch (err) {
      console.error("Failed to delete session:", err);
      if (!cancelled.current) {
        setDeleteError(t("history.delete_failed"));
      }
    } finally {
      if (!cancelled.current) {
        setDeletingId((prev) => (prev === targetSessionId ? null : prev));
      }
    }
  };

  const selectedMappedSession = getMappedSelectedSession();

  return (
    <div className="flex flex-col pb-12">
      {/* Header */}
      <motion.div
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-5 mb-8 sm:mb-10"
        {...pageHeaderMotion}
      >
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs tracking-wide text-[#cebdff] font-semibold block">
              {t("history.report_title")}
            </span>
            {isRefreshingList && (
              <RefreshCw
                size={11}
                aria-hidden="true"
                className="text-[#cebdff]/60 animate-spin"
              />
            )}
          </div>
          <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight text-[#e1e2e7]">
            {t("history.title")}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <DateFilter value={selectedDays} onChange={setDaysFilter} />
          <JobCategoryFilter
            categories={jobCategories}
            selectedId={selectedJobCategoryId}
            onChange={setCategoryFilter}
          />
        </div>
      </motion.div>

      {successBanner && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
          className="mb-6 px-5 py-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-sm font-medium flex items-center justify-between"
        >
          <span>{successBanner}</span>
          <button
            type="button"
            onClick={() => setSuccessBanner(null)}
          className="text-xs tracking-wide opacity-75 hover:opacity-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff] rounded-sm"
          >
            {t("history.close")}
          </button>
        </motion.div>
      )}

      {deleteError && (
        <motion.div
          role="alert"
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
          className="mb-6 px-5 py-3 rounded-2xl bg-red-500/10 border border-red-500/30 text-red-300 text-sm font-medium flex items-center justify-between gap-4"
        >
          <span>{deleteError}</span>
          <button
            type="button"
            onClick={() => setDeleteError(null)}
            className="text-xs tracking-wide opacity-75 hover:opacity-100 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff] rounded-sm"
          >
            {t("history.close")}
          </button>
        </motion.div>
      )}

      {/* Main Content Area */}
      {isLoadingList ? (
        <HistoryPageSkeleton loadingLabel={t("history.loading")} />
      ) : error ? (
        <div
          role="alert"
          className="min-h-[360px] flex flex-col items-center justify-center gap-4 bg-[#191c1f]/40 rounded-3xl border border-white/5 p-10 text-center"
        >
          <AlertCircle size={40} className="text-red-400" />
          <p className="text-sm text-red-400 font-bold">{error}</p>
          <button
            type="button"
            onClick={() => {
              invalidateSessionList();
              setListRevision((v) => v + 1);
            }}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#cebdff]/15 hover:bg-[#cebdff]/25 text-[#cebdff] border border-[#cebdff]/30 text-sm font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff]"
          >
            <RefreshCw size={14} />
            {t("processing.btn_retry")}
          </button>
        </div>
      ) : sessions.length === 0 ? (
        <div className="min-h-[360px] flex flex-col items-center justify-center bg-[#191c1f]/20 rounded-3xl border border-white/5 p-12 text-center">
          <Sparkles size={48} className="text-[#cebdff]/30 mb-4" />
          <h3 className="text-xl font-bold text-[#e1e2e7] mb-2">
            {t("history.empty")}
          </h3>
          <p className="text-[#cbc3d7]/50 text-sm max-w-sm mx-auto">
            {t("history.empty_cta")}
          </p>
          <button
            type="button"
            onClick={() => navigate("/dashboard")}
            onMouseEnter={() => prefetchRoute("/dashboard")}
            onFocus={() => prefetchRoute("/dashboard")}
            className="mt-6 px-6 py-3 bg-[#9b7fed] text-[#1b1230] rounded-xl text-sm font-semibold hover:brightness-110 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff] focus-visible:ring-offset-2 focus-visible:ring-offset-[#111417]"
          >
            {t("history.go_practice")}
          </button>
        </div>
      ) : (
        <motion.div
          className="flex flex-col xl:flex-row gap-8 xl:gap-10"
          {...pageSectionMotion(1)}
        >
          {/* Left Sidebar - Sticky Session List */}
          <SessionList
            sessions={formatSessionsForList()}
            selectedSessionId={
              selectedSessionId ? String(selectedSessionId) : ""
            }
            onSelectSession={handleSelectSession}
          />

          {/* Right Content - Session Details (window is the single scroll container) */}
          <motion.div className="flex-1 min-w-0">
            {failedId && failedId === selectedSessionId ? (
              <div
                role="alert"
                className="min-h-[360px] flex flex-col items-center justify-center bg-[#191c1f]/60 rounded-3xl border border-white/5 p-10 text-center gap-4"
              >
                <AlertCircle size={40} className="text-amber-400" />
                <p className="text-sm font-semibold text-[#e1e2e7]">
                  {t("history.detail_error")}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    if (selectedSessionId) {
                      invalidateSessionDetail(selectedSessionId);
                    }
                    setDetailRevision((v) => v + 1);
                  }}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#cebdff]/15 hover:bg-[#cebdff]/25 text-[#cebdff] border border-[#cebdff]/30 text-xs font-bold tracking-wide transition-all cursor-pointer"
                >
                  <RefreshCw size={14} />
                  {t("processing.btn_retry")}
                </button>
              </div>
            ) : isLoadingDetail || !selectedMappedSession ? (
              <SessionDetailSkeleton ariaLabel={t("history.report_loading")} />
            ) : (
              <motion.div
                animate={{
                  opacity: deletingId === selectedSessionId ? 0.58 : 1,
                }}
                transition={{ duration: 0.16, ease: EASE_OUT_EXPO }}
                className={
                  deletingId === selectedSessionId ? "pointer-events-none" : ""
                }
              >
                <SessionDetailHeader
                  session={selectedMappedSession}
                  shareEnabled={sessionDetail?.shareEnabled ?? false}
                  isConfirmingDelete={
                    confirmDeleteForSession === selectedSessionId
                  }
                  isDeleting={deletingId === selectedSessionId}
                  onViewReport={handleViewReport}
                  onDeleteSession={handleRequestDeleteSession}
                  onConfirmDelete={() => {
                    void handleConfirmDeleteSession();
                  }}
                  onCancelDelete={handleCancelDeleteSession}
                  onShare={handleShareClick}
                />

                {selectedSessionId && (
                  <LocalVideoPlayerCard
                    sessionId={selectedSessionId}
                    userId={user?.id}
                  />
                )}

                {(!activeReport || activeReport.needsRegeneration) &&
                  sessionDetail?.status === "COMPLETED" &&
                  sessionDetail.questions.some(
                    (q) => q.answerId && q.analysisEligible !== false,
                  ) &&
                  (creatingId === selectedSessionId ? (
                    <motion.div
                      className="mt-6 p-5 sm:p-6 rounded-2xl bg-[#191c1f] border border-[#cebdff]/20 space-y-3.5"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                    >
                      <div className="flex items-center justify-between gap-4">
                        <div className="flex items-center gap-4 min-w-0">
                          <Loader
                            size={20}
                            className="text-[#cebdff] animate-spin shrink-0"
                          />
                          <div className="min-w-0">
                            <h4 className="text-sm font-bold text-[#cebdff] mb-0.5">
                              {t("history.analysis_in_progress")}
                            </h4>
                            <p className="text-xs text-[#cbc3d7]/70 truncate">
                              {activeReportProgress?.message ||
                                t("history.analysis_in_progress_desc")}
                            </p>
                          </div>
                        </div>
                        {activeReportProgress &&
                          activeReportProgress.totalAnswers > 0 && (
                            <span className="shrink-0 px-2.5 py-1 rounded-full bg-[#cebdff]/10 border border-[#cebdff]/25 text-xs font-mono font-bold text-[#cebdff] tabular-nums">
                              {activeReportProgress.completedAnswers}/
                              {activeReportProgress.totalAnswers}
                            </span>
                          )}
                      </div>
                      {activeReportProgress &&
                        activeReportProgress.totalAnswers > 0 && (
                          <div className="h-1.5 rounded-full bg-white/5 overflow-hidden">
                            <motion.div
                              className="h-full rounded-full bg-gradient-to-r from-[#9b7fed] to-[#cebdff]"
                              initial={{ width: "8%" }}
                              animate={{
                                width: `${Math.min(
                                  100,
                                  Math.max(
                                    10,
                                    activeReportProgress.phase ===
                                      "creating-report"
                                      ? 92
                                      : Math.round(
                                          (activeReportProgress.completedAnswers /
                                            activeReportProgress.totalAnswers) *
                                            85,
                                        ),
                                  ),
                                )}%`,
                              }}
                              transition={{ duration: 0.35, ease: EASE_OUT_EXPO }}
                            />
                          </div>
                        )}
                    </motion.div>
                  ) : activeReportError ? (
                    <motion.div
                      role="alert"
                      className="mt-6 p-5 sm:p-6 rounded-2xl bg-red-500/[0.06] border border-red-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                    >
                      <div className="flex items-start gap-3.5 text-left min-w-0">
                        <AlertCircle
                          size={20}
                          className="text-red-400 shrink-0 mt-0.5"
                        />
                        <div className="min-w-0">
                          <h4 className="text-sm font-bold text-red-300 mb-1">
                            {t("processing.title_failed")}
                          </h4>
                          <p className="text-xs text-red-200/80 leading-relaxed">
                            {activeReportError.message}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCreateReport()}
                        disabled={creatingId !== null}
                        className="shrink-0 px-5 py-3 bg-[#9b7fed] text-[#1b1230] rounded-xl text-sm font-semibold flex items-center justify-center gap-2 hover:brightness-110 transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff]"
                      >
                        <RefreshCw size={14} />
                        {t("processing.btn_retry")}
                      </button>
                    </motion.div>
                  ) : (
                    <motion.div
                      className="mt-6 p-5 sm:p-6 rounded-2xl bg-[#191c1f] border border-amber-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                    >
                      <div className="text-left">
                        <h4 className="text-sm font-bold text-amber-400 mb-1">
                          {t(
                            activeReport
                              ? "history.stale_report"
                              : "history.no_report",
                          )}
                        </h4>
                        <p className="text-xs text-[#cbc3d7]/60">
                          {t("history.no_report_desc")}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCreateReport()}
                        disabled={creatingId !== null}
                        className="shrink-0 px-5 py-3 bg-[#9b7fed] text-[#1b1230] rounded-xl text-sm font-semibold flex items-center justify-center gap-2 hover:brightness-110 transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff]"
                      >
                        {creatingId !== null ? (
                          <RefreshCw size={14} className="animate-spin" />
                        ) : (
                          <FileText size={14} />
                        )}
                        {t(
                          activeReport
                            ? "history.regenerate"
                            : "history.create_report",
                        )}
                      </button>
                    </motion.div>
                  ))}

                {/* Session AI Qualitative Summaries (If report exists) */}
                {activeReport && (
                  <motion.div
                    className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-8 mt-8"
                    {...pageSectionMotion(1)}
                  >
                    <div className="col-span-1 md:col-span-2 bg-[#191c1f] rounded-tl-3xl rounded-tr-xl rounded-br-3xl rounded-bl-2xl p-5 sm:p-7 border-l-2 border-l-[#9b7fed]/70 border-y border-r border-white/5">
                      <div className="flex items-center gap-3 mb-4">
                        <Sparkles size={20} className="text-[#cebdff]" />
                        <h4 className="text-[1rem] tracking-wide text-[#cebdff] font-black">
                          {t("history.summary_title")}
                        </h4>
                      </div>
                      <p className="text-[15px] text-[#cbc3d7]/90 leading-relaxed font-light">
                        {activeReport.aiSummary || t("history.summary_loading")}
                      </p>
                    </div>

                    <div className="md:translate-y-2 bg-[#171a1d] rounded-tl-2xl rounded-tr-3xl rounded-br-2xl rounded-bl-xl p-5 sm:p-6 border-l-2 border-l-emerald-400/80">
                      <h4 className="text-[1rem] tracking-wide text-emerald-400 font-black mb-3">
                        {t("history.strengths_title")}
                      </h4>
                      <p className="text-[14px] text-[#cbc3d7]/80 leading-relaxed font-light">
                        {activeReport.strengthSummary ||
                          t("history.strengths_loading")}
                      </p>
                    </div>

                    <div className="md:-translate-y-2 bg-[#1a1b1e] rounded-tl-3xl rounded-tr-2xl rounded-br-xl rounded-bl-2xl p-5 sm:p-6 border-l-2 border-l-red-400/80">
                      <h4 className="text-[1rem] tracking-wide text-red-400 font-black mb-3">
                        {t("history.weaknesses_title")}
                      </h4>
                      <p className="text-[14px] text-[#cbc3d7]/80 leading-relaxed font-light">
                        {activeReport.weaknessSummary ||
                          t("history.weaknesses_loading")}
                      </p>
                    </div>

                    <div className="col-span-1 md:col-span-2 bg-[#191c1f] rounded-tl-2xl rounded-tr-2xl rounded-br-3xl rounded-bl-xl p-5 sm:p-6 border-l-2 border-l-blue-400/80 border-y border-r border-white/5">
                      <h4 className="text-[1rem] tracking-wide text-blue-400 font-black mb-3">
                        {t("history.priorities_title")}
                      </h4>
                      <p className="text-[14px] text-[#cbc3d7]/80 leading-relaxed font-light">
                        {activeReport.improvementPriority ||
                          t("history.priorities_loading")}
                      </p>
                    </div>
                  </motion.div>
                )}

                {/* Interview Timeline */}
                <motion.div className="mt-8" {...pageSectionMotion(2)}>
                  <InterviewTimeline
                    qaPairs={selectedMappedSession.qaPairs}
                    onNavigateToAnalysis={handleNavigateToAnalysis}
                  />
                </motion.div>

                {showShareModal &&
                  shareState?.sessionId === selectedSessionId && (
                    <ShareModal
                      shareToken={shareState.shareToken}
                      shareEnabled={shareState.shareEnabled}
                      onClose={() => setShowShareModal(false)}
                      onToggle={handleShareToggle}
                    />
                  )}
              </motion.div>
            )}
          </motion.div>
        </motion.div>
      )}
    </div>
  );
};

export default HistoryLayout;
