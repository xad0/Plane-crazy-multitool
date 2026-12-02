import { parseNumber, trainRatio, type GearStage } from "../lib/math";
import { useTool } from "../lib/store";
import { Field, fmt, Message, Row } from "../components/ui";
import { TrainDrawing } from "../components/Visuals";
import { Picture } from "../pictures/Picture";

export function TrainTool() {
  const [s, patch] = useTool("train");
  const [a, b, c, d] = [s.a, s.b, s.c, s.d].map(parseNumber);
  const second = s.c.trim() !== "" || s.d.trim() !== "";
  const valid = (n: number) => Number.isInteger(n) && n >= 3 && n <= 500;
  const stages: GearStage[] = [[a, b], ...(second ? [[c, d] as GearStage] : [])];
  const ratio = stages.every(([x, y]) => valid(x) && valid(y)) ? trainRatio(stages) : null;
  return (
    <div className="tool-body split">
      <section className="pane inputs">
        <div className="field-pair">
          <Field label="Driver teeth" value={s.a} onChange={a => patch({ a })} step={1} min={3} />
          <Field label="Driven teeth" value={s.b} onChange={b => patch({ b })} step={1} min={3} />
        </div>
        <div className="field-pair">
          <Field label="2nd driver (optional)" value={s.c} onChange={c => patch({ c })} step={1} min={3} />
          <Field label="2nd driven (optional)" value={s.d} onChange={d => patch({ d })} step={1} min={3} />
        </div>
        {ratio === null
          ? <Message>Gears need a whole tooth count from 3 to 500{second ? ", and both second-stage gears" : ""}.</Message>
          : <div className="rows">
              <Row label="Reduction" value={`${ratio.toFixed(3)} : 1`} raw={ratio.toFixed(3)} accent big />
              <Row label="Output speed" value={`${fmt(1 / ratio)} x input`} raw={(1 / ratio).toFixed(3)} />
              <Row label="Output torque (no losses)" value={`${fmt(ratio)} x input`} raw={ratio.toFixed(3)} />
            </div>}
      </section>
      <section className="pane drawing">
        <Picture tool="train" hue={5} fallback={<TrainDrawing stages={ratio === null ? [] : stages} />}
          spec={ratio === null ? null : { kind: "train", first: [a, b], ...(second ? { second: [c, d] as [number, number] } : {}) }} />
      </section>
    </div>
  );
}
