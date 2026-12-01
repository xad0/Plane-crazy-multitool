import type { ComponentType } from "react";
import type { ToolId } from "../lib/tools";
import { CrankTool } from "./Crank";
import { DynoTool } from "./Dyno";
import { GearTool } from "./Gear";
import { PistonTool } from "./Piston";
import { ReverseTool } from "./Reverse";
import { TrainTool } from "./Train";
import { WheelTool } from "./Wheel";

export const toolComponents: Record<ToolId, ComponentType> = {
  gear: GearTool, crank: CrankTool, wheel: WheelTool, dyno: DynoTool, piston: PistonTool, train: TrainTool, reverse: ReverseTool,
};
