import {
  useRef,
  useState,
  useEffect,
  useCallback,
  useContext,
  useMemo,
} from "react";
import { useTranslation } from "react-i18next";
import { motion } from "motion/react";
import { useLocation, useNavigate } from "react-router-dom";
import { RefreshCw } from "lucide-react";
import VideoFeed from "../../components/dashboard/practice/VideoFeed";
import Transcript from "../../components/dashboard/practice/Transcript";
import EmotionAnalysis from "../../components/dashboard/practice/EmotionAnalysis";
import PerformanceVitals from "../../components/dashboard/practice/PerformanceVitals";
import { useFaceAnalysis } from "../../hooks/useFaceAnalysis";
import { useInterviewerSpeech } from "../../hooks/useInterviewerSpeech";
import type { InterviewPhase } from "../../hooks/useRealtimeInterviewLoop";
import { InterviewRecordingProvider } from "../../contexts/InterviewRecordingContext";
import { useInterviewRecording } from "../../contexts/useInterviewRecording";
import { AuthContext } from "../../services/AuthContext";
import { sessionService } from "../../services/sessionService";
import { pageHeaderMotion, pageSectionMotion } from "../../lib/motion";
import type {
  AnswerLanguage,
  QuestionResponse,
  SessionDetail,
  SubmitAnswerResponse,
} from "../../types";
import type { FaceAnalysisResult } from "../../hooks/useFaceAnalysis";

const transcriptSectionMotion = pageSectionMotion(1);
const emotionSectionMotion = pageSectionMotion(1);
const vitalsSectionMotion = pageSectionMotion(2);

const CLOSING_REMARK_BY_LANG: Record<AnswerLanguage, string> = {
  KOREAN:
    "모든 면접 질문에 답변해 주셔서 감사합니다. 녹화 영상을 기기에 저장하고 지금 바로 AI 분석을 시작하겠습니다.",
  ENGLISH:
    "Thank you for completing all interview questions. Saving your recording locally and starting your AI evaluation now.",
  VIETNAMESE:
    "Cảm ơn bạn đã hoàn thành tất cả câu hỏi phỏng vấn. Hệ thống đang lưu video vào thiết bị của bạn và tiến hành phân tích kết quả ngay bây giờ.",
};

const CLOSING_BREATH_MS = 450;
const CLOSING_WATCHDOG_MIN_MS = 20000;
const CLOSING_WATCHDOG_MS_PER_CHAR = 180;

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

const PracticeRoomContent = () => {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useContext(AuthContext);

  const activeSessionIdStr = sessionStorage.getItem("activeSessionId");
  const sessionId =
    location.state?.sessionId ||
    (activeSessionIdStr ? Number(activeSessionIdStr) : undefined);

  const [session, setSession] = useState<SessionDetail | null>(null);
  const [isInterviewStarted, setIsInterviewStarted] = useState(false);
  const [isLoadingSession, setIsLoadingSession] = useState(true);
  const [phase, setPhase] = useState<InterviewPhase>("IDLE");
  const [isEnding, setIsEnding] = useState(false);
  const [localSaveWarning, setLocalSaveWarning] = useState<string | null>(null);

  const tRef = useRef(t);
  useEffect(() => {
    tRef.current = t;
  }, [t]);

  const sessionRef = useRef<SessionDetail | null>(session);
  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  const isFinalizingRef = useRef(false);
  const skipClosingResolverRef = useRef<(() => void) | null>(null);

  const tts = useInterviewerSpeech();
  const {
    mediaStream,
    stopAndSaveLocalVideo,
    stopInterviewSession,
  } = useInterviewRecording();

  const mediaStreamRef = useRef(mediaStream);
  useEffect(() => {
    mediaStreamRef.current = mediaStream;
  }, [mediaStream]);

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
  const analysisResult = useFaceAnalysis(
    videoRef,
    isInterviewStarted && cameraReady && phase !== "CLOSING" && phase !== "SAVING_VIDEO",
  );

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

  const answeredCountRef = useRef(answeredCount);
  useEffect(() => {
    answeredCountRef.current = answeredCount;
  }, [answeredCount]);

  const stopActiveTracks = useCallback(() => {
    mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  const handleStartInterview = useCallback(() => {
    isFinalizingRef.current = false;
    setLocalSaveWarning(null);
    setIsInterviewStarted(true);
    setSession((prev) =>
      prev && prev.status === "READY"
        ? { ...prev, status: "IN_PROGRESS" }
        : prev,
    );
  }, []);

  const handleSkipClosing = useCallback(() => {
    tts.stop();
    const resolveSkip = skipClosingResolverRef.current;
    skipClosingResolverRef.current = null;
    if (resolveSkip) {
      setPhase("SAVING_VIDEO");
      resolveSkip();
    }
  }, [tts]);

  // Prefetch Cloud TTS audio for the active question (0ms playback on Start / next question)
  const answerLanguage = session?.answerLanguage;
  const currentQuestionContent = currentQuestion?.content;
  useEffect(() => {
    if (!currentQuestionContent || !answerLanguage) return;
    tts.prefetch(currentQuestionContent, answerLanguage);
  }, [currentQuestionContent, answerLanguage, tts]);

  // Prefetch Cloud TTS audio for the closing remark while answering the final question
  useEffect(() => {
    if (!isInterviewStarted || !answerLanguage || remainingQuestions > 1) return;
    tts.prefetch(CLOSING_REMARK_BY_LANG[answerLanguage], answerLanguage);
  }, [isInterviewStarted, answerLanguage, remainingQuestions, tts]);

  const finalizeSession = useCallback(
    async (mode: "auto" | "manual") => {
      if (isFinalizingRef.current) return;
      isFinalizingRef.current = true;
      setIsEnding(true);

      const currentSession = sessionRef.current;
      const status = currentSession?.status;
      const isFinishedStatus = status === "COMPLETED" || status === "ABORTED";

      try {
        if (!sessionId || status === "READY") {
          tts.stop();
          stopInterviewSession();
          stopActiveTracks();
          sessionStorage.removeItem("activeSessionId");
          sessionStorage.removeItem("interviewActive");
          setIsInterviewStarted(false);
          setPhase("IDLE");
          navigate("/dashboard");
          return;
        }

        if (isFinishedStatus) {
          tts.stop();
          stopInterviewSession();
          stopActiveTracks();
          sessionStorage.removeItem("activeSessionId");
          sessionStorage.removeItem("interviewActive");
          setIsInterviewStarted(false);
          setPhase("IDLE");
          navigate("/dashboard/history");
          return;
        }

        const effectiveAnsweredCount =
          mode === "auto"
            ? Math.max(1, answeredCountRef.current)
            : answeredCountRef.current;

        const saveAndEndSession = async (): Promise<{
          ok: boolean;
          localVideoSaved: boolean;
        }> => {
          let localVideoSaved = false;
          if (effectiveAnsweredCount > 0) {
            try {
              const saveResult = await stopAndSaveLocalVideo({
                sessionId,
                userId: user?.id,
                jobTitle: currentSession?.jobTitle || `Session #${sessionId}`,
              });
              localVideoSaved = saveResult.saved;
              if (
                !saveResult.saved &&
                saveResult.error &&
                saveResult.error !== "no_video_chunks"
              ) {
                setLocalSaveWarning(tRef.current("video.local_save_warning"));
              }
            } catch (saveErr) {
              console.warn("Local video save error (non-blocking):", saveErr);
              setLocalSaveWarning(tRef.current("video.local_save_warning"));
            }
          } else {
            stopInterviewSession();
          }

          try {
            await sessionService.endSession(sessionId);
            return { ok: true, localVideoSaved };
          } catch (err) {
            console.error("Failed to end session via API:", err);
            alert(tRef.current("video.alert_end_failed"));
            return { ok: false, localVideoSaved };
          }
        };

        let outcome: { ok: boolean; localVideoSaved: boolean };

        if (mode === "auto") {
          setPhase("CLOSING");
          const answerLang: AnswerLanguage =
            currentSession?.answerLanguage || "KOREAN";
          const closingText = CLOSING_REMARK_BY_LANG[answerLang];

          const waitClosingSpeech =
            tts.isSupported && !tts.isMuted
              ? new Promise<void>((resolve) => {
                  let settled = false;
                  let breathTimer: ReturnType<typeof setTimeout> | null = null;
                  const watchdogMs = Math.max(
                    CLOSING_WATCHDOG_MIN_MS,
                    closingText.length * CLOSING_WATCHDOG_MS_PER_CHAR,
                  );

                  const finish = () => {
                    if (settled) return;
                    settled = true;
                    clearTimeout(watchdog);
                    if (breathTimer !== null) clearTimeout(breathTimer);
                    skipClosingResolverRef.current = null;
                    resolve();
                  };

                  skipClosingResolverRef.current = finish;

                  const watchdog = setTimeout(() => {
                    tts.stop();
                    finish();
                  }, watchdogMs);

                  tts.speak(closingText, {
                    lang: answerLang,
                    onEnd: () => {
                      if (settled) return;
                      breathTimer = setTimeout(finish, CLOSING_BREATH_MS);
                    },
                  });
                })
              : Promise.resolve();

          // Run video repair/IndexedDB save + PATCH /end IN PARALLEL while AI speaks closing remark,
          // and NEVER navigate until BOTH the closing speech finishes (or user skips) AND save/end complete.
          const [, saveOutcome] = await Promise.all([
            waitClosingSpeech,
            saveAndEndSession(),
          ]);
          outcome = saveOutcome;
        } else {
          tts.stop();
          setPhase("SAVING_VIDEO");
          outcome = await saveAndEndSession();
        }

        if (!outcome.ok) {
          isFinalizingRef.current = false;
          setIsEnding(false);
          return;
        }

        stopActiveTracks();
        sessionStorage.removeItem("activeSessionId");
        sessionStorage.removeItem("interviewActive");
        setIsInterviewStarted(false);

        if (effectiveAnsweredCount === 0) {
          navigate("/dashboard/history");
        } else {
          navigate("/dashboard/practice/processing", {
            state: { sessionId, localVideoSaved: outcome.localVideoSaved },
          });
        }
      } finally {
        skipClosingResolverRef.current = null;
        setIsEnding(false);
      }
    },
    [
      navigate,
      sessionId,
      stopActiveTracks,
      stopAndSaveLocalVideo,
      stopInterviewSession,
      tts,
      user?.id,
    ],
  );

  const handleQuestionAnswered = useCallback(
    async (
      response: SubmitAnswerResponse,
      fallbackText: string,
    ): Promise<{ allDone: boolean }> => {
      if (!sessionId) return { allDone: false };

      const prevSession = sessionRef.current;
      if (prevSession) {
        const updatedQuestions = prevSession.questions.map((q) =>
          q.id === response.questionId
            ? {
                ...q,
                answerId: response.answerId,
                answerText: response.polishedTranscript || fallbackText,
                analysisEligible: response.completionStatus !== "SKIPPED",
              }
            : q,
        );

        const nextQuestion = response.nextQuestion ?? null;
        if (
          nextQuestion &&
          !updatedQuestions.some((q) => q.id === nextQuestion.id)
        ) {
          updatedQuestions.push(nextQuestion);
        }

        const answeredNow = updatedQuestions.filter((q) => Boolean(q.answerId)).length;
        const total = prevSession.totalQuestions ?? updatedQuestions.length;
        const hasUnanswered = updatedQuestions.some((q) => !q.answerId);

        if (nextQuestion || answeredNow >= total || hasUnanswered) {
          const nextSession: SessionDetail = {
            ...prevSession,
            questions: updatedQuestions,
          };
          sessionRef.current = nextSession;
          setSession(nextSession);
          return { allDone: !hasUnanswered && answeredNow >= total };
        }
      }

      // Fallback refresh if nextQuestion was omitted while session expects more questions
      try {
        const detail = await sessionService.getSessionDetail(sessionId);
        sessionRef.current = detail;
        setSession(detail);
        const unanswered = detail.questions.filter((q) => !q.answerId);
        return { allDone: unanswered.length === 0 };
      } catch (err) {
        console.error("Failed to refresh session detail:", err);
        return { allDone: false };
      }
    },
    [sessionId],
  );

  const handleAllQuestionsCompleted = useCallback(async () => {
    await finalizeSession("auto");
  }, [finalizeSession]);

  const handleManualEnd = useCallback(async () => {
    await finalizeSession("manual");
  }, [finalizeSession]);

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
    <>
      <FaceMetricsSampler
        analysisResult={analysisResult}
        isActive={
          isInterviewStarted &&
          phase !== "CLOSING" &&
          phase !== "SAVING_VIDEO"
        }
      />
      <motion.div
        className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 xl:gap-4 lg:h-full lg:min-h-0 items-stretch"
        {...pageHeaderMotion}
      >
        {/* Left Column: VideoFeed (+ Sticky Mobile HUD) & Unified Real-Time Transcript Dock */}
        <div className="col-span-1 lg:col-span-8 flex flex-col gap-3 lg:h-full lg:min-h-0">
          <div className="sticky top-16 z-20 -mx-3 px-3 pt-1 pb-2 bg-[#05070a]/95 backdrop-blur-md border-b border-white/5 lg:static lg:m-0 lg:p-0 lg:bg-transparent lg:backdrop-blur-none lg:border-0 lg:flex-[1.08] lg:min-h-[210px] lg:flex lg:flex-col">
            <VideoFeed
              ref={videoRef}
              onCameraReady={setCameraReady}
              sessionId={sessionId}
              sessionStatus={session?.status}
              isInterviewStarted={isInterviewStarted}
              phase={phase}
              currentQuestion={currentQuestion}
              hasMoreQuestions={hasMoreQuestions}
              remainingQuestions={remainingQuestions}
              isEnding={isEnding}
              localSaveWarning={localSaveWarning}
              onPrimeAudio={tts.prime}
              onStartInterview={handleStartInterview}
              onRequestManualEnd={handleManualEnd}
              onSkipClosing={handleSkipClosing}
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
              interviewerStyle={session?.interviewerStyle}
              currentQuestionNumber={currentQuestionNumber}
              totalQuestions={totalQuestions}
              phase={phase}
              setPhase={setPhase}
              tts={tts}
              onQuestionAnswered={handleQuestionAnswered}
              onAllQuestionsCompleted={handleAllQuestionsCompleted}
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
    </>
  );
};

const PracticeLayout = () => (
  <InterviewRecordingProvider>
    <PracticeRoomContent />
  </InterviewRecordingProvider>
);

export default PracticeLayout;
