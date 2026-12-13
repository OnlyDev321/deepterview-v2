import { useEffect } from "react";
import { useLocation } from "react-router-dom";

const ScrollToTop = () => {
  const { pathname, search, hash } = useLocation();

  // Reset scroll to top on every route change (preserving explicit #hash anchor navigation)
  useEffect(() => {
    if (hash) {
      const targetId = hash.slice(1);
      if (targetId) {
        const el = document.getElementById(targetId);
        if (el) {
          el.scrollIntoView({ behavior: "smooth" });
          return;
        }
      }
      return;
    }

    window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
    document.documentElement.scrollTop = 0;
  }, [pathname, hash]);

  // On analytics detail pages, also scroll smoothly to top when switching ?answerId=
  useEffect(() => {
    if (!search) return;
    if (/^\/dashboard\/history\/\d+\/analytics$/.test(pathname)) {
      window.scrollTo({ top: 0, left: 0, behavior: "smooth" });
    }
  }, [pathname, search]);

  return null;
};

export default ScrollToTop;
