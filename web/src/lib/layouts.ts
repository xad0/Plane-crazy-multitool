import { reconcile } from "./tiling";
import { isToolId, TOOLS, type ToolId } from "./tools";

/** The open tools and where they sit, kept under a name. */
export type SavedLayout = { name: string; tiles: ToolId[]; layout: string };

const indexes = (tiles: ToolId[]) => tiles.map(id => TOOLS.findIndex(t => t.id === id));

/** Adds a layout; the same name replaces it in place. */
export function withLayout(list: SavedLayout[], saved: SavedLayout): SavedLayout[] {
  const copy = { ...saved, tiles: [...saved.tiles] };
  return list.some(l => l.name === copy.name) ? list.map(l => (l.name === copy.name ? copy : l)) : [...list, copy];
}

/** Reads stored layouts, dropping damaged entries and unknown or repeated tools. */
export function readLayouts(value: unknown): SavedLayout[] {
  if (!Array.isArray(value)) return [];
  return value.reduce<SavedLayout[]>((list, item) => {
    if (typeof item?.name !== "string" || !item.name || !Array.isArray(item.tiles)) return list;
    const tiles = [...new Set<ToolId>(item.tiles.filter(isToolId))];
    if (tiles.length === 0) return list;
    const layout = typeof item.layout === "string" ? reconcile(item.layout, indexes(tiles)) : "";
    return withLayout(list, { name: item.name, tiles, layout });
  }, []);
}
