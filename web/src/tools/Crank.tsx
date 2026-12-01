import { calculateCrank, parseNumber, type CrankLayout } from "../lib/math";
import { useTool } from "../lib/store";
import { Button, Field, fmt, Message, Row } from "../components/ui";
import { CrankDrawing } from "../components/Visuals";

export function CrankTool() {
  const [s, patch] = useTool("crank");
  const result = calculateCrank(s.layout, parseNumber(s.cylinders));
  return (
    <div className="tool-body split">
      <section className="pane inputs">
        <div className="segmented">
          {(["Inline", "V", "Boxer"] as CrankLayout[]).map(layout => (
            <Button key={layout} solid hue={4} selected={s.layout === layout} onClick={() => patch({ layout })}>{layout}</Button>
          ))}
        </div>
        <Field label="Cylinders" value={s.cylinders} onChange={cylinders => patch({ cylinders })} step={1} min={1} />
        {!result
          ? <Message>Cylinder count must be a positive whole number.</Message>
          : <div className="rows">
              <Row label="Effective positions" value={String(result.positions)} accent big />
              <Row label="Base phase spacing" value={fmt(result.angle, "°")} raw={result.angle.toFixed(3)} />
              {result.phases.map((phase, i) => <Row key={i} label={`Position ${i + 1}`} value={fmt(phase, "°")} raw={phase.toFixed(3)} />)}
            </div>}
      </section>
      <section className="pane drawing"><CrankDrawing phases={result?.phases ?? []} /><p className="caption">{result ? `${result.positions} crank positions` : ""}</p></section>
    </div>
  );
}
