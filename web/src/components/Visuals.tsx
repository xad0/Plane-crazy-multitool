import { useMemo } from "react";
import { toothRadius } from "../lib/math";

/** One dot per tooth around a circle; the first tooth is highlighted. */
export function GearDots({ teeth }: { teeth: number }) {
  if (!Number.isInteger(teeth) || teeth < 3 || teeth > 400) return <div className="visual-empty">Enter 3 or more teeth</div>;
  const r = 40, dot = Math.max(0.6, Math.min(3.2, (Math.PI * 2 * r) / teeth / 2.6));
  return (
    <svg className="visual" viewBox="-50 -50 100 100" role="img" aria-label={`${teeth} teeth around a gear`}>
      {Array.from({ length: teeth }, (_, i) => {
        const a = -Math.PI / 2 + (i * Math.PI * 2) / teeth;
        return <circle key={i} cx={r * Math.cos(a)} cy={r * Math.sin(a)} r={dot} className={i === 0 ? "dot first" : "dot"} />;
      })}
    </svg>
  );
}

/** Closed outline of a gear: trapezoid teeth on a circle. */
function gearPath(teeth: number, outer: number, depth: number) {
  const inner = outer - depth, step = (Math.PI * 2) / teeth, pts: string[] = [];
  for (let i = 0; i < teeth; i++) {
    const a = i * step;
    const spec: Array<[number, number]> = [[inner, -0.5], [outer, -0.28], [outer, 0.28], [inner, 0.5]];
    for (const [radius, k] of spec) pts.push(`${(radius * Math.cos(a + k * step)).toFixed(2)},${(radius * Math.sin(a + k * step)).toFixed(2)}`);
  }
  return `M${pts.join("L")}Z`;
}

export function Gear({ teeth, radius, cx, cy, turn, className }: { teeth: number; radius: number; cx: number; cy: number; turn: number; className: string }) {
  const depth = Math.max(1.2, Math.min(radius * 0.22, 5));
  const d = useMemo(() => gearPath(Math.min(teeth, 120), radius, depth), [teeth, radius, depth]);
  return (
    <g transform={`translate(${cx} ${cy}) rotate(${turn})`} className={className}>
      <path d={d} />
      <circle r={radius * 0.28} className="hub" />
      <circle r={radius * 0.1} className="axle" />
    </g>
  );
}

/** Meshing gears sized by their tooth counts. Stages run top to bottom, each on its own row. */
export function TrainDrawing({ stages }: { stages: Array<[number, number]> }) {
  const valid = stages.filter(([a, b]) => toothRadius(a) && toothRadius(b));
  if (valid.length === 0) return <div className="visual-empty">Enter driver and driven teeth</div>;
  const biggest = Math.max(...valid.flatMap(([a, b]) => [toothRadius(a)!, toothRadius(b)!]));
  const scale = 36 / biggest, rowHeight = 84;
  const rows = valid.map(([a, b], row) => {
    const ra = toothRadius(a)! * scale, rb = toothRadius(b)! * scale;
    const x1 = -(ra + rb) / 2, x2 = x1 + ra + rb - 1.2;
    return { a, b, ra, rb, x1, x2, y: row * rowHeight };
  });
  const left = Math.min(...rows.map(r => r.x1 - r.ra)) - 4, right = Math.max(...rows.map(r => r.x2 + r.rb)) + 4;
  return (
    <svg className="visual" viewBox={`${left} ${-rowHeight / 2} ${right - left} ${rowHeight * rows.length}`} role="img" aria-label="Gear train drawing">
      {rows.map(({ a, b, ra, rb, x1, x2, y }, row) => (
        <g key={row}>
          <Gear teeth={a} radius={ra} cx={x1} cy={y} turn={0} className="gear driver" />
          <Gear teeth={b} radius={rb} cx={x2} cy={y} turn={180 / b} className="gear driven" />
        </g>
      ))}
    </svg>
  );
}

/** A wheel with one plate per module around the rim; the first plate is highlighted. */
export function WheelDrawing({ size }: { size: number }) {
  if (!Number.isInteger(size) || size < 2 || size > 200) return <div className="visual-empty">Enter a tire size</div>;
  const rim = 40, plate = Math.max(1, Math.min(10, (Math.PI * 2 * rim) / size - 1.2));
  return (
    <svg className="visual" viewBox="-50 -50 100 100" role="img" aria-label={`Wheel with ${size} modules`}>
      <circle r={rim} className="rim" />
      {size <= 60 && Array.from({ length: size }, (_, i) => {
        const a = (i * 360) / size - 90;
        return <line key={`s${i}`} x1="0" y1="0" x2={rim * Math.cos((a * Math.PI) / 180)} y2={rim * Math.sin((a * Math.PI) / 180)} className="spoke" />;
      })}
      {Array.from({ length: size }, (_, i) => (
        <rect key={i} x={-plate / 2} y={-rim - 3} width={plate} height="6" rx="1" className={i === 0 ? "plate first" : "plate"} transform={`rotate(${(i * 360) / size})`} />
      ))}
      <circle r="4" className="hub" />
    </svg>
  );
}

/** Cylinders with pistons placed by each crank position's phase. The first position is highlighted. */
export function CrankDrawing({ phases }: { phases: number[] }) {
  const shown = phases.slice(0, 16), count = shown.length;
  if (count === 0) return <div className="visual-empty">Enter a cylinder count</div>;
  const gap = Math.min(24, 190 / count), width = gap * 0.7;
  const total = gap * count;
  return (
    <svg className="visual" viewBox={`${-total / 2 - 8} -45 ${total + 16} 100`} role="img" aria-label="Pistons at their crank phases">
      {shown.map((phase, i) => {
        const x = -total / 2 + gap * i + gap / 2, lift = Math.cos((phase * Math.PI) / 180);
        const top = -34 + (1 - lift) * 16;
        const pin = { x, y: 38 + lift * 6 };
        return (
          <g key={i}>
            <rect x={x - width / 2} y="-38" width={width} height="52" rx="3" className="cylinder" />
            <line x1={x} y1={top + 8} x2={pin.x} y2={pin.y} className="rod" />
            <rect x={x - width / 2 + 1} y={top} width={width - 2} height="10" rx="2" className={i === 0 ? "piston first" : "piston"} />
            <circle cx={pin.x} cy={pin.y} r="3" className="journal" />
          </g>
        );
      })}
      <line x1={-total / 2} y1="38" x2={total / 2} y2="38" className="shaft" />
    </svg>
  );
}

/** A crank disc driving a rod and a row of pistons. */
export function PistonDrawing({ count }: { count: number }) {
  const n = Number.isInteger(count) && count > 0 ? Math.min(count, 8) : 0;
  if (!n) return <div className="visual-empty">Enter a piston count</div>;
  return (
    <svg className="visual" viewBox="-100 -30 200 60" role="img" aria-label="Pistons driven by a crank disc">
      {Array.from({ length: n }, (_, i) => <rect key={i} x={-92 + i * 14} y="-9" width="10" height="18" rx="2" className={i === 0 ? "piston first" : "piston"} />)}
      <line x1={-92 + (n - 1) * 14 + 10} y1="0" x2="62" y2="-14" className="rod" />
      <circle cx="74" cy="0" r="22" className="disc" />
      <circle cx="62" cy="-14" r="3" className="journal" />
      <circle cx="74" cy="0" r="4" className="hub" />
    </svg>
  );
}
