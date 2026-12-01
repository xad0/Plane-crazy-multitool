import { openTool, say, setTool } from "./store";
import type { ToolId } from "./tools";

// A tool name, optionally followed by its inputs: "gear 24", "train 12 36", "ratio 1.5", "dyno".
// Same grammar as the desktop app's quick search.
const aliases: Record<string, { tool: ToolId; most: number }> = {
  gear: { tool: "gear", most: 1 }, g: { tool: "gear", most: 1 }, view: { tool: "gear", most: 1 }, v: { tool: "gear", most: 1 },
  crank: { tool: "crank", most: 1 }, c: { tool: "crank", most: 1 },
  wheel: { tool: "wheel", most: 1 }, w: { tool: "wheel", most: 1 },
  dyno: { tool: "dyno", most: 0 }, d: { tool: "dyno", most: 0 },
  piston: { tool: "piston", most: 3 }, pistons: { tool: "piston", most: 3 }, p: { tool: "piston", most: 3 },
  train: { tool: "train", most: 4 }, t: { tool: "train", most: 4 },
  reverse: { tool: "reverse", most: 3 }, ratio: { tool: "reverse", most: 3 }, r: { tool: "reverse", most: 3 },
};

export function runSearch(text: string): boolean {
  const [head, ...rest] = text.trim().toLowerCase().split(/\s+/);
  const found = aliases[head ?? ""];
  const values = rest.map(word => word.replace(",", "."));
  if (!found || values.length > found.most || !values.every(v => Number.isFinite(Number(v)))) {
    say("Nothing matched. Try: gear 24, train 12 36, ratio 1.5, dyno");
    return false;
  }
  const [a, b, c, d] = values;
  switch (found.tool) {
    case "gear":    if (a) setTool("gear", { teeth: a, auto: true }); break;
    case "crank":   if (a) setTool("crank", { cylinders: a }); break;
    case "wheel":   if (a) setTool("wheel", { size: a }); break;
    case "piston":  setTool("piston", { ...(a && { distance: a }), ...(b && { pistons: b }), ...(c && { value: c }) }); break;
    case "train":   setTool("train", { ...(a && { a }), ...(b && { b }), ...(c && { c }), ...(d && { d }) }); break;
    case "reverse": setTool("reverse", { ...(a && { ratio: a }), ...(b && { driver: b }), ...(c && { middle: c }) }); break;
    case "dyno":    break;
  }
  openTool(found.tool);
  return true;
}
