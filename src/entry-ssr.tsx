import { Writable } from "node:stream";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToPipeableStream } from "react-dom/server";
import { seoCapture, type SeoOptions } from "./lib/useSeo";
import { MemoryRouter } from "react-router-dom";
import { App } from "./app/App";

/**
 * Build-time renderer. Never used in the browser. Streaming is used so
 * React.lazy page chunks resolve before we capture the HTML; renderToString
 * would emit only the Suspense fallback for the home page.
 */
export function render(
  route: string,
): Promise<{ html: string; seo: SeoOptions | null }> {
  seoCapture.current = null;
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 60_000 } },
  });
  const tree = (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[route]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>
  );

  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    const sink = new Writable({
      write(chunk, _encoding, callback) {
        chunks.push(Buffer.from(chunk));
        callback();
      },
      final(callback) {
        resolve({
          html: Buffer.concat(chunks).toString("utf8"),
          seo: seoCapture.current,
        });
        callback();
      },
    });
    const { pipe, abort } = renderToPipeableStream(tree, {
      // Never outline a finished Suspense boundary: outlined content needs
      // React's inline reveal scripts ($RC, $RB...), which the storefront's
      // Content-Security-Policy (public/_headers) does not allow.
      progressiveChunkSize: Number.POSITIVE_INFINITY,
      onAllReady() {
        pipe(sink);
      },
      onError(error) {
        abort();
        reject(error);
      },
    });
  });
}
