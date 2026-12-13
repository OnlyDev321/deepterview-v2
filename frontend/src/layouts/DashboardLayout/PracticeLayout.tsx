import { useRef, useState, useEffect, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { motion } from "motion/react";
import { useLocation, useNavigate } from "react-router-dom";
import { AlertTriangle, RefreshCw } from "lucide-react";
import VideoFeed from "../../components/dashboard/practice/VideoFeed";
import Transcript from "../../components/dashboard/practice/Transcript";
import EmotionAnalysis from "../../components/dashboard/practice/EmotionAnalysis";
import PerformanceVitals from "../../components/dashboard/practice/PerformanceVitals";
import { useFaceAnalysis } from "../../hooks/useFaceAnalysis";
import { InterviewRecordingProvider } from "../../contexts/InterviewRecordingContext";
import { useInterviewRecording } from "../../contexts/useInterviewRecording";
import { sessionService } from "../../services/sessionService";
import type { QuestionResponse, SessionDetail } from "../../types";
import type { FaceAnalysisResult } from "../../hooks/useFaceAnalysis";

function FaceMetricsSampler({
  analysisResult,
  isActive,
}: {
  analysisResult: FaceAnalysisResult;
  isActive: boolean;
}) {
  const { recordFaceSample } = useInterviewRecording();
  const latestRef = useRef(analysisResult);
  useEffect(() => {
    latestRef.current = analysisResult;
  }, [analysisResult]);

  useEffect(() => {
    if (!isActive) return;
    const interval = setInterval(() => {
      if (latestRef.current.hasFaceDetection) {
        recordFaceSample(latestRef.current);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [isActive, recordFaceSample]);

  return null;
}

const PracticeLayout = () => {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();

  const activeSessionIdStr = sessionStorage.getItem("activeSessionId");
  const sessionId =
    location.state?.sessionId ||
    (activeSessionIdStr ? Number(activeSessionIdStr) : undefined);

  const [session, setSession] = useState<SessionDetail | null>(null);
  const [isInterviewStarted, setIsInterviewStarted] = useState(false);
  const [isLoadingSession, setIsLoadingSession] = useState(true);
  const tRef = useRef(t);

  useEffect(() => {
    tRef.current = t;
  }, [t]);

  // Sync interview state to sessionStorage so Header/Sidebar (outside this tree) can read it
  useEffect(() => {
    if (isInterviewStarted) {
      sessionStorage.setItem("interviewActive", "true");
    } else {
      sessionStorage.removeItem("interviewActive");
    }
  }, [isInterviewStarted]);

  // Ensure interviewActive flag is cleared if PracticeLayout unmounts mid-interview
  useEffect(() => {
    return () => {
      sessionStorage.removeItem("interviewActive");
    };
  }, []);

  // Prevent tab close / refresh during interview
  useEffect(() => {
    if (!isInterviewStarted) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [isInterviewStarted]);

  const videoRef = useRef<HTMLVideoElement>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const analysisResult = useFaceAnalysis(videoRef, isInterviewStarted && cameraReady);

  useEffect(() => {
    if (!sessionId) {
      navigate("/dashboard");
      return;
    }

    let cancelled = false;

    async function loadSession() {
      setIsLoadingSession(true);
      try {
        const detail = await sessionService.getSessionDetail(sessionId);
        if (!cancelled) {
          setSession(detail);
        }
      } catch (err) {
        console.error("Failed to load session:", err);
        if (!cancelled) {
          alert(tRef.current("practice.loading_error"));
          navigate("/dashboard");
        }
      } finally {
        if (!cancelled) {
          setIsLoadingSession(false);
        }
      }
    }

    void loadSession();

    return () => {
      cancelled = true;
    };
  }, [sessionId, navigate]);

  const unansweredQuestions =
    session?.questions.filter((q) => !q.answerId) ?? [];
  const answeredCount =
    session?.questions.filter((q) => q.answerId).length ?? 0;
  const currentQuestion: QuestionResponse | null =
    unansweredQuestions[0] ?? null;
  const hasMoreQuestions = unansweredQuestions.length > 0;
  const remainingQuestions = Math.max(
    0,
    (session?.totalQuestions ?? 0) - answeredCount,
  );

  const handleStartInterview = useCallback(() => {
    setIsInterviewStarted(true);
    setSession((prev) =>
      prev && prev.status === "READY"
        ? { ...prev, status: "IN_PROGRESS" }
        : prev,
    );
  }, []);

  const handleEndInterview = useCallback(() => {
    setIsInterviewStarted(false);
  }, []);

  const handleQuestionAnswered = useCallback(async () => {
    if (!sessionId) return;
    try {
      const detail = await sessionService.getSessionDetail(sessionId);
      setSession(detail);
    } catch (err) {
      console.error("Failed to refresh session detail:", err);
    }
  }, [sessionId]);

  if (!sessionId || isLoadingSession) {
    return (
      <div className="flex items-center justify-center min-h-[40vh] gap-3 text-[#cbc3d7]">
        <RefreshCw size={20} className="animate-spin" />
        <span>{t("practice.loading_session")}</span>
      </div>
    );
  }

  return (
    <InterviewRecordingProvider>
      <FaceMetricsSampler
        analysisResult={analysisResult}
        isActive={isInterviewStarted}
      />
      <motion.div
        className="grid grid-cols-1 lg:grid-cols-12 gap-8 min-h-screen items-stretch"
        initial={{ opacity: 0, y: 40 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22 }}
      >
        <div className="col-span-1 lg:col-span-8 space-y-8">
          {/* Reload warning — shown once interview starts */}
          {isInterviewStarted && (
            <motion.div
              initial={{ opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              className="px-5 py-3 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm flex items-center gap-3"
            >
              <AlertTriangle size={18} className="shrink-0" />
              <span>
                <strong>{t("practice.warning_title")}:</strong> {t("practice.warning_text")}
              </span>
            </motion.div>
          )}

          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22 }}
          >
            <VideoFeed
              ref={videoRef}
              onCameraReady={setCameraReady}
              sessionId={sessionId}
              sessionStatus={session?.status}
              answeredCount={answeredCount}
              hasMoreQuestions={hasMoreQuestions}
              remainingQuestions={remainingQuestions}
              onStartInterview={handleStartInterview}
              onEndInterview={handleEndInterview}
            />
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22 }}
          >
            <Transcript
              isInterviewStarted={isInterviewStarted}
              currentQuestion={currentQuestion}
              hasMoreQuestions={hasMoreQuestions}
              answerLanguage={session?.answerLanguage}
              onQuestionAnswered={handleQuestionAnswered}
            />
          </motion.div>
        </div>

        <div className="col-span-1 lg:col-span-4 flex flex-col gap-6 self-start">
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.22 }}
            className="h-fit"
          >
            <EmotionAnalysis
              eyeContact={analysisResult.eyeContact}
              confidence={analysisResult.confidence}
              anxiety={analysisResult.anxiety}
            />
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.22 }}
            className="h-fit"
          >
            <PerformanceVitals
              smileRatio={analysisResult.smileRatio}
              headStability={analysisResult.headStability}
              dominantEmotion={analysisResult.dominantEmotion}
            />
          </motion.div>
        </div>
      </motion.div>
    </InterviewRecordingProvider>
  );
};

export default PracticeLayout;
