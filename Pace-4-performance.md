# The Wilds · Pace 4 performance

**All six measured runs stayed below the 16.67 ms CPU budget in first person, third person and overhead.** Across 12,972 frames, the peak was 8.1 ms with 2× CPU slowdown and 15.0 ms with 3× slowdown. The 324 view switches peaked at 10.4 ms. Each run included 54 view changes, 148 zoom inputs, four jumps, three dodges and 10 or 11 chunk centers.

The previous Pace 3 report recorded 23 overruns on its four 2× runs. In this session, Pace 3 also stayed under budget in both paired tests. The original slowdown did not reproduce on the baseline. The new build met the target in these tests, but the results cannot establish that every future run will do so under different background workloads.

## All four 2× runs

| Group | Build | Frames | Median | P95 | P99 | Peak | Switch peak | Overruns | Gaps |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| All | Pace 4 | 8648 | 2.7 | 4.1 | 5.1 | 8.1 | 6.2 | 0 | 0 |
| First | Pace 4 | 2947 | 2.5 | 3.9 | 4.6 | 7.1 | 4.6 | 0 | 0 |
| Third | Pace 4 | 2854 | 2.8 | 4.3 | 5.6 | 7.4 | 6.2 | 0 | 0 |
| Overhead | Pace 4 | 2847 | 2.8 | 4 | 5.1 | 8.1 | 5.3 | 0 | 0 |

| Group | Build | Frames | Median | P95 | P99 | Peak | Switch peak | Overruns | Gaps |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Opening turns | Pace 4 | 456 | 3.7 | 4.8 | 6.4 | 7.4 | 5 | 0 | 0 |
| Frontier | Pace 4 | 360 | 2.8 | 3.9 | 4.3 | 4.7 | 3.3 | 0 | 0 |
| Third person at frontier | Pace 4 | 216 | 3 | 4.1 | 4.7 | 4.7 | 3.3 | 0 | 0 |

## Both 3× runs

| Group | Build | Frames | Median | P95 | P99 | Peak | Switch peak | Overruns | Gaps |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| All | Pace 4 | 4324 | 4.5 | 6.9 | 8.6 | 15 | 10.4 | 0 | 0 |
| First | Pace 4 | 1473 | 4.1 | 6.5 | 7.9 | 15 | 6.7 | 0 | 0 |
| Third | Pace 4 | 1427 | 4.7 | 7.3 | 9.3 | 11.9 | 10.4 | 0 | 0 |
| Overhead | Pace 4 | 1424 | 4.7 | 6.6 | 8.1 | 12.5 | 6.9 | 0 | 0 |

| Group | Build | Frames | Median | P95 | P99 | Peak | Switch peak | Overruns | Gaps |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Opening turns | Pace 4 | 229 | 6 | 7.9 | 9.6 | 9.7 | 7.8 | 0 | 0 |
| Frontier | Pace 4 | 180 | 4.8 | 6.1 | 6.5 | 7.1 | 5.3 | 0 | 0 |
| Third person at frontier | Pace 4 | 108 | 4.8 | 6 | 6.4 | 6.5 | 5.2 | 0 | 0 |

## Paired 2× comparison

The pooled median fell by 0.1 ms in each view. Third-person P99 was unchanged and the third-person peak rose from 7.0 to 7.4 ms. The slowest switch fell from 6.7 to 5.6 ms.

| Group | Build | Frames | Median | P95 | P99 | Peak | Switch peak | Overruns | Gaps |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| pair1 | Pace 3 | 2162 | 2.8 | 4.3 | 5.3 | 7.5 | 6.7 | 0 | 0 |
| pair1 | Pace 4 | 2162 | 2.7 | 4.2 | 5.4 | 7.4 | 5.4 | 0 | 0 |
| pair2 | Pace 3 | 2162 | 2.8 | 4.3 | 5.4 | 8.5 | 6 | 0 | 0 |
| pair2 | Pace 4 | 2162 | 2.6 | 4.1 | 5.1 | 7.1 | 5.6 | 0 | 0 |

| Group | Build | Frames | Median | P95 | P99 | Peak | Switch peak | Overruns | Gaps |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| All | Pace 3 | 4324 | 2.8 | 4.3 | 5.3 | 8.5 | 6.7 | 0 | 0 |
| All | Pace 4 | 4324 | 2.7 | 4.1 | 5.2 | 7.4 | 5.6 | 0 | 0 |
| First | Pace 3 | 1472 | 2.5 | 4.1 | 5.1 | 7.5 | 5.2 | 0 | 0 |
| First | Pace 4 | 1474 | 2.4 | 4 | 4.6 | 6.1 | 4.3 | 0 | 0 |
| Third | Pace 3 | 1427 | 3 | 4.5 | 5.7 | 7 | 6.7 | 0 | 0 |
| Third | Pace 4 | 1428 | 2.9 | 4.4 | 5.7 | 7.4 | 5.6 | 0 | 0 |
| Overhead | Pace 3 | 1425 | 2.9 | 4.2 | 5.7 | 8.5 | 4.9 | 0 | 0 |
| Overhead | Pace 4 | 1422 | 2.8 | 4 | 5.1 | 7 | 4.2 | 0 | 0 |

## Repeated runs

| Group | Build | Frames | Median | P95 | P99 | Peak | Switch peak | Overruns | Gaps |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| check3x1 | Pace 4 | 2162 | 4.5 | 6.8 | 8.7 | 15 | 10.4 | 0 | 0 |
| check3x2 | Pace 4 | 2162 | 4.6 | 6.9 | 8.2 | 11.9 | 9.3 | 0 | 0 |

The document animation clock showed no gaps over 24 ms. Babylon’s separate elapsed-time counter recorded seven intervals over 24 ms, with a maximum of 43.2 ms. None exceeded the CPU budget inside the measured callback. These counters sample different points in the frame and cannot rule out all visible stutter.

## What changed

Static terrain props already used separate instance buffers for each model variant. The new WebGL 2 path prepares the shared rendering state once for the visible group, then submits each variant’s existing geometry and transforms. It keeps separate lists for the camera and the sun, so a tree behind you can cast a shadow. Moving and falling props still take their normal path. This saves CPU setup work while retaining the same number of geometry draws.

The optimization uses the thin-instance drawing method in the bundled Babylon engine. The code falls back to the existing submission path on unsupported engines, in wireframe or point mode, and when previous-frame matrices are needed. Recheck the drawing hook and image tests before upgrading the engine.

The targeting system keeps a small, ordered set of nearby harvestable nodes for cone targeting and plant assistance. It refreshes the set after movement, changes of reach, regrowth, harvesting and terrain streaming. Precise range, priority and sight-line checks still run against the current camera.

## Test conditions

Every measured route lasts 36 seconds at 1600 × 900 on High. The script uses a fixed random seed in a fresh Chromium context, applies CPU throttling after loading, and drives sprinting, strafing, jumps, dodges and flight. It reverses the look direction and changes the view repeatedly. The tests include the first frame, camera transitions and every slow frame. Small timing differences can change collisions and the exact path.

Times are milliseconds between Babylon's begin and end callbacks. This includes the scripted input and time waiting for graphics commands. A CPU overrun exceeds 1000/60 ms. P95 and P99 use nearest ranks. Gaps count intervals over 24 ms on the document animation clock. That clock is a browser timing signal. It does not measure physical monitor presentation.

The 2× tests follow the Pace 3 protocol. Pace 3 ran first in pair 1 and Pace 4 ran first in pair 2. Two additional Pace 4 runs repeated the 2× test. The final two Pace 4 runs used a 3× slowdown. Only equal settings are pooled. Internal profiling timers were disabled for all reported routes.

## Verification

All 145 automated tests passed. The new tests exercise changes to the first visible variant, draw order and fallback rendering, targeting through movement, resource removal, regrowth and plant aim assistance. The browser checked exactly one submission per visible field variant over 36 camera and preset combinations. Image comparisons across terrain, seasons, shadows and wildlife passed in 18 setups with a maximum difference of one channel level out of 255.

Keyboard movement, cycling, zoom and camera restoration passed along with nine turn traces and 4,800 simulated updates in water and a dungeon. A test profile upgraded from Pace 3 through the service worker, preserving structures, storage, gardens, depletion, dungeon progress, inventory, combat, day and position.

## Repeat the checks

Use Python 3, Node and Playwright. Set `CHROMIUM` to the executable and extract Pace 4 alongside a `pace3` folder. Some older tests require previous builds. The game launcher only needs Python and a browser.

```powershell
node --test checks/pace4.test.mjs
python checks/run.py pace4-camera
python checks/run.py pace4-parity
node checks/pace4-upgrade.cjs
$env:ABBA = '1'
$env:THROTTLE = '2'
$env:RUN = 'repeat'
python checks/run.py pace4-stress
python -X utf8 checks/pace4-report.py repeat1 repeat2
$env:NEXT = '1'
$env:RUN = 'checkRepeat'
python checks/run.py pace4-stress
$env:THROTTLE = '3'
$env:RUN = 'check3xRepeat'
python checks/run.py pace4-stress
python -X utf8 checks/pace4-report.py check3xRepeat1 check3xRepeat2
```

The packaged measurements are in `checks/{build}-vs4-{suffix}.json`. Use `python -X utf8 checks/pace4-report.py` to summarize the paired runs, `python -X utf8 checks/pace4-report.py check1 check2 pair1 pair2` for all Pace 4 runs at 2×, and `python -X utf8 checks/pace4-report.py check3x1 check3x2` at 3×.
