import { toolInfo, type ToolId } from "../lib/tools";
import { tint } from "../components/ui";
import { toolComponents } from "../tools";

export function Solo({ id }: { id: ToolId }) {
  const info = toolInfo(id), Tool = toolComponents[id];
  return (
    <div className="solo" style={tint(info.hue)}>
      <h1 className="solo-title">{info.name}</h1>
      <div className="solo-body"><Tool /></div>
    </div>
  );
}
