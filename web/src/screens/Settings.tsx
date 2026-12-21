import { useRef, useState, type KeyboardEvent } from "react";
import { ACCENTS, THEMES, THEME_OPTIONS, type Accent, type ThemeName } from "../lib/theme";
import { defaultSettings, ORIENTATIONS, UI_SCALES, setSettings, useApp, type ChartSize } from "../lib/store";
import { Button, Field, SectionTitle, Toggle } from "../components/ui";
import { SHORTCUTS } from "../lib/keys";
import { TOOLS } from "../lib/tools";
import { isNative, useShell, webViewVersion } from "../lib/layout";
import { isLite, PERFORMANCES } from "../lib/perf";
import { APP_VERSION, checkForUpdate, describeUpdate, installUpdate, useUpdate } from "../lib/update";

const columns: Array<[string, string]> = [["teeth", "Teeth"], ["full", "Full angle"], ["half", "Half angle"], ["offset", "Offset"], ["value", "Compressor value"], ["compressors", "Compressors"]];
const fields: Array<[string, string]> = [["value", "Compressor value"], ["compressors", "Compressors"], ["full", "Full angle"], ["half", "Half angle"], ["offset", "Offset"], ["teeth", "Number of teeth"], ["warnings", "Warnings"]];
const sections = [["general", "General"], ["appearance", "Appearance"], ["motion", "Motion"], ["gear", "Gear"], ["dyno", "Dyno"], ["keys", "Shortcuts"]] as const;
type Section = typeof sections[number][0];

export function Settings() {
  const { settings } = useApp();
  const { phone } = useShell();
  const [section, setSection] = useState<Section>("general");
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  // A phone has no keyboard to take shortcuts from.
  const shown = sections.filter(([key]) => !(phone && key === "keys"));
  const changeTabByKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const activeIndex = shown.findIndex(([key]) => key === section);
    const nextIndex = event.key === "ArrowRight" ? (activeIndex + 1) % shown.length
      : event.key === "ArrowLeft" ? (activeIndex - 1 + shown.length) % shown.length
      : event.key === "Home" ? 0
      : event.key === "End" ? shown.length - 1 : -1;
    if (nextIndex < 0) return;
    event.preventDefault();
    setSection(shown[nextIndex][0]);
    requestAnimationFrame(() => tabRefs.current[nextIndex]?.focus());
  };
  const flip = (group: "columns" | "calculator", key: string) => setSettings({ [group]: { ...settings[group], [key]: !settings[group][key] } });
  const clampRange = (min: number, max: number) => setSettings({ referenceMin: Math.max(3, min), referenceMax: Math.max(Math.max(3, min), Math.min(202, max)) });
  return (
    <div className="page settings">
      <h1 className="page-title title-dup">Settings</h1>
      <div className="settings-tabs" role="tablist" aria-label="Settings sections" onKeyDown={changeTabByKey}>
        {shown.map(([key, label], index) => <button
          key={key} ref={node => { tabRefs.current[index] = node; }} type="button" role="tab"
          id={`settings-tab-${key}`} aria-controls="settings-panel" aria-selected={section === key}
          tabIndex={section === key ? 0 : -1} className={`settings-tab${section === key ? " selected" : ""}`}
          onClick={() => setSection(key)}
        >{label}</button>)}
      </div>

      <div id="settings-panel" role="tabpanel" aria-labelledby={`settings-tab-${section}`} className="settings-panel" tabIndex={0}>
      {section === "general" && (
        <div className="settings-group">
          <SectionTitle hue={1}>SCREEN LAYOUT</SectionTitle>
          <div className="segmented">
            {ORIENTATIONS.map(o => <Button key={o} solid hue={1} className="caps" selected={settings.orientation === o} onClick={() => setSettings({ orientation: o })}>{o}</Button>)}
          </div>
          <p className="hint">Auto follows how you hold the phone. Portrait and Landscape lock the screen in the Android app. In a browser they only switch the layout: Portrait puts the menu along the bottom, Landscape along the side.</p>
          <SectionTitle>QUICK SEARCH</SectionTitle>
          <Toggle on={settings.quickSearch} onChange={quickSearch => setSettings({ quickSearch })} name="Show quick search bar" />
          {phone && <>
            <SectionTitle>INTERFACE SIZE</SectionTitle>
            <div className="segmented">
              {UI_SCALES.map(n => <Button key={n} solid hue={2} selected={settings.uiScale === n} onClick={() => setSettings({ uiScale: n })}>{n}%</Button>)}
            </div>
            <p className="hint">Makes buttons, numbers and text smaller or bigger together. 100% suits most phones.</p>
            <SectionTitle hue={3}>PERFORMANCE</SectionTitle>
            <div className="segmented">
              {PERFORMANCES.map(o => <Button key={o} solid hue={3} className="caps" selected={settings.performance === o} onClick={() => setSettings({ performance: o })}>{o}</Button>)}
            </div>
            <p className="hint">Lite is for older or slower phones: 3D pictures stay still until you touch them and sit behind a button, and animations are off. Auto picks Lite when the phone looks slow{settings.performance === "auto" ? ` (using ${isLite("auto", true) ? "Lite" : "Full"} here)` : ""}.</p>
            <SectionTitle>TOUCH</SectionTitle>
            <Toggle on={settings.haptics} onChange={haptics => setSettings({ haptics })} name="Vibrate briefly when a value is copied" />
            <Toggle on={settings.keepAwake} onChange={keepAwake => setSettings({ keepAwake })} name="Keep the screen on while the app is open" />
            <p className="hint">Tips: swipe left or right on a tool to move to the next one. Hold a value to copy and pin it.</p>
          </>}
          {isNative() && <AppUpdates />}
        </div>
      )}

      {section === "appearance" && (
        <div className="settings-group">
          <SectionTitle>THEME</SectionTitle>
          <div className="swatches">
            {THEME_OPTIONS.map(([id, name]) => (
              <button key={id} type="button" className={`swatch${settings.theme === id ? " selected" : ""}`} onClick={() => setSettings({ theme: id as ThemeName })} aria-pressed={settings.theme === id}>
                <span className="swatch-colours"><i style={{ background: previewColour(id, "bg") }} /><i style={{ background: previewColour(id, "panel") }} /><i style={{ background: previewColour(id, "text") }} /></span>
                {name}
              </button>
            ))}
          </div>
          <SectionTitle>ACCENT</SectionTitle>
          <div className="segmented wrap">
            {ACCENTS.map((a, i) => <Button key={a} solid hue={i} selected={settings.accent === a} onClick={() => setSettings({ accent: a as Accent })}>{a}</Button>)}
          </div>
          <SectionTitle>FONT</SectionTitle>
          <Toggle on={settings.phoneFont} onChange={phoneFont => setSettings({ phoneFont })} name="Use the phone's own font" />
          <p className="hint">Off uses the font that comes with the app. On uses the font your phone normally shows.</p>
        </div>
      )}

      {section === "motion" && (
        <div className="settings-group">
          <SectionTitle>MOTION</SectionTitle>
          <Toggle on={settings.motion} onChange={motion => setSettings({ motion })} name="Animations and transitions" />
          <SectionTitle>3D PICTURES</SectionTitle>
          <Toggle on={settings.pictures} onChange={pictures => setSettings({ pictures })} name="Show 3D pictures (flat drawings when off)" />
          <p className="hint">Pictures spin on their own when motion is on. Choose which ones:</p>
          <div className="toggle-grid">
            {TOOLS.filter(t => t.id !== "dyno").map(t => (
              <Toggle key={t.id} hue={t.hue} on={settings.spin[t.id] !== false} name={`${t.name} spins`} onChange={on => setSettings({ spin: { ...settings.spin, [t.id]: on } })} />
            ))}
          </div>
        </div>
      )}

      {section === "gear" && (
        <div className="settings-group">
          <SectionTitle>REFERENCE CHART</SectionTitle>
          <Toggle on={settings.referenceEnabled} onChange={referenceEnabled => setSettings({ referenceEnabled })} name="Show reference chart" />
          <Toggle on={settings.showDrawing} onChange={showDrawing => setSettings({ showDrawing })} name="Show tooth drawing" />
          <div className="field-pair narrow">
            <Field label="Smallest gear" value={String(settings.referenceMin)} step={1} min={3} onChange={v => clampRange(Math.round(Number(v)) || 3, settings.referenceMax)} />
            <Field label="Largest gear" value={String(settings.referenceMax)} step={1} min={3} onChange={v => clampRange(settings.referenceMin, Math.round(Number(v)) || settings.referenceMin)} />
          </div>
          <SectionTitle>REFERENCE COLUMNS</SectionTitle>
          <div className="toggle-grid">{columns.map(([key, label]) => <Toggle key={key} on={settings.columns[key]} onChange={() => flip("columns", key)} name={label} />)}</div>
          <SectionTitle>CALCULATOR FIELDS</SectionTitle>
          <div className="toggle-grid">{fields.map(([key, label]) => <Toggle key={key} on={settings.calculator[key]} onChange={() => flip("calculator", key)} name={label} />)}</div>
        </div>
      )}

      {section === "dyno" && (
        <div className="settings-group">
          <SectionTitle>CHART SIZE</SectionTitle>
          <div className="segmented">
            {(["small", "medium", "large"] as ChartSize[]).map(size => <Button key={size} solid hue={3} selected={settings.chartSize === size} onClick={() => setSettings({ chartSize: size })}>{size}</Button>)}
          </div>
        </div>
      )}

      {section === "keys" && (
        <div className="settings-group">
          <SectionTitle>KEYBOARD SHORTCUTS</SectionTitle>
          <p className="hint">Navigation uses Alt because browsers keep Ctrl+1…7, Ctrl+T and Ctrl+H for themselves. On a Mac, Alt is Option.</p>
          <dl className="shortcut-list">
            {SHORTCUTS.map(([keys, does]) => <div key={keys}><dt><kbd>{keys}</kbd></dt><dd>{does}</dd></div>)}
          </dl>
        </div>
      )}
      </div>

      <div className="settings-footer"><Button solid hue={3} onClick={() => setSettings({ ...defaultSettings })}>Reset to defaults</Button></div>
      <p className="hint about">
        {webViewVersion() ? `Web view ${webViewVersion()}` : "Web view unknown"} · screen {window.innerWidth}×{window.innerHeight} at {window.devicePixelRatio || 1}×
        {webViewVersion() > 0 && webViewVersion() < 111 ? " · Older web view: some effects are simplified. Updating Android System WebView in the Play Store restores them." : ""}
      </p>
      <footer className="settings-version" aria-label="App version">{APP_VERSION}</footer>
    </div>
  );
}

const previewColour = (id: string, key: "bg" | "panel" | "text") => THEMES[id as ThemeName][key];

function AppUpdates() {
  const { settings } = useApp();
  const update = useUpdate();
  const text = describeUpdate(update);
  const busy = update.status === "checking";
  return (
    <>
      <SectionTitle>APP UPDATES</SectionTitle>
      <Toggle on={settings.updateCheck} onChange={updateCheck => setSettings({ updateCheck })} name="Check for updates when the app opens" />
      <div className="segmented">
        <Button solid hue={1} onClick={() => void checkForUpdate(true)} disabled={busy}>Check now</Button>
        {update.update && update.status === "available" && <Button solid hue={2} onClick={installUpdate}>Open release</Button>}
      </div>
      <p className="hint">Installed version {APP_VERSION}. {text} Open release takes you to the newest Android release page in your browser. Download its APK and open it to install the update; your saved data should remain intact.</p>
    </>
  );
}
