import { go, openTool, toggleSidebar, useApp } from "../lib/store";
import { TOOLS } from "../lib/tools";
import { tint } from "./ui";

function Item({ label, short, selected, hue, onClick, thin }: { label: string; short: string; selected?: boolean; hue?: number; onClick: () => void; thin: boolean }) {
  return (
    <button type="button" className={`side-item${selected ? " selected" : ""}`} style={hue === undefined ? undefined : tint(hue)} onClick={onClick} aria-label={label} title={thin ? label : undefined} aria-current={selected ? "page" : undefined}>
      {thin ? short : label}
    </button>
  );
}

export function Sidebar({ cramped }: { cramped: boolean }) {
  const { screen, solo, editing, collapsed } = useApp();
  const thin = collapsed || cramped;
  return (
    <nav className={`sidebar${thin ? " thin" : ""}`} aria-label="Main">
      {!cramped && <Item label="« Collapse" short="»" thin={thin} onClick={toggleSidebar} />}
      <Item label="Home" short="H" thin={thin} selected={screen === "home" && !editing} onClick={() => go("home")} />
      <Item label="Edit home" short="+" thin={thin} selected={screen === "home" && editing} onClick={() => go("home", true)} />
      <Item label="Tools" short="T" thin={thin} selected={screen === "tools"} onClick={() => go("tools")} />
      <Item label="Settings" short="S" thin={thin} selected={screen === "settings"} onClick={() => go("settings")} />
      <hr />
      {TOOLS.map(t => <Item key={t.id} label={t.name} short={t.short} hue={t.hue} thin={thin} selected={screen === "tool" && solo === t.id} onClick={() => openTool(t.id)} />)}
    </nav>
  );
}
