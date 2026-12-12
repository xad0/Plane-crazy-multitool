import { describe, expect, it } from "vitest";
import { action, type Mods } from "./keys";
import { TOOLS } from "./tools";

const none: Mods = { ctrl: false, alt: false, shift: false, meta: false };
const alt: Mods = { ...none, alt: true };

describe("keyboard shortcuts", () => {
  it("opens each tool with Alt+digit, in sidebar order", () => {
    TOOLS.forEach((t, i) => expect(action(`Digit${i + 1}`, alt)).toEqual({ kind: "tool", id: t.id }));
  });
  it("ignores digits past the last tool", () => {
    expect(action(`Digit${TOOLS.length + 1}`, alt)).toBeNull();
    expect(action("Digit9", alt)).toBeNull();
  });
  it("maps navigation keys", () => {
    expect(action("KeyH", alt)).toEqual({ kind: "home" });
    expect(action("Digit0", alt)).toEqual({ kind: "home" });
    expect(action("KeyE", alt)).toEqual({ kind: "editHome" });
    expect(action("KeyT", alt)).toEqual({ kind: "tools" });
    expect(action("KeyB", alt)).toEqual({ kind: "builds" });
    expect(action("Comma", alt)).toEqual({ kind: "settings" });
  });
  it("searches with Ctrl+K, Cmd+K or Alt+K", () => {
    expect(action("KeyK", { ...none, ctrl: true })).toEqual({ kind: "search" });
    expect(action("KeyK", { ...none, meta: true })).toEqual({ kind: "search" });
    expect(action("KeyK", alt)).toEqual({ kind: "search" });
  });
  it("goes back on a bare Escape only", () => {
    expect(action("Escape", none)).toEqual({ kind: "back" });
    expect(action("Escape", alt)).toBeNull();
    expect(action("Escape", { ...none, ctrl: true })).toBeNull();
  });
  it("leaves browser shortcuts alone", () => {
    for (const code of ["Digit1", "KeyT", "KeyH", "KeyB", "KeyE", "Comma"]) expect(action(code, { ...none, ctrl: true })).toBeNull();
    expect(action("KeyT", none)).toBeNull();
    expect(action("KeyT", { ...alt, ctrl: true })).toBeNull();
    expect(action("KeyT", { ...alt, shift: true })).toBeNull();
  });
  it("leaves Ctrl+L for the picture lock", () => {
    expect(action("KeyL", { ...none, ctrl: true })).toBeNull();
    expect(action("KeyL", alt)).toBeNull();
  });
});
