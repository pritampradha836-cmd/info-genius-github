---
name: audio-narration
description: Provide browser-native text-to-speech narration for infographic executive summaries and verified facts using the Web Speech API (SpeechSynthesis) and Web Audio API (AudioContext) with language-matched voice selection, live word-boundary waveform animation, speed/volume controls, and click-to-jump transcript highlighting. Use when updating NarrationPanel or speech narration utilities in InfoGenius Vision.
license: Apache-2.0
compatibility: Requires modern browser with window.speechSynthesis, SpeechSynthesisUtterance, optional AudioContext, React 19+, and lucide-react.
metadata:
  author: infogenius-team
  version: "1.0.0"
  package: infogenius-vision
  category: accessibility-and-audio
---

# Audio Narration Skill

Follow the shared standards in `../../shared/infogenius-standards.md`.

## When to Use This Skill

Activate this skill when:
- Modifying segment construction, voice scoring, locale mapping, or audio chimes in `utils/speechNarration.ts`.
- Updating playback controls, transcript highlighting, waveform visualization, or browser fallback states in `components/NarrationPanel.tsx`.

## Procedure

1. **Build Structured Narration Segments (`buildNarrationSegments`):**
   - Queue narration segment-by-segment: Segment `0` is the Executive Summary, followed by Segments `1..N` for each verified fact.
   - Never merge all text into a single giant utterance; segmented playback enables click-to-jump, section skipping, live highlighting, and prevents Chromium's long-utterance stalls.

2. **Match Browser Voices to Infographic Language:**
   - Map all 10 `Language` values to BCP-47 prefixes (`LANGUAGE_LOCALE_MAP`: `en`, `es`, `fr`, `de`, `zh`, `ja`, `hi`, `ar`, `pt`, `ru`).
   - Subscribe to `window.speechSynthesis` `"voiceschanged"` in addition to calling `getVoices()` immediately (since Chromium populates voices asynchronously).
   - Rank voices via `sortVoicesForLanguage` prioritizing exact locale match, neural/natural/Google/enhanced voices, local service voices, and default voices.

3. **Handle Cross-Browser SpeechSynthesis Edge Cases:**
   - Track a monotonic `sessionIdRef` so stale `onstart`, `onboundary`, `onend`, and `onerror` callbacks from canceled utterances are ignored.
   - Ignore `"canceled"` and `"interrupted"` `SpeechSynthesisErrorEvent` errors when switching segments, changing rate/voice/volume mid-speech, or stopping playback.
   - Run a `12000ms` pause/resume keep-alive interval while actively speaking to prevent Chromium's ~15-second cutoff bug, and always clear it on pause, stop, end, infographic switch (`image.id` change), or unmount.
   - When changing speed (`0.75×`–`1.75×`), voice, volume, or mute during active playback, immediately re-speak the active segment with the updated settings.

4. **Provide Subtle Web Audio API Cues & Visual Feedback:**
   - Use a shared lazily initialized `AudioContext` (`playNarrationCue`) to emit soft sine-wave start/completion chimes scaled by current volume (silently no-op when muted or restricted).
   - Update word progress (`onboundary`) to advance the overall progress bar and animate the 4-bar equalizer waveform in sync with spoken cadence.
   - Render a graceful non-blocking fallback notice if `isSpeechSynthesisSupported()` returns `false`, while still keeping the summary and verified facts readable.
