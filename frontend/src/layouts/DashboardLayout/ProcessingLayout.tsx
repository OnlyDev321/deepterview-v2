import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { motion } from "motion/react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  AlertCircle,
  BrainCircuit,
  Captions,
  Eye,
  FileText,
  MessageSquareText,
  type LucideIcon,
} from "lucide-react";
import {
  runSessionAnalysisPipeline,
  type PipelineProgress,
} from "../../lib/sessionAnalysisPipeline";
import {
  invalidateSessionDetail,
  invalidateSessionList,
} from "../../lib/dashboardCache";
import { sessionService } from "../../services/sessionService";
import type { AnalysisProgress } from "../../types";

type AnalysisStep = {
  key: keyof Omit<AnalysisProgress, "sessionId" | "eligibleAnswers" | "totalAnswers" | "progressPercent">;
  label: string;
  icon: LucideIcon;
  desc: string;
};

const getAnalysisSteps = (t: (key: string) => string): AnalysisStep[] => [
  { key: "speechAnalyzed", label: t("processing.step_speech"), icon: Captions, desc: t("processing.step_speech_desc") },
  { key: "nonverbalAnalyzed", label: t("processing.step_nonverbal"), icon: Eye, desc: t("processing.step_nonverbal_desc") },
  { key: "starAnalyzed", label: t("processing.step_star"), icon: BrainCircuit, desc: t("processing.step_star_desc") },
  { key: "llmFeedbackDone", label: t("processing.step_llm"), icon: MessageSquareText, desc: t("processing.step_llm_desc") },
  { key: "reportReady", label: t("processing.step_report"), icon: FileText, desc: t("processing.step_report_desc") },
];

const POLL_INTERVAL = 3000;

const ProcessingLayout = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const sessionId = location.state?.sessionId as number | undefined;

  const [pipelineProgress, setPipelineProgress] = useState<PipelineProgress>({
    phase: "polling",
    message: t("processing.initial_message"),
    completedAnswers: 0,
    totalAnswers: 0,
  });
  const [progress, setProgress] = useState<AnalysisProgress | null>(null);
  const [displayPercent, setDisplayPercent] = useState(0);
  const [hasFailed, setHasFailed] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    if (!sessionId) {
      navigate("/dashboard/history", { replace: true });
      return;
    }

    let mounted = true;
    const localCancelledRef = { current: false };
    let navigated = false;
    let navigateTimeoutId: ReturnType<typeof setTimeout> | null = null;

    const doNavigate = () => {
      if (navigated) return;
      navigated = true;
      invalidateSessionList();
      invalidateSessionDetail(sessionId);
      navigate("/dashboard/history", {
        replace: true,
        state: { focusSessionId: sessionId, reportReady: true },
      });
    };

    let polling = false;
    const pollInterval = setInterval(async () => {
      if (!mounted || polling) return;
      polling = true;
      try {
        const data = await sessionService.getAnalysisProgress(sessionId);
        if (!mounted) return;
        setProgress(data);
        if (data.reportReady) {
          setDisplayPercent(100);
          clearInterval(pollInterval);
          if (!mounted) return;
          doNavigate();
        } else {
          const nextPercent = Math.min(100, Math.max(0, data.progressPercent ?? 0));
          setDisplayPercent((prev) => Math.max(prev, nextPercent));
        }
      } catch {
        /* The pipeline handles failures. */
      } finally {
        polling = false;
      }
    }, POLL_INTERVAL);

    void (async () => {
      const result = await runSessionAnalysisPipeline(sessionId, {
        onProgress: (p) => {
          if (mounted) setPipelineProgress(p);
        },
        cancelledRef: localCancelledRef,
        regenerate: true,
      });

      if (!mounted) return;
      clearInterval(pollInterval);

      if (result.success && !result.report) {
        invalidateSessionList();
        invalidateSessionDetail(sessionId);
        navigate("/dashboard/history", { replace: true, state: { focusSessionId: sessionId } });
        return;
      }

      if (result.success) {
        setDisplayPercent(100);
        try {
          const data = await sessionService.getAnalysisProgress(sessionId);
          if (!mounted) return;
          setProgress(data);
        } catch {
          /* ignore */
        }
        navigateTimeoutId = setTimeout(() => {
          if (!mounted) return;
          doNavigate();
        }, 500);
        return;
      }

      if (mounted) setHasFailed(true);
    })();

    return () => {
      mounted = false;
      localCancelledRef.current = true;
      clearInterval(pollInterval);
      if (navigateTimeoutId !== null) {
        clearTimeout(navigateTimeoutId);
      }
    };
  }, [sessionId, navigate, retryCount]);

  const progressPercent = progress?.reportReady ? 100 : displayPercent;

  return (
    <div className="max-w-lg mx-auto px-4 sm:px-6 py-8 sm:py-12">
      {/* Header */}
      <div className="flex flex-col items-center text-center mb-8 sm:mb-10">
        <div className={`size-12 rounded-xl flex items-center justify-center mb-4 border ${
          hasFailed 
            ? "bg-amber-500/10 border-amber-500/20" 
            : "bg-[#cebdff]/10 border-[#cebdff]/20"
        }`}>
          {hasFailed ? (
            <AlertCircle size={22} className="text-amber-400" />
          ) : (
            <BrainCircuit size={22} className="text-[#cebdff]" />
          )}
        </div>
        <h2 className="text-2xl font-semibold text-[#e1e2e7] tracking-tight">
          {hasFailed ? t("processing.title_failed") : t("processing.title")}
        </h2>
        <p role="status" aria-live="polite" className="text-sm text-[#cbc3d7]/80 mt-2">
          {pipelineProgress.message}
        </p>
      </div>

      {!hasFailed && (
        <>
          {/* Overall Progress Bar */}
          <div className="mb-8">
            <div className="flex justify-between items-center mb-2">
              <span id="analysis-progress-label" className="text-sm font-medium text-[#cbc3d7]">
                {t("processing.progress_label")}
              </span>
              <span className="text-sm font-medium tabular-nums text-[#cebdff]">
                {Math.min(100, progressPercent)}%
              </span>
            </div>
            <div
              role="progressbar"
              aria-labelledby="analysis-progress-label"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.min(100, progressPercent)}
              className="h-2.5 bg-[#191c1f] rounded-full overflow-hidden border border-white/[0.08]"
            >
              <motion.div
                className="h-full bg-[#cebdff] rounded-full"
                initial={{ width: 0 }}
                animate={{ width: `${Math.min(100, progressPercent)}%` }}
                transition={{ duration: 0.6, ease: "easeOut" }}
              />
            </div>
          </div>

          {/* Analysis Steps */}
          <ol className="space-y-3" aria-label={t("processing.progress_label")}>
            {getAnalysisSteps(t)
              .filter(
                (step) =>
                  step.key !== "nonverbalAnalyzed" ||
                  !progress ||
                  progress.nonverbalAnalyzed > 0,
              )
              .map((step, index) => {
              const isCompleted = progress
                ? typeof progress[step.key] === "boolean"
                  ? progress[step.key] === true
                  : (progress[step.key] as number) >=
                    Math.max(progress.eligibleAnswers ?? progress.totalAnswers, 1)
                : false;
              const isActive = !isCompleted && progress !== null;

              return (
                <li
                  key={step.key}
                  aria-current={isActive ? "step" : undefined}
                  className={`flex items-center gap-3 sm:gap-4 p-3.5 sm:p-4 rounded-[1.35rem_1.05rem_1.8rem_1.2rem] border transition-colors ${
                    index % 2 === 0 ? "sm:translate-x-0" : "sm:translate-x-1.5"
                  } ${
                    isCompleted
                      ? "bg-[#cebdff]/[0.06] border-[#cebdff]/20"
                      : isActive
                        ? "bg-[#191c1f] border-white/[0.12]"
                        : "bg-[#111417] border-white/[0.07]"
                  }`}
                >
                  {/* Icon */}
                  <div className={`shrink-0 size-9 sm:size-10 rounded-[0.85rem_1.15rem_0.75rem_1.1rem] flex items-center justify-center transition-colors ${
                    isCompleted
                      ? "bg-[#cebdff]/15 text-[#cebdff]"
                      : isActive
                        ? "bg-[#cebdff]/10 text-[#cebdff]"
                        : "bg-white/[0.04] text-[#8f879b]"
                  }`}>
                    <step.icon size={18} />
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className={`text-sm font-semibold transition-colors ${
                        isCompleted ? "text-[#cebdff]" : "text-[#e1e2e7]"
                      }`}>
                        {step.label}
                      </span>
                      <StatusBadge state={isCompleted ? "done" : isActive ? "running" : "pending"} t={t} />
                    </div>
                    <p className="text-xs sm:text-sm text-[#cbc3d7]/75 mt-1">{step.desc}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        </>
      )}

      {/* Error / Fallback */}
      {hasFailed && sessionId && (
        <div className="flex flex-col gap-3 mt-8">
          <button
            type="button"
            onClick={() => {
              if (!hasFailed) return;
              setHasFailed(false);
              setProgress(null);
              setDisplayPercent(0);
              setPipelineProgress({
                phase: "polling",
                message: t("processing.retrying"),
                completedAnswers: 0,
                totalAnswers: 0,
              });
              setRetryCount((c) => c + 1);
            }}
            className="w-full min-h-11 px-6 py-3 bg-[#cebdff] text-[#211538] rounded-xl text-sm font-semibold hover:bg-[#d8cbff] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff]/70 focus-visible:ring-offset-2 focus-visible:ring-offset-[#111417]"
          >
            {t("processing.btn_retry")}
          </button>
          <button
            type="button"
            onClick={() => {
              invalidateSessionList();
              invalidateSessionDetail(sessionId);
              navigate("/dashboard/history", {
                state: { focusSessionId: sessionId },
              });
            }}
            className="w-full min-h-11 px-6 py-3 bg-[#191c1f] text-[#cbc3d7] rounded-xl text-sm font-medium border border-white/10 hover:border-[#cebdff]/30 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff]/60"
          >
            {t("processing.btn_history")}
          </button>
        </div>
      )}
    </div>
  );
};

function StatusBadge({ state, t }: { state: "done" | "running" | "pending"; t: (key: string) => string }) {
  if (state === "done") {
    return (
      <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-[#cebdff]/15 text-[#cebdff]">
        {t("processing.badge_done")}
      </span>
    );
  }
  if (state === "running") {
    return (
      <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-[#cebdff]/10 text-[#cebdff] flex items-center gap-1.5">
        <span aria-hidden="true" className="size-1.5 bg-[#cebdff] rounded-full inline-block" />
        {t("processing.badge_running")}
      </span>
    );
  }
  return (
    <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-white/[0.06] text-[#b7afc2]">
      {t("processing.badge_pending")}
    </span>
  );
}

export default ProcessingLayout;
