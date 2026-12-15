import { ChevronRight, Loader2 } from "lucide-react";
import { motion } from "motion/react";
import InterviewSetupCard from "../../components/dashboard/home/InterviewSetupCard";
import DocumentsCard from "../../components/dashboard/home/DocumentsCard";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { sessionService } from "../../services/sessionService";
import { invalidateSessionList } from "../../lib/dashboardCache";
import { pageHeaderMotion, pageSectionMotion } from "../../lib/motion";
import type { SessionType, AnswerLanguage, InterviewerStyle } from "../../types";

const DashboardLayout = () => {
  const { t } = useTranslation();
  const [openPosition, setOpenPosition] = useState("");
  const [jobCategoryId, setJobCategoryId] = useState<number | null>(null);
  const [sessionType, setSessionType] = useState<SessionType>("TECHNICAL");
  const [careerYears, setCareerYears] = useState<number>(0);
  const [totalQuestions, setTotalQuestions] = useState<number>(1);
  const [objective, setObjective] = useState<File[] | null>(null);
  const [answerLanguage, setAnswerLanguage] = useState<AnswerLanguage>("KOREAN");
  const [interviewerStyle, setInterviewerStyle] = useState<InterviewerStyle>("STANDARD");
  const [isCreating, setIsCreating] = useState(false);
  const [createError, setCreateError] = useState(false);
  const [positionError, setPositionError] = useState(false);
  const navigate = useNavigate();

  const handleSelectJobCategory = (id: number) => {
    setJobCategoryId(id);
    setCreateError(false);
    setPositionError(false);
  };

  const handleCreateSession = async () => {
    if (isCreating) return;
    if (!jobCategoryId) {
      setCreateError(false);
      setPositionError(true);
      return;
    }

    setPositionError(false);
    setCreateError(false);
    setIsCreating(true);
    try {
      const requestPayload = {
        jobCategoryId,
        jobTitle: openPosition,
        careerYears,
        sessionType,
        totalQuestions,
        answerLanguage,
        interviewerStyle,
      };

      const resumeFiles = objective && objective.length > 0 ? objective : undefined;
      const data = await sessionService.createSession(requestPayload, resumeFiles);

      if (data && data.sessionId) {
        invalidateSessionList();
        sessionStorage.setItem("activeSessionId", data.sessionId.toString());
        navigate("/dashboard/practice", {
          state: { sessionId: data.sessionId },
        });
      } else {
        setCreateError(true);
      }
    } catch (error) {
      console.error("API Error:", error);
      setCreateError(true);
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div>
      {/* Header Section */}
      <motion.section {...pageHeaderMotion} className="mb-8 sm:mb-10">
        <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-[#e1e2e7] mb-3 text-balance">
          {t("session_setup.title")}
        </h2>
        <p className="text-[#cbc3d7] text-base sm:text-lg max-w-2xl leading-relaxed">
          {t("session_setup.description")}
        </p>
      </motion.section>

      {/* Configuration Grid */}
      <motion.div
        {...pageSectionMotion(1)}
        className="grid grid-cols-1 xl:grid-cols-2 items-start gap-4 sm:gap-5"
      >
        <InterviewSetupCard
          totalQuestions={totalQuestions}
          careerYears={careerYears}
          openPosition={openPosition}
          jobCategoryId={jobCategoryId}
          sessionType={sessionType}
          answerLanguage={answerLanguage}
          interviewerStyle={interviewerStyle}
          positionError={positionError}
          onSubmitSession={handleCreateSession}
          setTotalQuestions={setTotalQuestions}
          setCareerYears={setCareerYears}
          setOpenPosition={setOpenPosition}
          setJobCategoryId={handleSelectJobCategory}
          setSessionType={setSessionType}
          setAnswerLanguage={setAnswerLanguage}
          setInterviewerStyle={setInterviewerStyle}
        />
        <DocumentsCard objective={objective} setObjective={setObjective} />
      </motion.div>

      <div className="mt-7 flex flex-col items-center gap-3 xl:mt-20">
        {createError && (
          <p role="alert" aria-live="polite" className="max-w-xl text-center text-sm font-medium text-red-300">
            {t("analytics.error_generic")}
          </p>
        )}
        <button
          type="submit"
          form="session-setup-form"
          disabled={isCreating}
          className="inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-[14px_14px_14px_10px] bg-[#cebdff] px-6 py-3 text-sm font-semibold text-[#31057e] transition-colors hover:bg-[#d8ccff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#05070a] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto sm:min-w-56"
        >
          <span>{t("session_setup.start_session")}</span>
          {isCreating ? (
            <Loader2 size={17} className="animate-spin" aria-hidden="true" />
          ) : (
            <ChevronRight size={17} aria-hidden="true" />
          )}
        </button>
      </div>
    </div>
  );
};

export default DashboardLayout;
