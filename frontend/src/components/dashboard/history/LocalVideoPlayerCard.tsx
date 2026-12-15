import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "motion/react";
import { useTranslation } from "react-i18next";
import {
  Download,
  Film,
  HardDrive,
  Info,
  Loader2,
  Trash2,
} from "lucide-react";
import { EASE_OUT_EXPO } from "../../../lib/motion";
import {
  fixWebmSeekable,
  hasWebmSeekMetadata,
} from "../../../lib/fixWebmSeekable";
import {
  CURRENT_SEEK_METADATA_VERSION,
  deleteSessionVideo,
  downloadLocalVideo,
  formatBytes,
  formatVideoTimestamp,
  getLocalVideoUsage,
  getSessionVideo,
  saveSessionVideo,
  type LocalInterviewVideoRecord,
  type LocalStorageUsage,
} from "../../../lib/localVideoStore";

export interface LocalVideoPlayerCardProps {
  sessionId: number;
  userId?: number;
}

interface LoadedVideoState {
  sessionId: number;
  record: LocalInterviewVideoRecord;
  videoUrl: string;
  usage: LocalStorageUsage | null;
}

interface PlaybackTimeState {
  sessionId: number;
  time: number;
}

export const LocalVideoPlayerCard = ({
  sessionId,
  userId,
}: LocalVideoPlayerCardProps) => {
  const { t } = useTranslation();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const activeUrlRef = useRef<string | null>(null);
  const isProbingDurationRef = useRef(false);
  const probeCleanupRef = useRef<(() => void) | null>(null);
  const pendingSeekCleanupRef = useRef<(() => void) | null>(null);

  const [loadedState, setLoadedState] = useState<LoadedVideoState | null>(null);
  const [repairingForSession, setRepairingForSession] = useState<number | null>(
    null,
  );
  const [playbackTime, setPlaybackTime] = useState<PlaybackTimeState>({
    sessionId,
    time: 0,
  });
  const [confirmDeleteForSession, setConfirmDeleteForSession] = useState<
    number | null
  >(null);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let createdUrl: string | null = null;

    async function loadLocalVideo() {
      try {
        const [record, usage] = await Promise.all([
          getSessionVideo(sessionId, userId),
          getLocalVideoUsage(userId),
        ]);
        if (cancelled) return;

        if (!record) {
          setRepairingForSession((prev) => (prev === sessionId ? null : prev));
          setLoadedState((prev) =>
            prev?.sessionId === sessionId ? null : prev,
          );
          return;
        }

        let effectiveRecord = record;
        let effectiveUsage = usage;

        const isWebm = record.mimeType.toLowerCase().includes("webm");
        const needsVersionUpgrade =
          (record.seekMetadataVersion ?? 0) < CURRENT_SEEK_METADATA_VERSION;

        if (isWebm && needsVersionUpgrade) {
          if (cancelled) return;
          setRepairingForSession(sessionId);
          try {
            const repairedBlob = await fixWebmSeekable(
              record.blob,
              Math.max(1000, record.durationSec * 1000),
              { forceRebuild: true },
            );
            const isRepairedValid = await hasWebmSeekMetadata(repairedBlob);
            if (!cancelled && (repairedBlob !== record.blob || isRepairedValid)) {
              const repairedRecord: LocalInterviewVideoRecord = {
                ...record,
                blob: repairedBlob,
                sizeBytes: repairedBlob.size,
                ...(isRepairedValid
                  ? { seekMetadataVersion: CURRENT_SEEK_METADATA_VERSION }
                  : {}),
              };
              effectiveRecord = repairedRecord;
              if (effectiveUsage) {
                const sizeDelta = repairedRecord.sizeBytes - record.sizeBytes;
                effectiveUsage = {
                  ...effectiveUsage,
                  totalBytes: Math.max(0, effectiveUsage.totalBytes + sizeDelta),
                };
              }
              void saveSessionVideo(repairedRecord);
            }
          } finally {
            if (!cancelled) {
              setRepairingForSession((prev) =>
                prev === sessionId ? null : prev,
              );
            }
          }
        }

        if (cancelled) return;

        createdUrl = URL.createObjectURL(effectiveRecord.blob);
        activeUrlRef.current = createdUrl;
        setLoadedState({
          sessionId,
          record: effectiveRecord,
          videoUrl: createdUrl,
          usage: effectiveUsage,
        });
        setPlaybackTime({ sessionId, time: 0 });
        setConfirmDeleteForSession(null);
      } catch {
        if (!cancelled) {
          setRepairingForSession((prev) => (prev === sessionId ? null : prev));
          setLoadedState((prev) =>
            prev?.sessionId === sessionId ? null : prev,
          );
        }
      }
    }

    void loadLocalVideo();

    return () => {
      cancelled = true;
      probeCleanupRef.current?.();
      probeCleanupRef.current = null;
      isProbingDurationRef.current = false;
      pendingSeekCleanupRef.current?.();
      pendingSeekCleanupRef.current = null;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
        if (activeUrlRef.current === createdUrl) {
          activeUrlRef.current = null;
        }
        createdUrl = null;
      }
    };
  }, [sessionId, userId]);

  const activeVideo =
    loadedState && loadedState.sessionId === sessionId ? loadedState : null;
  const isRepairing = repairingForSession === sessionId;
  const currentTime =
    playbackTime.sessionId === sessionId ? playbackTime.time : 0;
  const isConfirmingDelete = confirmDeleteForSession === sessionId;

  const sortedChapters = useMemo(() => {
    if (!activeVideo) return [];
    return [...activeVideo.record.chapters].sort(
      (a, b) => a.startOffsetSec - b.startOffsetSec || a.orderNum - b.orderNum,
    );
  }, [activeVideo]);

  const activeChapterQuestionId = useMemo(() => {
    if (sortedChapters.length === 0) return null;
    let matched = sortedChapters[0];
    for (const chapter of sortedChapters) {
      if (chapter.startOffsetSec <= currentTime + 0.25) {
        matched = chapter;
      } else {
        break;
      }
    }
    return matched.questionId;
  }, [sortedChapters, currentTime]);

  if (!activeVideo) {
    if (!isRepairing) {
      return null;
    }
    return (
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
        className="mt-6 xl:ml-6 xl:mr-2 bg-[#171a1d] rounded-2xl sm:rounded-tr-3xl sm:rounded-bl-3xl sm:rounded-tl-xl sm:rounded-br-xl p-5 sm:p-7 border-y border-white/5"
      >
        <div className="flex flex-wrap items-center gap-3">
          <div className="size-11 rounded-2xl bg-[#cebdff]/10 border border-[#cebdff]/20 flex items-center justify-center shrink-0">
            <Film size={18} className="text-[#cebdff]" />
          </div>
          <h4 className="text-base sm:text-lg font-black tracking-tight text-[#e1e2e7]">
            {t("history.local_video_title")}
          </h4>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#cebdff]/10 border border-[#cebdff]/25 text-xs font-bold text-[#cebdff] tracking-wide">
            <Loader2 size={11} className="shrink-0 animate-spin" />
            <span>{t("history.local_video_repairing")}</span>
          </span>
        </div>
      </motion.section>
    );
  }

  const { record, videoUrl, usage } = activeVideo;

  const handleLoadedMetadata = () => {
    const video = videoRef.current;
    if (!video) return;
    if (
      (video.duration === Infinity || !Number.isFinite(video.duration)) &&
      !isProbingDurationRef.current
    ) {
      probeCleanupRef.current?.();
      isProbingDurationRef.current = true;

      let detachProbe = () => {};
      const handleProbeTimeUpdate = () => {
        detachProbe();
        if (videoRef.current === video) {
          video.currentTime = 0;
          setPlaybackTime({ sessionId, time: 0 });
        }
      };

      detachProbe = () => {
        video.removeEventListener("timeupdate", handleProbeTimeUpdate);
        isProbingDurationRef.current = false;
        if (probeCleanupRef.current === detachProbe) {
          probeCleanupRef.current = null;
        }
      };

      probeCleanupRef.current = detachProbe;
      video.addEventListener("timeupdate", handleProbeTimeUpdate, {
        once: true,
      });

      try {
        video.currentTime = 1e101;
      } catch {
        detachProbe();
      }
    }
  };

  const handleTimeUpdate = () => {
    const video = videoRef.current;
    if (!video || isProbingDurationRef.current) return;
    setPlaybackTime({ sessionId, time: video.currentTime });
  };

  const handleSeekChapter = (offsetSec: number) => {
    const video = videoRef.current;
    if (!video) return;
    probeCleanupRef.current?.();
    pendingSeekCleanupRef.current?.();

    const applySeek = () => {
      const targetTime = Math.max(
        0,
        Math.min(
          offsetSec,
          Number.isFinite(video.duration)
            ? Math.max(0, video.duration - 0.1)
            : offsetSec,
        ),
      );
      video.currentTime = targetTime;
      setPlaybackTime({ sessionId, time: targetTime });
    };

    if (video.readyState < 1) {
      const onMeta = () => {
        pendingSeekCleanupRef.current = null;
        if (videoRef.current === video) {
          applySeek();
        }
      };
      pendingSeekCleanupRef.current = () => {
        video.removeEventListener("loadedmetadata", onMeta);
        pendingSeekCleanupRef.current = null;
      };
      video.addEventListener("loadedmetadata", onMeta, { once: true });
    } else {
      applySeek();
    }
    const playPromise = video.play();
    if (playPromise && typeof playPromise.catch === "function") {
      void playPromise.catch(() => {
        /* ignore playback interruption */
      });
    }
  };

  const handleDownload = () => {
    downloadLocalVideo(record);
  };

  const handleConfirmDelete = async () => {
    if (isDeleting) return;
    setIsDeleting(true);
    try {
      await deleteSessionVideo(sessionId);
      if (activeUrlRef.current === videoUrl) {
        activeUrlRef.current = null;
      }
      URL.revokeObjectURL(videoUrl);
      setLoadedState(null);
      setConfirmDeleteForSession(null);
      setPlaybackTime({ sessionId, time: 0 });
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
      className="mt-6 xl:ml-6 xl:mr-2 bg-[#171a1d] rounded-2xl sm:rounded-tr-3xl sm:rounded-bl-3xl sm:rounded-tl-xl sm:rounded-br-xl p-5 sm:p-7 border-y border-white/5 space-y-5"
    >
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-4 min-w-0">
          <div className="size-11 rounded-2xl bg-[#cebdff]/10 border border-[#cebdff]/20 flex items-center justify-center shrink-0">
            <Film size={18} className="text-[#cebdff]" />
          </div>
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-base sm:text-lg font-black tracking-tight text-[#e1e2e7]">
                {t("history.local_video_title")}
              </h4>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#7bd0ff]/10 border border-[#7bd0ff]/20 text-xs font-bold text-[#7bd0ff] tracking-wide">
                <HardDrive size={11} className="shrink-0" />
                <span>
                  {t("history.local_video_badge")} ·{" "}
                  {formatBytes(record.sizeBytes)}
                </span>
              </span>
              {isRepairing && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#cebdff]/10 border border-[#cebdff]/25 text-xs font-bold text-[#cebdff] tracking-wide">
                  <Loader2 size={11} className="shrink-0 animate-spin" />
                  <span>{t("history.local_video_repairing")}</span>
                </span>
              )}
            </div>

            {usage && (
              <p className="text-xs text-[#cbc3d7]/65">
                {t("history.local_video_usage", {
                  used: formatBytes(usage.totalBytes),
                  limit: formatBytes(usage.maxBytes),
                  count: usage.count,
                  max: usage.maxCount,
                })}
              </p>
            )}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center justify-center gap-2 px-4 h-9 rounded-xl bg-[#cebdff]/10 hover:bg-[#cebdff]/20 border border-[#cebdff]/25 hover:border-[#cebdff]/45 text-[#cebdff] text-sm font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff]"
          >
            <Download size={13} />
            <span>{t("history.local_video_download")}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setConfirmDeleteForSession((prev) =>
                prev === sessionId ? null : sessionId,
              )
            }
            className="inline-flex items-center justify-center gap-2 px-4 h-9 rounded-xl bg-red-500/5 hover:bg-red-500/15 border border-red-500/15 hover:border-red-500/35 text-red-300 hover:text-red-200 text-sm font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300"
          >
            <Trash2 size={13} />
            <span>{t("history.local_video_delete")}</span>
          </button>
        </div>
      </div>

      {/* Inline Delete Confirmation Bar */}
      {isConfirmingDelete && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl bg-red-500/10 border border-red-500/25 px-4 py-3">
          <p className="text-xs text-red-200/90 leading-relaxed">
            {t("history.local_video_delete_confirm")}
          </p>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isDeleting}
              onClick={() => {
                void handleConfirmDelete();
              }}
              className="px-3.5 py-1.5 rounded-xl bg-red-500/80 hover:bg-red-500 text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              {t("history.local_video_delete_yes")}
            </button>
            <button
              type="button"
              disabled={isDeleting}
              onClick={() => setConfirmDeleteForSession(null)}
              className="px-3.5 py-1.5 rounded-xl bg-[#111417] hover:bg-white/10 border border-[#494454]/30 text-[#cbc3d7] text-sm font-medium transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff]"
            >
              {t("history.local_video_delete_cancel")}
            </button>
          </div>
        </div>
      )}

      {/* Video Player */}
      <video
        ref={videoRef}
        src={videoUrl}
        controls
        playsInline
        preload="metadata"
        onLoadedMetadata={handleLoadedMetadata}
        onTimeUpdate={handleTimeUpdate}
        className="w-full aspect-video max-h-[420px] rounded-2xl bg-black object-contain border border-white/10"
      />

      {/* Question Chapters */}
      {sortedChapters.length > 0 && (
        <div className="space-y-2.5">
          <p className="text-xs font-black tracking-wide text-[#cbc3d7]/60">
            {t("history.local_video_chapters")}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {sortedChapters.map((ch) => {
              const isActive = ch.questionId === activeChapterQuestionId;
              return (
                <button
                  key={`${ch.questionId}-${ch.orderNum}`}
                  type="button"
                  title={ch.questionText}
                  aria-pressed={isActive}
                  onClick={() => handleSeekChapter(ch.startOffsetSec)}
                  className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl border text-sm font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff] ${
                    isActive
                      ? "bg-[#cebdff]/20 border-[#cebdff]/50 text-[#e1e2e7] shadow-sm shadow-[#cebdff]/15"
                      : "bg-[#111417] border-[#494454]/25 text-[#cbc3d7]/80 hover:border-[#7bd0ff]/40 hover:text-[#e1e2e7]"
                  }`}
                >
                  <span className={isActive ? "text-[#cebdff]" : "text-[#7bd0ff]"}>
                    {t("history.local_video_chapter_label", {
                      num: ch.orderNum,
                    })}
                  </span>
                  <span className="font-mono text-xs text-[#cbc3d7]/70 tabular-nums">
                    {formatVideoTimestamp(ch.startOffsetSec)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Local Storage Notice */}
      <div className="flex items-start gap-2 pt-1 border-t border-white/5 text-xs text-[#cbc3d7]/55">
        <Info size={13} className="text-[#7bd0ff]/75 shrink-0 mt-0.5" />
        <p className="leading-relaxed">{t("history.local_video_notice")}</p>
      </div>
    </motion.section>
  );
};

export default LocalVideoPlayerCard;
