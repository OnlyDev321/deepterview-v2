import axios, { AxiosHeaders, type InternalAxiosRequestConfig } from "axios";

export const API_BASE_URL = (import.meta.env.VITE_API_URL || "").replace(
  /\/+$/,
  "",
);

const DEFAULT_TIMEOUT_MS = 20000;

const AUTH_EXCLUDED_PATHS = [
  "/api/v1/auth/login",
  "/api/v1/auth/register",
  "/api/v1/auth/oauth2/exchange",
  "/api/v1/auth/reissue",
  "/api/v1/auth/logout",
];

function isExcludedAuthEndpoint(url?: string): boolean {
  if (!url) return false;
  let pathname = url;
  try {
    pathname = new URL(url, "http://localhost").pathname;
  } catch {
    pathname = url.split("?")[0];
  }
  const normalized = pathname.startsWith("/") ? pathname : `/${pathname}`;
  return AUTH_EXCLUDED_PATHS.some(
    (path) => normalized === path || normalized.startsWith(`${path}/`),
  );
}

function clearAuthStorage(): void {
  localStorage.removeItem("accesstoken");
  localStorage.removeItem("refreshtoken");
  localStorage.removeItem("user");
}

type RetryableRequestConfig = InternalAxiosRequestConfig & { _retry?: boolean };

let refreshPromise: Promise<string> | null = null;

async function performTokenRefresh(): Promise<string> {
  try {
    const refreshToken = localStorage.getItem("refreshtoken");

    if (!refreshToken) {
      throw new Error("No refresh token available");
    }

    const res = await axios.post(
      `${API_BASE_URL}/api/v1/auth/reissue`,
      { refreshToken },
      { timeout: DEFAULT_TIMEOUT_MS },
    );

    const newAccessToken = res.data?.data?.accessToken;
    const newRefreshToken = res.data?.data?.refreshToken;

    if (
      !res.data?.success ||
      typeof newAccessToken !== "string" ||
      !newAccessToken
    ) {
      throw new Error("Invalid token refresh response");
    }

    localStorage.setItem("accesstoken", newAccessToken);
    if (typeof newRefreshToken === "string" && newRefreshToken) {
      localStorage.setItem("refreshtoken", newRefreshToken);
    }

    window.dispatchEvent(
      new CustomEvent("auth:token-refreshed", {
        detail: { accessToken: newAccessToken },
      }),
    );

    return newAccessToken;
  } catch (refreshError) {
    console.error("Token refresh failed:", refreshError);
    clearAuthStorage();
    window.dispatchEvent(new CustomEvent("auth:force-logout"));
    throw refreshError;
  }
}

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: DEFAULT_TIMEOUT_MS,
});

// Interceptor for Request: attach Bearer token except on auth endpoints
api.interceptors.request.use(
  (config) => {
    if (!isExcludedAuthEndpoint(config.url)) {
      const token = localStorage.getItem("accesstoken");
      if (token) {
        config.headers = AxiosHeaders.from(config.headers);
        config.headers.set("Authorization", `Bearer ${token}`);
      }
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  },
);

// Interceptor for Response: single-flight refresh on 401
api.interceptors.response.use(
  (response) => {
    return response;
  },
  async (error) => {
    if (!axios.isAxiosError(error)) {
      return Promise.reject(error);
    }

    const originalRequest = error.config as RetryableRequestConfig | undefined;

    if (
      error.response?.status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !isExcludedAuthEndpoint(originalRequest.url)
    ) {
      originalRequest._retry = true;

      try {
        let newAccessToken: string;

        if (refreshPromise) {
          newAccessToken = await refreshPromise;
        } else {
          const currentToken = localStorage.getItem("accesstoken");
          const sentAuth = AxiosHeaders.from(originalRequest.headers).get(
            "Authorization",
          );

          if (
            currentToken &&
            typeof sentAuth === "string" &&
            sentAuth !== `Bearer ${currentToken}`
          ) {
            newAccessToken = currentToken;
          } else {
            refreshPromise = performTokenRefresh().finally(() => {
              refreshPromise = null;
            });
            newAccessToken = await refreshPromise;
          }
        }

        originalRequest.headers = AxiosHeaders.from(originalRequest.headers);
        originalRequest.headers.set("Authorization", `Bearer ${newAccessToken}`);
        return api(originalRequest);
      } catch (refreshError) {
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  },
);

const DEFAULT_AVATAR_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" fill="none"><rect width="120" height="120" rx="60" fill="#191c1f"/><circle cx="60" cy="60" r="57" stroke="#cebdff" stroke-opacity="0.22" stroke-width="2"/><circle cx="60" cy="46" r="18" fill="#cebdff" fill-opacity="0.85"/><path d="M26 102c3-19 17-30 34-30s31 11 34 30" fill="#cebdff" fill-opacity="0.45"/></svg>`;

const DEFAULT_AVATAR_URL = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(DEFAULT_AVATAR_SVG)}`;

export const getImageUrl = (url?: string | null) => {
  if (!url) return DEFAULT_AVATAR_URL;
  if (url.startsWith("/api/")) {
    return `${API_BASE_URL}${url}`;
  }
  return url;
};

export default api;
