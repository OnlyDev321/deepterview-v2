import { AnimatePresence, motion } from "motion/react";
import { useTranslation } from "react-i18next";
import { EASE_OUT_EXPO } from "../../../lib/motion";
import type { SessionListProps } from "../../../types/types";

const SessionList = ({
  sessions,
  selectedSessionId,
  onSelectSession,
}: SessionListProps) => {
  const { t } = useTranslation();
  return (
    <div className="w-full xl:w-80 shrink-0 xl:sticky xl:top-24 xl:self-start flex flex-col gap-3 pb-6 xl:pb-2 xl:pr-4 border-b xl:border-b-0 xl:border-r border-[#494454]/10 max-h-72 xl:max-h-[calc(100vh-8rem)] overflow-y-auto overscroll-y-auto xl:overscroll-contain">
      <div className="px-2 mb-2">
        <h4 className="text-xs tracking-wide text-[#cbc3d7]/40 font-bold">
          {t("history.previous_session")}
        </h4>
      </div>

      <div className="relative flex flex-col gap-3">
        <AnimatePresence initial={false} mode="popLayout">
          {sessions.map((session) => (
            <motion.button
              key={session.id}
              type="button"
              layout="position"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{
                opacity: 0,
                scale: 0.96,
                transition: { duration: 0.18, ease: EASE_OUT_EXPO },
              }}
              transition={{
                duration: 0.2,
                ease: EASE_OUT_EXPO,
                layout: { duration: 0.24, ease: EASE_OUT_EXPO },
              }}
              aria-pressed={selectedSessionId === session.id}
              onClick={() => onSelectSession(session.id)}
              className={`w-full shrink-0 text-left p-4 sm:p-5 rounded-tl-2xl rounded-tr-3xl rounded-br-2xl rounded-bl-xl transition-colors duration-200 border cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cebdff] focus-visible:ring-offset-2 focus-visible:ring-offset-[#05070a] ${
                selectedSessionId === session.id
                  ? "bg-[#cebdff]/10 border-[#cebdff]/30 border-l-2 border-l-[#cebdff]/60"
                  : "bg-[#191c1f]/40 border-transparent hover:bg-[#191c1f] hover:border-[#494454]/20"
              }`}
            >
              <div className="flex flex-col gap-1">
                <span
                  className={`text-xs tracking-wide font-bold ${
                    selectedSessionId === session.id
                      ? "text-[#cebdff]"
                      : "text-[#cbc3d7]/40"
                  }`}
                >
                  {selectedSessionId === session.id ? t("history.selected") : t("history.archive")}
                </span>
                <h5 className="text-sm font-bold text-[#e1e2e7] leading-tight">
                  {session.company} @ {session.role}
                </h5>
                <div className="flex items-center gap-2 mt-2">
                  <span className="text-xs text-[#cbc3d7]/40">
                    {session.date}
                  </span>
                  <span className="w-1 h-1 rounded-full bg-[#494454]/30" />
                  <span className="text-xs text-[#cbc3d7]/40">
                    {session.duration}
                  </span>
                </div>
              </div>
            </motion.button>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default SessionList;
