import type { PluginOption } from 'vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const OLDEST = ['chrome99', 'edge99', 'firefox97', 'safari15.4', 'ios15.4'];

export default defineConfig(async ({ mode }) => {
  // The storefront uses handwritten CSS in src/styles; no Tailwind utilities
  // are used, so the Tailwind Vite plugin is deliberately not loaded.
  const plugins: PluginOption[] = [react()];

  // The Cloudflare plugin eagerly loads workerd, whose native binary is an
  // optional dependency. Docker serves the same static assets through Nginx,
  // and Vitest never needs a Workers runtime, so skip it there. Cloudflare
  // builds and local development keep the plugin.
  if (mode !== 'test' && process.env.BUILD_TARGET !== 'docker') {
    const { cloudflare } = await import('@cloudflare/vite-plugin');
    plugins.push(cloudflare());
  }

  if (process.env.BUILD_ANALYZE === '1') {
    const { visualizer } = await import('rollup-plugin-visualizer');
    plugins.push(
      visualizer({
        filename: 'bundle-report.html',
        gzipSize: true,
        brotliSize: true,
      }),
    );
  }

  return {
    plugins,
    // The prerender reads the manifest to link each page's own stylesheet
    // into its static HTML (scripts/prerender.mjs), then deletes it.
    // The oldest browsers the shop must work in: iPhones that stop at iOS 15
    // (6s, 7, first SE) and phones nobody updates. Without this the build
    // writes media queries as `(width <= 759px)`, which Safari before 16.4
    // ignores: those phones got the desktop layout.
    build: {
      manifest: true,
      target: OLDEST,
      cssTarget: OLDEST,
    },
    // With a Worker script (worker/index.js) the Cloudflare plugin would put
    // the site in dist/client; the prerender, catalogue snapshot and deploy
    // checks all expect dist/, so the site stays there and the Worker builds
    // beside it in dist-worker/.
    environments: {
      client: { build: { outDir: 'dist' } },
      crewww_storefront: { build: { outDir: 'dist-worker' } },
    },
    test: {
      include: ['src/**/*.{test,spec}.{ts,tsx}'],
      environment: 'jsdom',
      globals: true,
      setupFiles: './src/test/setup.ts',
      css: true,
      // WebGL-heavy component tests starve under the default worker count.
      maxWorkers: 4,
    },
  };
});
