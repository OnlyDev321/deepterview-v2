import { useEffect, useRef, useState, type RefObject } from "react";

const SAMPLE_INTERVAL_MS = 66; // ~15 Hz
const VOICE_RMS_THRESHOLD = 0.025;
const LEVEL_STATE_EPSILON = 0.02;

type WindowWithWebkitAudio = Window & {
  webkitAudioContext?: typeof AudioContext;
};

export interface MicVolumeMeterResult {
  level: number;
  isVoiceActive: boolean;
  levelRef: RefObject<number>;
  isVoiceActiveRef: RefObject<boolean>;
}

interface MeterState {
  level: number;
  isVoiceActive: boolean;
}

function hasLiveAudioTrack(stream: MediaStream | null): boolean {
  if (!stream) return false;
  return stream.getAudioTracks().some((track) => track.readyState === "live");
}

function getAudioContextCtor(): typeof AudioContext | undefined {
  if (typeof window === "undefined") return undefined;
  return (
    window.AudioContext ??
    (window as WindowWithWebkitAudio).webkitAudioContext
  );
}

export function useMicVolumeMeter(
  stream: MediaStream | null,
  isActive: boolean,
): MicVolumeMeterResult {
  const [meterState, setMeterState] = useState<MeterState>({
    level: 0,
    isVoiceActive: false,
  });

  const levelRef = useRef<number>(0);
  const isVoiceActiveRef = useRef<boolean>(false);

  const shouldSample = isActive && hasLiveAudioTrack(stream);

  useEffect(() => {
    if (!shouldSample || !stream) {
      levelRef.current = 0;
      isVoiceActiveRef.current = false;
      return;
    }

    const AudioCtx = getAudioContextCtor();
    if (!AudioCtx) {
      levelRef.current = 0;
      isVoiceActiveRef.current = false;
      return;
    }

    let cancelled = false;
    let rafId = 0;
    let audioContext: AudioContext | null = null;
    let sourceNode: MediaStreamAudioSourceNode | null = null;
    let analyserNode: AnalyserNode | null = null;

    try {
      audioContext = new AudioCtx();
      sourceNode = audioContext.createMediaStreamSource(stream);
      analyserNode = audioContext.createAnalyser();
      analyserNode.fftSize = 512;
      analyserNode.smoothingTimeConstant = 0.75;
      sourceNode.connect(analyserNode);

      if (audioContext.state === "suspended") {
        void audioContext.resume().catch(() => {
          /* noop */
        });
      }
    } catch {
      levelRef.current = 0;
      isVoiceActiveRef.current = false;
      if (audioContext && audioContext.state !== "closed") {
        void audioContext.close().catch(() => {
          /* noop */
        });
      }
      return;
    }

    const buffer = new Uint8Array(analyserNode.fftSize);
    let lastSampleMs = -SAMPLE_INTERVAL_MS;

    const sample = (now: number) => {
      if (cancelled || !analyserNode) return;

      if (now - lastSampleMs >= SAMPLE_INTERVAL_MS) {
        lastSampleMs = now;

        if (!hasLiveAudioTrack(stream)) {
          levelRef.current = 0;
          isVoiceActiveRef.current = false;
          setMeterState((prev) =>
            prev.level !== 0 || prev.isVoiceActive
              ? { level: 0, isVoiceActive: false }
              : prev,
          );
          return;
        }

        analyserNode.getByteTimeDomainData(buffer);
        let sumSquares = 0;
        for (let i = 0; i < buffer.length; i += 1) {
          const normalized = (buffer[i] - 128) / 128;
          sumSquares += normalized * normalized;
        }
        const rms = Math.sqrt(sumSquares / buffer.length);
        const nextLevel = Math.min(1, rms * 6);
        const nextVoiceActive = rms > VOICE_RMS_THRESHOLD;

        levelRef.current = nextLevel;
        isVoiceActiveRef.current = nextVoiceActive;

        setMeterState((prev) => {
          const voiceChanged = prev.isVoiceActive !== nextVoiceActive;
          const levelChanged =
            Math.abs(prev.level - nextLevel) >= LEVEL_STATE_EPSILON ||
            (nextLevel === 0 && prev.level !== 0);
          if (!voiceChanged && !levelChanged) {
            return prev;
          }
          return {
            level: nextLevel,
            isVoiceActive: nextVoiceActive,
          };
        });
      }

      rafId = requestAnimationFrame(sample);
    };

    rafId = requestAnimationFrame(sample);

    return () => {
      cancelled = true;
      if (rafId) {
        cancelAnimationFrame(rafId);
      }
      try {
        sourceNode?.disconnect();
      } catch {
        /* noop */
      }
      try {
        analyserNode?.disconnect();
      } catch {
        /* noop */
      }
      if (audioContext && audioContext.state !== "closed") {
        void audioContext.close().catch(() => {
          /* noop */
        });
      }
      levelRef.current = 0;
      isVoiceActiveRef.current = false;
    };
  }, [stream, shouldSample]);

  return {
    level: shouldSample ? meterState.level : 0,
    isVoiceActive: shouldSample ? meterState.isVoiceActive : false,
    levelRef,
    isVoiceActiveRef,
  };
}
