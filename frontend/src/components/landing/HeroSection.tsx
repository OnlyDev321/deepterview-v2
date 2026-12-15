import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

const HeroSection = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  const scrollToSimulation = () => {
    document.getElementById("simulation")?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
      block: "center",
    });
  };

  return (
    <section
      className="relative flex w-full max-w-[1024px] flex-col items-center gap-6 px-6 text-center sm:gap-7 lg:items-start lg:text-left"
      aria-labelledby="hero-heading"
    >
      <div className="flex flex-col items-center gap-0">
        <h1 id="hero-heading" className="max-w-[980px] text-[2.5rem] font-semibold leading-[1.08] tracking-[-0.04em] text-[#e1e2e7] sm:text-5xl md:text-[3.25rem] lg:text-[3.5rem]">
          <span className="block">{t("landing.hero_title_1")}</span>
          <span className="block">{t("landing.hero_title_2")}</span>
          <span className="block text-[#cebdff]">
            {t("landing.hero_title_3")}
          </span>
        </h1>
      </div>

      <p className="max-w-[672px] text-base font-normal leading-7 text-[#cbc3d7] sm:text-lg">
        {t("landing.hero_desc")}
      </p>

      <div className="flex w-full flex-col items-center justify-center gap-3 pt-1 sm:flex-row lg:justify-start">
        <button
          type="button"
          className="w-full rounded-xl bg-[#cebdff] px-6 py-3.5 text-sm font-semibold text-[#381385] transition-colors hover:bg-[#d8ccff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff] focus-visible:ring-offset-2 focus-visible:ring-offset-[#05070a] sm:w-auto cursor-pointer"
          onClick={() => navigate("/signin")}
        >
          {t("landing.cta_primary")}
        </button>
        <button
          type="button"
          aria-controls="simulation"
          onClick={scrollToSimulation}
          className="w-full rounded-xl border border-white/10 bg-transparent px-6 py-3.5 text-sm font-medium text-[#e1e2e7] transition-colors hover:border-[#cebdff]/35 hover:bg-[#cebdff]/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff] focus-visible:ring-offset-2 focus-visible:ring-offset-[#05070a] sm:w-auto cursor-pointer"
        >
          {t("landing.cta_secondary")}
        </button>
      </div>
    </section>
  );
};

export default HeroSection;
