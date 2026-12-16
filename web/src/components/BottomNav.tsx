import { go, useApp, type Screen } from "../lib/store";

type Tab = { label: string; screen: Screen; editing?: boolean };
const TABS: Tab[] = [
  { label: "Home", screen: "home" },
  { label: "Edit", screen: "home", editing: true },
  { label: "Tools", screen: "tools" },
  { label: "Builds", screen: "builds" },
  { label: "Settings", screen: "settings" },
];

/** The phone's main navigation: along the bottom in portrait, down the side in landscape. A single tool counts as part of Tools. */
export function BottomNav({ vertical = false }: { vertical?: boolean }) {
  const { screen, editing } = useApp();
  return (
    <nav className={`bottom-nav${vertical ? " vertical" : ""}`} aria-label="Main">
      {TABS.map(tab => {
        const selected = tab.screen === "tools" ? screen === "tools" || screen === "tool" : screen === tab.screen && Boolean(tab.editing) === editing;
        return (
          <button key={tab.label} type="button" className={`tab${selected ? " selected" : ""}`} aria-current={selected ? "page" : undefined} onClick={() => go(tab.screen, Boolean(tab.editing))}>
            {tab.label}
          </button>
        );
      })}
    </nav>
  );
}
