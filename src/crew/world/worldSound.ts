import type { Desk } from "../sound/sound";
import { TEMPO, type Law } from "./laws";

/**
 * A world's own sound, over the black hole's (sound/holeVoice.ts), which comes
 * up as you near the end. Off until the visitor turns sound on. All of it is
 * made here with Web Audio; nothing is downloaded.
 *
 * Under it, one low note per world that gives way to the hole. Over that, that
 * world's own: the hourglass ticks with its time (and stops,
 * and ticks backwards higher), the corridor hums, the sets crackle, the
 * Signal Sea keeps its beat, the tabs click open. A touch plays a note:
 * further right is brighter, higher up is higher.
 */
export type WorldSound = {
  /** Every frame: how far in (0 to 1), the world's time, and its pace. */
  /** `awake`: 0 in front of the print, where nothing is heard, to 1 inside. */
  update(depth: number, time: number, rate: number, awake?: number): void;
  touch(side: number, height: number): void;
  dispose(): void;
};

/** All out of the hole's own chord (B flat), so it never grates coming up. */
const ROOTS: Record<Law, number> = {
  time: 58.27,
  eyes: 69.3,
  channels: 77.78,
  beat: 58.27,
  tabs: 87.31,
};
/** A scale with no wrong notes. */
const SCALE = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24];

export function createWorldSound(law: Law, { context, out }: Desk): WorldSound {
  const root = ROOTS[law];
  const master = context.createGain();
  master.gain.value = 0;
  master.gain.setTargetAtTime(0.9, context.currentTime, 0.5);
  master.connect(out);

  const filter = context.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 220;
  filter.Q.value = 3;
  const bed = context.createGain();
  bed.gain.value = 0.045;
  filter.connect(bed);
  bed.connect(master);
  const voices = [1, 1.5, 2.005].map((ratio, i) => {
    const voice = context.createOscillator();
    voice.type = i < 2 ? "triangle" : "sine";
    voice.frequency.value = root * ratio;
    voice.connect(filter);
    voice.start();
    return voice;
  });

  const delay = context.createDelay(1);
  delay.delayTime.value = law === "beat" ? 0.75 / TEMPO : 0.29;
  const back = context.createGain();
  back.gain.value = 0.34;
  delay.connect(back);
  back.connect(delay);
  delay.connect(master);

  const noise = context.createBuffer(
    1,
    context.sampleRate / 4,
    context.sampleRate,
  );
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;

  const note = (hz: number, loud: number, long: number, side = 0) => {
    const now = context.currentTime;
    const tone = context.createOscillator();
    tone.type =
      law === "channels" ? "square" : law === "tabs" ? "triangle" : "sine";
    tone.frequency.value = hz;
    const shape = context.createGain();
    shape.gain.setValueAtTime(0.0001, now);
    shape.gain.exponentialRampToValueAtTime(loud, now + 0.012);
    shape.gain.exponentialRampToValueAtTime(0.0001, now + long);
    tone.connect(shape);
    const pan = context.createStereoPanner?.();
    if (pan) {
      pan.pan.value = Math.max(-0.8, Math.min(0.8, side));
      shape.connect(pan);
      pan.connect(master);
      pan.connect(delay);
    } else {
      shape.connect(master);
      shape.connect(delay);
    }
    tone.start(now);
    tone.stop(now + long + 0.05);
  };
  const crackle = (loud: number, long: number, hz: number) => {
    const now = context.currentTime;
    const source = context.createBufferSource();
    source.buffer = noise;
    const band = context.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = hz;
    const shape = context.createGain();
    shape.gain.setValueAtTime(loud, now);
    shape.gain.exponentialRampToValueAtTime(0.0001, now + long);
    source.connect(band);
    band.connect(shape);
    shape.connect(master);
    source.start(now);
    source.stop(now + long);
  };
  const thump = () => {
    const now = context.currentTime;
    const drum = context.createOscillator();
    drum.frequency.setValueAtTime(120, now);
    drum.frequency.exponentialRampToValueAtTime(42, now + 0.14);
    const shape = context.createGain();
    shape.gain.setValueAtTime(0.26, now);
    shape.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
    drum.connect(shape);
    shape.connect(master);
    drum.start(now);
    drum.stop(now + 0.3);
  };

  let step: number | null = null;
  return {
    update(depth, time, rate, awake = 1) {
      const now = context.currentTime;
      const d = Math.min(1, Math.max(0, depth));
      filter.frequency.setTargetAtTime(220 + d * 620, now, 0.2);
      // Loud enough for a phone, and out of the hole's way at the end.
      bed.gain.setTargetAtTime(0.075 * (1 - d * 0.75) * awake, now, 0.2);
      voices.forEach((voice, i) =>
        voice.frequency.setTargetAtTime(
          root * [1, 1.5, 2.005][i]! * (1 - d * 0.08) * (0.94 + 0.06 * rate),
          now,
          0.25,
        ),
      );
      const beats = Math.floor(time * (law === "beat" ? TEMPO : 1));
      if (step === null) step = beats;
      if (beats === step || awake < 0.5) {
        step = beats;
        return;
      }
      step = beats;
      if (law === "beat") {
        thump();
        if (beats % 4 === 2)
          note(root * 8 * 2 ** (SCALE[(beats * 3) % 7]! / 12), 0.03, 0.5);
      } else if (law === "time") crackle(0.09, 0.05, rate < 0 ? 3600 : 2300);
      else if (law === "channels" && beats % 5 === 0) crackle(0.05, 0.22, 1500);
      else if (law === "eyes" && beats % 4 === 0)
        note(root * 4 * 2 ** (SCALE[beats % 5]! / 12), 0.025, 2.4);
    },
    touch(side, height) {
      const at = Math.round(Math.min(1, Math.max(0, height)) * 10);
      note(
        root * 4 * 2 ** (SCALE[at]! / 12),
        law === "channels" ? 0.03 : 0.1,
        1.1,
        side,
      );
      if (law === "channels") crackle(0.14, 0.2, 1800);
      if (law === "tabs") crackle(0.1, 0.03, 2600);
    },
    dispose() {
      const now = context.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setTargetAtTime(0, now, 0.08);
      for (const voice of voices) voice.stop(now + 0.6);
      window.setTimeout(() => {
        master.disconnect();
        delay.disconnect();
        back.disconnect();
      }, 700);
    },
  };
}
