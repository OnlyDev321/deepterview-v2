import { useTranslation } from "react-i18next";

const Leftside = () => {
  const { t } = useTranslation();
  return (
    <section className="relative hidden overflow-hidden border-r border-white/[0.08] bg-[#0b0e12] px-8 py-8 md:flex md:w-1/2 md:items-center md:justify-center md:px-10 lg:px-14">
      <div className="relative z-10 max-w-xl">
        <span className="mb-3 block text-sm font-medium text-primary">
          {t("auth.badge")}
        </span>

        <h1 className="mb-4 text-4xl font-semibold leading-[1.08] tracking-[-0.04em] text-on-background lg:text-[3.25rem]">
          Master Your <br />
          <span className="text-primary">Interviews with</span>{" "}
          <br />
          Deepterview AI
        </h1>

        <p className="mb-8 text-base leading-7 text-on-surface-variant/80 lg:text-lg">
          {t("auth.hero_desc")}
        </p>

        <div className="max-w-lg border-l-2 border-primary/45 pl-5 sm:pl-6">
          <p className="mb-4 text-base italic leading-7 text-on-background">
            {t("auth.testimonial_text")}
          </p>
          <div className="flex items-center gap-3">
            <div
              className="flex size-9 shrink-0 select-none items-center justify-center rounded-full border border-primary/25 bg-surface-container-highest"
              role="img"
              aria-label="Marcus Chen"
            >
              <span className="text-xs font-extrabold tracking-wider text-primary">
                MC
              </span>
            </div>
            <div>
              <p className="text-sm font-semibold text-on-background">Marcus Chen</p>
              <p className="text-xs font-medium text-on-surface-variant">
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
