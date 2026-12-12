import { TOOLS, type ToolId } from "./tools";

/** What a shortcut does. Mirrors the desktop app's actions, minus mini mode (a browser tab has none). */
export type Action =
  | { kind: "tool"; id: ToolId }
  | { kind: "home" }
  | { kind: "editHome" }
  | { kind: "tools" }
  | { kind: "builds" }
  | { kind: "settings" }
  | { kind: "search" }
  | { kind: "back" };

export type Mods = { ctrl: boolean; alt: boolean; shift: boolean; meta: boolean };

/**
 * Maps a physical key (`KeyboardEvent.code`, so every layout works) to an action.
 * The desktop uses Ctrl, but browsers keep Ctrl+1..7, Ctrl+T, Ctrl+H and friends for themselves,
 * so the web app uses Alt for navigation. Ctrl/Cmd+K stays as quick search.
 */
export function action(code: string, mods: Mods): Action | null {
  if (mods.shift) return null;
  if (code === "Escape") return mods.ctrl || mods.alt || mods.meta ? null : { kind: "back" };
  if ((mods.ctrl || mods.meta) && !mods.alt) return code === "KeyK" ? { kind: "search" } : null;
  if (!mods.alt || mods.ctrl || mods.meta) return null;
  const digit = /^Digit([1-9])$/.exec(code);
  if (digit) {
    const tool = TOOLS[Number(digit[1]) - 1];
    return tool ? { kind: "tool", id: tool.id } : null;
  }
  switch (code) {
    case "Digit0": case "KeyH": return { kind: "home" };
    case "KeyE": return { kind: "editHome" };
    case "KeyT": return { kind: "tools" };
    case "KeyB": return { kind: "builds" };
    case "Comma": return { kind: "settings" };
    case "KeyK": return { kind: "search" };
    default: return null;
  }
}

/** Rows for the shortcut list in Settings. */
export const SHORTCUTS: Array<[keys: string, does: string]> = [
  ["Alt+1 … Alt+7", "Open a tool"],
  ["Alt+H, Alt+0 or Esc", "Home"],
  ["Alt+E", "Edit home"],
  ["Alt+T, Alt+B, Alt+,", "Tools, Builds, Settings"],
  ["Ctrl+K or Alt+K", "Quick search"],
  ["Ctrl+L", "Lock or unlock the picture under the mouse"],
];
