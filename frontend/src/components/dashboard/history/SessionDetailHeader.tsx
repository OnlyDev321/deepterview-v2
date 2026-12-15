import { AnimatePresence, motion } from "motion/react";
import { useTranslation } from "react-i18next";
import type { SessionDetailHeaderProps } from "../../../types/types";
import {
  Building2,
  Clock,
  FileText,
  Loader2,
  MessageSquare,
  Share2,
  Trash2,
} from "lucide-react";
import { EASE_OUT_EXPO } from "../../../lib/motion";
import { prefetchRoute } from "../../../lib/routePrefetch";

const SessionDetailHeader = ({
  session,
  shareEnabled,
  isConfirmingDelete = false,
  isDeleting = false,
  onViewReport,
  onDeleteSession,
  onConfirmDelete,
  onCancelDelete,
  onShare,
}: SessionDetailHeaderProps) => {
  const { t } = useTranslation();
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
      className="bg-[#191c1f] rounded-tl-3xl rounded-tr-2xl rounded-br-3xl rounded-bl-2xl p-5 sm:p-6 border-l-2 border-l-[#cebdff]/45 border-y border-r border-white/5"
    >
      {/* Tier 1: Score Circle + Full-Width Session Identity */}
      <div className="flex items-center gap-4 sm:gap-5 min-w-0">
        {/* Score Circle */}
        <div className="relative size-[72px] sm:size-20 aspect-square flex-none flex items-center justify-center">
          <svg
            viewBox="0 0 96 96"
            preserveAspectRatio="xMidYMid meet"
            className="size-full -rotate-90"
          >
            <circle
              cx="48"
              cy="48"
              r="42"
              fill="transparent"
              stroke="#494454"
              strokeWidth="4.5"
              strokeOpacity="0.22"
            />
            <motion.circle
              cx="48"
              cy="48"
              r="42"
              fill="transparent"
              stroke="#cebdff"
              strokeWidth="4.5"
              strokeDasharray={264}
              initial={{ strokeDashoffset: 264 }}
              animate={{ strokeDashoffset: 264 - (264 * session.score) / 100 }}
              transition={{ duration: 0.7, ease: EASE_OUT_EXPO }}
              strokeLinecap="round"
            />
          </svg>
          <span className="absolute text-lg sm:text-2xl font-black text-[#e1e2e7] tabular-nums">
            {session.score}
          </span>
        </div>

        {/* Title & Timestamp */}
        <div className="flex-1 min-w-0">
          <h3 className="text-lg sm:text-2xl font-black tracking-tight text-[#e1e2e7] leading-snug break-words">
            {session.company} • {session.role}
          </h3>
          <p className="text-[#cbc3d7]/60 text-xs sm:text-sm mt-1 leading-relaxed">
            {t("history.session_date", { date: session.date })}
          </p>
        </div>
      </div>

      {/* Tier 2: Compact Metadata Pills + Action Buttons Bar */}
      <div className="mt-5 pt-4 border-t border-white/[0.06] flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3">
        {/* Left: Metadata Badges */}
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#cebdff]/10 rounded-full border border-[#cebdff]/20">
            <Clock size={12} className="text-[#cebdff] shrink-0" />
            <span className="text-xs font-bold text-[#cebdff] tracking-wide whitespace-nowrap">
              {session.duration}
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#7bd0ff]/10 rounded-full border border-[#7bd0ff]/20">
            <MessageSquare size={12} className="text-[#7bd0ff] shrink-0" />
            <span className="text-xs font-bold text-[#7bd0ff] tracking-wide whitespace-nowrap">
              {t("history.questions_count", { count: session.questionCount })}
            </span>
          </span>
          {session.interviewerStyle &&
            session.interviewerStyle !== "STANDARD" && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white/[0.05] rounded-full border border-white/15">
                <Building2 size={12} className="text-[#cebdff] shrink-0" />
                <span className="text-xs font-bold text-[#e1e2e7] tracking-wide whitespace-nowrap">
                  {t(
                    `session_setup.style_${session.interviewerStyle.toLowerCase()}`,
                  )}
                </span>
              </span>
            )}
        </div>

        {/* Right: Actions */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onShare}
            className={`inline-flex items-center justify-center gap-1.5 px-3.5 h-9 rounded-xl text-sm font-medium transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff] ${
              shareEnabled
                ? "bg-[#cebdff]/10 border border-[#cebdff]/30 text-[#cebdff] hover:bg-[#cebdff]/20"
                : "bg-[#111417] border border-[#494454]/25 text-[#e1e2e7] hover:bg-white/5"
            }`}
          >
            <Share2 size={12} className={shareEnabled ? "text-[#cebdff]" : ""} />
            <span>{t("history.share_report")}</span>
          </button>
          <button
            type="button"
            onClick={onViewReport}
            onMouseEnter={() => prefetchRoute("/dashboard/history/1/analytics")}
            onFocus={() => prefetchRoute("/dashboard/history/1/analytics")}
            className="inline-flex items-center justify-center gap-1.5 px-4 h-9 bg-[#9b7fed] text-[#1b1230] rounded-xl text-sm font-semibold hover:brightness-110 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff]"
          >
            <FileText size={12} />
            <span>{t("history.view_full_analysis")}</span>
          </button>
          {onDeleteSession && (
            <button
              type="button"
              disabled={isDeleting}
              aria-expanded={isConfirmingDelete || undefined}
              onClick={onDeleteSession}
              aria-label={t("history.delete_session")}
              className={`inline-flex items-center justify-center size-9 border rounded-xl transition-colors cursor-pointer group shrink-0 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300 ${
                isConfirmingDelete
                  ? "bg-red-500/20 border-red-500/45 text-red-300"
                  : "bg-red-500/5 hover:bg-red-500/15 border-red-500/15 hover:border-red-500/35 text-red-400 hover:text-red-300"
              }`}
              title={t("history.delete_session")}
            >
              <Trash2
                size={14}
                className="group-hover:scale-105 transition-transform"
              />
            </button>
          )}
        </div>
      </div>

      <AnimatePresence initial={false}>
        {isConfirmingDelete && (
          <motion.div
            key="inline-delete-confirm"
            initial={{ opacity: 0, height: 0, marginTop: 0 }}
            animate={{ opacity: 1, height: "auto", marginTop: 20 }}
            exit={{ opacity: 0, height: 0, marginTop: 0 }}
            transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
            className="overflow-hidden"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl bg-red-500/10 border border-red-500/25 px-4 py-3">
              <p className="text-xs text-red-200/90 leading-relaxed">
                {t("history.confirm_delete")}
              </p>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={onConfirmDelete}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-red-500/85 hover:bg-red-500 text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  {isDeleting && (
                    <Loader2 size={12} className="animate-spin shrink-0" />
                  )}
                  <span>
                    {isDeleting
                      ? t("history.deleting")
                      : t("history.delete_session")}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={onCancelDelete}
                  className="px-3.5 py-1.5 rounded-xl bg-[#111417] hover:bg-white/10 border border-[#494454]/30 text-[#cbc3d7] text-sm font-medium transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff]"
                >
                  {t("history.delete_cancel")}
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};

export default SessionDetailHeader;
