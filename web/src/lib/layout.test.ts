import { describe, expect, it } from "vitest";
import { shellFor } from "./layout";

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
  it("keeps the desktop shell for a tablet", () => {
    expect(shellFor({ width: 1024, height: 768 }, "auto")).toEqual({ phone: false, shape: "landscape" });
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
