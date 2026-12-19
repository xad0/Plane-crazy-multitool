// Which shell the app wears: the desktop one (a sidebar on the left), or the touch one in portrait or landscape.
// The touch shell is used on phones, on tablets of any size, and in any narrow window; it scales with the screen.
import { createContext, useContext, useEffect, useState } from "react";
import type { Orientation } from "./store";

export type Shape = "portrait" | "landscape";
export type Shell = {
  /** A touch device, a narrow screen, or a shape the user chose in Settings: bigger buttons and a layout made for fingers. */
  phone: boolean;
  shape: Shape;
};

/** A screen whose shorter side is below this many CSS pixels counts as a phone, held either way up. */
export const PHONE_SIDE = 600;

export type Measure = { width: number; height: number; /** The main pointer is a finger (a phone or tablet, in the app or a browser). */ touch?: boolean; /** Set when the device itself knows how it is held (the Android app). */ portrait?: boolean };

/** Pure, so the rules can be tested without a window. */
export function shellFor({ width, height, portrait, touch }: Measure, preference: Orientation): Shell {
  const shape: Shape = preference === "auto" ? ((portrait ?? height > width) ? "portrait" : "landscape") : preference;
  const phone = preference !== "auto" || Math.min(width, height) < PHONE_SIDE || Boolean(touch);
  return { phone, shape };
}

type Bridge = { isNativePlatform?: () => boolean; registerPlugin?: (name: string) => unknown };
const bridge = (): Bridge | undefined => (window as unknown as { Capacitor?: Bridge }).Capacitor;
/** True inside the Android app. */
export const isNative = () => Boolean(bridge()?.isNativePlatform?.());

export type Size = { width: number; height: number };

/**
 * The window size the layout should use. While a field is being typed in, a window that got shorter with the same width is the
 * on-screen keyboard, so the last size is kept; any other change (rotation, split screen, a folded or unfolded phone) is real.
 */
export function settleSize(prev: Size | undefined, now: Size, typing: boolean): Size {
  if (prev && typing && now.width === prev.width && now.height < prev.height) return prev;
  return now;
}

/** The base text size in px for a screen whose shorter side is `shortSide` px: 12px on a tiny phone up to 21px on a tablet. */
export function baseFontPx(shortSide: number): number {
  return Math.max(12, Math.min(0.034 * shortSide, Math.min(21, 15.5 + Math.max(0, shortSide - 456) * 0.012)));
}

const isTyping = () => document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLTextAreaElement;
let settled: Size | undefined;

function measure(): Measure {
  // The window, not the screen, so split screen, foldables and freeform windows get the layout that fits them.
  settled = settleSize(settled, { width: window.innerWidth, height: window.innerHeight }, isTyping());
  const touch = isNative() || Boolean(window.matchMedia?.("(pointer: coarse)").matches);
  return { ...settled, portrait: settled.height > settled.width, touch };
}

/** How much bigger than a usual phone (14px) the interface text is right now, from the settled window and the Interface size setting. */
export function textScale(uiScale: number): number {
  const short = settled ? Math.min(settled.width, settled.height) : Math.min(window.innerWidth, window.innerHeight);
  return baseFontPx(short) * (uiScale / 100) / 14;
}

/** Publishes the base text size (from the settled window) so the keyboard cannot resize the interface. */
function publishBase() {
  if (settled) document.documentElement.style.setProperty("--base", `${baseFontPx(Math.min(settled.width, settled.height)).toFixed(2)}px`);
}

const same = (a: Shell, b: Shell) => a.phone === b.phone && a.shape === b.shape;

/** The shell for this window, kept current as the window or the phone turns. */
export function useShellState(preference: Orientation): Shell {
  const [shell, setShell] = useState(() => shellFor(measure(), preference));
  useEffect(() => {
    const sync = () => { const next = shellFor(measure(), preference); publishBase(); setShell(old => same(old, next) ? old : next); };
    sync();
    window.addEventListener("resize", sync);
    window.addEventListener("orientationchange", sync);
    window.screen.orientation?.addEventListener?.("change", sync);
    return () => {
      window.removeEventListener("resize", sync);
      window.removeEventListener("orientationchange", sync);
      window.screen.orientation?.removeEventListener?.("change", sync);
    };
  }, [preference]);
  return shell;
}

/** True while a phone's on-screen keyboard is up: a field has focus and the visible window is much shorter than the screen. */
export function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const check = () => {
      const typing = document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLTextAreaElement;
      const visible = Math.min(window.innerHeight, window.visualViewport?.height ?? Infinity);
      setOpen(typing && window.screen.height > 0 && visible < window.screen.height * 0.75);
    };
    window.addEventListener("resize", check);
    window.visualViewport?.addEventListener("resize", check);
    document.addEventListener("focusin", check);
    document.addEventListener("focusout", check);
    return () => {
      window.removeEventListener("resize", check);
      window.visualViewport?.removeEventListener("resize", check);
      document.removeEventListener("focusin", check);
      document.removeEventListener("focusout", check);
    };
  }, []);
  return open;
}

export const ShellContext = createContext<Shell>({ phone: false, shape: "landscape" });
export const useShell = () => useContext(ShellContext);

type OrientationPlugin = { lock(options: { orientation: string }): Promise<void>; unlock(): Promise<void> };
let plugin: OrientationPlugin | null | undefined;

/** Locks the real screen in the Android app. In a browser this does nothing; the layout alone follows the choice. */
/** The Chrome version of the web view the app is running in, or 0 when unknown. */
export const webViewVersion = () => Number(/Chrome\/(\d+)/.exec(typeof navigator === "undefined" ? "" : navigator.userAgent)?.[1] ?? 0);

export async function lockScreen(preference: Orientation): Promise<void> {
  if (!isNative()) return;
  if (plugin === undefined) {
    try { plugin = (bridge()?.registerPlugin?.("ScreenOrientation") as OrientationPlugin | undefined) ?? null; } catch { plugin = null; }
  }
  try {
    if (preference === "auto") await plugin?.unlock();
    else await plugin?.lock({ orientation: preference });
  } catch { /* the phone refused; the layout still follows the choice */ }
}
