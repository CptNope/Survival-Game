# The Wilds · Pace 5 at 4× CPU slowdown

## Results

**The 4× test exceeded the 16.67 ms budget in every view.** In the four 90-second comparisons at High, Pace 5 recorded 995 overruns in 10,318 frames (9.64%). Pace 4 recorded 1,243 in 10,203 (12.18%). Median CPU time fell from 10.1 to 8.7 ms. The 95th percentile fell from 20.7 to 19.9 ms, while P99 rose from 27.9 to 28.8 ms.

The largest remaining cluster was in the opening 36 seconds. Pace 5 had 731 overruns there compared with 585 on Pace 4. Beyond that point the counts were 264 and 658 respectively. View switches exceeded budget 45 times in Pace 5, down from 54, but the slowest one increased from 33.2 to 49.4 ms in third person. Overhead had the highest overrun rate in both builds.

The order was Pace 4, Pace 5, Pace 5, Pace 4. Each test covered 183 switches, 374 or 375 zoom inputs, four jumps, three dodges and 23 or 24 chunk centers. The route is driven by elapsed time. Actual positions and streaming can diverge when frames are late. The second run of **each** build was faster. Performance may vary with background load.

### Final 90-second comparison

Times are milliseconds. Gaps count browser animation clock intervals over 24 ms. The three view rows combine both runs of the named build. The switch rows overlap the time windows.

| Group | Frames | Median | P95 | P99 | Peak | Switch peak | Overruns | Gaps |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Pace 4 run 1 | 4966 | 11.4 | 22.2 | 30.4 | 141.7 | 33.2 | 839 | 403 |
| Pace 4 run 2 | 5237 | 8.5 | 18.2 | 24.4 | 47 | 27.3 | 404 | 158 |
| Pace 4 combined | 10203 | 10.1 | 20.7 | 27.9 | 141.7 | 33.2 | 1243 | 561 |
| First | 3474 | 8.7 | 18.7 | 26.7 | 47 | 33.2 | 269 | 141 |
| Third | 3396 | 10.2 | 20.5 | 27.1 | 141.7 | 27.6 | 433 | 177 |
| Overhead | 3333 | 11.4 | 22 | 29.8 | 48 | 27.3 | 541 | 243 |

| Group | Frames | Median | P95 | P99 | Peak | Switch peak | Overruns | Gaps |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| First 36 s | 4064 | 10.3 | 21.6 | 28.6 | 42 | 26.5 | 585 | 244 |
| After 36 s | 6139 | 9.9 | 20 | 27.2 | 141.7 | 33.2 | 658 | 317 |
| Mode switches | 366 | 11.1 | 21.5 | 26.6 | 33.2 | 33.2 | 54 | 29 |

| Group | Frames | Median | P95 | P99 | Peak | Switch peak | Overruns | Gaps |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Pace 5 run 1 | 5027 | 9.6 | 22.7 | 32.3 | 57.1 | 49.4 | 678 | 333 |
| Pace 5 run 2 | 5291 | 8 | 17.2 | 23.5 | 44.4 | 32 | 317 | 104 |
| Pace 5 combined | 10318 | 8.7 | 19.9 | 28.8 | 57.1 | 49.4 | 995 | 437 |
| First | 3502 | 7.7 | 18.1 | 26.2 | 47.9 | 24.6 | 254 | 106 |
| Third | 3431 | 8.6 | 19.8 | 31.3 | 57.1 | 49.4 | 302 | 141 |
| Overhead | 3385 | 9.8 | 21.4 | 28.7 | 49.1 | 32 | 439 | 190 |

| Group | Frames | Median | P95 | P99 | Peak | Switch peak | Overruns | Gaps |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| First 36 s | 3923 | 10.8 | 24.7 | 33.5 | 57.1 | 49.4 | 731 | 351 |
| After 36 s | 6395 | 7.7 | 16.1 | 21.1 | 36.9 | 29.6 | 264 | 86 |
| Mode switches | 366 | 9.2 | 23.4 | 29.6 | 49.4 | 49.4 | 45 | 21 |

### Additional two-minute run

On the final build, 254 view changes, 500 zoom inputs and 30 chunk centers produced 609 overruns across 6,907 frames. The first 36 seconds accounted for 357. Across all three final Pace 5 tests, 1,604 of 17,225 frames exceeded the budget, including 436 in first person, 490 in third person and 678 overhead. The three tests together cover five minutes of play.

| Group | Frames | Median | P95 | P99 | Peak | Switch peak | Overruns | Gaps |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| All | 6907 | 8.2 | 19.5 | 27.4 | 48.5 | 33.8 | 609 | 271 |
| First | 2304 | 7.4 | 19 | 28.1 | 44.2 | 31.2 | 182 | 90 |
| Third | 2312 | 8.1 | 19.3 | 26.7 | 48.5 | 33.8 | 188 | 84 |
| Overhead | 2291 | 8.9 | 20.5 | 27.6 | 44.4 | 32.2 | 239 | 97 |

## Controlled renderer check

The camera moved through 180 poses at 4×, one full turn per view in the same paused world. The near and distant terrain masks, grass instance counts and prop counts matched frame for frame. The test counted dynamic buffer writes after initialization. It excludes initial uploads, new chunk vertices and other GPU traffic.

| Per sweep | Pace 4 | Pace 5 |
|---|---:|---:|
| Terrain index writes | 195 | 0 |
| Terrain index bytes | 18,863,616 | 0 |
| Grass matrix writes | 104 | 84 |
| Grass matrix bytes | 5,405,440 | 2,510,208 |

That is 53.6% less grass matrix traffic. These counters demonstrate a reduction in buffer updates on supported WebGL hardware. The timed runs include the rest of the game, the browser and scheduling delays.

## What changed

* The WebGL 2 terrain path keeps all triangle indices on the GPU when WEBGL_multi_draw is supported. A turn changes a short list of visible ranges, in the same order. Other devices still use the packed index buffer.
* Grass keeps the unchanged start of its instance buffer. Removing the last visible objects from a prop batch only changes its draw count. Camera and shadow passes still maintain separate member lists.

No changes to controls, camera settings, simulation timing, models, draw distance, graphics presets or save data.

## Test conditions

Chromium headless shell via Playwright, ANGLE D3D11 on an RTX 3070 Ti Laptop GPU, 1600 × 900, High. Chrome DevTools set the page CPU slowdown to 4× after loading. This is synthetic browser throttling. It does not slow the GPU by 4×. Each run uses a new browser context, seeded random inputs and the same 700 ms settling interval as Pace 4. The opening 36 seconds follow the earlier route. The player runs, strafes, turns, jumps and dodges during the first 12 seconds, then uses existing flight to keep streaming terrain. The camera cycles every 900 ms and then every 420 ms after 24 seconds. The script tries the zoom wheel every 160 ms outside first person.

CPU time is elapsed time between Babylon’s begin and end frame callbacks, including scripted controls, updates, rendering commands and any waits inside that interval. The overrun threshold is strictly above 1000/60 ms. Gaps count changes above 24 ms on the browser’s document animation clock. These are separate measurements. Neither measures physical display presentation. All measured frames count, including the opening frame, camera switches and streaming spikes. Profiling runs are excluded.

## Correctness

149 automated tests passed. The new tests check partial grass uploads, shrinking prop batches, 5,000 terrain visibility masks and recovery of the original tile order after a fallback draw. Camera checks covered nine turn traces, two movement routes, cycling, zoom, obstruction and teleport recovery. A separate test upgraded an isolated Pace 4 save and verified inventory, depletion, location, combat and day.

The WebGL test compared 15 terrain views across locations, seasons and all three cameras against both the fallback index buffer and separate meshes. Differences peaked at one color level out of 255. No WebGL errors were recorded. Three close-up herd comparisons also passed. Each of 36 camera/quality/angle combinations submitted each visible field variant once.

## Earlier experiments

The early per-chunk visibility and aim checks have been removed. On the same route, a first pass came within 0.34 ms of the target on its single overrun. That result did not hold up under repetition. The combined version with extra per-object checks and multi-draw had more overruns in both 90-second comparisons, whichever version went first. The two-minute test of that candidate included 254 camera switches, 501 zoom inputs and 30 chunk centers. It recorded 529 overruns. The table below keeps these runs separate from the final comparison.

| Group | Frames | Median | P95 | P99 | Peak | Switch peak | Overruns | Gaps |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Pace 4 initial | 5134 | 10.5 | 20.4 | 27.4 | 45.6 | 41.2 | 646 | 253 |
| Early edits | 5401 | 5.4 | 8.4 | 10.6 | 17 | 14.9 | 1 | 1 |
| With multi-draw | 5292 | 8.2 | 16.9 | 22.5 | 35.3 | 24 | 284 | 108 |
| Pace 4 second | 4929 | 12.6 | 22.3 | 28.9 | 124.3 | 29.5 | 995 | 454 |
| Combined candidate, 120 s | 6910 | 8.7 | 18.4 | 25.9 | 64.9 | 33.2 | 529 | 253 |
| Pace 4 repeat | 4752 | 13.3 | 24.3 | 31.8 | 65.1 | 47.5 | 1206 | 605 |
| Combined candidate repeat | 4512 | 13 | 28.4 | 39.5 | 87.7 | 51.5 | 1330 | 765 |
| Combined candidate reverse | 4862 | 11.4 | 23.7 | 35.8 | 61.6 | 60.6 | 897 | 465 |
| Pace 4 reverse | 5221 | 9.9 | 18.5 | 26.9 | 77.4 | 32.3 | 403 | 161 |

The raw files use the build prefix pace4 or pace5, followed by -vs5- and a run name. The earlier trials use base, one, pair, long, repeat and reverse in chronological order. The first four entries in this table are the baseline, initial edits, then the two runs named pair. The last four are repeat and reverse. Only buffers1 and buffers2 measure the final comparison.

## Reproduce

Run from the extracted directory with Python 3, Node, Playwright and Chromium available. Set CHROMIUM to the executable path and NODE_PATH if needed. Keep the earlier Pace 4 folder beside this one for baseline and upgrade checks. For PowerShell use

```powershell
$env:THROTTLE=4
$env:NEXT=1
$env:RUN='local90'
python checks/run.py pace5-stress
$env:DURATION=120000
$env:RUN='local120'
python checks/run.py pace5-stress
python checks/pace5-report.py pace5 local90 local120
```

For the four-run comparison, start a fresh shell, set THROTTLE to 4, ABBA to 1 and RUN to a fresh name. Leave DURATION, BASELINE and NEXT unset and run the stress script. The two browser contexts per build run sequentially, in order 4, 5, 5, 4. Each run writes JSON under checks. The comparison runs use buffers1 and buffers2. The extra 120-second run uses endurance. Run `python checks/pace5-report.py pace5 buffers1 buffers2` or `python checks/pace5-report.py pace4 buffers1 buffers2` to reproduce their timing summaries. Run `python checks/run.py pace5-uploads` for the separate upload comparison on hardware with WEBGL_multi_draw. Use new RUN names to preserve the included evidence. The multi-draw parity test requires the extension. The full historical test suite also uses sibling builds.
