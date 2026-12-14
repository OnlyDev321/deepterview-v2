import api from "../lib/api";
import type {
  ApiResponse,
  SubmitAnswerResponse,
  AnswerAnalysis,
  NonverbalMetricsPayload,
} from "../types";

export interface SubmitAnswerParams {
  questionId: number;
  transcript: string;
  durationSec: number;
  completionStatus: "COMPLETED" | "SKIPPED" | "TIMEOUT";
  nonverbalMetrics?: NonverbalMetricsPayload | null;
  polishTranscript?: boolean;
}

export const answerService = {
  submitAnswer: async (params: SubmitAnswerParams): Promise<SubmitAnswerResponse> => {
    const res = await api.post<ApiResponse<SubmitAnswerResponse>>(
      "/api/v1/answers",
      params,
      { timeout: 90000 },
    );
    return res.data.data;
  },

  getAnalysis: async (answerId: number): Promise<AnswerAnalysis> => {
    const res = await api.get<ApiResponse<AnswerAnalysis>>(
      `/api/v1/answers/${answerId}/analysis`,
      { timeout: 90000 },
    );
    return res.data.data;
  },
};
