import { useTranslation } from "react-i18next";
import type { ProfileFormProps } from "../../../types/types";

const ProfileForm = ({ profile, onChange }: ProfileFormProps) => {
  const { t } = useTranslation();
  const isSocialLogin = Boolean(profile.loginProvider && profile.loginProvider !== "LOCAL");
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8">
      <div className="space-y-3">
        <label htmlFor="profile-name" className="text-sm text-[#cbc3d7] font-medium ml-1">
          {t("myinfo.name_label")}
        </label>
        <input
          id="profile-name"
          name="name"
          autoComplete="name"
          type="text"
          value={profile.name}
          onChange={(e) => onChange("name", e.target.value)}
          placeholder={t("myinfo.name_placeholder")}
          className="w-full bg-[#111417] border border-transparent hover:border-white/10 rounded-xl py-3.5 px-4 sm:px-5 text-[#e1e2e7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff] focus-visible:border-[#cebdff]/50 transition-colors"
        />
      </div>

      <div className="space-y-3">
        <label htmlFor="profile-login" className="text-sm text-[#cbc3d7] font-medium ml-1">
          {isSocialLogin ? t("myinfo.email_label") : t("myinfo.id_label")}
        </label>
        <input
          id="profile-login"
          name={isSocialLogin ? "email" : "loginId"}
          autoComplete={isSocialLogin ? "email" : "username"}
          type={isSocialLogin ? "email" : "text"}
          value={isSocialLogin ? profile.email : profile.loginId}
          disabled
          className="w-full bg-[#111417] border border-transparent rounded-xl py-3.5 px-4 sm:px-5 text-[#cbc3d7]/70 opacity-75 cursor-not-allowed outline-none"
        />
      </div>

      <div className="col-span-1 md:col-span-2 space-y-3">
        <label htmlFor="profile-bio" className="text-sm text-[#cbc3d7] font-medium ml-1">
          {t("myinfo.bio_label")}
        </label>
        <textarea
          id="profile-bio"
          name="bio"
          autoComplete="off"
          value={profile.bio}
          onChange={(e) => onChange("bio", e.target.value)}
          placeholder={t("myinfo.bio_placeholder")}
          rows={6}
          className="w-full bg-[#111417] border border-transparent hover:border-white/10 rounded-xl py-3.5 px-4 sm:px-5 text-[#e1e2e7] leading-relaxed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff] focus-visible:border-[#cebdff]/50 transition-colors resize-y"
        />
      </div>
    </div>
  );
};

export default ProfileForm;
