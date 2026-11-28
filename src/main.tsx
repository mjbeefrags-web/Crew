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
// hydrate them instead of throwing the markup away and repainting.
if (container.hasChildNodes()) hydrateRoot(container, app);
else ReactDOM.createRoot(container).render(app);
