import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { installContainerFallback } from "./lib/containers";
import { isNative } from "./lib/layout";
import "@fontsource/barlow-semi-condensed/latin-500.css";
import "@fontsource/barlow-semi-condensed/latin-700.css";
import "./styles.css";
import "./container-fallback.css";
import "./phone.css";
import "./compat.css";

installContainerFallback();

createRoot(document.getElementById("root")!).render(
  <StrictMode><ErrorBoundary><App /></ErrorBoundary></StrictMode>,
);

// Offline support for the installed web app. The Android app already ships its files, so it skips this.
if ("serviceWorker" in navigator && import.meta.env.PROD && !isNative()) {
  window.addEventListener("load", () => { navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {}); });
}
