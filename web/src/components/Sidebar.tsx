import { go, loadBuild, openTool, toggleSidebar, useApp } from "../lib/store";
import { TOOLS } from "../lib/tools";
import { Icon, type IconName } from "./Icon";
import { tint } from "./ui";

function Item({ label, icon, selected, hue, onClick, thin }: { label: string; icon: IconName; selected?: boolean; hue?: number; onClick: () => void; thin: boolean }) {
  return (
    <button type="button" className={`side-item${selected ? " selected" : ""}`} style={hue === undefined ? undefined : tint(hue)} onClick={onClick} aria-label={label} title={thin ? label : undefined} aria-current={selected ? "page" : undefined}>
      <Icon name={icon} />{!thin && <span className="side-label">{label}</span>}
    </button>
  );
}

export function Sidebar({ cramped }: { cramped: boolean }) {
  const { screen, solo, editing, collapsed, builds } = useApp();
  const thin = collapsed || cramped;
  return (
    <nav className={`sidebar${thin ? " thin" : ""}`} aria-label="Main">
      {!cramped && <Item label={collapsed ? "Expand" : "Collapse"} icon={collapsed ? "expand" : "collapse"} thin={thin} onClick={toggleSidebar} />}
      <Item label="Home" icon="home" thin={thin} selected={screen === "home" && !editing} onClick={() => go("home")} />
      <Item label="Edit home" icon="edit" thin={thin} selected={screen === "home" && editing} onClick={() => go("home", true)} />
      <Item label="Tools" icon="tools" thin={thin} selected={screen === "tools"} onClick={() => go("tools")} />
      <Item label="Builds" icon="builds" thin={thin} selected={screen === "builds"} onClick={() => go("builds")} />
      <Item label="Settings" icon="settings" thin={thin} selected={screen === "settings"} onClick={() => go("settings")} />
      <hr />
      {TOOLS.map(t => <Item key={t.id} label={t.name} icon={t.icon} hue={t.hue} thin={thin} selected={screen === "tool" && solo === t.id} onClick={() => openTool(t.id)} />)}
      {builds.some(b => b.pinned) && <hr />}
      {builds.map((b, i) => b.pinned && <Item key={b.name} label={b.name} icon="star" thin={thin} onClick={() => loadBuild(i)} />)}
    </nav>
  );
}
