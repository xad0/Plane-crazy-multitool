import { calculatePiston, parseNumber } from "../lib/math";
import { useTool } from "../lib/store";
import { Field, fmt, Message, Row } from "../components/ui";
import { PistonDrawing } from "../components/Visuals";
import { Picture } from "../pictures/Picture";

export function PistonTool() {
  const [s, patch] = useTool("piston");
  const length = calculatePiston(parseNumber(s.distance), parseNumber(s.pistons), parseNumber(s.value));
  return (
    <div className="tool-body split">
      <section className="pane inputs">
        <Field label="Crank distance" value={s.distance} onChange={distance => patch({ distance })} />
        <Field label="Amount of pistons" value={s.pistons} onChange={pistons => patch({ pistons })} step={1} min={1} />
        <Field label="Value" value={s.value} onChange={value => patch({ value })} />
        {length === null
          ? <Message>Enter non-negative values and at least one piston.</Message>
          : <div className="rows">
              <Row label="Piston length" value={fmt(length)} raw={length.toFixed(3)} accent big />
              {length > 4 && <Message tone="warn">VALUE EXCEEDS LIMIT</Message>}
            </div>}
      </section>
      <section className="pane drawing">
        <Picture tool="piston" hue={2} spec={length === null ? null : { kind: "pistons", count: Math.round(parseNumber(s.pistons)), distance: parseNumber(s.distance), value: parseNumber(s.value) }}
          caption={parseNumber(s.pistons) > 8 ? `Showing 8 of ${s.pistons.trim()} pistons` : undefined} fallback={<PistonDrawing count={parseNumber(s.pistons)} />} />
      </section>
    </div>
  );
}
