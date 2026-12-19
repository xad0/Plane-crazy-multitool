import { openTool } from "../lib/store";
import { TOOLS } from "../lib/tools";
import { Icon } from "../components/Icon";
import { tint } from "../components/ui";

export function ToolsMenu() {
  return (
    <div className="page">
      <h1 className="page-title title-dup">Tools</h1>
      <div className="menu-grid">
        {TOOLS.map(t => (
          <button key={t.id} type="button" className="menu-card" style={tint(t.hue)} onClick={() => openTool(t.id)}>
            <strong><Icon name={t.icon} size={22} />{t.name}</strong>
            <span>{t.blurb}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
