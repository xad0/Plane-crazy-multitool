// Lite mode keeps weak phones comfortable: pictures stay still until touched and are folded behind a button, and animations and
// effects are off. Auto turns it on for phones that look weak.
import { webViewVersion } from "./layout";

export type Performance = "auto" | "lite" | "full";
export const PERFORMANCES: Performance[] = ["auto", "lite", "full"];

export type Hardware = { memory?: number; cores?: number; webView?: number };

/** Whether Auto would pick Lite: little memory, few processor cores, or a very old web view. Unknown values never count against the phone. */
export function looksWeak({ memory, cores, webView }: Hardware): boolean {
  return (memory !== undefined && memory <= 2) || (cores !== undefined && cores <= 4) || (webView !== undefined && webView > 0 && webView < 90);
}

/** Pure, so the rule can be tested without a phone. */
export function liteFor(preference: Performance, hardware: Hardware): boolean {
  return preference === "lite" || (preference === "auto" && looksWeak(hardware));
}

export const hardware = (): Hardware => {
  const nav = typeof navigator === "undefined" ? undefined : (navigator as Navigator & { deviceMemory?: number });
  const positive = (n: number | undefined) => (n && n > 0 ? n : undefined);
  return { memory: positive(nav?.deviceMemory), cores: positive(nav?.hardwareConcurrency), webView: webViewVersion() || undefined };
};

/** The current answer, from the saved preference and this phone. Computers are never Lite on Auto. */
export const isLite = (preference: Performance, touch: boolean) => liteFor(preference, touch ? hardware() : {});

/** Marks the page so the style sheets can drop effects. */
export function applyPerformance(lite: boolean) {
  const root = document.documentElement;
  if (lite) root.dataset.lite = "1"; else delete root.dataset.lite;
}
