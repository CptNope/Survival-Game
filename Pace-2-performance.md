# The Wilds · Pace 2 performance

**Pace 2 had lower median and 99th-percentile CPU frame times in every view.** Across four matched runs per build at 2× CPU slowdown, the combined median fell from 4.3 to 3.7 ms and P99 from 11.9 to 10.1 ms. Pace 2 stayed within the 16.67 ms budget on 8,646 of 8,648 frames. The original hitch window had no overruns on any of the four passes.

Two third-person frames in the first run took 19.2 and 18.0 ms at 19.85 and 20.40 seconds. Neither coincided with a view switch. The longest of 216 switches took 10.1 ms. No browser animation interval exceeded 24 ms on Pace 2. No camera position discrepancy exceeded 0.02 mm and accumulated heading error stayed below 0.000001 radians.

## All four pairs by view

All timings are milliseconds. P95 and P99 are the 95th and 99th percentiles. Lower is better.

| Group | Build | Frames | Median | P95 | P99 | Peak | Peak switch | Overruns | Gaps |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| All | Flow | 8626 | 4.3 | 8.6 | 11.9 | 94.7 | 13.7 | 31 | 14 |
| All | Pace 2 | 8648 | 3.7 | 7.5 | 10.1 | 19.2 | 10.1 | 2 | 0 |
| First | Flow | 2941 | 3.9 | 8.4 | 11.6 | 33.5 | 11.9 | 8 | 4 |
| First | Pace 2 | 2945 | 3.5 | 7.1 | 9.8 | 16 | 7.2 | 0 | 0 |
| Third | Flow | 2844 | 4.6 | 9.3 | 12.8 | 94.7 | 13.7 | 13 | 4 |
| Third | Pace 2 | 2853 | 3.9 | 8.2 | 10.5 | 19.2 | 10.1 | 2 | 0 |
| Overhead | Flow | 2841 | 4.4 | 8.1 | 10.7 | 91.8 | 10.6 | 10 | 6 |
| Overhead | Pace 2 | 2850 | 3.8 | 7.2 | 9 | 15.8 | 8.6 | 0 | 0 |

## Results in each pair

| Group | Build | Frames | Median | P95 | P99 | Peak | Peak switch | Overruns | Gaps |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | Flow | 2162 | 5 | 9.6 | 12.3 | 17.3 | 13.7 | 2 | 0 |
| 1 | Pace 2 | 2162 | 4.2 | 8.5 | 11.3 | 19.2 | 10.1 | 2 | 0 |
| 2 | Flow | 2140 | 4.9 | 9.7 | 18.1 | 94.7 | 11.1 | 29 | 14 |
| 2 | Pace 2 | 2162 | 4.6 | 8.4 | 10.9 | 16 | 9.2 | 0 | 0 |
| verify1 | Flow | 2162 | 3.5 | 5.8 | 7.3 | 11.6 | 7.7 | 0 | 0 |
| verify1 | Pace 2 | 2162 | 3.3 | 5.5 | 7 | 12.2 | 7.1 | 0 | 0 |
| verify2 | Flow | 2162 | 4 | 7.4 | 9.9 | 15.1 | 9.3 | 0 | 0 |
| verify2 | Pace 2 | 2162 | 3.2 | 5.3 | 6.8 | 9.5 | 9.2 | 0 | 0 |

Timing varied substantially between runs. Flow recorded 29 of its 31 overruns in pair 2. The overrun counts alone are a poor estimate of how frequently the game will stutter on another playthrough. Pace 2 had lower median and P99 times in all four pairs, though its single slowest frame in pairs 1 and verify1 took longer than Flow’s.

Each run included 54 view changes, 148 zoom inputs, four jumps and three dodges. Pace 2 visited 11 chunk centers per run. Flow visited 10 or 11. The chosen inputs were identical, but the player paths were not exact replicas.

## Independent repeat with no other commands running from this session

Both builds stayed under budget in the two verification pairs. Pace 2 kept the advantage across all three camera views even without Flow’s spike in the earlier comparison.

| Group | Build | Frames | Median | P95 | P99 | Peak | Peak switch | Overruns | Gaps |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| All | Flow | 4324 | 3.7 | 6.8 | 8.8 | 15.1 | 9.3 | 0 | 0 |
| All | Pace 2 | 4324 | 3.3 | 5.4 | 6.9 | 12.2 | 9.2 | 0 | 0 |
| First | Flow | 1472 | 3.3 | 6.5 | 8.8 | 12.7 | 7.4 | 0 | 0 |
| First | Pace 2 | 1472 | 3 | 5.3 | 7 | 12.2 | 5.3 | 0 | 0 |
| Third | Flow | 1427 | 4.1 | 7.3 | 8.9 | 15.1 | 9.3 | 0 | 0 |
| Third | Pace 2 | 1426 | 3.5 | 5.7 | 7.1 | 9.2 | 9.2 | 0 | 0 |
| Overhead | Flow | 1425 | 3.8 | 6.4 | 8.1 | 10.7 | 8.1 | 0 | 0 |
| Overhead | Pace 2 | 1426 | 3.4 | 4.9 | 6.3 | 9.5 | 6.3 | 0 | 0 |

## Original hitch window across all four pairs

| Group | Build | Frames | Median | P95 | P99 | Peak | Peak switch | Overruns | Gaps |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 2.6–4.5 s | Flow | 457 | 7 | 11.7 | 15.1 | 17.3 | 11.7 | 2 | 0 |
| 2.6–4.5 s | Pace 2 | 456 | 6.1 | 10.9 | 13.3 | 16 | 9.2 | 0 | 0 |

## Additional tests and tradeoffs

The earlier Pace report recorded 23 frames above 16.67 ms in one of two slowed runs. The 2.6 to 4.5 second window above covers the full cluster. These are new runs on the same route. The historical count is context, not a concurrent baseline.

A 24-second diagnostic replay timed the terrain queue separately. Prop placement took up to 7.2 ms in one frame. That replay reached the frontier later, so it could not establish what caused the two slow frames near 20 seconds in pair 1. To see if moving more work to startup would help, I tried preparing every frontier model on High. That version used more memory up front. It had zero overruns in its first run and 20 in the reverse run, with 18 clustered from 7.4 through 8.5 seconds. It showed no consistent benefit. I removed the preload before the verification runs. This comparison cannot tell whether the preload caused the cluster.

The preload experiment has separate raw traces with suffixes `preload1` and `preload2`. These are excluded from the shipped build’s results because the code differed. The diagnostic uses `checks/pace-2stream.cjs` and the suffix `stream`. It has additional timing instrumentation.

| Group | Build | Frames | Median | P95 | P99 | Peak | Peak switch | Overruns | Gaps |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| preload1 | Flow | 2162 | 5.8 | 9.6 | 12.7 | 23.4 | 15.1 | 2 | 0 |
| preload1 | Pace 2 | 2162 | 4.9 | 9 | 11.5 | 16.5 | 15.8 | 0 | 0 |
| preload2 | Flow | 2162 | 4.1 | 9.1 | 13.3 | 18.4 | 15.4 | 3 | 0 |
| preload2 | Pace 2 | 2152 | 5.2 | 9.7 | 15.7 | 31.8 | 27.8 | 20 | 10 |

## How the comparison works

Each pair replays the same 36-second input script at 1600 × 900 on High in Chromium with 2× CPU slowdown. Flow goes first in pairs 1 and verify1. Pace 2 goes first in pairs 2 and verify2. The last two pairs ran without other commands on the PC from this session. Each run uses a fresh browser context. The script fixes the random seed, sprints, strafes, reverses the look direction, jumps and dodges. It uses the existing flight controls after 12 seconds to keep terrain streaming. View changes speed up during the last 12 seconds. Input follows elapsed time, so frame timing and collisions can alter the exact route.

CPU time here means elapsed milliseconds between Babylon's begin and end callbacks, including driver waits and the scripted input. An overrun exceeds 1000/60 ms. Gaps count intervals above 24 ms on the document animation clock. That clock is a browser timing proxy. These tests cannot measure the display's actual presentation timing, or how controls feel on other hardware. The reported percentiles use nearest ranks on all frames in each group, including the first frame.

## What changed

- The field renderer checks a bounding sphere and a rotated box together. This skips props and terrain outside the camera even when their larger bounding spheres overlap the view. Consecutive opaque field batches can reuse an identical WebGL material binding within a render pass.
- The sun keeps its own batches of frozen trees. Those batches follow the light's view so offscreen trees can cast shadows. Moving trees still render individually.
- On capable WebGL 2 devices, small deer and rabbit poses use vertex uniforms. This avoids uploading a floating-point texture on each pose change. The existing texture path remains available on devices with a smaller uniform budget.
- The game separates scheduled HUD targeting and terrain work where possible. If the HUD is due every frame it still allows streaming on alternate steady-view frames. Nearby targeting rejects faraway resources before computing an exact distance.

## Verification

All 135 automated checks passed, including four new regression tests. One compares 20,000 combinations of rotated bounds and camera planes with Babylon’s standard box test. The others exercise material invalidation, terrain progress during repeated HUD refreshes and the fallback for limited vertex uniforms.

The browser checks exercise keyboard movement, view changes, zoom, restoration, teleporting, nine turns and 4,800 mixed-timestep updates in water and a dungeon. A separate check loads a populated Pace save into Pace 2, updates the service worker and verifies the inventory, structures, garden, storage, depleted resources, dungeon progress, position, combat and day.

The image checks compare batched rendering with individual draws across five terrain and seasonal setups in all three views. The largest color-channel difference was one level out of 255. Three more checks compare deer and rabbit poses close up with different lights and shadows. Those matched exactly. Each pose path uses a separate mesh from initialization, as in the game. Switching bone storage on a mesh after it had rendered produced distorted reference geometry in a diagnostic test. The game never switches storage on a live rig.

## Repeat the tests

Place the extracted build next to folders named `flow` and `pace`. Use Python 3, Node with Playwright, and set `CHROMIUM` to a Chromium executable. Start with a fresh PowerShell session. The benchmark writes new traces to the checks folder.

```powershell
node --test --test-concurrency=2 wildlife.test.mjs checks/parity.test.mjs checks/cavern-parity.mjs checks/frontier.test.mjs checks/legends.test.mjs checks/arsenal.test.mjs checks/explorer.test.mjs checks/grove.test.mjs checks/meadow.test.mjs checks/hearth.test.mjs checks/timber.test.mjs checks/stockade.test.mjs checks/relics.test.mjs checks/highlands.test.mjs checks/glide.test.mjs checks/stride.test.mjs checks/flow.test.mjs checks/pace.test.mjs checks/pace2.test.mjs
python checks/run.py pace-2parity
python checks/run.py pace-2camera
node checks/pace-2upgrade.cjs
$env:THROTTLE='2'
$env:ABBA='1'
$env:RUN='repeat'
python checks/run.py pace-2stress
python -X utf8 checks/pace2-report.py repeat1 repeat2
```

Use `python -X utf8 checks/pace2-report.py 1 2 verify1 verify2` for the packaged build measurements. The raw traces follow the pattern `checks/{build}-vs2-{suffix}.json`.
