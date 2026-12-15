import { useTranslation } from "react-i18next";

const Leftside = () => {
  const { t } = useTranslation();
  return (
    <section className="hidden md:flex md:w-1/2 bg-surface-container-lowest relative items-center justify-center px-8 py-8 md:px-10 lg:px-14 overflow-hidden border-r border-white/[0.08]">
      <div className="relative z-10 max-w-xl">
        <span className="text-primary text-sm font-medium mb-3 block">
          {t("auth.badge")}
        </span>

        <h1 className="text-4xl lg:text-[3.25rem] font-semibold tracking-[-0.04em] mb-4 leading-[1.08] text-on-background">
          Master Your <br />
          <span className="text-primary">
            Interviews with
          </span>{" "}
          <br />
          Deepterview AI
        </h1>

        <p className="text-base lg:text-lg text-on-surface-variant/80 mb-6 leading-7">
          {t("auth.hero_desc")}
        </p>

        {/* Testimonial Block */}
        <div className="bg-surface-container-low p-5 sm:p-6 rounded-2xl border border-white/[0.07] relative">
          <div aria-hidden="true" className="absolute -top-2 left-4 text-4xl leading-none text-primary/30 font-serif">
            “
          </div>
          <p className="text-on-background italic text-base mb-4 leading-7 relative z-10">
            {t("auth.testimonial_text")}
          </p>
          <div className="flex items-center gap-4">
            <div
              className="w-10 h-10 rounded-full bg-surface-container-highest border border-primary/25 flex items-center justify-center shrink-0 select-none"
              role="img"
              aria-label="Marcus Chen"
            >
              <span className="text-sm font-extrabold tracking-wider text-primary">
                MC
              </span>
            </div>
            <div>
              <p className="text-sm font-semibold text-on-background">Marcus Chen</p>
              <p className="text-xs text-on-surface-variant font-medium">
                {t("auth.testimonial_role")}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default Leftside;
