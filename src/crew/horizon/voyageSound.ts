/**
 * The flight's sound, off until the visitor turns it on (the rail's Sound
 * button, a user gesture, so the browser allows audio).
 *
 * Synthesised with Web Audio, nothing downloaded:
 * - a low drone (two detuned oscillators through a low-pass filter) that
 *   grows louder and brighter the deeper you fall, and with the tension
 *   before each stop;
 * - a soft chime as each piece breaks out of the hole, one note per piece
 *   on a pentatonic scale, with a short echo for space.
 *
 * It pauses when the flight is off screen or the tab is hidden.
 */
export type VoyageSound = {
  update(progress: number, tension: number): void;
  chime(index: number): void;
  pause(): void;
  resume(): void;
  dispose(): void;
};

const NOTES = [392, 440, 523.25, 587.33, 659.25, 783.99];

export function createVoyageSound(): VoyageSound | null {
  const Context =
    typeof window === "undefined"
      ? undefined
      : (window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext);
  if (!Context) return null;
  const context = new Context();

  const master = context.createGain();
  master.gain.value = 0;
  master.connect(context.destination);
  master.gain.setTargetAtTime(1, context.currentTime, 0.4);

  // The drone.
  const filter = context.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 180;
  filter.Q.value = 4;
  const droneGain = context.createGain();
  droneGain.gain.value = 0.03;
  filter.connect(droneGain);
  droneGain.connect(master);
  const low = context.createOscillator();
  low.type = "sine";
  low.frequency.value = 55;
  const fifth = context.createOscillator();
  fifth.type = "triangle";
  fifth.frequency.value = 82.6;
  fifth.detune.value = 7;
  low.connect(filter);
  fifth.connect(filter);
  low.start();
  fifth.start();

  // The echo the chimes ring into.
  const delay = context.createDelay(1);
  delay.delayTime.value = 0.32;
  const feedback = context.createGain();
  feedback.gain.value = 0.35;
  const wet = context.createGain();
  wet.gain.value = 0.5;
  delay.connect(feedback);
  feedback.connect(delay);
  delay.connect(wet);
  wet.connect(master);

  return {
    update(progress, tension) {
      const now = context.currentTime;
      const depth = Math.min(1, Math.max(0, progress));
      filter.frequency.setTargetAtTime(
        180 + depth * 700 + tension * 400,
        now,
        0.15,
      );
      droneGain.gain.setTargetAtTime(
        0.03 + depth * 0.05 + tension * 0.04,
        now,
        0.2,
      );
      low.frequency.setTargetAtTime(55 * (1 + depth * 0.06), now, 0.3);
    },
    chime(index) {
      const now = context.currentTime;
      const tone = context.createOscillator();
      tone.type = "sine";
      tone.frequency.value = NOTES[index % NOTES.length] ?? 440;
      const envelope = context.createGain();
      envelope.gain.setValueAtTime(0.0001, now);
      envelope.gain.exponentialRampToValueAtTime(0.09, now + 0.02);
      envelope.gain.exponentialRampToValueAtTime(0.0001, now + 1.6);
      tone.connect(envelope);
      envelope.connect(master);
      envelope.connect(delay);
      tone.start(now);
      tone.stop(now + 1.7);
    },
    pause() {
      if (context.state === "running") void context.suspend();
    },
    resume() {
      if (context.state === "suspended") void context.resume();
    },
    dispose() {
      master.gain.setTargetAtTime(0, context.currentTime, 0.08);
      window.setTimeout(() => void context.close(), 300);
    },
  };
}
