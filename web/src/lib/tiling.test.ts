import { afterEach, describe, expect, it } from "vitest";
import { arrange, automatic, AUTO_MIN_HEIGHT, current, drag, dropped, fits, GAP, MIN_HEIGHT, MIN_WIDTH, read, reconcile, resize, seams, setCompactTiling, targets, write, type Drop, type Rect } from "./tiling";

const tree = (text: string) => read(text)!;

// These cases mirror the tests in desktop/src/tiling.rs.
describe("tiling", () => {
  afterEach(() => setCompactTiling(false));

  it("reads layouts back and refuses damage", () => {
    for (const text of ["3", "r(0,1)", "r(0,c(3,r(4,5)),6)"]) expect(write(tree(text))).toBe(text);
    expect(write(tree("r(0,r(1,2))"))).toBe("r(0,1,2)");
    for (const bad of ["", "r(", "r()", "r(0,0)", "x(1)", "r(0,1))", "r(0;1)"]) expect(read(bad), bad).toBeNull();
    expect(read("c(".repeat(100_000))).toBeNull();
  });

  it("drops on every side", () => {
    const row = tree("r(0,1,2)"), drop = (d: Drop) => write(dropped(row, 2, d));
    expect(drop({ kind: "beside", target: 0, side: "left" })).toBe("r(2,0,1)");
    expect(drop({ kind: "beside", target: 0, side: "top" })).toBe("r(c(2,0),1)");
    expect(drop({ kind: "beside", target: 0, side: "bottom" })).toBe("r(c(0,2),1)");
    expect(drop({ kind: "edge", side: "top" })).toBe("c(2,r(0,1))");
    expect(drop({ kind: "edge", side: "bottom" })).toBe("c(r(0,1),2)");
    expect(drop({ kind: "edge", side: "left" })).toBe("r(2,0,1)");
    expect(drop({ kind: "swap", target: 0 })).toBe("r(2,1,0)");
    expect(drop({ kind: "beside", target: 2, side: "top" })).toBe("r(0,1,2)");
  });

  it("fills the page without overlapping", () => {
    const [rects, page] = arrange(tree("r(0,c(1,r(2,3)))"), MIN_HEIGHT, 1600, 900);
    expect(page).toBe(900);
    rects.forEach(([, a], i) => {
      expect(a.width).toBeGreaterThanOrEqual(MIN_WIDTH);
      expect(a.height).toBeGreaterThanOrEqual(MIN_HEIGHT);
      expect(a.x + a.width).toBeLessThanOrEqual(1600 - GAP + 0.01);
      expect(a.y + a.height).toBeLessThanOrEqual(900 - GAP + 0.01);
      for (const [, b] of rects.slice(i + 1))
        expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y).toBe(true);
    });
    expect(arrange(tree("c(0,1,2,3)"), MIN_HEIGHT, 800, 600)[1]).toBeGreaterThan(600);
  });

  it("finds the side under the pointer while dragging", () => {
    const dragTo = (tool: number, point: [number, number]) => { const r = drag("", [0, 1], [1200, 800], tool, point, null); return r && write(r[0]); };
    expect(dragTo(0, [900, 750])).toBe("c(1,0)");
    expect(dragTo(0, [900, 40])).toBe("c(0,1)");
    expect(dragTo(1, [40, 400])).toBe("r(1,0)");
    expect(dragTo(0, [300, 795])).toBe("c(1,0)");
    // Staying on itself, even on its title, changes nothing.
    expect(dragTo(0, [300, 22])).toBeNull();
    // Too narrow for two side by side: the screen's left edge does nothing.
    expect(drag("c(0,1)", [0, 1], [500, 800], 1, [3, 400], null)).toBeNull();
    // A side that does not fit gives way to the next nearest one.
    const next = drag("c(0,1)", [0, 1], [500, 800], 1, [40, 120], null);
    expect(next && write(next[0])).toBe("c(1,0)");
  });

  it("holds the shown spot until it is clearly left", () => {
    const rects: Array<[number, Rect]> = [[0, { x: 0, y: 0, width: 0, height: 0 }], [1, { x: 400, y: 0, width: 400, height: 400 }]];
    const top: Drop = { kind: "beside", target: 1, side: "top" }, left: Drop = { kind: "beside", target: 1, side: "left" };
    const first = (point: [number, number], held: Drop | null) => targets(rects, 900, 500, 0, point, held)[0];
    expect(first([430, 40], null)).toEqual(left);
    expect(first([430, 40], top)).toEqual(top);
    expect(first([420, 200], top)).toEqual(left);
  });

  it("moves borders and only their neighbours", () => {
    const order = [0, 1, 2], size: [number, number] = [1208, 800];
    const widths = (layout: string) => { const [t, leaf] = current(layout, order, size[0])!; return arrange(t, leaf, size[0], size[1])[0].map(([, r]) => r.width); };
    expect(seams("r(0,1,2)", order, size)).toHaveLength(2);
    expect(widths("r(0,1,2)")).toEqual([392, 392, 392]);
    const wider = resize("r(0,1,2)", order, size, 0, 50)!;
    expect(widths(wider)).toEqual([442, 342, 392]);
    expect(write(tree(wider))).toBe(wider);
    // Neither neighbour goes below the smallest width.
    expect(widths(resize("r(0,1,2)", order, size, 0, 5000)!)).toEqual([484, MIN_WIDTH, 392]);
    expect(resize("r(0,1,2)", order, size, 2, 5)).toBeNull();
  });

  it("keeps resized shares through moves and refuses damaged ones", () => {
    const sized = tree("r(0:600,c(1,2):300)");
    expect(write(sized)).toBe("r(0:600,c(1,2):300)");
    expect(write(dropped(sized, 1, { kind: "swap", target: 0 }))).toBe("r(1:600,c(0,2):300)");
    for (const bad of ["r(0:,1)", "r(0:0,1)", "r(0:x,1)", "0:5", "r(0:99999999999,1)"]) expect(read(bad), bad).toBeNull();
  });

  it("follows the open tools", () => {
    expect(reconcile("r(0,c(1,2))", [0, 2])).toBe("r(0,2)");
    expect(reconcile("0", [0, 4])).toBe("r(0,4)");
    expect(reconcile("r(0,1)", [0, 1, 4])).toBe("r(0,c(1,4))");
    expect(reconcile("r(0:1500,1:500)", [0, 1, 4])).toBe("r(0:750,4:750,1:500)");
    expect(reconcile("c(0,1)", [])).toBe("");
    expect(reconcile("", [0, 1])).toBe("");
    const [shown, height] = current("c(0,1)", [2, 3], 1200)!;
    expect([write(shown), height]).toEqual(["r(2,3)", AUTO_MIN_HEIGHT]);
  });

  it("builds the automatic grid", () => {
    const grid = (order: number[], width: number) => write(automatic(order, width)!);
    expect(grid([0, 1, 2, 3], 1800)).toBe("c(r(0,1),r(2,3))");
    expect(grid([0, 1, 2], 800)).toBe("c(r(0,1),2)");
    expect(grid([0, 1, 2], 300)).toBe("c(0,1,2)");
    expect(automatic([], 900)).toBeNull();
  });

  it("gives bigger text roomier tiles: fewer columns and taller minimums", () => {
    setCompactTiling(true, 1);
    expect(write(automatic([0, 1, 2, 3], 1196)!)).toBe("r(0,1,2,3)");
    const [, usual] = current("", [0, 1], 900)!;
    setCompactTiling(true, 1.4);
    expect(write(automatic([0, 1, 2, 3], 1196)!)).toBe("c(r(0,1,2),3)");
    expect(write(automatic([0, 1, 2, 3], 1000)!)).toBe("c(r(0,1),r(2,3))");
    expect(current("", [0, 1], 900)![1]).toBeGreaterThan(usual);
    expect(fits(tree("r(0,1,2,3)"), 1196)).toBe(false);
    setCompactTiling(true, 0.8); // never smaller than the usual phone sizes
    expect(fits(tree("r(0,1,2)"), 836)).toBe(true);
    setCompactTiling(false, 2); // a computer ignores the scale
    expect(fits(tree("r(0,1,2)"), 836)).toBe(false);
  });

  it("uses compact widths for free three-column phone layouts", () => {
    setCompactTiling(true);
    const phone = automatic([0, 1, 2], 836)!;
    expect(write(phone)).toBe("r(0,1,2)");
    const [tiles] = arrange(phone, 200, 836, 406);
    expect(tiles).toHaveLength(3);
    expect(tiles.every(([, rect]) => rect.width >= 240)).toBe(true);
    expect(fits(tree("r(0,1,2)"), 836)).toBe(true);
    expect(write(automatic([0, 1, 2], 751)!)).toBe("c(r(0,1),2)");
    expect(write(automatic([0, 1, 2], 752)!)).toBe("r(0,1,2)");
    expect(write(automatic([0, 1, 2, 3], 836)!)).toBe("c(r(0,1,2),3)");
    const rearranged = drag("c(r(0,1),2)", [0, 1, 2], [836, 406], 2, [400, 100], null);
    expect(rearranged && write(rearranged[0])).toBe("r(0,2,1)");
    setCompactTiling(false);
    expect(fits(tree("r(0,1,2)"), 836)).toBe(false); // Desktop keeps its wider minimum.
  });
});
