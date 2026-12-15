import { useTranslation } from "react-i18next";

const Footer = () => {
  const { t } = useTranslation();
  return (
    <footer className="w-full bg-[#05070a] px-6 py-12 sm:px-10 lg:px-20">
      <div className="mx-auto max-w-[1280px] border-t border-white/5 pt-7">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="pb-3 text-lg font-semibold tracking-tight text-[#cebdff]">
              Deepterview
            </p>
            <p className="text-xs text-[#cbc3d7]/55">
              {t("footer.copyright")}
            </p>
          </div>
          <nav className="flex flex-wrap gap-x-6 gap-y-3" aria-label="Footer">
            {(
              [
                { label: t("footer.privacy"), href: "/privacy-policy.html" },
                { label: t("footer.terms"), href: "/terms-of-service.html" },
                {
                  label: t("footer.support"),
                  href: "mailto:onlydev.321@gmail.com?subject=Deepterview%20support",
                },
                {
                  label: t("footer.contact"),
                  href: "mailto:onlydev.321@gmail.com?subject=Deepterview%20contact",
                },
              ] as const
            ).map(({ label, href }) => (
              <a
                key={href}
                href={href}
                className="min-h-8 text-xs text-[#cbc3d7]/60 transition-colors hover:text-[#e1e2e7]"
              >
                {label}
              </a>
            ))}
          </nav>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
