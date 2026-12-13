import axios from "axios";
import i18n from "../i18n/i18n";
import { answerService } from "../services/answerService";
import { reportService } from "../services/reportService";
import { sessionService } from "../services/sessionService";
import { addNotification } from "./notificationTracker";
import type { SessionReport } from "../types";

export interface PipelineProgress {
  phase: "polling" | "creating-report" | "done" | "error";
  message: string;
  completedAnswers: number;
  totalAnswers: number;
}

export async function findReport(sessionId: number) {
  try {
    return await reportService.getSessionReport(sessionId);
  } catch (err) {
    if (axios.isAxiosError(err) && err.response?.status === 404) return null;
    throw err;
  }
}

export async function runSessionAnalysisPipeline(
  sessionId: number,
  options: {
    onProgress?: (progress: PipelineProgress) => void;
    cancelledRef: { current: boolean };
    regenerate?: boolean;
  },
): Promise<{ success: boolean; report: SessionReport | null; message?: string }> {
  const cancelled = () => options.cancelledRef.current;
  const stopped = { success: false, report: null };
  const fail = (message: string) => {
    options.onProgress?.({ phase: "error", message, completedAnswers: 0, totalAnswers: 0 });
    return { ...stopped, message };
  };

  try {
    const existing = await findReport(sessionId);
    if (cancelled()) return stopped;
    if (existing && !existing.needsRegeneration) {
      addNotification(sessionId);
      return { success: true, report: existing };
    }
    if (existing && !options.regenerate) return fail(i18n.t("history.stale_report"));

    const detail = await sessionService.getSessionDetail(sessionId);
    if (cancelled()) return stopped;
    const eligible = detail.questions.filter((q) => q.answerId && q.analysisEligible !== false);
    if (eligible.length === 0) return { ...stopped, success: true };
    const pending = eligible.filter((q) => !q.analysisReady);
    let completed = eligible.length - pending.length;
    const failed: number[] = [];
    const notify = () => options.onProgress?.({
      phase: "polling",
      message: i18n.t("pipeline.generating_detail"),
      completedAnswers: completed,
      totalAnswers: eligible.length,
    });
    notify();
    for (let i = 0; i < pending.length; i += 3) {
      const batch = pending.slice(i, i + 3);
      const results = await Promise.allSettled(
        batch.map((q) => answerService.getAnalysis(q.answerId!)),
      );
      if (cancelled()) return stopped;
      results.forEach((r, index) => {
        if (r.status === "fulfilled" && r.value?.llmFeedback && r.value.starAnalysis) {
          completed++;
        } else {
          failed.push(batch[index].orderNum);
        }
      });
      notify();
    }
    if (failed.length) {
      return fail(i18n.t("pipeline.incomplete", { questions: failed.join(", ") }));
    }
    options.onProgress?.({
      phase: "creating-report",
      message: i18n.t("pipeline.generating_report"),
      completedAnswers: completed,
      totalAnswers: eligible.length,
    });
    const report = await reportService.createSessionReport(sessionId);
    if (cancelled()) return stopped;
    if (!report || report.needsRegeneration) return fail(i18n.t("pipeline.report_error"));
    addNotification(sessionId);
    options.onProgress?.({
      phase: "done",
      message: i18n.t("pipeline.report_ready"),
      completedAnswers: completed,
      totalAnswers: eligible.length,
    });
    return { success: true, report };
  } catch {
    return cancelled() ? stopped : fail(i18n.t("pipeline.report_error"));
  }
}
