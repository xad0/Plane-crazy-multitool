import { openTool } from "../lib/store";
import { TOOLS } from "../lib/tools";
import { tint } from "../components/ui";

export function ToolsMenu() {
  return (
    <div className="page">
      <h1 className="page-title">Tools</h1>
      <div className="menu-grid">
        {TOOLS.map(t => (
          <button key={t.id} type="button" className="menu-card" style={tint(t.hue)} onClick={() => openTool(t.id)}>
            <strong>{t.name}</strong>
            <span>{t.blurb}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
