import { calculateWheel, parseNumber, round3 } from "../lib/math";
import { useTool } from "../lib/store";
import { Field, fmt, Message, Row } from "../components/ui";
import { WheelDrawing } from "../components/Visuals";
import { Picture } from "../pictures/Picture";

export function WheelTool() {
  const [s, patch] = useTool("wheel");
  const result = calculateWheel(parseNumber(s.size));
  return (
    <div className="tool-body split">
      <section className="pane inputs">
        <Field label="Tire size (sm)" value={s.size} onChange={size => patch({ size })} step={1} min={2} />
        {!result
          ? <Message>Enter a whole tire size of 2 or more.</Message>
          : <div className="rows">
              <Row label="Angle lock" value={fmt(result.angleLock, "°")} raw={result.angleLock.toFixed(3)} accent />
              <Row label="Center angle" value={result.centerAngle === null ? "N/A" : fmt(result.centerAngle, "°")} raw={result.centerAngle === null ? null : result.centerAngle.toFixed(3)} />
              <Row label="Offset" value={fmt(round3(result.offset))} raw={round3(result.offset).toFixed(3)} />
              <Row label="Compressors" value={String(result.compressors)} />
              <Row label="Compressor value" value={fmt(result.compressorValue)} raw={result.compressorValue.toFixed(3)} />
            </div>}
      </section>
      <section className="pane drawing">
        <Picture tool="wheel" hue={1} spec={result ? { kind: "wheel", size: Math.round(parseNumber(s.size)) } : null}
          caption={result ? `${Math.round(parseNumber(s.size))} modules · ${Math.min(60, Math.round(parseNumber(s.size))) * 2} plates` : undefined} fallback={<WheelDrawing size={parseNumber(s.size)} />} />
      </section>
    </div>
  );
}
