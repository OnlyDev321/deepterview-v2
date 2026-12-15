import { motion } from "motion/react";
import { useTranslation } from "react-i18next";
import type { AccountActionsProps } from "../../../types/types";
import { Save, Trash2 } from "lucide-react";

const AccountActions = ({
  onSave,
  onDelete,
  isSaving,
}: AccountActionsProps) => {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col sm:flex-row gap-4 items-center justify-between pt-8 border-t border-[#494454]/10">
      <motion.button
        type="button"
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
        onClick={onDelete}
        className="flex items-center gap-2 text-red-300 hover:text-red-200 transition-colors text-sm font-medium px-4 py-2 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300 rounded-lg"
      >
        <Trash2 size={16} />
        {t("myinfo.delete_account")}
      </motion.button>

      <motion.button
        type="button"
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
        onClick={onSave}
        disabled={isSaving}
        className="flex items-center justify-center gap-3 px-7 sm:px-9 py-3.5 bg-[#9b7fed] text-[#1b1230] rounded-xl text-sm font-semibold hover:brightness-110 transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff] focus-visible:ring-offset-2 focus-visible:ring-offset-[#191c1f]"
      >
        <Save size={16} />
        {isSaving ? t("myinfo.saving") : t("myinfo.save_changes")}
      </motion.button>
    </div>
  );
};

export default AccountActions;
