import { memo, useState, useEffect, useRef, useCallback } from "react";
import { motion } from "motion/react";
import { Loader2, Mic, MicOff, Send, Sparkles } from "lucide-react";
import { useTranslation } from "react-i18next";
import { answerService } from "../../../services/answerService";
import { useInterviewRecording } from "../../../contexts/useInterviewRecording";
import type { QuestionResponse, AnswerLanguage } from "../../../types";

const STT_LANG_MAP: Record<AnswerLanguage, string> = {
  KOREAN: "ko-KR",
  ENGLISH: "en-US",
  VIETNAMESE: "vi-VN",
};

interface Message {
  id: string;
  sender: "interviewer" | "user";
  text: string;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
  message?: string;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

interface SpeechRecognitionWindow extends Window {
  SpeechRecognition?: new () => SpeechRecognitionLike;
  webkitSpeechRecognition?: new () => SpeechRecognitionLike;
}

interface TranscriptProps {
  isInterviewStarted?: boolean;
  currentQuestion?: QuestionResponse | null;
  hasMoreQuestions?: boolean;
  answerLanguage?: AnswerLanguage;
  currentQuestionNumber?: number;
  totalQuestions?: number;
  onQuestionAnswered?: () => void | Promise<void>;
}

const Transcript = memo(
  ({
    isInterviewStarted = false,
    currentQuestion = null,
    hasMoreQuestions = true,
    answerLanguage = "KOREAN",
    currentQuestionNumber,
    totalQuestions,
    onQuestionAnswered,
  }: TranscriptProps) => {
    const [inputText, setInputText] = useState("");
    const [interimTranscript, setInterimTranscript] = useState("");
    const [sttError, setSttError] = useState<string | null>(null);
    const [isListening, setIsListening] = useState(false);
    const [timeLeft, setTimeLeft] = useState(120);
    const [messages, setMessages] = useState<Message[]>([]);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
    const messagesContainerRef = useRef<HTMLDivElement>(null);
  const isFirstRender = useRef(true);
  const timeLimitRef = useRef(120);
  const timeoutHandledForQuestionRef = useRef<number | null>(null);
  const isSubmittingRef = useRef(false);
  const inputTextRef = useRef("");
  const interimTranscriptRef = useRef("");

  const {
    isRecording,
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

  const submitAnswerFlow = useCallback(
    async (
      transcript: string,
      durationSec: number,
      completionStatus: "COMPLETED" | "SKIPPED" | "TIMEOUT",
      displayText: string,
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

      try {
        const nonverbalMetrics = peekNonverbalSummary();

        await answerService.submitAnswer({
          questionId: currentQuestion.id,
          transcript,
          durationSec,
          completionStatus,
          nonverbalMetrics,
        });

        clearNonverbalSamples();
        markQuestionStart();

        setMessages((prev) => [
          ...prev,
          {
            id: `${currentQuestion.id}-${Date.now()}`,
            sender: "user",
            text: displayText,
          },
        ]);

        setInputText("");
        setInterimTranscript("");
        setSttError(null);
        inputTextRef.current = "";
        interimTranscriptRef.current = "";

        if (recognitionRef.current) {
          try {
            recognitionRef.current.stop();
          } catch {
            /* ignore */
          }
        }
        setIsListening(false);

        const limit = timeLimitRef.current;
        setTimeLeft(limit);

        if (hasMoreQuestions) {
          await onQuestionAnswered?.();
        }
      } catch (err) {
        console.error("Failed to submit answer:", err);
        timeoutHandledForQuestionRef.current = null;
        if (completionStatus === "TIMEOUT") {
          setTimeLeft(5);
        }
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
      markQuestionStart,
      hasMoreQuestions,
      onQuestionAnswered,
    ],
  );

  const submitAnswerFlowRef = useRef(submitAnswerFlow);
  useEffect(() => {
    submitAnswerFlowRef.current = submitAnswerFlow;
  }, [submitAnswerFlow]);

  const currentQuestionId = currentQuestion?.id;
  const currentQuestionContent = currentQuestion?.content;
  const currentQuestionTimeLimit = currentQuestion?.timeLimitSec;

  useEffect(() => {
    if (currentQuestionId == null || currentQuestionContent == null) return;

    const limit = currentQuestionTimeLimit || 120;
    timeLimitRef.current = limit;
    setTimeLeft(limit);
    setInterimTranscript("");
    setSttError(null);

    timeoutHandledForQuestionRef.current = null;

    setMessages([
      {
        id: `q-${currentQuestionId}`,
        sender: "interviewer",
        text: currentQuestionContent,
      },
    ]);
  }, [currentQuestionId, currentQuestionContent, currentQuestionTimeLimit]);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    const container = messagesContainerRef.current;
    if (container) {
      container.scrollTo({ top: container.scrollHeight, behavior: "smooth" });
    }
  }, [messages, isSubmitting]);

  // Countdown interval — does NOT depend on timeLeft so interval isn't recreated every second
  useEffect(() => {
    if (!isInterviewStarted || !currentQuestion) return;

    const timerInterval = setInterval(() => {
      setTimeLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);

    return () => clearInterval(timerInterval);
  }, [isInterviewStarted, currentQuestion]);

  // Trigger timeout submission when countdown reaches 0
  useEffect(() => {
    if (!isInterviewStarted || !currentQuestion) return;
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
    );
  }, [timeLeft, isInterviewStarted, currentQuestion]);

  useEffect(() => {
    const recognitionWindow = window as SpeechRecognitionWindow;
    const SpeechRecognitionCtor =
      recognitionWindow.SpeechRecognition ||
      recognitionWindow.webkitSpeechRecognition;

    if (!SpeechRecognitionCtor) return;

    const rec = new SpeechRecognitionCtor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = STT_LANG_MAP[answerLanguage] || "ko-KR";

    rec.onresult = (event: SpeechRecognitionEventLike) => {
      let finalResult = "";
      let interimResult = "";
      for (let i = event.resultIndex; i < event.results.length; ++i) {
        const chunk = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalResult += chunk;
        } else {
          interimResult += chunk;
        }
      }
      setInterimTranscript(interimResult.trim());
      if (finalResult.trim()) {
        const trimmed = finalResult.trim();
        setInputText((prev) =>
          prev ? `${prev.trimEnd()} ${trimmed}` : trimmed,
        );
      }
      setSttError(null);
    };

    rec.onerror = (e: SpeechRecognitionErrorEventLike) => {
      console.error("Speech recognition error:", e.error, e.message);
      setIsListening(false);
      setInterimTranscript("");

      if (
        e.error === "not-allowed" ||
        e.error === "service-not-allowed" ||
        e.error === "audio-capture"
      ) {
        setSttError(tRef.current("video.alert_recording_failed"));
      } else if (e.error === "no-speech") {
        const lang = i18nLangRef.current;
        setSttError(
          lang.startsWith("ko")
            ? "음성이 감지되지 않았습니다. 마이크 버튼을 다시 눌러 말씀해 주세요."
            : lang.startsWith("vi")
              ? "Không phát hiện giọng nói. Vui lòng nhấn nút micro để thử lại."
              : "No speech was detected. Click the microphone button to try again.",
        );
      } else if (e.error !== "aborted") {
        const lang = i18nLangRef.current;
        setSttError(
          lang.startsWith("ko")
            ? "음성 인식 중 오류가 발생했습니다. 다시 시도하거나 직접 입력해 주세요."
            : lang.startsWith("vi")
              ? "Đã xảy ra lỗi nhận dạng giọng nói. Vui lòng thử lại hoặc nhập trực tiếp."
              : "Speech recognition encountered an error. Please try again or type your answer.",
        );
      }
    };

    rec.onend = () => {
      setIsListening(false);
      setInterimTranscript("");
    };

    recognitionRef.current = rec;

    return () => {
      try {
        rec.abort();
      } catch {
        /* ignore */
      }
      setInterimTranscript("");
    };
  }, [answerLanguage]);

  const toggleListening = () => {
    if (!recognitionRef.current) {
      alert(t("transcript.alert_stt_not_supported"));
      return;
    }

    if (isListening) {
      recognitionRef.current.stop();
      setIsListening(false);
      setInterimTranscript("");
    } else {
      setSttError(null);
      try {
        recognitionRef.current.start();
        setIsListening(true);
      } catch (err) {
        console.error("Failed to start speech recognition:", err);
        setIsListening(false);
        setSttError(t("video.alert_recording_failed"));
      }
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const combined = [inputText.trim(), interimTranscript.trim()]
      .filter(Boolean)
      .join(" ");
    if (!combined || isSubmittingRef.current) return;

    const actualDurationSec = Math.max(1, timeLimitRef.current - timeLeft);

    await submitAnswerFlow(
      combined,
      actualDurationSec,
      "COMPLETED",
      combined,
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
    if (sttError) setSttError(null);
  };

  const submitDisabled =
    isSubmitting ||
    !isInterviewStarted ||
    !currentQuestion ||
    !hasMoreQuestions;

  return (
    <div className="flex flex-col h-[52vh] min-h-[340px] lg:flex-1 lg:h-full lg:min-h-0 bg-[#191c1f] rounded-[1.75rem] xl:rounded-[2rem] border border-[#494454]/15 shadow-[0_0_40px_0_rgba(206,189,255,0.05)] overflow-hidden">
      {/* Header bar */}
      <div className="shrink-0 flex items-center justify-between gap-3 px-5 py-3 border-b border-white/5 bg-[#15181c]">
        <div className="flex items-center gap-2.5 min-w-0">
          <h4 className="text-[0.65rem] uppercase tracking-[0.2em] text-[#cbc3d7]/70 font-bold truncate">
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
        </div>
        <span
          className={`shrink-0 px-3 py-1 text-[0.65rem] font-mono font-bold uppercase rounded-full border transition-colors ${
            isInterviewStarted && timeLeft <= 10
              ? "bg-red-500/20 text-red-400 border-red-500/40 animate-pulse"
              : isInterviewStarted && timeLeft <= 30
                ? "bg-amber-500/15 text-amber-300 border-amber-500/35"
                : "bg-[#cebdff]/10 text-[#cebdff] border-[#cebdff]/20"
          }`}
        >
          {timeLeft}s
        </span>
      </div>

      {/* Scrollable Messages Feed */}
      <div
        ref={messagesContainerRef}
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4 space-y-4"
      >
        {messages.map((msg) => (
          <div key={msg.id} className="space-y-1.5">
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

        {isSubmitting && (
          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/5 border border-white/10 text-xs text-[#cbc3d7]/80">
            <Loader2 size={14} className="animate-spin text-[#cebdff] shrink-0" />
            <span>{t("transcript.submitting_next")}</span>
          </div>
        )}
      </div>

      {/* Pinned Bottom Input Dock */}
      <div className="shrink-0 border-t border-white/5 bg-[#13161a] px-4 py-3 space-y-2">
        {interimTranscript && (
          <p className="text-xs text-[#cebdff]/80 italic px-2 flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-red-400 animate-pulse shrink-0" />
            <span className="line-clamp-2 break-words">{interimTranscript}</span>
          </p>
        )}

        {sttError && (
          <p className="text-xs text-amber-400 px-2" role="alert">
            {sttError}
          </p>
        )}

        <form onSubmit={handleSubmit} className="flex items-end gap-2.5">
          <div className="relative flex-1 min-w-0">
            <div className="absolute top-3.5 left-3.5 flex items-center pointer-events-none">
              <Sparkles size={16} className="text-[#cebdff]" />
            </div>
            <textarea
              value={inputText}
              onChange={handleTextChange}
              onKeyDown={handleKeyDown}
              disabled={submitDisabled}
              rows={inputText.includes("\n") ? 2 : 1}
              placeholder={
                !hasMoreQuestions
                  ? t("transcript.placeholder_all_done")
                  : isListening
                    ? t("transcript.placeholder_listening")
                    : t("transcript.placeholder_default")
              }
              className="w-full block bg-[#191c1f] border border-[#494454]/20 rounded-xl py-3 pl-11 pr-4 text-sm text-[#e1e2e7] max-h-24 focus:ring-2 focus:ring-[#cebdff]/20 focus:border-[#cebdff]/30 transition-all outline-none disabled:opacity-50 resize-none overflow-y-auto"
            />
          </div>

          <motion.button
            type="button"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={toggleListening}
            disabled={!isInterviewStarted || submitDisabled}
            className={`shrink-0 p-3 rounded-full flex items-center justify-center transition-all cursor-pointer border ${
              isListening
                ? "bg-red-500 text-white border-red-400/30 animate-pulse"
                : "bg-white/5 text-[#cebdff] hover:bg-white/10 border-white/10"
            } disabled:opacity-40 disabled:cursor-not-allowed`}
            title={
              isListening
                ? t("transcript.title_listening_stop")
                : t("transcript.title_listening_start")
            }
          >
            {isListening ? <MicOff size={16} /> : <Mic size={16} />}
          </motion.button>

          <button
            type="submit"
            disabled={
              submitDisabled ||
              (!inputText.trim() && !interimTranscript.trim())
            }
            className="shrink-0 px-5 py-3 bg-[#9b7fed] text-[#31057e] font-bold rounded-full text-xs uppercase tracking-widest flex items-center gap-2 hover:brightness-110 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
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
