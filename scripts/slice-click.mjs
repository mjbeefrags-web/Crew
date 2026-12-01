#!/usr/bin/env node
/**
 * Cut a short, frame-accurate MP3 slice for the site's click sound.
 *
 * Why this exists: the click is taken from a local track the owner owns, and
 * there is no ffmpeg on this machine. MP3 frames are self-contained, so we can
 * copy whole frames instead of re-encoding — the slice starts on a frame
 * boundary and stays a valid MP3 file.
 *
 * Usage:
 *   node scripts/slice-click.mjs --source "C:/Users/me/Music/astroworld/STARGAZING.mp3" \
 *     --at 3:42 --duration 0.5 --out public/audio/click.mp3
 *
 * `--at` accepts seconds ("222.5") or m:ss / h:mm:ss. Re-run it whenever the
 * timestamp changes; only `src/config/sound.ts` may need a matching offset.
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const BITRATES = {
  // MPEG 1 Layer III
  1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0],
  // MPEG 2 / 2.5 Layer III
  2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0],
};
const SAMPLE_RATES = {
  1: [44100, 48000, 32000],
  2: [22050, 24000, 16000],
  2.5: [11025, 12000, 8000],
};
const SAMPLES_PER_FRAME = 1152;

function parseArgs(argv) {
  const args = { out: "public/audio/click.mp3", duration: "0.5" };
  for (let index = 0; index < argv.length; index += 1) {
    const key = argv[index];
    if (!key.startsWith("--")) continue;
    const value = argv[index + 1];
    if (value === undefined) continue;
    args[key.slice(2)] = value;
    index += 1;
  }
  return args;
}

function toSeconds(value) {
  if (value === undefined) return NaN;
  const parts = String(value).split(":").map(Number);
  if (parts.some((part) => Number.isNaN(part))) return NaN;
  return parts.reduce((total, part) => total * 60 + part, 0);
}

/** Length of an ID3v2 header at the start of the file, if any. */
function id3Size(buffer) {
  if (buffer.length < 10) return 0;
  if (buffer.toString("latin1", 0, 3) !== "ID3") return 0;
  const size =
    ((buffer[6] & 0x7f) << 21) |
    ((buffer[7] & 0x7f) << 14) |
    ((buffer[8] & 0x7f) << 7) |
    (buffer[9] & 0x7f);
  return size + 10;
}

function frameInfo(buffer, offset) {
  if (offset + 4 > buffer.length) return null;
  if (buffer[offset] !== 0xff || (buffer[offset + 1] & 0xe0) !== 0xe0)
    return null;
  const byte1 = buffer[offset + 1];
  const byte2 = buffer[offset + 2];
  const versionBits = (byte1 >> 3) & 0x03; // 3 = MPEG1, 2 = MPEG2, 0 = MPEG2.5
  const layerBits = (byte1 >> 1) & 0x03; // 1 = Layer III
  if (layerBits !== 1) return null;
  const version = versionBits === 3 ? 1 : versionBits === 2 ? 2 : 2.5;
  const bitrateIndex = (byte2 >> 4) & 0x0f;
  const rateIndex = (byte2 >> 2) & 0x03;
  const padding = (byte2 >> 1) & 0x01;
  const bitrateTable = BITRATES[version === 1 ? 1 : 2];
  const bitrate = bitrateTable[bitrateIndex];
  const sampleRate = SAMPLE_RATES[version]?.[rateIndex];
  if (!bitrate || !sampleRate) return null;
  const samples = version === 1 ? SAMPLES_PER_FRAME : SAMPLES_PER_FRAME / 2;
  const length =
    Math.floor(((samples / 8) * bitrate * 1000) / sampleRate) + padding;
  if (length < 24) return null;
  return { length, sampleRate };
}

const args = parseArgs(process.argv.slice(2));
if (!args.source) {
  console.error("Missing --source <file.mp3>. See the header of this script.");
  process.exit(1);
}

const startSeconds = toSeconds(args.at ?? "0");
const durationSeconds = Number(args.duration);
if (!Number.isFinite(startSeconds) || startSeconds < 0) {
  console.error(`--at must be seconds or m:ss, received "${args.at}".`);
  process.exit(1);
}
if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
  console.error(`--duration must be a positive number of seconds.`);
  process.exit(1);
}

const source = resolve(args.source);
const buffer = readFileSync(source);

// Walk the frame headers so the cut lands on a real boundary even with VBR.
const frames = [];
let offset = id3Size(buffer);
while (offset < buffer.length - 4) {
  const info = frameInfo(buffer, offset);
  if (!info) {
    offset += 1;
    continue;
  }
  frames.push({ offset, length: info.length, sampleRate: info.sampleRate });
  offset += info.length;
}
if (!frames.length) {
  console.error("No MP3 frames found. Is this really an MP3 file?");
  process.exit(1);
}

const sampleRate = frames[0].sampleRate;

const firstFrame = Math.min(
  frames.length - 1,
  Math.max(0, Math.round(startSeconds * (sampleRate / SAMPLES_PER_FRAME))),
);
const wanted = Math.max(
  1,
  Math.round(durationSeconds * (sampleRate / SAMPLES_PER_FRAME)),
);
const slice = frames.slice(firstFrame, firstFrame + wanted);

const chunks = slice.map((frame) =>
  buffer.subarray(frame.offset, frame.offset + frame.length),
);
const output = Buffer.concat(chunks);
const outPath = resolve(args.out);
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, output);

const actualSeconds = slice.length * (SAMPLES_PER_FRAME / sampleRate);
console.log(`source      ${source}`);
console.log(`frames      ${frames.length} total, ${slice.length} written`);
console.log(`start       ${startSeconds.toFixed(2)}s (frame ${firstFrame})`);
console.log(`length      ${actualSeconds.toFixed(3)}s at ${sampleRate} Hz`);
console.log(`output      ${outPath} (${(output.length / 1024).toFixed(1)} KB)`);
console.log(
  "hint        leave CLICK_SAMPLE.start at 0: the slice already begins at the cut point",
);
