import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { BottomNav } from "./components/BottomNav";
import { Icon } from "./components/Icon";
import { Sidebar } from "./components/Sidebar";
import { Button } from "./components/ui";
import { lockScreen, ShellContext, useKeyboardOpen, useShellState } from "./lib/layout";
import { runSearch } from "./lib/search";
import { action } from "./lib/keys";
import { copy, defaultStatus, getState, go, openTool, pinLast, unpin, update, useApp, type Screen } from "./lib/store";
import { isToolId, toolInfo } from "./lib/tools";
import { useKeepAwake } from "./lib/touch";
import { canUpdate, checkForUpdate } from "./lib/update";
import { UpdateBanner } from "./components/UpdateBanner";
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

/**
 * Makes the phone's Back button (and a browser's) step out of a screen to Home instead of leaving the app.
 * Home is the base entry; any other screen is one entry on top of it.
 */
function useBackToHome(screen: Screen, solo: string, editing: boolean) {
  const key = `${screen}|${solo}|${editing ? 1 : 0}`;
  useEffect(() => {
    const at: string | undefined = history.state?.nav, home = screen === "home" && !editing, onBase = at === undefined || at === "home";
    if (home) {
      if (onBase) history.replaceState({ nav: "home" }, "");
      else history.back();
    } else if (onBase) history.pushState({ nav: key }, "");
    else history.replaceState({ nav: key }, "");
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const pop = (e: PopStateEvent) => {
      const nav = typeof e.state?.nav === "string" ? e.state.nav : "home";
      const [to, tool, edit] = nav.split("|");
      update({ screen: (to || "home") as Screen, solo: isToolId(tool) ? tool : getState().solo, editing: edit === "1" });
    };
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, []);
}

export function App() {
  const app = useApp(), cramped = useCramped(), search = useRef<HTMLInputElement>(null);
  const shell = useShellState(app.settings.orientation), keyboard = useKeyboardOpen();
  const [query, setQuery] = useState(""), [sheet, setSheet] = useState(false);
  const phone = shell.phone, portrait = phone && shell.shape === "portrait", landscape = phone && shell.shape === "landscape";
  useLayoutEffect(() => {
    if (sheet && phone && app.settings.quickSearch) search.current?.focus();
  }, [sheet, phone, app.settings.quickSearch]);
  useBackToHome(app.screen, app.solo, app.editing);

  // Layout effect so the CSS variables are set before any canvas reads them.
  useLayoutEffect(() => applyTheme(app.settings.theme, app.settings.accent, app.settings.motion), [app.settings.theme, app.settings.accent, app.settings.motion]);
  useEffect(() => { void lockScreen(app.settings.orientation); }, [app.settings.orientation]);
  useKeepAwake(app.settings.keepAwake);
  useEffect(() => { if (canUpdate() && app.settings.updateCheck) void checkForUpdate(); }, [app.settings.updateCheck]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      const act = action(e.code, { ctrl: e.ctrlKey, alt: e.altKey, shift: e.shiftKey, meta: e.metaKey });
      if (!act || (act.kind === "search" && !app.settings.quickSearch)) return;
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
        case "search":
          if (phone) { setSheet(true); search.current?.focus(); }
          else { search.current?.focus(); search.current?.select(); }
          break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [app.screen, app.settings.quickSearch, phone]);

  const title = app.screen === "tool" ? toolInfo(app.solo).name : app.screen === "builds" ? "Builds" : app.screen === "settings" ? "Settings" : app.screen === "tools" ? "All tools" : "PC Multitool";
  const hue = app.screen === "tool" ? toolInfo(app.solo).hue : 4;
  const classes = ["app", phone || cramped ? "compact" : "", phone ? "phone" : "", phone ? shell.shape : "", app.settings.phoneFont ? "sysfont" : ""].filter(Boolean).join(" ");
  return (
    <ShellContext.Provider value={shell}>
      <div className={classes} style={{ "--ui": app.settings.uiScale / 100 } as React.CSSProperties}>
        {landscape && <BottomNav vertical />}
        {!phone && <Sidebar cramped={cramped} />}
        <div className="main">
          <UpdateBanner />
          {landscape && app.settings.quickSearch && <div className="landscape-tools">
            <button type="button" className={`landscape-search${sheet ? " on" : ""}`} aria-expanded={sheet} aria-controls="quick-search-panel" onClick={() => setSheet(v => !v)}>
              <Icon name="search" size={17} /> Search
            </button>
          </div>}
          {portrait && (
            <header className="topbar" style={{ "--tint": `var(--hue-${hue})` } as React.CSSProperties}>
              {app.screen !== "home" && <button type="button" className="topbar-back" aria-label="Back to Tools" onClick={() => go("home")}>&lsaquo;</button>}
              <h1>{title}</h1>
              {app.settings.quickSearch && <button type="button" className={`topbar-search${sheet ? " on" : ""}`} aria-expanded={sheet} aria-controls="quick-search-panel" onClick={() => setSheet(v => !v)}>Search</button>}
            </header>
          )}
          {app.settings.quickSearch && (!phone || sheet) && <div id="quick-search-panel" className={phone ? "search-sheet open" : "search-wrap"}>
            <form className="searchbar" role="search" onSubmit={e => { e.preventDefault(); if (query.trim() && runSearch(query)) { setQuery(""); setSheet(false); } }}>
              <input ref={search} value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (phone && e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setSheet(false); } }} aria-label="Quick search" placeholder={phone ? "Quick search: gear 24, train 12 36, ratio 1.5" : "Quick search (Ctrl+K): gear 24, train 12 36, ratio 1.5, dyno"} autoComplete="off" spellCheck={false} enterKeyHint="search" />
              {phone && <button type="button" className="search-close" aria-label="Close search" onClick={() => setSheet(false)}>×</button>}
            </form>
          </div>}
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
            <span className={`status${app.status === defaultStatus ? " idle" : ""}`} role="status" aria-live="polite">
              {app.status}
              {phone && app.status !== defaultStatus && <button type="button" className="status-pin" onClick={pinLast}>Pin</button>}
            </span>
            {!phone && <Button onClick={pinLast}>Pin last</Button>}
          </footer>
        </div>
        {portrait && !keyboard && <BottomNav />}
      </div>
    </ShellContext.Provider>
  );
}
