import { useEffect, useMemo, useRef, useState } from "react";
import { calculateDyno, calculateDynoCurve, dynoPlotCoordinates, formatDynoExportFilename, parseDynoPaste, type DynoGraphMode, type DynoPoint } from "../lib/math";
import { copyText, say, useApp, useTool, type DynoRow } from "../lib/store";
import { Button, Field, fmt, Row } from "../components/ui";

const blank = (): DynoRow => ({ sps: "", torque: "" });
const MAX_ROWS = 200, MAX_KEPT = 5;
// Kept runs are drawn in these hues (blue, green, purple, orange, cyan); the live run uses the tool colour.
const KEPT_HUES = [1, 0, 2, 4, 5];

type Series = { points: DynoPoint[]; hue: number; live: boolean };
type Axes = { maxX: number; maxY: number; stepX: number; stepY: number };

// Same-second exports stay unique within this page session.
const exportCounts = new Map<string, number>();
function nextExportName(date: Date) {
  const base = formatDynoExportFilename(date), n = exportCounts.get(base) ?? 0;
  exportCounts.set(base, n + 1);
  return formatDynoExportFilename(date, n);
}

/** A round step (1, 2 or 5 times a power of ten) giving about five divisions. */
function niceStep(max: number) {
  const raw = max / 5, pow = 10 ** Math.floor(Math.log10(raw)), f = raw / pow;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * pow;
}
function computeAxes(series: Series[], mode: DynoGraphMode): Axes {
  let maxX = 0, maxY = 0;
  for (const s of series) for (const p of dynoPlotCoordinates(s.points, mode)) { maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y); }
  if (maxX <= 0) maxX = 100;
  if (maxY <= 0) maxY = 100;
  const stepX = niceStep(maxX), stepY = niceStep(maxY);
  return { maxX: Math.ceil(maxX / stepX) * stepX, maxY: Math.ceil(maxY / stepY) * stepY, stepX, stepY };
}
const tickText = (value: number, step: number) => (step < 1 ? value.toFixed(2) : String(Math.round(value * 100) / 100));

type DrawOptions = { width?: number; height?: number; pixelRatio?: number; standalone?: boolean };
function layoutOf(standalone: boolean) {
  return standalone ? { left: 175, right: 110, top: 125, bottom: 170 } : { left: 46, right: 18, top: 14, bottom: 34 };
}

function drawDyno(canvas: HTMLCanvasElement, series: Series[], mode: DynoGraphMode, options: DrawOptions = {}) {
  const rect = canvas.getBoundingClientRect(), standalone = options.standalone ?? false;
  const dpr = options.pixelRatio ?? Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.max(240, options.width ?? rect.width), h = Math.max(200, options.height ?? rect.height);
  canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext("2d"); if (!ctx) return;
  ctx.scale(dpr, dpr);
  const css = getComputedStyle(document.documentElement), color = (name: string) => css.getPropertyValue(name).trim();
  const bg = color("--bg"), muted = color("--muted"), border = color("--border"), text = color("--text");
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);

  const { left, right, top, bottom } = layoutOf(standalone);
  const pw = Math.max(1, w - left - right), ph = Math.max(1, h - top - bottom);
  const base = standalone ? 18 : 11;
  ctx.font = `${base}px system-ui, sans-serif`;
  if (series.every(s => s.points.length <= 1)) {
    ctx.fillStyle = muted; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("Enter SPS and torque data", w / 2, h / 2);
    return;
  }
  const axes = computeAxes(series, mode);
  const x = (v: number) => left + (v / axes.maxX) * pw, y = (v: number) => top + (1 - v / axes.maxY) * ph;
  const xLabel = mode === "torque-sps" ? "SPS" : "RPM", yLabel = mode === "torque-sps" ? "Torque" : "BHP";

  if (standalone) {
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic"; ctx.fillStyle = text; ctx.font = "bold 28px system-ui, sans-serif";
    ctx.fillText(mode === "torque-sps" ? "TORQUE VS SPS" : "BHP VS RPM", left, 38);
    ctx.fillStyle = muted; ctx.font = "20px system-ui, sans-serif"; ctx.fillText(yLabel.toUpperCase(), left, 82);
    ctx.font = `${base}px system-ui, sans-serif`;
  }

  // Grid and tick labels.
  ctx.lineWidth = 1; ctx.fillStyle = muted;
  for (let v = 0; v <= axes.maxY + axes.stepY / 2; v += axes.stepY) {
    const gy = Math.round(y(v)) + 0.5;
    ctx.strokeStyle = border; ctx.globalAlpha = v === 0 ? 1 : 0.55; ctx.beginPath(); ctx.moveTo(left, gy); ctx.lineTo(left + pw, gy); ctx.stroke();
    ctx.globalAlpha = 1; ctx.textAlign = "right"; ctx.textBaseline = "middle"; ctx.fillText(tickText(v, axes.stepY), left - 8, gy);
  }
  for (let v = 0; v <= axes.maxX + axes.stepX / 2; v += axes.stepX) {
    const gx = Math.round(x(v)) + 0.5;
    ctx.strokeStyle = border; ctx.globalAlpha = v === 0 ? 1 : 0.55; ctx.beginPath(); ctx.moveTo(gx, top); ctx.lineTo(gx, top + ph); ctx.stroke();
    ctx.globalAlpha = 1; ctx.textAlign = "center"; ctx.textBaseline = "top"; ctx.fillText(tickText(v, axes.stepX), gx, top + ph + 8);
  }
  ctx.fillStyle = muted; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  if (standalone) ctx.fillText(xLabel, left + pw / 2, top + ph + 70);
  else ctx.fillText(xLabel, left + pw / 2, h - 3);

  // Kept runs first so the live run sits on top.
  for (const s of [...series].sort((a, b) => Number(a.live) - Number(b.live))) {
    if (s.points.length <= 1) continue;
    const curve = calculateDynoCurve(s.points, mode, pw * dpr, ph * dpr);
    const tone = color(`--hue-${s.hue}`) || text;
    ctx.strokeStyle = tone; ctx.fillStyle = tone; ctx.lineWidth = standalone ? 4 : s.live ? 2.5 : 2; ctx.lineJoin = "round"; ctx.lineCap = "round";
    ctx.globalAlpha = s.live ? 1 : 0.85;
    ctx.beginPath(); ctx.moveTo(x(curve[0].x), y(curve[0].y));
    for (let i = 1; i < curve.length; i++) ctx.lineTo(x(curve[i].x), y(curve[i].y));
    ctx.stroke();
    for (const p of dynoPlotCoordinates(s.points.slice(1), mode)) { ctx.beginPath(); ctx.arc(x(p.x), y(p.y), standalone ? 5 : 3.5, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalAlpha = 1;
  }
}

export function DynoTool() {
  const { settings } = useApp();
  const [s, patch] = useTool("dyno");
  const { rows, mode, kept } = s;
  const canvas = useRef<HTMLCanvasElement>(null), wrap = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<DynoPoint | null>(null), [fullscreen, setFullscreen] = useState(false);

  const points = useMemo(() => calculateDyno(rows), [rows]);
  const measurements = points.slice(1);
  const series: Series[] = useMemo(() => [
    ...kept.map((run, i) => ({ points: calculateDyno(run.rows), hue: KEPT_HUES[i % KEPT_HUES.length], live: false })),
    { points, hue: 3, live: true },
  ], [kept, points]);

  useEffect(() => {
    const el = canvas.current; if (!el) return;
    const draw = () => drawDyno(el, series, mode);
    const observer = new ResizeObserver(draw); observer.observe(el); draw();
    return () => observer.disconnect();
  }, [series, mode, settings.theme, settings.accent, fullscreen]);
  useEffect(() => {
    const sync = () => setFullscreen(document.fullscreenElement === wrap.current);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);

  const peaks = measurements.length ? {
    torque: measurements.reduce((a, b) => (b.torque > a.torque ? b : a)),
    sps: measurements.reduce((a, b) => (b.sps > a.sps ? b : a)),
    bhp: measurements.reduce((a, b) => (b.bhp > a.bhp ? b : a)),
  } : null;

  const setRow = (i: number, key: keyof DynoRow, value: string) => patch({ rows: rows.map((r, j) => (j === i ? { ...r, [key]: value } : r)) });
  const pasteInto = (start: number, text: string, event: { preventDefault(): void }) => {
    const parsed = parseDynoPaste(text);
    if (parsed.length === 0 || (parsed.length === 1 && !/[\s;]/.test(text.trim()))) return;
    event.preventDefault();
    patch({ rows: [...rows.slice(0, start), ...parsed, ...rows.slice(start + parsed.length)].slice(0, MAX_ROWS) });
    say(`Pasted ${parsed.length} row${parsed.length === 1 ? "" : "s"}`);
  };
  const pasteClipboard = async () => {
    try {
      const parsed = parseDynoPaste(await navigator.clipboard.readText());
      if (parsed.length === 0) return say("No SPS and torque pairs found on the clipboard.");
      patch({ rows: parsed }); say(`Pasted ${parsed.length} row${parsed.length === 1 ? "" : "s"}`);
    } catch { say(window.matchMedia("(pointer: coarse)").matches ? "Paste blocked: long-press an SPS cell and choose Paste instead." : "Paste blocked: click a SPS cell and press Ctrl+V instead."); }
  };
  const keep = () => {
    if (measurements.length === 0) return say("Enter some measurements first.");
    const run = { name: `Run ${(kept.at(-1) ? Number(kept.at(-1)!.name.replace(/\D/g, "")) : 0) + 1}`, rows: rows.filter(r => r.sps.trim() && r.torque.trim()) };
    patch({ kept: [...kept, run].slice(-MAX_KEPT) }); say(`${run.name} kept for comparison`);
  };
  const copyTable = () => {
    const done = rows.filter(r => r.sps.trim() && r.torque.trim());
    if (done.length === 0) return say("Nothing to copy yet.");
    copyText(["SPS\tTorque", ...done.map(r => `${r.sps}\t${r.torque}`)].join("\n"), "table");
  };
  const savePng = () => {
    if (measurements.length === 0) return say("Enter some measurements first.");
    const image = document.createElement("canvas");
    drawDyno(image, series, mode, { width: 1600, height: 900, pixelRatio: 1, standalone: true });
    const link = document.createElement("a");
    link.download = nextExportName(new Date()); link.href = image.toDataURL("image/png"); link.click();
  };
  const pointer = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (measurements.length === 0) return setHover(null);
    const rect = event.currentTarget.getBoundingClientRect(), { left, right } = layoutOf(false), axes = computeAxes(series, mode);
    const target = Math.max(0, Math.min(1, (event.clientX - rect.left - left) / Math.max(1, rect.width - left - right))) * axes.maxX;
    const value = (p: DynoPoint) => (mode === "torque-sps" ? p.sps : p.rpm);
    setHover(points.reduce((near, p) => (Math.abs(value(p) - target) < Math.abs(value(near) - target) ? p : near)));
  };
  const toggleFullscreen = async () => {
    try { if (document.fullscreenElement === wrap.current) await document.exitFullscreen(); else await wrap.current?.requestFullscreen(); }
    catch { setFullscreen(false); }
  };

  return (
    <div className={`tool-body dyno-body chart-${settings.chartSize}`}>
      <section className="pane chart-pane">
        <div className="segmented">
          <Button solid hue={3} selected={mode === "bhp-rpm"} onClick={() => patch({ mode: "bhp-rpm" })}>BHP vs RPM</Button>
          <Button solid hue={3} selected={mode === "torque-sps"} onClick={() => patch({ mode: "torque-sps" })}>Torque vs SPS</Button>
        </div>
        <p className="caption left">{mode === "bhp-rpm" ? "BHP against RPM" : "Torque against SPS"}</p>
        <div ref={wrap} className="chart-wrap">
          <canvas
            ref={canvas} className="chart" role="img" aria-label={mode === "bhp-rpm" ? "Smooth BHP versus RPM graph" : "Smooth torque versus SPS graph"}
            onPointerMove={pointer} onPointerLeave={() => setHover(null)}
          />
          {hover && hover.sps > 0 && <output className="chart-tip">{mode === "torque-sps" ? `${fmt(hover.sps)} SPS · ${fmt(hover.torque)} torque` : `${fmt(hover.rpm)} RPM · ${fmt(hover.bhp)} BHP`}</output>}
          <Button className="fullscreen-button" onClick={toggleFullscreen} hue={3}>{fullscreen ? "Exit fullscreen" : "Fullscreen"}</Button>
        </div>
        {kept.length > 0 && (
          <div className="legend" aria-label="Kept runs">
            <span className="legend-item" style={{ color: "var(--hue-3)" }}>● Current</span>
            {kept.map((run, i) => (
              <span key={run.name} className="legend-item" style={{ color: `var(--hue-${KEPT_HUES[i % KEPT_HUES.length]})` }}>
                ● {run.name}
                <button type="button" className="legend-x" aria-label={`Remove ${run.name}`} onClick={() => patch({ kept: kept.filter((_, j) => j !== i) })}>×</button>
              </span>
            ))}
          </div>
        )}
      </section>
      <section className="pane data-pane">
        {peaks
          ? <div className="rows">
              <Row label="Peak torque" value={`${fmt(peaks.torque.torque)} @ ${fmt(peaks.torque.sps)} SPS`} raw={peaks.torque.torque.toFixed(3)} accent />
              <Row label="Peak SPS" value={`${fmt(peaks.sps.sps)} @ ${fmt(peaks.sps.torque)} torque`} raw={peaks.sps.sps.toFixed(3)} />
              <Row label="Peak BHP" value={`${fmt(peaks.bhp.bhp)} @ ${fmt(peaks.bhp.sps)} SPS`} raw={peaks.bhp.bhp.toFixed(3)} />
            </div>
          : <p className="hint">Enter complete SPS and torque rows to begin.</p>}
        <div className="dyno-grid" role="group" aria-label="Dyno measurements">
          <span className="dyno-head">SPS</span><span className="dyno-head">Torque</span><span />
          {rows.map((row, i) => (
            <div className="dyno-row" key={i}>
              <Field label={`SPS row ${i + 1}`} value={row.sps} onChange={v => setRow(i, "sps", v)} onPaste={(t, e) => pasteInto(i, t, e)} />
              <Field label={`Torque row ${i + 1}`} value={row.torque} onChange={v => setRow(i, "torque", v)} onPaste={(t, e) => pasteInto(i, t, e)} />
              <Button hue={3} solid label={`Remove row ${i + 1}`} title="Remove row" disabled={rows.length <= 1} onClick={() => patch({ rows: rows.filter((_, j) => j !== i) })}>×</Button>
            </div>
          ))}
        </div>
        <div className="button-grid three">
          <Button solid hue={0} disabled={rows.length >= MAX_ROWS} onClick={() => patch({ rows: [...rows, blank()] })}>+ Row</Button>
          <Button solid hue={1} onClick={pasteClipboard}>Paste</Button>
          <Button solid hue={3} onClick={() => patch({ rows: Array.from({ length: 5 }, blank) })}>Clear</Button>
        </div>
        <Button solid hue={2} onClick={keep}>Keep to compare</Button>
        <div className="button-grid two">
          <Button solid hue={4} onClick={copyTable}>Copy table</Button>
          <Button solid hue={5} onClick={savePng}>Save PNG</Button>
        </div>
      </section>
    </div>
  );
}
