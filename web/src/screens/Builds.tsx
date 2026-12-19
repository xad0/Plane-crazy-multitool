import { useState } from "react";
import { Button } from "../components/ui";
import { compareBuild, deleteBuild, loadBuild, pinBuild, saveBuild, useApp } from "../lib/store";

/** Saved builds: named sets of tool inputs and dyno data. */
export function Builds() {
  const { builds } = useApp();
  const [name, setName] = useState(""), [sure, setSure] = useState<number | null>(null);
  return (
    <div className="page builds">
      <h1 className="page-title title-dup">Saved builds</h1>
      <p className="hint">Saves the current tool inputs and dyno data; the same name replaces. Compare draws a saved run behind the current one on the dyno.</p>
      <form className="build-save" onSubmit={e => { e.preventDefault(); if (saveBuild(name)) setName(""); }}>
        <label className="field"><span>Build name</span>
          <input value={name} onChange={e => setName(e.target.value)} maxLength={60} autoComplete="off" spellCheck={false} />
        </label>
        <Button solid onClick={() => { if (saveBuild(name)) setName(""); }}>Save current build</Button>
      </form>
      {builds.length === 0 && <p className="hint">Nothing saved yet.</p>}
      <ul className="build-list">
        {builds.map((b, i) => (
          <li key={b.name}>
            <strong>{b.name}</strong>
            <span className="build-actions">
              <Button solid hue={0} onClick={() => loadBuild(i)}>Load</Button>
              <Button solid hue={1} selected={b.pinned} onClick={() => pinBuild(i)}>{b.pinned ? "★ Pinned" : "☆ Pin"}</Button>
              <Button solid hue={2} onClick={() => compareBuild(i)}>Compare</Button>
              {sure === i
                ? <Button solid hue={3} onClick={() => { deleteBuild(i); setSure(null); }}>Really delete?</Button>
                : <Button onClick={() => setSure(i)}>Delete</Button>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
