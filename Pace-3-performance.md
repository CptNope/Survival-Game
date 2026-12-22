# The Wilds · Pace 3 performance

**Pace 3 stayed below 16.67 ms in the original third-person trouble spot in all four runs. It did not achieve zero overruns across the full route.** The two historical frames were at 19.85 and 20.40 seconds. In the surrounding 19.5–21 s window the slowest frame took 14.0 ms. Pace 2 also cleared that window in the two new comparisons, so the old spikes were intermittent.

## All four Pace 3 runs

Across 8,641 frames, 23 exceeded the CPU budget. There were two in first person, nine in third person and twelve overhead. Three intervals on the browser animation clock exceeded 24 ms. None of those three gaps coincided with an over-budget CPU frame. The earlier Pace 2 report used a different test session, so its two overruns are historical context. The newer runs are slower overall on both builds.

| Group | Build | Frames | Median | P95 | P99 | Peak | Switch peak | Overruns | Gaps |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| All | Pace 3 | 8641 | 5.9 | 11.1 | 14.1 | 22.3 | 18.5 | 23 | 3 |
| First | Pace 3 | 2941 | 5.1 | 9.9 | 13 | 22.3 | 15.2 | 2 | 2 |
| Third | Pace 3 | 2852 | 6.1 | 11.4 | 14.1 | 20.6 | 15.4 | 9 | 1 |
| Overhead | Pace 3 | 2848 | 6.3 | 11.8 | 14.6 | 19.7 | 18.5 | 12 | 0 |

The opening turns cover 2.6–4.5 seconds. The frontier window covers 19.5–21 seconds including the third-person segment.

| Group | Build | Frames | Median | P95 | P99 | Peak | Switch peak | Overruns | Gaps |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Opening turns | Pace 3 | 457 | 7.4 | 11.7 | 13.7 | 17.3 | 9.3 | 1 | 0 |
| Frontier | Pace 3 | 360 | 6.1 | 10.9 | 12.5 | 14 | 12.5 | 0 | 0 |
| Third person at frontier | Pace 3 | 216 | 6 | 10.9 | 12.5 | 14 | 12.5 | 0 | 0 |

## Matched comparisons

Pace 2 ran first in build1. Pace 3 ran first in build2. In these pairs Pace 3 reduced the median from 5.8 to 5.3 ms, P99 from 15.7 to 12.5 ms and overruns from 30 to 2. The median and P99 were lower in each view when both pairs were pooled. Most of Pace 2's overruns came in the second pair. Its 101.1 ms peak was an outlier. These values do not predict a steady overrun rate.

| Group | Build | Frames | Median | P95 | P99 | Peak | Switch peak | Overruns | Gaps |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| build1 | Pace 2 | 2155 | 5.5 | 9.7 | 12.5 | 101.1 | 22.1 | 3 | 3 |
| build1 | Pace 3 | 2162 | 5.3 | 9.5 | 12.5 | 18.6 | 14.2 | 1 | 0 |
| build2 | Pace 2 | 2160 | 6.2 | 12.5 | 17.4 | 26 | 16.2 | 27 | 2 |
| build2 | Pace 3 | 2159 | 5.4 | 9.7 | 12.5 | 18.5 | 18.5 | 1 | 1 |

| Group | Build | Frames | Median | P95 | P99 | Peak | Switch peak | Overruns | Gaps |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| All | Pace 2 | 4315 | 5.8 | 11.3 | 15.7 | 101.1 | 22.1 | 30 | 5 |
| All | Pace 3 | 4321 | 5.3 | 9.6 | 12.5 | 18.6 | 18.5 | 2 | 1 |
| First | Pace 2 | 1465 | 5.2 | 10.5 | 14.8 | 101.1 | 9.4 | 7 | 3 |
| First | Pace 3 | 1473 | 4.6 | 8.7 | 11.6 | 15.2 | 15.2 | 0 | 0 |
| Third | Pace 2 | 1426 | 6 | 11.9 | 16.7 | 24.4 | 22.1 | 15 | 2 |
| Third | Pace 3 | 1424 | 5.6 | 9.8 | 12.4 | 18.6 | 14.2 | 1 | 1 |
| Overhead | Pace 2 | 1424 | 6.1 | 11.2 | 15.1 | 20.3 | 16.2 | 8 | 0 |
| Overhead | Pace 3 | 1424 | 5.9 | 9.9 | 12.8 | 18.5 | 18.5 | 1 | 0 |

The two remaining Pace 3 overruns in the matched runs were 18.6 ms at 1.20 s in third person and 18.5 ms at 26.42 s switching to overhead. Neither frame had a pending local chunk. The original 19.5–21 s window had a lower peak on Pace 3, but Pace 2 had a lower P99 there.

| Group | Build | Frames | Median | P95 | P99 | Peak | Switch peak | Overruns | Gaps |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Opening turns | Pace 2 | 228 | 8.9 | 15.2 | 19.1 | 22.4 | 10.5 | 7 | 0 |
| Opening turns | Pace 3 | 229 | 6.9 | 11.8 | 13.5 | 14.7 | 8.9 | 0 | 0 |
| Frontier | Pace 2 | 180 | 5.6 | 8.5 | 10.1 | 15.7 | 6.2 | 0 | 0 |
| Frontier | Pace 3 | 180 | 5.1 | 8.1 | 10.9 | 12.2 | 8.5 | 0 | 0 |
| Third person at frontier | Pace 2 | 108 | 5.6 | 8.4 | 8.7 | 15.7 | 6.2 | 0 | 0 |
| Third person at frontier | Pace 3 | 108 | 5 | 7.9 | 10.9 | 12.2 | 8.5 | 0 | 0 |

## Additional repetitions

These two runs used the same build and route without an intervening baseline. Both had more over-budget frames than the matched runs. No single time or view accounted for every spike. The heaviest cluster occurred in overhead view around 13 seconds. There is no concurrent Pace 2 measurement for these runs.

| Group | Build | Frames | Median | P95 | P99 | Peak | Switch peak | Overruns | Gaps |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| check1 | Pace 3 | 2162 | 6.6 | 12.1 | 14.6 | 22.3 | 15.4 | 7 | 0 |
| check2 | Pace 3 | 2158 | 6.4 | 11.9 | 15.5 | 19.8 | 13.8 | 14 | 2 |

## Changes

- The HUD and terrain scheduler consult the same timestamp. A targeting refresh can no longer become due partway through preparing a chunk. Slow devices still get a streaming opportunity at least every other steady-view frame.
- Terrain generation plans the same seeded placements first. When a chunk needs new models, the game creates at most one missing model source per streaming step. The game publishes the complete group together and rechecks resource depletion. Synchronous loading and regrowth use the same placement plan.
- High prepares the vertex data for the 17 regional variants while loading. The arrays occupy about 2.03 MiB before use. Each variant consumes its saved arrays on first use. It does not create additional startup meshes, materials or GPU buffers. Medium and Low keep on-demand generation. Startup work and the number of frames needed to finish a new chunk can increase.
- The two fixed ground grids now compute normals with a smaller routine that preserves the original triangle order. Distant hills yield between groups of samples when the time budget runs out.
- Aiming skips frozen terrain and props whose world bounds lie outside the sight line’s bounding box. A small tolerance protects hits at edges. Aim assist also rejects distant plants before doing vector calculations.

- Point-of-interest and lair models use affine transforms and flat triangle normals during assembly. The existing loading pass also primes first- and third-person picking. No model detail, draw range or camera movement parameters were changed.

- The camera supplies Babylon with the current collision meshes in scene order once per movement check. Repeated slide tests reuse that list. Field props continue to use their existing separate collision resolver.
- Streaming checks elapsed time twice as often while sampling the ground. Grass uses two steps with a shared random sequence. Both steps use the same density and add the grass mesh only after all samples are ready.

## Method

Each pair uses two fresh Chromium contexts at 1600 × 900, High graphics and a 2× CPU slowdown applied after loading. The builds run serially with the order reversed in the second pair. The input script follows the same 36-second clock as the Pace 2 report. It includes sprinting, strafing, jumps, dodges, flight, zooming, repeated look reversals and camera changes. Each run uses the same random seed. Time-dependent collisions can lead to slightly different paths.

Times are milliseconds. A CPU frame is elapsed time between Babylon's start and end callbacks, including input and any driver stalls. Overruns exceed 1000/60 ms. P95 and P99 are nearest-rank percentiles. Gaps are intervals greater than 24 ms on the browser's document animation clock. That clock does not measure physical monitor presentation. No first frames, switches, spikes or gaps are removed. Internal function timers are disabled in the full comparisons.

## Development measurements

A diagnostic replay of Pace 2 recorded 10.5 ms in prop placement at 20.50 s. The historical two slow frames at 19.85 and 20.40 s have no internal timings. The replay identified work worth reducing but cannot attribute those exact two frames to one cause.

An early test split model preparation over frames but still built all the vertex data at first use. Its instrumented replay reached 10.1 ms of terrain work in one frame at 20.68 s. That led to the High preset's CPU buffer preparation. The diagnostic traces have suffix `profile`, include extra timing calls and are excluded from the full-run measurements.

The first two full comparisons included terrain and scheduling changes but preceded the aiming changes. That build had 15 overruns against 24 in Pace 2. GPU load varied between sessions. I observed 100% utilization near the earlier tests and 0% before the aiming and model assembly tests. Those are spot readings, not a continuous measurement. Compare the builds within each pair. The differences between sessions cannot be attributed entirely to code.


After the aiming changes and before the final model assembly changes, the two pairs labeled release1 and release2 recorded 13 CPU overruns for the intermediate build and 16 for Pace 2. Their pooled medians were 7.4 and 6.3 ms respectively. A subsequent diagnostic run with nested timers (suffix `deep`) measured up to 8.7 ms in a single point-of-interest placement, 7.5 ms in a legend update and 7.8 ms in a HUD update. These measurements motivated the final geometry and first-pick changes. Diagnostic traces are included for inspection, not pooled with the full comparisons.

The subsequent model assembly comparisons have suffixes `final1` and `final2` in the raw data. Those runs recorded five first-person overruns and none in the other two views. I then shortened terrain sampling work and changed camera collision filtering. The packaged version uses the suffixes `build1` and `build2`. Only those traces are included in the main results.

## Correctness checks

All 142 automated tests passed. The seven new checks cover the following cases.

- Terrain matched Pace 2 across 128 streamed chunks and 25 distant tiles, including heights, normals, vertex colors, resources, grass transforms, seasonal repainting and unload cleanup.
- All 17 precomputed regional variants matched the previous geometry and colors. Preparing the arrays created no additional scene meshes.
- Terrain and HUD scheduling used one timestamp. Depletion and regrowth were checked between planning and publication.
- In 360 targeting comparisons the nearest object and hit distance were unchanged. A further 225 camera collision comparisons matched the previous coordinator during sliding, construction, disabling and disposal with different collision masks.
- Points of interest, supply caches and the three lair models retained their vertex attributes and collision shapes.

The browser camera check passed the keyboard and wheel controls, nine turn traces, teleports and the water and dungeon routes with 4,800 simulated updates. The 18 image comparisons passed. Maximum difference was one color-channel level out of 255. The save test upgraded a populated Pace 2 profile through the service worker and checked structures, storage, planting, depleted resources, combat, day, inventory, dungeon progress and position.

## Repeat the checks

Use Python 3, Node, Playwright and a Chromium executable specified in `CHROMIUM`. Extract the new build alongside `pace2`. The full historical regression suite also references older builds. Start with a fresh PowerShell window in the extracted game folder.

```powershell
node --test checks/pace3.test.mjs
python checks/run.py pace3-camera
python checks/run.py pace3-parity
node checks/pace3-upgrade.cjs
$env:THROTTLE='2'
$env:ABBA='1'
$env:RUN='repeat'
python checks/run.py pace3-stress
python -X utf8 checks/pace3-report.py repeat1 repeat2
```

To review the included release traces without rerunning the game, use `python -X utf8 checks/pace3-report.py build1 build2`. Use `python -X utf8 checks/pace3-report.py check1 check2` for the two solo repetitions. For the earlier build before targeting changes, use suffixes `1 2`. The raw measurements are in `checks/{build}-vs3-{suffix}.json`. The summary script only reads the files.
