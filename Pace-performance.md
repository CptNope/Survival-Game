# The Wilds · Pace test report

**Terrain sampling improved. End-to-end results were mixed.** At normal speed the median CPU frame time fell from 1.9 to 1.7 ms. The worst view switch fell from 4.7 to 3.4 ms. Both builds stayed under 16.67 ms for all 2,162 frames in that run.

With Chromium’s 2× slowdown, Pace had a higher combined median (4.0 versus 3.8 ms) and 23 CPU overruns. Flow recorded none. All 23 came between 2.68 and 4.47 seconds of run 3, including 16 in third person. The longest CPU frame took 41.3 ms. Five gaps exceeded 24 ms on the browser’s animation clock. The slowest view switch itself took 12.1 ms. There was no measurable heading loss.

## Complete route

Run 2 used normal speed. Runs 1 and 3 used 2× CPU slowdown. Flow ran first in run 1. Pace ran first in runs 2 and 3. The profiler used only frame boundaries to time the runs.

| Run | Build | Frames | Median ms | P99 ms | Peak ms | Peak switch ms | CPU overruns | Browser gaps |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| 2 | Flow | 2162 | 1.9 | 4.5 | 5.6 | 4.7 | 0 | 0 |
| 2 | Pace | 2162 | 1.7 | 3.9 | 5.2 | 3.4 | 0 | 0 |
| 1 | Flow | 2162 | 3.7 | 7.9 | 11.4 | 7.5 | 0 | 0 |
| 1 | Pace | 2162 | 4.1 | 10 | 12.2 | 10.6 | 0 | 0 |
| 3 | Flow | 2162 | 3.9 | 8.5 | 14.7 | 10.7 | 0 | 0 |
| 3 | Pace | 2155 | 3.9 | 17.1 | 41.3 | 12.1 | 23 | 5 |

## Both 2× runs by view

| View | Build | Frames | Median ms | P99 ms | Peak ms | Peak switch ms | CPU overruns | Browser gaps |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| All | Flow | 4324 | 3.8 | 8.2 | 14.7 | 10.7 | 0 | 0 |
| All | Pace | 4317 | 4 | 13.3 | 41.3 | 12.1 | 23 | 5 |
| First person | Flow | 1473 | 3.5 | 8.2 | 14.7 | 10.7 | 0 | 0 |
| First person | Pace | 1473 | 3.6 | 13.3 | 21.8 | 9.4 | 6 | 0 |
| Third person | Flow | 1426 | 4 | 8.4 | 10.5 | 8.5 | 0 | 0 |
| Third person | Pace | 1420 | 4.4 | 17.3 | 41.3 | 8.1 | 16 | 5 |
| Overhead | Flow | 1425 | 3.9 | 7.6 | 11.5 | 7.2 | 0 | 0 |
| Overhead | Pace | 1424 | 4.1 | 11.4 | 27.7 | 12.1 | 1 | 0 |

## Replaying the hitch

I replayed the opening six seconds four times per build under 2× slowdown, varying the order. The camera went through all three views twice each run. Neither build exceeded the CPU budget in these eight replays. Between 2.6 and 4.5 seconds, Flow’s median and peak were 6.0 and 14.0 ms over 424 frames. Pace’s were 5.5 and 11.9 ms over 448 frames. Both had two browser gaps in that window. Browser scheduling varied enough to change the number of frames sampled on the route.

I kept the renderer change in this separate build because it removes repeated submesh creation, passes visual comparisons and performed well in the replays. The longer 2× tests still favor Flow. The short runs do not identify the cause of the 41.3 ms frame or establish that the hitch was eliminated. Keep Flow available for comparison.

## Terrain checks

The previous renderer supplied Babylon with a resized index array when visible tile counts changed. That triggered a CPU copy and replaced the terrain submesh, which holds the drawing state. Pace keeps a fixed CPU array and sends the visible prefix to the dynamic GPU buffer. It updates the draw count while retaining the same submesh. Original terrain objects continue to handle aiming. The active graphics presets, camera behavior and draw distances are unchanged.

A Babylon NullEngine test cycled through 240 tile visibility masks. Flow replaced the submesh **186 times** and Pace **zero times**. The submitted triangle count matched at every step. This test measures object turnover without rendering to a display.

Streaming now reuses one lake sample for height, color and trail shading. Inside the guaranteed meadow area it evaluates just the meadow palette. In an alternating Node benchmark of 200 samples per build after 40 warmups, a central terrain chunk’s 1,681 sample points took a median of **1.43 ms in Flow and 0.77 ms in Pace**. The 95th percentile was 2.33 and 1.31 ms, respectively. This isolates terrain sampling and excludes mesh creation and drawing.

## Verification

* All 131 Node tests passed. A direct comparison with Flow found identical height and color arrays for 53,792 vertices across eight chunk locations and four seasonal states.
* In 15 browser comparisons of the batched and individual draws at 960 × 540, the maximum RGB difference was one level out of 255 per channel. These checks also exercised streaming, seasonal repainting, grass group lifetimes and moving tree instances.
* The camera tests exercised W, V, wheel zoom, nine input traces, recovery from a blocked camera and a position reset. Deep water and the starter dungeon each received 2,400 movement steps at mixed 30–144 Hz time steps, with no sampled third-person wall clips or measurable accumulated yaw error. These simulated steps were separate from the timed runs.
* The browser upgrade check restored a test save from Flow, including structures, storage, gardening, inventory, resource depletion, dungeon progress, location, combat and day. It verified the new offline cache. All runs used isolated browser profiles.

## Measurement notes

The 36-second routes used Chromium with D3D11 at 1600 × 900 on High. Timed inputs included sprinting, stopping, strafing, changing aim, jumps, dodges, 54 view changes and 148 zoom inputs per run. At 12 seconds the script began using existing flight movement to keep streaming terrain. Small timing and movement differences can change the exact route.

CPU frame time is elapsed time between Babylon’s frame begin and end callbacks, including driver waits. The CPU budget is 16.67 ms at 60 Hz. A browser gap is an interval over 24 ms on the document animation clock. It does not measure physical monitor presentation. The slowdown is Chromium’s 2× CPU emulation on this PC.

The frame test keeps the same inputs as the previous benchmark but omits the many internal method timers. Only paired results with the same instrumentation are compared here. An exploratory run with more detailed timing did not finish loading, so the share of the earlier hitch attributable to instrumentation is unknown. An incomplete sandbox trial missed the minimum count of scripted actions and is excluded. The completed runs include the first frame, peaks and all view switches.

## Repeat the measurements

The included comparison checks expect the preceding Flow folder next to the extracted Pace folder, Python 3, Node with Playwright and the path to a Chromium executable in `CHROMIUM`. The game itself only requires Python 3 and a browser.

```powershell
node --test checks/pace.test.mjs
node checks/pace-terrain.mjs
python checks/run.py pace-parity
python checks/run.py pace-camera
node checks/pace-upgrade.cjs
foreach ($n in 1,2,3) {
    $env:RUN = "$n"
    $env:REVERSE = if ($n -eq 1) { $null } else { '1' }
    $env:THROTTLE = if ($n -eq 2) { '1' } else { '2' }
    python checks/run.py pace-stress
}
$env:THROTTLE = '2'
python checks/run.py pace-turn
Remove-Item Env:RUN, Env:REVERSE, Env:THROTTLE -ErrorAction SilentlyContinue
```

The raw traces are saved as `checks/{build}-run{n}.json`. The table uses nearest-rank percentiles from those traces.
