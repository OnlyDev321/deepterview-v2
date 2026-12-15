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
        await login(tokenData.accessToken, tokenData.refreshToken);
        navigate("/dashboard");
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
    <section className="w-full md:w-1/2 bg-background flex items-center justify-center px-6 py-7 md:px-10 md:py-6 lg:px-16 relative">
      <div className="w-full max-w-md">
        <div className="mb-5">
          <h2 className="text-2xl font-semibold tracking-[-0.025em] text-on-background mb-1.5 sm:text-3xl">
            {isRegister ? t("auth.welcome_title_register") : t("auth.welcome_title_login")}
          </h2>
          <p className="text-sm leading-6 text-on-surface-variant/75 sm:text-base">
            {isRegister
              ? t("auth.welcome_desc_register")
              : t("auth.welcome_desc_login")}
          </p>
        </div>

        {/* Tab Switcher */}
        <div
          role="tablist"
          className="flex bg-surface-container-lowest p-1 rounded-xl mb-5 border border-white/[0.07]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "login"}
            onClick={() => handleTabChange("login")}
            className={`flex-1 py-2.5 px-4 rounded-lg text-sm font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              activeTab === "login"
                ? "bg-surface-container-high text-primary"
                : "text-on-surface-variant/60 hover:text-on-background"
            }`}
          >
            {t("auth.tab_login")}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "register"}
            onClick={() => handleTabChange("register")}
            className={`flex-1 py-2.5 px-4 rounded-lg text-sm font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              activeTab === "register"
                ? "bg-surface-container-high text-primary"
                : "text-on-surface-variant/60 hover:text-on-background"
            }`}
          >
            {t("auth.tab_register")}
          </button>
        </div>

        {/* Form */}
        <form
          key={activeTab}
          className="space-y-4"
          onSubmit={handleSubmit}
        >
          <div className="flex flex-col gap-2">
            <label htmlFor="auth-id" className="text-sm font-medium text-on-surface-variant ml-1">
              {t("auth.label_id")}
            </label>
            <div className="relative group">
              <User className="absolute left-5 top-1/2 -translate-y-1/2 w-4 h-4 text-white/20 group-focus-within:text-primary transition-colors" />
              <input
                type="text"
                id="auth-id"
                name="id"
                autoComplete="username"
                placeholder={t("auth.placeholder_id")}
                required
                className="w-full bg-surface-container-lowest border-none ring-1 ring-white/10 focus-visible:ring-2 focus-visible:ring-primary/70 rounded-xl py-3.5 pl-12 pr-5 placeholder:text-white/35 outline-none"
              />
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <div className="flex justify-between items-center px-1">
              <label
                htmlFor="auth-password"
                className="text-sm font-medium text-on-surface-variant"
              >
                {t("auth.label_password")}
              </label>
              {activeTab === "login" && (
                <a
                  href="#"
                  className="text-xs text-on-surface-variant/65 hover:text-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-sm"
                >
                  {t("auth.forgot_password")}
                </a>
              )}
            </div>
            <div className="relative group">
              <Lock className="absolute left-5 top-1/2 -translate-y-1/2 w-4 h-4 text-white/20 group-focus-within:text-primary transition-colors" />
              <input
                type={showPassword ? "text" : "password"}
                id="auth-password"
                name="password"
                autoComplete={isRegister ? "new-password" : "current-password"}
                placeholder="••••••••"
                required
                className="w-full bg-surface-container-lowest border-none ring-1 ring-white/10 focus-visible:ring-2 focus-visible:ring-primary/70 rounded-xl py-3.5 pl-12 pr-12 placeholder:text-white/35 outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={t(showPassword ? "auth.hide_password" : "auth.show_password")}
                aria-pressed={showPassword}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-on-surface-variant/60 hover:text-primary transition-colors cursor-pointer rounded p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {showPassword ? (
                  <EyeOff aria-hidden="true" size={18} />
                ) : (
                  <Eye aria-hidden="true" size={18} />
                )}
              </button>
            </div>
          </div>
          {/* when click Register button logic  */}
          {activeTab === "register" && (
            <div className="flex flex-col gap-2">
              <div className="flex justify-between items-center px-1">
                <label
                  htmlFor="auth-confirm-password"
                  className="text-sm font-medium text-on-surface-variant"
                >
                  {t("auth.label_confirm_password")}
                </label>
              </div>
              <div className="relative group">
                <Lock className="absolute left-5 top-1/2 -translate-y-1/2 w-4 h-4 text-white/20 group-focus-within:text-primary transition-colors" />
                <input
                  type={showConfirmPassword ? "text" : "password"}
                  id="auth-confirm-password"
                  name="confirmPassword"
                  autoComplete="new-password"
                  placeholder="••••••••"
                  required
                  className="w-full bg-surface-container-lowest border-none ring-1 ring-white/10 focus-visible:ring-2 focus-visible:ring-primary/70 rounded-xl py-3.5 pl-12 pr-12 placeholder:text-white/35 outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  aria-label={t(showConfirmPassword ? "auth.hide_password" : "auth.show_password")}
                  aria-pressed={showConfirmPassword}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-on-surface-variant/60 hover:text-primary transition-colors cursor-pointer rounded p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  {showConfirmPassword ? (
                    <EyeOff aria-hidden="true" size={18} />
                  ) : (
                    <Eye aria-hidden="true" size={18} />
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
                  className="peer appearance-none w-5 h-5 rounded border border-white/15 bg-surface-container-lowest checked:bg-primary-container checked:border-primary-container transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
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
              <div className="flex items-center gap-4 my-3">
                <div className="flex-1 h-px bg-white/10" />
                <span className="text-xs text-on-surface-variant/65">
                  {t("auth.social_login")}
                </span>
                <div className="flex-1 h-px bg-white/10" />
              </div>

              {/* Social Login */}
              <div className="grid grid-cols-1 gap-4">
                {/* Google */}
                <button
                  type="button"
                  className="w-full bg-surface-container-lowest text-white py-3.5 rounded-xl flex items-center justify-center gap-3 hover:bg-white/[0.07] transition-colors border border-white/[0.07] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  onClick={() => {
                    try {
                      window.location.href = authService.getGoogleAuthUrl();
                    } catch (error) {
                      console.error("Google login error:", error);
                    }
                  }}
                >
                  <img src={iconGoogle} alt="" aria-hidden="true" className="w-5 h-5" width={20} height={20} />
                  <span className="font-medium">Google</span>
                </button>
              </div>
            </>
          )}

          {message && (
            <div
              role={messageType === "error" ? "alert" : "status"}
              aria-live="polite"
              className={`flex items-center gap-3 text-sm px-4 py-3 rounded-xl border backdrop-blur-sm transition-all duration-300
                ${
                  messageType === "error"
                    ? "bg-red-500/10 border-red-500/20 text-red-400"
                    : "bg-green-500/10 border-green-500/20 text-green-400"
                }`}
            >
              <span aria-hidden="true" className="w-2 h-2 rounded-full bg-current" />
              <span>{message}</span>
            </div>
          )}
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full bg-primary-container text-on-background font-semibold py-3.5 rounded-xl hover:bg-primary-container/90 transition-colors flex items-center justify-center gap-2 group cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            {isRegister ? t("auth.btn_register") : t("auth.btn_login")}
            {isSubmitting ? (
              <span className="w-4 h-4 rounded-full border-2 border-current border-t-transparent animate-spin" />
            ) : (
              <ArrowRight aria-hidden="true" className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            )}
          </button>
        </form>
      </div>
    </section>
  );
};

export default Rightside;
