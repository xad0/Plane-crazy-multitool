// Stands in for CSS container queries on web views that lack them (before Chrome 105): each tool container gets
// data-cw="520 600 ..." listing the widths it has reached, and container-fallback.css styles from that.
export const CONTAINER_WIDTHS = [520, 600, 760, 980];
const SELECTOR = ".tile-body, .solo-body";

export const widthsFor = (width: number) => CONTAINER_WIDTHS.filter(w => width >= w).join(" ");

export function installContainerFallback() {
  if (typeof CSS !== "undefined" && CSS.supports?.("container-type: inline-size")) return;
  if (typeof ResizeObserver === "undefined" || typeof MutationObserver === "undefined") return;
  const seen = new WeakSet<Element>();
  const resize = new ResizeObserver(entries => {
    for (const entry of entries) (entry.target as HTMLElement).dataset.cw = widthsFor(entry.contentRect.width);
  });
  let queued = false;
  const scan = () => {
    queued = false;
    document.querySelectorAll(SELECTOR).forEach(el => { if (!seen.has(el)) { seen.add(el); resize.observe(el); } });
  };
  new MutationObserver(() => { if (!queued) { queued = true; requestAnimationFrame(scan); } }).observe(document.body, { childList: true, subtree: true });
  scan();
}
