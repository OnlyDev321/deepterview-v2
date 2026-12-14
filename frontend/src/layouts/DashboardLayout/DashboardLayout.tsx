import { motion } from "motion/react";
import InterviewSetupCard from "../../components/dashboard/home/InterviewSetupCard";
import DocumentsCard from "../../components/dashboard/home/DocumentsCard";
import { ChevronRight, Loader2 } from "lucide-react";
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
  const [createError, setCreateError] = useState<string | null>(null);
  const navigate = useNavigate();

  const handleSelectJobCategory = (id: number) => {
    setJobCategoryId(id);
    setCreateError(null);
  };

  const handleCreateSession = async () => {
    if (isCreating) return;
    if (!jobCategoryId) {
      setCreateError(t("position.select_placeholder"));
      return;
    }

    setCreateError(null);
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

      const resumeFile = objective && objective.length > 0 ? objective[0] : undefined;
      const data = await sessionService.createSession(requestPayload, resumeFile);

      if (data && data.sessionId) {
        invalidateSessionList();
        sessionStorage.setItem("activeSessionId", data.sessionId.toString());
        navigate("/dashboard/practice", {
          state: { sessionId: data.sessionId },
        });
      } else {
        setCreateError(t("analytics.error_generic"));
      }
    } catch (error) {
      console.error("API Error:", error);
      setCreateError(t("analytics.error_generic"));
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div>
      {/* Header Section */}
      <motion.section {...pageHeaderMotion} className="mb-16">
        <h2 className="text-4xl sm:text-5xl md:text-6xl font-black tracking-tighter text-[#e1e2e7] mb-4">
          {t("session_setup.title")}
        </h2>
        <p className="text-[#cbc3d7] text-xl max-w-2xl leading-relaxed font-light">
          {t("session_setup.description")}
        </p>
      </motion.section>

      {/* Configuration Grid */}
      <motion.div
        {...pageSectionMotion(1)}
        className="grid grid-cols-1 xl:grid-cols-2 gap-6 mb-10"
      >
        <InterviewSetupCard
          totalQuestions={totalQuestions}
          careerYears={careerYears}
          openPosition={openPosition}
          jobCategoryId={jobCategoryId}
          sessionType={sessionType}
          answerLanguage={answerLanguage}
          interviewerStyle={interviewerStyle}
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

      <motion.div {...pageSectionMotion(2)}>
        <div className="flex flex-col items-center gap-4 py-20">
          {createError && (
            <p role="alert" className="text-sm font-medium text-red-400 text-center">
              {createError}
            </p>
          )}
          <motion.button
            type="button"
            disabled={isCreating}
            onClick={handleCreateSession}
            whileHover={
              isCreating
                ? undefined
                : {
                    scale: 1.05,
                    boxShadow: "0 0 60px rgba(155, 127, 237, 0.4)",
                  }
            }
            whileTap={isCreating ? undefined : { scale: 0.95 }}
            className="group relative px-14 py-6 bg-[#9b7fed] rounded-full overflow-hidden transition-all duration-500 shadow-[0_0_40px_rgba(155,127,237,0.2)] cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <div className="absolute inset-0 bg-gradient-to-r from-[#cebdff] to-[#7bd0ff] opacity-0 group-hover:opacity-20 transition-opacity duration-500"></div>
            <div className="flex items-center gap-5 text-[#31057e] font-black text-lg tracking-[0.25em]">
              <span>{t("session_setup.start_session")}</span>
              {isCreating ? (
                <Loader2 size={24} className="animate-spin" />
              ) : (
                <ChevronRight
                  size={24}
                  className="group-hover:translate-x-1 transition-transform duration-300"
                />
              )}
            </div>
          </motion.button>
        </div>
      </motion.div>
    </div>
  );
};

export default DashboardLayout;
