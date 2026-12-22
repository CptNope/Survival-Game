# The Wilds · Glide performance

Highlands and Glide ran in temporary Chromium profiles at 1600 × 900 on High with D3D11. Each 12.6-second run followed the same seeded sprint toward the Old Watch Post twice, cycling first person, third person and overhead every 2.1 seconds. Each comparison ran Highlands first. No graphics settings or world detail were reduced. The timed window excludes loading.

| Measurement | Highlands 1 | Glide 1 | Highlands 2 | Glide 2 | Highlands 3 | Glide 3 |
|---|---:|---:|---:|---:|---:|---:|
| Browser animation intervals above 24 ms | 4 | 0 | 1 | 0 | 5 | 0 |
| Longest animation interval (ms) | 50.0 | 16.8 | 33.4 | 16.8 | 50.0 | 16.8 |
| 99th percentile frame CPU time (ms) | 22.5 | 15.0 | 18.4 | 15.7 | 24.1 | 15.0 |
| Peak frame CPU time (ms) | 53.2 | 22.5 | 36.2 | 25.8 | 60.3 | 21.4 |
| 95th percentile active terrain queue time (ms) | 4.6 | 2.1 | 3.4 | 1.8 | 4.3 | 2.1 |
| 95th percentile steady sprint step error (mm) | 19.0 | 0.0 | 17.1 | 0.0 | 17.1 | 0.0 |

Animation intervals come from the document timeline and do not measure physical display presentation. CPU times measure elapsed time between Babylon's begin and end frame callbacks, including instrumentation. The second Highlands run overlapped a separate camera check. The first and third comparisons ran independently. Some Glide CPU frames still exceeded 16.7 ms. Browser scheduling, the GPU and other workloads can still cause hitches.

Step error is the absolute difference between the simulated horizontal distance and the expected distance at 9.5 m/s over the browser animation interval. For this metric the first 25 frames after each switch or reset are excluded. Glide uses the animation clock for movement, so very small step errors are expected. Zero values are rounded. The clock keeps the existing 50 ms cap after a stall.

The camera checks use a real browser session for cycling views and wheel zoom. The turn traces inject alternating small and large input increments at the mouse, touch and stick input paths. They check that smoothing reduces angular variation while preserving a 0.6-radian total turn. The obstruction test uses a controlled boundary, then checks camera release and teleport recovery. These checks do not cover physical touchscreens or controllers.

## Reproduction

The files in checks include raw paired traces, the camera results and test scripts. The browser checks use Node with Playwright, Python 3, CHROMIUM set to a Chromium executable, and a sibling highlands folder containing the prior build. Run `python checks/run.py pacing` with RUN set to the desired trial number. Run `python checks/run.py glide-camera` for controls and `node checks/upgrade.cjs` for the temporary save and offline cache upgrade. The geometry comparison uses `node checks/places-glide.mjs`.

The 123 automated tests include movement at multiple simulation rates, camera obstruction, zoom and seasonal repaint cancellation. The paired runs and browser checks are additional.
