/**
 * Tiny sound layer for the storefront.
 *
 * Two sources:
 * - the owner's click slice (`/audio/click.mp3`, decoded once on first use and
 *   played back at the offset in `src/config/sound.ts`). It is never
 *   autoplayed: decoding starts from a pointer gesture and only after the
 *   visitor has switched sound on;
 * - the synthesised palette below, used for everything else and as the
 *   fallback while the sample is missing or still downloading.
 *
 * No audio files are imported by components; a missing file simply means the
 * synthesised fallback keeps playing.
 */

import { CLICK_SAMPLE } from "../config/sound";

let context: AudioContext | null = null;
let ambience: {
  oscillator: OscillatorNode;
  sub: OscillatorNode;
  gain: GainNode;
} | null = null;
let enabled = false;
let clickBuffer: AudioBuffer | null = null;
let clickState: "idle" | "loading" | "missing" = "idle";

type SoundKind = "click" | "select" | "portal" | "unlock" | "deny";

function getContext(): AudioContext | null {
  if (!enabled || typeof window === "undefined") return null;
  const Constructor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Constructor) return null;
  if (!context) context = new Constructor();
  if (context.state === "suspended") void context.resume();
  return context;
}

/** Decode the click slice once, after a gesture, and keep it in memory. */
function loadClickSample(audio: AudioContext) {
  if (clickState !== "idle" || typeof fetch !== "function") return;
  clickState = "loading";
  void fetch(CLICK_SAMPLE.url)
    .then((response) =>
      response.ok
        ? response.arrayBuffer()
        : Promise.reject(new Error(String(response.status))),
    )
    .then((data) => audio.decodeAudioData(data))
    .then((buffer) => {
      clickBuffer = buffer;
    })
    .catch(() => {
      // Missing file, bad codec or a blocked request: stay on the synth.
      clickState = "missing";
    });
}

function playSampleClick(audio: AudioContext): boolean {
  if (!clickBuffer) {
    loadClickSample(audio);
    return false;
  }
  const available = clickBuffer.duration - CLICK_SAMPLE.start;
  const duration = Math.min(CLICK_SAMPLE.duration, available);
  if (duration <= 0.03) return false;

  const source = audio.createBufferSource();
  source.buffer = clickBuffer;
  const filter = audio.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 6800;
  const gain = audio.createGain();
  const now = audio.currentTime;
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(CLICK_SAMPLE.gain, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(audio.destination);
  source.start(now, CLICK_SAMPLE.start, duration);
  return true;
}

export function setSoundEnabled(next: boolean) {
  enabled = next;
  if (!next) {
    stopAmbience();
    return;
  }
  const audio = getContext();
  if (audio) loadClickSample(audio);
}

export function isSoundEnabled() {
  return enabled;
}

const SETTINGS: Record<
  SoundKind,
  {
    from: number;
    to: number;
    duration: number;
    cutoff: number;
    volume: number;
    type: OscillatorType;
  }
> = {
  click: {
    from: 960,
    to: 420,
    duration: 0.19,
    cutoff: 4600,
    volume: 0.05,
    type: "triangle",
  },
  select: {
    from: 330,
    to: 660,
    duration: 0.16,
    cutoff: 3200,
    volume: 0.07,
    type: "triangle",
  },
  portal: {
    from: 90,
    to: 780,
    duration: 0.7,
    cutoff: 1800,
    volume: 0.11,
    type: "sawtooth",
  },
  unlock: {
    from: 440,
    to: 1320,
    duration: 0.42,
    cutoff: 5200,
    volume: 0.08,
    type: "triangle",
  },
  deny: {
    from: 180,
    to: 110,
    duration: 0.18,
    cutoff: 900,
    volume: 0.06,
    type: "square",
  },
};

export function playSound(kind: SoundKind = "click") {
  const audio = getContext();
  if (!audio) return;
  if (kind === "click" && playSampleClick(audio)) return;

  const now = audio.currentTime;
  const gain = audio.createGain();
  const filter = audio.createBiquadFilter();
  filter.type = "lowpass";
  filter.Q.value = 6;
  filter.connect(gain);
  gain.connect(audio.destination);

  const config = SETTINGS[kind];
  const oscillator = audio.createOscillator();
  oscillator.type = config.type;
  oscillator.frequency.setValueAtTime(config.from, now);
  oscillator.frequency.exponentialRampToValueAtTime(
    Math.max(30, config.to),
    now + config.duration,
  );
  filter.frequency.setValueAtTime(config.cutoff, now);
  filter.frequency.exponentialRampToValueAtTime(
    Math.max(200, config.cutoff * 0.35),
    now + config.duration,
  );
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(config.volume, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + config.duration);
  oscillator.connect(filter);
  oscillator.start(now);
  oscillator.stop(now + config.duration + 0.02);

  // A quiet octave above the click gives the fallback an airy, wide tail
  // instead of a dry UI blip.
  if (kind === "click") {
    const shimmer = audio.createOscillator();
    shimmer.type = "sine";
    shimmer.frequency.setValueAtTime(config.from * 1.5, now);
    shimmer.frequency.exponentialRampToValueAtTime(config.from, now + 0.24);
    const shimmerGain = audio.createGain();
    shimmerGain.gain.setValueAtTime(0.0001, now);
    shimmerGain.gain.exponentialRampToValueAtTime(0.018, now + 0.01);
    shimmerGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
    shimmer.connect(shimmerGain);
    shimmerGain.connect(audio.destination);
    shimmer.start(now);
    shimmer.stop(now + 0.32);
  }
}

export function startAmbience() {
  const audio = getContext();
  if (!audio || ambience) return;
  const gain = audio.createGain();
  gain.gain.value = 0.012;
  gain.connect(audio.destination);
  const oscillator = audio.createOscillator();
  oscillator.type = "sine";
  oscillator.frequency.value = 55;
  const sub = audio.createOscillator();
  sub.type = "sine";
  sub.frequency.value = 82.5;
  oscillator.connect(gain);
  sub.connect(gain);
  oscillator.start();
  sub.start();
  ambience = { oscillator, sub, gain };
}

export function stopAmbience() {
  if (!ambience) return;
  ambience.oscillator.stop();
  ambience.sub.stop();
  ambience.gain.disconnect();
  ambience = null;
}
