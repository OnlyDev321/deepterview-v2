import { AlertCircle, ChevronDown, RefreshCw, Sliders, Sparkles } from "lucide-react";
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
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-[#191c1f] rounded-3xl p-8 shadow-[0_0_40px_0_rgba(206,189,255,0.05)] border border-[#494454]/5 self-start"
    >
      <div className="flex items-center gap-3 mb-8">
        <div className="p-2 bg-[#cebdff]/10 rounded-lg">
          <Sliders size={20} className="text-[#cebdff]" />
        </div>
        <h3 className="text-xl font-semibold tracking-tight">{t("session_setup.interview_settings")}</h3>
      </div>

      <form className="space-y-6" onSubmit={(e) => e.preventDefault()}>
        <div className="space-y-3">
          <label className="block text-[0.65rem] uppercase tracking-[0.2em] text-[#cbc3d7]/70 font-semibold">
            {t("session_setup.position")}
          </label>

          {failed && (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 rounded-2xl border border-amber-500/20 bg-amber-500/10 px-4 py-3 text-xs text-amber-300"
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
                className="shrink-0 inline-flex items-center gap-1.5 rounded-full border border-[#cebdff]/30 bg-[#cebdff]/15 px-3 py-1.5 text-[0.7rem] font-semibold text-[#cebdff] hover:bg-[#cebdff]/25 transition-colors cursor-pointer"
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
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-end">
          <div className="space-y-3">
            <label className="block text-[0.65rem] uppercase tracking-[0.2em] text-[#cbc3d7]/70 font-semibold">
              {t("session_setup.career_years")}
            </label>

            <div className="relative group">
              <select
                className="w-full h-[58px] bg-[#0c0e12] border border-[#494454]/10 rounded-2xl px-5 text-[#e1e2e7] appearance-none focus:ring-2 focus:ring-[#cebdff]/20 focus:border-[#cebdff]/30 transition-all cursor-pointer outline-none"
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
            <label className="block text-[0.65rem] uppercase tracking-[0.2em] text-[#cbc3d7]/70 font-semibold">
              {t("session_setup.total_questions")}
            </label>
            <div className="relative group">
              <select
                className="w-full h-[58px] bg-[#0c0e12] border border-[#494454]/10 rounded-2xl px-5 text-[#e1e2e7] appearance-none focus:ring-2 focus:ring-[#cebdff]/20 focus:border-[#cebdff]/30 transition-all cursor-pointer outline-none"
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
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-end">
            <div className="space-y-3">
              <label className="block text-[0.65rem] uppercase tracking-[0.2em] text-[#cbc3d7]/70 font-semibold">
                {t("session_setup.answer_language")}
              </label>
              <div className="relative group">
                <select
                  className="w-full h-[58px] bg-[#0c0e12] border border-[#494454]/10 rounded-2xl px-5 text-[#e1e2e7] appearance-none focus:ring-2 focus:ring-[#cebdff]/20 focus:border-[#cebdff]/30 transition-all cursor-pointer outline-none"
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
              <label className="block text-[0.65rem] uppercase tracking-[0.2em] text-[#cbc3d7]/70 font-semibold">
                {t("session_setup.interviewer_style")}
              </label>
              <div className="relative group">
                <select
                  className="w-full h-[58px] bg-[#0c0e12] border border-[#494454]/10 rounded-2xl px-5 pr-11 text-[#e1e2e7] appearance-none focus:ring-2 focus:ring-[#cebdff]/20 focus:border-[#cebdff]/30 transition-all cursor-pointer outline-none"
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

          <div className="flex items-start gap-2 rounded-2xl border border-[#cebdff]/12 bg-[#cebdff]/[0.04] px-4 py-2.5 text-xs text-[#cbc3d7]/80">
            <Sparkles size={13} className="mt-0.5 shrink-0 text-[#cebdff]" />
            <p className="leading-relaxed">
              {t(`session_setup.style_desc_${interviewerStyle.toLowerCase()}`)}
            </p>
          </div>
        </div>
      </form>
    </motion.div>
  );
};

export default InterviewSetupCard;
