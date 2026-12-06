import api, { API_BASE_URL } from "../lib/api";
import type { ApiResponse, TokenResponse, User } from "../types";

export const authService = {
  getProfile: async (): Promise<User> => {
    const res = await api.get<ApiResponse<User>>("/api/v1/users/me");
    return res.data.data;
  },

  getGoogleAuthUrl: () => `${API_BASE_URL}/oauth2/authorization/google`,
  getKakaoAuthUrl: () => `${API_BASE_URL}/oauth2/authorization/kakao`,
  exchangeOAuth2Code: async (code: string): Promise<TokenResponse> => {
    const res = await api.post<ApiResponse<TokenResponse>>(
      "/api/v1/auth/oauth2/exchange",
      { code },
    );
    return res.data.data;
  },
  deleteAccount: async (): Promise<void> => {
    await api.delete("/api/v1/users/me");
  },
  updateProfile: async (profileData: Partial<User>): Promise<User> => {
    const res = await api.patch<ApiResponse<User>>(
      "/api/v1/users/me",
      profileData,
    );
    return res.data.data;
  },
  uploadAvatar: async (file: File): Promise<string> => {
    const formData = new FormData();
    formData.append("avatar", file);
    const res = await api.post<ApiResponse<string>>(
      "/api/v1/users/me/avatar",
      formData,
      {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      },
    );
    return res.data.data;
  },
  login: async (id: string, password: string): Promise<TokenResponse> => {
    const res = await api.post<ApiResponse<TokenResponse>>(
      "/api/v1/auth/login",
      { id, password },
    );
    return res.data.data;
  },
  register: async (id: string, password: string): Promise<void> => {
    await api.post<ApiResponse<void>>("/api/v1/auth/register", {
      id,
      password,
    });
  },
  logout: async (refreshToken: string): Promise<void> => {
    if (!refreshToken) return;
    try {
      await api.post<ApiResponse<void>>("/api/v1/auth/logout", {
        refreshToken,
      });
    } catch {
      // Best-effort server-side refresh token revocation
    }
  },
};
