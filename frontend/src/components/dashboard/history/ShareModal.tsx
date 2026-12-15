import { motion } from "motion/react";
import { useTranslation } from "react-i18next";
import { X, Check, Copy, Link2, Link2Off } from "lucide-react";
import { useEffect, useRef, useState } from "react";

interface ShareModalProps {
  shareToken: string;
  shareEnabled: boolean;
  onClose: () => void;
  onToggle: () => void;
}

const ShareModal = ({ shareToken, shareEnabled, onClose, onToggle }: ShareModalProps) => {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    const dialog = dialogRef.current;
    const getFocusable = () =>
      Array.from(
        dialog?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      );

    getFocusable()[0]?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") return;

      const focusable = getFocusable();
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      previousFocus?.focus();
    };
  }, []);

  const shareUrl = `${window.location.origin}/report/${shareToken}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const input = document.createElement("input");
      input.value = shareUrl;
      document.body.appendChild(input);
      input.select();
      document.execCommand("copy");
      document.body.removeChild(input);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-modal-title"
        ref={dialogRef}
        tabIndex={-1}
        className="bg-[#191c1f] border border-white/10 rounded-2xl p-5 sm:p-6 w-full max-w-md shadow-xl"
        initial={{ scale: 0.98, opacity: 0, y: 8 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.98, opacity: 0, y: 8 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#cebdff]/10 flex items-center justify-center border border-[#cebdff]/20">
              {shareEnabled ? (
                <Link2 size={18} aria-hidden="true" className="text-[#cebdff]" />
              ) : (
                <Link2Off size={18} aria-hidden="true" className="text-[#cbc3d7]/40" />
              )}
            </div>
            <h3 id="share-modal-title" className="text-lg font-semibold text-[#e1e2e7]">
              {t("share.modal_title")}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("history.close")}
            className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/10 flex items-center justify-center text-[#cbc3d7]/70 hover:text-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff]"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <p className="text-sm text-[#cbc3d7]/60 mb-6 leading-relaxed">
          {shareEnabled
            ? t("share.modal_desc_on")
            : t("share.modal_desc_off")}
        </p>

        {shareEnabled && (
          <div className="flex items-center gap-2 mb-6 p-3 bg-black/40 rounded-2xl border border-white/5">
            <input
              type="text"
              aria-label={t("share.copy_link")}
              readOnly
              value={shareUrl}
              className="min-w-0 flex-1 bg-transparent text-sm text-[#e1e2e7] outline-none truncate"
            />
            <button
              type="button"
              onClick={handleCopy}
              aria-label={t("share.copy_link")}
              className="shrink-0 w-9 h-9 rounded-xl bg-[#cebdff]/10 hover:bg-[#cebdff]/20 flex items-center justify-center text-[#cebdff] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff]"
            >
              {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
            </button>
          </div>
        )}

        <div className="flex gap-3">
          <button
            type="button"
            onClick={onToggle}
            className={`flex-1 px-5 py-3 rounded-xl text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff] ${
              shareEnabled
                ? "bg-red-500/10 text-red-400 border border-red-500/20 hover:bg-red-500/20"
                : "bg-[#9b7fed] text-[#1b1230] hover:brightness-110"
            }`}
          >
            {shareEnabled ? t("share.disable") : t("share.enable")}
          </button>
          {copied && (
            <span role="status" className="flex items-center text-xs text-emerald-300 font-medium whitespace-nowrap">
              {t("share.copied")}
            </span>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
};

export default ShareModal;
