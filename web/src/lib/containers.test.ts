import { describe, expect, it } from "vitest";
import fallback from "../container-fallback.css?raw";
import styles from "../styles.css?raw";
// @ts-expect-error plain script shared with the build step
import { generate, widths } from "../../scripts/container-fallback.mjs";
import { CONTAINER_WIDTHS, widthsFor } from "./containers";

describe("container query fallback", () => {
  it("lists the widths reached", () => {
    expect(widthsFor(300)).toBe("");
    expect(widthsFor(520)).toBe("520");
    expect(widthsFor(1000)).toBe("520 600 760 980");
  });
  it("covers every @container width used in styles.css", () => {
    for (const w of widths(styles) as number[]) expect(CONTAINER_WIDTHS).toContain(w);
  });
  it("keeps container-fallback.css in step with styles.css (run: node scripts/container-fallback.mjs)", () => {
    expect(fallback).toBe(generate(styles));
  });
});
