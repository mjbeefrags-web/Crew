/**
 * The black hole's voice. All of it is made here with Web Audio; nothing is
 * downloaded.
 *
 * It is tuned to B flat, the note measured in the gas round the black hole in
 * the Perseus cluster (57 octaves up, so it can be heard). A note that low is
 * lost on a phone, so the body is driven until it grows overtones: a small
 * speaker plays those and the ear fills in the rest.
 *
 *  - the body: two low voices a hair apart, so it slowly beats;
 *  - the disk: noise going round your head, faster and brighter the nearer
 *    you are, louder on the side that comes towards you;
 *  - the light: three held notes far back in the room, swelling in turn;
 *  - a bell as each piece breaks out, and a fall: everything rushes in, bends
 *    down, and drops away under you.
 *
 * Takes any kind of context, so its levels can be measured offline.
 */
export type Hearing = {
  /** 0 (gone) to 1 (at the edge of it). */
  near: number;
  /** 0 to 1: held breath, as something is about to happen. */
  tension: number;
  /** 0 to 1: past the edge, where the sound outside closes over. */
  inside: number;
};

export type HoleVoice = {
  hear(how: Hearing): void;
  bell(index: number, side?: number): void;
  fall(seconds: number, deep?: boolean): void;
};

export const ROOT = 58.27; // B flat 1
/** Above the root, in semitones: no two of these clash. */
const BELLS = [24, 27, 31, 34, 36, 39, 43];

const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** Soft clipping: quiet stays clean, loud grows overtones. */
function drive(amount: number) {
  const curve = new Float32Array(1025);
  for (let i = 0; i < curve.length; i += 1) {
    const x = (i / 512 - 1) * amount;
    curve[i] = Math.tanh(x + 0.18 * x * x) / Math.tanh(amount);
  }
  return curve;
}

function noiseBuffer(context: BaseAudioContext, seconds: number) {
  const buffer = context.createBuffer(
    1,
    Math.round(context.sampleRate * seconds),
    context.sampleRate,
  );
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
  // Ends where it began, so the loop has no click.
  const seam = Math.min(2048, data.length >> 2);
  for (let i = 0; i < seam; i += 1) {
    const t = i / seam;
    const at = data.length - seam + i;
    data[at] = data[at]! * (1 - t) + data[i]! * t;
  }
  return buffer;
}

/** A very large, dark room. */
function roomBuffer(context: BaseAudioContext, seconds: number) {
  const length = Math.round(context.sampleRate * seconds);
  const buffer = context.createBuffer(2, length, context.sampleRate);
  for (let channel = 0; channel < 2; channel += 1) {
    const data = buffer.getChannelData(channel);
    let soft = 0;
    for (let i = 0; i < length; i += 1) {
      const t = i / length;
      // Darker as it dies: high notes don't last in a room.
      const keep = 0.25 + 0.7 * t;
      soft = soft * keep + (Math.random() * 2 - 1) * (1 - keep);
      data[i] = soft * (1 - t) ** 2.6 * Math.min(1, i / 400);
    }
  }
  return buffer;
}

export function createHoleVoice(
  context: BaseAudioContext,
  out: AudioNode,
): HoleVoice {
  const gain = (value: number, to: AudioNode) => {
    const node = context.createGain();
    node.gain.value = value;
    node.connect(to);
    return node;
  };
  const filter = (type: BiquadFilterType, hz: number, q: number) => {
    const node = context.createBiquadFilter();
    node.type = type;
    node.frequency.value = hz;
    node.Q.value = q;
    return node;
  };
  const wave = (type: OscillatorType, hz: number, to: AudioNode, cents = 0) => {
    const node = context.createOscillator();
    node.type = type;
    node.frequency.value = hz;
    node.detune.value = cents;
    node.connect(to);
    node.start();
    return node;
  };
  const panner = (to: AudioNode): AudioNode & { pan?: AudioParam } => {
    const node = context.createStereoPanner?.();
    if (!node) return gain(1, to);
    node.connect(to);
    return node;
  };

  // Everything passes this on the way out: closed down past the horizon.
  const air = filter("lowpass", 9000, 0.4);
  air.connect(out);
  const room = context.createConvolver();
  room.buffer = roomBuffer(context, 3.4);
  room.connect(gain(0.9, air));

  // The body.
  const body = gain(0, air);
  body.connect(gain(0.14, room));
  const throat = filter("lowpass", 240, 1.1);
  // Less of the note only headphones can play, so the rest isn't buried.
  const small = filter("lowshelf", 82, 0.7);
  small.gain.value = -11;
  throat.connect(small);
  small.connect(body);
  const driven = context.createWaveShaper();
  driven.curve = drive(2.6);
  // Overtones on one side lift the whole wave off its middle: put it back.
  const level = filter("highpass", 32, 0.7);
  driven.connect(level);
  level.connect(throat);
  const low = gain(0.62, driven);
  const bodies = [
    wave("sine", ROOT, low),
    wave("sawtooth", ROOT, gain(0.34, low), -5),
    wave("triangle", ROOT * 2, gain(0.62, low), 6),
    wave("sawtooth", ROOT * 3, gain(0.13, low), 9),
  ];

  // The disk, going round.
  const disk = gain(0, air);
  const noise = noiseBuffer(context, 4);
  const hiss = context.createBufferSource();
  hiss.buffer = noise;
  hiss.loop = true;
  hiss.start();
  const spins: AudioParam[] = [];
  const bands = [
    { hz: 430, q: 1.4, loud: 1, half: 0 },
    { hz: 1500, q: 2.2, loud: 0.32, half: 1 },
  ].map(({ hz, q, loud, half }) => {
    const side = panner(disk);
    const swell = gain(loud * 0.6, side);
    const band = filter("bandpass", hz, q);
    hiss.connect(band);
    band.connect(swell);
    // One turn moves it across and, a quarter turn on, nearer.
    const nearer = context.createGain();
    nearer.gain.value = loud * 0.38;
    nearer.connect(swell.gain);
    const turn = wave("sine", 0.16, nearer);
    if (side.pan) {
      const across = context.createGain();
      across.gain.value = half ? -0.75 : 0.75;
      turn.connect(across);
      across.connect(side.pan);
    }
    spins.push(turn.frequency);
    return band.frequency;
  });

  // The light, far back.
  const light = gain(0, room);
  [ROOT * 4, ROOT * 6, ROOT * 4 * 2 ** (15 / 12)].forEach((hz, i) => {
    const swell = gain(0.4, light);
    wave("sine", hz, swell, i * 3 - 3);
    wave("triangle", hz, gain(0.3, swell), 7 - i * 3);
    const breath = context.createGain();
    breath.gain.value = 0.34;
    breath.connect(swell.gain);
    wave("sine", 0.052 + i * 0.017, breath);
  });

  // A bell's metal: its overtones aren't whole numbers.
  const strike = (hz: number, loud: number, long: number, side: number) => {
    const now = context.currentTime;
    const to = panner(air);
    if (to.pan) to.pan.value = Math.max(-0.8, Math.min(0.8, side));
    to.connect(room);
    for (const [ratio, share, last] of [
      [1, 1, 1],
      [2.01, 0.42, 0.7],
      [2.76, 0.3, 0.45],
      [5.42, 0.12, 0.22],
    ] as const) {
      const shape = gain(0.0001, to);
      shape.gain.setValueAtTime(0.0001, now);
      shape.gain.exponentialRampToValueAtTime(loud * share, now + 0.008);
      shape.gain.exponentialRampToValueAtTime(0.0001, now + long * last);
      const tone = context.createOscillator();
      tone.frequency.value = hz * ratio;
      tone.connect(shape);
      tone.start(now);
      tone.stop(now + long * last + 0.05);
    }
    // The tap itself.
    const tap = context.createBufferSource();
    tap.buffer = noise;
    const click = filter("highpass", 2400, 0.7);
    const shape = gain(loud * 0.5, to);
    shape.gain.setValueAtTime(loud * 0.5, now);
    shape.gain.exponentialRampToValueAtTime(0.0001, now + 0.03);
    tap.connect(click);
    click.connect(shape);
    tap.start(now, 0.5, 0.05);
  };

  let falling = 0;
  return {
    hear({ near, tension, inside }) {
      const now = context.currentTime;
      const n = clamp(near);
      const t = clamp(tension);
      const i = clamp(inside);
      body.gain.setTargetAtTime(n && 0.1 + 0.24 * n ** 1.4, now, 0.35);
      throat.frequency.setTargetAtTime(260 + 760 * n * n + 520 * t, now, 0.2);
      disk.gain.setTargetAtTime(n && 0.05 + 0.36 * n + 0.16 * t, now, 0.3);
      light.gain.setTargetAtTime(n && 0.06 + 0.08 * n, now, 0.8);
      const speed = 0.11 + 0.75 * n * n + 0.35 * t;
      for (const spin of spins) spin.setTargetAtTime(speed, now, 0.4);
      bands[0]!.setTargetAtTime(330 + 420 * n + 260 * t, now, 0.25);
      bands[1]!.setTargetAtTime(1200 + 1500 * n + 700 * t, now, 0.25);
      // Held under a fall, which bends the notes itself.
      if (now < falling) return;
      air.frequency.setTargetAtTime(9000 * (1 - i) ** 2 + 320, now, 0.15);
      // Lower as you go down, like anything leaving you behind.
      for (const it of bodies)
        it.detune.setTargetAtTime(-110 * n - 260 * i, now, 0.3);
    },
    bell(index, side = 0) {
      const step = BELLS[index % BELLS.length]!;
      strike(ROOT * 2 ** (step / 12), 0.13, 2.6, side);
    },
    fall(seconds, deep = false) {
      const now = context.currentTime;
      const end = now + seconds;
      falling = end + 0.4;
      // Everything rushes in: noise climbing, then shut off at the edge.
      const rush = context.createBufferSource();
      rush.buffer = noise;
      rush.loop = true;
      const sweep = filter("bandpass", 220, 1.6);
      sweep.frequency.setValueAtTime(220, now);
      sweep.frequency.exponentialRampToValueAtTime(3200, end);
      const loud = gain(0.0001, air);
      loud.gain.setValueAtTime(0.0001, now);
      loud.gain.exponentialRampToValueAtTime(deep ? 0.6 : 0.32, end - 0.04);
      loud.gain.exponentialRampToValueAtTime(0.0001, end + 0.09);
      const wet = gain(0.4, room);
      rush.connect(sweep);
      sweep.connect(loud);
      loud.connect(wet);
      rush.start(now);
      rush.stop(end + 0.2);
      // A note stretched out of tune as it goes.
      const pulled = context.createOscillator();
      pulled.type = "triangle";
      pulled.frequency.setValueAtTime(ROOT * 4, now);
      pulled.frequency.exponentialRampToValueAtTime(ROOT, end);
      const thin = gain(0.0001, air);
      thin.gain.setValueAtTime(0.0001, now);
      thin.gain.exponentialRampToValueAtTime(deep ? 0.16 : 0.1, end - 0.05);
      thin.gain.exponentialRampToValueAtTime(0.0001, end + 0.2);
      pulled.connect(thin);
      pulled.start(now);
      pulled.stop(end + 0.3);
      // And under you, the drop.
      const last = deep ? 2.4 : 0.9;
      const drop = context.createOscillator();
      drop.frequency.setValueAtTime(ROOT * 2.2, end - 0.02);
      drop.frequency.exponentialRampToValueAtTime(ROOT * 0.55, end + 0.5);
      const push = context.createWaveShaper();
      push.curve = drive(3);
      const under = gain(0.0001, air);
      under.gain.setValueAtTime(0.0001, end - 0.02);
      under.gain.exponentialRampToValueAtTime(deep ? 0.4 : 0.2, end + 0.02);
      under.gain.exponentialRampToValueAtTime(0.0001, end + last);
      drop.connect(push);
      push.connect(under);
      if (deep) under.connect(wet);
      drop.start(end - 0.02);
      drop.stop(end + last + 0.1);
      if (deep) {
        // Closed over at the bottom, then open again on the other side.
        air.frequency.cancelScheduledValues(now);
        air.frequency.setTargetAtTime(420, end - 0.1, 0.12);
        air.frequency.setTargetAtTime(9000, end + 0.6, 0.7);
      }
    },
  };
}
