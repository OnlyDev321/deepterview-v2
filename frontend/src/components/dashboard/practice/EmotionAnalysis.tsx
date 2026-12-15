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
      if (val <= 20) return "bg-emerald-400/45";
      if (val <= 70) return "bg-amber-400/50";
      return "bg-red-400/50";
    }
    // For others, low is bad (red) and high is good (green)
    if (val <= 20) return "bg-red-400/50";
    if (val <= 70) return "bg-amber-400/50";
    return "bg-emerald-400/45";
  };

  return (
    <section className="bg-[#191c1f] rounded-[1.8rem_1.15rem_2rem_1.25rem] p-4 sm:p-5 border border-white/[0.07] flex-1 h-full min-h-0 flex flex-col overflow-hidden">
      <h4 className="text-sm text-[#cbc3d7] font-medium mb-3 xl:mb-4">
        {t("emotion.title")}
      </h4>

      <div className="space-y-2 xl:space-y-2.5 mb-3 xl:mb-4">
        {metrics.map((m) => (
          <div key={m.key} className="flex items-center justify-between gap-2">
            <span className="text-xs text-[#e1e2e7]/80 truncate">{m.label}</span>
            <span
              className={`px-2.5 py-1 ${m.bg} ${m.color} text-sm font-mono font-semibold rounded-lg border border-current/30 shrink-0 tabular-nums`}
            >
              {m.value}%
            </span>
          </div>
        ))}
      </div>

      <div aria-hidden="true" className="flex items-end justify-around flex-1 min-h-[76px] max-h-[148px] gap-4 xl:gap-5 mt-auto pt-2 px-1">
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
                className={`w-full ${getBarColor(
                  bar.value,
                  bar.key
                )} rounded-t-lg relative group transition-colors duration-300`}
              >
                <div className="absolute inset-0 bg-white opacity-0 group-hover:opacity-10 transition-opacity rounded-t-lg" />
              </motion.div>
            </div>
            <span className="mt-1.5 text-xs text-[#cbc3d7]/70 truncate w-full text-center shrink-0">
              {bar.label}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
};

export default EmotionAnalysis;
