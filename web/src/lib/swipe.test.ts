import { describe, expect, it } from "vitest";
import { swipeDirection } from "./swipe";

describe("swipeDirection", () => {
  it("goes to the next tool on a left swipe and the previous on a right swipe", () => {
    expect(swipeDirection(-120, 10)).toBe(1);
    expect(swipeDirection(120, -10)).toBe(-1);
  });
  it("ignores short and mostly vertical drags", () => {
    expect(swipeDirection(-40, 0)).toBe(0);
    expect(swipeDirection(-100, 90)).toBe(0);
    expect(swipeDirection(0, 200)).toBe(0);
  });
});
