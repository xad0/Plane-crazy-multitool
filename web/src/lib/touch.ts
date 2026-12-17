import { useEffect } from "react";

/** A short tick under the finger. Does nothing where the phone or browser has no vibration. */
export function tick(on: boolean) {
  if (on && typeof navigator !== "undefined" && "vibrate" in navigator) try { navigator.vibrate(12); } catch { /* some browsers refuse */ }
}

/** Keeps the screen from sleeping while `on`; asks again when the app comes back to the front. */
export function useKeepAwake(on: boolean) {
  useEffect(() => {
    if (!on || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null, stopped = false;
    const ask = () => { navigator.wakeLock.request("screen").then(l => { if (stopped) void l.release(); else lock = l; }).catch(() => {}); };
    const visible = () => { if (document.visibilityState === "visible") ask(); };
    ask();
    document.addEventListener("visibilitychange", visible);
    return () => { stopped = true; document.removeEventListener("visibilitychange", visible); void lock?.release(); };
  }, [on]);
}
