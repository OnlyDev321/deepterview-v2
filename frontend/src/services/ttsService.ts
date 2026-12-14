import axios from "axios";
import api from "../lib/api";
import type { AnswerLanguage } from "../types";

export type TtsVoiceGender = "FEMALE" | "MALE";
export type TtsSpeedRate = 0.9 | 1 | 1.15;

export interface SynthesizeSpeechParams {
  text: string;
  language: AnswerLanguage;
  gender?: TtsVoiceGender;
  speakingRate?: number;
}

let cloudTtsUnavailableForSession = false;

export function isCloudTtsMarkedUnavailable(): boolean {
  return cloudTtsUnavailableForSession;
}

export function resetCloudTtsAvailability(): void {
  cloudTtsUnavailableForSession = false;
}

export const ttsService = {
  synthesizeSpeech: async (
    params: SynthesizeSpeechParams,
    signal?: AbortSignal,
  ): Promise<Blob | null> => {
    if (cloudTtsUnavailableForSession) {
      return null;
    }

    try {
      const response = await api.post<ArrayBuffer>(
        "/api/v1/tts/speak",
        {
          text: params.text,
          language: params.language,
          gender: params.gender ?? "FEMALE",
          speakingRate: params.speakingRate ?? 1.0,
        },
        {
          responseType: "arraybuffer",
          timeout: 15000,
          signal,
        },
      );

      if (!response.data || response.data.byteLength === 0) {
        return null;
      }

      const contentType =
        (response.headers["content-type"] as string | undefined) || "audio/mpeg";
      return new Blob([response.data], { type: contentType });
    } catch (err) {
      if (axios.isCancel(err)) {
        return null;
      }
      if (axios.isAxiosError(err)) {
        const status = err.response?.status;
        const fallbackHeader = err.response?.headers?.["x-tts-fallback"];
        // Permanently fall back for this session only when backend explicitly reports TTS is unconfigured
        if (status === 503 && fallbackHeader === "browser") {
          cloudTtsUnavailableForSession = true;
        }
      }
      return null;
    }
  },
};
