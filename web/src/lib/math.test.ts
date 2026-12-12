import { describe, expect, it } from "vitest";
import { calculateSmallGear, calculateCrank, calculateDyno, calculateDynoCurve, dynoPlotCoordinates, formatDynoExportFilename, calculateGear, calculatePiston, calculateWheel, drivenFor, parseDynoPaste, parseNumber, round3, suggestPairs, toothRadius, trainRatio } from "./math";

describe("Go-reference math", () => {
  it("matches gear golden values", () => {
    expect(calculateGear(4)?.offset).toBeCloseTo(-0.2928932188, 9);
    expect(calculateGear(16)?.offset).toBeCloseTo(1.5629154477, 9);
    expect(calculateGear(100)?.compressors).toBe(15);
    expect(calculateGear(1)).toBeNull();
  });
  it("rounds like Go", () => expect(round3(-0.2928932188)).toBe(-0.293));
  it("keeps wheel compressor behavior separate", () => {
    expect(calculateWheel(10)).toMatchObject({ compressors: 2, centerAngle: 18 });
    expect(calculateWheel(1)).toBeNull();
    expect(calculateWheel(2)).not.toBeNull();
  });
  it("validates crank layouts and piston inputs", () => {
    expect(calculateCrank("V", 5)?.phases).toEqual([0, 120, 240]);
    expect(calculateCrank("Boxer", 5)?.phases).toEqual([0, 120, 240]);
    expect(calculateCrank("Boxer", 6)?.phases).toEqual([0, 120, 240]);
    expect(calculatePiston(2, 2, 3.106)).toBe(3.106);
  });
  it("skips incomplete and negative-SPS dyno rows", () => {
    const points = calculateDyno([{ sps: "10", torque: "20" }, { sps: "-1", torque: "4" }, { sps: "", torque: "2" }]);
    expect(points).toHaveLength(2);
    expect(points[0]).toEqual({ sps: 0, torque: 0, rpm: 0, bhp: 0 });
  });
  it("skips dyno rows whose derived values overflow", () => {
    const points = calculateDyno([{ sps: "1.7976931348623157e+308", torque: "1" }, { sps: "10", torque: "1.7976931348623157e+308" }]);
    expect(points).toEqual([{ sps: 0, torque: 0, rpm: 0, bhp: 0 }]);
  });
  it("maps both dyno graph modes to their correct axes", () => {
    const points = calculateDyno([{ sps: "10", torque: "4" }, { sps: "20", torque: "8" }]);
    expect(dynoPlotCoordinates(points, "bhp-rpm")[1]).toMatchObject({ x: 38.4, y: points[1].bhp });
    expect(dynoPlotCoordinates(points, "torque-sps")[1]).toEqual({ x: 10, y: 4 });
  });
  it("samples a bounded smooth dyno curve in torque/SPS mode", () => {
    const points = calculateDyno([{ sps: "10", torque: "0" }, { sps: "20", torque: "12" }, { sps: "30", torque: "4" }, { sps: "40", torque: "20" }]);
    const curve = calculateDynoCurve(points, "torque-sps");
    expect(curve.length).toBeGreaterThan(points.length);
    for (let i = 0; i < curve.length; i++) {
      expect(Number.isFinite(curve[i].x) && Number.isFinite(curve[i].y)).toBe(true);
    }
    const xs = points.map(p => p.sps), ys = points.map(p => p.torque);
    for (const sample of curve) {
      const segment = Math.min(xs.length - 2, Math.max(0, xs.findIndex((x, i) => i < xs.length - 1 && sample.x >= x && sample.x <= xs[i + 1])));
      expect(sample.y).toBeGreaterThanOrEqual(Math.min(ys[segment], ys[segment + 1]) - 1e-9);
      expect(sample.y).toBeLessThanOrEqual(Math.max(ys[segment], ys[segment + 1]) + 1e-9);
    }
  });

  it("adapts curve sampling to the rendered pixel size", () => {
    const points = calculateDyno([
      { sps: "10", torque: "20" }, { sps: "20", torque: "8" },
      { sps: "30", torque: "18" }, { sps: "40", torque: "12" },
    ]);
    const small = calculateDynoCurve(points, "bhp-rpm", 160, 80);
    const large = calculateDynoCurve(points, "bhp-rpm", 1600, 800);
    expect(large.length).toBeGreaterThan(small.length);
    expect(large.every(point => Number.isFinite(point.x) && Number.isFinite(point.y))).toBe(true);
  });

  it("formats compact local-time export names and same-second suffixes", () => {
    const date = new Date(2026, 9, 22, 22, 55, 10);
    expect(formatDynoExportFilename(date)).toBe("dyno-26-10-22-22-55-10.png");
    expect(formatDynoExportFilename(date, 1)).toBe("dyno-26-10-22-22-55-10-01.png");
  });
});

describe("gear trains and reverse lookup", () => {
  it("multiplies stage reductions", () => {
    expect(trainRatio([[10, 20]])).toBe(2);
    expect(trainRatio([[10, 20], [12, 36]])).toBe(6);
    expect(trainRatio([])).toBeNull();
    expect(trainRatio([[0, 20]])).toBeNull();
  });
  it("matches the gear offset through the tooth radius", () => {
    for (const teeth of [4, 12, 24]) expect(toothRadius(teeth)! - 1).toBeCloseTo(calculateGear(teeth)!.offset, 9);
    expect(toothRadius(2)).toBeNull();
  });
  it("suggests the closest small gear pairs first", () => {
    const [best] = suggestPairs(1.5, 4, 60, 5);
    expect(best.ratio).toBe(1.5);
    expect(best.driver + best.driven).toBe(10); // 4:6 beats 6:9, 8:12 ...
    expect(suggestPairs(-1, 4, 60, 5)).toEqual([]);
  });
  it("finds driven gears for a fixed driver", () => {
    expect(drivenFor(12, 3, 4, 200, 3)[0]).toEqual({ driver: 12, driven: 36, ratio: 3 });
    expect(drivenFor(0, 3, 4, 200, 3)).toEqual([]);
  });
});

describe("input parsing", () => {
  it("accepts decimal commas and rejects blanks", () => {
    expect(parseNumber("1,5")).toBe(1.5);
    expect(parseNumber("  ")).toBeNaN();
    expect(parseNumber("abc")).toBeNaN();
  });
  it("imports dyno pairs from spreadsheet text and skips headers", () => {
    expect(parseDynoPaste("SPS\tTorque\n10\t8\n20;12\n30 9\nbad line\n40,7")).toEqual([
      { sps: "10", torque: "8" }, { sps: "20", torque: "12" }, { sps: "30", torque: "9" }, { sps: "40", torque: "7" },
    ]);
    expect(parseDynoPaste("10,5")).toEqual([{ sps: "10", torque: "5" }]);
    expect(parseDynoPaste("")).toEqual([]);
  });
});

describe("small gears", () => {
  it("matches the 0.3 and 0.15 formulas", () => {
    expect(calculateSmallGear("0.3", 10)).toEqual({ primary: 54, reflected: 72, compression: 1 });
    expect(calculateSmallGear("0.15", 20)).toEqual({ primary: 72, reflected: 81, compression: 1 });
    expect(calculateSmallGear("0.3", 3)!.compression).toBeCloseTo(0.3);
    expect(calculateSmallGear("0.15", 10)!.compression).toBeCloseTo(0.5);
  });
  it("rejects teeth outside the size's range", () => {
    expect(calculateSmallGear("0.3", 11)).toBeNull();
    expect(calculateSmallGear("0.15", 21)).toBeNull();
    expect(calculateSmallGear("0.15", 2)).toBeNull();
  });
});
