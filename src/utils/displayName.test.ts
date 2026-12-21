import { describe, expect, it } from "vitest";
import { displayName } from "./displayName";

describe("displayName", () => {
  it("brings shouted and mixed catalogue names to one title case", () => {
    expect(displayName("TOO MANY TABS Hoodie")).toBe("Too Many Tabs Hoodie");
    expect(displayName("Lost In The Frequency Hoodie")).toBe(
      "Lost in the Frequency Hoodie",
    );
    expect(displayName("TIME DOESN'T EXIST HERE")).toBe(
      "Time Doesn't Exist Here",
    );
  });

  it("leaves emails, codes and single tokens alone", () => {
    expect(displayName("ada@crewww.test")).toBe("ada@crewww.test");
    expect(displayName("MIND-03-PSYCHEDELIC-HOODIE-XL")).toBe(
      "MIND-03-PSYCHEDELIC-HOODIE-XL",
    );
    expect(displayName("XL")).toBe("XL");
  });
});
