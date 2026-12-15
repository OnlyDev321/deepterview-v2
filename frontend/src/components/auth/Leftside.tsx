import { useTranslation } from "react-i18next";

const Leftside = () => {
  const { t } = useTranslation();
  return (
    <section className="hidden md:flex md:w-1/2 bg-surface-container-lowest relative items-center justify-center px-8 py-8 md:px-12 md:py-10 lg:px-16 lg:py-10 overflow-hidden border-r border-white/5">
      {/* Background Decorative Elements */}
      <div className="absolute top-[-10%] left-[-10%] w-[60%] h-[60%] rounded-full bg-primary/5 blur-[120px]" />
      <div className="absolute bottom-[-5%] right-[-5%] w-[40%] h-[40%] rounded-full bg-secondary/5 blur-[100px]" />

      <div className="relative z-10 max-w-xl">
        <span className="text-primary text-[0.75rem] uppercase tracking-[0.2em] font-bold mb-4 block">
          {t("auth.badge")}
        </span>

        <h1 className="text-4xl md:text-5xl lg:text-6xl font-extrabold tracking-tight mb-5 leading-[1.05] text-on-background">
          Master Your <br />
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary via-primary-container to-secondary">
            Interviews with
          </span>{" "}
          <br />
          Deepterview AI
        </h1>

        <p className="text-lg md:text-xl text-on-surface-variant/80 mb-7 leading-relaxed font-light">
          {t("auth.hero_desc")}
        </p>

        {/* Testimonial Block */}
        <div className="bg-surface-container-low p-6 rounded-3xl border border-white/5 relative group">
          <div className="absolute -top-4 -left-2 text-6xl text-primary/10 font-serif group-hover:text-primary/20 transition-colors">
            “
          </div>
          <p className="text-on-background italic text-base lg:text-lg mb-4 leading-relaxed relative z-10">
            {t("auth.testimonial_text")}
          </p>
          <div className="flex items-center gap-4">
            <div
              className="w-12 h-12 rounded-full bg-gradient-to-br from-primary/25 via-surface-container-highest to-secondary/20 ring-2 ring-primary/25 flex items-center justify-center shrink-0 select-none"
              role="img"
              aria-label="Marcus Chen"
            >
              <span className="text-sm font-extrabold tracking-wider text-primary">
                MC
              </span>
            </div>
            <div>
              <p className="font-bold text-on-background">Marcus Chen</p>
              <p className="text-xs text-on-surface-variant uppercase tracking-wider font-semibold">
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
