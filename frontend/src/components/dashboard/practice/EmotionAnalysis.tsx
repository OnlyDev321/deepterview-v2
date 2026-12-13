import { motion } from "motion/react";

import { useTranslation } from "react-i18next";

type EmotionAnalysisProps = {
  eyeContact: number;
  confidence: number;
  anxiety: number;
};

const EmotionAnalysis = ({
  eyeContact,
  confidence,
  anxiety,
}: EmotionAnalysisProps) => {
  const { t } = useTranslation();

  const getColorData = (val: number, label: string) => {
    // Shared color logic for both text badges and bars
    let colorClasses = {
      color: "text-emerald-400",
      bg: "bg-emerald-400/10",
    };

    const isAnxiety = label === "anxiety";
    const isRed = isAnxiety ? val >= 71 : val <= 20;
    const isYellow = val > 20 && val <= 70;

    if (isRed) {
      colorClasses = { color: "text-red-400", bg: "bg-red-400/10" };
    } else if (isYellow) {
      colorClasses = { color: "text-yellow-400", bg: "bg-yellow-400/10" };
    }

    return colorClasses;
  };

  const metrics = [
    {
      key: "eye_contact",
      label: t("emotion.eye_contact"),
      value: eyeContact,
      ...getColorData(eyeContact, "eye_contact"),
    },
    {
      key: "confidence",
      label: t("emotion.confidence"),
      value: confidence,
      ...getColorData(confidence, "confidence"),
    },
    {
      key: "anxiety",
      label: t("emotion.anxiety"),
      value: anxiety,
      ...getColorData(anxiety, "anxiety"),
    },
  ];

  // The bars represent the 3 metrics
  const bars = [
    { value: eyeContact, label: t("emotion.eye_contact"), key: "eye_contact" },
    { value: confidence, label: t("emotion.confidence"), key: "confidence" },
    { value: anxiety, label: t("emotion.anxiety"), key: "anxiety" },
  ];

  const getBarColor = (val: number, key: string) => {
    // For Anxiety, low is good (green) and high is bad (red)
    if (key === "anxiety") {
      if (val <= 20) return "from-green-500/50 to-green-500/10";
      if (val <= 70) return "from-yellow-500/50 to-yellow-500/10";
      return "from-red-500/50 to-red-500/10";
    }
    // For others, low is bad (red) and high is good (green)
    if (val <= 20) return "from-red-500/50 to-red-500/10";
    if (val <= 70) return "from-yellow-500/50 to-yellow-500/10";
    return "from-green-500/50 to-green-500/10";
  };

  return (
    <div className="bg-[#191c1f] rounded-[1.75rem] xl:rounded-[2rem] p-4 xl:p-5 border border-[#494454]/10 flex-1 h-full min-h-0 flex flex-col overflow-hidden">
      <h4 className="text-[0.6rem] uppercase tracking-[0.2em] text-[#cbc3d7]/60 font-bold mb-3 xl:mb-4">
        {t("emotion.title")}
      </h4>

      <div className="space-y-2 xl:space-y-2.5 mb-3 xl:mb-4">
        {metrics.map((m) => (
          <div key={m.key} className="flex items-center justify-between gap-2">
            <span className="text-xs text-[#e1e2e7]/80 truncate">{m.label}</span>
            <span
              className={`px-2.5 py-0.5 ${m.bg} ${m.color} text-sm xl:text-base font-mono font-black rounded-lg border border-current transition-all duration-300 shadow-md shrink-0`}
            >
              {m.value}%
            </span>
          </div>
        ))}
      </div>

      <div className="flex items-end justify-around flex-1 min-h-[76px] max-h-[148px] gap-4 xl:gap-5 mt-auto pt-2 px-1">
        {bars.map((bar) => (
          <div
            key={bar.key}
            className="flex flex-col items-center justify-end flex-1 h-full min-w-0"
          >
            <div className="flex-1 w-full flex items-end min-h-0">
              <motion.div
                initial={{ height: "0%" }}
                animate={{ height: `${Math.min(100, Math.max(15, bar.value))}%` }}
                transition={{ type: "spring", stiffness: 200, damping: 25 }}
                className={`w-full bg-gradient-to-t ${getBarColor(
                  bar.value,
                  bar.key
                )} rounded-t-lg relative group transition-colors duration-500 shadow-[inset_0_1px_1px_rgba(255,255,255,0.1)]`}
              >
                <div className="absolute inset-0 bg-white opacity-0 group-hover:opacity-10 transition-opacity rounded-t-lg" />
              </motion.div>
            </div>
            <span className="mt-1.5 text-[0.58rem] text-[#cbc3d7]/40 font-bold uppercase truncate w-full text-center shrink-0">
              {bar.label}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default EmotionAnalysis;
