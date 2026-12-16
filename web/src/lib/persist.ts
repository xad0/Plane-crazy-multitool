// Keeps what was typed into the tools across restarts. Pure, so damaged or old saves can be tested.
import type { DynoGraphMode } from "./math";
import type { DynoRow, DynoRun, ToolStates } from "./store";

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const rowOk = (r: unknown): r is DynoRow => isObj(r) && typeof r.sps === "string" && typeof r.torque === "string";
const clean = (rows: DynoRow[]): DynoRow[] => rows.map(r => ({ sps: r.sps, torque: r.torque }));
const MODES: DynoGraphMode[] = ["bhp-rpm", "torque-sps"];
const MAX_ROWS = 500, MAX_RUNS = 6;

/** A saved field replaces the default only when it holds the same kind of value, so a damaged save cannot break a tool. */
function fields<T extends object>(base: T, saved: unknown): T {
  if (!isObj(saved)) return base;
  const out = { ...base } as Record<string, unknown>;
  for (const [key, fallback] of Object.entries(base)) {
    const value = saved[key];
    if (!Array.isArray(fallback) && typeof value === typeof fallback) out[key] = value;
  }
  return out as T;
}

export function restoreTools(base: ToolStates, saved: unknown): ToolStates {
  const s = isObj(saved) ? saved : {};
  const out: ToolStates = {
    gear: fields(base.gear, s.gear), crank: fields(base.crank, s.crank), wheel: fields(base.wheel, s.wheel),
    piston: fields(base.piston, s.piston), train: fields(base.train, s.train), reverse: fields(base.reverse, s.reverse),
    dyno: base.dyno,
  };
  const d = isObj(s.dyno) ? s.dyno : {};
  const rows = Array.isArray(d.rows) && d.rows.length > 0 && d.rows.length <= MAX_ROWS && d.rows.every(rowOk) ? clean(d.rows) : base.dyno.rows;
  const kept: DynoRun[] = Array.isArray(d.kept)
    ? d.kept.filter((run): run is DynoRun => isObj(run) && typeof run.name === "string" && Array.isArray(run.rows) && run.rows.length <= MAX_ROWS && run.rows.every(rowOk))
        .slice(-MAX_RUNS).map(run => ({ name: run.name, rows: clean(run.rows) }))
    : [];
  out.dyno = { rows, mode: MODES.find(m => m === d.mode) ?? base.dyno.mode, kept };
  return out;
}
