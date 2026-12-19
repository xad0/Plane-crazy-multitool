import { go, useApp, type Screen } from "../lib/store";
import { Icon, type IconName } from "./Icon";

type Tab = { label: string; screen: Screen; icon: IconName; editing?: boolean };
const WIDE: Tab[] = [
  { label: "Home", screen: "home", icon: "home" },
  { label: "Edit", screen: "home", icon: "edit", editing: true },
  { label: "Tools", screen: "tools", icon: "tools" },
  { label: "Builds", screen: "builds", icon: "builds" },
  { label: "Settings", screen: "settings", icon: "settings" },
];
// Portrait has room for three: the deck of tools is Home, so Edit and the Tools menu are reached from its + chip.
const NARROW: Tab[] = [
  { label: "Tools", screen: "home", icon: "tools" },
  { label: "Builds", screen: "builds", icon: "builds" },
  { label: "Settings", screen: "settings", icon: "settings" },
];

/** The phone's main navigation: along the bottom in portrait, down the side in landscape. A single tool counts as part of Tools. */
export function BottomNav({ vertical = false, search }: { vertical?: boolean; /** Landscape keeps Search in the rail, so the screen keeps its height. */ search?: { open: boolean; toggle: () => void } }) {
  const { screen, editing } = useApp();
  return (
    <nav className={`bottom-nav${vertical ? " vertical" : ""}`} aria-label="Main">
      {vertical && search && (
        <button type="button" className={`tab${search.open ? " selected" : ""}`} aria-expanded={search.open} aria-controls="quick-search-panel" onClick={search.toggle}>
          <Icon name="search" size={22} /><span>Search</span>
        </button>
      )}
      {(vertical ? WIDE : NARROW).map(tab => {
        const onTools = screen === "tools" || screen === "tool";
        const selected = vertical
          ? (tab.screen === "tools" ? onTools : screen === tab.screen && Boolean(tab.editing) === editing)
          : (tab.screen === "home" ? screen === "home" || onTools : screen === tab.screen);
        return (
          <button key={tab.label} type="button" className={`tab${selected ? " selected" : ""}`} aria-current={selected ? "page" : undefined} onClick={() => go(tab.screen, Boolean(tab.editing))}>
            <Icon name={tab.icon} size={22} /><span>{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
