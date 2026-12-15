import api, { publicApi } from "../lib/api";
import type {
  AnalysisProgress,
  ApiResponse,
  CreateSessionRequest,
  CreateSessionResponse,
  SessionDetail,
  SessionListResponse,
  SessionStatus,
} from "../types";

export const sessionService = {
  getSessions: async (
    page = 0,
    size = 10,
    status?: string,
    jobCategoryId?: number,
    days?: number
  ): Promise<SessionListResponse> => {
    const params = new URLSearchParams();
    params.append("page", page.toString());
    params.append("size", size.toString());
    if (status) params.append("status", status);
    if (jobCategoryId != null) params.append("jobCategoryId", jobCategoryId.toString());
    if (days != null) params.append("days", days.toString());

    const res = await api.get<ApiResponse<SessionListResponse>>("/api/v1/sessions", {
      params,
    });
    return res.data.data;
  },

  createSession: async (
    request: CreateSessionRequest,
    resumeFiles?: File | File[],
  ): Promise<CreateSessionResponse> => {
    const files = resumeFiles
      ? Array.isArray(resumeFiles)
        ? resumeFiles
        : [resumeFiles]
      : [];

    if (files.length > 0) {
      const formData = new FormData();
      formData.append(
        "request",
        new Blob([JSON.stringify(request)], { type: "application/json" })
      );
      files.forEach((file) => formData.append("resume", file));

      const res = await api.post<ApiResponse<CreateSessionResponse>>(
        "/api/v1/sessions",
        formData,
        {
          headers: {
            "Content-Type": "multipart/form-data",
          },
          timeout: 90000,
        }
      );
      return res.data.data;
    } else {
      const res = await api.post<ApiResponse<CreateSessionResponse>>(
        "/api/v1/sessions",
        request,
        { timeout: 90000 }
      );
      return res.data.data;
    }
  },

  getSessionDetail: async (sessionId: number, lang?: string): Promise<SessionDetail> => {
    const params = lang ? { lang } : {};
    const res = await api.get<ApiResponse<SessionDetail>>(
      `/api/v1/sessions/${sessionId}`, { params }
    );
    return res.data.data;
  },

  startSession: async (sessionId: number): Promise<{ sessionId: number; status: SessionStatus }> => {
    const res = await api.patch<ApiResponse<{ sessionId: number; status: SessionStatus }>>(
      `/api/v1/sessions/${sessionId}/start`
    );
    return res.data.data;
  },

  endSession: async (sessionId: number): Promise<{ sessionId: number; status: SessionStatus }> => {
    const res = await api.patch<ApiResponse<{ sessionId: number; status: SessionStatus }>>(
      `/api/v1/sessions/${sessionId}/end`
    );
    return res.data.data;
  },

  deleteSession: async (sessionId: number): Promise<void> => {
    await api.delete(`/api/v1/sessions/${sessionId}`);
  },

  getAnalysisProgress: async (sessionId: number): Promise<AnalysisProgress> => {
    const res = await api.get<ApiResponse<AnalysisProgress>>(
      `/api/v1/sessions/${sessionId}/analysis-progress`,
    );
    return res.data.data;
  },

  toggleShare: async (sessionId: number): Promise<{ shareToken: string; shareEnabled: boolean }> => {
    const res = await api.post<ApiResponse<{ shareToken: string; shareEnabled: boolean }>>(
      `/api/v1/sessions/${sessionId}/share`
    );
    return res.data.data;
  },

  getPublicReport: async (shareToken: string): Promise<SessionDetail> => {
    const res = await publicApi.get<ApiResponse<SessionDetail>>(
      `/api/v1/public/sessions/${encodeURIComponent(shareToken)}`
    );
    return res.data.data;
  },
};
