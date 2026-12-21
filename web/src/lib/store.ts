import { tick } from "./touch";
import { PERFORMANCES, type Performance } from "./perf";
import { read, reconcile, swap, write } from "./tiling";
import { restoreTools } from "./persist";
import { useSyncExternalStore } from "react";
import type { CrankLayout, DynoGraphMode, GearSize } from "./math";
import type { Accent, ThemeName } from "./theme";
import { isToolId, TOOLS, type ToolId } from "./tools";

// ── Settings (persisted) ──────────────────────────────────────────────────────

export type ChartSize = "small" | "medium" | "large";
/** How the screen is laid out. Auto follows how the phone is held; the others pin portrait or landscape. */
export type Orientation = "auto" | "portrait" | "landscape";
export const ORIENTATIONS: Orientation[] = ["auto", "portrait", "landscape"];
export type Settings = {
  theme: ThemeName; accent: Accent; motion: boolean; pictures: boolean; spin: Record<string, boolean>; orientation: Orientation; phoneFont: boolean; updateCheck: boolean; quickSearch: boolean; uiScale: number; haptics: boolean; keepAwake: boolean; performance: Performance;
  referenceEnabled: boolean; referenceMin: number; referenceMax: number; showDrawing: boolean; chartSize: ChartSize;
  columns: Record<string, boolean>; calculator: Record<string, boolean>;
};
/** Interface size choices, in percent. The phone layouts scale every control with this. */
export const UI_SCALES = [80, 90, 100, 110, 120];
export const defaultSettings: Settings = {
  theme: "catppuccin-mocha", accent: "green", motion: true, pictures: true, orientation: "auto", phoneFont: false, updateCheck: true, quickSearch: true, uiScale: 100, haptics: true, keepAwake: false, performance: "auto",
  spin: { gear: true, crank: true, wheel: true, dyno: true, piston: true, train: true, reverse: true },
  referenceEnabled: true, referenceMin: 4, referenceMax: 20, showDrawing: true, chartSize: "medium",
  columns: { teeth: true, full: true, half: true, offset: true, value: true, compressors: true },
  calculator: { teeth: true, compressors: true, full: true, half: true, offset: true, value: true, warnings: true },
};

// ── Tool inputs (kept in memory so Home tiles and single-tool views share them) ──

export type DynoRow = { sps: string; torque: string };
export type DynoRun = { name: string; rows: DynoRow[] };
export type ToolStates = {
  gear:    { size: GearSize; teeth: string; compressors: string; auto: boolean; min: string; max: string; smallMin: string; smallMax: string };
  crank:   { layout: CrankLayout; cylinders: string };
  wheel:   { size: string };
  dyno:    { rows: DynoRow[]; mode: DynoGraphMode; kept: DynoRun[] };
  piston:  { distance: string; pistons: string; value: string };
  train:   { a: string; b: string; c: string; d: string };
  reverse: { ratio: string; driver: string; middle: string };
};
const blankRows = (): DynoRow[] => Array.from({ length: 5 }, () => ({ sps: "", torque: "" }));
const defaultTools = (settings: Settings): ToolStates => ({
  gear:    { size: "0.5", teeth: "12", compressors: "1", auto: true, min: String(settings.referenceMin), max: String(settings.referenceMax), smallMin: "3", smallMax: "20" },
  crank:   { layout: "Inline", cylinders: "6" },
  wheel:   { size: "10" },
  dyno:    { rows: blankRows(), mode: "bhp-rpm", kept: [] },
  piston:  { distance: "1", pistons: "2", value: "3.106" },
  train:   { a: "10", b: "20", c: "", d: "" },
  reverse: { ratio: "1.5", driver: "", middle: "" },
});

// ── App state ────────────────────────────────────────────────────────────────

export type Screen = "home" | "tool" | "tools" | "builds" | "settings";
/** Saved tool inputs and dyno data. Pinned builds show in the sidebar. */
export type Build = { name: string; tools: Omit<ToolStates, "dyno"> & { dyno: { rows: DynoRow[]; mode: DynoGraphMode } }; pinned: boolean };
export type Pin = { label: string; value: string };
/** A 3D picture held at one view. `turn` is the spin angle it was locked at. */
export type Pose = { turn: number; yaw: number; pitch: number; zoom: number };
export type AppState = {
  screen: Screen; solo: ToolId; editing: boolean; collapsed: boolean;
  tiles: ToolId[]; layout: string; builds: Build[]; settings: Settings; tools: ToolStates;
  pins: Pin[]; last: Pin | null; status: string; locks: Record<string, Pose>;
  /** The tool shown on a phone's Home, where one tool fills the screen. */
  deck: ToolId;
};

const storageKey = "pc-multitool.web.v2", legacyKey = "pc-multitool.web.v1";
export const defaultStatus = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches ? "Tap a value to copy it." : "Click a value to copy it.";
/** A tool's number in a saved layout, the same as in the desktop app. */
export const toIndex = (id: ToolId) => TOOLS.findIndex(t => t.id === id);
const defaultTiles: ToolId[] = ["crank", "wheel", "train", "piston"];

function load(): Pick<AppState, "tiles" | "layout" | "builds" | "settings" | "collapsed" | "pins" | "locks"> & { savedTools: unknown; deck?: ToolId } {
  const base = { savedTools: undefined as unknown, deck: undefined as ToolId | undefined, tiles: defaultTiles, layout: "", builds: [] as Build[], settings: defaultSettings, collapsed: false, pins: [] as Pin[], locks: {} as Record<string, Pose> };
  try {
    // v1 only held settings, so a returning visitor keeps their theme and chart choices.
    const old = JSON.parse(localStorage.getItem(legacyKey) ?? "null");
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? "null");
    const stored = saved?.settings ?? old ?? {};
    const settings: Settings = {
      ...defaultSettings, ...stored,
      columns: { ...defaultSettings.columns, ...stored.columns },
      calculator: { ...defaultSettings.calculator, ...stored.calculator },
      spin: { ...defaultSettings.spin, ...stored.spin },
    };
    if (!ORIENTATIONS.includes(settings.orientation)) settings.orientation = "auto";
    if (!UI_SCALES.includes(settings.uiScale)) settings.uiScale = 100;
    if (!PERFORMANCES.includes(settings.performance)) settings.performance = "auto";
    const tiles = Array.isArray(saved?.tiles) ? saved.tiles.filter(isToolId) : base.tiles;
    const pins = Array.isArray(saved?.pins) ? saved.pins.filter((p: Pin) => typeof p?.label === "string" && typeof p?.value === "string") : [];
    const locks: Record<string, Pose> = {};
    for (const [tool, pose] of Object.entries(saved?.locks ?? {}) as Array<[string, Pose]>)
      if (isToolId(tool) && [pose?.turn, pose?.yaw, pose?.pitch, pose?.zoom].every(Number.isFinite)) locks[tool] = pose;
    const layout = typeof saved?.layout === "string" ? reconcile(saved.layout, tiles.map(toIndex)) : "";
    const builds: Build[] = Array.isArray(saved?.builds) ? saved.builds.filter((b: Build) => typeof b?.name === "string" && b.name && b.tools && Array.isArray(b.tools.dyno?.rows)).map((b: Build) => ({ ...b, pinned: Boolean(b.pinned) })) : [];
    return { tiles, layout, builds, settings, collapsed: Boolean(saved?.collapsed), pins, locks, savedTools: saved?.tools, deck: isToolId(saved?.deck) ? saved.deck : undefined };
  } catch { return base; }
}

const persisted = load();
let state: AppState = {
  screen: "home", solo: "gear", editing: false, collapsed: persisted.collapsed,
  tiles: persisted.tiles, layout: persisted.layout, builds: persisted.builds, settings: persisted.settings, tools: restoreTools(defaultTools(persisted.settings), persisted.savedTools),
  pins: persisted.pins, last: null, status: defaultStatus, locks: persisted.locks, deck: persisted.deck ?? persisted.tiles[0] ?? "gear",
};
const listeners = new Set<() => void>();

function save() {
  try { localStorage.setItem(storageKey, JSON.stringify({ settings: state.settings, tiles: state.tiles, layout: state.layout, builds: state.builds, collapsed: state.collapsed, pins: state.pins, locks: state.locks, tools: state.tools, deck: state.deck })); } catch { /* storage may be blocked */ }
}

export function update(patch: Partial<AppState> | ((s: AppState) => Partial<AppState>)) {
  state = { ...state, ...(typeof patch === "function" ? patch(state) : patch) };
  save();
  listeners.forEach(fn => fn());
}

export const getState = () => state;
export const useApp = () => useSyncExternalStore(cb => { listeners.add(cb); return () => { listeners.delete(cb); }; }, getState);

export const setSettings = (patch: Partial<Settings>) => update(s => ({ settings: { ...s.settings, ...patch } }));
export const setTool = <K extends ToolId>(id: K, patch: Partial<ToolStates[K]>) =>
  update(s => ({ tools: { ...s.tools, [id]: { ...s.tools[id], ...patch } } }));
export const useTool = <K extends ToolId>(id: K) => {
  const app = useApp();
  return [app.tools[id], (patch: Partial<ToolStates[K]>) => setTool(id, patch)] as const;
};

// ── Navigation and status ─────────────────────────────────────────────────────

export const openTool = (id: ToolId) => update({ screen: "tool", solo: id, editing: false });
export const go = (screen: Screen, editing = false) => update({ screen, editing });
export const setDeck = (deck: ToolId) => update({ deck });
export const toggleSidebar = () => update(s => ({ collapsed: !s.collapsed }));

export function toggleTile(id: ToolId) {
  update(s => {
    const tiles = s.tiles.includes(id) ? s.tiles.filter(t => t !== id) : [...s.tiles, id];
    return { tiles, layout: reconcile(s.layout, tiles.map(toIndex)) };
  });
}
export const setLayout = (layout: string) => update({ layout });
export function moveTile(id: ToolId, by: -1 | 1) {
  update(s => {
    const from = s.tiles.indexOf(id), to = from + by;
    if (from < 0 || to < 0 || to >= s.tiles.length) return {};
    const tiles = [...s.tiles];
    [tiles[from], tiles[to]] = [tiles[to], tiles[from]];
    // An arranged layout swaps the two tiles' places too.
    const tree = read(s.layout);
    return { tiles, layout: tree ? write(swap(tree, toIndex(id), toIndex(s.tiles[to]))) : s.layout };
  });
}

// ── Builds ────────────────────────────────────────────────────────────────────

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value));
const snapshot = (tools: ToolStates): Build["tools"] => { const { kept: _kept, ...dyno } = tools.dyno; return clone({ ...tools, dyno }); };

/** Saves the current inputs under a name. The same name replaces. */
export function saveBuild(name: string) {
  const clean = name.trim();
  if (!clean) { say("Give the build a name first."); return false; }
  update(s => {
    const old = s.builds.findIndex(b => b.name === clean), build: Build = { name: clean, tools: snapshot(s.tools), pinned: s.builds[old]?.pinned ?? false };
    return { builds: old >= 0 ? s.builds.map((b, i) => (i === old ? build : b)) : [...s.builds, build] };
  });
  say(`Saved ${clean}`);
  return true;
}
export function loadBuild(index: number) {
  const build = getState().builds[index];
  if (!build) return;
  update(s => ({ tools: { ...s.tools, ...clone(build.tools), dyno: { ...s.tools.dyno, ...clone(build.tools.dyno) } }, screen: "home", editing: false }));
  say(`Loaded ${build.name}`);
}
export const deleteBuild = (index: number) => update(s => ({ builds: s.builds.filter((_, i) => i !== index) }));
export const pinBuild = (index: number) => update(s => ({ builds: s.builds.map((b, i) => (i === index ? { ...b, pinned: !b.pinned } : b)) }));
/** Draws a saved build's dyno run behind the current one. */
export function compareBuild(index: number) {
  const build = getState().builds[index], rows = build?.tools.dyno.rows.filter(r => r.sps.trim() && r.torque.trim());
  if (!build || !rows?.length) { say(`${build?.name ?? "That build"} has no dyno data.`); return; }
  update(s => ({ tools: { ...s.tools, dyno: { ...s.tools.dyno, kept: [...s.tools.dyno.kept.filter(r => r.name !== build.name), { name: build.name, rows: clone(rows) }].slice(-6) } }, screen: "tool", solo: "dyno", editing: false }));
  say(`${build.name} drawn behind the current dyno`);
}

let statusTimer: ReturnType<typeof setTimeout> | undefined;
export function say(message: string) {
  update({ status: message });
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => update({ status: defaultStatus }), 3000);
}

async function writeClipboard(text: string) {
  try {
    if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return true; }
  } catch { /* fall back to the legacy path below */ }
  const el = document.createElement("textarea");
  el.value = text; el.setAttribute("readonly", ""); el.style.cssText = "position:fixed;opacity:0;pointer-events:none";
  document.body.appendChild(el); el.select();
  let ok = false;
  try { ok = document.execCommand("copy"); } catch { ok = false; }
  el.remove();
  return ok;
}

/** Copies `value` and remembers it as the last value, so "Pin last" can keep it. */
export async function copy(value: string, label: string) {
  if (await writeClipboard(value)) { update({ last: { label, value } }); say(`Copied ${value}`); tick(state.settings.haptics); }
  else say("Copy failed: clipboard access was denied");
}
export async function copyText(text: string, what: string) {
  say(await writeClipboard(text) ? `Copied ${what}` : "Copy failed: clipboard access was denied");
}
export function pinLast() {
  const { last, pins } = state;
  if (!last) return say("Copy a value first, then pin it.");
  if (pins.some(p => p.label === last.label && p.value === last.value)) return say(`${last.label} is already pinned.`);
  update({ pins: [...pins, last].slice(-12) });
  say(`Pinned ${last.label}`);
}
export const setLock = (tool: ToolId, pose: Pose) => update(s => ({ locks: { ...s.locks, [tool]: pose } }));
export const clearLock = (tool: ToolId) => update(s => { const { [tool]: _gone, ...rest } = s.locks; return { locks: rest }; });
export const unpin = (index: number) => update(s => ({ pins: s.pins.filter((_, i) => i !== index) }));
