import { forwardRef, memo, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  AlertTriangle,
  CheckCircle2,
  FastForward,
  Loader2,
  Mic,
  Play,
  Trophy,
  VibrateOff,
  VideoOff,
  Volume2,
  X,
} from "lucide-react";
import { Trans, useTranslation } from "react-i18next";
import { sessionService } from "../../../services/sessionService";
import { useInterviewRecording } from "../../../contexts/useInterviewRecording";
import type { InterviewPhase } from "../../../hooks/useRealtimeInterviewLoop";
import type { QuestionResponse, SessionStatus } from "../../../types";

interface VideoFeedProps {
  sessionId?: number;
  sessionStatus?: SessionStatus;
  isInterviewStarted?: boolean;
  phase: InterviewPhase;
  currentQuestion?: QuestionResponse | null;
  hasMoreQuestions?: boolean;
  remainingQuestions?: number;
  isEnding?: boolean;
  localSaveWarning?: string | null;
  onCameraReady: (ready: boolean) => void;
  onPrimeAudio?: () => void;
  onStartInterview?: () => void;
  onRequestManualEnd?: () => void | Promise<void>;
  onSkipClosing?: () => void;
}

const VideoFeed = memo(
  forwardRef<HTMLVideoElement, VideoFeedProps>(
    (
      {
        sessionId,
        sessionStatus,
        isInterviewStarted = false,
        phase,
        currentQuestion = null,
        hasMoreQuestions = true,
        remainingQuestions = 0,
        isEnding = false,
        localSaveWarning = null,
        onCameraReady,
        onPrimeAudio,
        onStartInterview,
        onRequestManualEnd,
        onSkipClosing,
      },
      ref,
    ) => {
      const [isVideoOn, setIsVideoOn] = useState(true);
      const [recordingTime, setRecordingTime] = useState(0);
      const [showEndConfirm, setShowEndConfirm] = useState(false);

      const { t } = useTranslation();
      const {
        isRecording,
        isVideoRecording,
        mediaStream,
        setMediaStream,
        startInterviewSession,
      } = useInterviewRecording();

      const setMediaStreamRef = useRef(setMediaStream);
      useEffect(() => {
        setMediaStreamRef.current = setMediaStream;
      }, [setMediaStream]);

      useEffect(() => {
        let interval: ReturnType<typeof setInterval> | null = null;
        if (isRecording) {
          interval = setInterval(() => {
            setRecordingTime((prev) => prev + 1);
          }, 1000);
        }

        return () => {
          if (interval) clearInterval(interval);
        };
      }, [isRecording]);

      const formatTime = (seconds: number) => {
        const hrs = Math.floor(seconds / 3600)
          .toString()
          .padStart(2, "0");
        const mins = Math.floor((seconds % 3600) / 60)
          .toString()
          .padStart(2, "0");
        const secs = (seconds % 60).toString().padStart(2, "0");
        return `${hrs}:${mins}:${secs}`;
      };

      // Acquire HD 720p camera + echo-cancelled mic for Face HUD, local recording, and VAD meter
      useEffect(() => {
        let isMounted = true;
        let activeStream: MediaStream | null = null;
        const videoElement =
          ref && typeof ref === "object" && "current" in ref
            ? ref.current
            : null;

        async function acquireMediaStream(): Promise<MediaStream | null> {
          if (!navigator.mediaDevices?.getUserMedia) return null;
          const attempts: MediaStreamConstraints[] = [
            {
              video: {
                width: { ideal: 1280 },
                height: { ideal: 720 },
                frameRate: { ideal: 24 },
              },
              audio: {
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
              },
            },
            { video: true, audio: false },
            {
              video: false,
              audio: {
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
              },
            },
          ];

          for (const constraints of attempts) {
            try {
              return await navigator.mediaDevices.getUserMedia(constraints);
            } catch {
              // Try next graceful degradation level
            }
          }
          return null;
        }

        async function setupCamera() {
          const stream = await acquireMediaStream();

          if (!isMounted) {
            stream?.getTracks().forEach((track) => track.stop());
            return;
          }

          if (!stream) {
            setIsVideoOn(false);
            onCameraReady(false);
            setMediaStreamRef.current(null);
            return;
          }

          activeStream = stream;
          setMediaStreamRef.current(stream);

          const videoTrack = stream.getVideoTracks()[0];
          if (videoTrack) {
            setIsVideoOn(true);
            if (videoElement) {
              videoElement.srcObject = stream;
            }
            onCameraReady(videoTrack.readyState === "live");
            videoTrack.onended = () => {
              if (!isMounted) return;
              setIsVideoOn(false);
              onCameraReady(false);
            };
          } else {
            setIsVideoOn(false);
            onCameraReady(false);
          }
        }

        void setupCamera();

        return () => {
          isMounted = false;
          setMediaStreamRef.current(null);

          if (activeStream) {
            onCameraReady(false);
            activeStream.getTracks().forEach((track) => track.stop());
          }

          if (videoElement) {
            videoElement.srcObject = null;
          }
        };
      }, [ref, onCameraReady]);

      const isFinishedStatus =
        sessionStatus === "COMPLETED" || sessionStatus === "ABORTED";
      const isAutoClosing = phase === "CLOSING" || phase === "SAVING_VIDEO";
      const showCompleteOverlay =
        isAutoClosing || (!hasMoreQuestions && sessionStatus === "IN_PROGRESS");

      const startRecording = async () => {
        if (isFinishedStatus || !hasMoreQuestions || isEnding) return;

        // Unlock browser SpeechSynthesis inside the direct user click gesture
        onPrimeAudio?.();

        if (sessionId && sessionStatus !== "IN_PROGRESS") {
          try {
            await sessionService.startSession(sessionId);
          } catch (err) {
            console.error("Failed to start session via API:", err);
            alert(t("video.alert_connection_failed"));
            return;
          }
        }

        setRecordingTime(0);
        startInterviewSession(
          mediaStream,
          currentQuestion
            ? {
                questionId: currentQuestion.id,
                orderNum: currentQuestion.orderNum,
                questionText: currentQuestion.content,
              }
            : undefined,
        );
        onStartInterview?.();
      };

      const handleEndClick = () => {
        if (isEnding || isAutoClosing) return;
        if (
          hasMoreQuestions &&
          (isRecording || sessionStatus === "IN_PROGRESS")
        ) {
          setShowEndConfirm(true);
        } else {
          void onRequestManualEnd?.();
        }
      };

      const confirmEndEarly = () => {
        setShowEndConfirm(false);
        void onRequestManualEnd?.();
      };

      const renderLivePhasePill = () => {
        if (!isInterviewStarted || showCompleteOverlay) return null;

        if (phase === "SPEAKING_QUESTION" || phase === "ECHO_COOLDOWN") {
          return (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#1a152b]/85 border border-[#cebdff]/40 backdrop-blur-md text-[#cebdff] text-[0.65rem] font-bold shadow-lg">
              <Volume2 size={13} className="animate-pulse shrink-0" />
              <span>{t("video.phase_speaking")}</span>
            </div>
          );
        }

        if (phase === "LISTENING") {
          return (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-950/80 border border-emerald-400/35 backdrop-blur-md text-emerald-300 text-[0.65rem] font-bold shadow-lg">
              <Mic size={13} className="animate-pulse shrink-0" />
              <span>{t("video.phase_listening")}</span>
            </div>
          );
        }

        if (phase === "SILENCE_COUNTDOWN") {
          return (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-950/80 border border-amber-400/40 backdrop-blur-md text-amber-200 text-[0.65rem] font-bold shadow-lg">
              <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping shrink-0" />
              <span>{t("video.phase_countdown")}</span>
            </div>
          );
        }

        if (phase === "SUBMITTING") {
          return (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#191c1f]/90 border border-[#cebdff]/30 backdrop-blur-md text-[#e1e2e7] text-[0.65rem] font-bold shadow-lg">
              <Loader2 size={13} className="animate-spin text-[#cebdff] shrink-0" />
              <span>{t("video.phase_submitting")}</span>
            </div>
          );
        }

        return null;
      };

      return (
        <div className="relative w-full aspect-video max-h-[26vh] sm:max-h-[30vh] lg:max-h-none lg:aspect-auto lg:h-full lg:flex-1 lg:min-h-0 rounded-[1.75rem] xl:rounded-[2rem] overflow-hidden bg-[#111417] border border-white/5 shadow-[0_0_50px_rgba(0,0,0,0.3)]">
          <video
            ref={ref}
            autoPlay
            playsInline
            muted
            className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-500 ${isVideoOn ? "opacity-100" : "opacity-0"}`}
          />

          {!isVideoOn && (
            <div className="absolute inset-0 flex items-center justify-center bg-[#191c1f]">
              <div className="w-20 h-20 sm:w-28 sm:h-28 rounded-full bg-[#cebdff]/10 flex items-center justify-center">
                <VideoOff
                  size={36}
                  className="text-[#cebdff]/40 sm:w-12 sm:h-12"
                />
              </div>
            </div>
          )}

          {/* Top HUD badges */}
          <div className="absolute top-3 left-3 right-3 sm:top-4 sm:left-4 sm:right-4 flex flex-wrap items-center justify-between gap-2 z-10 pointer-events-none">
            <div className="flex items-center gap-2 sm:gap-2.5 flex-wrap">
              <div className="flex items-center gap-2 px-3 py-1.5 bg-red-500/20 backdrop-blur-md rounded-full border border-red-500/30">
                <div
                  className={`w-2 h-2 rounded-full bg-red-500 ${isRecording ? "animate-pulse" : ""}`}
                />
                <span className="text-[0.65rem] font-bold text-red-500 uppercase tracking-widest">
                  {isRecording
                    ? t("video.live_recording")
                    : t("video.live_session")}
                </span>
              </div>
              <div className="flex items-center justify-center px-3 py-1.5 bg-black/40 backdrop-blur-md rounded-full border border-white/10">
                <span className="text-[0.65rem] font-mono text-white/80">
                  {formatTime(recordingTime)}
                </span>
              </div>
              {isVideoRecording && (
                <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 bg-[#191c1f]/80 backdrop-blur-md rounded-full border border-[#7bd0ff]/30">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#7bd0ff] animate-pulse" />
                  <span className="text-[0.6rem] font-mono font-bold text-[#7bd0ff] tracking-wider">
                    {t("video.rec_local")}
                  </span>
                </div>
              )}
            </div>

            {(isRecording || isInterviewStarted) && !showCompleteOverlay && (
              <div
                title={`${t("practice.warning_title")}: ${t("practice.warning_text")}`}
                className="pointer-events-auto flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-950/75 border border-red-500/35 backdrop-blur-md text-red-300 text-[0.65rem] font-medium max-w-[230px] sm:max-w-[280px] xl:max-w-xs"
              >
                <AlertTriangle size={12} className="shrink-0 text-red-400" />
                <span className="truncate">
                  <strong className="text-red-200">
                    {t("practice.warning_title")}:
                  </strong>{" "}
                  {t("practice.warning_text")}
                </span>
              </div>
            )}
          </div>

          {/* Live Phase Indicator Pill (bottom-left above controls on desktop, hidden when idle) */}
          <div className="absolute bottom-16 sm:bottom-4 left-3 sm:left-4 z-20 pointer-events-none">
            {renderLivePhasePill()}
          </div>

          {/* Bottom Center Controls */}
          <div className="absolute bottom-3 sm:bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-3 z-20">
            <motion.button
              type="button"
              whileHover={
                !isRecording && hasMoreQuestions && !isFinishedStatus
                  ? { scale: 1.05 }
                  : {}
              }
              whileTap={
                !isRecording && hasMoreQuestions && !isFinishedStatus
                  ? { scale: 0.95 }
                  : {}
              }
              onClick={startRecording}
              disabled={
                isRecording ||
                isEnding ||
                isAutoClosing ||
                !hasMoreQuestions ||
                isFinishedStatus
              }
              className={`px-5 py-2.5 sm:py-3 rounded-full font-bold flex items-center gap-2 shadow-lg transition-all cursor-pointer ${
                isRecording ||
                isAutoClosing ||
                !hasMoreQuestions ||
                isFinishedStatus
                  ? "bg-[#191c1f] text-emerald-400 border border-emerald-500/30 shadow-none cursor-not-allowed opacity-80"
                  : "bg-emerald-500 hover:bg-emerald-600 text-white shadow-emerald-500/30 hover:shadow-emerald-500/50"
              }`}
            >
              <Play
                size={18}
                fill={
                  isRecording ||
                  isAutoClosing ||
                  !hasMoreQuestions ||
                  isFinishedStatus
                    ? "none"
                    : "currentColor"
                }
                className={isRecording ? "animate-pulse text-emerald-400" : ""}
              />
              <span className="text-xs uppercase tracking-wider">
                {isRecording
                  ? t("video.btn_recording")
                  : isAutoClosing || !hasMoreQuestions || isFinishedStatus
                    ? t("video.btn_completed")
                    : t("video.btn_start")}
              </span>
            </motion.button>

            <motion.button
              type="button"
              title={t("video.end_title")}
              aria-label={t("video.end_title")}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              disabled={isEnding || isAutoClosing}
              className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-red-500 text-white flex items-center justify-center shadow-lg shadow-red-500/30 hover:shadow-red-500/50 cursor-pointer disabled:opacity-60"
              onClick={handleEndClick}
            >
              {isEnding || isAutoClosing ? (
                <Loader2 size={20} className="animate-spin" />
              ) : (
                <VibrateOff size={20} />
              )}
            </motion.button>
          </div>

          {/* Session Complete / Auto-Saving Local Video Overlay */}
          <AnimatePresence>
            {showCompleteOverlay && (
              <motion.div
                key="session-complete-overlay"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 rounded-[1.75rem] xl:rounded-[2rem] pointer-events-none z-10"
              >
                <div
                  className="absolute inset-0 rounded-[1.75rem] xl:rounded-[2rem]"
                  style={{
                    boxShadow:
                      "inset 0 0 0 3px rgba(52,211,153,0.5), 0 0 40px rgba(52,211,153,0.15)",
                  }}
                />

                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    delay: 0.15,
                    type: "spring",
                    stiffness: 260,
                    damping: 20,
                  }}
                  className="absolute bottom-16 left-1/2 -translate-x-1/2 sm:translate-x-0 sm:bottom-auto sm:top-4 sm:left-auto sm:right-4 pointer-events-auto max-w-[calc(100%-2rem)]"
                >
                  <div className="flex items-center gap-3 px-4 py-2.5 sm:px-5 sm:py-3 bg-[#111417]/92 backdrop-blur-md border border-emerald-400/40 rounded-2xl shadow-lg shadow-black/40">
                    {isAutoClosing ? (
                      <Loader2
                        size={18}
                        className="text-emerald-400 animate-spin shrink-0"
                      />
                    ) : (
                      <Trophy size={18} className="text-emerald-400 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="text-[0.7rem] font-black text-emerald-400 uppercase tracking-widest truncate">
                        {phase === "SAVING_VIDEO"
                          ? t("video.phase_saving_video")
                          : phase === "CLOSING"
                            ? t("video.phase_closing")
                            : t("video.all_done_title")}
                      </p>
                      <p className="text-[0.65rem] text-emerald-200/75 truncate">
                        {localSaveWarning ||
                          (phase === "CLOSING"
                            ? t("video.phase_closing_speaking")
                            : isAutoClosing
                              ? t("video.phase_saving_video")
                              : t("video.all_done_hint"))}
                      </p>
                    </div>
                    {phase === "CLOSING" && onSkipClosing ? (
                      <button
                        type="button"
                        onClick={onSkipClosing}
                        className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/40 text-emerald-200 text-[0.65rem] font-bold transition-colors cursor-pointer"
                      >
                        <FastForward size={11} />
                        <span>{t("video.btn_skip_closing")}</span>
                      </button>
                    ) : (
                      <CheckCircle2
                        size={16}
                        className="text-emerald-400 shrink-0"
                      />
                    )}
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* End-early confirmation modal */}
          <AnimatePresence>
            {showEndConfirm && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto z-50 rounded-[1.75rem] xl:rounded-[2rem]"
              >
                <motion.div
                  initial={{ scale: 0.9, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.9, opacity: 0 }}
                  transition={{ type: "spring", stiffness: 300, damping: 25 }}
                  className="bg-[#1a1d23] border border-[#494454]/30 rounded-3xl p-6 max-w-sm w-full shadow-2xl my-auto"
                >
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-base sm:text-lg font-bold text-[#e1e2e7]">
                      {t("video.end_title")}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setShowEndConfirm(false)}
                      className="w-8 h-8 rounded-full bg-[#191c1f] flex items-center justify-center hover:bg-[#23242a] transition-colors cursor-pointer"
                    >
                      <X size={16} className="text-[#cbc3d7]" />
                    </button>
                  </div>
                  <p className="text-sm text-[#cbc3d7]/70 leading-relaxed mb-2">
                    <Trans
                      i18nKey="video.end_remaining"
                      values={{ count: remainingQuestions }}
                      components={{ strong: <strong /> }}
                      parent={null}
                    />
                  </p>
                  <p className="text-sm text-[#cbc3d7]/50 leading-relaxed mb-5">
                    {t("video.end_confirm")}
                  </p>
                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => setShowEndConfirm(false)}
                      className="flex-1 px-4 py-2.5 bg-[#191c1f] border border-[#494454]/20 text-[#cbc3d7] rounded-full text-xs font-bold hover:border-[#cebdff]/30 transition-all cursor-pointer"
                    >
                      {t("video.end_continue")}
                    </button>
                    <button
                      type="button"
                      onClick={confirmEndEarly}
                      className="flex-1 px-4 py-2.5 bg-red-500 text-white rounded-full text-xs font-bold hover:brightness-110 transition-all cursor-pointer"
                    >
                      {t("video.end_stop")}
                    </button>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      );
    },
  ),
);

VideoFeed.displayName = "VideoFeed";

export default VideoFeed;
