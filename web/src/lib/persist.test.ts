import { describe, expect, it } from "vitest";
import { restoreTools } from "./persist";
import type { ToolStates } from "./store";

const base: ToolStates = {
  gear: { size: "0.5", teeth: "12", compressors: "1", auto: true, min: "4", max: "20", smallMin: "3", smallMax: "20" },
  crank: { layout: "Inline", cylinders: "6" },
  wheel: { size: "10" },
  dyno: { rows: [{ sps: "", torque: "" }], mode: "bhp-rpm", kept: [] },
  piston: { distance: "1", pistons: "2", value: "3.106" },
  train: { a: "10", b: "20", c: "", d: "" },
  reverse: { ratio: "1.5", driver: "", middle: "" },
};
const edited = { ...base, gear: { ...base.gear, teeth: "24", auto: false }, wheel: { size: "16" }, dyno: { rows: [{ sps: "100", torque: "50" }], mode: "torque-sps", kept: [{ name: "Run", rows: [{ sps: "1", torque: "2" }] }] } };

describe("restoreTools", () => {
  it("brings back what was typed", () => {
    expect(restoreTools(base, JSON.parse(JSON.stringify(edited)))).toEqual(edited);
  });
  it("gives the defaults for nothing, or for something that is not a save", () => {
    for (const bad of [undefined, null, 7, "x", [], [1, 2]]) expect(restoreTools(base, bad)).toEqual(base);
  });
  it("ignores a field of the wrong kind but keeps its neighbours", () => {
    const got = restoreTools(base, { gear: { teeth: 24, auto: false, compressors: "2" }, wheel: "big" });
    expect(got.gear).toEqual({ ...base.gear, auto: false, compressors: "2" });
    expect(got.wheel).toEqual(base.wheel);
  });
  it("ignores damaged dyno data", () => {
    const got = restoreTools(base, { dyno: { rows: [{ sps: 1, torque: "2" }], mode: "nope", kept: [{ name: 1 }, { name: "ok", rows: [{ sps: "1", torque: "2" }] }] } });
    expect(got.dyno.rows).toEqual(base.dyno.rows);
    expect(got.dyno.mode).toBe("bhp-rpm");
    expect(got.dyno.kept).toEqual([{ name: "ok", rows: [{ sps: "1", torque: "2" }] }]);
  });
  it("keeps only the last six kept runs and drops stray properties", () => {
    const runs = Array.from({ length: 9 }, (_, i) => ({ name: `r${i}`, rows: [{ sps: "1", torque: "2", extra: true }] }));
    const got = restoreTools(base, { dyno: { rows: base.dyno.rows, kept: runs } });
    expect(got.dyno.kept.map(r => r.name)).toEqual(["r3", "r4", "r5", "r6", "r7", "r8"]);
    expect(got.dyno.kept[0].rows[0]).toEqual({ sps: "1", torque: "2" });
  });
});
