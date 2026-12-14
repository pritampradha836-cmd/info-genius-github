/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { GeneratedImage, Language } from '../types';

export interface NarrationSegment {
  id: string;
  kind: 'summary' | 'fact';
  label: string;
  text: string;
  spokenText: string;
}

export const LANGUAGE_LOCALE_MAP: Record<Language, string> = {
  English: 'en',
  Spanish: 'es',
  French: 'fr',
  German: 'de',
  Mandarin: 'zh',
  Japanese: 'ja',
  Hindi: 'hi',
  Arabic: 'ar',
  Portuguese: 'pt',
  Russian: 'ru',
};

export const PLAYBACK_RATES = [0.75, 1, 1.25, 1.5, 1.75] as const;

export const isSpeechSynthesisSupported = (): boolean => {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance !== 'undefined'
  );
};

export const getTargetLocalePrefix = (language?: Language): string => {
  if (!language) return 'en';
  return LANGUAGE_LOCALE_MAP[language] || 'en';
};

const scoreVoice = (voice: SpeechSynthesisVoice, targetPrefix: string): number => {
  const lang = voice.lang.toLowerCase();
  const name = voice.name.toLowerCase();
  let score = 0;

  if (lang === targetPrefix || lang.startsWith(`${targetPrefix}-`) || lang.startsWith(`${targetPrefix}_`)) {
    score += 100;
  }

  // Prefer US/GB standard variants slightly for English if unspecified
  if (targetPrefix === 'en' && (lang === 'en-us' || lang === 'en-gb')) {
    score += 10;
  }

  // Prefer natural/neural/Google/Apple enhanced voices
  if (name.includes('natural') || name.includes('neural') || name.includes('google') || name.includes('enhanced')) {
    score += 20;
  }

  if (voice.localService) {
    score += 5;
  }

  if (voice.default) {
    score += 3;
  }

  return score;
};

export const sortVoicesForLanguage = (
  voices: SpeechSynthesisVoice[],
  language?: Language
): SpeechSynthesisVoice[] => {
  const prefix = getTargetLocalePrefix(language);
  return [...voices].sort((a, b) => {
    const scoreDiff = scoreVoice(b, prefix) - scoreVoice(a, prefix);
    if (scoreDiff !== 0) return scoreDiff;
    return a.name.localeCompare(b.name);
  });
};

export const selectPreferredVoice = (
  voices: SpeechSynthesisVoice[],
  language?: Language
): SpeechSynthesisVoice | null => {
  if (!voices.length) return null;
  const sorted = sortVoicesForLanguage(voices, language);
  return sorted[0] || null;
};

export const buildNarrationSegments = (image: GeneratedImage): NarrationSegment[] => {
  const segments: NarrationSegment[] = [];
  const topicTitle = (image.topic || image.prompt || 'this infographic').trim();
  const facts = (image.facts || []).filter((fact) => fact.trim().length > 0);
  const summary =
    image.summary?.trim() ||
    (facts.length > 0
      ? `Overview of ${topicTitle}. ${facts[0]}`
      : `Visual summary of ${topicTitle}.`);

  segments.push({
    id: `${image.id}-summary`,
    kind: 'summary',
    label: 'Summary',
    text: summary,
    spokenText: summary,
  });

  facts.forEach((fact, idx) => {
    segments.push({
      id: `${image.id}-fact-${idx}`,
      kind: 'fact',
      label: `Fact ${idx + 1}`,
      text: fact,
      spokenText: fact,
    });
  });

  return segments;
};

let sharedAudioContext: AudioContext | null = null;

const getAudioContext = (): AudioContext | null => {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioContext) {
    sharedAudioContext = new AudioCtx();
  }
  return sharedAudioContext;
};

/**
 * Plays a subtle, non-intrusive chime via the browser Web Audio API
 * when narration starts or completes.
 */
export const playNarrationCue = (type: 'start' | 'complete', volume = 1): void => {
  if (volume <= 0) return;

  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const notes = type === 'start' ? [523.25, 659.25] : [659.25, 783.99];
    const peakGain = Math.min(0.06, 0.05 * volume);

    notes.forEach((freq, index) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const startTime = now + index * 0.085;
      const duration = 0.16;

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, startTime);

      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.exponentialRampToValueAtTime(peakGain, startTime + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(startTime);
      osc.stop(startTime + duration + 0.01);
    });
  } catch {
    // Gracefully ignore Web Audio API restrictions
  }
};
