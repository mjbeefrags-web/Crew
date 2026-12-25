import { describe, expect, it } from "vitest";
import { THINGS, thingsOf } from "./things";

describe("the things that circle a hole", () => {
  it("come one from each piece before a second from any", () => {
    const some = thingsOf([
      "mind-01-psychedelic-hoodie",
      "mind-04-psychedelic-hoodie",
    ]);
    expect(some.slice(0, 2)).toEqual([
      THINGS["mind-01"][0],
      THINGS["mind-04"][0],
    ]);
    expect(new Set(some).size).toBe(some.length);
  });

  it("are nothing for pieces without a print, and never too many", () => {
    expect(thingsOf(["something-else"])).toEqual([]);
    expect(
      thingsOf(Object.keys(THINGS).map((id) => `${id}-psychedelic-hoodie`)),
    ).toHaveLength(8);
  });
});
