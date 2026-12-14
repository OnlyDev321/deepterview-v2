import { createContext } from "react";
import type { EmotionType, NonverbalMetricsPayload } from "../types";
import type { FaceAnalysisResult } from "../hooks/useFaceAnalysis";

export interface QuestionChapterInput {
  questionId: number;
  orderNum: number;
  questionText: string;
}

export interface SaveLocalVideoParams {
  sessionId: number;
  userId?: number;
  jobTitle: string;
}

export interface SaveLocalVideoResult {
  saved: boolean;
  sizeBytes?: number;
  error?: string;
}

export interface InterviewRecordingContextValue {
  isRecording: boolean;
  isVideoRecording: boolean;
  mediaStream: MediaStream | null;
  setMediaStream: (stream: MediaStream | null) => void;
  startInterviewSession: (
    stream?: MediaStream | null,
    initialChapter?: QuestionChapterInput,
  ) => void;
  stopInterviewSession: () => void;
  stopAndSaveLocalVideo: (
    params: SaveLocalVideoParams,
  ) => Promise<SaveLocalVideoResult>;
  markQuestionStart: (chapter?: QuestionChapterInput) => void;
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
