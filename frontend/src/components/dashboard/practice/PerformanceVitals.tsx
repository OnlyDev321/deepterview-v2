import { motion } from "motion/react";

import { useTranslation } from "react-i18next";

type PerformanceVitalsProps = {
  smileRatio: number;
  headStability: number;
  dominantEmotion: string;
};

const PerformanceVitals = ({
  smileRatio,
  headStability,
  dominantEmotion,
}: PerformanceVitalsProps) => {
  const { t } = useTranslation();

  const getEmotionColor = (emotion: string) => {
    switch (emotion.trim().toUpperCase()) {
      case "행복":
      case "HAPPY":
        return "text-emerald-400";
      case "슬픔":
      case "SAD":
        return "text-blue-500";
      case "놀람":
      case "SURPRISE":
      case "SURPRISED":
        return "text-yellow-400";
      case "분노":
      case "ANGRY":
        return "text-red-500";
      case "공포":
      case "FEAR":
        return "text-slate-400";
      case "혐오":
      case "DISGUST":
        return "text-orange-500";
      case "중립":
      case "NEUTRAL":
      default:
        return "text-[#cebdff]";
    }
  };

  const vitals = [
    {
      label: t("vitals.smile_ratio"),
      value: `${smileRatio}%`,
      progress: smileRatio,
      color: "bg-emerald-400/80",
      textColor: "text-emerald-400",
    },
    {
      label: t("vitals.head_stability"),
      value: `${headStability}%`,
      progress: headStability,
      color: "bg-[#7bd0ff]/80",
      textColor: "text-[#7bd0ff]",
    },
    {
      label: t("vitals.dominant_emotion"),
      value: dominantEmotion,
      textColor: getEmotionColor(dominantEmotion),
    },
  ];

  return (
    <section className="bg-[#191c1f] rounded-[1.2rem_1.8rem_1.2rem_2rem] p-4 sm:p-5 border border-white/[0.07] flex-1 h-full min-h-0 flex flex-col overflow-hidden">
      <h4 className="text-sm text-[#cbc3d7] font-medium mb-3 xl:mb-4">
        {t("vitals.title")}
      </h4>

      <div className="flex-1 flex flex-col justify-around gap-3 xl:gap-4 min-h-0">
        {vitals.map((v) => (
          <div key={v.label} className="space-y-1.5 xl:space-y-2">
            <div className="flex justify-between items-end gap-2">
              <span className="text-xs text-[#cbc3d7]/75 font-medium truncate">
                {v.label}
              </span>
              <span
                className={`text-lg xl:text-xl font-semibold leading-none shrink-0 ${v.textColor}`}
              >
                {v.value}
              </span>
            </div>
            {v.progress !== undefined && (
              <div className="h-2 w-full bg-black/40 rounded-full overflow-hidden border border-white/5">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${v.progress}%` }}
                  transition={{ type: "spring", stiffness: 200, damping: 25 }}
                  className={`h-full ${v.color} rounded-full`}
                />
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
};

export default PerformanceVitals;
