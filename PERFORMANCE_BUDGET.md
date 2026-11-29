# Performance budgets

These are targets, not claims. Status is from the final live measurement of
the immersive target at commit `ae90fc7`.

| Metric | Budget | Mobile | Desktop | Status |
|---|---:|---:|---:|---|
| LCP | ≤ 2.5 s | 6.9 s | 1.4 s | Mobile fail, desktop pass |
| INP | ≤ 200 ms | not captured | not captured | Unavailable |
| CLS | ≤ 0.1 | 0 | 0 | Pass |
| FCP | report only | 1.6 s | 0.4 s | — |
| TBT | ≤ 200 ms | 1,670 ms | 690 ms | Fail |
| Lighthouse Performance | mobile ≥ 85, desktop ≥ 90 | 47 | 66 | Fail |
| Entry JS (gzip) | ≤ 150 kB | 147.5 kB | 147.5 kB | Pass |
| Three chunk (gzip) | ≤ 150 kB on immersive routes | 166 kB | 166 kB | Fail |
| First-load transfer | ≤ 1 MB | not re-measured post-deploy | — | Unavailable |
| WebGL init | report only | instrumented, not sampled | instrumented | Unavailable |
| Idle FPS | ≥ 50 on capable hardware | not sampled | not sampled | Unavailable |

## Enforcement

`npm run perf:check` runs `perf/check-perf.mjs` against a server on
`PERF_BASE_URL` (default `http://127.0.0.1:5199`) and fails when the local
budgets are exceeded. It is currently a manual gate, not a CI job.

To capture Lighthouse yourself:

```powershell
$env:CHROME_PATH = "C:\Users\BEAST\AppData\Local\ms-playwright\chromium-1255\chrome-win64\chrome.exe"
npx lighthouse "<url>" --only-categories=performance --output=json --output-path=perf.json
npx lighthouse "<url>" --preset=desktop --only-categories=performance --output=json --output-path=perf-desktop.json
```

## Next gates to close

1. Split the 1.4 s entry-bundle initialization into idle work; re-measure TBT.
2. Prioritize the selected colourway image and use `srcset` so mobile LCP drops.
3. Expose HIGH / BALANCED / LITE rendering profiles and measure FPS per profile.
4. Add the perf gate to CI once the budgets above are met locally.
