import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { FaceAnalysisResult } from "../hooks/useFaceAnalysis";
import type { EmotionType, NonverbalMetricsPayload } from "../types";
import {
  CURRENT_SEEK_METADATA_VERSION,
  saveSessionVideo,
  type VideoChapter,
} from "../lib/localVideoStore";
import { fixWebmSeekable, hasWebmSeekMetadata } from "../lib/fixWebmSeekable";
import {
  InterviewRecordingContext,
  normalizeEmotion,
  type QuestionChapterInput,
  type SaveLocalVideoParams,
  type SaveLocalVideoResult,
} from "./interviewRecording";

const VIDEO_MIME_CANDIDATES = [
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/webm",
  "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
  "video/mp4",
];

// HD 720p (~800 kbps video + 48 kbps audio ≈ 6 MB/min; fits 5 sessions comfortably under 300 MB)
const VIDEO_BITS_PER_SECOND = 800_000;
const AUDIO_BITS_PER_SECOND = 48_000;
const TIMESLICE_MS = 2000;
const STOP_TIMEOUT_MS = 5000;

function pickSupportedVideoMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") {
    return undefined;
  }
  return VIDEO_MIME_CANDIDATES.find((mime) => MediaRecorder.isTypeSupported(mime));
}

function computeNonverbalSummary(
  samples: FaceAnalysisResult[],
): NonverbalMetricsPayload | null {
  if (samples.length === 0) {
    return null;
  }

  const total = samples.length;
  let eyeContactSum = 0;
  let confidenceSum = 0;
  let anxietySum = 0;
  let smileSum = 0;
  let headStabilitySum = 0;
  const emotionCounts: Record<string, number> = {};

  for (const s of samples) {
    eyeContactSum += s.eyeContact;
    confidenceSum += s.confidence;
    anxietySum += s.anxiety;
    smileSum += s.smileRatio;
    headStabilitySum += s.headStability;
    const emo = normalizeEmotion(s.dominantEmotion);
    emotionCounts[emo] = (emotionCounts[emo] || 0) + 1;
  }

  let dominantEmotion: EmotionType = "NEUTRAL";
  let maxCount = -1;
  const emotionDistribution: Record<string, number> = {};
  for (const [emo, count] of Object.entries(emotionCounts)) {
    emotionDistribution[emo] = Number(((count / total) * 100).toFixed(1));
    if (count > maxCount) {
      maxCount = count;
      dominantEmotion = emo as EmotionType;
    }
  }

  const round1 = (val: number) => Number((val / total).toFixed(1));

  return {
    eyeContactScore: round1(eyeContactSum),
    confidenceScore: round1(confidenceSum),
    anxietyScore: round1(anxietySum),
    smileRatio: round1(smileSum),
    headStabilityScore: round1(headStabilitySum),
    dominantEmotion,
    emotionDistribution,
  };
}

export function InterviewRecordingProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [isRecording, setIsRecording] = useState(false);
  const [isVideoRecording, setIsVideoRecording] = useState(false);
  const [mediaStream, setMediaStreamState] = useState<MediaStream | null>(null);

  const mediaStreamRef = useRef<MediaStream | null>(null);
  const samplesRef = useRef<FaceAnalysisResult[]>([]);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const mimeTypeRef = useRef<string>("video/webm");
  const recordingStartedAtMsRef = useRef<number>(0);
  const chaptersRef = useRef<VideoChapter[]>([]);
  const savePromiseRef = useRef<Promise<SaveLocalVideoResult> | null>(null);

  const setMediaStream = useCallback((stream: MediaStream | null) => {
    mediaStreamRef.current = stream;
    setMediaStreamState(stream);
  }, []);

  const recordChapter = useCallback((chapter?: QuestionChapterInput) => {
    if (!chapter) return;
    if (chaptersRef.current.some((c) => c.questionId === chapter.questionId)) {
      return;
    }
    const elapsedSec =
      recordingStartedAtMsRef.current > 0
        ? Math.max(0, Math.floor((Date.now() - recordingStartedAtMsRef.current) / 1000))
        : 0;
    chaptersRef.current.push({
      questionId: chapter.questionId,
      orderNum: chapter.orderNum,
      questionText: chapter.questionText,
      startOffsetSec: elapsedSec,
    });
  }, []);

  const startInterviewSession = useCallback(
    (stream?: MediaStream | null, initialChapter?: QuestionChapterInput) => {
      samplesRef.current = [];
      chunksRef.current = [];
      chaptersRef.current = [];
      savePromiseRef.current = null;
      recordingStartedAtMsRef.current = Date.now();
      setIsRecording(true);

      if (initialChapter) {
        chaptersRef.current.push({
          questionId: initialChapter.questionId,
          orderNum: initialChapter.orderNum,
          questionText: initialChapter.questionText,
          startOffsetSec: 0,
        });
      }

      const activeStream = stream ?? mediaStreamRef.current;
      const hasLiveVideo =
        activeStream?.getVideoTracks().some((t) => t.readyState === "live") ?? false;
      const hasLiveAudio =
        activeStream?.getAudioTracks().some((t) => t.readyState === "live") ?? false;

      if (
        !activeStream ||
        !hasLiveVideo ||
        typeof MediaRecorder === "undefined"
      ) {
        mediaRecorderRef.current = null;
        setIsVideoRecording(false);
        return;
      }

      // Stop any stale recorder defensively
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== "inactive"
      ) {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          /* ignore */
        }
      }

      const chosenMime = pickSupportedVideoMimeType();
      let recorder: MediaRecorder | null = null;
      try {
        const options: MediaRecorderOptions = {
          videoBitsPerSecond: VIDEO_BITS_PER_SECOND,
          ...(hasLiveAudio ? { audioBitsPerSecond: AUDIO_BITS_PER_SECOND } : {}),
          ...(chosenMime ? { mimeType: chosenMime } : {}),
        };
        recorder = new MediaRecorder(activeStream, options);
      } catch {
        try {
          recorder = new MediaRecorder(activeStream);
        } catch (fallbackErr) {
          console.warn("Local MediaRecorder unavailable:", fallbackErr);
          mediaRecorderRef.current = null;
          setIsVideoRecording(false);
          return;
        }
      }

      mimeTypeRef.current = recorder.mimeType || chosenMime || "video/webm";
      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };
      recorder.onerror = (event) => {
        console.warn("MediaRecorder error during local capture:", event);
      };

      try {
        recorder.start(TIMESLICE_MS);
        mediaRecorderRef.current = recorder;
        setIsVideoRecording(true);
      } catch (startErr) {
        console.warn("Failed to start local MediaRecorder:", startErr);
        mediaRecorderRef.current = null;
        setIsVideoRecording(false);
      }
    },
    [],
  );

  const stopInterviewSession = useCallback(() => {
    setIsRecording(false);
    setIsVideoRecording(false);
    const recorder = mediaRecorderRef.current;
    mediaRecorderRef.current = null;
    if (recorder && recorder.state !== "inactive") {
      try {
        recorder.ondataavailable = null;
        recorder.onstop = null;
        recorder.stop();
      } catch {
        /* ignore */
      }
    }
    chunksRef.current = [];
  }, []);

  const stopAndSaveLocalVideo = useCallback(
    async ({
      sessionId,
      userId,
      jobTitle,
    }: SaveLocalVideoParams): Promise<SaveLocalVideoResult> => {
      if (savePromiseRef.current) {
        return savePromiseRef.current;
      }

      const run = (async (): Promise<SaveLocalVideoResult> => {
        setIsRecording(false);
        setIsVideoRecording(false);

        const recorder = mediaRecorderRef.current;
        mediaRecorderRef.current = null;

        if (recorder && recorder.state !== "inactive") {
          await new Promise<void>((resolve) => {
            let settled = false;
            const finish = () => {
              if (settled) return;
              settled = true;
              clearTimeout(timer);
              resolve();
            };
            const timer = setTimeout(finish, STOP_TIMEOUT_MS);
            recorder.addEventListener("stop", finish, { once: true });
            try {
              recorder.stop();
            } catch {
              finish();
            }
          });
        }

        const chunks = chunksRef.current;
        chunksRef.current = [];

        if (chunks.length === 0) {
          return { saved: false, error: "no_video_chunks" };
        }

        const mimeType = mimeTypeRef.current || "video/webm";
        const rawBlob = new Blob(chunks, { type: mimeType });
        if (rawBlob.size === 0) {
          return { saved: false, error: "empty_blob" };
        }

        const rawDurationMs =
          recordingStartedAtMsRef.current > 0
            ? Math.max(1000, Date.now() - recordingStartedAtMsRef.current)
            : 1000;
        const durationSec = Math.max(1, Math.round(rawDurationMs / 1000));
        const seekableBlob = await fixWebmSeekable(rawBlob, rawDurationMs);
        const isSeekMetadataValid =
          !mimeType.toLowerCase().includes("webm") ||
          (await hasWebmSeekMetadata(seekableBlob));

        const saveResult = await saveSessionVideo({
          sessionId,
          userId,
          jobTitle,
          mimeType,
          durationSec,
          sizeBytes: seekableBlob.size,
          createdAt: new Date().toISOString(),
          chapters: [...chaptersRef.current],
          blob: seekableBlob,
          ...(isSeekMetadataValid
            ? { seekMetadataVersion: CURRENT_SEEK_METADATA_VERSION }
            : {}),
        });

        if (saveResult.saved) {
          return { saved: true, sizeBytes: seekableBlob.size };
        }
        return { saved: false, error: saveResult.error ?? "save_failed" };
      })();

      savePromiseRef.current = run;
      return run;
    },
    [],
  );

  useEffect(() => {
    return () => {
      const recorder = mediaRecorderRef.current;
      mediaRecorderRef.current = null;
      if (recorder && recorder.state !== "inactive") {
        try {
          recorder.ondataavailable = null;
          recorder.onstop = null;
          recorder.stop();
        } catch {
          /* ignore */
        }
      }
      chunksRef.current = [];
    };
  }, []);

  const markQuestionStart = useCallback(
    (chapter?: QuestionChapterInput) => {
      samplesRef.current = [];
      recordChapter(chapter);
    },
    [recordChapter],
  );

  const recordFaceSample = useCallback((sample: FaceAnalysisResult) => {
    samplesRef.current.push(sample);
  }, []);

  const peekNonverbalSummary = useCallback((): NonverbalMetricsPayload | null => {
    return computeNonverbalSummary(samplesRef.current);
  }, []);

  const clearNonverbalSamples = useCallback(() => {
    samplesRef.current = [];
  }, []);

  const consumeNonverbalSummary = useCallback((): NonverbalMetricsPayload | null => {
    const summary = computeNonverbalSummary(samplesRef.current);
    samplesRef.current = [];
    return summary;
  }, []);

  const value = useMemo(
    () => ({
      isRecording,
      isVideoRecording,
      mediaStream,
      setMediaStream,
      startInterviewSession,
      stopInterviewSession,
      stopAndSaveLocalVideo,
      markQuestionStart,
      recordFaceSample,
      peekNonverbalSummary,
      clearNonverbalSamples,
      consumeNonverbalSummary,
    }),
    [
      isRecording,
      isVideoRecording,
      mediaStream,
      setMediaStream,
      startInterviewSession,
      stopInterviewSession,
      stopAndSaveLocalVideo,
      markQuestionStart,
      recordFaceSample,
      peekNonverbalSummary,
      clearNonverbalSamples,
      consumeNonverbalSummary,
    ],
  );

  return (
    <InterviewRecordingContext.Provider value={value}>
      {children}
    </InterviewRecordingContext.Provider>
  );
}
