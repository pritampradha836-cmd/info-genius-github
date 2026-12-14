/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { GeneratedImage } from '../types';
import {
  buildNarrationSegments,
  getTargetLocalePrefix,
  isSpeechSynthesisSupported,
  PLAYBACK_RATES,
  playNarrationCue,
  selectPreferredVoice,
  sortVoicesForLanguage,
} from '../utils/speechNarration';
import {
  Volume2,
  VolumeX,
  Play,
  Pause,
  Square,
  SkipBack,
  SkipForward,
  Sparkles,
  CheckCircle2,
  Headphones,
  AlertCircle,
  Gauge,
} from 'lucide-react';

interface NarrationPanelProps {
  image: GeneratedImage;
}

type PlaybackState = 'idle' | 'playing' | 'paused';

const NarrationPanel: React.FC<NarrationPanelProps> = ({ image }) => {
  const isSupported = useMemo(() => isSpeechSynthesisSupported(), []);
  const segments = useMemo(() => buildNarrationSegments(image), [image]);

  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceURI, setSelectedVoiceURI] = useState<string>('');
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [volume, setVolume] = useState<number>(1);
  const [isMuted, setIsMuted] = useState<boolean>(false);

  const [playbackState, setPlaybackState] = useState<PlaybackState>('idle');
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [segmentCharRatio, setSegmentCharRatio] = useState<number>(0);
  const [wordPulse, setWordPulse] = useState<number>(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const sessionIdRef = useRef<number>(0);
  const keepAliveRef = useRef<number | null>(null);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  const sortedVoices = useMemo(
    () => sortVoicesForLanguage(voices, image.language),
    [voices, image.language]
  );

  const activeVoice = useMemo(() => {
    if (!sortedVoices.length) return null;
    if (selectedVoiceURI) {
      const matched = sortedVoices.find((v) => v.voiceURI === selectedVoiceURI);
      if (matched) return matched;
    }
    return selectPreferredVoice(sortedVoices, image.language);
  }, [sortedVoices, selectedVoiceURI, image.language]);

  const clearKeepAlive = useCallback(() => {
    if (keepAliveRef.current !== null) {
      window.clearInterval(keepAliveRef.current);
      keepAliveRef.current = null;
    }
  }, []);

  const stopNarration = useCallback(
    (resetIndex = true) => {
      sessionIdRef.current += 1;
      clearKeepAlive();
      utteranceRef.current = null;
      if (isSupported) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore browser cancel errors
        }
      }
      setPlaybackState('idle');
      setSegmentCharRatio(0);
      if (resetIndex) {
        setActiveIndex(0);
      }
    },
    [clearKeepAlive, isSupported]
  );

  // Load available browser speech synthesis voices
  useEffect(() => {
    if (!isSupported) return;

    const loadVoices = () => {
      const available = window.speechSynthesis.getVoices();
      if (available.length > 0) {
        setVoices(available);
      }
    };

    loadVoices();
    window.speechSynthesis.addEventListener('voiceschanged', loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', loadVoices);
    };
  }, [isSupported]);

  // Auto-select the best matching voice whenever language or voices update
  useEffect(() => {
    if (!sortedVoices.length) return;
    const preferred = selectPreferredVoice(sortedVoices, image.language);
    if (preferred) {
      setSelectedVoiceURI(preferred.voiceURI);
    }
  }, [sortedVoices, image.language]);

  // Stop playback when switching to a different infographic or unmounting
  useEffect(() => {
    stopNarration(true);
    setErrorMessage(null);
    return () => {
      stopNarration(true);
    };
  }, [image.id, stopNarration]);

  const speakSegmentAt = useCallback(
    (
      index: number,
      options?: {
        rate?: number;
        voice?: SpeechSynthesisVoice | null;
        vol?: number;
        playCue?: boolean;
      }
    ) => {
      if (!isSupported || segments.length === 0) return;

      const boundedIndex = Math.max(0, Math.min(index, segments.length - 1));
      const segment = segments[boundedIndex];
      const currentSession = ++sessionIdRef.current;

      clearKeepAlive();
      setErrorMessage(null);

      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cancel errors
      }

      const effectiveRate = options?.rate ?? playbackRate;
      const effectiveVoice = options?.voice !== undefined ? options.voice : activeVoice;
      const effectiveVolume = options?.vol ?? (isMuted ? 0 : volume);

      if (options?.playCue) {
        playNarrationCue('start', effectiveVolume);
      }

      const utterance = new SpeechSynthesisUtterance(segment.spokenText);
      utterance.rate = effectiveRate;
      utterance.volume = effectiveVolume;
      utterance.pitch = 1;
      utterance.lang = effectiveVoice?.lang || getTargetLocalePrefix(image.language);
      if (effectiveVoice) {
        utterance.voice = effectiveVoice;
      }

      utterance.onstart = () => {
        if (sessionIdRef.current !== currentSession) return;
        setPlaybackState('playing');
        setActiveIndex(boundedIndex);
        setSegmentCharRatio(0);

        // Workaround for Chromium's ~15s speechSynthesis pause bug on longer utterances
        clearKeepAlive();
        keepAliveRef.current = window.setInterval(() => {
          if (
            sessionIdRef.current === currentSession &&
            window.speechSynthesis.speaking &&
            !window.speechSynthesis.paused
          ) {
            window.speechSynthesis.pause();
            window.speechSynthesis.resume();
          }
        }, 12000);
      };

      utterance.onboundary = (event) => {
        if (sessionIdRef.current !== currentSession) return;
        if (typeof event.charIndex === 'number' && segment.spokenText.length > 0) {
          setSegmentCharRatio(Math.min(1, event.charIndex / segment.spokenText.length));
        }
        setWordPulse((prev) => (prev + 1) % 6);
      };

      utterance.onend = () => {
        if (sessionIdRef.current !== currentSession) return;
        clearKeepAlive();
        setSegmentCharRatio(1);

        if (boundedIndex + 1 < segments.length) {
          speakSegmentAt(boundedIndex + 1, {
            rate: effectiveRate,
            voice: effectiveVoice,
            vol: effectiveVolume,
            playCue: false,
          });
        } else {
          playNarrationCue('complete', effectiveVolume);
          setPlaybackState('idle');
          setActiveIndex(0);
          setSegmentCharRatio(0);
        }
      };

      utterance.onerror = (event) => {
        if (sessionIdRef.current !== currentSession) return;
        if (event.error === 'canceled' || event.error === 'interrupted') {
          return;
        }
        clearKeepAlive();
        setPlaybackState('idle');
        setErrorMessage('Browser speech playback was interrupted. Please try again.');
      };

      utteranceRef.current = utterance;
      setActiveIndex(boundedIndex);
      setPlaybackState('playing');
      window.speechSynthesis.speak(utterance);
    },
    [
      isSupported,
      segments,
      clearKeepAlive,
      playbackRate,
      activeVoice,
      isMuted,
      volume,
      image.language,
    ]
  );

  const handlePlayPause = () => {
    if (!isSupported) return;

    if (playbackState === 'playing') {
      clearKeepAlive();
      window.speechSynthesis.pause();
      setPlaybackState('paused');
      return;
    }

    if (playbackState === 'paused') {
      window.speechSynthesis.resume();
      setPlaybackState('playing');
      return;
    }

    speakSegmentAt(activeIndex, { playCue: true });
  };

  const handlePrevious = () => {
    const prevIndex = Math.max(0, activeIndex - 1);
    if (playbackState === 'idle') {
      setActiveIndex(prevIndex);
    } else {
      speakSegmentAt(prevIndex);
    }
  };

  const handleNext = () => {
    const nextIndex = Math.min(segments.length - 1, activeIndex + 1);
    if (playbackState === 'idle') {
      setActiveIndex(nextIndex);
    } else {
      speakSegmentAt(nextIndex);
    }
  };

  const handleRateChange = (nextRate: number) => {
    setPlaybackRate(nextRate);
    if (playbackState === 'playing') {
      speakSegmentAt(activeIndex, { rate: nextRate });
    }
  };

  const handleVoiceChange = (voiceURI: string) => {
    setSelectedVoiceURI(voiceURI);
    const chosen = sortedVoices.find((v) => v.voiceURI === voiceURI) || null;
    if (playbackState === 'playing') {
      speakSegmentAt(activeIndex, { voice: chosen });
    }
  };

  const handleToggleMute = () => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (playbackState === 'playing') {
      speakSegmentAt(activeIndex, { vol: nextMuted ? 0 : volume });
    }
  };

  const handleVolumeChange = (nextVol: number) => {
    setVolume(nextVol);
    if (nextVol > 0 && isMuted) {
      setIsMuted(false);
    }
    if (playbackState === 'playing') {
      speakSegmentAt(activeIndex, { vol: nextVol });
    }
  };

  const overallProgress = useMemo(() => {
    if (segments.length === 0) return 0;
    if (playbackState === 'idle') return 0;
    return Math.min(100, ((activeIndex + segmentCharRatio) / segments.length) * 100);
  }, [segments.length, playbackState, activeIndex, segmentCharRatio]);

  const summarySegment = segments[0];
  const factSegments = segments.slice(1);
  const displayTitle = image.topic || image.prompt;

  return (
    <section
      aria-label="Infographic Audio Narration"
      className="w-full max-w-6xl mx-auto mt-10 animate-in fade-in slide-in-from-bottom-6 duration-700"
    >
      <div className="bg-white/85 dark:bg-slate-900/75 backdrop-blur-xl rounded-2xl border border-slate-200 dark:border-white/10 shadow-xl overflow-hidden">
        {/* Top Audio Transport Header */}
        <div className="p-5 sm:p-6 border-b border-slate-200/80 dark:border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <div className="p-2.5 rounded-xl bg-cyan-500/10 dark:bg-cyan-500/15 border border-cyan-500/20 text-cyan-600 dark:text-cyan-400 shrink-0">
              <Headphones className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-[0.16em]">
                  Audio Narration
                </h3>
                {image.language && (
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                    {image.language}
                  </span>
                )}
                {playbackState !== 'idle' && (
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-cyan-600 dark:text-cyan-400">
                    <span className="flex items-end gap-0.5 h-3.5" aria-hidden="true">
                      {[0, 1, 2, 3].map((bar) => {
                        const heightPct =
                          playbackState === 'playing'
                            ? 35 + (((wordPulse + bar * 2) % 5) * 16)
                            : 30;
                        return (
                          <span
                            key={bar}
                            style={{ height: `${heightPct}%` }}
                            className={`w-0.5 rounded-full bg-cyan-500 transition-all duration-150 ${
                              playbackState === 'playing' ? 'opacity-100' : 'opacity-40'
                            }`}
                          />
                        );
                      })}
                    </span>
                    {playbackState === 'playing'
                      ? `Speaking ${segments[activeIndex]?.label}`
                      : 'Paused'}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                Listen to the researched summary &amp; verified facts for &ldquo;{displayTitle}&rdquo;
              </p>
            </div>
          </div>

          {/* Transport Controls */}
          {isSupported ? (
            <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
              <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-950/70 p-1 rounded-xl border border-slate-200 dark:border-white/10">
                <button
                  type="button"
                  onClick={handlePrevious}
                  disabled={activeIndex === 0 && playbackState === 'idle'}
                  className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 hover:text-cyan-600 dark:hover:text-cyan-400 disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                  title="Previous Section"
                  aria-label="Previous narration section"
                >
                  <SkipBack className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={handlePlayPause}
                  className="px-4 py-2 rounded-lg bg-gradient-to-r from-cyan-600 to-blue-600 hover:brightness-110 text-white font-semibold text-sm flex items-center gap-2 shadow-md shadow-cyan-500/20 transition-all"
                  aria-label={
                    playbackState === 'playing'
                      ? 'Pause narration'
                      : playbackState === 'paused'
                        ? 'Resume narration'
                        : 'Play narration'
                  }
                >
                  {playbackState === 'playing' ? (
                    <>
                      <Pause className="w-4 h-4" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 fill-current" />
                      <span>{playbackState === 'paused' ? 'Resume' : 'Listen'}</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleNext}
                  disabled={activeIndex >= segments.length - 1}
                  className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 hover:text-cyan-600 dark:hover:text-cyan-400 disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                  title="Next Section"
                  aria-label="Next narration section"
                >
                  <SkipForward className="w-4 h-4" />
                </button>

                {playbackState !== 'idle' && (
                  <button
                    type="button"
                    onClick={() => stopNarration(true)}
                    className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-red-50 dark:hover:bg-red-500/15 hover:text-red-600 dark:hover:text-red-400 transition-colors"
                    title="Stop Narration"
                    aria-label="Stop narration"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                  </button>
                )}
              </div>

              {/* Speed Control */}
              <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-950/70 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-white/10">
                <Gauge className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                <select
                  aria-label="Narration speed"
                  value={playbackRate}
                  onChange={(e) => handleRateChange(Number(e.target.value))}
                  className="bg-transparent border-none text-xs font-bold text-slate-800 dark:text-slate-200 focus:ring-0 cursor-pointer p-0 [&>option]:bg-white [&>option]:text-slate-900 dark:[&>option]:bg-slate-900 dark:[&>option]:text-slate-100"
                >
                  {PLAYBACK_RATES.map((rate) => (
                    <option key={rate} value={rate}>
                      {rate}×
                    </option>
                  ))}
                </select>
              </div>

              {/* Volume Control */}
              <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-950/70 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-white/10">
                <button
                  type="button"
                  onClick={handleToggleMute}
                  className="text-slate-600 dark:text-slate-300 hover:text-cyan-600 dark:hover:text-cyan-400 transition-colors"
                  title={isMuted || volume === 0 ? 'Unmute' : 'Mute'}
                  aria-label={isMuted || volume === 0 ? 'Unmute narration' : 'Mute narration'}
                >
                  {isMuted || volume === 0 ? (
                    <VolumeX className="w-4 h-4 text-slate-400" />
                  ) : (
                    <Volume2 className="w-4 h-4" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={isMuted ? 0 : volume}
                  onChange={(e) => handleVolumeChange(Number(e.target.value))}
                  aria-label="Narration volume"
                  className="w-16 accent-cyan-500 cursor-pointer h-1.5"
                />
              </div>

              {/* Voice Selector */}
              {sortedVoices.length > 0 && (
                <select
                  aria-label="Select narrator voice"
                  value={activeVoice?.voiceURI || ''}
                  onChange={(e) => handleVoiceChange(e.target.value)}
                  className="max-w-[180px] bg-slate-100 dark:bg-slate-950/70 border border-slate-200 dark:border-white/10 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 focus:ring-1 focus:ring-cyan-500 cursor-pointer truncate [&>option]:bg-white [&>option]:text-slate-900 dark:[&>option]:bg-slate-900 dark:[&>option]:text-slate-100"
                  title="Narrator Voice"
                >
                  {sortedVoices.map((voice) => (
                    <option key={voice.voiceURI} value={voice.voiceURI}>
                      {voice.name} ({voice.lang})
                    </option>
                  ))}
                </select>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-2 text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/50 px-3 py-2 rounded-xl">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>Browser speech synthesis is unavailable in this environment.</span>
            </div>
          )}
        </div>

        {/* Live Progress Bar */}
        <div className="h-1 w-full bg-slate-100 dark:bg-slate-800/80 overflow-hidden">
          <div
            style={{ width: `${overallProgress}%` }}
            className="h-full bg-gradient-to-r from-cyan-500 via-blue-500 to-indigo-500 transition-all duration-200 ease-out"
          />
        </div>

        {/* Error Notice */}
        {errorMessage && (
          <div className="mx-5 sm:mx-6 mt-4 px-4 py-2.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 flex items-center gap-2 text-xs text-red-600 dark:text-red-300">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Summary & Facts Transcript */}
        <div className="p-5 sm:p-6 space-y-5">
          {/* Summary Block */}
          {summarySegment && (
            <div
              onClick={() => isSupported && speakSegmentAt(0, { playCue: playbackState === 'idle' })}
              role={isSupported ? 'button' : undefined}
              tabIndex={isSupported ? 0 : undefined}
              onKeyDown={(e) => {
                if (isSupported && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  speakSegmentAt(0, { playCue: playbackState === 'idle' });
                }
              }}
              className={`group rounded-xl p-4 sm:p-5 border transition-all ${
                isSupported ? 'cursor-pointer' : ''
              } ${
                playbackState !== 'idle' && activeIndex === 0
                  ? 'bg-cyan-50/80 dark:bg-cyan-950/35 border-cyan-400/60 dark:border-cyan-500/50 shadow-md shadow-cyan-500/5'
                  : 'bg-slate-50/80 dark:bg-slate-950/50 border-slate-200/80 dark:border-white/5 hover:border-cyan-500/40'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-400">
                  <Sparkles className="w-3.5 h-3.5" />
                  Executive Summary
                </span>
                {isSupported && (
                  <span className="text-[11px] font-semibold text-slate-400 group-hover:text-cyan-600 dark:group-hover:text-cyan-400 flex items-center gap-1 transition-colors">
                    {playbackState === 'playing' && activeIndex === 0 ? (
                      <>
                        <Volume2 className="w-3.5 h-3.5 text-cyan-500 animate-pulse" />
                        <span className="text-cyan-600 dark:text-cyan-400">Narrating</span>
                      </>
                    ) : (
                      <span>Click to narrate</span>
                    )}
                  </span>
                )}
              </div>
              <p className="text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-relaxed">
                {summarySegment.text}
              </p>
            </div>
          )}

          {/* Key Facts List */}
          {factSegments.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-[11px] font-bold uppercase tracking-[0.18em] text-slate-500 dark:text-slate-400">
                  Verified Infographic Facts ({factSegments.length})
                </h4>
                {playbackState !== 'idle' && (
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    Section {activeIndex + 1} / {segments.length}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {factSegments.map((fact, idx) => {
                  const segmentIndex = idx + 1;
                  const isActive = playbackState !== 'idle' && activeIndex === segmentIndex;
                  const isCompleted = playbackState !== 'idle' && activeIndex > segmentIndex;

                  return (
                    <button
                      key={fact.id}
                      type="button"
                      disabled={!isSupported}
                      onClick={() =>
                        speakSegmentAt(segmentIndex, { playCue: playbackState === 'idle' })
                      }
                      className={`text-left rounded-xl p-4 border transition-all flex items-start gap-3.5 group disabled:cursor-default ${
                        isActive
                          ? 'bg-cyan-50/80 dark:bg-cyan-950/35 border-cyan-400/60 dark:border-cyan-500/50 shadow-md shadow-cyan-500/5'
                          : 'bg-white dark:bg-slate-950/40 border-slate-200/80 dark:border-white/5 hover:border-cyan-500/35 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <div
                        className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold font-mono shrink-0 mt-0.5 transition-colors ${
                          isActive
                            ? 'bg-cyan-600 text-white'
                            : isCompleted
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 group-hover:bg-cyan-500/15 group-hover:text-cyan-600 dark:group-hover:text-cyan-400'
                        }`}
                      >
                        {isActive && playbackState === 'playing' ? (
                          <Volume2 className="w-3.5 h-3.5 animate-pulse" />
                        ) : isCompleted ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <span>{String(idx + 1).padStart(2, '0')}</span>
                        )}
                      </div>
                      <p
                        className={`text-sm leading-relaxed ${
                          isActive
                            ? 'text-slate-900 dark:text-white font-medium'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {fact.text}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

export default NarrationPanel;
