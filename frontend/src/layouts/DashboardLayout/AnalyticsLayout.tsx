import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams, useNavigate, useParams } from "react-router-dom";
import { motion } from "motion/react";
import {
  Sparkles,
  Smile,
  Volume2,
  Award,
  AlertCircle,
  ArrowLeft,
  MessageSquare,
  HelpCircle,
  User,
  RefreshCw,
  TrendingUp,
  ChevronDown,
  ChevronUp,
} from "lucide-react";

import { answerService } from "../../services/answerService";
import { sessionService } from "../../services/sessionService";
import { pageHeaderMotion, pageSectionMotion } from "../../lib/motion";
import { prefetchRoute } from "../../lib/routePrefetch";
import type { AnswerAnalysis, SessionDetail } from "../../types";

const AnalyticsLayout = () => {
  const { t } = useTranslation();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { sessionId } = useParams();

  const answerIdParam = searchParams.get("answerId");
  const numericSessionId = Number(sessionId);
  const isValidSessionId =
    Number.isInteger(numericSessionId) && numericSessionId > 0;
  const [sessionAttempt, setSessionAttempt] = useState(0);
  const [sessionResult, setSessionResult] = useState<{
    id: number;
    attempt: number;
    detail: SessionDetail | null;
  }>();
  const [attempt, setAttempt] = useState(0);
  const [expandedRawAnswerId, setExpandedRawAnswerId] = useState<number | null>(null);
  const [answerResult, setAnswerResult] = useState<{
    id: number;
    attempt: number;
    data: AnswerAnalysis | null;
  }>();

  useEffect(() => {
    if (!isValidSessionId) return;
    let cancelled = false;
    void sessionService
      .getSessionDetail(numericSessionId)
      .then((detail) => {
        if (!cancelled) {
          setSessionResult({
            id: numericSessionId,
            attempt: sessionAttempt,
            detail,
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSessionResult({
            id: numericSessionId,
            attempt: sessionAttempt,
            detail: null,
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isValidSessionId, numericSessionId, sessionAttempt]);

  const session = !isValidSessionId
    ? null
    : sessionResult &&
        sessionResult.id === numericSessionId &&
        sessionResult.attempt === sessionAttempt
      ? sessionResult.detail
      : undefined;
  const sessionQuestions = session?.questions ?? [];
  const sessionTitle = session?.jobTitle ?? "";
  const eligibleQuestions = sessionQuestions.filter(
    (q) => q.answerId && q.analysisEligible !== false,
  );
  const parsedAnswerId = answerIdParam ? Number(answerIdParam) : NaN;
  const matchedQuestion =
    Number.isInteger(parsedAnswerId) && parsedAnswerId > 0
      ? eligibleQuestions.find((q) => q.answerId === parsedAnswerId)
      : undefined;
  const activeAnswerId =
    matchedQuestion?.answerId ?? eligibleQuestions[0]?.answerId;

  useEffect(() => {
    if (!activeAnswerId) return;
    let cancelled = false;
    void answerService.getAnalysis(activeAnswerId)
      .then((data) => {
        if (!cancelled) setAnswerResult({ id: activeAnswerId, attempt, data });
      })
      .catch(() => {
        if (!cancelled) setAnswerResult({ id: activeAnswerId, attempt, data: null });
      });
    return () => { cancelled = true; };
  }, [activeAnswerId, attempt]);

  const analysis = answerResult && answerResult.id === activeAnswerId &&
    answerResult.attempt === attempt ? answerResult.data : undefined;
  const isLoading = session === undefined || (!!activeAnswerId && analysis === undefined);
  const isPendingAnalysis = !!analysis && (!analysis.starAnalysis || !analysis.llmFeedback);
  const error = !session ? t("analytics.session_load_failed")
    : !activeAnswerId ? t("analytics.no_analytics")
    : !analysis ? t("analytics.analysis_failed") : null;

  const handleSelectQuestion = (ansId: number) => {
    setSearchParams({ answerId: String(ansId) });
  };

  return (
    <div className="flex flex-col xl:flex-row gap-6 xl:gap-8 pb-16 max-w-[1400px] mx-auto min-h-screen">
      {/* 1. Sidebar Question Switcher */}
      {sessionQuestions.length > 0 && (
        <motion.div
          className="w-full xl:w-80 xl:sticky xl:top-24 xl:self-start shrink-0 bg-[#191c1f] rounded-tl-3xl rounded-tr-xl rounded-br-3xl rounded-bl-2xl p-4 sm:p-5 border-l-2 border-l-[#cebdff]/35 border-y border-r border-white/5 h-fit"
          {...pageHeaderMotion}
        >
          {/* Comeback Button */}
          <button
            type="button"
            onMouseEnter={() => prefetchRoute("/dashboard/history")}
            onFocus={() => prefetchRoute("/dashboard/history")}
            onClick={() => navigate("/dashboard/history")}
            className="flex items-center gap-3 w-full px-4 py-3 mb-5 bg-[#111417]/80 hover:bg-[#111417] text-[#cbc3d7] hover:text-white rounded-xl border border-white/5 text-sm font-medium transition-colors cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff]"
          >
            <ArrowLeft
              size={14}
              className="group-hover:-translate-x-0.5 transition-transform"
            />
            <span>{t("analytics.back_to_history")}</span>
          </button>

          <div className="mb-6">
            <span className="text-xs tracking-wide text-[#cebdff] font-bold">
              {t("analytics.progress")}
            </span>
            <h3 className="text-base font-semibold text-[#e1e2e7] tracking-tight mt-1 truncate">
              {sessionTitle}
            </h3>
          </div>

          <div className="space-y-3">
            {sessionQuestions.map((q, idx) => (
              <button
                key={q.id}
                type="button"
                aria-pressed={q.answerId === activeAnswerId}
                onClick={() => q.answerId && handleSelectQuestion(q.answerId)}
                disabled={!q.answerId || q.analysisEligible === false}
                className={`w-full text-left p-4 rounded-xl transition-colors border text-sm flex flex-col gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff] ${
                  !q.answerId || q.analysisEligible === false
                    ? "bg-black/20 border-transparent text-[#cbc3d7]/20 cursor-not-allowed"
                    : q.answerId === activeAnswerId
                      ? "bg-[#cebdff]/10 border-[#cebdff]/30 text-[#e1e2e7]"
                      : "bg-[#111417]/40 border-transparent hover:bg-[#191c1f] hover:border-white/5 text-[#cbc3d7]/60 cursor-pointer"
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span className="font-bold text-xs tracking-wide text-[#cebdff]">
                    {t("analytics.question_number", { num: `0${idx + 1}` })}
                  </span>
                  {!q.answerId || q.analysisEligible === false ? (
                    <span className="text-xs text-red-400 font-bold bg-red-400/5 px-2 py-0.5 rounded border border-red-400/10">
                      {t("analytics.unanswered")}
                    </span>
                  ) : q.answerId === activeAnswerId && isPendingAnalysis ? (
                    <span className="text-xs text-amber-400 font-bold bg-amber-400/5 px-2 py-0.5 rounded border border-amber-400/10">
                      {t("analytics.analyzing")}
                    </span>
                  ) : (
                    <span className="text-xs text-emerald-400 font-bold bg-emerald-400/5 px-2 py-0.5 rounded border border-emerald-400/10">
                      {t("analytics.answered")}
                    </span>
                  )}
                </div>
                <p className="font-medium line-clamp-2 leading-relaxed">
                  {q.content}
                </p>
              </button>
            ))}
          </div>
        </motion.div>
      )}

      {/* 2. Main Analytics Dashboard */}
      <div className="flex-1 min-w-0">
        {isLoading && !analysis ? (
          <div className="h-[60vh] flex flex-col items-center justify-center gap-4">
            <RefreshCw size={40} className="text-[#cebdff] animate-spin" />
            <p role="status" className="text-sm text-[#cbc3d7]/75 font-medium">
              {t("analytics.generating_ml_report")}
            </p>
          </div>
        ) : error && !analysis ? (
          <div className="min-h-[50vh] flex flex-col items-center justify-center bg-[#191c1f]/50 rounded-2xl border border-white/5 p-6 sm:p-10 text-center">
            <AlertCircle size={48} className="text-amber-400 mb-4" />
            <h3 className="text-xl font-bold text-[#e1e2e7] mb-2">
              {t("analytics.load_failed")}
            </h3>
            <p className="text-[#cbc3d7]/50 text-sm max-w-sm mx-auto mb-6">
              {error}
            </p>
            <div className="flex flex-wrap gap-3 justify-center">
              {((isValidSessionId && !session) || activeAnswerId) && (
                <button
                  type="button"
                  onClick={() => {
                    if (!session) {
                      setSessionAttempt((n) => n + 1);
                    } else {
                      setAttempt((n) => n + 1);
                    }
                  }}
                  className="px-5 py-2.5 bg-[#9b7fed] text-[#1b1230] rounded-xl text-sm font-semibold transition-colors cursor-pointer flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff]"
                >
                  <RefreshCw size={12} /> {t("analytics.refresh")}
                </button>
              )}
              <button
                type="button"
                onMouseEnter={() => prefetchRoute("/dashboard/history")}
                onFocus={() => prefetchRoute("/dashboard/history")}
                onClick={() => navigate("/dashboard/history")}
                className="px-5 py-2.5 bg-[#cebdff]/10 hover:bg-[#cebdff]/20 text-[#cebdff] rounded-xl border border-[#cebdff]/30 text-sm font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff]"
              >
                <ArrowLeft size={12} className="inline mr-2" /> {t("analytics.go_to_history")}
              </button>
            </div>
          </div>
        ) : analysis ? (
          <motion.div
            className="space-y-8"
            {...pageSectionMotion(1)}
          >
            {isPendingAnalysis && (
              <div className="flex items-center justify-between gap-4 px-6 py-4 rounded-2xl bg-amber-500/10 border border-amber-500/20">
                <p className="text-xs text-amber-300/90">
                  {t("analytics.analysis_pending")}
                </p>
                {activeAnswerId && (
                  <button
                    type="button"
                    onClick={() => setAttempt((n) => n + 1)}
                    className="shrink-0 px-4 py-2 text-sm font-medium text-amber-100 bg-amber-500/10 rounded-xl border border-amber-500/30 cursor-pointer hover:bg-amber-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                  >
                    {t("analytics.refresh")}
                  </button>
                )}
              </div>
            )}

            {/* Header & Question Context */}
            <div className="bg-[#191c1f] rounded-tl-3xl rounded-tr-2xl rounded-br-3xl rounded-bl-2xl p-5 sm:p-7 border-l-2 border-l-[#cebdff]/50 border-y border-r border-white/5 space-y-5">
              <div>
                <span className="text-xs tracking-wide text-[#cebdff] font-semibold">
                  AI deep learning analysis
                </span>
                <div className="flex items-start gap-3 sm:gap-4 mt-2">
                  <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#cebdff]/10 flex items-center justify-center shrink-0 border border-[#cebdff]/20">
                    <MessageSquare size={18} aria-hidden="true" className="text-[#cebdff]" />
                  </div>
                  <h2 className="min-w-0 text-lg sm:text-xl font-semibold text-[#e1e2e7] tracking-tight leading-relaxed">
                    “
                    {analysis.starAnalysis?.situationFeedback
                      ? t("analytics.question_report")
                      : t("analytics.question_content")}
                    ”
                  </h2>
                </div>
                <p className="text-sm sm:text-base text-[#cbc3d7] leading-relaxed mt-4 sm:pl-14">
                  {sessionQuestions.find((q) => q.answerId === activeAnswerId)
                    ?.content ||                     t("analytics.question_content")}
                </p>
              </div>

              {/* Transcript Block */}
              <div className="pt-6 border-t border-white/5 space-y-6">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-3">
                      <User size={16} className="text-[#cbc3d7]/60" />
                      <span className="text-xs tracking-wide text-[#cbc3d7]/50 font-bold">
                        {t("analytics.answer_content")}
                      </span>
                    </div>
                    {analysis.submittedText &&
                      analysis.transcript &&
                      analysis.submittedText.trim() !==
                        analysis.transcript.trim() && (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#cebdff]/10 border border-[#cebdff]/20 text-xs font-semibold text-[#cebdff]">
                          <Sparkles size={10} />
                          {t("analytics.polished_note")}
                        </span>
                      )}
                  </div>
                  <div className="p-6 bg-black/40 rounded-2xl border border-white/5 space-y-3">
                    <p className="text-sm text-[#e1e2e7] leading-relaxed font-light font-sans">
                      {analysis.submittedText ||
                        analysis.transcript ||
                        t("analytics.no_answer")}
                    </p>
                    {analysis.submittedText &&
                      analysis.transcript &&
                      analysis.submittedText.trim() !==
                        analysis.transcript.trim() && (
                        <div className="pt-3 border-t border-white/5">
                      <button
                            type="button"
                            onClick={() =>
                              setExpandedRawAnswerId((prev) =>
                                prev === activeAnswerId
                                  ? null
                                  : (activeAnswerId ?? null),
                              )
                            }
                            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#cbc3d7]/80 hover:text-[#cebdff] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff] rounded-sm"
                          >
                            {expandedRawAnswerId === activeAnswerId ? (
                              <>
                                <ChevronUp size={13} />
                                {t("analytics.raw_stt_toggle_hide")}
                              </>
                            ) : (
                              <>
                                <ChevronDown size={13} />
                                {t("analytics.raw_stt_toggle_show")}
                              </>
                            )}
                          </button>
                          {expandedRawAnswerId === activeAnswerId && (
                            <p className="mt-2.5 p-3.5 rounded-xl bg-white/[0.03] border border-white/5 text-xs text-[#cbc3d7]/65 leading-relaxed font-mono whitespace-pre-wrap">
                              {analysis.transcript}
                            </p>
                          )}
                        </div>
                      )}
                  </div>
                </div>
              </div>

              </div>
            {/* Visual Analytics Columns */}
            {(analysis.speechAnalysis || analysis.nonverbalAnalysis) && (
            <div
              className={
                analysis.speechAnalysis && analysis.nonverbalAnalysis
                  ? "grid grid-cols-1 md:grid-cols-2 gap-6 xl:gap-8"
                  : "grid grid-cols-1 gap-6 xl:gap-8"
              }
            >
              {/* verbal / speech analytics */}
              {analysis.speechAnalysis && (
              <div className="bg-[#191c1f]/80 rounded-tl-3xl rounded-tr-2xl rounded-br-3xl rounded-bl-xl p-5 sm:p-7 border border-white/5 space-y-6">
                <div className="flex items-center gap-3">
                  <Volume2 size={20} className="text-[#7bd0ff]" />
                  <h3 className="text-sm font-black tracking-wide text-[#e1e2e7]">
                    {t("analytics.speech_section")}
                  </h3>
                </div>

                  <div className="space-y-6">
                    {/* WPM Gauge */}
                    {analysis.speechAnalysis.wpm != null && (
                      <div className="flex items-center justify-between p-4 bg-black/20 rounded-2xl border border-white/5">
                        <div>
                          <h4 className="text-xs text-[#cbc3d7]/40 font-bold tracking-wide">
                              {t("analytics.wpm_label")}
                          </h4>
                          <p className="text-2xl font-black text-white mt-1">
                            {Math.round(analysis.speechAnalysis.wpm)}{" "}
                            <span className="text-xs text-[#cbc3d7]/40 font-medium">
                              {t("analytics.wpm_unit")}
                            </span>
                          </p>
                        </div>
                        <span
                          className={`px-3 py-1 rounded-full text-xs font-bold ${
                            analysis.speechAnalysis.wpm >= 110 &&
                            analysis.speechAnalysis.wpm <= 150
                              ? "bg-emerald-400/10 text-emerald-400 border border-emerald-400/20"
                              : "bg-amber-400/10 text-amber-400 border border-amber-400/20"
                          }`}
                        >
                          {analysis.speechAnalysis.wpm >= 110 &&
                          analysis.speechAnalysis.wpm <= 150
                            ? t("analytics.speed_stable")
                            : t("analytics.speed_adjust")}
                        </span>
                      </div>
                    )}

                    {/* Filler Words */}
                    {analysis.speechAnalysis.fillerCount != null && (
                      <div className="space-y-2">
                        <div className="flex justify-between items-center">
                          <span className="text-xs text-[#cbc3d7]/60 font-bold">
                            {t("analytics.filler_label")}
                          </span>
                          <span className="text-xs text-amber-400 font-bold">
                            {t("analytics.filler_count", { count: analysis.speechAnalysis.fillerCount })}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-2 p-4 bg-black/20 rounded-2xl border border-white/5 min-h-[50px] items-center">
                          {analysis.speechAnalysis.fillerWords &&
                          Object.keys(analysis.speechAnalysis.fillerWords)
                            .length > 0 ? (
                            Object.entries(
                              analysis.speechAnalysis.fillerWords,
                            ).map(([word, count]) => (
                              <span
                                key={word}
                                className="px-3 py-1 bg-amber-400/10 border border-amber-400/20 text-amber-400 text-xs font-bold rounded-xl"
                              >
                                {t("analytics.filler_word_entry", { word, count })}
                              </span>
                            ))
                          ) : (
                            <span className="text-xs text-[#cbc3d7]/30">
                              {t("analytics.filler_clean")}
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Progress Bars */}
                    {(analysis.speechAnalysis.clarityScore != null ||
                      analysis.speechAnalysis.paceScore != null ||
                      analysis.speechAnalysis.silenceRatio != null) && (
                      <div className="space-y-4 pt-2">
                        {analysis.speechAnalysis.paceScore != null && (
                          <div>
                            <div className="flex justify-between text-xs font-bold mb-1">
                              <span className="text-[#cbc3d7]/60">
                                {t("analytics.pace_score")}
                              </span>
                              <span className="text-[#7bd0ff]">
                                {Math.round(analysis.speechAnalysis.paceScore)}{t("analytics.points")}
                              </span>
                            </div>
                            <div className="h-2 bg-black/40 rounded-full overflow-hidden border border-white/5">
                              <motion.div
                                className="h-full bg-gradient-to-r from-sky-400 to-blue-500"
                                initial={{ width: 0 }}
                                animate={{
                                  width: `${analysis.speechAnalysis.paceScore}%`,
                                }}
                                transition={{ duration: 1, ease: "easeOut" }}
                              />
                            </div>
                          </div>
                        )}

                        {analysis.speechAnalysis.clarityScore != null && (
                          <div>
                            <div className="flex justify-between text-xs font-bold mb-1">
                              <span className="text-[#cbc3d7]/60">
                                {t("analytics.clarity_score")}
                              </span>
                              <span className="text-[#7bd0ff]">
                                {Math.round(
                                  analysis.speechAnalysis.clarityScore,
                                )}{t("analytics.points")}
                              </span>
                            </div>
                            <div className="h-2 bg-black/40 rounded-full overflow-hidden border border-white/5">
                              <motion.div
                                className="h-full bg-gradient-to-r from-sky-400 to-blue-500"
                                initial={{ width: 0 }}
                                animate={{
                                  width: `${analysis.speechAnalysis.clarityScore}%`,
                                }}
                                transition={{ duration: 1, ease: "easeOut" }}
                              />
                            </div>
                          </div>
                        )}

                        {analysis.speechAnalysis.silenceRatio != null && (
                          <div>
                            <div className="flex justify-between text-xs font-bold mb-1">
                              <span className="text-[#cbc3d7]/60">
                                {t("analytics.silence_label")}
                              </span>
                              <span className="text-[#7bd0ff]">
                                {Math.round(
                                  (1 - analysis.speechAnalysis.silenceRatio) *
                                    100,
                                )}
                                %
                              </span>
                            </div>
                            <div className="h-2 bg-black/40 rounded-full overflow-hidden border border-white/5">
                              <motion.div
                                className="h-full bg-gradient-to-r from-sky-400 to-blue-500"
                                initial={{ width: 0 }}
                                animate={{
                                  width: `${(1 - analysis.speechAnalysis.silenceRatio) * 100}%`,
                                }}
                                transition={{ duration: 1, ease: "easeOut" }}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {analysis.speechAnalysis.feedback != null && (
                      <div className="p-4 bg-white/5 rounded-2xl border border-white/5 text-xs text-[#cbc3d7]/80 leading-relaxed font-light">
                        {analysis.speechAnalysis.feedback}
                      </div>
                    )}
                  </div>
              </div>
              )}

              {/* nonverbal / facial analytics */}
              {analysis.nonverbalAnalysis && (
                <div className={`${analysis.speechAnalysis ? "md:translate-y-4" : ""} bg-[#16191c] rounded-tl-2xl rounded-tr-3xl rounded-br-xl rounded-bl-2xl p-5 sm:p-7 border-l-2 border-l-[#7bd0ff]/40 border-y border-r border-white/5 space-y-6`}>
                  <div className="flex items-center gap-3">
                    <Smile size={20} className="text-[#cebdff]" />
                    <h3 className="text-sm font-black tracking-wide text-[#e1e2e7]">
                      {t("analytics.facial_section")}
                    </h3>
                  </div>

                  <div className="space-y-6">
                    {/* Emotion distribution or vital details */}
                    <div className="grid grid-cols-2 gap-4">
                      {analysis.nonverbalAnalysis.eyeContactScore != null && (
                        <div className="p-4 bg-black/20 rounded-2xl border border-white/5 text-center">
                          <span className="text-xs text-[#cbc3d7]/40 font-black tracking-wide block">
                            {t("analytics.eye_contact_label")}
                          </span>
                          <span className="text-2xl font-black text-white mt-1 block">
                            {Math.round(
                              analysis.nonverbalAnalysis.eyeContactScore,
                            )}
                            %
                          </span>
                        </div>
                      )}
                      {analysis.nonverbalAnalysis.confidenceScore != null && (
                        <div className="p-4 bg-black/20 rounded-2xl border border-white/5 text-center">
                          <span className="text-xs text-[#cbc3d7]/40 font-black tracking-wide block">
                            {t("analytics.facial_confidence")}
                          </span>
                          <span className="text-2xl font-black text-white mt-1 block">
                            {Math.round(
                              analysis.nonverbalAnalysis.confidenceScore,
                            )}
                            %
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Dominant Emotion Ring */}
                    {analysis.nonverbalAnalysis.dominantEmotion && (
                      <div className="flex items-center justify-between p-4 bg-[#cebdff]/5 rounded-2xl border border-[#cebdff]/10">
                        <div>
                          <span className="text-xs text-[#cebdff] font-bold tracking-wide block">
                            {t("analytics.dominant_emotion_label")}
                          </span>
                          <span className="text-lg font-black text-white mt-1 block">
                            {analysis.nonverbalAnalysis.dominantEmotion ===
                            "NEUTRAL"
                              ? t("analytics.emotion_neutral")
                              : analysis.nonverbalAnalysis.dominantEmotion ===
                                  "HAPPY"
                                ? t("analytics.emotion_happy")
                                : analysis.nonverbalAnalysis.dominantEmotion ===
                                    "SURPRISE"
                                  ? t("analytics.emotion_surprise")
                                  : t("analytics.emotion_stable")}
                          </span>
                        </div>
                        <span className="text-xs font-bold tracking-wide text-[#cebdff] bg-[#cebdff]/10 px-3 py-1 rounded-lg">
                          {analysis.nonverbalAnalysis.dominantEmotion}
                        </span>
                      </div>
                    )}

                    {/* Head Stability & Smile Score */}
                    {(analysis.nonverbalAnalysis.headStabilityScore != null ||
                      analysis.nonverbalAnalysis.smileRatio != null) && (
                      <div className="space-y-4 pt-2">
                        {analysis.nonverbalAnalysis.headStabilityScore !=
                          null && (
                          <div>
                            <div className="flex justify-between text-xs font-bold mb-1">
                              <span className="text-[#cbc3d7]/60">
                                {t("analytics.head_stability")}
                              </span>
                              <span className="text-[#cebdff]">
                                {Math.round(
                                  analysis.nonverbalAnalysis.headStabilityScore,
                                )}
                                %
                              </span>
                            </div>
                            <div className="h-2 bg-black/40 rounded-full overflow-hidden border border-white/5">
                              <motion.div
                                className="h-full bg-gradient-to-r from-[#9b7fed] to-[#cebdff]"
                                initial={{ width: 0 }}
                                animate={{
                                  width: `${analysis.nonverbalAnalysis.headStabilityScore}%`,
                                }}
                                transition={{ duration: 1, ease: "easeOut" }}
                              />
                            </div>
                          </div>
                        )}

                        {analysis.nonverbalAnalysis.smileRatio != null && (
                          <div>
                            <div className="flex justify-between text-xs font-bold mb-1">
                              <span className="text-[#cbc3d7]/60">
                                {t("analytics.smile_ratio")}
                              </span>
                              <span className="text-[#cebdff]">
                                {Math.round(
                                  analysis.nonverbalAnalysis.smileRatio,
                                )}
                                %
                              </span>
                            </div>
                            <div className="h-2 bg-black/40 rounded-full overflow-hidden border border-white/5">
                              <motion.div
                                className="h-full bg-gradient-to-r from-[#9b7fed] to-[#cebdff]"
                                initial={{ width: 0 }}
                                animate={{
                                  width: `${analysis.nonverbalAnalysis.smileRatio}%`,
                                }}
                                transition={{ duration: 1, ease: "easeOut" }}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {analysis.nonverbalAnalysis.feedback != null && (
                      <div className="p-4 bg-white/5 rounded-2xl border border-white/5 text-xs text-[#cbc3d7]/80 leading-relaxed font-light">
                        {analysis.nonverbalAnalysis.feedback}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
            )}

            {/* STAR Structural competency card */}
            {analysis.starAnalysis && (
              <motion.div
                className="bg-[#1a1b1f] rounded-tl-2xl rounded-tr-3xl rounded-br-2xl rounded-bl-3xl p-5 sm:p-7 border-y border-r border-l-2 border-white/5 border-l-[#cebdff]/45 space-y-6"
                {...pageSectionMotion(2)}
              >
                <div className="flex justify-between items-center border-b border-white/5 pb-4">
                  <div className="flex items-center gap-3">
                    <Award size={20} className="text-[#cebdff]" />
                    <h3 className="text-sm font-black tracking-wide text-[#e1e2e7]">
                      {t("analytics.star_section")}
                    </h3>
                  </div>
                  <div className="flex items-center gap-4 px-4 py-3 rounded-xl bg-[#cebdff]/10 border border-[#cebdff]/20">
                    <div className="flex flex-col">
                      <span className="text-xs text-[#cbc3d7]/75 font-medium">
                        STAR score
                      </span>
                      <span className="text-xs text-[#cbc3d7]/60 font-medium">
                        {t("analytics.star_subtitle")}
                      </span>
                    </div>

                    <div className="h-10 w-px bg-white/10" />

                    <div className="flex items-end gap-1">
                      <span className="text-3xl font-semibold text-[#cebdff] leading-none tabular-nums">
                        {Math.round(analysis.starAnalysis.situationScore ?? 0) +
                          Math.round(analysis.starAnalysis.taskScore ?? 0) +
                          Math.round(analysis.starAnalysis.actionScore ?? 0) +
                          Math.round(analysis.starAnalysis.resultScore ?? 0)}
                      </span>

                      <span className="text-sm text-[#cbc3d7]/40 font-semibold mb-1">
                        /40
                      </span>
                    </div>
                  </div>
                </div>

                {/* Grid Layout of STAR breakdown */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                  {/* Situation */}
                  <div className="bg-black/20 p-5 rounded-2xl border border-white/5 flex flex-col justify-between">
                    <div>
                      <div className="flex justify-between items-center mb-2">
                        <span className="text-xs font-bold text-[#cebdff] tracking-wide">
                          S ({t("analytics.star_s")})
                        </span>
                        <span className="text-xs font-black text-white">
                          {Math.round(analysis.starAnalysis.situationScore ?? 0)}{t("analytics.points")}
                        </span>
                      </div>
                      <p className="text-xs text-[#cbc3d7]/60 leading-relaxed font-light ">
                        {analysis.starAnalysis.situationFeedback}
                      </p>
                    </div>
                  </div>

                  {/* Task */}
                  <div className="bg-black/20 p-5 rounded-2xl border border-white/5 flex flex-col justify-between">
                    <div>
                      <div className="flex justify-between items-center mb-2">
                        <span className="text-xs font-bold text-[#cebdff] tracking-wide">
                          T ({t("analytics.star_t")})
                        </span>
                        <span className="text-xs font-black text-white">
                          {Math.round(analysis.starAnalysis.taskScore ?? 0)}{t("analytics.points")}
                        </span>
                      </div>
                      <p className="text-xs text-[#cbc3d7]/60 leading-relaxed font-light ">
                        {analysis.starAnalysis.taskFeedback}
                      </p>
                    </div>
                  </div>

                  {/* Action */}
                  <div className="bg-black/20 p-5 rounded-2xl border border-white/5 flex flex-col justify-between">
                    <div>
                      <div className="flex justify-between items-center mb-2">
                        <span className="text-xs font-bold text-[#cebdff] tracking-wide">
                          A ({t("analytics.star_a")})
                        </span>
                        <span className="text-xs font-black text-white">
                          {Math.round(analysis.starAnalysis.actionScore ?? 0)}{t("analytics.points")}
                        </span>
                      </div>
                      <p className="text-xs text-[#cbc3d7]/60 leading-relaxed font-light ">
                        {analysis.starAnalysis.actionFeedback}
                      </p>
                    </div>
                  </div>

                  {/* Result */}
                  <div className="bg-black/20 p-5 rounded-2xl border border-white/5 flex flex-col justify-between">
                    <div>
                      <div className="flex justify-between items-center mb-2">
                        <span className="text-xs font-bold text-[#cebdff] tracking-wide">
                          R ({t("analytics.star_r")})
                        </span>
                        <span className="text-xs font-black text-white">
                          {Math.round(analysis.starAnalysis.resultScore ?? 0)}{t("analytics.points")}
                        </span>
                      </div>
                      <p className="text-xs text-[#cbc3d7]/60 leading-relaxed font-light ">
                        {analysis.starAnalysis.resultFeedback}
                      </p>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {/* AI Coaching & Follow-up questions */}
            {analysis.llmFeedback && (
              <motion.div
                className="bg-[#191c1f]/80 rounded-tl-3xl rounded-tr-2xl rounded-br-xl rounded-bl-3xl p-5 sm:p-7 border-t border-r border-b border-white/5 space-y-6"
                {...pageSectionMotion(3)}
              >
                <div className="flex items-center gap-3 border-b border-white/5 pb-4">
                  <Sparkles size={20} className="text-[#cebdff]" />
                  <h3 className="text-sm font-black tracking-wide text-[#e1e2e7]">
                    {t("analytics.llm_section")}
                  </h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="bg-black/20 p-6 rounded-2xl border border-white/5">
                    <span className="text-xs text-emerald-400 font-bold tracking-wide block mb-2">
                      {t("analytics.llm_strength")}
                    </span>
                    <p className="text-xs text-[#cbc3d7]/80 leading-relaxed font-light">
                      {analysis.llmFeedback.strength}
                    </p>
                  </div>

                  <div className="bg-black/20 p-6 rounded-2xl border border-white/5">
                    <span className="text-xs text-red-400 font-bold tracking-wide block mb-2">
                      {t("analytics.llm_weakness")}
                    </span>
                    <p className="text-xs text-[#cbc3d7]/80 leading-relaxed font-light">
                      {analysis.llmFeedback.weakness}
                    </p>
                  </div>

                  <div className="bg-black/20 p-6 rounded-2xl border border-white/5">
                    <span className="text-xs text-[#cebdff] font-bold tracking-wide block mb-2">
                      {t("analytics.llm_roadmap")}
                    </span>
                    <p className="text-xs text-[#cbc3d7]/80 leading-relaxed font-light">
                      {analysis.llmFeedback.improvement}
                    </p>
                  </div>
                </div>

                {/* Follow-up Questions */}
                {analysis.llmFeedback.followupQuestions &&
                  analysis.llmFeedback.followupQuestions.length > 0 && (
                    <div className="pt-4 space-y-3">
                      <div className="flex items-center gap-2 text-xs font-bold text-[#e1e2e7]">
                        <HelpCircle size={14} className="text-[#cebdff]" />
                        <span>
                          {t("analytics.followup_title")}
                        </span>
                      </div>
                      <div className="space-y-2">
                        {analysis.llmFeedback.followupQuestions.map(
                          (qText, idx) => (
                            <div
                              key={idx}
                              className="p-4 bg-white/5 rounded-2xl border border-white/5 flex items-center gap-3 text-xs text-[#cbc3d7]/80 hover:text-white transition-all hover:bg-white/[0.07]"
                            >
                              <TrendingUp
                                size={12}
                                className="text-[#cebdff] shrink-0"
                              />
                              <span>{qText}</span>
                            </div>
                          ),
                        )}
                      </div>
                    </div>
                  )}
              </motion.div>
            )}
          </motion.div>
        ) : null}
      </div>
    </div>
  );
};

export default AnalyticsLayout;
