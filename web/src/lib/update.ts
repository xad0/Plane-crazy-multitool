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

export type UpdateStatus = "idle" | "checking" | "available" | "current" | "failed";
export type UpdateState = { status: UpdateStatus; update?: Update };

/** One line saying where the update stands, for the banner and Settings. */
export function describeUpdate(s: UpdateState): string {
  switch (s.status) {
    case "checking": return "Checking...";
    case "available": return s.update ? `Version ${s.update.version} is available.` : "";
    case "failed": return "Could not reach GitHub. Check your connection and try again.";
    case "current": return "You have the latest version.";
    default: return "";
  }
}

let state: UpdateState = { status: "idle" };
const listeners = new Set<() => void>();
const set = (next: UpdateState) => { state = next; listeners.forEach(l => l()); };
const read = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* storage may be blocked */ } };

export const useUpdate = () => useSyncExternalStore(cb => { listeners.add(cb); return () => { listeners.delete(cb); }; }, () => state);

/** Looks for a newer Android release. `manual` ignores the six-hour pause and a skipped version. */
export async function checkForUpdate(manual = false): Promise<void> {
  if (state.status === "checking") return;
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

/** Opens the APK release download using Android's normal browser/download handling. */
export function installUpdate() {
  if (state.update) window.location.assign(state.update.url);
}

export const canUpdate = isNative;
