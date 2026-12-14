import type { AnswerLanguage } from "../../types";
import {
  isCloudTtsMarkedUnavailable,
  ttsService,
  type TtsSpeedRate,
  type TtsVoiceGender,
} from "../../services/ttsService";

export type { TtsVoiceGender, TtsSpeedRate };

export const TTS_LANG_MAP: Record<AnswerLanguage, string> = {
  KOREAN: "ko-KR",
  ENGLISH: "en-US",
  VIETNAMESE: "vi-VN",
};

export interface SpeakOptions {
  lang: AnswerLanguage;
  gender?: TtsVoiceGender;
  rate?: number;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (error: string) => void;
}

export interface PrefetchOptions {
  lang: AnswerLanguage;
  gender?: TtsVoiceGender;
  rate?: number;
}

export interface TtsProvider {
  readonly isSupported: boolean;
  prime(): void;
  prefetch?(text: string, options: PrefetchOptions): void;
  speak(text: string, options: SpeakOptions): void;
  cancel(): void;
  dispose?(): void;
}

const MAX_CHUNK_LENGTH = 180;
const MIN_WATCHDOG_MS = 9000;
const WATCHDOG_MS_PER_CHAR = 170;
const CLOUD_CACHE_MAX_ENTRIES = 16;

// 1-sample silent WAV data URI for reliable Safari/Chrome HTMLAudioElement autoplay unlock
const SILENT_WAV_DATA_URI =
  "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";

const HIGH_QUALITY_VOICE_PATTERNS = ["natural", "neural", "online"];
const ENHANCED_VOICE_PATTERNS = ["enhanced", "google", "siri"];
const FEMALE_VOICE_PATTERNS = [
  "linh",
  "yuna",
  "samantha",
  "aoede",
  "female",
  "woman",
  "hoaimy",
  "seoyeon",
  "victoria",
  "karen",
  "flo",
];
const MALE_VOICE_PATTERNS = [
  "namminh",
  "charon",
  "male",
  "man",
  "daniel",
  "alex",
  "reed",
  "eddy",
  "minsu",
];

export function normalizeSpeechText(text: string): string {
  return text
    .replace(/\r\n/g, "\n")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/[`*_~#]/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

function hasWebSpeechSupport(): boolean {
  return (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    typeof SpeechSynthesisUtterance !== "undefined"
  );
}

function scoreVoice(
  voice: SpeechSynthesisVoice,
  targetLocale: string,
  gender: TtsVoiceGender,
): number {
  const normalizedTarget = targetLocale.toLowerCase();
  const baseLang = normalizedTarget.split("-")[0];
  const normalizedVoiceLang = (voice.lang || "").toLowerCase().replace("_", "-");

  let score = -1;
  if (normalizedVoiceLang === normalizedTarget) {
    score = 100;
  } else if (
    normalizedVoiceLang === baseLang ||
    normalizedVoiceLang.startsWith(`${baseLang}-`)
  ) {
    score = 50;
  } else {
    return -1;
  }

  const lowerName = (voice.name || "").toLowerCase();
  for (const pattern of HIGH_QUALITY_VOICE_PATTERNS) {
    if (lowerName.includes(pattern)) {
      score += 40;
      break;
    }
  }
  for (const pattern of ENHANCED_VOICE_PATTERNS) {
    if (lowerName.includes(pattern)) {
      score += 25;
      break;
    }
  }

  const preferredPatterns =
    gender === "MALE" ? MALE_VOICE_PATTERNS : FEMALE_VOICE_PATTERNS;
  for (const pattern of preferredPatterns) {
    if (lowerName.includes(pattern)) {
      score += 20;
      break;
    }
  }

  if (voice.default) {
    score += 5;
  }

  return score;
}

function splitLongSegment(segment: string, maxLen: number): string[] {
  const trimmed = segment.trim();
  if (!trimmed) return [];
  if (trimmed.length <= maxLen) return [trimmed];

  const results: string[] = [];

  const clauseParts = trimmed
    .split(/(?<=[,;،、，；：])\s+/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (clauseParts.length > 1) {
    let buffer = "";
    for (const part of clauseParts) {
      if (part.length > maxLen) {
        if (buffer) {
          results.push(buffer);
          buffer = "";
        }
        results.push(...splitBySpacesOrHardLimit(part, maxLen));
        continue;
      }
      const candidate = buffer ? `${buffer} ${part}` : part;
      if (candidate.length <= maxLen) {
        buffer = candidate;
      } else {
        if (buffer) results.push(buffer);
        buffer = part;
      }
    }
    if (buffer) results.push(buffer);
    return results;
  }

  return splitBySpacesOrHardLimit(trimmed, maxLen);
}

function splitBySpacesOrHardLimit(text: string, maxLen: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length <= 1) {
    const hardChunks: string[] = [];
    for (let i = 0; i < text.length; i += maxLen) {
      hardChunks.push(text.slice(i, i + maxLen));
    }
    return hardChunks;
  }

  const chunks: string[] = [];
  let current = "";
  for (const word of words) {
    if (word.length > maxLen) {
      if (current) {
        chunks.push(current);
        current = "";
      }
      for (let i = 0; i < word.length; i += maxLen) {
        chunks.push(word.slice(i, i + maxLen));
      }
      continue;
    }
    const next = current ? `${current} ${word}` : word;
    if (next.length <= maxLen) {
      current = next;
    } else {
      if (current) chunks.push(current);
      current = word;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

function splitIntoSpeechChunks(text: string): string[] {
  const normalized = normalizeSpeechText(text);
  if (!normalized) return [];

  const sentences = normalized
    .split(/(?<=[.?!。！？])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  for (const sentence of sentences) {
    chunks.push(...splitLongSegment(sentence, MAX_CHUNK_LENGTH));
  }

  return chunks;
}

export class WebSpeechTtsProvider implements TtsProvider {
  readonly isSupported: boolean;

  private generationId = 0;
  private watchdogTimer: ReturnType<typeof setTimeout> | null = null;
  private voices: SpeechSynthesisVoice[] = [];
  private voiceCache = new Map<string, SpeechSynthesisVoice | null>();
  private activeUtterances = new Set<SpeechSynthesisUtterance>();
  private readonly handleVoicesChanged: () => void;

  constructor() {
    this.isSupported = hasWebSpeechSupport();
    this.handleVoicesChanged = () => {
      this.refreshVoices();
    };

    if (this.isSupported) {
      this.refreshVoices();
      try {
        window.speechSynthesis.addEventListener?.(
          "voiceschanged",
          this.handleVoicesChanged,
        );
      } catch {
        /* noop */
      }
    }
  }

  private refreshVoices(): void {
    if (!this.isSupported) return;
    try {
      const available = window.speechSynthesis.getVoices();
      if (available.length > 0) {
        this.voices = available;
        this.voiceCache.clear();
      }
    } catch {
      /* noop */
    }
  }

  private selectVoice(
    lang: AnswerLanguage,
    gender: TtsVoiceGender,
  ): SpeechSynthesisVoice | null {
    if (!this.isSupported) return null;
    if (this.voices.length === 0) {
      this.refreshVoices();
    }
    const cacheKey = `${lang}:${gender}`;
    if (this.voiceCache.has(cacheKey)) {
      return this.voiceCache.get(cacheKey) ?? null;
    }

    const targetLocale = TTS_LANG_MAP[lang];
    let bestVoice: SpeechSynthesisVoice | null = null;
    let bestScore = -1;

    for (const voice of this.voices) {
      const score = scoreVoice(voice, targetLocale, gender);
      if (score > bestScore) {
        bestScore = score;
        bestVoice = voice;
      }
    }

    if (this.voices.length > 0) {
      this.voiceCache.set(cacheKey, bestVoice);
    }
    return bestVoice;
  }

  private clearWatchdog(): void {
    if (this.watchdogTimer !== null) {
      clearTimeout(this.watchdogTimer);
      this.watchdogTimer = null;
    }
  }

  prime(): void {
    if (!this.isSupported) return;
    try {
      window.speechSynthesis.resume();
      this.refreshVoices();
    } catch {
      /* noop */
    }
  }

  cancel(): void {
    this.generationId += 1;
    this.clearWatchdog();
    this.activeUtterances.clear();
    if (!this.isSupported) return;
    try {
      if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
        window.speechSynthesis.cancel();
      }
    } catch {
      /* noop */
    }
  }

  dispose(): void {
    this.cancel();
    if (this.isSupported) {
      try {
        window.speechSynthesis.removeEventListener?.(
          "voiceschanged",
          this.handleVoicesChanged,
        );
      } catch {
        /* noop */
      }
    }
  }

  speak(text: string, options: SpeakOptions): void {
    this.generationId += 1;
    const activeGen = this.generationId;
    this.clearWatchdog();
    this.activeUtterances.clear();

    if (!this.isSupported) {
      options.onError?.("speech_synthesis_unsupported");
      queueMicrotask(() => {
        if (this.generationId === activeGen) {
          options.onEnd?.();
        }
      });
      return;
    }

    try {
      if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
        window.speechSynthesis.cancel();
      }
    } catch {
      /* noop */
    }

    const chunks = splitIntoSpeechChunks(text);
    if (chunks.length === 0) {
      queueMicrotask(() => {
        if (this.generationId === activeGen) {
          options.onEnd?.();
        }
      });
      return;
    }

    const locale = TTS_LANG_MAP[options.lang];
    const gender = options.gender ?? "FEMALE";
    const selectedVoice = this.selectVoice(options.lang, gender);
    const rate =
      typeof options.rate === "number" && Number.isFinite(options.rate)
        ? Math.min(2, Math.max(0.5, options.rate))
        : 1;

    let started = false;
    let finished = false;

    const finish = () => {
      if (finished || this.generationId !== activeGen) return;
      finished = true;
      this.clearWatchdog();
      this.activeUtterances.clear();
      options.onEnd?.();
    };

    const speakChunk = (index: number) => {
      if (this.generationId !== activeGen || finished) return;
      if (index >= chunks.length) {
        finish();
        return;
      }

      const chunk = chunks[index];
      const utterance = new SpeechSynthesisUtterance(chunk);
      utterance.lang = locale;
      utterance.rate = rate;
      if (selectedVoice) {
        utterance.voice = selectedVoice;
      }

      this.activeUtterances.add(utterance);
      let chunkSettled = false;

      const advance = () => {
        if (chunkSettled || this.generationId !== activeGen || finished) return;
        chunkSettled = true;
        this.activeUtterances.delete(utterance);
        this.clearWatchdog();
        speakChunk(index + 1);
      };

      utterance.onstart = () => {
        if (this.generationId !== activeGen || finished) return;
        if (!started) {
          started = true;
          options.onStart?.();
        }
      };

      utterance.onend = () => {
        advance();
      };

      utterance.onerror = (event) => {
        if (chunkSettled || this.generationId !== activeGen || finished) return;
        chunkSettled = true;
        this.activeUtterances.delete(utterance);
        this.clearWatchdog();
        options.onError?.(event.error || "speech_synthesis_error");
        finish();
      };

      const watchdogMs = Math.max(
        MIN_WATCHDOG_MS,
        chunk.length * WATCHDOG_MS_PER_CHAR,
      );
      this.clearWatchdog();
      this.watchdogTimer = setTimeout(() => {
        if (chunkSettled || this.generationId !== activeGen || finished) return;
        chunkSettled = true;
        this.activeUtterances.delete(utterance);
        this.clearWatchdog();
        try {
          window.speechSynthesis.cancel();
        } catch {
          /* noop */
        }
        speakChunk(index + 1);
      }, watchdogMs);

      try {
        window.speechSynthesis.resume();
        window.speechSynthesis.speak(utterance);
      } catch (err) {
        if (chunkSettled || this.generationId !== activeGen || finished) return;
        chunkSettled = true;
        this.activeUtterances.delete(utterance);
        this.clearWatchdog();
        options.onError?.(
          err instanceof Error ? err.message : "speech_synthesis_failed",
        );
        finish();
      }
    };

    speakChunk(0);
  }
}

function buildCloudCacheKey(
  normalizedText: string,
  lang: AnswerLanguage,
  gender: TtsVoiceGender,
  rate: number,
): string {
  return `${lang}|${gender}|${rate.toFixed(2)}|${normalizedText}`;
}

/**
 * Google Cloud TTS (Chirp 3: HD / Neural2 via Spring Boot `/api/v1/tts/speak`)
 * with LRU object-URL cache, silent prefetching, and automatic fallback to WebSpeechTtsProvider.
 */
export class CloudTtsProvider implements TtsProvider {
  readonly isSupported: boolean;

  private readonly fallback = new WebSpeechTtsProvider();
  private readonly audio: HTMLAudioElement | null;
  private readonly urlCache = new Map<string, string>();
  private readonly inflight = new Map<string, Promise<string | null>>();
  private generationId = 0;
  private activeAbortController: AbortController | null = null;
  private watchdogTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    const canPlayAudio =
      typeof window !== "undefined" && typeof Audio !== "undefined";
    this.audio = canPlayAudio ? new Audio() : null;
    if (this.audio) {
      this.audio.preload = "auto";
    }
    this.isSupported = canPlayAudio || this.fallback.isSupported;
  }

  private clearWatchdog(): void {
    if (this.watchdogTimer !== null) {
      clearTimeout(this.watchdogTimer);
      this.watchdogTimer = null;
    }
  }

  private storeCachedUrl(key: string, objectUrl: string): void {
    const existing = this.urlCache.get(key);
    if (existing && existing !== objectUrl) {
      URL.revokeObjectURL(existing);
      this.urlCache.delete(key);
    }
    this.urlCache.set(key, objectUrl);

    while (this.urlCache.size > CLOUD_CACHE_MAX_ENTRIES) {
      const oldestKey = this.urlCache.keys().next().value;
      if (oldestKey === undefined) break;
      const oldestUrl = this.urlCache.get(oldestKey);
      this.urlCache.delete(oldestKey);
      if (oldestUrl) {
        URL.revokeObjectURL(oldestUrl);
      }
    }
  }

  private fetchOrGetAudioUrl(
    normalizedText: string,
    lang: AnswerLanguage,
    gender: TtsVoiceGender,
    rate: number,
  ): Promise<string | null> {
    if (!this.audio || isCloudTtsMarkedUnavailable()) {
      return Promise.resolve(null);
    }

    const key = buildCloudCacheKey(normalizedText, lang, gender, rate);
    const cached = this.urlCache.get(key);
    if (cached) {
      // Refresh LRU position
      this.urlCache.delete(key);
      this.urlCache.set(key, cached);
      return Promise.resolve(cached);
    }

    const existingPromise = this.inflight.get(key);
    if (existingPromise) {
      return existingPromise;
    }

    const promise = (async (): Promise<string | null> => {
      const blob = await ttsService.synthesizeSpeech({
        text: normalizedText.slice(0, 1000),
        language: lang,
        gender,
        speakingRate: rate,
      });
      if (!blob) return null;
      const objectUrl = URL.createObjectURL(blob);
      this.storeCachedUrl(key, objectUrl);
      return objectUrl;
    })().finally(() => {
      this.inflight.delete(key);
    });

    this.inflight.set(key, promise);
    return promise;
  }

  prime(): void {
    this.fallback.prime();
    if (!this.audio) return;
    try {
      if (this.audio.paused && !this.audio.src) {
        this.audio.src = SILENT_WAV_DATA_URI;
        this.audio.volume = 0;
        const playPromise = this.audio.play();
        if (playPromise && typeof playPromise.then === "function") {
          void playPromise
            .then(() => {
              this.audio?.pause();
              if (this.audio) {
                this.audio.volume = 1;
                this.audio.removeAttribute("src");
              }
            })
            .catch(() => {
              if (this.audio) {
                this.audio.volume = 1;
              }
            });
        }
      }
    } catch {
      /* noop */
    }
  }

  prefetch(text: string, options: PrefetchOptions): void {
    const normalized = normalizeSpeechText(text);
    if (!normalized || isCloudTtsMarkedUnavailable()) return;
    const gender = options.gender ?? "FEMALE";
    const rate =
      typeof options.rate === "number" && Number.isFinite(options.rate)
        ? Math.min(1.35, Math.max(0.75, options.rate))
        : 1.0;
    void this.fetchOrGetAudioUrl(normalized, options.lang, gender, rate);
  }

  cancel(): void {
    this.generationId += 1;
    this.clearWatchdog();
    this.activeAbortController?.abort();
    this.activeAbortController = null;
    this.fallback.cancel();

    if (this.audio) {
      try {
        this.audio.onplay = null;
        this.audio.onended = null;
        this.audio.onerror = null;
        this.audio.pause();
        this.audio.currentTime = 0;
      } catch {
        /* noop */
      }
    }
  }

  dispose(): void {
    this.cancel();
    this.fallback.dispose();
    for (const url of this.urlCache.values()) {
      URL.revokeObjectURL(url);
    }
    this.urlCache.clear();
  }

  speak(text: string, options: SpeakOptions): void {
    this.cancel();
    const activeGen = this.generationId;
    const normalized = normalizeSpeechText(text);

    if (!normalized) {
      queueMicrotask(() => {
        if (this.generationId === activeGen) {
          options.onEnd?.();
        }
      });
      return;
    }

    const gender = options.gender ?? "FEMALE";
    const rate =
      typeof options.rate === "number" && Number.isFinite(options.rate)
        ? Math.min(1.35, Math.max(0.75, options.rate))
        : 1.0;

    if (!this.audio || isCloudTtsMarkedUnavailable()) {
      this.fallback.speak(normalized, { ...options, gender, rate });
      return;
    }

    void (async () => {
      const audioUrl = await this.fetchOrGetAudioUrl(
        normalized,
        options.lang,
        gender,
        rate,
      );

      if (this.generationId !== activeGen) return;

      if (!audioUrl || !this.audio) {
        this.fallback.speak(normalized, { ...options, gender, rate });
        return;
      }

      const audioEl = this.audio;
      let settled = false;

      const finish = (useFallback = false) => {
        if (settled || this.generationId !== activeGen) return;
        settled = true;
        this.clearWatchdog();
        audioEl.onplay = null;
        audioEl.onended = null;
        audioEl.onerror = null;
        if (useFallback) {
          this.fallback.speak(normalized, { ...options, gender, rate });
        } else {
          options.onEnd?.();
        }
      };

      audioEl.onplay = () => {
        if (this.generationId === activeGen && !settled) {
          options.onStart?.();
        }
      };

      audioEl.onended = () => {
        finish(false);
      };

      audioEl.onerror = () => {
        finish(true);
      };

      // Generous watchdog: never interrupts normal speech, only unlocks if browser stalls completely
      const watchdogMs = Math.max(15000, normalized.length * 220);
      this.clearWatchdog();
      this.watchdogTimer = setTimeout(() => {
        try {
          audioEl.pause();
        } catch {
          /* noop */
        }
        finish(false);
      }, watchdogMs);

      try {
        audioEl.volume = 1;
        audioEl.src = audioUrl;
        audioEl.currentTime = 0;
        const playPromise = audioEl.play();
        if (playPromise && typeof playPromise.catch === "function") {
          playPromise.catch(() => {
            finish(true);
          });
        }
      } catch {
        finish(true);
      }
    })();
  }
}

export function createDefaultTtsProvider(): TtsProvider {
  return new CloudTtsProvider();
}
