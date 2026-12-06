import { useState, useContext, useEffect, useRef, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import axios from "axios";
import type { Auth } from "../../types";
import {
  ArrowRight,
  Lock,
  Eye,
  EyeOff,
  User,
} from "lucide-react";
import { useNavigate, useLocation } from "react-router-dom";
import iconGoogle from "../../assets/iconGoogle.svg";
import { AuthContext } from "../../services/AuthContext";
import { authService } from "../../services/authService";

const PASSWORD_REGEX =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&]).{8,}$/;

const Rightside = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useContext(AuthContext);

  const [activeTab, setActiveTab] = useState<Auth>(
    (location.state as { tab?: Auth } | null)?.tab || "login",
  );
  const isRegister = activeTab === "register";
  const [message, setMessage] = useState<string | null>(null);
  const [messageType, setMessageType] = useState<"error" | "success" | null>(
    null,
  );
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const messageTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (messageTimerRef.current !== null) {
        clearTimeout(messageTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const state = location.state as { tab?: Auth; error?: string } | null;
    if (state?.tab) {
      setActiveTab(state.tab);
      setMessage(null);
      setMessageType(null);
    }
    if (state?.error) {
      setMessage(state.error);
      setMessageType("error");
    }
  }, [location.state]);

  const handleTabChange = (tab: Auth) => {
    if (messageTimerRef.current !== null) {
      clearTimeout(messageTimerRef.current);
      messageTimerRef.current = null;
    }
    setActiveTab(tab);
    setMessage(null);
    setMessageType(null);
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSubmitting) return;

    const formData = new FormData(e.currentTarget);
    const id = String(formData.get("id") ?? "");
    const password = String(formData.get("password") ?? "");
    const confirmPassword = String(formData.get("confirmPassword") ?? "");

    setMessage(null);
    setMessageType(null);
    setIsSubmitting(true);

    try {
      if (isRegister) {
        if (!id.trim()) {
          setMessage(t("auth.error_id_required"));
          setMessageType("error");
          return;
        }
        if (!PASSWORD_REGEX.test(password)) {
          setMessage(t("auth.error_password_rule"));
          setMessageType("error");
          return;
        }
        if (password !== confirmPassword) {
          setMessage(t("auth.error_password_mismatch"));
          setMessageType("error");
          return;
        }

        await authService.register(id, password);
        setMessage(t("auth.success_register"));
        setMessageType("success");
        if (messageTimerRef.current !== null) {
          clearTimeout(messageTimerRef.current);
        }
        messageTimerRef.current = setTimeout(() => {
          setMessage(null);
          setMessageType(null);
          messageTimerRef.current = null;
        }, 3000);
        setActiveTab("login");
      } else {
        if (!id.trim()) {
          setMessage(t("auth.error_id_required"));
          setMessageType("error");
          return;
        }
        if (!password) {
          setMessage(t("auth.error_login_failed"));
          setMessageType("error");
          return;
        }

        const tokenData = await authService.login(id, password);
        if (!tokenData?.accessToken || !tokenData?.refreshToken) {
          throw new Error("Invalid login response");
        }
        // Save token to localStorage temporarily so getProfile can authorize
        localStorage.setItem("accesstoken", tokenData.accessToken);
        try {
          const userData = await authService.getProfile();
          login(tokenData.accessToken, tokenData.refreshToken, userData);
          navigate("/dashboard");
        } catch (profileError) {
          localStorage.removeItem("accesstoken");
          throw profileError;
        }
      }
    } catch (error: unknown) {
      const backendMessage = axios.isAxiosError<{ message?: string }>(error)
        ? error.response?.data?.message
        : undefined;
      setMessage(
        backendMessage ||
          (isRegister
            ? t("auth.error_register_failed")
            : t("auth.error_login_failed")),
      );
      setMessageType("error");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="w-full md:w-1/2 bg-background flex items-center justify-center p-6 md:p-12 lg:p-20 relative">
      <div className="w-full max-w-md">
        <div className="mb-10">
          <h2 className="text-3xl font-bold text-on-background mb-2">
            {isRegister ? t("auth.welcome_title_register") : t("auth.welcome_title_login")}
          </h2>
          <p className="text-on-surface-variant/60">
            {isRegister
              ? t("auth.welcome_desc_register")
              : t("auth.welcome_desc_login")}
          </p>
        </div>

        {/* Tab Switcher */}
        <div className="flex bg-surface-container-lowest p-1.5 rounded-full mb-10 border border-white/5">
          <button
            type="button"
            onClick={() => handleTabChange("login")}
            className={`flex-1 py-3 px-6 rounded-full font-medium transition-all duration-300 cursor-pointer ${
              activeTab === "login"
                ? "bg-surface-container-high text-primary shadow-lg"
                : "text-on-surface-variant/60 hover:text-on-background"
            }`}
          >
            {t("auth.tab_login")}
          </button>
          <button
            type="button"
            onClick={() => handleTabChange("register")}
            className={`flex-1 py-3 px-6 rounded-full font-medium transition-all duration-300 cursor-pointer ${
              activeTab === "register"
                ? "bg-surface-container-high text-primary shadow-lg"
                : "text-on-surface-variant/60 hover:text-on-background"
            }`}
          >
            {t("auth.tab_register")}
          </button>
        </div>

        {/* Form */}
        <form
          key={activeTab}
          className="space-y-6"
          onSubmit={handleSubmit}
        >
          <div className="flex flex-col gap-2">
            <label className="text-[0.7rem] uppercase tracking-[0.15em] font-bold text-primary/80 ml-4">
              {t("auth.label_id")}
            </label>
            <div className="relative group">
              <User className="absolute left-5 top-1/2 -translate-y-1/2 w-4 h-4 text-white/20 group-focus-within:text-primary transition-colors" />
              <input
                type="text"
                name="id"
                placeholder={t("auth.placeholder_id")}
                required
                className="w-full bg-surface-container-lowest border-none ring-1 ring-white/10 focus:ring-2 focus:ring-primary/50 rounded-2xl py-4 pl-14 pr-6 placeholder:text-white/20 transition-all outline-none"
              />
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <div className="flex justify-between items-center px-4">
              <label className="text-[0.7rem] uppercase tracking-[0.15em] font-bold text-primary/80">
                {t("auth.label_password")}
              </label>
              {activeTab === "login" && (
                <a
                  href="#"
                  className="text-[0.7rem] uppercase tracking-[0.15em] text-on-surface-variant/40 hover:text-primary transition-colors"
                >
                  {t("auth.forgot_password")}
                </a>
              )}
            </div>
            <div className="relative group">
              <Lock className="absolute left-5 top-1/2 -translate-y-1/2 w-4 h-4 text-white/20 group-focus-within:text-primary transition-colors" />
              <input
                type={showPassword ? "text" : "password"}
                name="password"
                placeholder="••••••••"
                required
                className="w-full bg-surface-container-lowest border-none ring-1 ring-white/10 focus:ring-2 focus:ring-primary/50 rounded-2xl py-4 pl-14 pr-12 placeholder:text-white/20 transition-all outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-5 top-1/2 -translate-y-1/2 text-white/20 hover:text-primary transition-colors cursor-pointer"
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>
          {/* when click Register button logic  */}
          {activeTab === "register" && (
            <div className="flex flex-col gap-2">
              <div className="flex justify-between items-center px-4">
                <label className="text-[0.7rem] uppercase tracking-[0.15em] font-bold text-primary/80">
                  {t("auth.label_confirm_password")}
                </label>
              </div>
              <div className="relative group">
                <Lock className="absolute left-5 top-1/2 -translate-y-1/2 w-4 h-4 text-white/20 group-focus-within:text-primary transition-colors" />
                <input
                  type={showConfirmPassword ? "text" : "password"}
                  name="confirmPassword"
                  placeholder="••••••••"
                  required
                  className="w-full bg-surface-container-lowest border-none ring-1 ring-white/10 focus:ring-2 focus:ring-primary/50 rounded-2xl py-4 pl-14 pr-12 placeholder:text-white/20 transition-all outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute right-5 top-1/2 -translate-y-1/2 text-white/20 hover:text-primary transition-colors cursor-pointer"
                >
                  {showConfirmPassword ? (
                    <EyeOff size={18} />
                  ) : (
                    <Eye size={18} />
                  )}
                </button>
              </div>
            </div>
          )}
          {activeTab === "login" && (
            <div className="flex items-center gap-3 px-4">
              <div className="relative flex items-center">
                <input
                  type="checkbox"
                  id="keep-logged"
                  className="peer appearance-none w-5 h-5 rounded border border-white/10 bg-surface-container-lowest checked:bg-primary-container checked:border-primary-container transition-all cursor-pointer"
                />
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-0 peer-checked:opacity-100 transition-opacity">
                  <div className="w-2 h-2 bg-on-background rounded-full" />
                </div>
              </div>
              <label
                htmlFor="keep-logged"
                className="text-sm text-on-surface-variant/80 cursor-pointer select-none"
              >
                {t("auth.keep_logged_in")}
              </label>
            </div>
          )}
          {activeTab === "login" && (
            <>
              {/* Divider */}
              <div className="flex items-center gap-4 my-4">
                <div className="flex-1 h-px bg-white/10" />
                <span className="text-xs text-white/40 tracking-widest">
                  {t("auth.social_login")}
                </span>
                <div className="flex-1 h-px bg-white/10" />
              </div>

              {/* Social Login */}
              <div className="grid grid-cols-1 gap-4">
                {/* Google */}
                <button
                  type="button"
                  className="w-full bg-surface-container-lowest text-white py-4 rounded-2xl flex items-center justify-center gap-3 hover:bg-white/10 transition border border-white/5 cursor-pointer"
                  onClick={() => {
                    try {
                      window.location.href = authService.getGoogleAuthUrl();
                    } catch (error) {
                      console.error("Google login error:", error);
                    }
                  }}
                >
                  <img src={iconGoogle} alt="google" className="w-5 h-5" />
                  <span className="font-medium">Google</span>
                </button>
              </div>
            </>
          )}

          {message && (
            <div
              className={`flex items-center gap-3 text-sm px-4 py-3 rounded-xl border backdrop-blur-sm transition-all duration-300
                ${
                  messageType === "error"
                    ? "bg-red-500/10 border-red-500/20 text-red-400"
                    : "bg-green-500/10 border-green-500/20 text-green-400"
                }`}
            >
              <span className="w-2 h-2 rounded-full bg-current animate-pulse" />
              <span>{message}</span>
            </div>
          )}
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full bg-primary-container text-on-background font-bold py-4 rounded-2xl glow-button flex items-center justify-center gap-2 group cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {isRegister ? t("auth.btn_register") : t("auth.btn_login")}
            {isSubmitting ? (
              <span className="w-4 h-4 rounded-full border-2 border-current border-t-transparent animate-spin" />
            ) : (
              <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            )}
          </button>
        </form>

        <div className="mt-12 text-center">
          <p className="text-sm text-on-surface-variant/50">
            {/* 조건부 렌더링: 현재 탭 상태에 따라 질문과 링크 텍스트가 바뀝니다. */}
            {isRegister ? t("auth.prompt_has_account") : t("auth.prompt_no_account")}
            <button
              type="button"
              onClick={() => handleTabChange(isRegister ? "login" : "register")}
              className="text-primary font-semibold ml-1 hover:underline underline-offset-4 decoration-primary/30 cursor-pointer bg-transparent border-0 p-0"
            >
              {isRegister ? t("auth.link_login") : t("auth.link_register")}
            </button>
          </p>
        </div>
      </div>
    </section>
  );
};

export default Rightside;
