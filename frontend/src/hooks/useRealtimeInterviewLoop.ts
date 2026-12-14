import { useCallback, useEffect, useRef, useState } from "react";
import type { AnswerLanguage, QuestionResponse } from "../types";
import type { InterviewerSpeechController } from "./useInterviewerSpeech";
import { useMicVolumeMeter } from "./useMicVolumeMeter";

export type InterviewPhase =
  | "IDLE"
  | "SPEAKING_QUESTION"
  | "ECHO_COOLDOWN"
  | "LISTENING"
  | "SILENCE_COUNTDOWN"
  | "SUBMITTING"
  | "CLOSING"
  | "SAVING_VIDEO";

const STT_LANG_MAP: Record<AnswerLanguage, string> = {
  KOREAN: "ko-KR",
  ENGLISH: "en-US",
  VIETNAMESE: "vi-VN",
};

const AUTO_MODE_STORAGE_KEY = "deepterview.realtimeAutoMode";
const ECHO_COOLDOWN_MS = 350;
const SILENCE_TRIGGER_DELAY_MS = 700;
export const SILENCE_TOTAL_MS = 3500;
const SILENCE_COUNTDOWN_SPAN_MS = SILENCE_TOTAL_MS - SILENCE_TRIGGER_DELAY_MS; // 2800ms
const RMS_EXTEND_CAP_MS = 1500;
const STT_RESTART_DELAY_MS = 180;
const MAX_CONSECUTIVE_STT_ERRORS = 4;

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

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === "undefined") return null;
  const w = window as SpeechRecognitionWindow;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function readInitialAutoMode(sttSupported: boolean): boolean {
  if (!sttSupported) return false;
  try {
    const saved = localStorage.getItem(AUTO_MODE_STORAGE_KEY);
    if (saved === "false") return false;
    return true;
  } catch {
    return true;
  }
}

function hasEnoughSpeechForAutoSubmit(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  if (trimmed.length >= 6) return true;
  const words = trimmed.split(/\s+/).filter(Boolean);
  return words.length >= 2;
}

export interface UseRealtimeInterviewLoopParams {
  isInterviewStarted: boolean;
  currentQuestion: QuestionResponse | null;
  hasMoreQuestions: boolean;
  answerLanguage: AnswerLanguage;
  phase: InterviewPhase;
  setPhase: (phase: InterviewPhase) => void;
  tts: InterviewerSpeechController;
  mediaStream: MediaStream | null;
  inputText: string;
  setInputText: React.Dispatch<React.SetStateAction<string>>;
  interimTranscript: string;
  setInterimTranscript: React.Dispatch<React.SetStateAction<string>>;
  onQuestionPresented: (question: QuestionResponse) => void;
  onAutoSubmit: (combinedDraft: string) => void | Promise<void>;
  getLocalizedError: (
    kind: "permission" | "no-speech" | "generic",
  ) => string;
}

export interface RealtimeInterviewLoopController {
  sttSupported: boolean;
  autoMode: boolean;
  setAutoMode: (next: boolean) => void;
  isListening: boolean;
  isHoldingMic: boolean;
  isTypingHold: boolean;
  silenceRemainingMs: number;
  silenceProgress: number; // 0..100 (100 -> 0 while counting down)
  sttError: string | null;
  clearSttError: () => void;
  micLevel: number;
  toggleManualMic: () => void;
  skipSpeakingAndListen: () => void;
  replayQuestion: () => void;
  holdMic: () => void;
  resumeAuto: () => void;
  notifyUserTyping: () => void;
  stopRecognitionImmediately: () => void;
}

export function useRealtimeInterviewLoop({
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
  onQuestionPresented,
  onAutoSubmit,
  getLocalizedError,
}: UseRealtimeInterviewLoopParams): RealtimeInterviewLoopController {
  const [sttSupported] = useState<boolean>(
    () => getSpeechRecognitionCtor() !== null,
  );
  const [autoMode, setAutoModeState] = useState<boolean>(() =>
    readInitialAutoMode(getSpeechRecognitionCtor() !== null),
  );
  const [isListening, setIsListening] = useState(false);
  const [isHoldingMic, setIsHoldingMic] = useState(false);
  const [isTypingHold, setIsTypingHold] = useState(false);
  const [silenceRemainingMs, setSilenceRemainingMs] = useState(0);
  const [sttError, setSttError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const recognitionRunningRef = useRef(false);
  const phaseRef = useRef<InterviewPhase>(phase);
  const autoModeRef = useRef<boolean>(autoMode);
  const isInterviewStartedRef = useRef<boolean>(isInterviewStarted);
  const currentQuestionRef = useRef<QuestionResponse | null>(currentQuestion);
  const inputTextRef = useRef<string>(inputText);
  const interimTranscriptRef = useRef<string>(interimTranscript);
  const isHoldingMicRef = useRef<boolean>(isHoldingMic);
  const isTypingHoldRef = useRef<boolean>(isTypingHold);
  const lastSpeechAtRef = useRef<number>(0);
  const lastSttEventAtRef = useRef<number>(0);
  const hasSpokenThisTurnRef = useRef<boolean>(false);
  const consecutiveErrorCountRef = useRef<number>(0);
  const spokenQuestionIdRef = useRef<number | null>(null);
  const echoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sttRestartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoSubmitTriggeredForQuestionRef = useRef<number | null>(null);
  const ttsRef = useRef(tts);
  const onQuestionPresentedRef = useRef(onQuestionPresented);
  const onAutoSubmitRef = useRef(onAutoSubmit);
  const getLocalizedErrorRef = useRef(getLocalizedError);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    autoModeRef.current = autoMode;
  }, [autoMode]);

  useEffect(() => {
    isInterviewStartedRef.current = isInterviewStarted;
  }, [isInterviewStarted]);

  useEffect(() => {
    currentQuestionRef.current = currentQuestion;
  }, [currentQuestion]);

  useEffect(() => {
    inputTextRef.current = inputText;
  }, [inputText]);

  useEffect(() => {
    interimTranscriptRef.current = interimTranscript;
  }, [interimTranscript]);

  useEffect(() => {
    isHoldingMicRef.current = isHoldingMic;
  }, [isHoldingMic]);

  useEffect(() => {
    isTypingHoldRef.current = isTypingHold;
  }, [isTypingHold]);

  useEffect(() => {
    ttsRef.current = tts;
  }, [tts]);

  useEffect(() => {
    onQuestionPresentedRef.current = onQuestionPresented;
  }, [onQuestionPresented]);

  useEffect(() => {
    onAutoSubmitRef.current = onAutoSubmit;
  }, [onAutoSubmit]);

  useEffect(() => {
    getLocalizedErrorRef.current = getLocalizedError;
  }, [getLocalizedError]);

  const isMeterActive =
    isInterviewStarted &&
    (phase === "LISTENING" || phase === "SILENCE_COUNTDOWN") &&
    (isListening || autoMode);

  const { level: micLevel, isVoiceActiveRef } = useMicVolumeMeter(
    mediaStream,
    isMeterActive,
  );

  const clearTimers = useCallback(() => {
    if (echoTimerRef.current !== null) {
      clearTimeout(echoTimerRef.current);
      echoTimerRef.current = null;
    }
    if (sttRestartTimerRef.current !== null) {
      clearTimeout(sttRestartTimerRef.current);
      sttRestartTimerRef.current = null;
    }
  }, []);

  const stopRecognitionImmediately = useCallback(() => {
    if (sttRestartTimerRef.current !== null) {
      clearTimeout(sttRestartTimerRef.current);
      sttRestartTimerRef.current = null;
    }
    const rec = recognitionRef.current;
    recognitionRunningRef.current = false;
    setIsListening(false);
    setInterimTranscript("");
    interimTranscriptRef.current = "";
    if (rec) {
      try {
        rec.abort();
      } catch {
        try {
          rec.stop();
        } catch {
          /* ignore */
        }
      }
    }
  }, [setInterimTranscript]);

  const startRecognitionSafe = useCallback(() => {
    const rec = recognitionRef.current;
    if (!rec) return;
    if (recognitionRunningRef.current) return;
    if (!isInterviewStartedRef.current || !currentQuestionRef.current) return;
    if (
      phaseRef.current !== "LISTENING" &&
      phaseRef.current !== "SILENCE_COUNTDOWN"
    ) {
      return;
    }

    try {
      rec.start();
      recognitionRunningRef.current = true;
      setIsListening(true);
      setSttError(null);
    } catch (err) {
      // InvalidStateError happens if browser still considers recognition active
      if (err instanceof DOMException && err.name === "InvalidStateError") {
        recognitionRunningRef.current = true;
        setIsListening(true);
      } else {
        console.warn("SpeechRecognition start failed:", err);
        recognitionRunningRef.current = false;
        setIsListening(false);
      }
    }
  }, []);

  const enterListeningPhase = useCallback(
    (shouldAutoStartMic: boolean) => {
      if (!isInterviewStartedRef.current || !currentQuestionRef.current) return;
      phaseRef.current = "LISTENING";
      setPhase("LISTENING");
      setSilenceRemainingMs(0);
      if (shouldAutoStartMic) {
        startRecognitionSafe();
      }
    },
    [setPhase, startRecognitionSafe],
  );

  const speakQuestionAndTransition = useCallback(
    (question: QuestionResponse) => {
      clearTimers();
      stopRecognitionImmediately();

      const targetQuestionId = question.id;
      phaseRef.current = "SPEAKING_QUESTION";
      setPhase("SPEAKING_QUESTION");
      setSilenceRemainingMs(0);

      ttsRef.current.speak(question.content, {
        lang: answerLanguage,
        onEnd: () => {
          if (
            !isInterviewStartedRef.current ||
            currentQuestionRef.current?.id !== targetQuestionId ||
            phaseRef.current !== "SPEAKING_QUESTION"
          ) {
            return;
          }

          if (autoModeRef.current) {
            phaseRef.current = "ECHO_COOLDOWN";
            setPhase("ECHO_COOLDOWN");
            echoTimerRef.current = setTimeout(() => {
              echoTimerRef.current = null;
              if (
                !isInterviewStartedRef.current ||
                currentQuestionRef.current?.id !== targetQuestionId ||
                phaseRef.current !== "ECHO_COOLDOWN"
              ) {
                return;
              }
              enterListeningPhase(true);
            }, ECHO_COOLDOWN_MS);
          } else {
            enterListeningPhase(false);
          }
        },
      });
    },
    [answerLanguage, clearTimers, enterListeningPhase, setPhase, stopRecognitionImmediately],
  );

  // Setup Web Speech Recognition instance per language
  useEffect(() => {
    const SpeechRecognitionCtor = getSpeechRecognitionCtor();
    if (!SpeechRecognitionCtor) return;

    const rec = new SpeechRecognitionCtor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = STT_LANG_MAP[answerLanguage] || "ko-KR";

    rec.onresult = (event: SpeechRecognitionEventLike) => {
      // Strict anti-echo guard: ignore any transcript arriving outside listening phases
      if (
        phaseRef.current !== "LISTENING" &&
        phaseRef.current !== "SILENCE_COUNTDOWN"
      ) {
        return;
      }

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

      const trimmedInterim = interimResult.trim();
      const trimmedFinal = finalResult.trim();

      setInterimTranscript(trimmedInterim);
      interimTranscriptRef.current = trimmedInterim;

      if (trimmedFinal) {
        setInputText((prev) => {
          const next = prev ? `${prev.trimEnd()} ${trimmedFinal}` : trimmedFinal;
          inputTextRef.current = next;
          return next;
        });
      }

      if (trimmedFinal || trimmedInterim) {
        const now = Date.now();
        lastSpeechAtRef.current = now;
        lastSttEventAtRef.current = now;
        hasSpokenThisTurnRef.current = true;
        consecutiveErrorCountRef.current = 0;
        setSttError(null);

        if (phaseRef.current === "SILENCE_COUNTDOWN") {
          phaseRef.current = "LISTENING";
          setPhase("LISTENING");
          setSilenceRemainingMs(0);
        }
      }
    };

    rec.onerror = (e: SpeechRecognitionErrorEventLike) => {
      if (e.error === "aborted") {
        recognitionRunningRef.current = false;
        setIsListening(false);
        return;
      }

      // In auto mode, Chrome periodically emits "no-speech" during quiet pauses — handle silently and let onend restart
      if (e.error === "no-speech" && autoModeRef.current) {
        recognitionRunningRef.current = false;
        setIsListening(false);
        return;
      }

      console.error("Speech recognition error:", e.error, e.message);
      recognitionRunningRef.current = false;
      setIsListening(false);
      setInterimTranscript("");
      interimTranscriptRef.current = "";

      if (
        e.error === "not-allowed" ||
        e.error === "service-not-allowed" ||
        e.error === "audio-capture"
      ) {
        setSttError(getLocalizedErrorRef.current("permission"));
        // Gracefully fall back to manual mode when mic permission is denied
        if (autoModeRef.current) {
          autoModeRef.current = false;
          setAutoModeState(false);
        }
      } else if (e.error === "no-speech") {
        setSttError(getLocalizedErrorRef.current("no-speech"));
      } else {
        consecutiveErrorCountRef.current += 1;
        setSttError(getLocalizedErrorRef.current("generic"));
      }
    };

    rec.onend = () => {
      recognitionRunningRef.current = false;
      setIsListening(false);
      setInterimTranscript("");
      interimTranscriptRef.current = "";

      const shouldAutoRestart =
        autoModeRef.current &&
        isInterviewStartedRef.current &&
        currentQuestionRef.current !== null &&
        (phaseRef.current === "LISTENING" ||
          phaseRef.current === "SILENCE_COUNTDOWN") &&
        consecutiveErrorCountRef.current < MAX_CONSECUTIVE_STT_ERRORS;

      if (shouldAutoRestart) {
        if (sttRestartTimerRef.current !== null) {
          clearTimeout(sttRestartTimerRef.current);
        }
        sttRestartTimerRef.current = setTimeout(() => {
          sttRestartTimerRef.current = null;
          if (
            autoModeRef.current &&
            isInterviewStartedRef.current &&
            currentQuestionRef.current !== null &&
            (phaseRef.current === "LISTENING" ||
              phaseRef.current === "SILENCE_COUNTDOWN")
          ) {
            startRecognitionSafe();
          }
        }, STT_RESTART_DELAY_MS);
      }
    };

    recognitionRef.current = rec;

    return () => {
      if (sttRestartTimerRef.current !== null) {
        clearTimeout(sttRestartTimerRef.current);
        sttRestartTimerRef.current = null;
      }
      recognitionRunningRef.current = false;
      try {
        rec.abort();
      } catch {
        /* ignore */
      }
      recognitionRef.current = null;
    };
  }, [answerLanguage, setInputText, setInterimTranscript, setPhase, startRecognitionSafe]);

  // Present & speak each new question once interview is active
  const currentQuestionId = currentQuestion?.id ?? null;
  useEffect(() => {
    if (!isInterviewStarted || !currentQuestion || !hasMoreQuestions) {
      if (!isInterviewStarted) {
        spokenQuestionIdRef.current = null;
        autoSubmitTriggeredForQuestionRef.current = null;
      }
      return;
    }

    if (spokenQuestionIdRef.current === currentQuestion.id) {
      return;
    }

    spokenQuestionIdRef.current = currentQuestion.id;
    autoSubmitTriggeredForQuestionRef.current = null;
    lastSpeechAtRef.current = 0;
    lastSttEventAtRef.current = 0;
    hasSpokenThisTurnRef.current = false;
    consecutiveErrorCountRef.current = 0;

    // Schedule turn start cleanly via macrotask so state updates happen asynchronously outside the effect body
    const questionSnapshot = currentQuestion;
    const kickTimer = setTimeout(() => {
      if (
        !isInterviewStartedRef.current ||
        currentQuestionRef.current?.id !== questionSnapshot.id
      ) {
        return;
      }
      setIsHoldingMic(false);
      setIsTypingHold(false);
      setSttError(null);
      onQuestionPresentedRef.current(questionSnapshot);
      speakQuestionAndTransition(questionSnapshot);
    }, 0);

    return () => {
      clearTimeout(kickTimer);
    };
  }, [
    isInterviewStarted,
    currentQuestion,
    currentQuestionId,
    hasMoreQuestions,
    speakQuestionAndTransition,
  ]);

  // Silence detection + 3.5s visual countdown interval in Auto mode
  useEffect(() => {
    if (
      !isInterviewStarted ||
      !autoMode ||
      !currentQuestion ||
      (phase !== "LISTENING" && phase !== "SILENCE_COUNTDOWN")
    ) {
      return;
    }

    const activeQuestionId = currentQuestion.id;

    const interval = setInterval(() => {
      if (
        !isInterviewStartedRef.current ||
        !autoModeRef.current ||
        isHoldingMicRef.current ||
        isTypingHoldRef.current ||
        currentQuestionRef.current?.id !== activeQuestionId ||
        (phaseRef.current !== "LISTENING" &&
          phaseRef.current !== "SILENCE_COUNTDOWN")
      ) {
        return;
      }

      const now = Date.now();
      // Live mic RMS extends active speech briefly (capped to 1.5s since last STT event so background noise can't lock the loop)
      if (
        isVoiceActiveRef.current &&
        hasSpokenThisTurnRef.current &&
        lastSttEventAtRef.current > 0 &&
        now - lastSttEventAtRef.current < RMS_EXTEND_CAP_MS
      ) {
        lastSpeechAtRef.current = now;
        if (phaseRef.current === "SILENCE_COUNTDOWN") {
          phaseRef.current = "LISTENING";
          setPhase("LISTENING");
          setSilenceRemainingMs(0);
        }
        return;
      }

      const combined = [
        inputTextRef.current.trim(),
        interimTranscriptRef.current.trim(),
      ]
        .filter(Boolean)
        .join(" ");

      if (
        !hasSpokenThisTurnRef.current ||
        lastSpeechAtRef.current === 0 ||
        !hasEnoughSpeechForAutoSubmit(combined)
      ) {
        if (phaseRef.current === "SILENCE_COUNTDOWN") {
          phaseRef.current = "LISTENING";
          setPhase("LISTENING");
          setSilenceRemainingMs(0);
        }
        return;
      }

      const silentMs = now - lastSpeechAtRef.current;

      if (silentMs < SILENCE_TRIGGER_DELAY_MS) {
        if (phaseRef.current === "SILENCE_COUNTDOWN") {
          phaseRef.current = "LISTENING";
          setPhase("LISTENING");
          setSilenceRemainingMs(0);
        }
        return;
      }

      const remaining = Math.max(0, SILENCE_TOTAL_MS - silentMs);
      if (remaining > 0) {
        if (phaseRef.current !== "SILENCE_COUNTDOWN") {
          phaseRef.current = "SILENCE_COUNTDOWN";
          setPhase("SILENCE_COUNTDOWN");
        }
        setSilenceRemainingMs(remaining);
        return;
      }

      // Silence window elapsed -> auto-submit once for this question
      if (autoSubmitTriggeredForQuestionRef.current === activeQuestionId) {
        return;
      }
      autoSubmitTriggeredForQuestionRef.current = activeQuestionId;
      setSilenceRemainingMs(0);
      stopRecognitionImmediately();
      void onAutoSubmitRef.current(combined);
    }, 100);

    return () => {
      clearInterval(interval);
    };
  }, [
    isInterviewStarted,
    autoMode,
    currentQuestion,
    phase,
    isVoiceActiveRef,
    setPhase,
    stopRecognitionImmediately,
  ]);

  // Cleanup external browser APIs (timers, SpeechRecognition, TTS) when interview stops or unmounts
  useEffect(() => {
    if (!isInterviewStarted) return;
    return () => {
      clearTimers();
      recognitionRunningRef.current = false;
      const rec = recognitionRef.current;
      if (rec) {
        try {
          rec.abort();
        } catch {
          try {
            rec.stop();
          } catch {
            /* ignore */
          }
        }
      }
      ttsRef.current.stop();
    };
  }, [isInterviewStarted, clearTimers]);

  const setAutoMode = useCallback(
    (next: boolean) => {
      if (next && !sttSupported) {
        return;
      }
      autoModeRef.current = next;
      setAutoModeState(next);
      try {
        localStorage.setItem(AUTO_MODE_STORAGE_KEY, String(next));
      } catch {
        /* ignore */
      }

      if (!next) {
        if (phaseRef.current === "SILENCE_COUNTDOWN") {
          phaseRef.current = "LISTENING";
          setPhase("LISTENING");
          setSilenceRemainingMs(0);
        }
        stopRecognitionImmediately();
      } else if (
        isInterviewStartedRef.current &&
        currentQuestionRef.current &&
        phaseRef.current === "LISTENING"
      ) {
        setIsHoldingMic(false);
        setIsTypingHold(false);
        consecutiveErrorCountRef.current = 0;
        startRecognitionSafe();
      }
    },
    [setPhase, startRecognitionSafe, stopRecognitionImmediately, sttSupported],
  );

  const toggleManualMic = useCallback(() => {
    if (!recognitionRef.current) return;
    if (recognitionRunningRef.current || isListening) {
      stopRecognitionImmediately();
    } else {
      if (phaseRef.current === "SPEAKING_QUESTION" || phaseRef.current === "ECHO_COOLDOWN") {
        clearTimers();
        ttsRef.current.stop();
        phaseRef.current = "LISTENING";
        setPhase("LISTENING");
      }
      setSttError(null);
      consecutiveErrorCountRef.current = 0;
      startRecognitionSafe();
    }
  }, [clearTimers, isListening, setPhase, startRecognitionSafe, stopRecognitionImmediately]);

  const skipSpeakingAndListen = useCallback(() => {
    if (!isInterviewStartedRef.current || !currentQuestionRef.current) return;
    clearTimers();
    ttsRef.current.stop();
    enterListeningPhase(autoModeRef.current);
  }, [clearTimers, enterListeningPhase]);

  const replayQuestion = useCallback(() => {
    const q = currentQuestionRef.current;
    if (
      !isInterviewStartedRef.current ||
      !q ||
      phaseRef.current === "SUBMITTING" ||
      phaseRef.current === "CLOSING" ||
      phaseRef.current === "SAVING_VIDEO"
    ) {
      return;
    }
    speakQuestionAndTransition(q);
  }, [speakQuestionAndTransition]);

  const holdMic = useCallback(() => {
    setIsHoldingMic(true);
    isHoldingMicRef.current = true;
    setSilenceRemainingMs(0);
    if (phaseRef.current === "SILENCE_COUNTDOWN") {
      phaseRef.current = "LISTENING";
      setPhase("LISTENING");
    }
  }, [setPhase]);

  const resumeAuto = useCallback(() => {
    setIsHoldingMic(false);
    isHoldingMicRef.current = false;
    setIsTypingHold(false);
    isTypingHoldRef.current = false;
    const now = Date.now();
    lastSpeechAtRef.current = now;
    lastSttEventAtRef.current = now;
    if (
      autoModeRef.current &&
      isInterviewStartedRef.current &&
      phaseRef.current === "LISTENING"
    ) {
      startRecognitionSafe();
    }
  }, [startRecognitionSafe]);

  const notifyUserTyping = useCallback(() => {
    if (!autoModeRef.current) return;
    setIsTypingHold(true);
    isTypingHoldRef.current = true;
    setSilenceRemainingMs(0);
    if (phaseRef.current === "SILENCE_COUNTDOWN") {
      phaseRef.current = "LISTENING";
      setPhase("LISTENING");
    }
  }, [setPhase]);

  const clearSttError = useCallback(() => {
    setSttError(null);
  }, []);

  const effectiveSilenceRemainingMs = isInterviewStarted ? silenceRemainingMs : 0;
  const silenceProgress =
    isInterviewStarted && phase === "SILENCE_COUNTDOWN"
      ? Math.max(
          0,
          Math.min(
            100,
            (effectiveSilenceRemainingMs / SILENCE_COUNTDOWN_SPAN_MS) * 100,
          ),
        )
      : 0;

  return {
    sttSupported,
    autoMode,
    setAutoMode,
    isListening: isInterviewStarted && isListening,
    isHoldingMic: isInterviewStarted && isHoldingMic,
    isTypingHold: isInterviewStarted && isTypingHold,
    silenceRemainingMs: effectiveSilenceRemainingMs,
    silenceProgress,
    sttError,
    clearSttError,
    micLevel,
    toggleManualMic,
    skipSpeakingAndListen,
    replayQuestion,
    holdMic,
    resumeAuto,
    notifyUserTyping,
    stopRecognitionImmediately,
  };
}
