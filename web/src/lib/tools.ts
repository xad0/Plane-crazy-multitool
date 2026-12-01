export type ToolId = "gear" | "crank" | "wheel" | "dyno" | "piston" | "train" | "reverse";

export type ToolInfo = { id: ToolId; name: string; short: string; hue: number; blurb: string };

// `hue` indexes the shared accent order (see theme.ts), the same colours the desktop app gives each tool.
export const TOOLS: ToolInfo[] = [
  { id: "gear",    name: "Gear",       short: "Ge", hue: 0, blurb: "Angles, offset and compressors for a tooth count, plus a reference chart." },
  { id: "crank",   name: "Crank",      short: "Cr", hue: 4, blurb: "Phase spacing for inline, V and boxer engines." },
  { id: "wheel",   name: "Wheel",      short: "Wh", hue: 1, blurb: "Lock angle, offset and compressors for a tire size." },
  { id: "dyno",    name: "Dyno",       short: "Dy", hue: 3, blurb: "Graph BHP and torque from SPS samples; compare runs." },
  { id: "piston",  name: "Piston",     short: "Pi", hue: 2, blurb: "Piston length from crank distance, count and value." },
  { id: "train",   name: "Gear train", short: "Tr", hue: 5, blurb: "Reduction, output speed and torque through one or two stages." },
  { id: "reverse", name: "Reverse",    short: "Rv", hue: 6, blurb: "Find tooth counts that reach a target ratio." },
];

export const toolInfo = (id: ToolId) => TOOLS.find(t => t.id === id)!;
export const isToolId = (value: unknown): value is ToolId => TOOLS.some(t => t.id === value);
