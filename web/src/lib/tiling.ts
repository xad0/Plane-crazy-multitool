// Where the Home tiles go. A port of desktop/src/tiling.rs, so both apps lay out and save tiles the same way.
// A layout is a tree of rows and columns with tools as leaves, written like `r(0,c(3,4))`.
// A part the user resized carries its share of the space, as in `r(0:600,1:300)`.
// Tools are numbered in TOOLS order: gear 0, crank 1, wheel 2, dyno 3, piston 4, train 5, reverse 6.

/** Space around and between tiles, in pixels. */
export const GAP = 8;
export const MIN_WIDTH = 300;
/** Smallest tile height in a layout the user arranged, and in the automatic grid. */
export const MIN_HEIGHT = 260;
export const AUTO_MIN_HEIGHT = 380;
/** A sideways phone has less room in both dimensions, so tiles may be smaller. */
const COMPACT_MIN_WIDTH = 240;
const COMPACT_MIN_HEIGHT = 200;
const COMPACT_AUTO_MIN_HEIGHT = 280;
let compact = false;
let scale = 1;
/**
 * Switches the minimum tile dimensions between a computer window and a sideways phone. On a phone, `textScale` (1 at the
 * usual phone text size, more on a tablet or with a bigger Interface size) makes tiles wider and taller in step with
 * their text, so big text gets fewer, roomier columns instead of cramped ones.
 */
export const setCompactTiling = (on: boolean, textScale = 1) => { compact = on; scale = on ? Math.max(1, textScale) : 1; };
const px = (value: number) => Math.round(value * scale);
const AUTO_COLUMN = 370;
const COMPACT_AUTO_COLUMN = 250;
/** How close to the screen's edge a drop spans the whole side. */
const EDGE = 14;
/** The share of a part that was never resized. */
const EVEN = 1000;
/** A typical window, for choosing how to split a tile before its size is known. */
const NOMINAL: [number, number] = [1.6, 1];
/** How much nearer another spot must be before it replaces the current one, as a share of the tile. */
const STICK = 0.08;
/** Half the size of a tile's middle, where dropping swaps. */
const MIDDLE = 0.2;

export type Leaf = { leaf: number };
export type Split = { row: boolean; children: Part[] };
export type Node = Leaf | Split;
type Part = { share: number; node: Node };
export type Rect = { x: number; y: number; width: number; height: number };
export type Side = "left" | "right" | "top" | "bottom";
export type Drop = { kind: "swap"; target: number } | { kind: "beside"; target: number; side: Side } | { kind: "edge"; side: Side };
export type Seam = { row: boolean; area: Rect; path: number[]; after: number; split: Rect };

const isLeaf = (node: Node): node is Leaf => "leaf" in node;
const sideRow = (side: Side) => side === "left" || side === "right";
const sideBefore = (side: Side) => side === "left" || side === "top";
export const sameDrop = (a: Drop | null | undefined, b: Drop | null | undefined) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

export function leaves(node: Node): number[] {
  return isLeaf(node) ? [node.leaf] : node.children.flatMap(p => leaves(p.node));
}

export function write(node: Node): string {
  if (isLeaf(node)) return String(node.leaf);
  const inner = node.children.map(p => (p.share === EVEN ? write(p.node) : `${write(p.node)}:${p.share}`));
  return `${node.row ? "r" : "c"}(${inner.join(",")})`;
}

/** Null for anything damaged, including a tool that appears twice. */
export function read(text: string): Node | null {
  let at = 0;
  const number = (limit: number): number | null => {
    const start = at;
    let out = 0;
    while (at < text.length && text[at] >= "0" && text[at] <= "9") {
      out = out * 10 + (text.charCodeAt(at) - 48);
      if (out > limit) return null;
      at++;
    }
    return at > start ? out : null;
  };
  const parse = (depth: number): Node | null => {
    const c = text[at];
    if ((c === "r" || c === "c") && depth < 16 && text[at + 1] === "(") {
      at += 2;
      const children: Part[] = [];
      for (;;) {
        const node = parse(depth + 1);
        if (!node) return null;
        let share = EVEN;
        if (text[at] === ":") {
          at++;
          const n = number(1_000_000);
          if (n === null || n < 1) return null;
          share = n;
        }
        children.push({ share, node });
        const next = text[at++];
        if (next === ",") continue;
        if (next === ")") break;
        return null;
      }
      return { row: c === "r", children };
    }
    if (c !== undefined && c >= "0" && c <= "9") { const n = number(4_294_967_295); return n === null ? null : { leaf: n }; }
    return null;
  };
  const tree = parse(0);
  if (!tree || at !== text.length) return null;
  const tools = leaves(tree);
  return new Set(tools).size === tools.length ? tidy(tree) : null;
}

/** Merges a split into a parent of the same direction and drops splits of one. */
function tidy(node: Node): Node {
  if (isLeaf(node)) return node;
  const children = node.children.map(p => ({ share: p.share, node: tidy(p.node) }));
  // Nothing here was resized, so a merged line stays in equal parts.
  const untouched = children.every(p => p.share === EVEN && (isLeaf(p.node) || p.node.row !== node.row || p.node.children.every(q => q.share === EVEN)));
  let out: Part[] = [];
  for (const { share, node: child } of children) {
    if (!isLeaf(child) && child.row === node.row) {
      // The merged parts divide the share their group had.
      const total = child.children.reduce((sum, q) => sum + q.share, 0);
      for (const q of child.children) {
        out.push(untouched ? { share: EVEN, node: q.node } : { share: Math.max(1, Math.round((share * q.share) / total)), node: q.node });
      }
    } else out.push({ share, node: child });
  }
  // Parts that are all the same size need no numbers.
  if (out.every((p, i) => i === 0 || p.share === out[i - 1].share)) out = out.map(p => ({ ...p, share: EVEN }));
  return out.length === 1 ? out[0].node : { row: node.row, children: out };
}

function without(node: Node, gone: number): Node | null {
  if (isLeaf(node)) return node.leaf === gone ? null : node;
  const children = node.children.flatMap(p => { const rest = without(p.node, gone); return rest ? [{ share: p.share, node: rest }] : []; });
  return children.length ? tidy({ row: node.row, children }) : null;
}

const relabel = (node: Node, change: (tool: number) => number): Node =>
  isLeaf(node) ? { leaf: change(node.leaf) } : { row: node.row, children: node.children.map(p => ({ share: p.share, node: relabel(p.node, change) })) };

/** Exchanges two tools' places. */
export const swap = (node: Node, a: number, b: number) => relabel(node, t => (t === a ? b : t === b ? a : t));

/** Puts `added` on one side of the leaf `target`. Joining a line of equal parts keeps them equal; otherwise the two divide the target's share. */
function insert(node: Node, target: number, added: number, side: Side): Node {
  if (isLeaf(node)) {
    if (node.leaf !== target) return node;
    const children: Part[] = [{ share: EVEN, node: { leaf: added } }, { share: EVEN, node: { leaf: target } }];
    if (!sideBefore(side)) children.reverse();
    return { row: sideRow(side), children };
  }
  const at = node.children.findIndex(p => isLeaf(p.node) && p.node.leaf === target);
  if (at >= 0 && node.row === sideRow(side) && node.children.every(p => p.share === EVEN)) {
    const children = [...node.children];
    children.splice(sideBefore(side) ? at : at + 1, 0, { share: EVEN, node: { leaf: added } });
    return { row: node.row, children };
  }
  return { row: node.row, children: node.children.map(p => ({ share: p.share, node: insert(p.node, target, added, side) })) };
}

/** The layout after dropping `tool`. A drop that changes nothing returns it as is. */
export function dropped(node: Node, tool: number, drop: Drop): Node {
  let out = node;
  if (drop.kind === "swap") out = swap(node, tool, drop.target);
  else if (drop.kind === "beside") {
    if (drop.target !== tool) { const rest = without(node, tool); if (rest) out = insert(rest, drop.target, tool, drop.side); }
  } else {
    const rest = without(node, tool);
    if (rest) {
      const children: Part[] = [{ share: EVEN, node: { leaf: tool } }, { share: EVEN, node: rest }];
      if (!sideBefore(drop.side)) children.reverse();
      out = { row: sideRow(drop.side), children };
    }
  }
  return tidy(out);
}

function smallest(node: Node, leafHeight: number): [number, number] {
  if (isLeaf(node)) return [compact ? px(COMPACT_MIN_WIDTH) : MIN_WIDTH, leafHeight];
  let w = 0, h = 0;
  for (const p of node.children) {
    const [cw, ch] = smallest(p.node, leafHeight);
    if (node.row) { w += cw; h = Math.max(h, ch); } else { w = Math.max(w, cw); h += ch; }
  }
  const gaps = GAP * (node.children.length - 1);
  return node.row ? [w + gaps, h] : [w, h + gaps];
}

export const fits = (node: Node, width: number) => smallest(node, MIN_HEIGHT)[0] + 2 * GAP <= width;

/** Parts in proportion to their weights, except that nothing goes below its minimum. */
function share(total: number, parts: Array<[weight: number, minimum: number]>): number[] {
  const fixed = parts.map(() => false);
  for (;;) {
    let taken = 0, weight = 0;
    parts.forEach(([w, m], i) => { if (fixed[i]) taken += m; else weight += w; });
    const unit = (total - taken) / Math.max(weight, 1);
    let changed = false;
    parts.forEach(([w, m], i) => { if (!fixed[i] && m > w * unit) { fixed[i] = true; changed = true; } });
    if (!changed) return parts.map(([w, m], i) => (fixed[i] ? m : w * unit));
  }
}

function sizes(split: Split, area: Rect, leafHeight: number): number[] {
  const parts = split.children.map((p): [number, number] => { const [w, h] = smallest(p.node, leafHeight); return [p.share, split.row ? w : h]; });
  return share((split.row ? area.width : area.height) - GAP * (split.children.length - 1), parts);
}

/** The strip of `area` that starts `offset` along a row or column. */
const part = (row: boolean, area: Rect, offset: number, size: number): Rect =>
  row ? { ...area, x: area.x + offset, width: size } : { ...area, y: area.y + offset, height: size };

function place(node: Node, area: Rect, leafHeight: number, out: Array<[number, Rect]>) {
  if (isLeaf(node)) { out.push([node.leaf, area]); return; }
  let offset = 0;
  sizes(node, area, leafHeight).forEach((size, i) => { place(node.children[i].node, part(node.row, area, offset, size), leafHeight, out); offset += size + GAP; });
}

function seamsOf(node: Node, area: Rect, leafHeight: number, path: number[], out: Seam[]) {
  if (isLeaf(node)) return;
  let offset = 0;
  sizes(node, area, leafHeight).forEach((size, i) => {
    if (i > 0) out.push({ row: node.row, area: part(node.row, area, offset - GAP, GAP), path: [...path], after: i - 1, split: area });
    seamsOf(node.children[i].node, part(node.row, area, offset, size), leafHeight, [...path, i], out);
    offset += size + GAP;
  });
}

/** The grid used until the user arranges something, as wide as the window allows. */
export function automatic(order: number[], width: number): Node | null {
  const desiredFit = Math.floor(width / (compact ? px(COMPACT_AUTO_COLUMN) : AUTO_COLUMN));
  const minimumFit = compact ? Math.floor((width - GAP) / (px(COMPACT_MIN_WIDTH) + GAP)) : desiredFit;
  const fit = Math.max(1, Math.min(desiredFit, minimumFit));
  // Four tiles look better as two by two than as three and one.
  const columns = order.length === 4 && fit >= 2 && !compact ? 2 : Math.max(1, Math.min(order.length, fit));
  const lines: Part[] = [];
  for (let i = 0; i < order.length; i += columns)
    lines.push({ share: EVEN, node: { row: true, children: order.slice(i, i + columns).map(t => ({ share: EVEN, node: { leaf: t } })) } });
  return lines.length ? tidy({ row: false, children: lines }) : null;
}

/** The tree to show and the smallest tile height for it: the saved layout when it matches the open tools and fits the width, otherwise the automatic grid. */
export function current(layout: string, order: number[], width: number): [Node, number] | null {
  const tree = read(layout);
  if (tree) {
    const mine = [...leaves(tree)].sort((a, b) => a - b), open = [...order].sort((a, b) => a - b);
    if (mine.length === open.length && mine.every((t, i) => t === open[i]) && fits(tree, width)) return [tree, compact ? px(COMPACT_MIN_HEIGHT) : MIN_HEIGHT];
  }
  const auto = automatic(order, width);
  return auto ? [auto, compact ? px(COMPACT_AUTO_MIN_HEIGHT) : AUTO_MIN_HEIGHT] : null;
}

const inside = (width: number, page: number): Rect => ({ x: GAP, y: GAP, width: width - 2 * GAP, height: page - 2 * GAP });

/** Tile rectangles and the height of the whole page, which may need scrolling. */
export function arrange(tree: Node, leafHeight: number, width: number, height: number): [Array<[number, Rect]>, number] {
  const page = Math.max(height, smallest(tree, leafHeight)[1] + 2 * GAP), out: Array<[number, Rect]> = [];
  place(tree, inside(width, page), leafHeight, out);
  return [out, page];
}

/** The draggable borders of what is shown. */
export function seams(layout: string, order: number[], [width, height]: [number, number]): Seam[] {
  const out: Seam[] = [], shown = current(layout, order, width);
  if (shown) seamsOf(shown[0], inside(width, arrange(shown[0], shown[1], width, height)[1]), shown[1], [], out);
  return out;
}

/** The layout after moving border number `index` by `delta` pixels. Only the two parts beside it change, and neither goes below its smallest size. */
export function resize(layout: string, order: number[], size: [number, number], index: number, delta: number): string | null {
  const seam = seams(layout, order, size)[index], shown = current(layout, order, size[0]);
  if (!seam || !shown) return null;
  const [tree, leafHeight] = shown;
  let node: Node = tree;
  for (const i of seam.path) { if (isLeaf(node) || !node.children[i]) return null; node = node.children[i].node; }
  if (isLeaf(node)) return null;
  const split = node, px = sizes(split, seam.split, leafHeight);
  const least = (i: number) => { const [w, h] = smallest(split.children[i].node, leafHeight); return split.row ? w : h; };
  const [a, b] = [seam.after, seam.after + 1];
  const moved = Math.min(Math.max(delta, Math.min(least(a) - px[a], 0)), Math.max(px[b] - least(b), 0));
  px[a] += moved; px[b] -= moved;
  // Pixel sizes serve as shares, so the parts stay in proportion in any window.
  split.children.forEach((p, i) => { p.share = Math.max(1, Math.round(px[i])); });
  return write(tree);
}

/** What letting go of `tool` at this point of the page could do, best first. `held` is what the preview currently shows. */
export function targets(rects: Array<[number, Rect]>, width: number, page: number, tool: number, [x, y]: [number, number], held: Drop | null): Drop[] {
  if (rects.length < 2) return [];
  const edge = ([[x < EDGE, "left"], [x > width - EDGE, "right"], [y < EDGE, "top"], [y > page - EDGE, "bottom"]] as Array<[boolean, Side]>).find(([near]) => near);
  if (edge) return [{ kind: "edge", side: edge[1] }];
  // The nearest tile, so the gaps between tiles still count.
  const away = (r: Rect) => Math.hypot(Math.max(r.x - x, x - r.x - r.width, 0), Math.max(r.y - y, y - r.y - r.height, 0));
  let best: [number, Rect] | null = null;
  for (const entry of rects) if (!best || away(entry[1]) < away(best[1])) best = entry;
  if (!best) return [];
  const [under, rect] = best;
  if (under === tool || away(rect) > GAP) return [];
  const u = Math.min(Math.max((x - rect.x) / rect.width, 0), 1), v = Math.min(Math.max((y - rect.y) / rect.height, 0), 1);
  const out: Drop[] = ([[u, "left"], [1 - u, "right"], [v, "top"], [1 - v, "bottom"]] as Array<[number, Side]>)
    .map(([distance, side]) => { const drop: Drop = { kind: "beside", target: under, side }; return { distance: distance - (sameDrop(held, drop) ? STICK : 0), drop }; })
    .sort((p, q) => p.distance - q.distance).map(p => p.drop);
  const middle = MIDDLE + (sameDrop(held, { kind: "swap", target: under }) ? STICK : 0);
  if (Math.abs(u - 0.5) < middle && Math.abs(v - 0.5) < middle) out.unshift({ kind: "swap", target: under });
  return out;
}

/** The layout that results from dragging `tool` to a point and the drop that makes it, or null when nothing would change or nothing fits the width. */
export function drag(layout: string, order: number[], [width, height]: [number, number], tool: number, point: [number, number], held: Drop | null): [Node, Drop] | null {
  const shown = current(layout, order, width);
  if (!shown) return null;
  const [tree, leafHeight] = shown, [rects, page] = arrange(tree, leafHeight, width, height);
  // A side that would not fit gives way to the next nearest one.
  for (const drop of targets(rects, width, page, tool, point, held)) {
    const next = dropped(tree, tool, drop);
    if (fits(next, width)) return write(next) === write(tree) ? null : [next, drop];
  }
  return null;
}

/** Each tile's share of a typical window: tool, width and height. */
function spread(node: Node, [w, h]: [number, number], out: Array<[number, number, number]>) {
  if (isLeaf(node)) { out.push([node.leaf, w, h]); return; }
  const total = node.children.reduce((sum, p) => sum + p.share, 0);
  for (const p of node.children) spread(p.node, node.row ? [(w * p.share) / total, h] : [w, (h * p.share) / total], out);
}

/** Keeps a saved layout in step with the open tools: closed ones leave, and a new one takes half of the largest tile. An empty layout stays empty (automatic). */
export function reconcile(layout: string, order: number[]): string {
  let tree = read(layout);
  if (!tree) return "";
  for (const gone of leaves(tree)) {
    if (!order.includes(gone)) { const rest = without(tree, gone); if (!rest) return ""; tree = rest; }
  }
  for (const tool of order) {
    if (leaves(tree).includes(tool)) continue;
    const tiles: Array<[number, number, number]> = [];
    spread(tree, NOMINAL, tiles);
    // The last of equally large tiles, so tools are added towards the end.
    let target: [number, number, number] | null = null;
    for (const tile of tiles) if (!target || tile[1] * tile[2] >= target[1] * target[2]) target = tile;
    if (target) tree = tidy(insert(tree, target[0], tool, target[1] > target[2] ? "right" : "bottom"));
  }
  return write(tree);
}
