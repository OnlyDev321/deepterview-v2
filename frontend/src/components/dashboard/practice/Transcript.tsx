import { memo, useState, useEffect, useRef, useCallback } from "react";
import { motion } from "motion/react";
import {
  Building2,
  FastForward,
  Hand,
  Loader2,
  Mic,
  MicOff,
  MessageSquareText,
  Pause,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { answerService } from "../../../services/answerService";
import { useInterviewRecording } from "../../../contexts/useInterviewRecording";
import {
  useRealtimeInterviewLoop,
  type InterviewPhase,
} from "../../../hooks/useRealtimeInterviewLoop";
import type { InterviewerSpeechController } from "../../../hooks/useInterviewerSpeech";
import type {
  AnswerLanguage,
  InterviewerStyle,
  QuestionResponse,
  SubmitAnswerResponse,
} from "../../../types";

interface Message {
  id: string;
  questionId?: number;
  sender: "interviewer" | "user";
  text: string;
  polished?: boolean;
}

interface TranscriptProps {
  isInterviewStarted?: boolean;
  currentQuestion?: QuestionResponse | null;
  hasMoreQuestions?: boolean;
  answerLanguage?: AnswerLanguage;
  interviewerStyle?: InterviewerStyle;
  currentQuestionNumber?: number;
  totalQuestions?: number;
  phase: InterviewPhase;
  setPhase: (phase: InterviewPhase) => void;
  tts: InterviewerSpeechController;
  onQuestionAnswered?: (
    response: SubmitAnswerResponse,
    fallbackText: string,
  ) => Promise<{ allDone: boolean }> | { allDone: boolean };
  onAllQuestionsCompleted?: () => void | Promise<void>;
}

const Transcript = memo(
  ({
    isInterviewStarted = false,
    currentQuestion = null,
    hasMoreQuestions = true,
    answerLanguage = "KOREAN",
    interviewerStyle = "STANDARD",
    currentQuestionNumber,
    totalQuestions,
    phase,
    setPhase,
    tts,
    onQuestionAnswered,
    onAllQuestionsCompleted,
  }: TranscriptProps) => {
    const [inputText, setInputText] = useState("");
    const [interimTranscript, setInterimTranscript] = useState("");
    const [timeLeft, setTimeLeft] = useState(
      () => currentQuestion?.timeLimitSec || 180,
    );
    const [messages, setMessages] = useState<Message[]>(() =>
      currentQuestion
        ? [
            {
              id: `q-${currentQuestion.id}`,
              questionId: currentQuestion.id,
              sender: "interviewer",
              text: currentQuestion.content,
            },
          ]
        : [],
    );
    const [isSubmitting, setIsSubmitting] = useState(false);

    const messagesContainerRef = useRef<HTMLDivElement>(null);
    const isFirstRender = useRef(true);
    const timeLimitRef = useRef(currentQuestion?.timeLimitSec || 180);
    const timeLeftRef = useRef(currentQuestion?.timeLimitSec || 180);
    const timeoutHandledForQuestionRef = useRef<number | null>(null);
    const isSubmittingRef = useRef(false);
    const inputTextRef = useRef("");
    const interimTranscriptRef = useRef("");
    const stopRecRef = useRef<() => void>(() => {});

    const {
      isRecording,
      mediaStream,
      peekNonverbalSummary,
      clearNonverbalSamples,
      markQuestionStart,
    } = useInterviewRecording();
    const { t, i18n } = useTranslation();

    const tRef = useRef(t);
    useEffect(() => {
      tRef.current = t;
    }, [t]);

    const i18nLangRef = useRef(i18n.language);
    useEffect(() => {
      i18nLangRef.current = i18n.language;
    }, [i18n.language]);

    useEffect(() => {
      inputTextRef.current = inputText;
    }, [inputText]);

    useEffect(() => {
      interimTranscriptRef.current = interimTranscript;
    }, [interimTranscript]);

    useEffect(() => {
      timeLeftRef.current = timeLeft;
    }, [timeLeft]);

    const handleQuestionPresented = useCallback(
      (question: QuestionResponse) => {
        const limit = question.timeLimitSec || 180;
        timeLimitRef.current = limit;
        timeLeftRef.current = limit;
        setTimeLeft(limit);
        setInterimTranscript("");
        interimTranscriptRef.current = "";
        timeoutHandledForQuestionRef.current = null;

        markQuestionStart({
          questionId: question.id,
          orderNum: question.orderNum,
          questionText: question.content,
        });

        setMessages((prev) => {
          if (prev.some((m) => m.id === `q-${question.id}`)) {
            return prev;
          }
          return [
            ...prev,
            {
              id: `q-${question.id}`,
              questionId: question.id,
              sender: "interviewer",
              text: question.content,
            },
          ];
        });
      },
      [markQuestionStart],
    );

    const submitAnswerFlow = useCallback(
      async (
        transcript: string,
        durationSec: number,
        completionStatus: "COMPLETED" | "SKIPPED" | "TIMEOUT",
        displayText: string,
        shouldPolish: boolean,
      ) => {
        if (isSubmittingRef.current) return;

        if (!currentQuestion) {
          alert(tRef.current("transcript.alert_no_question"));
          return;
        }

        if (!isRecording) {
          if (completionStatus === "TIMEOUT") {
            timeoutHandledForQuestionRef.current = null;
          }
          alert(tRef.current("transcript.alert_start_recording"));
          return;
        }

        isSubmittingRef.current = true;
        setIsSubmitting(true);
        setPhase("SUBMITTING");
        stopRecRef.current();
        tts.stop();

        const bubbleId = `a-${currentQuestion.id}-${Date.now()}`;
        setMessages((prev) => [
          ...prev,
          {
            id: bubbleId,
            questionId: currentQuestion.id,
            sender: "user",
            text: displayText,
          },
        ]);

        const savedDraft = inputTextRef.current;
        setInputText("");
        setInterimTranscript("");
        inputTextRef.current = "";
        interimTranscriptRef.current = "";

        try {
          const nonverbalMetrics = peekNonverbalSummary();

          const response = await answerService.submitAnswer({
            questionId: currentQuestion.id,
            transcript,
            durationSec,
            completionStatus,
            nonverbalMetrics,
            polishTranscript: shouldPolish && transcript.trim().length > 0,
          });

          clearNonverbalSamples();

          const nextLimit = response.nextQuestion?.timeLimitSec || timeLimitRef.current || 180;
          timeLimitRef.current = nextLimit;
          timeLeftRef.current = nextLimit;
          setTimeLeft(nextLimit);

          const polished = response.polishedTranscript?.trim();
          const finalDisplayText =
            polished && polished.length > 0 ? polished : displayText;
          const wasPolished =
            Boolean(polished) &&
            transcript.trim().length > 0 &&
            polished !== transcript.trim();

          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === bubbleId
                ? { ...msg, text: finalDisplayText, polished: wasPolished }
                : msg,
            ),
          );

          const outcome = await onQuestionAnswered?.(response, finalDisplayText);

          if (outcome?.allDone) {
            await onAllQuestionsCompleted?.();
          }
        } catch (err) {
          console.error("Failed to submit answer:", err);
          // Roll back optimistic bubble & restore candidate draft so nothing is lost
          setMessages((prev) => prev.filter((msg) => msg.id !== bubbleId));
          setInputText(savedDraft || transcript);
          inputTextRef.current = savedDraft || transcript;
          timeoutHandledForQuestionRef.current = null;
          if (completionStatus === "TIMEOUT") {
            setTimeLeft(5);
          }
          setPhase("LISTENING");
          alert(tRef.current("transcript.alert_submit_failed"));
        } finally {
          isSubmittingRef.current = false;
          setIsSubmitting(false);
        }
      },
      [
        currentQuestion,
        isRecording,
        peekNonverbalSummary,
        clearNonverbalSamples,
        onQuestionAnswered,
        onAllQuestionsCompleted,
        setPhase,
        tts,
      ],
    );

    const submitAnswerFlowRef = useRef(submitAnswerFlow);
    useEffect(() => {
      submitAnswerFlowRef.current = submitAnswerFlow;
    }, [submitAnswerFlow]);

    const getLocalizedSttError = useCallback(
      (kind: "permission" | "no-speech" | "generic"): string => {
        if (kind === "permission") {
          return tRef.current("video.alert_recording_failed");
        }
        const lang = i18nLangRef.current;
        if (kind === "no-speech") {
          return lang.startsWith("ko")
            ? "음성이 감지되지 않았습니다. 마이크 버튼을 다시 눌러 말씀해 주세요."
            : lang.startsWith("vi")
              ? "Không phát hiện giọng nói. Vui lòng nhấn nút micro để thử lại."
              : "No speech was detected. Click the microphone button to try again.";
        }
        return lang.startsWith("ko")
          ? "음성 인식 중 오류가 발생했습니다. 다시 시도하거나 직접 입력해 주세요."
          : lang.startsWith("vi")
            ? "Đã xảy ra lỗi nhận dạng giọng nói. Vui lòng thử lại hoặc nhập trực tiếp."
            : "Speech recognition encountered an error. Please try again or type your answer.";
      },
      [],
    );

    const handleAutoSubmit = useCallback(async (combinedDraft: string) => {
      if (!combinedDraft.trim() || isSubmittingRef.current) return;
      const actualDurationSec = Math.max(
        1,
        timeLimitRef.current - timeLeftRef.current,
      );
      await submitAnswerFlowRef.current(
        combinedDraft,
        actualDurationSec,
        "COMPLETED",
        combinedDraft,
        true,
      );
    }, []);

    const loop = useRealtimeInterviewLoop({
      isInterviewStarted,
      currentQuestion,
      hasMoreQuestions,
      answerLanguage,
      phase,
      setPhase,
      tts,
      mediaStream,
      inputText,
      setInputText,
      interimTranscript,
      setInterimTranscript,
      onQuestionPresented: handleQuestionPresented,
      onAutoSubmit: handleAutoSubmit,
      getLocalizedError: getLocalizedSttError,
    });

    useEffect(() => {
      stopRecRef.current = loop.stopRecognitionImmediately;
    }, [loop.stopRecognitionImmediately]);

    // Ensure initial preview question is visible before clicking Start Interview
    const currentQuestionId = currentQuestion?.id;
    const currentQuestionContent = currentQuestion?.content;
    const currentQuestionTimeLimit = currentQuestion?.timeLimitSec;
    useEffect(() => {
      if (isInterviewStarted) return;
      if (currentQuestionId == null || currentQuestionContent == null) return;
      const timer = setTimeout(() => {
        const limit = currentQuestionTimeLimit || 180;
        timeLimitRef.current = limit;
        timeLeftRef.current = limit;
        setTimeLeft(limit);
        setMessages((prev) =>
          prev.length > 0
            ? prev
            : [
                {
                  id: `q-${currentQuestionId}`,
                  questionId: currentQuestionId,
                  sender: "interviewer",
                  text: currentQuestionContent,
                },
              ],
        );
      }, 0);
      return () => clearTimeout(timer);
    }, [
      isInterviewStarted,
      currentQuestionId,
      currentQuestionContent,
      currentQuestionTimeLimit,
    ]);

    // Internal-only smooth scroll inside messages dock (never scrolls outer window)
    useEffect(() => {
      if (isFirstRender.current) {
        isFirstRender.current = false;
        return;
      }
      const container = messagesContainerRef.current;
      if (container) {
        container.scrollTo({ top: container.scrollHeight, behavior: "smooth" });
      }
    }, [messages, isSubmitting, interimTranscript]);

    // Question countdown timer: ticks ONLY while candidate is actively answering (paused during TTS & submitting)
    const isTimerRunning =
      isInterviewStarted &&
      Boolean(currentQuestion) &&
      (phase === "LISTENING" || phase === "SILENCE_COUNTDOWN");

    useEffect(() => {
      if (!isTimerRunning) return;

      const timerInterval = setInterval(() => {
        setTimeLeft((prev) => (prev > 0 ? prev - 1 : 0));
      }, 1000);

      return () => clearInterval(timerInterval);
    }, [isTimerRunning]);

    // Trigger timeout submission when question countdown reaches 0 (only during active listening)
    useEffect(() => {
      if (!isInterviewStarted || !currentQuestion) return;
      if (phase !== "LISTENING" && phase !== "SILENCE_COUNTDOWN") return;
      if (timeLeft > 0) return;
      if (isSubmittingRef.current) return;
      if (timeoutHandledForQuestionRef.current === currentQuestion.id) return;

      timeoutHandledForQuestionRef.current = currentQuestion.id;

      const draft = [
        inputTextRef.current.trim(),
        interimTranscriptRef.current.trim(),
      ]
        .filter(Boolean)
        .join(" ");
      const textToSubmit = draft || tRef.current("transcript.timeout_text");

      void submitAnswerFlowRef.current(
        draft,
        timeLimitRef.current,
        "TIMEOUT",
        textToSubmit,
        Boolean(draft),
      );
    }, [timeLeft, isInterviewStarted, currentQuestion, phase]);

    const handleSubmit = async (e?: React.FormEvent) => {
      if (e) e.preventDefault();
      const combined = [inputText.trim(), interimTranscript.trim()]
        .filter(Boolean)
        .join(" ");
      if (!combined || isSubmittingRef.current) return;

      const actualDurationSec = Math.max(
        1,
        timeLimitRef.current - timeLeftRef.current,
      );

      await submitAnswerFlow(
        combined,
        actualDurationSec,
        "COMPLETED",
        combined,
        true,
      );
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (e.nativeEvent.isComposing || e.keyCode === 229) return;
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        void handleSubmit();
      }
    };

    const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      setInputText(e.target.value);
      loop.notifyUserTyping();
      if (loop.sttError) loop.clearSttError();
    };

    const isAutoClosing = phase === "CLOSING" || phase === "SAVING_VIDEO";
    const isFinalQuestion =
      totalQuestions != null &&
      currentQuestionNumber != null &&
      currentQuestionNumber >= totalQuestions;

    const submitDisabled =
      isSubmitting ||
      isAutoClosing ||
      !isInterviewStarted ||
      !currentQuestion ||
      !hasMoreQuestions;

    const combinedDraft = [inputText.trim(), interimTranscript.trim()]
      .filter(Boolean)
      .join(" ");

    const countdownSec = Math.max(1, Math.ceil(loop.silenceRemainingMs / 1000));

    return (
      <div className="flex flex-col h-[52vh] min-h-[340px] lg:flex-1 lg:h-full lg:min-h-0 bg-[#191c1f] rounded-[1.2rem_2rem_1.2rem_2rem] border border-white/[0.07] overflow-hidden">
        {/* Header bar */}
        <div className="shrink-0 flex items-center justify-between gap-2 px-4 sm:px-5 py-2.5 border-b border-white/5 bg-[#15181c]">
          <div className="flex items-center gap-2 min-w-0">
            <h4 className="text-sm text-[#cbc3d7] font-medium truncate">
              {t("transcript.live_chat")}
            </h4>
            {totalQuestions && totalQuestions > 0 ? (
              <span className="shrink-0 px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-[0.65rem] font-bold text-[#e1e2e7]/80">
                {t("transcript.question_progress", {
                  current: currentQuestionNumber || 1,
                  total: totalQuestions,
                })}
              </span>
            ) : null}
            {interviewerStyle && interviewerStyle !== "STANDARD" ? (
              <span className="hidden sm:inline-flex shrink-0 items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#7bd0ff]/10 border border-[#7bd0ff]/25 text-xs font-semibold text-[#7bd0ff]">
                <Building2 size={10} className="shrink-0" />
                {t(`session_setup.style_${interviewerStyle.toLowerCase()}`)}
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Auto <-> Manual Mode Toggle */}
            <button
              type="button"
              onClick={() => loop.setAutoMode(!loop.autoMode)}
              disabled={!loop.sttSupported || isAutoClosing}
              title={
                loop.autoMode
                  ? t("transcript.mode_auto_title")
                  : t("transcript.mode_manual_title")
              }
              className={`inline-flex min-h-8 items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff]/60 disabled:opacity-40 disabled:cursor-not-allowed ${
                loop.autoMode
                  ? "bg-[#cebdff]/15 text-[#cebdff] border-[#cebdff]/35 hover:bg-[#cebdff]/25"
                  : "bg-white/5 text-[#cbc3d7]/75 border-white/10 hover:bg-white/10"
              }`}
            >
              {loop.autoMode ? <Zap size={11} /> : <Hand size={11} />}
              <span>
                {loop.autoMode
                  ? t("transcript.mode_auto")
                  : t("transcript.mode_manual")}
              </span>
            </button>

            {/* Voice Gender Toggle (Female / Male) */}
            {tts.isSupported && (
              <button
                type="button"
                onClick={tts.toggleGender}
                disabled={isAutoClosing}
                title={t("transcript.voice_toggle_title")}
                className="hidden sm:inline-flex min-h-8 items-center px-2.5 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] text-[#cbc3d7]/85 hover:text-[#cebdff] border border-white/10 text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff]/60 disabled:opacity-40"
              >
                {tts.gender === "FEMALE"
                  ? t("transcript.voice_female")
                  : t("transcript.voice_male")}
              </button>
            )}

            {/* Speech Speed Cycle (0.9x / 1x / 1.15x) */}
            {tts.isSupported && (
              <button
                type="button"
                onClick={tts.cycleRate}
                disabled={isAutoClosing}
                title={t("transcript.speed_toggle_title")}
                className="hidden sm:inline-flex min-h-8 items-center px-2.5 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] text-[#cbc3d7]/85 hover:text-[#cebdff] border border-white/10 text-xs font-mono font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff]/60 disabled:opacity-40"
              >
                {tts.rate === 1 ? "1.0x" : `${tts.rate}x`}
              </button>
            )}

            {/* TTS Mute / Unmute */}
            {tts.isSupported && (
              <button
                type="button"
                onClick={tts.toggleMute}
                title={
                  tts.isMuted
                    ? t("transcript.tts_unmute")
                    : t("transcript.tts_mute")
                }
                aria-label={
                  tts.isMuted
                    ? t("transcript.tts_unmute")
                    : t("transcript.tts_mute")
                }
                className={`size-8 inline-flex items-center justify-center rounded-lg border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff]/60 ${
                  tts.isMuted
                    ? "bg-white/5 text-[#cbc3d7]/50 border-white/10 hover:text-[#e1e2e7]"
                    : "bg-[#cebdff]/10 text-[#cebdff] border-[#cebdff]/25 hover:bg-[#cebdff]/20"
                }`}
              >
                {tts.isMuted ? <VolumeX size={13} /> : <Volume2 size={13} />}
              </button>
            )}

            {/* Replay Current Question */}
            {tts.isSupported && (
              <button
                type="button"
                onClick={loop.replayQuestion}
                disabled={
                  !isInterviewStarted ||
                  !currentQuestion ||
                  isSubmitting ||
                  isAutoClosing ||
                  tts.isMuted
                }
                title={t("transcript.tts_replay")}
                aria-label={t("transcript.tts_replay")}
                className="size-8 inline-flex items-center justify-center rounded-lg bg-white/[0.04] text-[#cbc3d7]/75 border border-white/10 hover:bg-white/[0.08] hover:text-[#cebdff] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff]/60 disabled:opacity-35 disabled:cursor-not-allowed"
              >
                <RotateCcw size={13} />
              </button>
            )}

            {/* Question Countdown Badge */}
            <span
              className={`shrink-0 px-2.5 py-1 text-xs font-mono font-semibold tabular-nums rounded-lg border transition-colors ${
                isTimerRunning && timeLeft <= 10
                  ? "bg-red-500/20 text-red-400 border-red-500/40 animate-pulse"
                  : isTimerRunning && timeLeft <= 30
                    ? "bg-amber-500/15 text-amber-300 border-amber-500/35"
                    : "bg-[#cebdff]/10 text-[#cebdff] border-[#cebdff]/20"
              }`}
            >
              {timeLeft}s
            </span>
          </div>
        </div>

        {/* Scrollable Messages Feed */}
        <div
          ref={messagesContainerRef}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-3.5 space-y-3.5"
        >
          {messages.map((msg) => (
            <div key={msg.id} className="space-y-1">
              <div className="flex items-center gap-2">
                <p
                  className={`text-xs font-bold ${
                    msg.sender === "interviewer"
                      ? "text-[#cebdff]"
                      : "text-emerald-400"
                  }`}
                >
                  {msg.sender === "interviewer"
                    ? t("transcript.label_interviewer")
                    : t("transcript.label_me")}
                </p>
                {msg.polished && (
                  <span
                    title={t("transcript.polished_badge")}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#cebdff]/10 border border-[#cebdff]/20 text-[0.6rem] font-semibold text-[#cebdff]"
                  >
                    <Sparkles size={10} />
                    {t("transcript.polished_badge")}
                  </span>
                )}
              </div>
              <p
                className={`text-sm xl:text-[15px] leading-relaxed whitespace-pre-wrap break-words ${
                  msg.sender === "interviewer"
                    ? "text-[#e1e2e7]/90 italic"
                    : "text-[#e1e2e7] font-light"
                }`}
              >
                {msg.text}
              </p>
            </div>
          ))}

          {isSubmitting && !isAutoClosing && (
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/5 border border-white/10 text-xs text-[#cbc3d7]/85">
              <Loader2
                size={14}
                className="animate-spin text-[#cebdff] shrink-0"
              />
              <span>
                {isFinalQuestion
                  ? t("transcript.status_polishing_final")
                  : t("transcript.status_polishing")}
              </span>
            </div>
          )}

          {isAutoClosing && (
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-500/10 border border-emerald-400/30 text-xs text-emerald-300">
              <Loader2
                size={14}
                className="animate-spin text-emerald-400 shrink-0"
              />
              <span>
                {phase === "SAVING_VIDEO"
                  ? t("video.phase_saving_video")
                  : t("video.phase_closing")}
              </span>
            </div>
          )}
        </div>

        {/* Pinned Bottom Input & Real-Time Turn-Taking Dock */}
        <div className="shrink-0 border-t border-white/5 bg-[#13161a] px-4 py-2.5 space-y-2">
          {/* Real-Time Status Strip */}
          {isInterviewStarted && hasMoreQuestions && !isAutoClosing && (
            <>
              {(phase === "SPEAKING_QUESTION" || phase === "ECHO_COOLDOWN") && (
                <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[#cebdff]/10 border border-[#cebdff]/25 text-xs text-[#cebdff]">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="flex items-end gap-0.5 h-3 shrink-0">
                      <span className="w-0.5 h-2 bg-[#cebdff] rounded-full animate-pulse" />
                      <span className="w-0.5 h-3 bg-[#cebdff] rounded-full animate-pulse [animation-delay:120ms]" />
                      <span className="w-0.5 h-1.5 bg-[#cebdff] rounded-full animate-pulse [animation-delay:240ms]" />
                    </span>
                    <span className="truncate font-medium">
                      {t("transcript.status_ai_speaking")}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={loop.skipSpeakingAndListen}
                    className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#cebdff]/20 hover:bg-[#cebdff]/30 text-[#e1e2e7] text-[0.65rem] font-bold transition-colors cursor-pointer"
                  >
                    <FastForward size={11} />
                    {t("transcript.btn_answer_now")}
                  </button>
                </div>
              )}

              {phase === "SILENCE_COUNTDOWN" && loop.autoMode && (
                <div className="rounded-xl bg-amber-500/10 border border-amber-400/30 px-3 py-1.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-amber-200 truncate">
                      {t("transcript.status_countdown", { sec: countdownSec })}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={loop.holdMic}
                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/10 hover:bg-white/15 text-[#e1e2e7] text-[0.65rem] font-bold transition-colors cursor-pointer"
                      >
                        <Pause size={10} />
                        {t("transcript.btn_hold_mic")}
                      </button>
                    </div>
                  </div>
                  <div className="h-1 bg-black/40 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-amber-400 to-[#cebdff] transition-[width] duration-100 ease-linear"
                      style={{ width: `${loop.silenceProgress}%` }}
                    />
                  </div>
                </div>
              )}

              {phase === "LISTENING" && loop.autoMode && (
                <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-emerald-500/8 border border-emerald-400/20 text-xs">
                  {loop.isHoldingMic || loop.isTypingHold ? (
                    <>
                      <span className="text-amber-200/90 truncate font-medium">
                        {t("transcript.status_hold_mic_active")}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={loop.resumeAuto}
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 text-[0.65rem] font-bold transition-colors cursor-pointer"
                        >
                          <Play size={10} />
                          {t("transcript.btn_resume_auto")}
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center gap-2 min-w-0">
                        {/* Live Mic RMS Waveform */}
                        <span
                          className="flex items-end gap-0.5 h-3.5 w-4 shrink-0"
                          aria-hidden="true"
                        >
                          {[0.45, 0.9, 0.65, 1].map((weight, idx) => (
                            <span
                              key={idx}
                              className="w-0.5 rounded-full bg-emerald-400 transition-[height] duration-75"
                              style={{
                                height: `${Math.max(22, Math.round(loop.micLevel * weight * 100))}%`,
                              }}
                            />
                          ))}
                        </span>
                        <span className="text-emerald-300/90 truncate font-medium">
                          {t("transcript.status_listening_auto")}
                        </span>
                      </div>
                      {combinedDraft && (
                        <button
                          type="button"
                          onClick={loop.holdMic}
                          className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/5 hover:bg-white/10 text-[#cbc3d7] text-[0.65rem] font-semibold transition-colors cursor-pointer"
                        >
                          <Pause size={10} />
                          {t("transcript.btn_hold_mic")}
                        </button>
                      )}
                    </>
                  )}
                </div>
              )}

              {!loop.sttSupported && (
                <p className="text-[0.7rem] text-amber-300/80 px-2">
                  {t("transcript.stt_fallback_manual")}
                </p>
              )}
            </>
          )}

          {interimTranscript && (
            <p className="text-xs text-[#cebdff]/85 italic px-2 flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
              <span className="line-clamp-2 break-words">
                {interimTranscript}
              </span>
            </p>
          )}

          {loop.sttError && (
            <p className="text-xs text-amber-400 px-2" role="alert">
              {loop.sttError}
            </p>
          )}

          <form onSubmit={handleSubmit} className="flex items-end gap-2.5">
            <div className="relative flex-1 min-w-0">
              <div className="absolute top-3.5 left-3.5 flex items-center pointer-events-none">
                <MessageSquareText size={16} className="text-[#cbc3d7]/70" />
              </div>
              <textarea
                value={inputText}
                onChange={handleTextChange}
                onKeyDown={handleKeyDown}
                disabled={submitDisabled}
                rows={inputText.includes("\n") ? 2 : 1}
                placeholder={
                  !hasMoreQuestions || isAutoClosing
                    ? t("transcript.placeholder_all_done")
                    : loop.autoMode && isInterviewStarted
                      ? t("transcript.placeholder_auto")
                      : loop.isListening
                        ? t("transcript.placeholder_listening")
                        : t("transcript.placeholder_default")
                }
                className="w-full block bg-[#0c0e12] border border-white/10 rounded-xl py-2.5 pl-11 pr-4 text-sm text-[#e1e2e7] max-h-24 focus-visible:ring-2 focus-visible:ring-[#cebdff]/40 focus-visible:border-[#cebdff]/50 transition-colors outline-none disabled:opacity-50 resize-none overflow-y-auto"
              />
            </div>

            <motion.button
              type="button"
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={loop.toggleManualMic}
              disabled={!isInterviewStarted || submitDisabled || !loop.sttSupported}
              className={`size-11 sm:size-12 shrink-0 rounded-xl flex items-center justify-center transition-colors cursor-pointer border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff]/60 ${
                loop.isListening
                  ? "bg-emerald-500 text-white border-emerald-400/40 animate-pulse"
                  : "bg-white/5 text-[#cebdff] hover:bg-white/10 border-white/10"
              } disabled:opacity-40 disabled:cursor-not-allowed`}
              title={
                loop.isListening
                  ? t("transcript.title_listening_stop")
                  : t("transcript.title_listening_start")
              }
            >
              {loop.isListening ? <MicOff size={16} /> : <Mic size={16} />}
            </motion.button>

            <button
              type="submit"
              disabled={submitDisabled || !combinedDraft}
              className="shrink-0 min-h-11 px-4 sm:px-5 py-2.5 sm:py-3 bg-[#cebdff] text-[#31057e] font-semibold rounded-xl text-sm flex items-center gap-2 hover:bg-[#d8ccff] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff]/60 focus-visible:ring-offset-2 focus-visible:ring-offset-[#13161a] disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {t("transcript.submit")} <Send size={14} />
            </button>
          </form>
        </div>
      </div>
    );
  },
);

Transcript.displayName = "Transcript";

export default Transcript;
