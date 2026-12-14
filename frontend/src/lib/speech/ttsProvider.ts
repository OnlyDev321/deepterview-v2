import type { AnswerLanguage } from "../../types";

export const TTS_LANG_MAP: Record<AnswerLanguage, string> = {
  KOREAN: "ko-KR",
  ENGLISH: "en-US",
  VIETNAMESE: "vi-VN",
};

export interface SpeakOptions {
  lang: AnswerLanguage;
  rate?: number;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (error: string) => void;
}

export interface TtsProvider {
  readonly isSupported: boolean;
  prime(): void;
  speak(text: string, options: SpeakOptions): void;
  cancel(): void;
}

const MAX_CHUNK_LENGTH = 180;
const MIN_WATCHDOG_MS = 9000;
const WATCHDOG_MS_PER_CHAR = 170;

const HIGH_QUALITY_VOICE_PATTERNS = [
  "natural",
  "neural",
  "online",
];

const ENHANCED_VOICE_PATTERNS = [
  "enhanced",
  "google",
  "siri",
];

const NAMED_PREMIUM_VOICE_PATTERNS = [
  "linh",
  "yuna",
  "samantha",
];

function hasWebSpeechSupport(): boolean {
  return (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    typeof SpeechSynthesisUtterance !== "undefined"
  );
}

function scoreVoice(voice: SpeechSynthesisVoice, targetLocale: string): number {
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
  for (const pattern of NAMED_PREMIUM_VOICE_PATTERNS) {
    if (lowerName.includes(pattern)) {
      score += 15;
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

  // First try splitting along clause punctuation (commas, semicolons, colons)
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
  const normalized = text.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];

  const paragraphs = normalized
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  for (const paragraph of paragraphs) {
    const sentences = paragraph
      .split(/(?<=[.?!。！？\n])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);

    for (const sentence of sentences) {
      chunks.push(...splitLongSegment(sentence, MAX_CHUNK_LENGTH));
    }
  }

  return chunks;
}

export class WebSpeechTtsProvider implements TtsProvider {
  readonly isSupported: boolean;

  private generationId = 0;
  private watchdogTimer: ReturnType<typeof setTimeout> | null = null;
  private voices: SpeechSynthesisVoice[] = [];
  private voiceCache = new Map<AnswerLanguage, SpeechSynthesisVoice | null>();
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

  private selectVoice(lang: AnswerLanguage): SpeechSynthesisVoice | null {
    if (!this.isSupported) return null;
    if (this.voices.length === 0) {
      this.refreshVoices();
    }
    if (this.voiceCache.has(lang)) {
      return this.voiceCache.get(lang) ?? null;
    }

    const targetLocale = TTS_LANG_MAP[lang];
    let bestVoice: SpeechSynthesisVoice | null = null;
    let bestScore = -1;

    for (const voice of this.voices) {
      const score = scoreVoice(voice, targetLocale);
      if (score > bestScore) {
        bestScore = score;
        bestVoice = voice;
      }
    }

    if (this.voices.length > 0) {
      this.voiceCache.set(lang, bestVoice);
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
    const selectedVoice = this.selectVoice(options.lang);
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

export function createDefaultTtsProvider(): TtsProvider {
  return new WebSpeechTtsProvider();
}
