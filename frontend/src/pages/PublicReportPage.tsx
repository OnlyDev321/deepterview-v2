import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { motion } from "motion/react";
import {
  Trophy,
  Clock,
  MessageSquare,
  AlertCircle,
  Loader,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  XCircle,
  Lock,
} from "lucide-react";
import { sessionService } from "../services/sessionService";
import LanguageSwitcher from "../components/LanguageSwitcher";
import type { SessionDetail } from "../types";

const PublicReportPage = () => {
  const { shareToken } = useParams<{ shareToken: string }>();
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [session, setSession] = useState<SessionDetail | null>(null);
  const [loadedToken, setLoadedToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [openQuestions, setOpenQuestions] = useState<Set<number>>(new Set());

  const isLoading = Boolean(shareToken) && loadedToken !== shareToken;

  useEffect(() => {
    if (!shareToken) {
      navigate("/");
      return;
    }
    let cancelled = false;
    sessionService
      .getPublicReport(shareToken)
      .then((data) => {
        if (cancelled) return;
        setSession(data);
        setError(null);
        setLoadedToken(shareToken);
      })
      .catch(() => {
        if (cancelled) return;
        setSession(null);
        setError(t("public.invalid_link_error"));
        setLoadedToken(shareToken);
      });
    return () => {
      cancelled = true;
    };
  }, [shareToken, navigate, t]);

  const toggleQuestion = (id: number) => {
    setOpenQuestions((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const formatDuration = (startedAt?: string | Date, endedAt?: string | Date) => {
    if (!startedAt || !endedAt) return "—";
    const diffMs = Math.max(
      0,
      new Date(endedAt).getTime() - new Date(startedAt).getTime(),
    );
    const totalSeconds = Math.floor(diffMs / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return t("public.duration_format", { minutes, seconds });
  };

  const normalizedLang = (i18n.resolvedLanguage || i18n.language || "ko").split("-")[0];
  const localeStr =
    normalizedLang === "ko"
      ? "ko-KR"
      : normalizedLang === "vi"
        ? "vi-VN"
        : "en-US";

  if (isLoading) {
    return (
      <main
        id="main-content"
        tabIndex={-1}
        role="status"
        aria-label={t("common.loading")}
        className="min-h-screen bg-[#05070a] text-[#e1e2e7] flex items-center justify-center"
      >
        <Loader size={28} aria-hidden="true" className="text-[#cebdff] animate-spin" />
        <span className="sr-only">{t("common.loading")}</span>
      </main>
    );
  }

  if (error || !session) {
    return (
      <main
        id="main-content"
        tabIndex={-1}
        className="min-h-screen bg-[#05070a] text-[#e1e2e7] flex flex-col items-center justify-center gap-4 px-6"
      >
        <div className="w-16 h-16 rounded-full bg-red-500/10 flex items-center justify-center">
          <Lock size={28} aria-hidden="true" className="text-red-400" />
        </div>
        <h1 className="text-xl font-bold text-[#e1e2e7]">
          {t("public.invalid_link_title")}
        </h1>
        <p className="text-sm text-[#cbc3d7]/60 text-center max-w-sm">
          {error ?? t("public.invalid_link_desc")}
        </p>
        <button
          type="button"
          onClick={() => navigate("/")}
          className="mt-2 px-5 py-3 bg-[#9b7fed] text-[#1b1230] rounded-xl text-sm font-semibold hover:brightness-110 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff] focus-visible:ring-offset-2 focus-visible:ring-offset-[#05070a]"
        >
          {t("public.go_home")}
        </button>
      </main>
    );
  }

  const answeredCount = session.questions.filter((q) => q.answerId).length;

  return (
    <div className="min-h-screen bg-[#05070a] text-[#e1e2e7]">
      {/* Header */}
      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-white/5 bg-[#05070a]/95 px-4 py-3 backdrop-blur-sm sm:px-6">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-[#cebdff]/12 flex items-center justify-center">
            <Trophy size={14} aria-hidden="true" className="text-[#cebdff]" />
          </div>
          <span className="font-black text-[#cebdff] tracking-tight text-sm">
            Deepterview
          </span>
        </div>
        <div className="scale-100 flex items-center gap-3">
          <span className="text-xs text-[#cbc3d7]/40 tracking-wide hidden sm:block">
            {t("public.header_badge")}
          </span>
          <div className="scale-100 origin-right">
            <LanguageSwitcher />
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="max-w-3xl mx-auto px-4 py-8 sm:py-10 space-y-6 sm:space-y-8">
        {/* Session info card */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="bg-[#191c1f] rounded-tl-3xl rounded-tr-2xl rounded-br-3xl rounded-bl-2xl p-5 sm:p-7 border-l-2 border-l-[#cebdff]/50 border-y border-r border-white/5 space-y-4"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs tracking-wide text-[#cbc3d7]/70 font-semibold mb-1">
                {t("public.session_label")}
              </p>
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#e1e2e7] break-words">
                {session.jobTitle}
              </h1>
              <p className="text-sm text-[#cbc3d7]/60 mt-1">
                {session.jobCategoryName}
              </p>
            </div>
            {session.status === "COMPLETED" ? (
              <CheckCircle2 size={28} aria-hidden="true" className="text-emerald-400 shrink-0" />
            ) : (
              <XCircle size={28} aria-hidden="true" className="text-red-400 shrink-0" />
            )}
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <div className="flex items-center gap-2 px-3 py-1.5 bg-white/5 rounded-full text-xs text-[#cbc3d7]/80">
              <Clock size={12} aria-hidden="true" />
              {formatDuration(session.startedAt, session.endedAt)}
            </div>
            <div className="flex items-center gap-2 px-3 py-1.5 bg-white/5 rounded-full text-xs text-[#cbc3d7]/80">
              <MessageSquare size={12} aria-hidden="true" />
              {t("public.questions_count", {
                count: answeredCount,
                total: session.totalQuestions,
              })}
            </div>
            {session.startedAt && (
              <div className="flex items-center gap-2 pl-3 border-l border-[#494454]/40 text-xs text-[#cbc3d7]/80">
                {new Date(session.startedAt).toLocaleString(localeStr, {
                  year: "numeric",
                  month: "long",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </div>
            )}
          </div>
        </motion.div>

        {/* Q&A section */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15, duration: 0.5 }}
          className="space-y-3"
        >
          <h2 className="text-sm font-semibold text-[#cbc3d7] px-1">
            {t("public.questions_label")}
          </h2>

          {session.questions.length === 0 ? (
            <div className="bg-[#191c1f] rounded-tl-2xl rounded-tr-3xl rounded-br-2xl rounded-bl-xl p-6 flex flex-col items-center gap-3">
              <AlertCircle size={24} aria-hidden="true" className="text-[#cbc3d7]/50" />
              <p className="text-sm text-[#cbc3d7]/75">
                {t("public.no_questions")}
              </p>
            </div>
          ) : (
            session.questions.map((q, idx) => {
              const isOpen = openQuestions.has(q.id);
              return (
                <motion.div
                  key={q.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.2 + idx * 0.05 }}
                  className={`bg-[#191c1f] border-y border-white/5 overflow-hidden ${
                    idx % 2 === 0
                      ? "rounded-tl-2xl rounded-tr-2xl rounded-br-3xl rounded-bl-xl md:mr-6"
                      : "rounded-tl-2xl rounded-tr-2xl rounded-br-xl rounded-bl-3xl md:ml-6"
                  }`}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={isOpen ? `public-answer-${q.id}` : undefined}
                    onClick={() => toggleQuestion(q.id)}
                    className="w-full flex items-start justify-between gap-4 px-4 py-4 sm:px-5 text-left hover:bg-white/[0.03] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#cebdff]"
                  >
                    <div className="flex gap-3 items-start">
                      <span className="text-xs font-black text-[#9b7fed] bg-[#9b7fed]/10 px-2 py-0.5 rounded-full tracking-wide shrink-0 mt-0.5">
                        {t("public.question_prefix")}
                        {idx + 1}
                      </span>
                      <p className="min-w-0 text-sm text-[#e1e2e7]/90 font-medium leading-relaxed break-words">
                        {q.content}
                      </p>
                    </div>
                    <div aria-hidden="true" className="shrink-0 mt-0.5 text-[#cbc3d7]/60">
                      {isOpen ? (
                        <ChevronUp size={16} />
                      ) : (
                        <ChevronDown size={16} />
                      )}
                    </div>
                  </button>

                  {isOpen && (
                    <motion.div
                      id={`public-answer-${q.id}`}
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      className="px-4 pb-5 sm:px-5 border-t border-white/5"
                    >
                      <p className="text-xs font-semibold text-emerald-300 mt-4 mb-2">
                        {t("public.answer_label")}
                      </p>
                      <p className="text-sm text-[#cbc3d7]/80 leading-relaxed">
                        {q.answerText || (
                          <span className="text-[#cbc3d7]/70 italic">
                            {t("public.no_answer")}
                          </span>
                        )}
                      </p>
                    </motion.div>
                  )}
                </motion.div>
              );
            })
          )}
        </motion.div>
      </main>

      {/* Footer */}
      <footer className="text-center py-8 text-xs text-[#cbc3d7]/55">
        {t("public.footer")}
      </footer>
    </div>
  );
};

export default PublicReportPage;
