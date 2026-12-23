import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  beginAttempt,
  clearDraft,
  endAttempt,
  readAttempt,
  readDraft,
  samePieces,
  saveDraft,
  settleAttempt,
} from "./checkoutAttempt";

beforeEach(() => {
  window.sessionStorage.clear();
  endAttempt();
});

describe("one try at buying", () => {
  it("keeps its key through retries and reloads, until it is over", () => {
    const key = beginAttempt();
    expect(key.length).toBeGreaterThanOrEqual(32);
    expect(readAttempt()).toEqual({ key, unsure: true });
    expect(beginAttempt()).toBe(key);
    settleAttempt();
    expect(readAttempt()).toEqual({ key, unsure: false });
    expect(beginAttempt()).toBe(key);
    endAttempt();
    expect(readAttempt()).toBeNull();
    expect(beginAttempt()).not.toBe(key);
  });

  it("still holds the key when the browser refuses storage", () => {
    const refuse = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new Error("QuotaExceededError");
      });
    const key = beginAttempt();
    expect(beginAttempt()).toBe(key);
    refuse.mockRestore();
  });

  it("ignores a damaged record", () => {
    window.sessionStorage.setItem("crewww-checkout-attempt", '{"key":"x"}');
    expect(readAttempt()).toBeNull();
  });
});

describe("the typed details", () => {
  const form = (html: string) => {
    const element = document.createElement("form");
    element.innerHTML = html;
    return element;
  };

  it("come back after a reload and go when the order is placed", () => {
    saveDraft(
      form(
        '<input name="firstName" value="Mona"><input name="city" value="Dokki"><input name="payment" value="on">',
      ),
    );
    expect(readDraft()).toEqual({ firstName: "Mona", city: "Dokki" });
    clearDraft();
    expect(readDraft()).toEqual({});
  });

  it("keeps an address that is hidden while a saved one is chosen", () => {
    saveDraft(form('<input name="address" value="12 Test Street">'));
    saveDraft(form('<input name="firstName" value="Mona">'));
    expect(readDraft()).toEqual({
      firstName: "Mona",
      address: "12 Test Street",
    });
  });
});

it("tells the same cart from a changed one, in any order", () => {
  const a = { size: "M", color: "Black", quantity: 1 };
  const b = { size: "L", color: "White", quantity: 2 };
  expect(samePieces([a, b], [b, a])).toBe(true);
  expect(samePieces([a], [a, b])).toBe(false);
  expect(samePieces([a], [{ ...a, quantity: 2 }])).toBe(false);
});
