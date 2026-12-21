import { lazy, Suspense, useState, type ReactNode } from "react";
import { useShell } from "../lib/layout";
import { useApp } from "../lib/store";
import { isLite } from "../lib/perf";
import type { ToolId } from "../lib/tools";
import type { PictureSpec } from "./scenes";

const Picture3D = lazy(() => import("./Picture3D"));

let webgl: boolean | undefined;
/** Whether this browser can draw 3D. Checked once. */
export function canDraw3D() {
  if (webgl === undefined) {
    try {
      const canvas = document.createElement("canvas");
      webgl = Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
    } catch { webgl = false; }
  }
  return webgl;
}

type Props = { tool: ToolId; spec: PictureSpec | null; hue: number; caption?: string; fallback: ReactNode };

/** The tool's 3D picture, or the flat drawing when 3D is off, unsupported, still loading, or the input is empty. */
export function Picture({ tool, spec, hue, caption, fallback }: Props) {
  const { settings } = useApp();
  const { phone, shape } = useShell();
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(readOpen);
  if (!settings.pictures || failed || !canDraw3D()) return <div className="picture flat">{fallback}</div>;
  // A portrait phone has little height, so the picture folds away behind a button and only draws once opened.
  const lite = phone && isLite(settings.performance, true);
  // Lite folds the picture on every phone shape, so a slow phone does not load 3D until asked.
  const fold = lite || (phone && shape === "portrait" && window.innerWidth < 600);  // wide tablets have room for the picture
  const toggle = (next: boolean) => { setOpen(next); try { localStorage.setItem(OPEN_KEY, next ? "1" : "0"); } catch { /* storage can be unavailable */ } };
  if (fold && !open) return <button type="button" className="picture-fold" onClick={() => toggle(true)}>Show 3D view</button>;
  return (
    <>
      <Suspense fallback={<div className="picture flat">{fallback}</div>}>
        <Picture3D key={lite ? "lite" : "full"} tool={tool} spec={spec} hue={hue} caption={caption} empty={fallback} onFail={() => setFailed(true)} />
      </Suspense>
      {fold && <button type="button" className="picture-fold shut" onClick={() => toggle(false)}>Hide 3D view</button>}
    </>
  );
}

const OPEN_KEY = "pc-multitool.web.picture-open";
const readOpen = () => { try { return localStorage.getItem(OPEN_KEY) === "1"; } catch { return false; } };
