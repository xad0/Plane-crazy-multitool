import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { moveTile, openTool, setDeck, toggleTile, go, setLayout, toIndex, useApp } from "../lib/store";
import { useShell } from "../lib/layout";
import { Icon } from "../components/Icon";
import { scrollsSideways, swipeDirection } from "../lib/swipe";
import { arrange, current, drag, resize, seams, setCompactTiling, write, type Drop, type Rect } from "../lib/tiling";
import { TOOLS, toolInfo, type ToolId } from "../lib/tools";
import { Button, Toggle, tint } from "../components/ui";
import { toolComponents } from "../tools";

type Gesture =
  | { kind: "tile"; tool: number; layout: string; held: Drop | null; x: number; y: number; started: boolean; grabX: number; grabY: number }
  | { kind: "seam"; index: number; layout: string; from: number };

/** One tool in the workspace: a rounded pane with a tinted title line. Drag the title to rearrange. */
function Tile({ id, index, count, rect, lifted, onGrab }: {
  id: ToolId; index: number; count: number; rect: Rect; lifted: { dx: number; dy: number } | null;
  onGrab: (e: React.PointerEvent, id: ToolId) => void;
}) {
  const info = toolInfo(id), Tool = toolComponents[id];
  const style: CSSProperties = { ...tint(info.hue), left: rect.x, top: rect.y, width: rect.width, height: rect.height };
  if (lifted) style.transform = `translate(${lifted.dx}px, ${lifted.dy}px)`;
  return (
    <section className={`tile placed${lifted ? " lifted" : ""}`} style={style} aria-label={info.name}>
      <header className="tile-head" onPointerDown={e => onGrab(e, id)}>
        <button type="button" className="tile-title" onClick={() => openTool(id)} title={`Open ${info.name} on its own. Drag the title bar to rearrange.`}>{info.name}</button>
        <span className="tile-controls">
          <button type="button" aria-label={`Move ${info.name} earlier`} title="Move earlier" disabled={index === 0} onClick={() => moveTile(id, -1)}>&lt;</button>
          <button type="button" aria-label={`Move ${info.name} later`} title="Move later" disabled={index === count - 1} onClick={() => moveTile(id, 1)}>&gt;</button>
          <button type="button" aria-label={`Close ${info.name}`} title="Close" onClick={() => toggleTile(id)}>×</button>
        </span>
      </header>
      <div className="tile-body"><Tool /></div>
    </section>
  );
}

/** Choose which tools Home shows. */
function Picker() {
  const { tiles, layout } = useApp(), { phone, shape } = useShell(), deck = phone && shape === "portrait";
  return (
    <div className="page picker">
      <h2 className="page-title">Choose what Home shows</h2>
      <p className="hint">{deck
        ? "Each tool you switch on gets a tab on Home. On Home, use < and > to move the open tab. Switch a tool off here to remove its tab."
        : "Each tool you switch on becomes a tile. Drag a tile by its title bar to rearrange it, and drag the borders between tiles to resize them."}</p>
      <div className="picker-grid">
        {TOOLS.map(t => <Toggle key={t.id} on={tiles.includes(t.id)} onChange={() => { go("home", true); toggleTile(t.id); }} name={t.name} hue={t.hue} />)}
      </div>
      <div className="picker-actions">
        <Button solid onClick={() => go("home")} disabled={tiles.length === 0}>Done</Button>
        {!deck && <Button onClick={() => setLayout("")} disabled={!layout}>Reset layout</Button>}
      </div>
    </div>
  );
}

/** Phone Home: a strip of chips for the chosen tools, and the chosen one fills the screen. */
function Deck() {
  const { tiles, deck } = useApp();
  const active: ToolId = tiles.includes(deck) ? deck : tiles[0], info = toolInfo(active), Tool = toolComponents[active], index = tiles.indexOf(active);
  const strip = useRef<HTMLDivElement>(null);
  // Keep the open chip in view, also after it moves or the strip was scrolled by hand.
  useEffect(() => { strip.current?.querySelector<HTMLElement>(".chip.selected")?.scrollIntoView({ inline: "center", block: "nearest" }); }, [active, tiles]);
  const swipe = useRef<{ x: number; y: number; ok: boolean } | null>(null);
  // Swipe sideways on a tool to move to the next or previous one. Charts, tables and the 3D picture keep their own drags.
  const down = (e: React.TouchEvent<HTMLDivElement>) => {
    const target = e.target as Element;
    const ok = e.touches.length === 1 && !target.closest("input, textarea, .picture, .chart, [data-no-swipe]") && !scrollsSideways(target, e.currentTarget);
    swipe.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, ok };
  };
  const up = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = swipe.current; swipe.current = null;
    if (!start?.ok) return;
    const t = e.changedTouches[0], dir = swipeDirection(t.clientX - start.x, t.clientY - start.y), next = tiles[index + dir];
    if (dir && next) setDeck(next);
  };
  return (
    <div className="deck" style={tint(info.hue)}>
      <div className="deck-bar">
        <div className="chips" ref={strip} role="tablist" aria-label="Tools on Home">
          {tiles.map(id => {
            const t = toolInfo(id);
            return <button key={id} type="button" role="tab" aria-selected={id === active} className={`chip${id === active ? " selected" : ""}`} style={tint(t.hue)} onClick={() => setDeck(id)}><Icon name={t.icon} size={18} />{t.name}</button>;
          })}
          <button type="button" className="chip add" aria-label="Choose which tools Home shows" onClick={() => go("home", true)}>+</button>
        </div>
        <span className="deck-controls">
          <button type="button" aria-label={`Move ${info.name} earlier`} disabled={index === 0} onClick={() => moveTile(active, -1)}>&lt;</button>
          <button type="button" aria-label={`Move ${info.name} later`} disabled={index === tiles.length - 1} onClick={() => moveTile(active, 1)}>&gt;</button>
        </span>
      </div>
      <div className="tile-body deck-body" role="tabpanel" key={active} onTouchStart={down} onTouchEnd={up} onTouchCancel={() => { swipe.current = null; }}><Tool /></div>
    </div>
  );
}

/** Desktop and tablet Home: draggable, resizable tiles. */
function Dock() {
  const { tiles, layout, editing } = useApp();
  const { phone } = useShell();
  const box = useRef<HTMLDivElement>(null), page = useRef<HTMLDivElement>(null), gesture = useRef<Gesture | null>(null);
  const [size, setSize] = useState<[number, number]>([0, 0]);
  // The layout shown while a drag is under way. Letting go saves it; Esc drops it.
  type Live = { layout: string; drop: Drop | null; lift: { tool: number; dx: number; dy: number } | null };
  const [live, setLiveState] = useState<Live | null>(null), liveRef = useRef<Live | null>(null);
  const setLive = (next: Live | null) => { liveRef.current = next; setLiveState(next); };

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setSize(old => (old[0] === el.clientWidth && old[1] === el.clientHeight ? old : [el.clientWidth, el.clientHeight]));
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [editing, tiles.length]);

  const order = useMemo(() => tiles.map(toIndex), [tiles]);
  const shownLayout = live?.layout ?? layout;
  const shown = size[0] > 0 ? current(shownLayout, order, size[0]) : null;
  const arranged = shown ? arrange(shown[0], shown[1], size[0], size[1]) : null;
  const home = shown && live?.lift ? current(layout, order, size[0]) : null;
  const homeRects = home ? arrange(home[0], home[1], size[0], size[1])[0] : [];
  const bars = shown && !live?.lift ? seams(shownLayout, order, size) : [];

  const pointIn = (e: { clientX: number; clientY: number }): [number, number] => {
    const r = page.current!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };

  const cancel = () => { gesture.current = null; setLive(null); };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && gesture.current) cancel(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const track = (move: (e: PointerEvent) => void, done: (e: PointerEvent) => void) => {
    const up = (e: PointerEvent) => { off(); done(e); };
    const stop = () => { off(); cancel(); };
    const off = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", stop); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", stop);
  };

  const grabTile = (e: React.PointerEvent, id: ToolId) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest(".tile-controls") || order.length < 2) return;
    const tool = toIndex(id), start = pointIn(e), rect = arranged?.[0].find(([t]) => t === tool)?.[1];
    if (!rect) return;
    const base = shown ? write(shown[0]) : "";
    const g: Gesture = { kind: "tile", tool, layout: base, held: null, x: e.clientX, y: e.clientY, started: false, grabX: start[0] - rect.x, grabY: start[1] - rect.y };
    gesture.current = g;
    track(ev => {
      if (!g.started && Math.hypot(ev.clientX - g.x, ev.clientY - g.y) < 5) return;
      g.started = true;
      const at = pointIn(ev), result = drag(g.layout, order, size, tool, at, g.held);
      if (result) g.held = result[1]; else g.held = null;
      setLive({ layout: result ? write(result[0]) : g.layout, drop: g.held, lift: { tool, dx: ev.clientX - g.x, dy: ev.clientY - g.y } });
    }, () => {
      const done = gesture.current;
      gesture.current = null;
      const l = liveRef.current;
      if (done?.kind === "tile" && done.started && l) setLayout(l.layout);
      setLive(null);
    });
  };

  const grabSeam = (e: React.PointerEvent, index: number, row: boolean) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const base = shown ? write(shown[0]) : "", from = row ? e.clientX : e.clientY;
    gesture.current = { kind: "seam", index, layout: base, from };
    track(ev => {
      const next = resize(base, order, size, index, (row ? ev.clientX : ev.clientY) - from);
      if (next) setLive({ layout: next, drop: null, lift: null });
    }, () => { gesture.current = null; if (liveRef.current) setLayout(liveRef.current.layout); setLive(null); });
  };

  if (editing || tiles.length === 0) return <Picker />;
  return (
    <div className="dock">
      {phone && tiles.length > 1 && <div className="dock-tools" role="toolbar" aria-label="Tile layout"><Button onClick={() => setLayout("")}>Auto arrange</Button></div>}
      <div className="dock-canvas" ref={box}>
      {arranged && shown && (
        <div className={`dock-page${live?.lift ? " dragging" : ""}`} ref={page} style={{ height: arranged[1] }}>
          {arranged[0].map(([tool, rect]) => {
            const id = TOOLS[tool].id, lift = live?.lift?.tool === tool ? live.lift : null;
            return <Tile key={id} id={id} index={tiles.indexOf(id)} count={tiles.length} rect={lift ? homeRects.find(([t]) => t === tool)?.[1] ?? rect : rect} lifted={lift} onGrab={grabTile} />;
          })}
          {bars.map((bar, i) => (
            <div key={i} className={`seam ${bar.row ? "across" : "down"}`} role="separator" aria-orientation={bar.row ? "vertical" : "horizontal"} aria-label="Resize tiles"
              style={{ left: bar.area.x, top: bar.area.y, width: bar.area.width, height: bar.area.height }} onPointerDown={e => grabSeam(e, i, bar.row)} />
          ))}
        </div>
      )}
      </div>
    </div>
  );
}

/** Portrait phones get the one-tool deck. Everything wider, a phone held sideways included, gets tiles you drag and resize. */
export function Home() {
  const { tiles, editing } = useApp(), { phone, shape } = useShell();
  setCompactTiling(phone);
  if (editing || tiles.length === 0) return <Picker />;
  return phone && shape === "portrait" ? <Deck /> : <Dock />;
}
