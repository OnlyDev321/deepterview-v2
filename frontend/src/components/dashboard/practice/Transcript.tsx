import { useState, useEffect, useRef, useCallback } from "react";
import { motion } from "motion/react";
import { Mic, MicOff, Send, Sparkles } from "lucide-react";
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
  onQuestionAnswered?: () => void | Promise<void>;
}

const Transcript = ({
  isInterviewStarted = false,
  currentQuestion = null,
  hasMoreQuestions = true,
  answerLanguage = "KOREAN",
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
  const messagesEndRef = useRef<HTMLDivElement>(null);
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
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "nearest",
    });
  }, [messages]);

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
      textToSubmit,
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
    <div className="space-y-6">
      <div className="space-y-2">
        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3 relative group">
          <div className="relative flex-1">
            <div className="absolute inset-y-0 left-5 flex items-center pointer-events-none">
              <Sparkles size={18} className="text-[#cebdff]" />
            </div>
            <textarea
              value={inputText}
              onChange={handleTextChange}
              onKeyDown={handleKeyDown}
              disabled={submitDisabled}
              rows={1}
              placeholder={
                !hasMoreQuestions
                  ? t("transcript.placeholder_all_done")
                  : isListening
                    ? t("transcript.placeholder_listening")
                    : t("transcript.placeholder_default")
              }
              className="w-full bg-[#191c1f] border border-[#494454]/20 rounded-xl py-5 pl-14 pr-5 text-sm text-[#e1e2e7] focus:ring-2 focus:ring-[#cebdff]/20 focus:border-[#cebdff]/30 transition-all outline-none disabled:opacity-50 resize-none overflow-y-auto"
            />
          </div>

          <div className="flex items-center justify-end gap-2 shrink-0">
            <motion.button
              type="button"
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              onClick={toggleListening}
              disabled={!isInterviewStarted || submitDisabled}
              className={`p-4 rounded-full flex items-center justify-center transition-all cursor-pointer border ${
                isListening
                  ? "bg-red-500 text-white border-red-400/30 animate-pulse"
                  : "bg-white/5 text-[#cebdff] hover:bg-white/10 border-white/10"
              } disabled:opacity-40 disabled:cursor-not-allowed`}
              title={isListening ? t("transcript.title_listening_stop") : t("transcript.title_listening_start")}
            >
              {isListening ? <MicOff size={16} /> : <Mic size={16} />}
            </motion.button>

            <button
              type="submit"
              disabled={
                submitDisabled ||
                (!inputText.trim() && !interimTranscript.trim())
              }
              className="px-6 py-4 bg-[#9b7fed] text-[#31057e] font-bold rounded-full text-xs uppercase tracking-widest flex items-center gap-2 hover:brightness-110 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {t("transcript.submit")} <Send size={14} />
            </button>
          </div>
        </form>

        {interimTranscript && (
          <p className="text-xs text-[#cebdff]/80 italic px-3 flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-red-400 animate-pulse shrink-0" />
            <span>{interimTranscript}</span>
          </p>
        )}

        {sttError && (
          <p className="text-xs text-amber-400 px-3" role="alert">
            {sttError}
          </p>
        )}
      </div>

      <div className="bg-[#191c1f] rounded-[2rem] p-8 border border-[#494454]/10 shadow-[0_0_40px_0_rgba(206,189,255,0.05)]">
        <div className="flex items-center justify-between mb-8">
          <h4 className="text-[0.65rem] uppercase tracking-[0.2em] text-[#cbc3d7]/60 font-bold">
            {t("transcript.live_chat")}
          </h4>
          <div className="flex gap-2">
            <span className="px-3 py-1 bg-[#cebdff]/10 text-[#cebdff] text-[0.6rem] font-bold uppercase rounded-full border border-[#cebdff]/20">
              {timeLeft}s
            </span>
          </div>
        </div>

        <div className="space-y-6 max-h-[300px] overflow-y-auto pr-4 custom-scrollbar">
          {messages.map((msg) => (
            <div key={msg.id} className="space-y-2">
              <p
                className={`text-sm font-bold ${
                  msg.sender === "interviewer"
                    ? "text-[#cebdff]"
                    : "text-emerald-400"
                }`}
              >
                {msg.sender === "interviewer" ? t("transcript.label_interviewer") : t("transcript.label_me")}
              </p>
              <p
                className={`leading-relaxed ${
                  msg.sender === "interviewer"
                    ? "text-[#e1e2e7]/80 italic"
                    : "text-[#e1e2e7] text-lg font-light"
                }`}
              >
                {msg.text}
              </p>
            </div>
          ))}
          <div ref={messagesEndRef} />
        </div>
      </div>
    </div>
  );
};

export default Transcript;
