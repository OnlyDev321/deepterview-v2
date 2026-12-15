import { useTranslation } from "react-i18next";
import { AlertCircle, MessageCircle, Sparkles, User } from "lucide-react";
import type { TranscriptItemProps } from "../../../types/types";

const TranscriptItem = ({ pair }: TranscriptItemProps) => {
  const { t } = useTranslation();
  return (
    <article className="bg-[#191c1f]/70 rounded-tl-3xl rounded-tr-2xl rounded-br-3xl rounded-bl-xl p-5 sm:p-7 border-l-2 border-l-[#cebdff]/35 border-y border-r border-white/5 space-y-6 sm:space-y-8">
      {/* Interviewer Section */}
      <div className="space-y-2 mt-2">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-1 -mt-2">
          <div className="flex flex-wrap gap-2">
            {pair.tags?.map((tag) => (
              <span
                key={tag}
                className="px-3 py-1.5 bg-white/5 text-[#cbc3d7]/75 text-xs font-medium rounded-full border border-white/10"
              >
                {tag}
              </span>
            ))}
          </div>

          {pair.aiInsight && (
            <div
              className={`flex min-w-0 items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-medium ${
                pair.aiInsightType === "negative"
                  ? "bg-red-400/10 border-red-400/20 text-red-400"
                  : "bg-[#cebdff]/10 border-[#cebdff]/20 text-[#cebdff]"
              }`}
            >
              {pair.aiInsightType === "negative" ? (
                <AlertCircle size={14} aria-hidden="true" />
              ) : (
                <Sparkles size={14} aria-hidden="true" />
              )}
              <span className="break-words">{t("analytics.ai_insight")}: {pair.aiInsight}</span>
            </div>
          )}
        </div>

        <div className="flex items-start gap-4 sm:gap-5 mt-6">
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-[#cebdff]/10 flex items-center justify-center shrink-0 border border-[#cebdff]/20">
            <MessageCircle size={18} aria-hidden="true" className="text-[#cebdff]" />
          </div>

          <div className="min-w-0 space-y-2 pt-1 flex flex-col justify-center">
            <p className="text-base text-[#e1e2e7] font-medium leading-relaxed break-words">
              {pair.question}
            </p>
          </div>
        </div>
      </div>

      {/* Candidate Section */}
      <div className="flex items-start gap-4 sm:gap-5">
        <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-white/5 flex items-center justify-center shrink-0 border border-white/10">
          <User size={18} aria-hidden="true" className="text-[#cbc3d7]" />
        </div>
        <div className="min-w-0 space-y-3">
          <div>
            <p className="text-[#cbc3d7] leading-relaxed text-base sm:text-lg break-words">
              {pair.answer}
            </p>
          </div>
        </div>
      </div>
    </article>
  );
};

export default TranscriptItem;
