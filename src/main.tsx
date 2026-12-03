import React from "react";
import ReactDOM, { hydrateRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter } from "react-router-dom";
import { App } from "./app/App";
import "./styles/index.css";
import "./styles/experience.css";
import "./styles/drop-object.css";
import "./styles/command-palette.css";
import "./styles/verse.css";
import "./styles/performance.css";
import "./styles/graphics.css";
import { getDeviceTier } from "./lib/deviceTier";
import { initGraphicsBudget } from "./lib/graphicsBudget";

// Establish the rendering budget once on startup (sets data-tier and
// data-graphics). Every canvas, scene and CSS effect reads this one budget.
if (typeof window !== "undefined") {
  getDeviceTier();
  initGraphicsBudget();
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      staleTime: 60_000,
      gcTime: 300_000,
    },
  },
});

// After a deploy, a stale HTML copy can request chunk filenames that no
// longer exist. Reload once from the network so the visitor lands on the
// current build instead of the error boundary.
let recovering = false;
window.addEventListener(
  "error",
  (event) => {
    const node = event.target as HTMLElement | null;
    if (recovering || !node) return;
    if (node.tagName !== "SCRIPT" && node.tagName !== "LINK") return;
    recovering = true;
    const url = new URL(window.location.href);
    url.searchParams.set("__crewww_recover", String(Date.now()));
    window.location.replace(url.toString());
  },
  true,
);

const container = document.getElementById("root")!;
const app = (
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>
);

// Build-time prerendered pages keep their HTML visible while the bundle loads;
// hydrate them instead of throwing the markup away and repainting. The SPA
// fallback (Cloudflare serves /index.html for unknown paths) is itself the
// prerendered home page, so a route mismatch must be discarded rather than
// hydrated — otherwise React diffs the home page against the requested route.
const normalize = (value: string) => value.replace(/\/+$/, "") || "/";
const prerenderedRoute = container.dataset.route;
// The immersive room is stateful and mounts WebGL; mounting fresh avoids
// hydrating markup that changes with URL-driven product state.
const clientOnly = window.location.pathname.startsWith(
  "/drops/psychedelic-minds",
);
const canHydrate =
  !clientOnly &&
  container.hasChildNodes() &&
  !!prerenderedRoute &&
  normalize(prerenderedRoute) === normalize(window.location.pathname);

if (canHydrate) hydrateRoot(container, app);
else {
  container.replaceChildren();
  ReactDOM.createRoot(container).render(app);
}

// A successful boot clears the one-shot recovery flag so a later deploy can
// still auto-recover in the same browser session.
try {
  window.sessionStorage.removeItem("crewww:recover");
} catch {
  /* storage may be unavailable */
}
