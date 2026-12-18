import { useSyncExternalStore } from "react";
import { isNative } from "./layout";

export const APP_VERSION = __APP_VERSION__;
const RELEASES = "https://api.github.com/repos/xad0/Plane-crazy-multitool/releases?per_page=20";
const TAG = "android-v";
const EVERY = 6 * 60 * 60 * 1000;
const CHECKED_KEY = "pc-multitool.web.update-checked", SKIPPED_KEY = "pc-multitool.web.update-skipped";

export type Release = { tag_name: string; draft?: boolean; assets?: Array<{ name: string; browser_download_url: string }> };
export type Update = { version: string; url: string };

export function parseVersion(text: string): number[] | null {
  const match = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(text.trim());
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
}

export function isNewer(candidate: string, current: string): boolean {
  const a = parseVersion(candidate), b = parseVersion(current);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}

/** The newest Android release that has an APK and is newer than `current`, or undefined. */
export function pickUpdate(releases: Release[], current: string): Update | undefined {
  let best: Update | undefined;
  for (const release of releases) {
    if (release.draft || !release.tag_name.startsWith(TAG)) continue;
    const version = release.tag_name.slice(TAG.length);
    const apk = release.assets?.find(a => a.name.toLowerCase().endsWith(".apk"));
    if (!apk || !isNewer(version, current) || (best && !isNewer(version, best.version))) continue;
    best = { version, url: apk.browser_download_url };
  }
  return best;
}

export type UpdateStatus = "idle" | "checking" | "available" | "current" | "failed" | "downloading" | "ready" | "permission" | "error";
export type UpdateState = { status: UpdateStatus; update?: Update; progress?: number; message?: string };

/** What the Android side reports while it downloads and installs: progress (0-100), ready, permission, error. */
export function applyNative(current: UpdateState, event: string, value: string): UpdateState {
  switch (event) {
    case "progress": return { ...current, status: "downloading", progress: Math.min(100, Math.max(0, Math.round(Number(value)) || 0)), message: undefined };
    case "ready": return { ...current, status: "ready", progress: 100, message: undefined };
    case "permission": return { ...current, status: "permission", message: undefined };
    case "error": return { ...current, status: "error", message: value.trim() || "The update failed" };
    default: return current;
  }
}

/** One line saying where the update stands, for the banner and Settings. */
export function describeUpdate(s: UpdateState): string {
  switch (s.status) {
    case "checking": return "Checking...";
    case "available": return s.update ? `Version ${s.update.version} is available.` : "";
    case "downloading": return `Downloading ${s.progress ?? 0}%`;
    case "ready": return "Confirm the install on the screen that opened.";
    case "permission": return "Allow installs from PC Multitool in the settings that opened, then tap Update again.";
    case "error": return `${s.message ?? "The update failed"}.`;
    case "failed": return "Could not reach GitHub. Check your connection and try again.";
    case "current": return "You have the latest version.";
    default: return "";
  }
}

type NativeUpdater = { start(url: string): boolean; install(): boolean };
const nativeUpdater = () => (window as unknown as { PCUpdater?: NativeUpdater }).PCUpdater;
let state: UpdateState = { status: "idle" };
const listeners = new Set<() => void>();
const set = (next: UpdateState) => { state = next; listeners.forEach(l => l()); };
if (typeof window !== "undefined") (window as unknown as { __pcUpdate?: (event: string, value: string) => void }).__pcUpdate = (event, value) => set(applyNative(state, event, value));
const read = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* storage may be blocked */ } };

export const useUpdate = () => useSyncExternalStore(cb => { listeners.add(cb); return () => { listeners.delete(cb); }; }, () => state);

/** Looks for a newer Android release. `manual` ignores the six-hour pause and a skipped version. */
export async function checkForUpdate(manual = false): Promise<void> {
  if (state.status === "checking" || state.status === "downloading" || state.status === "ready") return;
  if (!manual && Date.now() - Number(read(CHECKED_KEY) ?? 0) < EVERY) return;
  set({ status: "checking" });
  try {
    const response = await fetch(RELEASES, { headers: { Accept: "application/vnd.github+json" } });
    if (!response.ok) throw new Error(String(response.status));
    const update = pickUpdate(await response.json() as Release[], APP_VERSION);
    write(CHECKED_KEY, String(Date.now()));
    set(update && (manual || read(SKIPPED_KEY) !== update.version) ? { status: "available", update } : { status: "current" });
  } catch {
    set({ status: "failed" });
  }
}

export function skipUpdate() {
  if (state.update) write(SKIPPED_KEY, state.update.version);
  set({ status: "current" });
}

/**
 * Downloads the new version inside the app and opens Android's installer, which asks for one confirmation.
 * Without the native updater (older installs, a browser) it opens the APK download in the browser instead.
 */
export function installUpdate() {
  if (!state.update) return;
  const bridge = nativeUpdater();
  if (!bridge) { window.location.assign(state.update.url); return; }
  set({ ...state, status: "downloading", progress: 0, message: undefined });
  bridge.start(state.update.url);
}

/** Opens the installer again for a download that has finished. */
export function reopenInstaller() {
  if (!nativeUpdater()?.install()) installUpdate();
}

export const canUpdate = isNative;
