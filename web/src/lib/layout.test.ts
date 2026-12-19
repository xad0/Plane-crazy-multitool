import { describe, expect, it } from "vitest";
import { baseFontPx, settleSize, shellFor } from "./layout";

describe("shellFor", () => {
  it("treats a phone held upright as portrait", () => {
    expect(shellFor({ width: 390, height: 844 }, "auto")).toEqual({ phone: true, shape: "portrait" });
  });
  it("treats a phone on its side as landscape, and still a phone", () => {
    expect(shellFor({ width: 844, height: 390 }, "auto")).toEqual({ phone: true, shape: "landscape" });
  });
  it("keeps the desktop shell for a big window", () => {
    expect(shellFor({ width: 1280, height: 800 }, "auto")).toEqual({ phone: false, shape: "landscape" });
  });
  it("keeps the desktop shell for a tablet-sized window driven by a mouse", () => {
    expect(shellFor({ width: 1024, height: 768 }, "auto")).toEqual({ phone: false, shape: "landscape" });
  });
  it("gives a touch tablet the touch shell, either way up", () => {
    expect(shellFor({ width: 800, height: 1280, touch: true }, "auto")).toEqual({ phone: true, shape: "portrait" });
    expect(shellFor({ width: 1280, height: 800, touch: true }, "auto")).toEqual({ phone: true, shape: "landscape" });
  });
  it("copes with a tiny screen", () => {
    expect(shellFor({ width: 240, height: 320, touch: true }, "auto")).toEqual({ phone: true, shape: "portrait" });
  });
  it("follows the device when it says how it is held, even with the keyboard shrinking the window", () => {
    expect(shellFor({ width: 412, height: 915, portrait: true }, "auto").shape).toBe("portrait");
    expect(shellFor({ width: 915, height: 412, portrait: false }, "auto").shape).toBe("landscape");
  });
  it("lets the user force a shape, which also gives the phone shell on any window", () => {
    expect(shellFor({ width: 1280, height: 800 }, "portrait")).toEqual({ phone: true, shape: "portrait" });
    expect(shellFor({ width: 390, height: 844 }, "landscape")).toEqual({ phone: true, shape: "landscape" });
  });
});

describe("settleSize", () => {
  const phone = { width: 844, height: 390 };
  it("keeps the old size when the keyboard shortens the window while typing", () => {
    expect(settleSize(phone, { width: 844, height: 200 }, true)).toBe(phone);
  });
  it("follows a real change while typing (split screen or rotation)", () => {
    expect(settleSize(phone, { width: 422, height: 390 }, true)).toEqual({ width: 422, height: 390 });
    expect(settleSize(phone, { width: 390, height: 844 }, true)).toEqual({ width: 390, height: 844 });
  });
  it("follows a window that got taller while typing (keyboard closed, field still focused)", () => {
    expect(settleSize({ width: 844, height: 200 }, phone, true)).toEqual(phone);
  });
  it("follows any change when not typing, and starts from the first size", () => {
    expect(settleSize(phone, { width: 844, height: 200 }, false)).toEqual({ width: 844, height: 200 });
    expect(settleSize(undefined, phone, true)).toEqual(phone);
  });
});

describe("baseFontPx", () => {
  it("runs from 12px on a tiny phone to 21px on a tablet", () => {
    expect(baseFontPx(280)).toBe(12);
    expect(baseFontPx(360)).toBeCloseTo(12.24, 2);
    expect(baseFontPx(456)).toBeCloseTo(15.5, 1);
    expect(baseFontPx(1200)).toBe(21);
  });
  it("never shrinks as the screen grows", () => {
    let last = 0;
    for (let side = 240; side <= 1400; side += 10) { const px = baseFontPx(side); expect(px).toBeGreaterThanOrEqual(last); last = px; }
  });
});
