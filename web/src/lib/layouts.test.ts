import { describe, expect, it } from "vitest";
import { readLayouts, withLayout } from "./layouts";

describe("saved layouts", () => {
  it("replaces a layout with the same name in place", () => {
    const a = { name: "drive", tiles: ["gear" as const], layout: "" };
    const b = { name: "tune", tiles: ["dyno" as const], layout: "" };
    const list = withLayout(withLayout([a], b), { ...a, tiles: ["wheel"] });
    expect(list.map(l => [l.name, l.tiles])).toEqual([["drive", ["wheel"]], ["tune", ["dyno"]]]);
  });

  it("reads stored layouts and drops damage", () => {
    expect(readLayouts(undefined)).toEqual([]);
    expect(readLayouts([null, { name: "" }, { name: "none", tiles: ["nope"] }])).toEqual([]);
    expect(readLayouts([{ name: "ok", tiles: ["gear", "gear", "nope", "crank"], layout: "r(0,1)" }]))
      .toEqual([{ name: "ok", tiles: ["gear", "crank"], layout: "r(0,1)" }]);
    expect(readLayouts([{ name: "bad", tiles: ["gear"], layout: "r(" }])[0].layout).toBe("");
  });
});
