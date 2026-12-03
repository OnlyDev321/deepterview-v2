import { useEffect, useContext, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { AuthContext } from "../services/AuthContext";
import { authService } from "../services/authService";
import { motion } from "motion/react";

const OAuth2Success = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { loginSocial } = useContext(AuthContext);
  const hasRun = useRef(false);

  useEffect(() => {
    // Dùng ref để tránh chạy 2 lần trong React StrictMode
    if (hasRun.current) return;
    hasRun.current = true;

    const handleCallback = async () => {
      const params = new URLSearchParams(window.location.search);
      const code = params.get("code");
      const error = params.get("error");

      if (window.location.search) {
        window.history.replaceState({}, document.title, window.location.pathname);
      }

      if (error || !code) {
        navigate("/signin", {
          replace: true,
          state: { error: t("auth.social_login_failed") },
        });
        return;
      }

      try {
        const { accessToken, refreshToken } =
          await authService.exchangeOAuth2Code(code);
        if (!accessToken || !refreshToken) {
          throw new Error("Missing tokens in OAuth2 exchange response");
        }
        await loginSocial(accessToken, refreshToken);
        navigate("/dashboard", { replace: true });
      } catch (err) {
        console.error("Social login failed:", err);
        navigate("/signin", {
          replace: true,
          state: { error: t("auth.social_login_error") },
        });
      }
    };

    void handleCallback();
  }, [navigate, loginSocial, t]);

  return (
    <motion.div
      className="min-h-screen bg-[#05070a] flex flex-col items-center justify-center gap-6"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.4 }}
    >
      {/* Spinner */}
      <div className="relative w-16 h-16">
        <div className="absolute inset-0 rounded-full border-4 border-white/10" />
        <div className="absolute inset-0 rounded-full border-4 border-transparent border-t-primary animate-spin" />
      </div>

      <motion.div
        className="text-center"
        initial={{ y: 10, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.4, delay: 0.2 }}
      >
        <p className="text-white/80 font-medium text-lg">{t("auth.login_processing")}</p>
        <p className="text-white/30 text-sm mt-1">{t("auth.login_please_wait")}</p>
      </motion.div>
    </motion.div>
  );
};

export default OAuth2Success;
