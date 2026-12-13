import { useState, useEffect, useCallback, type ReactNode } from "react";
import { authSession, resetAuthSession } from "../lib/api";
import { clearDashboardCache } from "../lib/dashboardCache";
import { AuthContext } from "../services/AuthContext";
import { authService } from "../services/authService";
import type { User } from "../types";

function clearClientSessionCaches(): void {
  clearDashboardCache();
  localStorage.removeItem("analysisNotifications");

  try {
    sessionStorage.removeItem("activeSessionId");
    sessionStorage.removeItem("analyzingSessionIds");
    sessionStorage.removeItem("interviewActive");
    Object.keys(sessionStorage).forEach((key) => {
      if (key.startsWith("historyFilters.")) {
        sessionStorage.removeItem(key);
      }
    });
  } catch {
    /* ignore sessionStorage access errors */
  }
}

const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [accessToken, setAccessToken] = useState<string | null>(() =>
    localStorage.getItem("accesstoken"),
  );
  const [user, setUser] = useState<User | null>(() => {
    const savedUser = localStorage.getItem("user");
    if (!savedUser) return null;
    try {
      return JSON.parse(savedUser) as User;
    } catch {
      localStorage.removeItem("user");
      return null;
    }
  });
  const [isLogged, setIsLogged] = useState<boolean>(() =>
    Boolean(localStorage.getItem("accesstoken")),
  );

  const logout = useCallback(() => {
    resetAuthSession();
    const refreshToken = localStorage.getItem("refreshtoken");
    if (refreshToken) {
      void authService.logout(refreshToken);
    }

    localStorage.removeItem("accesstoken");
    localStorage.removeItem("refreshtoken");
    localStorage.removeItem("user");
    clearClientSessionCaches();

    setAccessToken(null);
    setUser(null);
    setIsLogged(false);
  }, []);

  useEffect(() => {
    const handleForceLogout = () => {
      logout();
    };

    const handleTokenRefreshed = (event: Event) => {
      const customEvent = event as CustomEvent<{
        accessToken?: string;
        session?: string;
      }>;
      if (
        customEvent.detail?.session &&
        customEvent.detail.session !== authSession()
      ) {
        return;
      }
      const newToken =
        customEvent.detail?.accessToken ?? localStorage.getItem("accesstoken");
      if (newToken) {
        setAccessToken(newToken);
        if (localStorage.getItem("user")) {
          setIsLogged(true);
        }
      }
    };

    window.addEventListener("auth:force-logout", handleForceLogout);
    window.addEventListener("auth:token-refreshed", handleTokenRefreshed);
    return () => {
      window.removeEventListener("auth:force-logout", handleForceLogout);
      window.removeEventListener("auth:token-refreshed", handleTokenRefreshed);
    };
  }, [logout]);

  const login = useCallback(
    async (newAccessToken: string, refreshToken: string) => {
      const session = resetAuthSession();
      clearClientSessionCaches();
      localStorage.removeItem("user");
      try {
        localStorage.setItem("accesstoken", newAccessToken);
        localStorage.setItem("refreshtoken", refreshToken);

        const userData = await authService.getProfile();
        if (session !== authSession()) throw new Error("Session changed");
        localStorage.setItem("user", JSON.stringify(userData));

        setAccessToken(localStorage.getItem("accesstoken") ?? newAccessToken);
        setUser(userData);
        setIsLogged(true);
      } catch (error) {
        if (session === authSession()) logout();
        throw error;
      }
    },
    [logout],
  );

  return (
    <AuthContext.Provider
      value={{
        accessToken,
        user,
        setUser,
        isLogged,
        setIsLogged,
        setAccessToken,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export default AuthProvider;
