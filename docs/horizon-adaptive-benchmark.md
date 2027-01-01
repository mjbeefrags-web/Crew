# Adaptive resolution benchmark

Single Chromium emulation run on the same host and profile settings as the previous `perf/results/horizon-profiles.json` baseline. Each sample lasts five seconds after the intro. RAF cadence measures browser scheduling, not GPU throughput. The canvas renderer was used throughout.

| Profile | Previous RAF fps | Current RAF fps | Current p95 frame gap | Current buffer / CSS width |
| --- | ---: | ---: | ---: | ---: |
| Desktop | 60 | 60 | 17 ms | 1440 / 1440 |
| Older laptop, 4× CPU | 33 | 31 | 50 ms | 1366 / 1366 |
| Pixel 5, 4× CPU | 30 | 29 | 50 ms | 491 / 393 |
| Small Android, 6× CPU | 18 | 33 | 67 ms | 360 / 360 |

The small Android buffer dropped from 1.25× to 1× CSS resolution in the sampled run. This is an emulated result and can vary between runs. Hardware WebGL and physical phones were unavailable for measurement. The previous screenshots show the visual baseline. Browser tests verify scene visibility and navigation, but do not establish pixel-level visual equivalence.

TypeScript, formatting, ESLint, CSS checks, production build, 318 unit tests and 94 Chromium browser tests passed. One unit test and one browser test were skipped. The browser suite includes black-hole transitions and reduced motion. The dependency audit remains unresolved and was not modified. No merge or deployment was performed.
