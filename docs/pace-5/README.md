# The Wilds · Behind v0.18.0

[Back to the released game](../../README.md) · [Download the source checkpoint](https://github.com/CptNope/Survival-Game/archive/5803c51f69a3f1f8932e7b8adb07f70902251360.zip) · [Browse the source](https://github.com/CptNope/Survival-Game/tree/5803c51f69a3f1f8932e7b8adb07f70902251360)

Pace 5 is the development snapshot behind v0.18.0. The comparisons and stress tests below were recorded on that snapshot. It keeps the existing world seed, progression and controls. The pictures and videos compare each refinement with its earlier build, **before on the left and after on the right**. The creature and equipment clips use a separate stage so you can see the motion up close.

## Try it locally

1. Install Python 3 if needed. Download and extract the [checkpoint ZIP](https://github.com/CptNope/Survival-Game/archive/5803c51f69a3f1f8932e7b8adb07f70902251360.zip). It includes the game, source art, tests and comparison videos.
2. On Windows, double-click **Play The Wilds.cmd**. On macOS or Linux, open a terminal in the extracted folder and run `python3 preview.py`. The launcher serves the game at `http://127.0.0.1:8794/` and opens your browser. Close the launcher or press **Ctrl+C** to stop it.
3. Press **V** to cycle through first person, third person and overhead. Walk, sprint and draw the bow in third person, then follow the eastern trail to Ember Camp at **X 43, Z 13**. The Old Watch Post is northwest at **X −57, Z 41**.

The preview uses local browser storage. Your online expedition stays separate. If you played an earlier local preview at the same address, close its server first. Use the same browser profile to continue or a fresh profile to start separately.

## Explorer and equipment

![Earlier explorer beside the revised hood, tunic, gloves and boots](explorer.jpg)

Watch the boots as the explorer changes pace. The stride follows distance travelled, and the upper body can swing a tool while the legs keep moving. The bow hand follows the arrow as you draw. The hood, tunic, boots and bedroll pack share a single mesh with a 14-bone rig.

**Compare** [Explorer movement](https://github.com/CptNope/Survival-Game/blob/5803c51f69a3f1f8932e7b8adb07f70902251360/Explorer-comparison.mp4) · [Axes, spear, bow and torch](https://github.com/CptNope/Survival-Game/blob/5803c51f69a3f1f8932e7b8adb07f70902251360/Arsenal-comparison.mp4)

## Wildlife and legends

![The bear’s earlier blocky body beside the refined shoulders, muzzle and paws](bear.jpg)

The bear raises a forepaw before it strikes, the boar lengthens its stride when charging, and the rabbit tucks its hind feet under its body as it hops. Watch the wolves brace before a bite and the Tyrant lift its tail over its back.

**Compare** [Deer and wolves](https://github.com/CptNope/Survival-Game/blob/5803c51f69a3f1f8932e7b8adb07f70902251360/Wildlife-comparison.mp4) · [Bears, boars and rabbits](https://github.com/CptNope/Survival-Game/blob/5803c51f69a3f1f8932e7b8adb07f70902251360/Woodland-comparison.mp4) · [Ice wolves and legends](https://github.com/CptNope/Survival-Game/blob/5803c51f69a3f1f8932e7b8adb07f70902251360/Legends-comparison.mp4)

## Enemies and dungeon props

![The Stone Warden before and after, with moss on its shoulders and a faceted amber core](warden.jpg)

Look for the skeleton winding up its sword arm, the spider tucking its legs during a lunge and the bat flexing its wings as it dips. The mimic’s bite and the skeleton’s strike still follow their existing combat timers. In the Old Barrow, compare the chest hinges, shrine stonework and brazier glow.

**Compare** [Skeletons, spiders and bats](https://github.com/CptNope/Survival-Game/blob/5803c51f69a3f1f8932e7b8adb07f70902251360/Caverns-comparison.mp4) · [Wraiths, slimes and mimics](https://github.com/CptNope/Survival-Game/blob/5803c51f69a3f1f8932e7b8adb07f70902251360/Depths-comparison.mp4) · [Scorpions, toads and the Stone Warden](https://github.com/CptNope/Survival-Game/blob/5803c51f69a3f1f8932e7b8adb07f70902251360/Frontier-comparison.mp4) · [Chests, shrines and braziers](https://github.com/CptNope/Survival-Game/blob/5803c51f69a3f1f8932e7b8adb07f70902251360/Relics-comparison.mp4)

## Trails, camps and construction

![Ember Camp before and after, showing the trail, tent, chest and surrounding grass](ember-camp.jpg)

Trails blend into the ground, hills extend beyond the nearby terrain, and the Old Watch Post has individual stone blocks. Around camp, look for grain and nails in the floorboards, overlapping roof shingles and rope lashings on the palisades.

| Area | Before-and-after videos |
| --- | --- |
| Landscape | [Terrain and landmarks](https://github.com/CptNope/Survival-Game/blob/5803c51f69a3f1f8932e7b8adb07f70902251360/Highlands-comparison.mp4) · [Trees, bushes and rocks](https://github.com/CptNope/Survival-Game/blob/5803c51f69a3f1f8932e7b8adb07f70902251360/Grove-comparison.mp4) · [Grass, herbs, mushrooms and cacti](https://github.com/CptNope/Survival-Game/blob/5803c51f69a3f1f8932e7b8adb07f70902251360/Meadow-comparison.mp4) |
| Homestead | [Fires, shelters and crafting stations](https://github.com/CptNope/Survival-Game/blob/5803c51f69a3f1f8932e7b8adb07f70902251360/Hearth-comparison.mp4) · [Walls, floors and roofs](https://github.com/CptNope/Survival-Game/blob/5803c51f69a3f1f8932e7b8adb07f70902251360/Timber-comparison.mp4) · [Storage, gardens, traps and palisades](https://github.com/CptNope/Survival-Game/blob/5803c51f69a3f1f8932e7b8adb07f70902251360/Stockade-comparison.mp4) |

## Sound and source art

Chop a tree, mine a rock, then head underground to hear the difference. The preview includes 14 sampled effects, including chests, shrines, stairs, cave drips, skeletons and traps. Open `audio/listen.html` in the extracted folder to compare takes with the sounds chosen for the game.

The [art files](https://github.com/CptNope/Survival-Game/tree/5803c51f69a3f1f8932e7b8adb07f70902251360/sculpt) include Blender projects, GLB exports and ComfyUI workflows for TRELLIS.2. You can play without these tools. For a closer look, open **View Models.cmd** on Windows or run `python3 preview.py --models` with the other launcher closed. The [build notes](https://github.com/CptNope/Survival-Game/blob/5803c51f69a3f1f8932e7b8adb07f70902251360/README.md) cover animation clips, rigs and export steps.

## Movement and performance

Movement follows the browser’s animation clock. Camera tests cover turning, zoom, obstructions and recovery after teleporting. On supported WebGL 2 devices, terrain indices stay on the GPU during turns and the renderer reuses unchanged grass transforms.

The final comparison ran the same 90-second route twice per build in Chromium at 1600 × 900 on High with **4× CPU slowdown**. Each run included 183 view switches. An overrun is a frame whose measured CPU time exceeded 16.67 ms.

| Measurement | Pace 4 | Pace 5 |
| --- | ---: | ---: |
| Median CPU time | 10.1 ms | 8.7 ms |
| 95th percentile | 20.7 ms | 19.9 ms |
| 99th percentile | 27.9 ms | 28.8 ms |
| Frames over budget | 1,243 of 10,203 (12.18%) | 995 of 10,318 (9.64%) |
| Slowest camera switch | 33.2 ms | 49.4 ms |

**Hitches remain in all three views.** The first 36 seconds had more overruns in Pace 5, and overhead had the highest overrun rate. A separate two-minute run recorded 609 overruns in 6,907 frames. Results varied between runs, so these figures describe the test machine. See the [full report and test method](https://github.com/CptNope/Survival-Game/blob/5803c51f69a3f1f8932e7b8adb07f70902251360/Pace-5-performance.md) for the per-view breakdown and [raw traces](https://github.com/CptNope/Survival-Game/tree/5803c51f69a3f1f8932e7b8adb07f70902251360/checks).
