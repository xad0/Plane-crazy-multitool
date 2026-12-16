import { go, useApp, type Screen } from "../lib/store";

type Tab = { label: string; screen: Screen; editing?: boolean };
const WIDE: Tab[] = [
  { label: "Home", screen: "home" },
  { label: "Edit", screen: "home", editing: true },
  { label: "Tools", screen: "tools" },
  { label: "Builds", screen: "builds" },
  { label: "Settings", screen: "settings" },
];
// Portrait has room for three: the deck of tools is Home, so Edit and the Tools menu are reached from its + chip.
const NARROW: Tab[] = [
  { label: "Tools", screen: "home" },
  { label: "Builds", screen: "builds" },
  { label: "Settings", screen: "settings" },
];

/** The phone's main navigation: along the bottom in portrait, down the side in landscape. A single tool counts as part of Tools. */
export function BottomNav({ vertical = false }: { vertical?: boolean }) {
  const { screen, editing } = useApp();
  return (
    <nav className={`bottom-nav${vertical ? " vertical" : ""}`} aria-label="Main">
      {(vertical ? WIDE : NARROW).map(tab => {
        const onTools = screen === "tools" || screen === "tool";
        const selected = vertical
          ? (tab.screen === "tools" ? onTools : screen === tab.screen && Boolean(tab.editing) === editing)
          : (tab.screen === "home" ? screen === "home" || onTools : screen === tab.screen);
        return (
          <button key={tab.label} type="button" className={`tab${selected ? " selected" : ""}`} aria-current={selected ? "page" : undefined} onClick={() => go(tab.screen, Boolean(tab.editing))}>
            {tab.label}
          </button>
        );
      })}
    </nav>
  );
}
