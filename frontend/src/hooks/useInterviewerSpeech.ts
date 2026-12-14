import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AnswerLanguage } from "../types";
import {
  createDefaultTtsProvider,
  type TtsProvider,
  type TtsSpeedRate,
  type TtsVoiceGender,
} from "../lib/speech/ttsProvider";

const TTS_MUTED_STORAGE_KEY = "deepterview.ttsMuted";
const TTS_GENDER_STORAGE_KEY = "deepterview.ttsGender";
const TTS_RATE_STORAGE_KEY = "deepterview.ttsRate";

const SPEED_CYCLE: readonly TtsSpeedRate[] = [0.9, 1, 1.15];

export interface InterviewerSpeechController {
  isSpeaking: boolean;
  isMuted: boolean;
  isSupported: boolean;
  gender: TtsVoiceGender;
  rate: TtsSpeedRate;
  toggleMute: () => void;
  toggleGender: () => void;
  cycleRate: () => void;
  prime: () => void;
  prefetch: (text: string, lang: AnswerLanguage) => void;
  speak: (
    text: string,
    options: {
      lang: AnswerLanguage;
      gender?: TtsVoiceGender;
      rate?: number;
      onEnd?: () => void;
    },
  ) => void;
  stop: () => void;
}

function readInitialMutedState(): boolean {
  try {
    return (
      typeof window !== "undefined" &&
      window.localStorage.getItem(TTS_MUTED_STORAGE_KEY) === "true"
    );
  } catch {
    return false;
  }
}

function readInitialGenderState(): TtsVoiceGender {
  try {
    if (
      typeof window !== "undefined" &&
      window.localStorage.getItem(TTS_GENDER_STORAGE_KEY) === "MALE"
    ) {
      return "MALE";
    }
  } catch {
    /* noop */
  }
  return "FEMALE";
}

function readInitialRateState(): TtsSpeedRate {
  try {
    if (typeof window !== "undefined") {
      const raw = Number(window.localStorage.getItem(TTS_RATE_STORAGE_KEY));
      if (raw === 0.9 || raw === 1 || raw === 1.15) {
        return raw;
      }
    }
  } catch {
    /* noop */
  }
  return 1;
}

export function useInterviewerSpeech(
  provider?: TtsProvider,
): InterviewerSpeechController {
  const [defaultProvider] = useState<TtsProvider>(
    () => provider ?? createDefaultTtsProvider(),
  );
  const resolvedProvider = provider ?? defaultProvider;
  const providerRef = useRef<TtsProvider>(resolvedProvider);

  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isMuted, setIsMuted] = useState<boolean>(readInitialMutedState);
  const [gender, setGender] = useState<TtsVoiceGender>(readInitialGenderState);
  const [rate, setRate] = useState<TtsSpeedRate>(readInitialRateState);

  const isMutedRef = useRef(isMuted);
  const genderRef = useRef(gender);
  const rateRef = useRef(rate);
  const isSpeakingRef = useRef(false);
  const pendingOnEndRef = useRef<(() => void) | null>(null);
  const speakSeqRef = useRef(0);
  const isMountedRef = useRef(true);

  useEffect(() => {
    providerRef.current = resolvedProvider;
  }, [resolvedProvider]);

  useEffect(() => {
    isMountedRef.current = true;
    const currentProvider = providerRef.current;
    return () => {
      isMountedRef.current = false;
      speakSeqRef.current += 1;
      pendingOnEndRef.current = null;
      isSpeakingRef.current = false;
      if (currentProvider.dispose) {
        currentProvider.dispose();
      } else {
        currentProvider.cancel();
      }
    };
  }, []);

  const prime = useCallback(() => {
    providerRef.current.prime();
  }, []);

  const stop = useCallback(() => {
    speakSeqRef.current += 1;
    pendingOnEndRef.current = null;
    isSpeakingRef.current = false;
    setIsSpeaking(false);
    providerRef.current.cancel();
  }, []);

  const toggleMute = useCallback(() => {
    const nextMuted = !isMutedRef.current;
    isMutedRef.current = nextMuted;
    setIsMuted(nextMuted);

    try {
      if (typeof window !== "undefined") {
        window.localStorage.setItem(TTS_MUTED_STORAGE_KEY, String(nextMuted));
      }
    } catch {
      /* noop */
    }

    if (
      nextMuted &&
      (isSpeakingRef.current || pendingOnEndRef.current !== null)
    ) {
      speakSeqRef.current += 1;
      const pendingCallback = pendingOnEndRef.current;
      pendingOnEndRef.current = null;
      isSpeakingRef.current = false;
      setIsSpeaking(false);
      providerRef.current.cancel();
      pendingCallback?.();
    }
  }, []);

  const toggleGender = useCallback(() => {
    const nextGender: TtsVoiceGender =
      genderRef.current === "FEMALE" ? "MALE" : "FEMALE";
    genderRef.current = nextGender;
    setGender(nextGender);

    try {
      if (typeof window !== "undefined") {
        window.localStorage.setItem(TTS_GENDER_STORAGE_KEY, nextGender);
      }
    } catch {
      /* noop */
    }
  }, []);

  const cycleRate = useCallback(() => {
    const currentIdx = SPEED_CYCLE.indexOf(rateRef.current);
    const nextRate = SPEED_CYCLE[(currentIdx + 1) % SPEED_CYCLE.length];
    rateRef.current = nextRate;
    setRate(nextRate);

    try {
      if (typeof window !== "undefined") {
        window.localStorage.setItem(TTS_RATE_STORAGE_KEY, String(nextRate));
      }
    } catch {
      /* noop */
    }
  }, []);

  const prefetch = useCallback((text: string, lang: AnswerLanguage) => {
    if (isMutedRef.current || !text.trim()) return;
    providerRef.current.prefetch?.(text, {
      lang,
      gender: genderRef.current,
      rate: rateRef.current,
    });
  }, []);

  const speak = useCallback(
    (
      text: string,
      options: {
        lang: AnswerLanguage;
        gender?: TtsVoiceGender;
        rate?: number;
        onEnd?: () => void;
      },
    ) => {
      const activeProvider = providerRef.current;
      const trimmed = text.trim();
      const seq = ++speakSeqRef.current;

      pendingOnEndRef.current = null;
      activeProvider.cancel();

      if (isMutedRef.current || !activeProvider.isSupported || !trimmed) {
        isSpeakingRef.current = false;
        setIsSpeaking(false);
        if (options.onEnd) {
          const onEnd = options.onEnd;
          queueMicrotask(() => {
            if (isMountedRef.current && speakSeqRef.current === seq) {
              onEnd();
            }
          });
        }
        return;
      }

      let settled = false;
      const finish = () => {
        if (settled || speakSeqRef.current !== seq) return;
        settled = true;
        const onEnd = pendingOnEndRef.current;
        pendingOnEndRef.current = null;
        isSpeakingRef.current = false;
        if (isMountedRef.current) {
          setIsSpeaking(false);
        }
        onEnd?.();
      };

      pendingOnEndRef.current = options.onEnd ?? null;
      isSpeakingRef.current = true;
      setIsSpeaking(true);

      activeProvider.speak(trimmed, {
        lang: options.lang,
        gender: options.gender ?? genderRef.current,
        rate: options.rate ?? rateRef.current,
        onStart: () => {
          if (speakSeqRef.current === seq && isMountedRef.current) {
            isSpeakingRef.current = true;
            setIsSpeaking(true);
          }
        },
        onEnd: finish,
        onError: finish,
      });
    },
    [],
  );

  return useMemo(
    () => ({
      isSpeaking,
      isMuted,
      isSupported: resolvedProvider.isSupported,
      gender,
      rate,
      toggleMute,
      toggleGender,
      cycleRate,
      prime,
      prefetch,
      speak,
      stop,
    }),
    [
      isSpeaking,
      isMuted,
      resolvedProvider.isSupported,
      gender,
      rate,
      toggleMute,
      toggleGender,
      cycleRate,
      prime,
      prefetch,
      speak,
      stop,
    ],
  );
}
