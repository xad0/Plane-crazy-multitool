import { lazy, Suspense, useState, type ReactNode } from "react";
import { useApp } from "../lib/store";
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
  const [failed, setFailed] = useState(false);
  if (!settings.pictures || failed || !canDraw3D()) return <div className="picture flat">{fallback}</div>;
  return (
    <Suspense fallback={<div className="picture flat">{fallback}</div>}>
      <Picture3D tool={tool} spec={spec} hue={hue} caption={caption} empty={fallback} onFail={() => setFailed(true)} />
    </Suspense>
  );
}
