import i18n from "../i18n/i18n";
import { answerService } from "../services/answerService";
import { reportService } from "../services/reportService";
import { sessionService } from "../services/sessionService";
import { markAnalyzing, unmarkAnalyzing } from "./analysisTracker";
import { addNotification } from "./notificationTracker";
import type { SessionReport } from "../types";

export type PipelinePhase = "polling" | "creating-report" | "done" | "error";

export interface PipelineProgress {
  phase: PipelinePhase;
  message: string;
  completedAnswers: number;
  totalAnswers: number;
}

export interface PipelineResult {
  success: boolean;
  report: SessionReport | null;
  timedOut: boolean;
}

export async function runSessionAnalysisPipeline(
  sessionId: number,
  options?: {
    onProgress?: (progress: PipelineProgress) => void;
    cancelledRef?: { current: boolean };
  },
): Promise<PipelineResult> {
  markAnalyzing(sessionId);
  const onProgress = options?.onProgress;
  const shouldCancel = () => options?.cancelledRef?.current === true;

  try {
    if (shouldCancel()) return { success: false, report: null, timedOut: false };

    try {
      const existingReport = await reportService.getSessionReport(sessionId);
      if (existingReport) {
        addNotification(sessionId);
        onProgress?.({
          phase: "done",
          message: i18n.t("pipeline.report_ready"),
          completedAnswers: 1,
          totalAnswers: 1,
        });
        return {
          success: true,
          report: existingReport,
          timedOut: false,
        };
      }
    } catch {
      /* report not created yet */
    }

    const detail = await sessionService.getSessionDetail(sessionId);
    const answerIds = detail.questions
      .map((q) => q.answerId)
      .filter((id): id is number => id != null);

    if (shouldCancel()) return { success: false, report: null, timedOut: false };

    if (answerIds.length > 0) {
      onProgress?.({
        phase: "polling",
        message: i18n.t("pipeline.generating_detail"),
        completedAnswers: 0,
        totalAnswers: answerIds.length,
      });

      let llmReady = 0;
      const batchSize = 3;
      for (let i = 0; i < answerIds.length; i += batchSize) {
        if (shouldCancel()) return { success: false, report: null, timedOut: false };

        const batch = answerIds.slice(i, i + batchSize);
        const results = await Promise.all(
          batch.map((id) => answerService.getAnalysis(id).catch(() => null)),
        );
        llmReady += results.filter(
          (r) => r && Boolean(r.llmFeedback || r.starAnalysis || r.speechAnalysis),
        ).length;
        onProgress?.({
          phase: "polling",
          message: i18n.t("pipeline.generating_detail"),
          completedAnswers: llmReady,
          totalAnswers: answerIds.length,
        });
      }
    }

    if (shouldCancel()) return { success: false, report: null, timedOut: false };

    onProgress?.({
      phase: "creating-report",
      message: i18n.t("pipeline.generating_report"),
      completedAnswers: 0,
      totalAnswers: 0,
    });

    const report = await reportService.createSessionReport(sessionId);

    if (report) addNotification(sessionId);

    onProgress?.({
      phase: "done",
      message: i18n.t("pipeline.report_ready"),
      completedAnswers: report ? 1 : 0,
      totalAnswers: 1,
    });

    return { success: true, report, timedOut: false };
  } catch (err) {
    console.error("Session analysis pipeline failed:", err);
    onProgress?.({
      phase: "error",
      message: i18n.t("pipeline.report_error"),
      completedAnswers: 0,
      totalAnswers: 0,
    });
    return { success: false, report: null, timedOut: false };
  } finally {
    unmarkAnalyzing(sessionId);
  }
}
