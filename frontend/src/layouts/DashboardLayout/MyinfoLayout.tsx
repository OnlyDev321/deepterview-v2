import { useState, useContext, useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { motion } from "motion/react";
import { useNavigate } from "react-router-dom";
import type { UserProfile } from "../../types/types";
import AvatarUpload from "../../components/dashboard/myinfo/AvatarUpload";
import ProfileForm from "../../components/dashboard/myinfo/ProfileForm";
import AccountActions from "../../components/dashboard/myinfo/AccountActions";
import { authService } from "../../services/authService";
import { AuthContext } from "../../services/AuthContext";
import {
  EASE_OUT_EXPO,
  pageHeaderMotion,
  pageSectionMotion,
} from "../../lib/motion";

const MyinfoLayout = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { logout, user, setUser } = useContext(AuthContext);
  const [profile, setProfile] = useState<UserProfile>(() => ({
    name: user?.name || "",
    email: user?.email || "",
    loginId: user?.loginId || "",
    profileImageUrl: user?.profileImageUrl || "",
    bio: user?.bio || "",
    loginProvider: user?.loginProvider || "LOCAL",
  }));
  const [isLoading, setIsLoading] = useState(() => !user);
  const [isSaving, setIsSaving] = useState(false);
  const [statusNotice, setStatusNotice] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const dirtyFieldsRef = useRef<Set<keyof UserProfile>>(new Set());

  useEffect(() => {
    if (statusNotice?.type !== "success") return;
    const timer = window.setTimeout(() => {
      setStatusNotice(null);
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [statusNotice]);

  useEffect(() => {
    let cancelled = false;
    const fetchProfile = async () => {
      try {
        const data = await authService.getProfile();
        if (cancelled) return;
        const dirty = dirtyFieldsRef.current;
        setProfile((prev) => ({
          name: dirty.has("name") ? prev.name : data.name || "",
          email: dirty.has("email") ? prev.email : data.email || "",
          loginId: dirty.has("loginId") ? prev.loginId : data.loginId || "",
          profileImageUrl: dirty.has("profileImageUrl")
            ? prev.profileImageUrl
            : data.profileImageUrl || "",
          bio: dirty.has("bio") ? prev.bio : data.bio || "",
          loginProvider: dirty.has("loginProvider")
            ? prev.loginProvider
            : data.loginProvider || "LOCAL",
        }));
        if (dirty.size === 0) {
          setUser(data);
          try {
            localStorage.setItem("user", JSON.stringify(data));
          } catch {
            /* ignore localStorage access errors */
          }
        }
      } catch (error) {
        console.error("Failed to fetch profile:", error);
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };
    void fetchProfile();
    return () => {
      cancelled = true;
    };
  }, [setUser]);

  const handleFieldChange = (field: keyof UserProfile, value: string) => {
    dirtyFieldsRef.current.add(field);
    setProfile((prev) => ({ ...prev, [field]: value }));
  };

  const handleAvatarChange = async (file: File) => {
    setStatusNotice(null);
    try {
      const avatarUrl = await authService.uploadAvatar(file);
      handleFieldChange("profileImageUrl", avatarUrl);
      if (user) {
        const nextUser = { ...user, profileImageUrl: avatarUrl };
        setUser(nextUser);
        try {
          localStorage.setItem("user", JSON.stringify(nextUser));
        } catch {
          /* noop */
        }
      }
    } catch (error) {
      console.error("Failed to upload avatar:", error);
      setStatusNotice({
        type: "error",
        message: t("myinfo.avatar_upload_failed"),
      });
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    setStatusNotice(null);
    try {
      const profileUpdate = {
        name: profile.name,
        bio: profile.bio,
        ...(profile.profileImageUrl
          ? { profileImageUrl: profile.profileImageUrl }
          : {}),
      };
      const updatedUser = await authService.updateProfile(profileUpdate);
      dirtyFieldsRef.current.clear();
      setUser(updatedUser);
      try {
        localStorage.setItem("user", JSON.stringify(updatedUser));
      } catch {
        /* ignore localStorage access errors */
      }
      setStatusNotice({
        type: "success",
        message: t("myinfo.save_success"),
      });
    } catch (error) {
      console.error("Failed to update profile:", error);
      setStatusNotice({
        type: "error",
        message: t("myinfo.save_error"),
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (window.confirm(t("myinfo.confirm_delete"))) {
      try {
        await authService.deleteAccount();
        alert(t("myinfo.delete_success"));
        logout();
        navigate("/");
      } catch (error) {
        console.error("Failed to delete account:", error);
        setStatusNotice({
          type: "error",
          message: t("myinfo.delete_error"),
        });
      }
    }
  };

  if (isLoading) {
    return (
      <div
        role="status"
        aria-label={t("common.loading")}
        className="max-w-4xl mx-auto"
      >
        <motion.div className="mb-8 sm:mb-10" {...pageHeaderMotion}>
          <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight text-[#e1e2e7] mb-2">
            {t("myinfo.title")}
          </h2>
          <p className="text-[#cbc3d7]/75 text-base leading-relaxed">
            {t("myinfo.desc")}
          </p>
        </motion.div>

        <div className="bg-[#191c1f] rounded-tl-3xl rounded-tr-2xl rounded-br-3xl rounded-bl-xl p-5 sm:p-8 border-y border-r border-l-2 border-white/5 border-l-[#cebdff]/40">
          <div className="grid grid-cols-1 lg:grid-cols-[190px_minmax(0,1fr)] gap-8 lg:gap-10">
            <div className="flex flex-col items-center lg:items-start gap-6 lg:row-span-2 lg:pr-6 lg:border-r lg:border-white/10">
              <div className="w-32 h-32 sm:w-40 sm:h-40 rounded-full bg-white/5 border-2 border-[#cebdff]/10 animate-pulse" />
              <div className="flex flex-col items-center lg:items-start gap-2">
                <div className="h-6 w-32 rounded-lg bg-white/5 animate-pulse" />
                <div className="w-12 h-1 rounded-full bg-white/5 animate-pulse" />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8">
              <div className="space-y-3">
                <div className="h-3 w-20 rounded bg-white/5 animate-pulse ml-1" />
                <div className="h-14 w-full rounded-xl bg-[#111417] animate-pulse" />
              </div>
              <div className="space-y-3">
                <div className="h-3 w-20 rounded bg-white/5 animate-pulse ml-1" />
                <div className="h-14 w-full rounded-xl bg-[#111417] animate-pulse" />
              </div>
              <div className="col-span-1 md:col-span-2 space-y-3">
                <div className="h-3 w-24 rounded bg-white/5 animate-pulse ml-1" />
                <div className="h-40 w-full rounded-xl bg-[#111417] animate-pulse" />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-4 items-center justify-between pt-6 border-t border-white/10 lg:col-start-2">
              <div className="h-9 w-32 rounded-full bg-white/5 animate-pulse" />
              <div className="h-12 w-44 rounded-full bg-[#9b7fed]/20 animate-pulse" />
            </div>
          </div>
        </div>
        <span className="sr-only">{t("common.loading")}</span>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto">
      <motion.div className="mb-8 sm:mb-10" {...pageHeaderMotion}>
        <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight text-[#e1e2e7] mb-2">
          {t("myinfo.title")}
        </h2>
        <p className="text-[#cbc3d7]/75 text-base leading-relaxed">
          {t("myinfo.desc")}
        </p>
      </motion.div>

      {statusNotice && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
          role={statusNotice.type === "error" ? "alert" : "status"}
          className={`mb-6 px-5 py-3 rounded-2xl border text-sm font-medium flex items-center justify-between gap-4 ${
            statusNotice.type === "success"
              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"
              : "bg-red-500/10 border-red-500/30 text-red-400"
          }`}
        >
          <span>{statusNotice.message}</span>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            className="text-xs tracking-wide opacity-75 hover:opacity-100 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff] rounded-sm"
          >
            {t("history.close")}
          </button>
        </motion.div>
      )}

      <motion.div
        className="grid grid-cols-1 lg:grid-cols-[190px_minmax(0,1fr)] gap-8 lg:gap-10 bg-[#191c1f] rounded-tl-3xl rounded-tr-2xl rounded-br-3xl rounded-bl-xl p-5 sm:p-8 border-y border-r border-l-2 border-white/5 border-l-[#cebdff]/40"
        {...pageSectionMotion(1)}
      >
        <div className="flex flex-col items-center lg:items-start lg:row-span-2 lg:pr-6 lg:border-r lg:border-white/10">
          <AvatarUpload
            avatar={profile.profileImageUrl}
            onAvatarChange={handleAvatarChange}
          />
        </div>

        <ProfileForm profile={profile} onChange={handleFieldChange} />

        <motion.div className="lg:col-start-2" {...pageSectionMotion(2)}>
          <AccountActions
            onSave={handleSave}
            onDelete={handleDelete}
            isSaving={isSaving}
          />
        </motion.div>
      </motion.div>
    </div>
  );
};

export default MyinfoLayout;
