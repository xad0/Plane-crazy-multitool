import { describe, expect, it } from "vitest";
import { liteFor, looksWeak } from "./perf";

describe("Performance", () => {
  it("Auto picks Lite for little memory, few cores or an old web view", () => {
    expect(looksWeak({ memory: 1 })).toBe(true);
    expect(looksWeak({ memory: 2 })).toBe(true);
    expect(looksWeak({ cores: 4 })).toBe(true);
    expect(looksWeak({ webView: 78 })).toBe(true);
  });
  it("Auto keeps Full for a capable phone and for unknown values", () => {
    expect(looksWeak({ memory: 8, cores: 8, webView: 120 })).toBe(false);
    expect(looksWeak({})).toBe(false);
    expect(looksWeak({ webView: 0 })).toBe(false);
  });
  it("the user's choice beats Auto", () => {
    expect(liteFor("lite", { memory: 8, cores: 8 })).toBe(true);
    expect(liteFor("full", { memory: 1, cores: 2 })).toBe(false);
    expect(liteFor("auto", { memory: 1 })).toBe(true);
  });
});
