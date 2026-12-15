import { motion, useReducedMotion } from "motion/react";
import { useTranslation } from "react-i18next";
import interviewAvatar from "../../assets/interviewAvatar.jpeg";
import sessionWaveBg from "../../assets/sessionWaveBg.webp";
import iconLightbulb from "../../assets/iconLightbulb.svg";
import iconPlaySmall from "../../assets/iconPlaySmall.svg";

const EMOTION_BARS = [
  { height: "h-12", color: "bg-[#cebdff]/30", delay: 0 },
  { height: "h-20", color: "bg-[#cebdff]/55", delay: 0.18 },
  { height: "h-28", color: "bg-[#cebdff]", delay: 0.09 },
  { height: "h-[4.5rem]", color: "bg-[#7bd0ff]/55", delay: 0.26 },
  { height: "h-10", color: "bg-[#7bd0ff]/30", delay: 0.32 },
] as const;

const WAVEFORM_BARS = ["h-2", "h-3.5", "h-5", "h-3", "h-4.5", "h-2.5", "h-4"] as const;

const MockUiSection = () => {
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion();

  return (
    <section
      id="simulation"
      className="w-full max-w-[1232px] scroll-mt-24 px-4 sm:px-6"
      aria-labelledby="mock-session-title"
    >
      <div className="overflow-hidden rounded-[28px_28px_14px_28px] border border-white/10 bg-[#111417] p-4 sm:rounded-[32px_32px_16px_32px] sm:p-6 lg:p-7">
        <header className="flex flex-col gap-4 border-b border-white/10 pb-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#323539]">
              <img
                src={interviewAvatar}
                alt=""
                className="size-full object-cover opacity-80"
                width={40}
                height={40}
              />
            </div>
            <div className="min-w-0">
              <h2
                id="mock-session-title"
                className="text-sm font-semibold text-[#e1e2e7]"
              >
                {t("mock_ui.session_title")}
              </h2>
              <p className="mt-0.5 text-xs text-[#cbc3d7]/70">
                {t("mock_ui.job_label")}: {t("mock_ui.job_value")}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <div className="inline-flex items-center gap-2 rounded-lg border border-red-400/20 bg-red-400/[0.07] px-2.5 py-1.5">
              <span
                className="size-1.5 rounded-full bg-[#f87171]"
                aria-hidden="true"
              />
              <span className="text-xs font-medium text-[#fca5a5]">
                {t("mock_ui.recording")}
              </span>
            </div>
            <span className="rounded-lg bg-[#191c1f] px-2.5 py-1.5 font-mono text-xs tabular-nums text-[#cbc3d7]">
              00:14:52
            </span>
          </div>
        </header>

        <div className="grid grid-cols-1 gap-5 pt-5 lg:grid-cols-[minmax(0,1fr)_280px] lg:gap-8 lg:pt-6">
          <div className="flex min-w-0 flex-col gap-4">
            <div className="relative isolate flex min-h-[250px] items-center justify-center overflow-hidden rounded-[24px_24px_10px_24px] bg-[#0c0e12] px-5 py-10 sm:min-h-[320px] sm:px-10">
              <img
                loading="lazy"
                decoding="async"
                src={sessionWaveBg}
                alt=""
                className="absolute inset-0 -z-10 size-full object-cover object-center opacity-20"
                width={1280}
                height={720}
              />
              <div className="absolute inset-0 -z-10 bg-gradient-to-b from-[#0c0e12]/25 via-[#0c0e12]/55 to-[#0c0e12]/80" />
              <div className="flex max-w-xl flex-col items-center text-center">
                <img
                  src={iconLightbulb}
                  alt=""
                  aria-hidden="true"
                  className="mb-4 h-9 w-9 object-contain opacity-90"
                  width={36}
                  height={36}
                />
                <div
                  className="mb-4 flex h-5 items-center gap-1.5"
                  aria-hidden="true"
                >
                  <span className="h-px w-5 bg-[#cebdff]/35" />
                  <span className="flex h-full items-center gap-[3px]">
                    {WAVEFORM_BARS.map((height, index) => (
                      <span
                        key={index}
                        className={`w-[2px] rounded-full ${height} ${index < 4 ? "bg-[#cebdff]/65" : "bg-[#7bd0ff]/65"}`}
                      />
                    ))}
                  </span>
                  <span className="h-px w-5 bg-[#7bd0ff]/35" />
                </div>
                <p className="text-base font-medium leading-7 text-[#e1e2e7] sm:text-lg sm:leading-8">
                  {t("mock_ui.question_text")}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 border-t border-white/[0.08] pt-3 sm:gap-4">
              <span className="relative flex size-9 shrink-0 items-center justify-center rounded-full bg-[#cebdff]/[0.07]">
                <span
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full border border-[#cebdff]/20"
                />
                <span
                  aria-hidden="true"
                  className="absolute inset-[5px] rounded-full border border-[#7bd0ff]/20"
                />
                <img
                  src={iconPlaySmall}
                  alt=""
                  aria-hidden="true"
                  className="relative h-3 w-2 object-contain"
                  width={8}
                  height={12}
                />
              </span>
              <div
                role="progressbar"
                aria-label={t("mock_ui.analyzing")}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={66}
                className="h-2 flex-1 overflow-hidden rounded-full bg-white/[0.08]"
              >
                <motion.div
                  initial={false}
                  animate={{
                    backgroundPosition: reduceMotion
                      ? "50% 50%"
                      : ["0% 50%", "100% 50%"],
                  }}
                  transition={
                    reduceMotion
                      ? { duration: 0 }
                      : { duration: 5, ease: "linear", repeat: Infinity }
                  }
                  style={{
                    backgroundImage:
                      "linear-gradient(100deg, #cebdff 0%, #7bd0ff 48%, #cebdff 100%)",
                    backgroundSize: "200% 100%",
                  }}
                  className="h-full w-[66%] rounded-full"
                />
              </div>
              <span className="text-xs text-[#cbc3d7]">
                {t("mock_ui.analyzing")}
              </span>
            </div>
          </div>

          <aside className="grid grid-cols-1 gap-6 border-t border-white/[0.08] pt-5 sm:grid-cols-2 lg:grid-cols-1 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
            <section>
              <h3 className="mb-3 text-sm font-semibold text-[#e1e2e7]">
                {t("mock_ui.realtime_analysis")}
              </h3>
              <ul className="divide-y divide-white/[0.07] border-y border-white/[0.07]">
                <li className="flex items-center justify-between gap-4 py-2.5 text-sm first:pt-0 last:pb-0">
                  <span className="text-[#cbc3d7]/75">{t("mock_ui.confidence")}</span>
                  <span className="font-semibold tabular-nums text-[#cebdff]">88%</span>
                </li>
                <li className="flex items-center justify-between gap-4 py-2.5 text-sm">
                  <span className="text-[#cbc3d7]/75">{t("mock_ui.speech_speed")}</span>
                  <span className="font-semibold text-[#7bd0ff]">{t("mock_ui.speech_speed_value")}</span>
                </li>
                <li className="flex items-center justify-between gap-4 py-2.5 text-sm first:pt-0 last:pb-0">
                  <span className="text-[#cbc3d7]/75">{t("mock_ui.fillers")}</span>
                  <span className="text-[#e1e2e7]">{t("mock_ui.fillers_value")}</span>
                </li>
              </ul>
            </section>

            <section className="sm:pl-4 lg:pl-0">
              <h3 className="mb-3 text-sm font-semibold text-[#e1e2e7]">
                {t("mock_ui.emotion_analysis")}
              </h3>
              <div
                aria-hidden="true"
                className="flex h-28 items-end justify-center gap-2 border-b border-white/[0.07] pb-1"
              >
                {EMOTION_BARS.map((bar, index) => (
                  <motion.div
                    key={index}
                    initial={false}
                    animate={{
                      scaleY: reduceMotion ? 1 : [0.94, 1.035, 0.94],
                    }}
                    transition={
                      reduceMotion
                        ? { duration: 0 }
                        : {
                            duration: 4.8,
                            ease: "easeInOut",
                            repeat: Infinity,
                            delay: bar.delay,
                          }
                    }
                    className={`flex-1 origin-bottom rounded-t-sm ${bar.height} ${bar.color}`}
                  />
                ))}
              </div>
              <p className="mt-3 text-center text-xs text-[#cbc3d7]/65">
                {t("mock_ui.system_status")}
              </p>
            </section>
          </aside>
        </div>
      </div>
    </section>
  );
};

export default MockUiSection;
