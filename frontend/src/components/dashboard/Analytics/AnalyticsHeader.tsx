import { useTranslation } from "react-i18next";
import { Calendar, Clock } from "lucide-react";
import type { AnalyticsHeaderProps } from "../../../types/types";
import { motion } from "motion/react";

const AnalyticsHeader = ({
  company,
  role,
  date,
  duration,
  score,
}: AnalyticsHeaderProps) => {
  const { t } = useTranslation();
  return (
    <div className="mb-8 sm:mb-10 flex flex-col-reverse items-start justify-between gap-5 sm:flex-row sm:items-center sm:pr-6">
      <div className="min-w-0 space-y-3 sm:space-y-4">
        <span className="text-xs tracking-wide text-[#cebdff] font-semibold">
          {t("analytics.session_label")}
        </span>
        <h1 className="break-words text-2xl sm:text-4xl lg:text-5xl font-semibold tracking-tight leading-tight text-[#e1e2e7]">
          {company} • {role}
        </h1>
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <div className="flex items-center gap-2 px-3 py-2 bg-[#191c1f] border border-[#494454]/20 rounded-xl text-xs text-[#cbc3d7]/75">
            <Calendar size={14} aria-hidden="true" />
            {date}
          </div>
          <div className="flex items-center gap-2 px-3 py-2 bg-[#191c1f] border border-[#494454]/20 rounded-xl text-xs text-[#cbc3d7]/75">
            <Clock size={14} aria-hidden="true" />
            {duration}
          </div>
        </div>
      </div>

      <div
        role="img"
        aria-label={`${t("analytics.score_label")}: ${score} / 100`}
        className="relative w-24 h-24 sm:w-28 sm:h-28 sm:translate-y-3 shrink-0 flex items-center justify-center"
      >
        <svg viewBox="0 0 128 128" aria-hidden="true" className="w-full h-full -rotate-90">
          <circle
            cx="64"
            cy="64"
            r="56"
            fill="transparent"
            stroke="#494454"
            strokeWidth="4"
            strokeOpacity="0.1"
          />
          <motion.circle
            cx="64"
            cy="64"
            r="56"
            fill="transparent"
            stroke="#cebdff"
            strokeWidth="4"
            strokeDasharray={352}
            initial={{ strokeDashoffset: 352 }}
            animate={{ strokeDashoffset: 352 - (352 * score) / 100 }}
            transition={{ duration: 1.5, ease: "easeOut" }}
            strokeLinecap="round"
          />
        </svg>
        <div className="absolute flex flex-col items-center">
          <span className="text-2xl sm:text-3xl font-semibold text-[#e1e2e7] leading-none tabular-nums">
            {score}
          </span>
          <span aria-hidden="true" className="text-xs text-[#cbc3d7]/75 font-medium mt-1">
            {t("analytics.score_label")}
          </span>
        </div>
      </div>
    </div>
  );
};

export default AnalyticsHeader;
