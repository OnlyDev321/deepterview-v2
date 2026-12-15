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
      className="flex w-full max-w-[1280px] flex-col gap-9 scroll-mt-24 px-6 pt-4 sm:gap-10"
      aria-labelledby="features-heading"
    >
      <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-xl space-y-3">
          <h2
            id="features-heading"
            className="text-3xl font-semibold leading-[1.14] tracking-[-0.035em] text-[#e1e2e7] sm:text-4xl"
          >
            <span className="block">{t("features.title_1")}</span>
            <span className="block text-[#cebdff]">
              {t("features.title_2")}
            </span>
          </h2>
          <p className="text-base leading-7 text-[#cbc3d7]">
            {t("features.desc")}
          </p>
        </div>
        <div className="hidden h-px w-32 shrink-0 bg-[rgba(255,255,255,0.1)] lg:block" />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4 lg:grid-rows-[minmax(340px,auto)_auto] lg:gap-5">
        <article className="flex min-h-[340px] flex-col justify-between rounded-2xl border border-white/[0.07] bg-[#111417] p-6 sm:p-8 lg:col-span-2">
          <div className="space-y-5">
            <div className="flex size-11 items-center justify-center rounded-xl bg-[#cebdff]/10">
              <img src={iconEye} alt="" className="h-5 w-7 object-contain" />
            </div>
            <h3 className="text-xl font-semibold tracking-[-0.02em] text-[#e1e2e7] sm:text-2xl">
              {t("features.card1_title")}
            </h3>
            <p className="max-w-[515px] text-base leading-7 text-[#cbc3d7]">
              {t("features.card1_desc")}
            </p>
          </div>
        </article>

        <article className="flex min-h-[340px] flex-col justify-between rounded-2xl border border-white/[0.07] bg-[#111417] p-6 sm:p-8 lg:col-span-2">
          <div className="space-y-5">
            <div className="flex size-11 items-center justify-center rounded-xl bg-[#7bd0ff]/10">
              <img
                src={iconPeople}
                alt=""
                className="h-3.5 w-7 object-contain"
              />
            </div>
            <h3 className="text-xl font-semibold tracking-[-0.02em] text-[#e1e2e7] sm:text-2xl">
              {t("features.card2_title")}
            </h3>
            <p className="max-w-[507px] text-base leading-7 text-[#cbc3d7]">
              {t("features.card2_desc")}
            </p>
          </div>
          <div className="relative mt-8 pt-2">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {PERSONA_PILLS.map((pill) => (
                <div
                  key={pill.name}
                  className="flex min-w-0 items-center gap-2.5 rounded-lg border border-white/[0.07] bg-[#191c1f] px-3 py-2 text-xs"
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

        <article className="relative min-h-[200px] overflow-hidden rounded-2xl border border-white/[0.07] bg-[#111417] p-6 lg:col-span-1">
          <img
            src={iconLightning}
            alt=""
            className="mb-4 h-6 w-4 object-contain"
          />
          <h3 className="text-lg font-semibold text-[#e1e2e7]">
            {t("features.card3_title")}
          </h3>
          <p className="mt-2 max-w-[216px] text-sm leading-6 text-[#cbc3d7]">
            {t("features.card3_desc")}
          </p>
        </article>

        <article className="relative min-h-[200px] overflow-hidden rounded-2xl border border-white/[0.07] bg-[#111417] p-6 lg:col-span-1">
          <img src={iconChart} alt="" className="mb-4 h-6 w-6 object-contain" />
          <h3 className="text-lg font-semibold text-[#e1e2e7]">
            {t("features.card4_title")}
          </h3>
          <p className="mt-2 max-w-[204px] text-sm leading-6 text-[#cbc3d7]">
            {t("features.card4_desc")}
          </p>
        </article>

        <article className="flex min-h-[200px] items-center gap-5 rounded-2xl border border-white/[0.07] bg-[#111417] p-6 lg:col-span-2">
          <div className="min-w-0 flex-1 space-y-2">
            <h3 className="text-lg font-semibold text-[#e1e2e7]">
              {t("features.card5_title")}
            </h3>
            <p className="text-sm leading-6 text-[#cbc3d7]">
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
