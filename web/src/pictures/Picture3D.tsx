import { useEffect, useRef, useState, type ReactNode } from "react";
import { AmbientLight, ColorManagement, DirectionalLight, LinearSRGBColorSpace, OrthographicCamera, Scene, WebGLRenderer } from "three";
import { clearLock, setLock, useApp, type Pose } from "../lib/store";
import { isLite } from "../lib/perf";
import type { ToolId } from "../lib/tools";
import { Button, tint } from "../components/ui";
import { buildPicture, Kit, Palette, type Built, type Colours, type PictureSpec, type Vec } from "./scenes";

// The desktop mixes colours directly in sRGB; do the same so both apps match.
ColorManagement.enabled = false;

type Props = { tool: ToolId; spec: PictureSpec | null; hue: number; caption?: string; empty: ReactNode; onFail: () => void };

const home = (tool: ToolId): [number, number] => (tool === "crank" ? [-0.6, 0.4] : tool === "piston" ? [-0.35, 0.3] : tool === "gear" ? [0, 0] : [-0.4, 0.3]);
const speed = (tool: ToolId) => (tool === "wheel" || tool === "train" || tool === "reverse" ? 0.5 : 2.2);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const READY_TURN = 0.6; // where a picture rests when it is not spinning, in seconds of spin

/** Screen-space bounds of the boxes after the camera turn: [left, bottom, right, top]. */
function bounds(frame: Array<[Vec, Vec]>, yaw: number, pitch: number): [number, number, number, number] {
  const [sy, cy] = [Math.sin(yaw), Math.cos(yaw)], [sp, cp] = [Math.sin(pitch), Math.cos(pitch)];
  let left = Infinity, bottom = Infinity, right = -Infinity, top = -Infinity;
  for (const [lo, hi] of frame) for (const x of [lo[0], hi[0]]) for (const y of [lo[1], hi[1]]) for (const z of [lo[2], hi[2]]) {
    const tx = x * cy + z * sy, tz = z * cy - x * sy, ty = y * cp - tz * sp;
    left = Math.min(left, tx); right = Math.max(right, tx); bottom = Math.min(bottom, ty); top = Math.max(top, ty);
  }
  return [left, bottom, right, top];
}

const readColours = (hue: number): Colours => {
  const css = getComputedStyle(document.documentElement), get = (name: string) => css.getPropertyValue(name).trim() || "#888888";
  return { tint: get(`--hue-${hue}`), accent: get("--accent"), light: get("--text") };
};

type Engine = {
  setSpec(spec: PictureSpec | null): void;
  setColours(colours: Colours): void;
  kick(): void;
  dispose(): void;
};

export default function Picture3D({ tool, spec, hue, caption, empty, onFail }: Props) {
  const app = useApp(), lock = app.locks[tool], { settings } = app;
  const host = useRef<HTMLDivElement>(null), canvasBox = useRef<HTMLDivElement>(null), engine = useRef<Engine | null>(null);
  const [hasPicture, setHasPicture] = useState(true);
  // On a touch screen a vertical drag normally scrolls the page. Orbit hands every drag to the picture instead.
  const [orbit, setOrbit] = useState(false);
  // Everything the draw loop reads, so it never has to be rebuilt.
  const view = useRef({ yaw: home(tool)[0], pitch: home(tool)[1], zoom: 1, scale: 0.75, turn: READY_TURN * speed(tool), hover: false, pressed: false, over: false });
  const touchScreen = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
  // Lite keeps pictures still until touched, draws without edge smoothing at one pixel per dot, and so spares a slow phone.
  const lite = isLite(settings.performance, touchScreen);
  const latest = useRef({ tool, lock, spin: settings.spin[tool] !== false && !lite, motion: settings.motion });
  latest.current = { tool, lock, spin: settings.spin[tool] !== false && !lite, motion: settings.motion };

  // Mount: renderer, camera, lights, loop and pointer handling.
  useEffect(() => {
    const box = canvasBox.current!, hostEl = host.current!;
    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ antialias: !lite, alpha: true, powerPreference: "low-power" });
    } catch { onFail(); return; }
    renderer.outputColorSpace = LinearSRGBColorSpace;
    renderer.setPixelRatio(lite ? 1 : Math.min(window.devicePixelRatio || 1, touchScreen ? 1.5 : 2));  // a phone screen gains little from more
    renderer.domElement.className = "gl";
    box.appendChild(renderer.domElement);

    const scene = new Scene(), camera = new OrthographicCamera(-1, 1, 1, -1, 1, 4000);
    camera.position.z = 2000;
    // Lights stay fixed to the screen while the model turns, as in the desktop renderer.
    const ambient = new AmbientLight(0xffffff, 0.4 * Math.PI), key = new DirectionalLight(0xffffff, 0.62 * Math.PI), fill = new DirectionalLight(0xffffff, 0.14 * Math.PI);
    key.position.set(-0.45, 0.65, 0.62).normalize().multiplyScalar(10);
    fill.position.set(0.7, -0.2, 0.5).normalize().multiplyScalar(10);
    scene.add(ambient, key, fill);

    let palette = new Palette(readColours(hue)), kit = new Kit(palette), built: Built | null = null;
    let size = { w: 1, h: 1 }, raf = 0, visible = true, disposed = false;
    // Without a mouse there is no hover to enlarge a picture, so it rests at full size instead of shrinking whenever a finger lifts.
    const noHover = window.matchMedia("(hover: none)").matches;

    const draw = (now: number): boolean => {
      const st = latest.current, v = view.current, locked = st.lock;
      if (!built) { renderer.clear(); return false; }
      const spinning = !locked && st.spin && st.motion && visible && document.visibilityState === "visible";
      const turn = locked ? locked.turn : spinning ? ((now / 1000) * speed(st.tool)) % 62.831853 : READY_TURN * speed(st.tool);
      if (!locked) v.turn = turn;
      const yaw = locked ? locked.yaw : v.yaw, pitch = locked ? locked.pitch : v.pitch;
      built.update(turn);
      built.root.rotation.set(pitch, yaw, 0, "XYZ");
      // The hover enlarges: 0.75 at rest, the zoom while hovered, the saved zoom while locked.
      const big = noHover || v.over || v.pressed || v.hover || (locked && true);
      const target = !big ? 0.75 : locked ? locked.zoom : v.zoom;
      v.scale += (target - v.scale) * 0.3;
      const settling = Math.abs(target - v.scale) > 0.002;
      if (!settling) v.scale = target;
      const [l, b, r, t] = built.fixed ?? bounds(built.frame, yaw, pitch);
      const fit = Math.min((size.w * 0.94) / Math.max(r - l, 1e-6), (size.h * 0.94) / Math.max(t - b, 1e-6));
      const mx = (l + r) / 2, my = (b + t) / 2, hw = size.w / (2 * fit), hh = size.h / (2 * fit);
      camera.left = mx - hw; camera.right = mx + hw; camera.top = my + hh; camera.bottom = my - hh;
      camera.zoom = v.scale; camera.updateProjectionMatrix();
      const boost = built.boost ?? 1;
      ambient.intensity = 0.4 * Math.PI * boost; key.intensity = 0.62 * Math.PI * boost; fill.intensity = 0.14 * Math.PI * boost;
      renderer.render(scene, camera);
      return spinning || settling;
    };
    // A touch screen spins at about 30 frames a second, which looks the same and costs half; a finger on the picture gets every frame.
    const gap = touchScreen ? 28 : 0;
    let lastDraw = 0;
    const tick = (now: number) => {
      raf = 0;
      if (disposed) return;
      if (gap && !view.current.pressed && now - lastDraw < gap) { raf = requestAnimationFrame(tick); return; }
      lastDraw = now;
      if (draw(now)) raf = requestAnimationFrame(tick);
    };
    const kick = () => { if (!raf && !disposed) raf = requestAnimationFrame(tick); };

    engine.current = {
      setSpec(next) {
        if (built) { scene.remove(built.root); kit.dispose(); kit = new Kit(palette); }
        built = next ? buildPicture(kit, next) : null;
        if (built) scene.add(built.root);
        setHasPicture(built !== null);
        kick();
      },
      setColours(colours) { palette.update(colours); kick(); },
      kick,
      dispose() { disposed = true; cancelAnimationFrame(raf); kit.dispose(); palette.dispose(); renderer.dispose(); renderer.domElement.remove(); },
    };

    const observer = new ResizeObserver(() => {
      const rect = box.getBoundingClientRect();
      size = { w: Math.max(2, rect.width), h: Math.max(2, rect.height) };
      renderer.setSize(size.w, size.h, false);
      kick();
    });
    observer.observe(box);
    const seen = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) kick(); });
    seen.observe(hostEl);
    const onVisibility = () => kick();
    document.addEventListener("visibilitychange", onVisibility);

    // Pointer: drag to turn, wheel to zoom, double-click to reset.
    let last = { x: 0, y: 0 };
    const isRing = () => latest.current.tool === "gear";
    // Fingers on the picture: two of them pinch to zoom, and two quick taps reset the view.
    const fingers = new Map<number, { x: number; y: number }>();
    let pinch = 0, tap = { time: 0, x: 0, y: 0 };
    const spread = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    const down = (e: PointerEvent) => {
      if ((e.target as HTMLElement).closest("button")) return;
      if (e.pointerType === "touch") { fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (fingers.size === 2) pinch = spread(); }
      view.current.pressed = true; last = { x: e.clientX, y: e.clientY };
      hostEl.setPointerCapture(e.pointerId); kick();
    };
    const move = (e: PointerEvent) => {
      const v = view.current;
      if (fingers.has(e.pointerId)) {
        fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (fingers.size >= 2) {
          const now = spread();
          if (pinch > 0 && !latest.current.lock) { v.zoom = clamp(v.zoom * (now / pinch), isRing() ? 0.55 : 0.75, 2.5); kick(); }
          pinch = now; last = { x: e.clientX, y: e.clientY };
          return;
        }
      }
      if (!v.pressed || latest.current.lock) return;
      const dx = e.clientX - last.x, dy = e.clientY - last.y;
      last = { x: e.clientX, y: e.clientY };
      if (isRing()) { v.yaw = (v.yaw + dx * 0.01) % (Math.PI * 2); v.pitch = clamp(v.pitch + dy * 0.01, -1.45, 1.45); }
      else { v.yaw = clamp(v.yaw + dx * 0.008, -1.3, 1.3); v.pitch = clamp(v.pitch + dy * 0.008, -1.2, 1.2); }
      kick();
    };
    const up = (e: PointerEvent) => {
      if (fingers.delete(e.pointerId)) {
        pinch = 0;
        const [rest] = [...fingers.values()];
        // One finger stays down after a pinch: carry on turning from where it is, without a jump.
        if (rest) { last = { ...rest }; return; }
        if (e.type === "pointerup") {
          const now = performance.now(), near = Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 30;
          if (now - tap.time < 320 && near) { tap = { time: 0, x: 0, y: 0 }; reset(); } else tap = { time: now, x: e.clientX, y: e.clientY };
        }
      }
      view.current.pressed = false; kick();
    };
    const wheel = (e: WheelEvent) => {
      if (latest.current.lock) return;
      e.preventDefault();
      const v = view.current;
      v.zoom = clamp(v.zoom * (e.deltaY > 0 ? 0.89 : 1.12), isRing() ? 0.55 : 0.75, 2.5);
      kick();
    };
    const reset = () => {
      if (latest.current.lock) return;
      const v = view.current, [yaw, pitch] = home(latest.current.tool);
      v.zoom = 1; v.yaw = yaw; v.pitch = pitch; kick();
    };
    const enter = () => { view.current.over = true; kick(); };
    const leave = () => { view.current.over = false; kick(); };
    const key_ = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "l" && view.current.over) { e.preventDefault(); toggle(); }
    };
    const noMenu = (e: Event) => e.preventDefault();
    hostEl.addEventListener("pointerdown", down); hostEl.addEventListener("pointermove", move);
    hostEl.addEventListener("pointerup", up); hostEl.addEventListener("pointercancel", up);
    hostEl.addEventListener("wheel", wheel, { passive: false }); hostEl.addEventListener("dblclick", reset);
    hostEl.addEventListener("pointerenter", enter); hostEl.addEventListener("pointerleave", leave);
    hostEl.addEventListener("contextmenu", noMenu); window.addEventListener("keydown", key_);

    function toggle() {
      const st = latest.current, v = view.current;
      if (st.lock) {
        v.yaw = st.lock.yaw; v.pitch = st.lock.pitch; v.zoom = st.lock.zoom; clearLock(st.tool);
      } else setLock(st.tool, { turn: v.turn, yaw: v.yaw, pitch: v.pitch, zoom: v.zoom });
      kick();
    }
    toggleRef.current = toggle;

    return () => {
      observer.disconnect(); seen.disconnect(); document.removeEventListener("visibilitychange", onVisibility);
      hostEl.removeEventListener("pointerdown", down); hostEl.removeEventListener("pointermove", move);
      hostEl.removeEventListener("pointerup", up); hostEl.removeEventListener("pointercancel", up);
      hostEl.removeEventListener("wheel", wheel); hostEl.removeEventListener("dblclick", reset);
      hostEl.removeEventListener("pointerenter", enter); hostEl.removeEventListener("pointerleave", leave);
      hostEl.removeEventListener("contextmenu", noMenu); window.removeEventListener("keydown", key_);
      engine.current?.dispose(); engine.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const toggleRef = useRef<() => void>(() => {});

  const specKey = JSON.stringify(spec);
  useEffect(() => { engine.current?.setSpec(spec); }, [specKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { engine.current?.setColours(readColours(hue)); }, [settings.theme, settings.accent, hue]);
  useEffect(() => { engine.current?.kick(); }, [lock, settings.spin, settings.motion]);

  const touch = touchScreen;
  const text = caption || (lock ? "Locked" : touch ? (orbit ? "Drag any way · pinch to zoom · double-tap resets" : "Drag sideways to turn · tap Orbit to tilt") : tool === "gear" ? "Hover to enlarge · drag to orbit" : "Drag to turn · scroll to zoom · double-click resets");
  return (
    <div ref={host} className={`picture${orbit ? " orbit" : ""}`} style={tint(hue)}>
      <div ref={canvasBox} className="picture-canvas" />
      {!hasPicture && <div className="picture-empty">{empty}</div>}
      {touch && <Button solid selected={orbit} className="orbit-button" onClick={() => setOrbit(o => !o)} title="Drag in any direction instead of scrolling">Orbit</Button>}
      <Button solid selected={Boolean(lock)} className="lock-button" onClick={() => toggleRef.current()} title="Lock this view (Ctrl+L)">{lock ? "Unlock" : "Lock"}</Button>
      <p className="picture-caption">{text}</p>
    </div>
  );
}
