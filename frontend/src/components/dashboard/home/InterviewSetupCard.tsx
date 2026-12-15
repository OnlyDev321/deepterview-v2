import {
  AlertCircle,
  ChevronDown,
  ChevronRight,
  Loader2,
  RefreshCw,
  Sliders,
} from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { jobCategoryService } from "../../../services/jobCategoryService";
import PositionDropdown from "./PositionDropdown";
import type {
  AnswerLanguage,
  InterviewerStyle,
  JobCategory,
  SessionType,
} from "../../../types";

type InterviewSetupCardProps = {
  totalQuestions: number;
  careerYears: number;
  openPosition: string;
  jobCategoryId: number | null;
  sessionType: SessionType;
  answerLanguage: AnswerLanguage;
  interviewerStyle: InterviewerStyle;
  isCreating: boolean;
  positionError: boolean;
  submitError: string | null;
  onSubmitSession: () => void | Promise<void>;
  setTotalQuestions: (m: number) => void;
  setCareerYears: (m: number) => void;
  setOpenPosition: (m: string) => void;
  setJobCategoryId: (id: number) => void;
  setSessionType: (t: SessionType) => void;
  setAnswerLanguage: (l: AnswerLanguage) => void;
  setInterviewerStyle: (s: InterviewerStyle) => void;
};

const LANGUAGES: { value: AnswerLanguage; labelKey: string }[] = [
  { value: "KOREAN", labelKey: "session_setup.language_korean" },
  { value: "ENGLISH", labelKey: "session_setup.language_english" },
  { value: "VIETNAMESE", labelKey: "session_setup.language_vietnamese" },
];

const INTERVIEWER_STYLES: { value: InterviewerStyle; labelKey: string }[] = [
  { value: "STANDARD", labelKey: "session_setup.style_standard" },
  { value: "GOOGLE", labelKey: "session_setup.style_google" },
  { value: "NAVER", labelKey: "session_setup.style_naver" },
  { value: "KAKAO", labelKey: "session_setup.style_kakao" },
  { value: "MICROSOFT", labelKey: "session_setup.style_microsoft" },
  { value: "AMAZON", labelKey: "session_setup.style_amazon" },
  { value: "STARTUP", labelKey: "session_setup.style_startup" },
];

const InterviewSetupCard = ({
  totalQuestions,
  careerYears,
  openPosition,
  jobCategoryId,
  answerLanguage,
  interviewerStyle,
  isCreating,
  positionError,
  submitError,
  onSubmitSession,
  setTotalQuestions,
  setCareerYears,
  setOpenPosition,
  setJobCategoryId,
  setSessionType,
  setAnswerLanguage,
  setInterviewerStyle,
}: InterviewSetupCardProps) => {
  const { t, i18n } = useTranslation();
  const [jobCategories, setJobCategories] = useState<JobCategory[]>([]);

  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let cancelled = false;
    jobCategoryService.getJobCategories(i18n.language).then(data => {
      if (cancelled) return;
      setJobCategories(data);
      setFailed(false);
    }).catch(() => {
      if (!cancelled) setFailed(true);
    });
    return () => { cancelled = true; };
  }, [i18n.language, attempt]);

  const findPositionName = (categories: JobCategory[], id: number | null): string => {
    if (id === null) return "";
    for (const dept of categories) {
      for (const child of dept.children) {
        if (child.id === id) return child.name;
      }
    }
    return "";
  };

  const displayPosition = useMemo(
    () => findPositionName(jobCategories, jobCategoryId) || openPosition,
    [jobCategories, jobCategoryId, openPosition]
  );

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-[#191c1f] rounded-2xl p-5 sm:p-6 border border-white/[0.07] self-start w-full"
    >
      <div className="flex items-center gap-3 mb-5">
        <div className="size-9 bg-[#cebdff]/10 rounded-xl flex items-center justify-center">
          <Sliders size={18} className="text-[#cebdff]" aria-hidden="true" />
        </div>
        <h3 className="text-lg font-semibold tracking-tight text-[#e1e2e7]">
          {t("session_setup.interview_settings")}
        </h3>
      </div>

      <form
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          void onSubmitSession();
        }}
      >
        <div
          role="group"
          aria-labelledby="position-label"
          aria-describedby={positionError ? "position-error" : undefined}
          className="space-y-3"
        >
          <span id="position-label" className="block text-sm font-medium text-[#cbc3d7]">
            {t("session_setup.position")}
          </span>

          {failed && (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 rounded-xl border border-amber-500/20 bg-amber-500/[0.07] px-4 py-3 text-sm text-amber-200"
            >
              <div className="flex items-center gap-2 min-w-0">
                <AlertCircle size={15} className="shrink-0 text-amber-400" />
                <span>{t("session_setup.categories_load_error")}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setFailed(false);
                  setAttempt((n) => n + 1);
                }}
                className="shrink-0 inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#cebdff]/30 bg-[#cebdff]/10 px-3 py-1.5 text-xs font-semibold text-[#cebdff] hover:bg-[#cebdff]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff]/60 transition-colors cursor-pointer"
              >
                <RefreshCw size={12} />
                {t("processing.btn_retry")}
              </button>
            </div>
          )}
          <PositionDropdown
            categories={jobCategories}
            value={displayPosition}
            selectedId={jobCategoryId}
            onSelect={(name, id, type) => {
              setOpenPosition(name);
              setJobCategoryId(id);
              setSessionType(type);
            }}
          />
          {positionError && (
            <p
              id="position-error"
              role="alert"
              aria-live="polite"
              className="text-sm font-medium text-red-300"
            >
              {t("position.select_placeholder")}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
          <div className="space-y-3">
            <label htmlFor="career-years" className="block text-sm font-medium text-[#cbc3d7]">
              {t("session_setup.career_years")}
            </label>

            <div className="relative group">
              <select
                id="career-years"
                className="w-full h-12 bg-[#0c0e12] border border-white/[0.08] rounded-xl px-4 text-[#e1e2e7] appearance-none focus-visible:ring-2 focus-visible:ring-[#cebdff]/35 focus-visible:border-[#cebdff]/50 transition-colors cursor-pointer outline-none"
                value={careerYears}
                onChange={(e) => setCareerYears(Number(e.target.value))}
              >
                <option value={0}>{t("session_setup.career_0_1")}</option>
                <option value={1}>{t("session_setup.career_1_3")}</option>
                <option value={3}>{t("session_setup.career_3plus")}</option>
              </select>

              <ChevronDown
                size={18}
                className="absolute right-5 top-1/2 -translate-y-1/2 pointer-events-none text-[#cbc3d7] group-hover:text-[#cebdff] transition-colors"
              />
            </div>
          </div>

          <div className="space-y-3">
            <label htmlFor="question-count" className="block text-sm font-medium text-[#cbc3d7]">
              {t("session_setup.total_questions")}
            </label>
            <div className="relative group">
              <select
                id="question-count"
                className="w-full h-12 bg-[#0c0e12] border border-white/[0.08] rounded-xl px-4 text-[#e1e2e7] appearance-none focus-visible:ring-2 focus-visible:ring-[#cebdff]/35 focus-visible:border-[#cebdff]/50 transition-colors cursor-pointer outline-none"
                value={totalQuestions}
                onChange={(e) => setTotalQuestions(Number(e.target.value))}
              >
                <option value={1}>{t("session_setup.questions_count", { count: 1 })}</option>
                <option value={5}>{t("session_setup.questions_count", { count: 5 })}</option>
                <option value={10}>{t("session_setup.questions_count", { count: 10 })}</option>
              </select>
              <ChevronDown
                size={18}
                className="absolute right-5 top-1/2 -translate-y-1/2 pointer-events-none text-[#cbc3d7] group-hover:text-[#cebdff] transition-colors"
              />
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
            <div className="space-y-3">
              <label htmlFor="answer-language" className="block text-sm font-medium text-[#cbc3d7]">
                {t("session_setup.answer_language")}
              </label>
              <div className="relative group">
                <select
                  id="answer-language"
                  className="w-full h-12 bg-[#0c0e12] border border-white/[0.08] rounded-xl px-4 text-[#e1e2e7] appearance-none focus-visible:ring-2 focus-visible:ring-[#cebdff]/35 focus-visible:border-[#cebdff]/50 transition-colors cursor-pointer outline-none"
                  value={answerLanguage}
                  onChange={(e) => setAnswerLanguage(e.target.value as AnswerLanguage)}
                >
                  {LANGUAGES.map((lang) => (
                    <option key={lang.value} value={lang.value}>
                      {t(lang.labelKey)}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  size={18}
                  className="absolute right-5 top-1/2 -translate-y-1/2 pointer-events-none text-[#cbc3d7] group-hover:text-[#cebdff] transition-colors"
                />
              </div>
            </div>

            <div className="space-y-3">
              <label htmlFor="interviewer-style" className="block text-sm font-medium text-[#cbc3d7]">
                {t("session_setup.interviewer_style")}
              </label>
              <div className="relative group">
                <select
                  id="interviewer-style"
                  aria-describedby="interviewer-style-hint"
                  className="w-full h-12 bg-[#0c0e12] border border-white/[0.08] rounded-xl px-4 pr-11 text-[#e1e2e7] appearance-none focus-visible:ring-2 focus-visible:ring-[#cebdff]/35 focus-visible:border-[#cebdff]/50 transition-colors cursor-pointer outline-none"
                  value={interviewerStyle}
                  onChange={(e) =>
                    setInterviewerStyle(e.target.value as InterviewerStyle)
                  }
                >
                  {INTERVIEWER_STYLES.map((style) => (
                    <option key={style.value} value={style.value}>
                      {t(style.labelKey)}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  size={18}
                  className="absolute right-5 top-1/2 -translate-y-1/2 pointer-events-none text-[#cbc3d7] group-hover:text-[#cebdff] transition-colors"
                />
              </div>
            </div>
          </div>

          <div className="border-l-2 border-[#cebdff]/45 pl-3 text-sm text-[#cbc3d7]/80">
            <p id="interviewer-style-hint" className="leading-relaxed">
              {t(`session_setup.style_desc_${interviewerStyle.toLowerCase()}`)}
            </p>
          </div>
        </div>

        <div className="flex flex-col items-start gap-3 border-t border-white/[0.07] pt-5 sm:flex-row sm:items-center sm:justify-between">
          {submitError ? (
            <p role="alert" aria-live="polite" className="text-sm font-medium text-red-300">
              {submitError}
            </p>
          ) : (
            <span aria-hidden="true" />
          )}
          <button
            type="submit"
            disabled={isCreating}
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#cebdff] px-5 py-3 text-sm font-semibold text-[#31057e] transition-colors hover:bg-[#d8ccff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#191c1f] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
          >
            <span>{t("session_setup.start_session")}</span>
            {isCreating ? (
              <Loader2 size={17} className="animate-spin" aria-hidden="true" />
            ) : (
              <ChevronRight size={17} aria-hidden="true" />
            )}
          </button>
        </div>
      </form>
    </motion.div>
  );
};

export default InterviewSetupCard;
