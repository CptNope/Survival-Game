# The Wilds · Flow performance

Across the two normal-speed runs, median CPU frame time fell **29%**, from **3.1 to 2.2 ms**. The 99th percentile fell from 8.5 to 6.2 ms. Median draw calls went from 57 to 27. Flow stayed within the 16.67 ms CPU budget on all 4,324 sampled frames, including 108 view changes.

The improvement held in both run orders. First-person median CPU time dropped from 2.7 to 2.1 ms, third person from 3.5 to 2.4 ms, and overhead from 3.3 to 2.2 ms. The largest third-person frame was 10.4 ms in both builds.

With the 2× slowdown, median CPU frame time fell **33%**, from **9.9 to 6.6 ms**. The share exceeding the 60 Hz budget fell from **11.54%** (479 of 4,151 frames) to **0.42%** (18 of 4,323). The number of browser intervals longer than 24 ms fell from 161 to 1.

## Normal speed, pooled by view

| View | Build | Frames | Median ms | P95 ms | P99 ms | Peak ms | Over budget | Intervals >24 ms | Longest interval ms | Median draws | Peak switch ms |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| All | Stride | 4324 | 3.1 | 6.3 | 8.5 | 18.3 | 2 | 0 | 16.8 | 57 | 9.1 |
| All | Flow | 4324 | 2.2 | 4.7 | 6.2 | 10.4 | 0 | 0 | 16.8 | 27 | 7 |
| First person | Stride | 1473 | 2.7 | 5.8 | 9.2 | 18.3 | 1 | 0 | 16.8 | 36 | 9.1 |
| First person | Flow | 1473 | 2.1 | 4.5 | 6 | 8.7 | 0 | 0 | 16.8 | 16 | 5.9 |
| Third person | Stride | 1426 | 3.5 | 6.7 | 8.5 | 10.4 | 0 | 0 | 16.8 | 59 | 8.1 |
| Third person | Flow | 1427 | 2.4 | 5.1 | 6.7 | 10.4 | 0 | 0 | 16.8 | 25 | 7 |
| Overhead | Stride | 1425 | 3.3 | 6.1 | 7.5 | 17.6 | 1 | 0 | 16.8 | 61 | 8.3 |
| Overhead | Flow | 1424 | 2.2 | 4.5 | 5.6 | 9.5 | 0 | 0 | 16.8 | 31 | 5.7 |

## 2× CPU slowdown, pooled by view

| View | Build | Frames | Median ms | P95 ms | P99 ms | Peak ms | Over budget | Intervals >24 ms | Longest interval ms | Median draws | Peak switch ms |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| All | Stride | 4151 | 9.9 | 20.7 | 27.7 | 62.8 | 479 | 161 | 83.3 | 55 | 34.9 |
| All | Flow | 4323 | 6.6 | 11.8 | 14.6 | 28.6 | 18 | 1 | 33.3 | 27 | 17.4 |
| First person | Stride | 1397 | 8.8 | 21.6 | 35.6 | 62.8 | 161 | 67 | 83.3 | 35 | 34.9 |
| First person | Flow | 1474 | 5.9 | 12.2 | 15.8 | 28.6 | 12 | 0 | 16.8 | 15 | 13.2 |
| Third person | Stride | 1361 | 10.2 | 21.4 | 27 | 35.8 | 193 | 63 | 50 | 56 | 32.6 |
| Third person | Flow | 1426 | 7.1 | 12 | 14.3 | 22 | 5 | 0 | 16.8 | 25 | 17.4 |
| Overhead | Stride | 1393 | 10.4 | 18.7 | 23.6 | 31.7 | 125 | 31 | 33.4 | 60 | 22.9 |
| Overhead | Flow | 1423 | 6.8 | 11 | 13.1 | 21.7 | 1 | 1 | 33.3 | 31 | 14.3 |

## All paired runs

| Test | Build | Frames | Median ms | P95 ms | P99 ms | Peak ms | Over budget | Intervals >24 ms | Longest interval ms | Median draws | Peak switch ms |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 3 · Normal | Stride | 2162 | 3.6 | 6.9 | 9.3 | 18.3 | 2 | 0 | 16.8 | 57 | 8.6 |
| 3 · Normal | Flow | 2162 | 2.6 | 5.1 | 6.6 | 10.4 | 0 | 0 | 16.8 | 27 | 7 |
| 5 · Normal | Stride | 2162 | 2.8 | 5.4 | 7 | 12.3 | 0 | 0 | 16.8 | 57 | 9.1 |
| 5 · Normal | Flow | 2162 | 1.9 | 3.9 | 5.4 | 8.4 | 0 | 0 | 16.8 | 27 | 6.3 |
| 4 · 2× | Stride | 2034 | 9.4 | 22.9 | 31.2 | 62.8 | 295 | 118 | 83.3 | 55 | 34.9 |
| 4 · 2× | Flow | 2161 | 6.4 | 11.5 | 14.6 | 27.5 | 10 | 1 | 33.3 | 27 | 17.4 |
| 6 · 2× | Stride | 2117 | 10.3 | 18.7 | 24.7 | 59.1 | 184 | 43 | 66.7 | 57 | 29.1 |
| 6 · 2× | Flow | 2162 | 6.8 | 11.9 | 14.5 | 28.6 | 8 | 0 | 16.8 | 27 | 16.2 |

**Remaining hitches.** The worst Flow frame in each loaded run came on the first turn, at 27.5 and 28.6 ms. The slowest view switch took 17.4 ms in third person. One overhead zoom had a 33.3 ms browser interval. The measured CPU work on that frame took 5.4 ms, so the cause of the gap is uncertain. First person accounted for 12 of the 18 CPU overruns, third person for 5 and overhead for 1.

The four Flow runs exercised 216 view changes and 592 zoom inputs. The maximum measured discrepancy between the requested and rendered camera position was 0.02 mm. The final heading including pending filtered input tracked the requested yaw to within 0.000001° across all runs.

## How the tests ran

The comparison used fresh Chromium profiles on this PC at 1600 × 900 on High, with ANGLE D3D11. Both builds ran the same seeded 36-second input sequence. It alternates starts, stops, sprints, strafing, jumps, dodges and sweeping turns. It uses the game’s existing flight movement after 12 seconds to keep streaming terrain. Each run exercises 54 view changes, zoom input and autosaving. Frame scheduling and collisions can shift the exact path.

I ran each condition twice, reversing the build order. Tests 3 and 5 used normal CPU speed. Tests 4 and 6 used Chromium’s synthetic 2× CPU slowdown after startup. Flow ran first in 3 and 6. Stride ran first in 4 and 5. The tables include all four pairs from the final code. Earlier profiling passes used intermediate builds.

CPU time measures elapsed time between Babylon’s frame begin and end callbacks, including simulation, draw submission, driver waits and test instrumentation. It is not a processor utilization reading. The 60 Hz budget is 16.67 ms. Browser intervals are the gaps in the document animation clock, a separate indicator of uneven motion. They do not measure physical monitor presentation. The peak switch column measures the entire frame that changed views. The draw column reports the median number of rendering commands per frame.

System load varied considerably during the comparisons. These measurements describe the runs on this PC and do not predict performance on a different device. The synthetic stress setting does not represent any particular processor.

## What changed

* Ground and horizon tiles share two sets of graphics buffers. The renderer uploads geometry when tiles enter the world, then changes the index list when their visibility changes. The original terrain meshes still answer aim and ground queries.
* Grass in the same region and seasonal palette shares one draw. Static trees, plants and rocks reuse their visible transforms until membership changes. Props leave those groups during a shake or fall. The original objects handle picking and collisions.
* A shadow caster can contribute from behind the player. The filter tests its bounds against the sun’s shadow volume, independently of the player’s view. Animated deer have extra margin for their moving limbs.
* A cheap check for nearby resources skips the full trunk and rock collision loop in empty space. Possible contacts use the same multi-pass resolver in the same order. The idle bow meter also avoids repeated style updates.
* The loading screen prepares more viewing directions, static prop buffers and nearby points of interest. The extra points of interest stay disabled until their original activation distance. This can increase startup time and graphics memory use. Neither cost was benchmarked.

## Visual, movement and save checks

* A browser test compared the grouped and original draw paths with the same scene state. It tested all three views in five locations and seasonal states at 960 × 540 on High, including a lake, repeated tile unloading, and a return to the starting area. Targeted checks exercised the transition of a tree from a static group to a moving instance, back to the group, and finally out of the scene. The test manually drove those states. In the final comparison, the largest absolute RGB channel difference was 1 on a scale of 0–255.
* The camera test used W, V and wheel input, then exercised mouse, touch and controller-style rotation in all three views. It tested obstruction recovery, position resets and independent animal rigs. Water and dungeon tests ran 2,400 simulated movement steps each at mixed 30, 60, 90, 120 and 144 Hz time steps. Those are simulation checks, separate from the timed runs.
* The browser upgrade test installed a Stride save in an isolated profile and verified the new offline cache, structures, storage, garden, dungeon progress, inventory, depletion, position, day and combat. The user’s save was untouched.
* All 129 Node tests passed. The suite includes 4,000 direct comparisons of resource collision results, cross-boundary contacts, visibility changes at the last terrain slot and prop removal and return.

## Reproducing the tests

These checks use Node, Playwright, Python 3 and a Chromium executable identified by the `CHROMIUM` environment variable. Run from the extracted Flow folder with the previous game at `../stride/wilds`. Playing the game itself only requires Python 3 and a browser.

```powershell
node --test checks/flow.test.mjs
node checks/flow-upgrade.cjs
python checks/run.py parity
python checks/run.py flow-camera
foreach ($n in 3,4,5,6) {
    $env:RUN = "$n"
    $env:REVERSE = if ($n -in 3,6) { '1' } else { $null }
    $env:THROTTLE = if ($n -in 4,6) { '2' } else { '1' }
    python checks/run.py flow-stress
}
Remove-Item Env:RUN, Env:REVERSE, Env:THROTTLE -ErrorAction SilentlyContinue
```

Raw traces are in `checks/{build}-flow-stress{n}.json`. The report uses nearest-rank percentiles of the recorded frame rows. Each frame can include nested measurements, so adding together system timers would count some work twice.
