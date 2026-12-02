import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Sidebar } from "./components/Sidebar";
import { Button } from "./components/ui";
import { runSearch } from "./lib/search";
import { action } from "./lib/keys";
import { copy, go, openTool, pinLast, unpin, useApp } from "./lib/store";
import { applyTheme } from "./lib/theme";
import { Builds } from "./screens/Builds";
import { Home } from "./screens/Home";
import { Settings } from "./screens/Settings";
import { Solo } from "./screens/Solo";
import { ToolsMenu } from "./screens/ToolsMenu";

/** True while the window is too narrow to show sidebar names. */
function useCramped() {
  const query = "(max-width: 639px)";
  const [cramped, setCramped] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query), sync = () => setCramped(media.matches);
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  return cramped;
}

export function App() {
  const app = useApp(), cramped = useCramped(), search = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");

  // Layout effect so the CSS variables are set before any canvas reads them.
  useLayoutEffect(() => applyTheme(app.settings.theme, app.settings.accent, app.settings.motion), [app.settings.theme, app.settings.accent, app.settings.motion]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      const act = action(e.code, { ctrl: e.ctrlKey, alt: e.altKey, shift: e.shiftKey, meta: e.metaKey });
      if (!act) return;
      if (act.kind === "back") {
        // Esc leaves a screen, but not while typing in a field or when something else (a drag) already used it.
        const typing = e.target instanceof HTMLElement && e.target.closest("input, textarea, select, [contenteditable]");
        if (e.defaultPrevented || typing || app.screen === "home") return;
        go("home");
        return;
      }
      e.preventDefault();
      switch (act.kind) {
        case "tool": openTool(act.id); break;
        case "home": go("home"); break;
        case "editHome": go("home", true); break;
        case "tools": go("tools"); break;
        case "builds": go("builds"); break;
        case "settings": go("settings"); break;
        case "search": search.current?.focus(); search.current?.select(); break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [app.screen]);

  return (
    <div className="app">
      <Sidebar cramped={cramped} />
      <div className="main">
        <form className="searchbar" role="search" onSubmit={e => { e.preventDefault(); if (query.trim() && runSearch(query)) setQuery(""); }}>
          <input ref={search} value={query} onChange={e => setQuery(e.target.value)} aria-label="Quick search" placeholder="Quick search (Ctrl+K): gear 24, train 12 36, ratio 1.5, dyno" autoComplete="off" spellCheck={false} />
        </form>
        {app.pins.length > 0 && (
          <div className="pins" aria-label="Pinned values">
            {app.pins.map((pin, i) => (
              <span className="pin" key={`${pin.label}-${pin.value}-${i}`}>
                <Button onClick={() => copy(pin.value, pin.label)} title={`Copy ${pin.value}`}>{pin.label}: {pin.value}</Button>
                <Button onClick={() => unpin(i)} label={`Unpin ${pin.label}`}>×</Button>
              </span>
            ))}
          </div>
        )}
        <div className="content">
          {app.screen === "home" && <Home />}
          {app.screen === "tool" && <Solo id={app.solo} />}
          {app.screen === "tools" && <ToolsMenu />}
          {app.screen === "builds" && <Builds />}
          {app.screen === "settings" && <Settings />}
        </div>
        <footer className="statusbar">
          <span className="status" role="status" aria-live="polite">{app.status}</span>
          <Button onClick={pinLast}>Pin last</Button>
        </footer>
      </div>
    </div>
  );
}
