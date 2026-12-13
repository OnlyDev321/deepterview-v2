import { useRef, useState, useEffect, useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { motion } from "motion/react";
import { useLocation, useNavigate } from "react-router-dom";
import { RefreshCw } from "lucide-react";
import VideoFeed from "../../components/dashboard/practice/VideoFeed";
import Transcript from "../../components/dashboard/practice/Transcript";
import EmotionAnalysis from "../../components/dashboard/practice/EmotionAnalysis";
import PerformanceVitals from "../../components/dashboard/practice/PerformanceVitals";
import { useFaceAnalysis } from "../../hooks/useFaceAnalysis";
import { InterviewRecordingProvider } from "../../contexts/InterviewRecordingContext";
import { useInterviewRecording } from "../../contexts/useInterviewRecording";
import { sessionService } from "../../services/sessionService";
import { pageHeaderMotion, pageSectionMotion } from "../../lib/motion";
import type { QuestionResponse, SessionDetail } from "../../types";
import type { FaceAnalysisResult } from "../../hooks/useFaceAnalysis";

const transcriptSectionMotion = pageSectionMotion(1);
const emotionSectionMotion = pageSectionMotion(1);
const vitalsSectionMotion = pageSectionMotion(2);

function getScoreTextColor(val: number, isAnxiety = false): string {
  const isRed = isAnxiety ? val >= 71 : val <= 20;
  const isYellow = val > 20 && val <= 70;
  if (isRed) return "text-red-400";
  if (isYellow) return "text-yellow-400";
  return "text-emerald-400";
}

function getDominantEmotionColor(emotion: string): string {
  switch (emotion.trim().toUpperCase()) {
    case "행복":
    case "HAPPY":
      return "text-emerald-400";
    case "슬픔":
    case "SAD":
      return "text-blue-500";
    case "놀람":
    case "SURPRISE":
    case "SURPRISED":
      return "text-yellow-400";
    case "분노":
    case "ANGRY":
      return "text-red-500";
    case "공포":
    case "FEAR":
      return "text-slate-400";
    case "혐오":
    case "DISGUST":
      return "text-orange-500";
    case "중립":
    case "NEUTRAL":
    default:
      return "text-[#cebdff]";
  }
}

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

  const {
    answeredCount,
    currentQuestion,
    hasMoreQuestions,
    remainingQuestions,
    totalQuestions,
    currentQuestionNumber,
  } = useMemo(() => {
    const questions = session?.questions ?? [];
    const unanswered = questions.filter((q) => !q.answerId);
    const answered = questions.length - unanswered.length;
    const total = session?.totalQuestions ?? questions.length ?? 0;
    const hasMore = unanswered.length > 0;
    return {
      answeredCount: answered,
      currentQuestion: (unanswered[0] ?? null) as QuestionResponse | null,
      hasMoreQuestions: hasMore,
      remainingQuestions: Math.max(0, total - answered),
      totalQuestions: total,
      currentQuestionNumber: Math.min(total, answered + (hasMore ? 1 : 0)),
    };
  }, [session]);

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
      <div className="flex items-center justify-center min-h-[40vh] lg:h-full gap-3 text-[#cbc3d7]">
        <RefreshCw size={20} className="animate-spin" />
        <span>{t("practice.loading_session")}</span>
      </div>
    );
  }

  const compactMetrics = [
    {
      key: "eye_contact",
      label: t("emotion.eye_contact"),
      value: `${analysisResult.eyeContact}%`,
      color: getScoreTextColor(analysisResult.eyeContact),
    },
    {
      key: "confidence",
      label: t("emotion.confidence"),
      value: `${analysisResult.confidence}%`,
      color: getScoreTextColor(analysisResult.confidence),
    },
    {
      key: "anxiety",
      label: t("emotion.anxiety"),
      value: `${analysisResult.anxiety}%`,
      color: getScoreTextColor(analysisResult.anxiety, true),
    },
    {
      key: "smile_ratio",
      label: t("vitals.smile_ratio"),
      value: `${analysisResult.smileRatio}%`,
      color: "text-emerald-400",
    },
    {
      key: "head_stability",
      label: t("vitals.head_stability"),
      value: `${analysisResult.headStability}%`,
      color: "text-[#d4af37]",
    },
    {
      key: "dominant_emotion",
      label: t("vitals.dominant_emotion"),
      value: analysisResult.dominantEmotion,
      color: getDominantEmotionColor(analysisResult.dominantEmotion),
    },
  ];

  return (
    <InterviewRecordingProvider>
      <FaceMetricsSampler
        analysisResult={analysisResult}
        isActive={isInterviewStarted}
      />
      <motion.div
        className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 xl:gap-4 lg:h-full lg:min-h-0 items-stretch"
        {...pageHeaderMotion}
      >
        {/* Left Column: VideoFeed (+ Sticky Mobile HUD) & Unified Transcript Dock */}
        <div className="col-span-1 lg:col-span-8 flex flex-col gap-3 lg:h-full lg:min-h-0">
          <div className="sticky top-16 z-20 -mx-3 px-3 pt-1 pb-2 bg-[#05070a]/95 backdrop-blur-md border-b border-white/5 lg:static lg:m-0 lg:p-0 lg:bg-transparent lg:backdrop-blur-none lg:border-0 lg:flex-[1.08] lg:min-h-[210px] lg:flex lg:flex-col">
            <VideoFeed
              ref={videoRef}
              onCameraReady={setCameraReady}
              sessionId={sessionId}
              sessionStatus={session?.status}
              isInterviewStarted={isInterviewStarted}
              answeredCount={answeredCount}
              hasMoreQuestions={hasMoreQuestions}
              remainingQuestions={remainingQuestions}
              onStartInterview={handleStartInterview}
              onEndInterview={handleEndInterview}
            />

            {/* Mobile/Tablet Compact Live Metrics Strip */}
            <div className="lg:hidden mt-2 grid grid-cols-3 sm:grid-cols-6 gap-1.5">
              {compactMetrics.map((metric) => (
                <div
                  key={metric.key}
                  title={metric.label}
                  className="bg-[#191c1f]/90 border border-white/5 rounded-xl px-2 py-1.5 text-center min-w-0"
                >
                  <p className="text-[0.58rem] uppercase tracking-wider text-[#cbc3d7]/65 font-semibold truncate">
                    {metric.label}
                  </p>
                  <p
                    className={`text-xs sm:text-sm font-mono font-black leading-tight mt-0.5 truncate ${metric.color}`}
                  >
                    {metric.value}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <motion.div
            className="lg:flex-1 lg:min-h-[225px] flex flex-col"
            {...transcriptSectionMotion}
          >
            <Transcript
              isInterviewStarted={isInterviewStarted}
              currentQuestion={currentQuestion}
              hasMoreQuestions={hasMoreQuestions}
              answerLanguage={session?.answerLanguage}
              currentQuestionNumber={currentQuestionNumber}
              totalQuestions={totalQuestions}
              onQuestionAnswered={handleQuestionAnswered}
            />
          </motion.div>
        </div>

        {/* Right Column: Compact Desktop Face HUD */}
        <div className="hidden lg:flex lg:col-span-4 flex-col gap-3 xl:gap-3.5 h-full min-h-0">
          <motion.div
            className="flex-[1.12] min-h-0 flex flex-col"
            {...emotionSectionMotion}
          >
            <EmotionAnalysis
              eyeContact={analysisResult.eyeContact}
              confidence={analysisResult.confidence}
              anxiety={analysisResult.anxiety}
            />
          </motion.div>

          <motion.div
            className="flex-1 min-h-0 flex flex-col"
            {...vitalsSectionMotion}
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
