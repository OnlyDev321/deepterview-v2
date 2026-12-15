import { useState, useEffect, useContext } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { motion } from "motion/react";
import { useLocation, useNavigate } from "react-router-dom";
import { AuthContext } from "../../services/AuthContext";
import { reviewService } from "../../services/reviewService";
import type { ReviewListResponse } from "../../types";
import ReviewModal from "../review/ReviewModal";
import { MessageCircle, Plus } from "lucide-react";
import { getImageUrl } from "../../lib/api";

const TestimonialsSection = () => {
  const { t } = useTranslation();
  const { isLogged } = useContext(AuthContext);
  const location = useLocation();
  const navigate = useNavigate();
  const [reviews, setReviews] = useState<ReviewListResponse[]>([]);
  const [selectedReviewId, setSelectedReviewId] = useState<number | null>(
    () => {
      const state = location.state as { openReviewId?: number } | null;
      return state?.openReviewId ?? null;
    },
  );
  const [showWriteModal, setShowWriteModal] = useState(false);
  const [writeContent, setWriteContent] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    reviewService.getReviews().then(setReviews).catch(console.error);
  }, []);

  useEffect(() => {
    const state = location.state as { openReviewId?: number } | null;
    if (state?.openReviewId) {
      setSelectedReviewId(state.openReviewId);
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location.state, navigate, location.pathname]);

  const handleWriteReview = async () => {
    if (!writeContent.trim() || submitting) return;
    setSubmitting(true);
    try {
      const newReview = await reviewService.createReview({
        content: writeContent.trim(),
      });
      setReviews((prev) => [
        {
          id: newReview.id,
          authorId: newReview.authorId,
          authorName: newReview.authorName,
          authorProfileImageUrl: newReview.authorProfileImageUrl,
          content: newReview.content,
          commentCount: 0,
          reactions: {},
          createdAt: newReview.createdAt,
        },
        ...prev,
      ]);
      setWriteContent("");
      setShowWriteModal(false);
    } catch {
      alert(t("review.error_create"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="flex w-full max-w-[1280px] flex-col gap-9 scroll-mt-24 px-6 pt-4 sm:gap-10">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-xl space-y-4">
          <h2 className="text-3xl font-semibold leading-[1.14] tracking-[-0.035em] text-[#cebdff] sm:text-4xl">
            {t("review.title")}
          </h2>
          <p className="text-base leading-7 text-[#cbc3d7]">
            {t("review.desc")}
          </p>
        </div>
        {isLogged && (
          <button
            type="button"
            onClick={() => setShowWriteModal(true)}
            className="flex items-center gap-2 rounded-xl bg-[#9b7fed] px-5 py-3 text-sm font-semibold text-white hover:bg-[#8a6fe0] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff] focus-visible:ring-offset-2 focus-visible:ring-offset-[#05070a]"
          >
            <Plus size={18} />
            {t("review.write")}
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-x-8 gap-y-5 md:grid-cols-2 lg:grid-cols-3">
        {reviews.map((review) => (
          <button
            type="button"
            key={review.id}
            onClick={() => setSelectedReviewId(review.id)}
            className="rounded-tr-[22px] border-t border-white/[0.1] bg-transparent px-2 py-5 text-left transition-colors hover:bg-white/[0.025] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff] focus-visible:ring-offset-2 focus-visible:ring-offset-[#05070a] sm:py-6"
          >
            <div className="flex items-center gap-3 mb-4">
              <div className="size-10 rounded-full bg-[#323539] flex items-center justify-center overflow-hidden shrink-0">
                {review.authorProfileImageUrl ? (
                  <img
                    src={getImageUrl(review.authorProfileImageUrl)}
                    alt=""
                    className="size-full object-cover"
                  />
                ) : (
                  <span className="text-sm font-bold text-[#cebdff]">
                    {review.authorName[0]}
                  </span>
                )}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#e1e2e7] truncate">
                  {review.authorName}
                </p>
              </div>
            </div>
            <p className="text-sm text-[#cbc3d7]/80 leading-relaxed line-clamp-4">
              {review.content}
            </p>
            <div className="flex items-center gap-1.5 mt-4 text-[#cbc3d7]/40">
              <MessageCircle aria-hidden="true" size={14} />
              <span className="text-xs">{review.commentCount}</span>
            </div>
          </button>
        ))}
      </div>

      {reviews.length === 0 && (
        <p className="text-center text-[#cbc3d7]/40 py-12">
          {t("review.empty")}
          {isLogged && t("review.empty_cta")}
        </p>
      )}

      {selectedReviewId &&
        createPortal(
          <ReviewModal
            reviewId={selectedReviewId}
            onClose={() => setSelectedReviewId(null)}
            onDeleted={(id) =>
              setReviews((prev) => prev.filter((r) => r.id !== id))
            }
          />,
          document.body,
        )}

      {showWriteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            className="absolute inset-0 border-0 bg-black/70 p-0 cursor-default"
            aria-label={t("review.write_cancel")}
            onClick={() => setShowWriteModal(false)}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="review-write-title"
            className="relative z-10 w-full max-w-md rounded-2xl border border-white/[0.08] bg-[#191c1f] p-5 sm:p-6"
            initial={{ scale: 0.98, opacity: 0, y: 8 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
          >
            <h3 id="review-write-title" className="text-lg font-semibold text-[#e1e2e7] mb-4">{t("review.write_title")}</h3>
            <textarea
              value={writeContent}
              onChange={(e) => setWriteContent(e.target.value)}
              aria-label={t("review.write_placeholder")}
              placeholder={t("review.write_placeholder")}
              rows={6}
              className="w-full bg-[#111417] border border-white/[0.08] rounded-xl py-3 px-4 text-sm text-[#e1e2e7] outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff] resize-none"
            />
            <div className="flex justify-end gap-3 mt-4">
              <button
                onClick={() => setShowWriteModal(false)}
                className="rounded-lg border border-white/[0.1] px-4 py-2.5 text-sm text-[#cbc3d7] hover:text-[#e1e2e7] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff]"
              >
                {t("review.write_cancel")}
              </button>
              <button
                onClick={handleWriteReview}
                disabled={!writeContent.trim() || submitting}
                className="rounded-lg bg-[#9b7fed] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40 hover:bg-[#8a6fe0] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff]"
              >
                {submitting ? t("review.write_submitting") : t("review.write_submit")}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </section>
  );
};

export default TestimonialsSection;
