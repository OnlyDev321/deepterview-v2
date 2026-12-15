import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

const CtaSection = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <section
      className="relative w-full max-w-[896px] px-6 pt-4"
      aria-labelledby="cta-heading"
    >
      <div className="relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111417] px-6 py-10 text-center sm:px-10 sm:py-12">
        <h2
          id="cta-heading"
          className="text-3xl font-semibold leading-tight tracking-[-0.03em] text-[#e1e2e7] sm:text-4xl"
        >
          {t("cta.heading")}
        </h2>
        <p className="mx-auto mt-4 max-w-xl text-base leading-7 text-[#cbc3d7]">
          {t("cta.desc")}
        </p>
        <button
          onClick={() => navigate("/signin")}
          type="button"
          className="mt-6 rounded-xl bg-[#cebdff] px-6 py-3.5 text-sm font-semibold text-[#381385] transition-colors hover:bg-[#d8ccff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff] focus-visible:ring-offset-2 focus-visible:ring-offset-[#111417] cursor-pointer"
        >
          {t("cta.button")}
        </button>
      </div>
    </section>
  );
};

export default CtaSection;
