import { describe, expect, it } from "vitest";
import { LAWS, pace, TEMPO, type Law } from "./laws";
import { easeIn, gaze, ride } from "./ride";
import { ENTER, JOURNEY } from "./scene";

/** Rides one world the way WorldCanvas does, and says how it went. */
function carry(law: Law, fps = 60) {
  const step = 1 / fps;
  let travel = ENTER;
  let clock = 5;
  let t = 0;
  let touches: number | null = null;
  let touched = 0;
  let back = 0;
  let held = 0;
  const log: { clock: number; speed: number }[] = [];
  while (travel < JOURNEY - 0.13 && t < 60) {
    const now = ride(law, t, clock);
    clock += step * now.rate;
    travel += now.speed * easeIn(travel) * step;
    if (touches !== null && now.touches > touches) touched += 1;
    touches = now.touches;
    if (now.speed < 0) back += 1;
    if (now.stop > 0.9) held += 1;
    log.push({ clock, speed: now.speed });
    t += step;
  }
  return { t, touched, back, held, log };
}

describe("carry me", () => {
  it.each(Object.values(LAWS))(
    "reaches the hole of the %s world in good time, touching things on the way",
    (law) => {
      const { t, touched } = carry(law);
      expect(t).toBeGreaterThan(3.5);
      expect(t).toBeLessThan(8);
      expect(touched).toBeGreaterThan(1);
    },
  );

  it("takes the same time however fast the screen draws", () => {
    for (const law of Object.values(LAWS))
      expect(Math.abs(carry(law, 30).t - carry(law, 120).t)).toBeLessThan(0.8);
  });

  it("stops and goes back with the hourglass, and only there", () => {
    const { back, held } = carry("time");
    expect(held).toBeGreaterThan(10);
    expect(back).toBeGreaterThan(10);
    for (const law of ["eyes", "channels", "beat", "tabs"] as const)
      expect(carry(law).back).toBe(0);
  });

  it("pushes on the beat of the Signal Sea", () => {
    const fastest = carry("beat").log.reduce((a, b) =>
      b.speed > a.speed ? b : a,
    );
    const at = (fastest.clock * TEMPO) % 1;
    expect(Math.min(at, 1 - at)).toBeLessThan(0.05);
  });

  it("looks about gently", () => {
    for (let t = 0; t < 40; t += 0.5)
      expect(Math.abs(gaze("eyes", t).x)).toBeLessThanOrEqual(0.16);
    expect(pace("eyes", 9)).toBe(1);
  });
});
