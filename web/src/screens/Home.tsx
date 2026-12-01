import { moveTile, openTool, toggleTile, go, useApp } from "../lib/store";
import { TOOLS, toolInfo, type ToolId } from "../lib/tools";
import { Button, Toggle, tint } from "../components/ui";
import { toolComponents } from "../tools";

/** One tool in the workspace: a rounded pane with a tinted title line. */
function Tile({ id, index, count }: { id: ToolId; index: number; count: number }) {
  const info = toolInfo(id), Tool = toolComponents[id];
  return (
    <section className="tile" style={tint(info.hue)} aria-label={info.name}>
      <header className="tile-head">
        <button type="button" className="tile-title" onClick={() => openTool(id)} title={`Open ${info.name} on its own`}>{info.name}</button>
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
  const { tiles } = useApp();
  return (
    <div className="page picker">
      <h2 className="page-title">Choose what Home shows</h2>
      <p className="hint">Each tool you switch on becomes a tile. Reorder or close tiles from their title bars.</p>
      <div className="picker-grid">
        {TOOLS.map(t => <Toggle key={t.id} on={tiles.includes(t.id)} onChange={() => toggleTile(t.id)} name={t.name} hue={t.hue} />)}
      </div>
      <Button solid onClick={() => go("home")}>Done</Button>
    </div>
  );
}

export function Home() {
  const { tiles, editing } = useApp();
  if (editing || tiles.length === 0) return <Picker />;
  return <div className={`workspace tiles-${Math.min(tiles.length, 4)}`}>{tiles.map((id, i) => <Tile key={id} id={id} index={i} count={tiles.length} />)}</div>;
}
