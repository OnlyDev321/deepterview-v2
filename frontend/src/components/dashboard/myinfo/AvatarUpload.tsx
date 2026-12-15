import { useRef, useState } from "react";
import { motion } from "motion/react";
import { useTranslation } from "react-i18next";
import type { AvatarUploadProps } from "../../../types/types";
import { Camera, Loader2 } from "lucide-react";
import { getImageUrl } from "../../../lib/api";

const ALLOWED_AVATAR_TYPES = new Set(["image/png", "image/jpeg"]);
const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

const AvatarUpload = ({ avatar, onAvatarChange }: AvatarUploadProps) => {
  const { t } = useTranslation();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!ALLOWED_AVATAR_TYPES.has(file.type)) {
      setUploadError(
        t("myinfo.avatar_invalid_type", "Only PNG and JPG/JPEG images are allowed."),
      );
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setUploadError(
        t("myinfo.avatar_too_large", "Image size must be 5 MB or less."),
      );
      return;
    }

    setUploadError(null);
    setIsUploading(true);
    try {
      await Promise.resolve(onAvatarChange(file));
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="flex flex-col items-center gap-6">
      <div className="relative group">
        <motion.div
          whileHover={{ scale: 1.05 }}
          aria-busy={isUploading}
          className="relative w-40 h-40 rounded-full border-4 border-[#cebdff]/20 overflow-hidden bg-[#111417] shadow-[0_0_50px_rgba(206,189,255,0.1)]"
        >
          <img
            src={getImageUrl(avatar)}
            alt="Profile"
            className="w-full h-full object-cover"
            referrerPolicy="no-referrer"
          />
          {isUploading && (
            <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
              <Loader2 size={28} className="text-[#cebdff] animate-spin" />
            </div>
          )}
        </motion.div>

        <button
          type="button"
          disabled={isUploading}
          aria-label={t("myinfo.change_avatar", "Change profile photo")}
          onClick={() => fileInputRef.current?.click()}
          className="absolute bottom-2 right-2 w-10 h-10 bg-[#cebdff] text-[#31057e] rounded-full flex items-center justify-center shadow-lg hover:scale-110 transition-all z-10 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#191c1f]"
        >
          {isUploading ? <Loader2 size={18} aria-hidden="true" className="animate-spin" /> : <Camera size={20} aria-hidden="true" />}
        </button>

        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileChange}
          className="hidden"
          accept="image/png,image/jpeg"
        />
      </div>

      {uploadError && (
        <p role="alert" className="text-xs font-medium text-red-400 text-center">
          {uploadError}
        </p>
      )}

      <div className="text-center ">
        <h3 className="text-xl font-black text-[#e1e2e7] tracking-tight">
          {t("myinfo.profile_info")}
        </h3>
        <div className="w-12 h-1 bg-[#cebdff] mx-auto mt-2 rounded-full opacity-50" />
      </div>
    </div>
  );
};

export default AvatarUpload;
