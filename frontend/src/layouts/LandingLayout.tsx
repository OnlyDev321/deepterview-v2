import { lazy, Suspense, useState, useEffect } from "react";
import Header from "../components/Header";
import Footer from "../components/Footer";
import HeroSection from "../components/landing/HeroSection";
import MockUiSection from "../components/landing/MockUiSection";
import FeaturesSection from "../components/landing/FeaturesSection";
import CtaSection from "../components/landing/CtaSection";
import type { NavKey } from "../types/index";
import { useLocation, useNavigate } from "react-router-dom";
import { motion } from "motion/react";

const TestimonialsSection = lazy(() => import("../components/landing/TestimonialsSection"));

const LandingLayout = () => {
  const [activeNav, setActiveNav] = useState<NavKey>("overview");
  const navigate = useNavigate();
  const location = useLocation();
  const openReviewId = (location.state as { openReviewId?: number } | null)
    ?.openReviewId;
  const [reviewsVisible, setReviewsVisible] = useState(() =>
    Boolean(openReviewId),
  );
  if (openReviewId && !reviewsVisible) {
    setReviewsVisible(true);
  }
  const showReviews = reviewsVisible || Boolean(openReviewId);
  const handleSelectNav = (key: NavKey) => {
    setActiveNav(key);
    document.getElementById(key)?.scrollIntoView({
      behavior: "smooth",
    });
    navigate(`#${key}`);
  };

  useEffect(() => {
    const sections: NavKey[] = ["overview", "resources"];

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const key = entry.target.id as NavKey;

            // update state
            setActiveNav(key);

            // update URL without wiping location.state
            window.history.replaceState(window.history.state, "", `#${key}`);
          }
        });
      },
      {
        root: null,
        rootMargin: "-30% 0px -60% 0px", // 👈 tinh chỉnh vùng trigger
        threshold: 0,
      },
    );

    sections.forEach((id) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });

    return () => {
      sections.forEach((id) => {
        const el = document.getElementById(id);
        if (el) observer.unobserve(el);
      });
    };
  }, []);

  return (
    <motion.div
      className="min-h-screen bg-[#05070a] text-white"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.24 }}
    >
      <Header activeNav={activeNav} onNavigateSection={handleSelectNav} />
      <main id="main-content" tabIndex={-1} className="relative mx-auto flex w-full max-w-[1408px] flex-col items-center gap-14 overflow-x-hidden pb-20 pt-14 sm:gap-16 sm:pt-16 md:gap-20 md:pb-24">
        <motion.section
          id="overview"
          className="flex w-full flex-col items-center gap-12 scroll-mt-24 sm:gap-14"
        >
          <HeroSection />
          <MockUiSection />
        </motion.section>
        <div>
          <FeaturesSection />
        </div>
        <motion.div
          className="flex w-full justify-center min-h-40"
          onViewportEnter={() => setReviewsVisible(true)}
          viewport={{ once: true, margin: "400px" }}
        >
            {showReviews && <Suspense fallback={null}><TestimonialsSection /></Suspense>}
        </motion.div>
        <div>
          <CtaSection />
        </div>
      </main>
      <Footer />
    </motion.div>
  );
};

export default LandingLayout;
