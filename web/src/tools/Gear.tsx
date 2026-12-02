import { useEffect, useMemo } from "react";
import { calculateGear, parseNumber, round3 } from "../lib/math";
import { setSettings, useApp, useTool } from "../lib/store";
import { Button, CopyValue, Field, fmt, Message, Row, SectionTitle, Toggle } from "../components/ui";
import { GearDots } from "../components/Visuals";
import { Picture } from "../pictures/Picture";

const columnNames: Array<[string, string, number]> = [
  ["teeth", "Teeth", 0], ["full", "Full", 1], ["half", "Half", 4], ["offset", "Offset", 5], ["value", "Value", 0], ["compressors", "Comp", 2],
];

export function GearTool() {
  const { settings } = useApp();
  const [s, patch] = useTool("gear");
  const teeth = parseNumber(s.teeth);
  const manual = !s.auto && settings.calculator.compressors;
  const result = calculateGear(teeth, manual ? parseNumber(s.compressors) : undefined);
  const lo = Math.max(3, Math.round(parseNumber(s.min)) || 3);
  const hi = Math.max(lo, Math.min(202, Math.round(parseNumber(s.max)) || lo));

  useEffect(() => { if (result && s.auto && s.compressors !== String(result.compressors)) patch({ compressors: String(result.compressors) }); });
  const rows = useMemo(() => Array.from({ length: Math.min(200, hi - lo + 1) }, (_, i) => ({ teeth: lo + i, ...calculateGear(lo + i)! })), [lo, hi]);
  const on = settings.calculator;
  const anyField = Object.entries(on).some(([key, enabled]) => key !== "warnings" && enabled);

  return (
    <div className={`tool-body gear-body${settings.referenceEnabled ? "" : " no-reference"}${settings.showDrawing ? "" : " no-drawing"}`}>
      {settings.referenceEnabled && (
        <section className="pane reference">
          <SectionTitle hue={1} right={<span className="reference-range">
            <Field label="From" value={s.min} onChange={v => patch({ min: v })} step={1} min={3} />
            <Field label="to" value={s.max} onChange={v => patch({ max: v })} step={1} min={3} />
          </span>}>REFERENCE</SectionTitle>
          <div className="table-scroll">
            <table className="reference-table">
              <thead><tr>{columnNames.filter(([key]) => settings.columns[key]).map(([key, name, hue]) => <th key={key} style={{ color: `var(--hue-${hue})` }}>{name}</th>)}</tr></thead>
              <tbody>
                {rows.map(row => (
                  <tr key={row.teeth} className={row.teeth === teeth ? "current" : ""}>
                    {settings.columns.teeth && <td><button type="button" className="link" onClick={() => patch({ teeth: String(row.teeth), auto: true })}>{row.teeth}</button></td>}
                    {settings.columns.full && <td><CopyValue raw={row.full.toFixed(3)} label="Full angle">{row.full.toFixed(3)}</CopyValue></td>}
                    {settings.columns.half && <td><CopyValue raw={row.half.toFixed(3)} label="Half angle">{row.half.toFixed(3)}</CopyValue></td>}
                    {settings.columns.offset && <td><CopyValue raw={row.offset.toFixed(3)} label="Offset">{row.offset.toFixed(3)}</CopyValue></td>}
                    {settings.columns.value && <td className="accented"><CopyValue raw={round3(row.compressorValue).toFixed(3)} label="Compressor value">{round3(row.compressorValue).toFixed(3)}</CopyValue></td>}
                    {settings.columns.compressors && <td><CopyValue raw={String(row.compressors)} label="Compressors">{row.compressors}</CopyValue></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {settings.showDrawing && (
        <section className="pane drawing">
          <Picture tool="gear" hue={0} spec={Number.isInteger(teeth) && teeth >= 3 && teeth <= 200 ? { kind: "ring", teeth } : null}
            caption={Number.isInteger(teeth) && teeth >= 3 && teeth <= 200 ? undefined : "The drawing shows 3 to 200 teeth"} fallback={<GearDots teeth={teeth} />} />
        </section>
      )}
      <section className="pane calculator">
        <SectionTitle hue={4}>CALCULATOR</SectionTitle>
        <div className="field-pair">
          <Field label="Teeth" value={s.teeth} onChange={v => patch({ teeth: v, auto: true })} step={1} min={3} />
          {on.compressors && <Field label="Compressors" value={s.compressors} disabled={s.auto} onChange={v => patch({ compressors: v, auto: false })} step={1} min={1} />}
        </div>
        {on.compressors && <Toggle on={s.auto} onChange={auto => patch({ auto })} name="Automatic compressors" />}
        {!result
          ? <Message>Enter a whole tooth count of 3 or more. Teeth 1–2 are mathematically invalid.</Message>
          : <div className="rows">
              {on.value && <Row label="Compressor value" value={fmt(round3(result.compressorValue))} raw={round3(result.compressorValue).toFixed(3)} accent />}
              {on.teeth && <Row label="Teeth" value={String(teeth)} />}
              {on.compressors && <Row label="Compressors" value={String(result.compressors)} />}
              {on.full && <Row label="Full angle" value={fmt(result.full, "°")} raw={result.full.toFixed(3)} />}
              {on.half && <Row label="Half angle" value={fmt(result.half, "°")} raw={result.half.toFixed(3)} />}
              {on.offset && <Row label="Offset" value={fmt(result.offset)} raw={result.offset.toFixed(3)} />}
              {!anyField && <p className="hint">Enable result fields in Settings → Gear.</p>}
              {on.warnings && result.compressorValue > 1 && <Message tone="warn">MORE COMPRESSORS NEEDED</Message>}
            </div>}
        {!settings.referenceEnabled && <Button onClick={() => setSettings({ referenceEnabled: true })} hue={1}>Show reference</Button>}
      </section>
    </div>
  );
}
