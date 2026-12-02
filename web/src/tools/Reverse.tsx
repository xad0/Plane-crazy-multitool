import { drivenFor, parseNumber, suggestPairs } from "../lib/math";
import { useTool } from "../lib/store";
import { CopyValue, Field, fmt, Message, Row } from "../components/ui";
import { Picture } from "../pictures/Picture";

const SMALLEST = 4, COUNT = 5, LIMIT = 60;

export function ReverseTool() {
  const [s, patch] = useTool("reverse");
  const target = parseNumber(s.ratio);
  const blank = (t: string) => t.trim() === "";
  const gear = (t: string) => { const n = parseNumber(t); return Number.isInteger(n) && n >= SMALLEST && n <= 200 ? n : null; };
  const driver = blank(s.driver) ? undefined : gear(s.driver), middle = blank(s.middle) ? SMALLEST : gear(s.middle);

  let problem = "", picks: ReturnType<typeof suggestPairs> = [];
  if (driver === null || middle === null) problem = "Gears need a whole tooth count from 4 to 200.";
  else if (!(target > 0)) problem = "Enter a ratio above 0.";
  else {
    if (driver !== undefined) picks = drivenFor(driver, target, SMALLEST, 200, COUNT);
    else {
      // Prefer small gears, but widen the search when they cannot get close.
      const near = suggestPairs(target, SMALLEST, LIMIT, COUNT);
      picks = near[0] && Math.abs(near[0].ratio - target) > target * 0.02 ? suggestPairs(target, SMALLEST, 200, COUNT) : near;
    }
    const best = picks[0];
    if (best && Math.abs(best.ratio - target) > target * 0.005) problem = `Closest these gears reach is ${fmt(best.ratio)}.`;
  }
  const idler = middle ?? SMALLEST, best = picks[0];

  return (
    <div className="tool-body split">
      <section className="pane inputs">
        <Field label="Ratio you want (driven / driver)" value={s.ratio} onChange={ratio => patch({ ratio })} />
        <Field label="Driver teeth (blank = smallest)" value={s.driver} onChange={driver => patch({ driver })} step={1} min={4} />
        <Field label="Middle gear teeth (blank = 4)" value={s.middle} onChange={middle => patch({ middle })} step={1} min={4} />
        {problem && <Message tone={picks.length ? "warn" : "error"}>{problem}</Message>}
        {picks.length > 0 && (
          <div className="picks" role="table" aria-label="Suggested gears">
            <div className="pick head" role="row">{["Driver", "Middle", "Driven", "Ratio"].map(h => <span key={h} role="columnheader">{h}</span>)}</div>
            {picks.map((pick, row) => (
              <div key={`${pick.driver}-${pick.driven}`} className={`pick${row === 0 ? " best" : ""}`} role="row">
                {([["driver", String(pick.driver)], ["middle", String(idler)], ["driven", String(pick.driven)], ["ratio", fmt(pick.ratio)]] as const).map(([name, value]) => (
                  <span key={name} role="cell"><CopyValue raw={value} label={`Reverse ${name}`} className={row === 0 ? "accented" : ""}>{value}</CopyValue></span>
                ))}
              </div>
            ))}
          </div>
        )}
        {best && (
          <div className="rows">
            <Row label="Output direction" value="same as input" raw={null} />
            <Row label="Middle gear speed" value={`${fmt(best.driver / idler)} x input`} raw={(best.driver / idler).toFixed(3)} />
          </div>
        )}
      </section>
      <section className="pane drawing">
        <Picture tool="reverse" hue={6} spec={best ? { kind: "gears", teeth: [best.driver, idler, best.driven] } : null}
          caption={best ? `${best.driver} → ${idler} → ${best.driven}` : undefined} fallback={<p className="visual-empty">Pick a ratio to see the gears</p>} />
      </section>
    </div>
  );
}
