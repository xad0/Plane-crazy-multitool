import { Component, type ReactNode } from "react";

const KEY = "pc-multitool.web.v2";

/** Shows a way out instead of a blank screen when something in the app throws. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: unknown) { console.error("PC Multitool crashed", error); }

  // Saved settings can be what crashes the app, so offering to clear them is the one reliable fix.
  private reset = () => {
    try { localStorage.removeItem(KEY); } catch { /* storage may be blocked */ }
    location.reload();
  };

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="crash" role="alert">
        <h1>Something went wrong</h1>
        <p>Reload the app. If it keeps happening, reset the saved settings and layout (your pinned builds are cleared too).</p>
        <div className="crash-actions">
          <button type="button" onClick={() => location.reload()}>Reload</button>
          <button type="button" onClick={this.reset}>Reset saved data</button>
        </div>
      </div>
    );
  }
}
