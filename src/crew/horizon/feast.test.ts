import { describe, expect, it } from "vitest";
import book from "../data/hole.json";
import { createFeast } from "./feast";

const run = (most: 1 | 2, seconds: number) => {
  const feast = createFeast({ most });
  const seen: { time: number; meals: ReturnType<typeof feast.at> }[] = [];
  for (let time = 0; time < seconds; time += 0.1)
    seen.push({ time, meals: feast.at(time) });
  return seen;
};

describe("what the hole eats", () => {
  it("never has more on the way than it was allowed", () => {
    for (const most of [1, 2] as const) {
      const counts = run(most, 120).map(({ meals }) => meals.length);
      expect(Math.max(...counts)).toBe(most);
    }
  });

  it("takes something from all five prints before a second helping", () => {
    expect(new Set(book.meals.slice(0, 5).map((meal) => meal.print)).size).toBe(
      5,
    );
    const cells = run(1, 60).flatMap(({ meals }) => meals.map((m) => m.cell));
    expect([...new Set(cells)].slice(0, 5)).toEqual([0, 1, 2, 3, 4]);
  });

  it("only ever comes nearer, and ends straight behind the hole", () => {
    const first = run(2, 12)
      .flatMap(({ meals }) => meals)
      .filter((meal) => meal.cell === 0)
      .map((meal) => Math.hypot(meal.x, meal.y));
    expect(first.length).toBeGreaterThan(50);
    first.reduce((before, now) => {
      expect(now).toBeLessThanOrEqual(before + 1e-6);
      return now;
    });
    expect(first.at(-1)).toBeLessThan(1);
  });

  it("leaves its colour behind once", () => {
    const feast = createFeast({ most: 1 });
    let colours = 0;
    for (let time = 0; time < 12.4; time += 0.1) {
      feast.at(time);
      if (feast.swallowed()) colours += 1;
    }
    expect(colours).toBe(1);
  });

  it("has no queue waiting after a minute in another tab", () => {
    const feast = createFeast({ most: 2 });
    for (let time = 0; time < 5; time += 0.1) feast.at(time);
    expect(feast.at(70)).toHaveLength(0);
    expect(feast.at(71.2).length).toBeLessThanOrEqual(1);
  });

  it("takes what is thrown in, from where it was thrown", () => {
    const feast = createFeast({ most: 1 });
    feast.at(0);
    feast.throwIn(0, Math.PI);
    const [meal] = feast.at(0.1);
    expect(meal!.x).toBeLessThan(-5);
    expect(Math.abs(meal!.y)).toBeLessThan(2);
  });
});
