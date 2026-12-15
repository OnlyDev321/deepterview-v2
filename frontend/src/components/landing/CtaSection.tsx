import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

const CtaSection = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <section
      className="relative w-full max-w-[1232px] px-4 pt-4 sm:px-6"
      aria-labelledby="cta-heading"
    >
      <div className="relative flex flex-col gap-7 overflow-hidden rounded-[28px_28px_12px_28px] border border-white/[0.08] bg-[#111417] px-6 py-8 text-left sm:px-9 sm:py-10 md:flex-row md:items-end md:justify-between lg:px-11">
        <div className="max-w-3xl">
          <h2
            id="cta-heading"
            className="text-3xl font-semibold leading-tight tracking-[-0.03em] text-[#e1e2e7] sm:text-4xl"
          >
            {t("cta.heading")}
          </h2>
          <p className="mt-4 max-w-xl text-base leading-7 text-[#cbc3d7]">
            {t("cta.desc")}
          </p>
        </div>
        <button
          onClick={() => navigate("/signin")}
          type="button"
          className="w-full shrink-0 cursor-pointer rounded-lg bg-[#cebdff] px-6 py-3.5 text-sm font-semibold text-[#381385] transition-colors hover:bg-[#d8ccff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff] focus-visible:ring-offset-2 focus-visible:ring-offset-[#111417] sm:w-auto"
        >
          {t("cta.button")}
        </button>
      </div>
    </section>
  );
};

export default CtaSection;
