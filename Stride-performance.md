# The Wilds · Stride performance

Across two normal-speed 36-second tests, frames over the 60 Hz CPU budget fell from **22 of 4,323** in Glide to **10 of 4,322** in Stride. The largest gain was in third person, from 13 over budget to 3. Overhead went from 1 to 2. The worst view-switch frame across both runs fell from 32.6 to 13.9 ms. The accumulated heading error after cycling views during a turn fell from almost 2° to below 0.000001°.

**Hitches remain.** Combined median CPU time rose from 3.7 to 4.7 ms, while the 99th percentile fell from 15.2 to 12.6 ms. Both builds had one browser interval over 24 ms at normal speed on the long route. Stride’s was longer at 49.9 ms during overhead zoom. The two surrounding CPU measurements were 7.2 and 4.9 ms, so these traces do not establish a cause. The slowest measured aiming query also took longer in both normal runs.

With Chromium’s 2× CPU slowdown, the count of long animation intervals fell from 388 to 242. The worst CPU frame rose from 79 to 87.2 ms. Stride’s worst frame was its first measured turn toward the route, with 49 ms in the main drawing pass. High quality still drops frames under that load. No gameplay features, graphics presets, movement speeds or save fields changed.

## Paired runs

| Route | Build | Frames | Median ms | P95 ms | P99 ms | Peak ms | CPU over budget | Intervals >24 ms | Longest interval ms |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Normal 1 | Glide | 2162 | 3.5 | 9 | 15.8 | 25.2 | 14 | 0 | 16.8 |
| Normal 1 | Stride | 2160 | 4.6 | 9.3 | 12.8 | 20.5 | 2 | 1 | 49.9 |
| Normal 2 | Glide | 2161 | 4.1 | 10.6 | 14 | 32.6 | 8 | 1 | 33.4 |
| Normal 2 | Stride | 2162 | 4.7 | 9.1 | 12.3 | 22.2 | 8 | 0 | 16.8 |
| 2× slowdown | Glide | 1720 | 15.8 | 33.5 | 42.5 | 79 | 772 | 388 | 83.4 |
| 2× slowdown | Stride | 1906 | 14.6 | 25.7 | 33.3 | 87.2 | 658 | 242 | 100 |
| Sprint | Glide | 758 | 4.9 | 9.4 | 13.6 | 20.4 | 1 | 0 | 16.8 |
| Sprint | Stride | 758 | 5.1 | 10.2 | 13.7 | 18.2 | 1 | 0 | 16.8 |

Both builds completed the short sprint without an animation interval over 24 ms. After excluding the first 25 frames at each camera change or restart, the 99th percentile deviation from the intended 9.5 m/s sprint step was about 0.009 mm in both versions.

## Normal speed by view

| View | Build | Frames | Median ms | P95 ms | P99 ms | Peak ms | CPU over budget | Intervals >24 ms | Longest interval ms |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| First person | Glide | 1473 | 3.3 | 9.4 | 15.2 | 24 | 8 | 0 | 16.8 |
| First person | Stride | 1473 | 4 | 8.5 | 11.4 | 18.7 | 5 | 0 | 16.8 |
| Third person | Glide | 1426 | 4 | 10.8 | 16.4 | 32.6 | 13 | 1 | 33.4 |
| Third person | Stride | 1426 | 5 | 9.9 | 12.9 | 22.2 | 3 | 0 | 16.8 |
| Overhead | Glide | 1424 | 3.7 | 9.9 | 13.4 | 17.3 | 1 | 0 | 16.8 |
| Overhead | Stride | 1423 | 5 | 9.1 | 12.8 | 18.8 | 2 | 1 | 49.9 |

## Movement and streaming

The time and error columns below report maxima. Heading error compares the accumulated requested turn with the player's heading plus the remaining filtered turn. Camera error compares Babylon’s active camera world position at the end of each frame with its requested position. Switch timing includes the complete frame that changed views.

| Route | Build | Door scan ms | Aim query ms | Switch frame ms | Heading error ° | Camera error mm | Chunk centers | Zooms | Switches | Jumps | Dodges |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Normal 1 | Glide | 16.8 | 2.3 | 20.2 | 1.950229 | 0.02 | 10 | 148 | 54 | 4 | 3 |
| Normal 1 | Stride | 1.5 | 2.6 | 13.9 | 0.0 | 0.02 | 11 | 148 | 54 | 4 | 3 |
| Normal 2 | Glide | 16.8 | 3.4 | 32.6 | 1.944279 | 0.02 | 11 | 148 | 54 | 4 | 3 |
| Normal 2 | Stride | 2.2 | 4.3 | 12.3 | 0.0 | 0.02 | 10 | 148 | 54 | 4 | 3 |
| 2× slowdown | Glide | 62.9 | 6.3 | 59.7 | 2.019332 | 0.02 | 10 | 148 | 54 | 4 | 3 |
| 2× slowdown | Stride | 7.5 | 4.2 | 37.7 | 0.0 | 0.02 | 11 | 148 | 54 | 4 | 3 |

## How to read the measurements

Each pair used a fresh Chromium page at 1600 × 900 on High with WebGL through ANGLE D3D11. A seeded route ran for 36 seconds. It combined sprint starts and stops, strafing, jumps, dodges, continuous changes of aim, 54 view switches, zoom input, streaming and autosaves. After 12 seconds the script used the existing flight movement to cross more terrain. Timing and collision differences led to small differences in the exact path.

The first normal run tested Glide first. The repeat reversed that order. The separate load test also ran Stride first and used Chromium’s 2× CPU slowdown after startup. This is a synthetic load. It does not model any specific processor. The shorter sprint ran twice toward the Old Watch Post, changing views every 2.1 seconds.

CPU time here is elapsed time from Babylon’s frame begin to frame end, including simulation, rendering commands, driver waits and instrumentation. It is not a CPU utilization counter. The 99th percentile tells you how long all but the slowest 1% of frames took. A 60 Hz frame has about 16.67 ms available. The browser interval column counts gaps over 24 ms on the document’s animation clock. This is a separate measure from CPU time and does not measure monitor presentation. The first frame is included in CPU statistics. Its interval is recorded as zero.

No hardware frame capture or physical controller testing was performed. The short runs can vary with system load, browser scheduling and shader caches. The paired results describe these runs on one PC.

## What changed

* Each view shares one heading with the player. Switching cameras keeps any unapplied turn from the mouse, touch controls or controller. An overhead switch saves the pending vertical aim for the return trip. Changing view settings no longer reapplies audio volume or mouse sensitivity.
* The starting horizon and the three camera views get time behind the loading screen. This shifts some work to startup. Graphics quality and draw distances are unchanged.
* Short aiming rays test the crossed part of the ground grid, with a margin along its edges. Third-person interaction prompts reuse the closest intersection while preserving the separate combat and harvesting ranges.
* Dungeon entrances and trap meshes use cached components assembled in memory. This avoids creating, uploading and discarding many temporary meshes.
* Camp and shelter landmarks now use the same 16-bit index format as ruins and stone circles. The mesh merge still supports 32-bit indices above the size limit. In an instrumented crossing, the previous version spent 15.6 ms creating a shader effect when a landmark came into view. On the replay the shader was already available.

## Controls and correctness

* Playwright sent W, V and wheel events in Chromium. The checks verified both zoom ranges and returning to the previous pitch. Nine scripted turn sequences covered mouse deltas, emulated touch input and stick-style rotation in all three views. They also tested retraction against an obstruction, gradual arm recovery, teleport resets and independent animal skeletons.
* Two additional sequences stepped the player and cameras 2,400 times each. Time steps alternated between 30, 60, 90, 120 and 144 Hz. Each exercise selected a view 120 times while steering, strafing and zooming. One route stayed in deep water. The other used the starter dungeon’s generated layout. No sampled third-person camera position was inside a wall and the player stayed in open cells. Peak horizontal steps were 0.084 m or less in water and 0.323 m or less underground. These simulations test movement and collision logic separately from frame timing.
* All 126 Node tests passed, including 1,800 terrain ray comparisons with the original Babylon triangle search. A separate model check compared seven entrance seeds, traps and their spikes, all four landmark layouts and collision hulls with Glide. Triangle indices matched and the largest absolute vertex position difference was below 0.000001 world units.
* A separate browser profile upgraded the cached Glide game and restored its save in Stride. The checks covered eleven structures, storage, crops, dungeon progress, inventory, resource depletion, position, combat and day. Testing used throwaway browser profiles and loopback ports. No existing player save was used.

## Repeating the checks

Run from the Stride folder with the previous Glide build in `../glide`. The browser scripts expect Node, Playwright, Python 3 and a Chromium executable named by the `CHROMIUM` environment variable. These tools are for development checks. Playing only needs Python 3 and a browser.

```powershell
node checks/stride-models.mjs
node --test checks/stride.test.mjs
node checks/upgrade.cjs
python checks/run.py stride-camera
$env:RUN = '1'
python checks/run.py route
python checks/run.py stress
$env:REVERSE = '1'
$env:RUN = '3'
python checks/run.py stress
$env:RUN = '2'
$env:THROTTLE = '2'
python checks/run.py stress
Remove-Item Env:THROTTLE, Env:REVERSE, Env:RUN
```

The paired JSON traces are in `checks` with the build name and run identifier. The tables use nearest-rank percentiles from the raw rows. The scripts also log approximate percentiles. System timers overlap, so their durations should not be added together.

Normal 1 corresponds to `stress1`, Normal 2 to `stress3`, the slowdown to `stress2` and the sprint to `route1`.
