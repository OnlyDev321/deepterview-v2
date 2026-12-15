import iconEye from "../../assets/iconEye.svg";
import iconPeople from "../../assets/iconPeople.svg";
import iconLightning from "../../assets/iconLightning.svg";
import iconChart from "../../assets/iconChart.svg";
import personaAvatar1 from "../../assets/personaAvatar1.jpeg";
import personaAvatar2 from "../../assets/personaAvatar2.jpeg";

import { useTranslation } from "react-i18next";

const PERSONA_PILLS = [
  { name: "Google", tagKey: "features.persona_google_tag", dot: "bg-[#7bd0ff]" },
  { name: "Naver", tagKey: "features.persona_naver_tag", dot: "bg-emerald-400" },
  { name: "Microsoft", tagKey: "features.persona_microsoft_tag", dot: "bg-[#cebdff]" },
  { name: "Kakao", tagKey: "features.persona_kakao_tag", dot: "bg-amber-400" },
  { name: "Amazon", tagKey: "features.persona_amazon_tag", dot: "bg-orange-400" },
  { name: "Startup", tagKey: "features.persona_startup_tag", dot: "bg-violet-400" },
];

const FeaturesSection = () => {
  const { t } = useTranslation();
  return (
    <section
      id="resources"
      className="flex w-full max-w-[1280px] flex-col gap-12 scroll-mt-24 px-6 pt-8"
      aria-labelledby="features-heading"
    >
      <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-xl space-y-4">
          <h2
            id="features-heading"
            className="text-3xl font-bold tracking-[-0.025em] text-[#e1e2e7] sm:text-4xl"
          >
            <span className="block leading-10">{t("features.title_1")}</span>
            <span className="block leading-10 text-[#cebdff]">
              {t("features.title_2")}
            </span>
          </h2>
          <p className="text-base leading-[26px] text-[#cbc3d7]">
            {t("features.desc")}
          </p>
        </div>
        <div className="hidden h-px w-32 shrink-0 bg-[rgba(255,255,255,0.1)] lg:block" />
      </div>

      <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-4 lg:grid-rows-[minmax(400px,auto)_auto]">
        <article className="flex min-h-[400px] flex-col justify-between rounded-[48px] border border-[rgba(255,255,255,0.05)] bg-[rgba(12,14,18,0.6)] p-10 backdrop-blur-[20px] lg:col-span-2">
          <div className="space-y-6">
            <div className="flex size-14 items-center justify-center rounded-full bg-[rgba(206,189,255,0.1)] shadow-[0_0_20px_0_rgba(206,189,255,0.1)]">
              <img src={iconEye} alt="" className="h-5 w-7 object-contain" />
            </div>
            <h3 className="text-xl font-bold tracking-[-0.025em] text-[#e1e2e7] sm:text-2xl">
              {t("features.card1_title")}
            </h3>
            <p className="max-w-[515px] text-base font-light leading-[26px] text-[#cbc3d7]">
              {t("features.card1_desc")}
            </p>
          </div>
          <div className="mt-8 flex gap-2 pt-2">
            <span className="size-2 rounded-full bg-[#cebdff]" />
            <span className="size-2 rounded-full bg-[rgba(255,255,255,0.1)]" />
            <span className="size-2 rounded-full bg-[rgba(255,255,255,0.1)]" />
          </div>
        </article>

        <article className="flex min-h-[400px] flex-col justify-between rounded-[48px] border border-[rgba(255,255,255,0.05)] bg-[rgba(12,14,18,0.6)] p-10 backdrop-blur-[20px] lg:col-span-2">
          <div className="space-y-6">
            <div className="flex size-14 items-center justify-center rounded-full bg-[rgba(123,208,255,0.1)] shadow-[0_0_20px_0_rgba(123,208,255,0.1)]">
              <img
                src={iconPeople}
                alt=""
                className="h-3.5 w-7 object-contain"
              />
            </div>
            <h3 className="text-xl font-bold tracking-[-0.025em] text-[#e1e2e7] sm:text-2xl">
              {t("features.card2_title")}
            </h3>
            <p className="max-w-[507px] text-base font-light leading-[26px] text-[#cbc3d7]">
              {t("features.card2_desc")}
            </p>
          </div>
          <div className="relative mt-8 pt-2">
            {/* Soft ambient glow blending directly into the card surface (no hard rectangular frame) */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -inset-x-3 -inset-y-2 bg-[radial-gradient(ellipse_at_center,rgba(206,189,255,0.14),rgba(123,208,255,0.06)_50%,transparent_76%)] blur-xl"
            />
            <div className="relative grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {PERSONA_PILLS.map((pill) => (
                <div
                  key={pill.name}
                  className="flex items-center gap-2.5 rounded-full border border-white/[0.07] bg-[#161920]/75 px-3.5 py-2 text-xs backdrop-blur-md shadow-[0_6px_20px_rgba(0,0,0,0.22)] min-w-0"
                >
                  <span className={`size-2 rounded-full shrink-0 ${pill.dot}`} />
                  <span className="font-bold text-[#e1e2e7] shrink-0">
                    {pill.name}
                  </span>
                  <span className="truncate text-[0.68rem] text-[#cbc3d7]/65">
                    {t(pill.tagKey)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </article>

        <article className="relative min-h-[220px] overflow-hidden rounded-[48px] border border-[rgba(255,255,255,0.05)] bg-[rgba(12,14,18,0.6)] p-8 backdrop-blur-[20px] lg:col-span-1">
          <img
            src={iconLightning}
            alt=""
            className="mb-4 h-6 w-4 object-contain"
          />
          <h3 className="text-lg font-bold text-[#e1e2e7]">
            {t("features.card3_title")}
          </h3>
          <p className="mt-2 max-w-[216px] text-xs leading-[19.5px] text-[#cbc3d7]">
            {t("features.card3_desc")}
          </p>
        </article>

        <article className="relative min-h-[220px] overflow-hidden rounded-[48px] border border-[rgba(255,255,255,0.05)] bg-[rgba(12,14,18,0.6)] p-8 backdrop-blur-[20px] lg:col-span-1">
          <img src={iconChart} alt="" className="mb-4 h-6 w-6 object-contain" />
          <h3 className="text-lg font-bold text-[#e1e2e7]">
            {t("features.card4_title")}
          </h3>
          <p className="mt-2 max-w-[204px] text-xs leading-[19.5px] text-[#cbc3d7]">
            {t("features.card4_desc")}
          </p>
        </article>

        <article className="flex min-h-[220px] items-center gap-6 rounded-[48px] border border-[rgba(255,255,255,0.05)] bg-[rgba(12,14,18,0.6)] p-8 backdrop-blur-[20px] lg:col-span-2">
          <div className="min-w-0 flex-1 space-y-2">
            <h3 className="text-lg font-bold text-[#e1e2e7]">
              {t("features.card5_title")}
            </h3>
            <p className="text-xs leading-[19.5px] text-[#cbc3d7]">
              {t("features.card5_desc")}
            </p>
          </div>
          <div className="flex shrink-0 items-center pr-4">
            <div className="-mr-4 flex size-12 items-center justify-center overflow-hidden rounded-full border-2 border-[#05070a] bg-[#323539] p-0.5">
              <img
                src={personaAvatar1}
                alt=""
                className="size-full object-cover"
              />
            </div>
            <div className="-mr-4 flex size-12 items-center justify-center overflow-hidden rounded-full border-2 border-[#05070a] bg-[#323539] p-0.5">
              <img
                src={personaAvatar2}
                alt=""
                className="size-full object-cover"
              />
            </div>
            <div className="flex size-12 items-center justify-center rounded-full border-2 border-[#05070a] bg-[#323539]">
              <span className="text-[10px] font-bold text-[#e1e2e7]">+12</span>
            </div>
          </div>
        </article>
      </div>
    </section>
  );
};

export default FeaturesSection;
