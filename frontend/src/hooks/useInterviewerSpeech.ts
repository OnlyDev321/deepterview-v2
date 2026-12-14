import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AnswerLanguage } from "../types";
import {
  createDefaultTtsProvider,
  type TtsProvider,
} from "../lib/speech/ttsProvider";

const TTS_MUTED_STORAGE_KEY = "deepterview.ttsMuted";

export interface InterviewerSpeechController {
  isSpeaking: boolean;
  isMuted: boolean;
  isSupported: boolean;
  toggleMute: () => void;
  prime: () => void;
  speak: (
    text: string,
    options: { lang: AnswerLanguage; rate?: number; onEnd?: () => void },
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

  const isMutedRef = useRef(isMuted);
  const isSpeakingRef = useRef(false);
  const pendingOnEndRef = useRef<(() => void) | null>(null);
  const speakSeqRef = useRef(0);
  const isMountedRef = useRef(true);

  useEffect(() => {
    providerRef.current = resolvedProvider;
  }, [resolvedProvider]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      speakSeqRef.current += 1;
      pendingOnEndRef.current = null;
      isSpeakingRef.current = false;
      providerRef.current.cancel();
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

    if (nextMuted && (isSpeakingRef.current || pendingOnEndRef.current !== null)) {
      speakSeqRef.current += 1;
      const pendingCallback = pendingOnEndRef.current;
      pendingOnEndRef.current = null;
      isSpeakingRef.current = false;
      setIsSpeaking(false);
      providerRef.current.cancel();
      pendingCallback?.();
    }
  }, []);

  const speak = useCallback(
    (
      text: string,
      options: { lang: AnswerLanguage; rate?: number; onEnd?: () => void },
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
        rate: options.rate,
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
      toggleMute,
      prime,
      speak,
      stop,
    }),
    [
      isSpeaking,
      isMuted,
      resolvedProvider.isSupported,
      toggleMute,
      prime,
      speak,
      stop,
    ],
  );
}
