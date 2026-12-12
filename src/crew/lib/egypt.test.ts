import { describe, expect, it } from "vitest";

import {
  egyptianMobile,
  formatMobileInput,
  GOVERNORATE_NAMES,
  internationalMobile,
  matchGovernorate,
} from "./egypt";

describe("Egyptian details at checkout", () => {
  it("lists the 27 governorates", () => {
    expect(GOVERNORATE_NAMES).toHaveLength(27);
  });

  it.each([
    ["010 1234 5678", "01012345678"],
    ["01112345678", "01112345678"],
    ["+20 12 1234 5678", "01212345678"],
    ["0020 155 123 4567", "01551234567"],
    ["1012345678", "01012345678"],
  ])("reads %s as a mobile", (typed, national) => {
    expect(egyptianMobile(typed)).toBe(national);
  });

  it.each(["0131234567", "02 2345 6789", "+44 7700 900123", "0101234"])(
    "refuses %s",
    (typed) => {
      expect(egyptianMobile(typed)).toBeNull();
    },
  );

  it("formats for the courier and for typing", () => {
    expect(internationalMobile("01012345678")).toBe("+20 10 1234 5678");
    expect(formatMobileInput("01012345678")).toBe("010 1234 5678");
  });

  it("matches the map's governorate names", () => {
    expect(matchGovernorate("Cairo Governorate")).toBe("Cairo");
    expect(matchGovernorate("Al Jizah")).toBe("Giza");
    expect(matchGovernorate("kafr el sheikh")).toBe("Kafr El Sheikh");
    expect(matchGovernorate("")).toBeUndefined();
  });
});
