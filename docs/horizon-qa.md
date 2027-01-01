# Homepage black hole verification

The homepage retains its WebGL lensing renderer. The CPU fallback now projects the local gas artwork into rotating disk bands, caches the star field at resize, and caps its drawing buffer at 1.25 CSS pixels per pixel. Narrow layouts enlarge the hole by 25%. Reduced motion remains supported. No deployment was performed.

## Verification

`npm run build` passed, including type checking, prerendering and the oldest-browser source check. `npm test` passed 318 tests with one skipped. The DOM test environment emitted canvas and scroll API warnings. `npx playwright test e2e/horizon-render.spec.ts` covers desktop, older-laptop, Android-sized, small Android, iPhone-sized and reduced-motion layouts. The tests check visible canvas, buffer dimensions, navigation and page errors. Screenshots were taken after the intro lifted.

[Android screenshot](horizon-qa/android.png) · [Laptop screenshot](horizon-qa/laptop.png)

## Performance observations

`npm run perf:horizon` samples five seconds of browser animation-frame cadence per profile against the server at `http://127.0.0.1:4191`. Set `PERF_BASE_URL` to override it. Results are saved to `perf/results/horizon-profiles.json`. Run against a production preview for release comparisons. These are Chromium emulations on the host, using CPU throttling, and do not measure physical device GPU throughput or guaranteed rendered FPS.

| Profile | CPU throttle | RAF cadence | p95 gap |
| --- | --- | --- | --- |
| Desktop | 1× | 60 fps | 17 ms |
| Older laptop | 4× | 33 fps | 33 ms |
| Pixel 5 layout | 4× | 30 fps | 50 ms |
| iPhone 13 layout in Chromium | 4× | 30 fps | 50 ms |
| Small Android layout | 6× | 18 fps | 67 ms |

All profiles used the canvas fallback on this host. The slowest profile remains below a smooth 30 fps target. Physical Android Chrome, iOS Safari and an older GPU-equipped laptop still need visual, thermal, touch and WebGL verification before release. No Android emulator or attached device was available here.
