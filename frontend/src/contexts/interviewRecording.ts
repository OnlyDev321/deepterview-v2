import { createContext } from "react";
import type { EmotionType, NonverbalMetricsPayload } from "../types";
import type { FaceAnalysisResult } from "../hooks/useFaceAnalysis";

export interface InterviewRecordingContextValue {
  isRecording: boolean;
  startInterviewSession: () => void;
  stopInterviewSession: () => void;
  markQuestionStart: () => void;
  recordFaceSample: (sample: FaceAnalysisResult) => void;
  peekNonverbalSummary: () => NonverbalMetricsPayload | null;
  clearNonverbalSamples: () => void;
  consumeNonverbalSummary: () => NonverbalMetricsPayload | null;
}

const VALID_EMOTIONS: ReadonlySet<EmotionType> = new Set([
  "NEUTRAL",
  "HAPPY",
  "SURPRISE",
  "SAD",
  "FEAR",
  "DISGUST",
  "ANGRY",
]);

export function normalizeEmotion(raw?: string | null): EmotionType {
  const upper = (raw || "NEUTRAL").trim().toUpperCase();
  if (upper === "SURPRISED") return "SURPRISE";
  if (VALID_EMOTIONS.has(upper as EmotionType)) {
    return upper as EmotionType;
  }
  return "NEUTRAL";
}

export const InterviewRecordingContext =
  createContext<InterviewRecordingContextValue | null>(null);
