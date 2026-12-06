import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { FaceAnalysisResult } from "../hooks/useFaceAnalysis";
import type { EmotionType, NonverbalMetricsPayload } from "../types";
import {
  InterviewRecordingContext,
  normalizeEmotion,
} from "./interviewRecording";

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
  const samplesRef = useRef<FaceAnalysisResult[]>([]);

  const startInterviewSession = useCallback(() => {
    samplesRef.current = [];
    setIsRecording(true);
  }, []);

  const stopInterviewSession = useCallback(() => {
    setIsRecording(false);
  }, []);

  const markQuestionStart = useCallback(() => {
    samplesRef.current = [];
  }, []);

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
      startInterviewSession,
      stopInterviewSession,
      markQuestionStart,
      recordFaceSample,
      peekNonverbalSummary,
      clearNonverbalSamples,
      consumeNonverbalSummary,
    }),
    [
      isRecording,
      startInterviewSession,
      stopInterviewSession,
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
