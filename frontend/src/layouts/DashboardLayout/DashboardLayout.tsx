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

      const resumeFile = objective && objective.length > 0 ? objective[0] : undefined;
      const data = await sessionService.createSession(requestPayload, resumeFile);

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
        className="grid grid-cols-1 xl:grid-cols-2 gap-4 sm:gap-5"
      >
        <InterviewSetupCard
          totalQuestions={totalQuestions}
          careerYears={careerYears}
          openPosition={openPosition}
          jobCategoryId={jobCategoryId}
          sessionType={sessionType}
          answerLanguage={answerLanguage}
          interviewerStyle={interviewerStyle}
          isCreating={isCreating}
          positionError={positionError}
          submitError={createError ? t("analytics.error_generic") : null}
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
    </div>
  );
};

export default DashboardLayout;
