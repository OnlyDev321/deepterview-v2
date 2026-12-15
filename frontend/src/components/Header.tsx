import { useNavigate } from "react-router-dom";
import type { NavKey } from "../types/index";
import { useLocation } from "react-router-dom";
import {
  ArrowLeft,
  Bell,
  LogOut,
  User,
  UserCircle,
  ChevronRight,
  Menu,
  RefreshCw,
  MessageCircle,
  SmilePlus,
  AtSign,
  Reply,
  Lock,
} from "lucide-react";
import { useState, useContext, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { AuthContext } from "../services/AuthContext";
import { sessionService } from "../services/sessionService";
import { notificationService } from "../services/notificationService";
import {
  getNotifications as getSessionNotifications,
  markAsRead as markSessionRead,
  markAllAsRead as markAllSessionRead,
  dismissAll as dismissAllSession,
} from "../lib/notificationTracker";
import type { AnalysisNotification } from "../lib/notificationTracker";
import type { NotificationResponse } from "../types";
import { getImageUrl } from "../lib/api";
import { loadDashboard, prefetchRoute } from "../lib/routePrefetch";
import { prefetchDefaultSessions } from "../lib/dashboardCache";
import LanguageSwitcher from "./LanguageSwitcher";

type HeaderProps = {
  activeNav?: NavKey;
  onNavigateSection?: (key: NavKey) => void;
  onToggleSidebar?: () => void;
};

const localeMap: Record<string, string> = {
  ko: "ko-KR",
  en: "en-US",
  vi: "vi-VN",
};

const ghostNavigationButtonClass =
  "group inline-flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-white/10 bg-white/[0.03] px-3.5 py-2 text-xs font-medium text-[#cbc3d7] transition-colors hover:border-[#cebdff]/30 hover:bg-white/[0.07] hover:text-white cursor-pointer sm:text-sm";

const Header = ({
  activeNav,
  onNavigateSection,
  onToggleSidebar,
}: HeaderProps) => {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { isLogged, logout, user } = useContext(AuthContext);

  const isLandingPage = location.pathname === "/";
  const isSignInPage = location.pathname === "/signin";
  const isDashBoardPage = location.pathname.startsWith("/dashboard");
  const useRestoredPageChrome =
    isLandingPage || location.pathname === "/dashboard/myinfo";
  const isPracticeFlow =
    location.pathname === "/dashboard/practice" ||
    location.pathname === "/dashboard/practice/processing";
  const [isOpen, setIsOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const showNotifMenu = notifOpen && !isPracticeFlow;
  const showAvatarMenu = isOpen && !isPracticeFlow;
  const notifOpenRef = useRef(showNotifMenu);
  const notifRequestIdRef = useRef(0);
  const [sessionNotifs, setSessionNotifs] = useState<AnalysisNotification[]>(
    () => getSessionNotifications(),
  );
  const [reviewNotifs, setReviewNotifs] = useState<NotificationResponse[]>([]);
  const [notifTitles, setNotifTitles] = useState<Record<string, string>>({});
  const [loadingTitles, setLoadingTitles] = useState(false);
  const [loadingReviews, setLoadingReviews] = useState(false);
  const [hasLoadedReviews, setHasLoadedReviews] = useState(false);
  const [reviewUnread, setReviewUnread] = useState(0);
  const notifRef = useRef<HTMLDivElement>(null);
  const avatarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    notifOpenRef.current = showNotifMenu;
  }, [showNotifMenu]);

  const normalizedLang = (i18n.resolvedLanguage || i18n.language || "ko").split("-")[0];
  const dateLocale = localeMap[normalizedLang] || "ko-KR";

  const getNotifContent = (n: NotificationResponse) => {
    const keyMap: Record<string, string> = {
      REVIEW_COMMENT: "notification.commented",
      REVIEW_REPLY: "notification.replied",
      MENTION: "notification.mentioned",
    };
    const key = keyMap[n.type];
    if (key) return t(key, { actor: n.actorName ?? "" });
    if (n.type === "REVIEW_REACTION") {
      return n.actorCount <= 1
        ? t("notification.reacted", { actor: n.actorName ?? "" })
        : t("notification.reacted_others", {
            actor: n.actorName ?? "",
            count: n.actorCount - 1,
          });
    }
    if (n.type === "COMMENT_REACTION") {
      return n.actorCount <= 1
        ? t("notification.reacted_comment", { actor: n.actorName ?? "" })
        : t("notification.reacted_comment_others", {
            actor: n.actorName ?? "",
            count: n.actorCount - 1,
          });
    }
    return n.content;
  };

  useEffect(() => {
    notifRequestIdRef.current += 1;
    setReviewNotifs([]);
    setReviewUnread(0);
    setHasLoadedReviews(false);
    setLoadingReviews(false);
    setLoadingTitles(false);

    if (!isLogged || !isDashBoardPage || isPracticeFlow) {
      if (!isLogged) {
        setSessionNotifs([]);
        setNotifTitles({});
        setNotifOpen(false);
      } else if (!isDashBoardPage) {
        setNotifOpen(false);
      }
      return;
    }

    setSessionNotifs(getSessionNotifications());

    let cancelled = false;
    let intervalId: ReturnType<typeof setInterval> | null = null;

    const fetchNotifs = async () => {
      if (document.hidden || cancelled) return;
      const localNotifs = getSessionNotifications();
      try {
        const [reviews, unread] = await Promise.all([
          notifOpenRef.current ? notificationService.getNotifications() : null,
          notificationService.getUnreadCount(),
        ]);
        if (cancelled) return;
        setSessionNotifs(localNotifs);
        if (reviews) {
          setReviewNotifs(reviews);
          setHasLoadedReviews(true);
        }
        setReviewUnread(unread);
      } catch {
        if (!cancelled) {
          setSessionNotifs(localNotifs);
        }
      }
    };

    const startPolling = () => {
      if (intervalId !== null) return;
      intervalId = setInterval(() => {
        void fetchNotifs();
      }, 15000);
    };

    const stopPolling = () => {
      if (intervalId !== null) {
        clearInterval(intervalId);
        intervalId = null;
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopPolling();
      } else {
        void fetchNotifs();
        startPolling();
      }
    };

    if (!document.hidden) {
      void fetchNotifs();
      startPolling();
    }
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      cancelled = true;
      notifRequestIdRef.current += 1;
      stopPolling();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [isLogged, isDashBoardPage, isPracticeFlow, user?.id]);

  // Close dropdowns on outside click or Escape
  useEffect(() => {
    if (!showNotifMenu && !showAvatarMenu) return;
    const handleClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (showNotifMenu && notifRef.current && !notifRef.current.contains(target)) {
        setNotifOpen(false);
      }
      if (showAvatarMenu && avatarRef.current && !avatarRef.current.contains(target)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setNotifOpen(false);
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [showNotifMenu, showAvatarMenu]);

  const unreadCount =
    sessionNotifs.filter((n) => !n.read).length + reviewUnread;

  const titleKey = (id: number) => [user?.id, normalizedLang, id].join("/");
  const handleBellClick = async () => {
    if (isPracticeFlow) return;
    const next = !notifOpen;
    notifOpenRef.current = next;
    setNotifOpen(next);
    if (next) {
      const requestId = ++notifRequestIdRef.current;
      const notifs = getSessionNotifications();
      setSessionNotifs(notifs);
      const ids = notifs
        .map((n) => n.sessionId)
        .filter((id) => !notifTitles[titleKey(id)]);

      setLoadingTitles(ids.length > 0);
      setLoadingReviews(true);

      const loadTitlesPromise =
        ids.length > 0
          ? (async () => {
              try {
                const titles: Record<string, string> = {};
                await Promise.all(
                  ids.map(async (id) => {
                    try {
                      const detail = await sessionService.getSessionDetail(
                        id,
                        normalizedLang,
                      );
                      titles[titleKey(id)] = detail.jobTitle;
                    } catch {
                      // Leave the fallback uncached so a later opening retries.
                    }
                  }),
                );
                if (notifRequestIdRef.current === requestId) {
                  setNotifTitles((prev) => ({ ...prev, ...titles }));
                }
              } finally {
                if (notifRequestIdRef.current === requestId) {
                  setLoadingTitles(false);
                }
              }
            })()
          : Promise.resolve();

      const loadReviewsPromise = (async () => {
        try {
          const [reviews, unread] = await Promise.all([
            notificationService.getNotifications(),
            notificationService.getUnreadCount(),
          ]);
          if (notifRequestIdRef.current === requestId) {
            setReviewNotifs(reviews);
            setReviewUnread(unread);
            setHasLoadedReviews(true);
          }
        } catch {
          if (notifRequestIdRef.current === requestId) {
            setHasLoadedReviews(true);
          }
        } finally {
          if (notifRequestIdRef.current === requestId) {
            setLoadingReviews(false);
          }
        }
      })();

      await Promise.all([loadTitlesPromise, loadReviewsPromise]);
    }
  };

  const confirmLeaveInterview = () => {
    if (sessionStorage.getItem("interviewActive") !== "true") return true;
    const ok = window.confirm(t("header.confirm_leave_interview"));
    if (ok) sessionStorage.removeItem("interviewActive");
    return ok;
  };

  const handleSessionNotifClick = (n: AnalysisNotification) => {
    if (!confirmLeaveInterview()) return;
    markSessionRead(n.id);
    setSessionNotifs(getSessionNotifications());
    setNotifOpen(false);
    navigate("/dashboard/history", {
      state: { focusSessionId: n.sessionId },
    });
  };

  const handleReviewNotifClick = async (n: NotificationResponse) => {
    if (!confirmLeaveInterview()) return;
    if (!n.isRead) {
      try {
        await notificationService.markAsRead(n.id);
        setReviewNotifs((prev) =>
          prev.map((r) => (r.id === n.id ? { ...r, isRead: true } : r)),
        );
        setReviewUnread((prev) => Math.max(0, prev - 1));
      } catch (err) {
        console.error("Failed to mark notification as read:", err);
      }
    }
    setNotifOpen(false);
    navigate("/", { state: { openReviewId: n.referenceId } });
  };

  const handleMarkAllRead = async () => {
    try {
      await Promise.all([
        notificationService.markAllAsRead(),
        Promise.resolve(markAllSessionRead()),
      ]);
      setReviewNotifs((prev) => prev.map((r) => ({ ...r, isRead: true })));
      setReviewUnread(0);
      setSessionNotifs(getSessionNotifications());
    } catch (err) {
      console.error("Failed to mark all notifications as read:", err);
    }
  };

  const handleDismissAll = async () => {
    try {
      await notificationService.deleteAllNotifications();
      dismissAllSession();
      setReviewNotifs([]);
      setSessionNotifs([]);
      setNotifTitles({});
      setReviewUnread(0);
    } catch (err) {
      console.error("Failed to dismiss all notifications:", err);
    }
  };

  const NOTIF_ICONS: Record<string, React.ReactNode> = {
    REVIEW_COMMENT: <MessageCircle size={14} />,
    REVIEW_REPLY: <Reply size={14} />,
    REVIEW_REACTION: <SmilePlus size={14} />,
    COMMENT_REACTION: <SmilePlus size={14} />,
    MENTION: <AtSign size={14} />,
  };

  const NOTIF_ICON_COLORS: Record<string, string> = {
    REVIEW_COMMENT: "text-blue-400",
    REVIEW_REPLY: "text-green-400",
    REVIEW_REACTION: "text-yellow-400",
    COMMENT_REACTION: "text-yellow-400",
    MENTION: "text-purple-400",
  };

  const allNotifs = [
    ...sessionNotifs.map((n) => ({ type: "session" as const, data: n })),
    ...reviewNotifs.map((n) => ({ type: "review" as const, data: n })),
  ].sort((a, b) => {
    const dateA =
      a.type === "session"
        ? new Date(a.data.completedAt).getTime()
        : new Date(a.data.createdAt).getTime();
    const dateB =
      b.type === "session"
        ? new Date(b.data.completedAt).getTime()
        : new Date(b.data.createdAt).getTime();
    return dateB - dateA;
  });

  const prefetchDashboardEntry = () => {
    void loadDashboard().catch(() => {});
    prefetchRoute("/dashboard");
  };

  const prefetchHistoryEntry = () => {
    prefetchRoute("/dashboard/history");
    prefetchDefaultSessions();
  };

  const navLinkClass = (key: NavKey) => {
    const base =
      "border-b-2 pb-1.5 text-sm font-medium tracking-wide transition-colors";
    if (activeNav === key) {
      return `${base} border-[#cebdff] text-[#cebdff]`;
    }
    return `${base} border-transparent text-[#94a3b8] hover:text-white`;
  };

  return (
    <header
      className={`sticky top-0 z-50 h-16 w-full shrink-0 ${
        useRestoredPageChrome
          ? "border-b border-[rgba(206,189,255,0.1)] bg-[rgba(2,6,23,0.6)] shadow-[0_25px_50px_-12px_rgba(0,0,0,0.5)] backdrop-blur-[32px]"
          : "border-b border-white/5 bg-[#05070a]/95 backdrop-blur-xl"
      }`}
    >
      <div
        className={`relative flex h-full w-full items-center justify-between ${
          useRestoredPageChrome ? "px-6 sm:px-8" : "gap-2 px-4 sm:px-8"
        }`}
      >
        <div
          className={`flex items-center ${
            useRestoredPageChrome ? "gap-3" : "min-w-0 gap-2 sm:gap-3"
          }`}
        >
          {isDashBoardPage && (
            <button
              onClick={onToggleSidebar}
              className="lg:hidden p-2 rounded-xl hover:bg-white/10 transition cursor-pointer"
              aria-label="Toggle sidebar"
            >
              <Menu className="w-6 h-6 text-[#cbc3d7]" />
            </button>
          )}
          <button
            type="button"
            disabled={isPracticeFlow}
            aria-disabled={isPracticeFlow || undefined}
            title={isPracticeFlow ? t("sidebar.locked_in_practice") : undefined}
            className={`${useRestoredPageChrome ? "text-xl" : "text-lg sm:text-xl whitespace-nowrap"} font-bold tracking-tight text-[#cebdff] transition-opacity ${
              isPracticeFlow
                ? "opacity-60 cursor-not-allowed"
                : "cursor-pointer"
            }`}
            onClick={() => {
              if (isPracticeFlow) return;
              if (!confirmLeaveInterview()) return;
              navigate("/");
            }}
          >
            Deepterview
          </button>
          <LanguageSwitcher restoredAppearance={useRestoredPageChrome} />
        </div>

        {isLandingPage && (
          <nav
            className="absolute left-1/2 top-1/2 hidden -translate-x-1/2 -translate-y-1/2 items-center gap-8 md:flex"
            aria-label="Primary"
          >
            <a
              href="#overview"
              className={navLinkClass("overview")}
              onClick={(e) => {
                e.preventDefault();
                onNavigateSection?.("overview");
              }}
            >
              {t("header.overview")}
            </a>
            <a
              href="#resources"
              className={navLinkClass("resources")}
              onClick={(e) => {
                e.preventDefault();

                onNavigateSection?.("resources");
              }}
            >
              {t("header.resources")}
            </a>
          </nav>
        )}
        {isLandingPage && (
          <div className="flex shrink-0 items-center gap-2 sm:gap-6">
            {isLogged ? (
              <div className="relative group">
                <div
                  className="absolute inset-0 rounded-full bg-purple-500 opacity-40 blur-xl group-hover:opacity-60 transition-opacity"
                  aria-hidden
                />
                <button
                  type="button"
                  className="relative z-10 flex items-center rounded-full bg-[rgba(155,127,237,0.8)] px-3 py-2.5 text-sm font-semibold text-[#31057e] transition-all hover:scale-105 hover:bg-[rgba(155,127,237,1)] active:scale-95 shadow-lg shadow-purple-500/20 cursor-pointer"
                  onMouseEnter={prefetchDashboardEntry}
                  onFocus={prefetchDashboardEntry}
                  onClick={() => navigate("/dashboard")}
                >
                  {t("header.dashboard")}
                  <ChevronRight
                    size={16}
                    className="transition-transform group-hover:translate-x-1"
                  />
                </button>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  className="text-sm font-medium text-white transition hover:opacity-80 cursor-pointer"
                  onMouseEnter={() => prefetchRoute("/signin")}
                  onFocus={() => prefetchRoute("/signin")}
                  onClick={() =>
                    navigate("/signin", { state: { tab: "login" } })
                  }
                >
                  {t("header.login")}
                </button>
                <div className="relative">
                  <div
                    className="absolute inset-0 rounded-full bg-purple-500 opacity-40 blur-xl"
                    aria-hidden
                  />
                  <button
                    type="button"
                    className="relative z-10 rounded-full bg-[rgba(155,127,237,0.8)] px-4 py-2 text-sm font-medium text-[#31057e] transition hover:opacity-90 cursor-pointer sm:px-6"
                    onMouseEnter={() => prefetchRoute("/signin")}
                    onFocus={() => prefetchRoute("/signin")}
                    onClick={() =>
                      navigate("/signin", { state: { tab: "register" } })
                    }
                  >
                    {t("header.signup")}
                  </button>
                </div>
              </>
            )}
          </div>
        )}
        {isSignInPage && (
          <button
            type="button"
            onClick={() => navigate("/")}
            className={ghostNavigationButtonClass}
          >
            <ArrowLeft
              size={15}
              aria-hidden="true"
              className="shrink-0 transition-transform group-hover:-translate-x-0.5"
            />
            <span>{t("header.back_to_home")}</span>
          </button>
        )}
        {isDashBoardPage && (
          <div className="flex items-center gap-4">
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                disabled={isPracticeFlow}
                aria-disabled={isPracticeFlow || undefined}
                aria-label={t("header.notifications")}
                title={
                  isPracticeFlow ? t("sidebar.locked_in_practice") : undefined
                }
                onClick={handleBellClick}
                className={`relative p-2 rounded-full transition ${
                  isPracticeFlow
                    ? "opacity-40 cursor-not-allowed"
                    : "hover:bg-white/10 cursor-pointer"
                }`}
              >
                <Bell className="text-[#94A3B8] w-5 h-5" />
                {!isPracticeFlow && unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] flex items-center justify-center bg-purple-500 text-white text-[0.55rem] font-bold rounded-full px-1">
                    {unreadCount}
                  </span>
                )}
              </button>

              {showNotifMenu && (
                <div className="absolute right-0 mt-2 w-80 overflow-hidden rounded-2xl border border-white/10 bg-[#111417] shadow-xl z-50">
                  <div className="flex items-center justify-between px-5 py-4 border-b border-white/5">
                    <h3 className="text-sm font-bold text-white">
                      {t("header.notifications")}
                    </h3>
                    <div className="flex items-center gap-2">
                      {allNotifs.length > 0 && (
                        <button
                          onClick={handleMarkAllRead}
                          className="min-h-8 text-xs font-medium text-[#cebdff] hover:text-white transition-colors cursor-pointer"
                        >
                          {t("header.mark_all_read")}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="max-h-80 overflow-y-auto">
                    {loadingTitles || (loadingReviews && !hasLoadedReviews) ? (
                      <div className="flex items-center justify-center py-8">
                        <RefreshCw
                          size={18}
                          className="text-[#cebdff] animate-spin"
                        />
                      </div>
                    ) : allNotifs.length === 0 ? (
                      <div className="py-8 text-center">
                        <Bell
                          size={24}
                          className="mx-auto text-[#494454] mb-2"
                        />
                        <p className="text-xs text-[#494454]">
                          {t("header.no_notifications")}
                        </p>
                      </div>
                    ) : (
                      allNotifs.map((item) => {
                        if (item.type === "session") {
                          const n = item.data;
                          return (
                            <button
                              key={`session-${n.id}`}
                              onMouseEnter={prefetchHistoryEntry}
                              onFocus={prefetchHistoryEntry}
                              onClick={() => handleSessionNotifClick(n)}
                              className={`w-full flex items-start gap-3 px-5 py-4 text-left transition hover:bg-white/5 cursor-pointer border-b border-white/5 last:border-b-0 ${
                                !n.read ? "bg-[#cebdff]/5" : ""
                              }`}
                            >
                              <div className="mt-1.5">
                                <div
                                  className={`w-2 h-2 rounded-full ${
                                    n.read ? "bg-transparent" : "bg-[#cebdff]"
                                  }`}
                                />
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-sm font-semibold text-white truncate">
                                  {notifTitles[titleKey(n.sessionId)] ||
                                    t("header.session_title_fallback", {
                                      id: n.sessionId,
                                    })}
                                </p>
                                <p className="text-[0.65rem] text-[#94A3B8] mt-0.5">
                                  {t("header.ai_analysis_complete")} ·{" "}
                                  {new Date(n.completedAt).toLocaleDateString(
                                    dateLocale,
                                    {
                                      month: "long",
                                      day: "numeric",
                                      hour: "2-digit",
                                      minute: "2-digit",
                                    },
                                  )}
                                </p>
                              </div>
                            </button>
                          );
                        }
                        const n = item.data;
                        return (
                          <button
                            key={`review-${n.id}`}
                            onClick={() => handleReviewNotifClick(n)}
                            className={`w-full flex items-start gap-3 px-5 py-4 text-left transition hover:bg-white/5 cursor-pointer border-b border-white/5 last:border-b-0 ${
                              !n.isRead ? "bg-[#cebdff]/5" : ""
                            }`}
                          >
                            <div className="mt-1.5">
                              <div
                                className={`w-2 h-2 rounded-full ${
                                  n.isRead ? "bg-transparent" : "bg-[#cebdff]"
                                }`}
                              />
                            </div>
                            <div className="mt-1 shrink-0">
                              <span
                                className={
                                  NOTIF_ICON_COLORS[n.type] || "text-[#94A3B8]"
                                }
                              >
                                {NOTIF_ICONS[n.type] || <Bell size={14} />}
                              </span>
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm text-[#e1e2e7] leading-snug line-clamp-2">
                                {getNotifContent(n)}
                              </p>
                              <p className="text-[0.65rem] text-[#94A3B8] mt-0.5">
                                {new Date(n.createdAt).toLocaleDateString(
                                  dateLocale,
                                  {
                                    month: "long",
                                    day: "numeric",
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  },
                                )}
                              </p>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>

                  {allNotifs.length > 0 && (
                    <div className="border-t border-white/5 px-5 py-3">
                      <button
                        onClick={handleDismissAll}
                        className="min-h-8 w-full text-xs font-medium text-[#cbc3d7]/55 hover:text-white transition-colors cursor-pointer text-center"
                      >
                        {t("header.dismiss_all")}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="relative" ref={avatarRef}>
              <button
                type="button"
                disabled={isPracticeFlow}
                aria-disabled={isPracticeFlow || undefined}
                aria-label={t("header.my_info")}
                title={
                  isPracticeFlow ? t("sidebar.locked_in_practice") : undefined
                }
                onClick={() => {
                  if (isPracticeFlow) return;
                  setIsOpen((prev) => !prev);
                }}
                className={`relative flex items-center justify-center w-10 h-10 rounded-full bg-[rgba(155,127,237,0.15)] transition ${
                  isPracticeFlow
                    ? "opacity-45 cursor-not-allowed ring-1 ring-[#cbc3d7]/25"
                    : "hover:bg-[rgba(155,127,237,0.25)] cursor-pointer"
                }`}
              >
                <span className="flex items-center justify-center w-full h-full rounded-full overflow-hidden">
                  {user?.profileImageUrl ? (
                    <img
                      src={getImageUrl(user.profileImageUrl)}
                      alt="User avatar"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <UserCircle
                      className="text-[#9B7FED] w-6 h-6"
                      strokeWidth={2}
                    />
                  )}
                </span>
                {isPracticeFlow && (
                  <span
                    className="absolute -bottom-0.5 -right-0.5 flex items-center justify-center w-4 h-4 rounded-full bg-[#111316] border border-[#cbc3d7]/30 text-[#cbc3d7]"
                    aria-hidden="true"
                  >
                    <Lock size={9} />
                  </span>
                )}
              </button>

              {showAvatarMenu && (
                <div className="absolute right-0 mt-2 w-44 overflow-hidden rounded-xl border border-white/10 bg-[#111417] shadow-lg">
                  <button
                    onMouseEnter={() => prefetchRoute("/dashboard/myinfo")}
                    onFocus={() => prefetchRoute("/dashboard/myinfo")}
                    onClick={() => {
                      if (!confirmLeaveInterview()) return;
                      navigate("/dashboard/myinfo");
                      setIsOpen(false);
                    }}
                    className="flex items-center gap-2 w-full px-4 py-3 text-sm text-white hover:bg-white/10 transition cursor-pointer"
                  >
                    <User className="w-4 h-4 shrink-0" />
                    <span className="truncate">{t("header.my_info")}</span>
                  </button>

                  <button
                    onClick={() => {
                      if (!confirmLeaveInterview()) return;
                      logout();
                      navigate("/");
                      setIsOpen(false);
                    }}
                    className="flex items-center gap-2 w-full px-4 py-3 text-sm text-red-400 hover:bg-white/10 transition cursor-pointer"
                  >
                    <LogOut className="w-4 h-4 shrink-0" />
                    <span className="truncate">{t("header.logout")}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </header>
  );
};

export default Header;
