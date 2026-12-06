import { useState, useEffect, useCallback, type ReactNode } from "react";
import { AuthContext } from "../services/AuthContext";
import { authService } from "../services/authService";
import type { User } from "../types";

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
    const refreshToken = localStorage.getItem("refreshtoken");
    if (refreshToken) {
      void authService.logout(refreshToken);
    }

    localStorage.removeItem("accesstoken");
    localStorage.removeItem("refreshtoken");
    localStorage.removeItem("user");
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

    setAccessToken(null);
    setUser(null);
    setIsLogged(false);
  }, []);

  useEffect(() => {
    const handleForceLogout = () => {
      logout();
    };

    const handleTokenRefreshed = (event: Event) => {
      const customEvent = event as CustomEvent<{ accessToken?: string }>;
      const newToken =
        customEvent.detail?.accessToken ?? localStorage.getItem("accesstoken");
      if (newToken) {
        setAccessToken(newToken);
        setIsLogged(true);
      }
    };

    window.addEventListener("auth:force-logout", handleForceLogout);
    window.addEventListener("auth:token-refreshed", handleTokenRefreshed);
    return () => {
      window.removeEventListener("auth:force-logout", handleForceLogout);
      window.removeEventListener("auth:token-refreshed", handleTokenRefreshed);
    };
  }, [logout]);

  // Normal login (ID/PW)
  const login = useCallback(
    (newAccessToken: string, refreshToken: string, userData: User) => {
      localStorage.setItem("accesstoken", newAccessToken);
      localStorage.setItem("refreshtoken", refreshToken);
      localStorage.setItem("user", JSON.stringify(userData));
      setAccessToken(newAccessToken);
      setUser(userData);
      setIsLogged(true);
    },
    [],
  );

  // Social login logic (fetch profile after getting tokens)
  const loginSocial = useCallback(
    async (newAccessToken: string, refreshToken: string) => {
      try {
        localStorage.setItem("accesstoken", newAccessToken);
        localStorage.setItem("refreshtoken", refreshToken);

        const userData = await authService.getProfile();
        localStorage.setItem("user", JSON.stringify(userData));

        setAccessToken(newAccessToken);
        setUser(userData);
        setIsLogged(true);
      } catch (error) {
        console.error("Social login failed:", error);
        logout();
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
        loginSocial,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export default AuthProvider;
