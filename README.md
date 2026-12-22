# The Wilds · Pace 5 refinement

Close the older preview server before launching Pace 5. Use the same browser profile to continue your expedition. Reload once if you see the old cached build.

This performance-only build reduces terrain and grass uploads on supported devices. Gameplay, controls, graphics settings, draw distance, models and saves are unchanged.

**The 4× stress test still produced CPU overruns.** See [Pace 5 performance](Pace-5-performance.md) for the full timing results, the comparison with Pace 4 and the renderer checks.

## Play on Windows

Extract the ZIP first. Choose one launcher. The launcher uses Python 3, serves just the game folder on this PC and opens your browser. Close the console window to stop it.

* **Play The Wilds.cmd** opens [the game](http://127.0.0.1:8794/). The wolf guardian marks the Old Barrow at world coordinates X −40, Z −56. Approach the door and press E. Use E near chests or shrines. Some floors have no shrine.
* **View Models.cmd** opens [the workshop](http://127.0.0.1:8794/models.html#shrine). Drag to orbit and scroll to zoom. Choose Wolf to see a walk turn into a trot. Choose Chest to replay the hinge animation and sound. Choose Shrine to hear its bell.
* **Play with FPS.cmd** opens [the game with a frame meter](http://127.0.0.1:8794/?stats). It samples the active game once a second and hides during menus.

If one launcher is already running, use the links above in your browser. Babylon.js 9.32.0 is included. The game runs without Blender, ComfyUI or internet access.

## Dungeon props

| Model | Triangles | In the game |
|---|---:|---|
| Dungeon chest | 3,084 | Cedar, iron bands, lock plate and lined lid |
| Warden’s hoard | 3,084 | Dark planks with gold bands and bright rivets |
| Wolf shrine | 4,290 | Slate carving, stepped pedestal, bronze inlays and rotating turquoise rune |
| Brazier | 2,012 | Faceted iron, brass studs and individual coals |

Both chest finishes use the same 0.65-second hinge motion. The lid slows as it reaches the stop, then settles at 105 degrees. Each chest has one visible mesh. The game updates its lid vertices and normals only during the opening. A saved open chest starts at the final pose. The mimic uses the ordinary chest until it wakes. The animated mimic, surface storage boxes and entrance guardian retain their previous models.

The shrine rune still spins at 1.3 radians per second until use. Each floor still draws all its braziers as one instanced batch and tracks individual fire positions for lighting and sound. The added detail increases triangle counts. The game loads baked data locally.

### Editing the models

Open **sculpt/relics/Relics.blend** in Blender 4.2. Scrub frames 0–39 for the lids or 0–290 for the rune. The scene uses 60 fps. Keep the object names, parent relationships and hinge origins. Edit the triangulated meshes in Edit Mode and use the **Paint** corner colour attribute. Keep both lids on the same curve. Save, then run the following in the extracted folder.

```powershell
$blender = 'C:\Program Files\Blender Foundation\Blender 4.2\blender.exe'
& $blender --background sculpt/relics/Relics.blend --python-exit-code 1 --python sculpt/relics/bake.py
node --test wildlife.test.mjs checks/relics.test.mjs
```

The bake writes four GLBs and **wilds/js/models/relics.js**. The GLBs show the model geometry, vertex paint and animation. The game applies its own lighting, rune emission and brazier glow. Change the cache name in **wilds/sw.js** for a later release.

For reconstruction, the archive includes the transparent references, prompts, ComfyUI API graphs, scripts and fitted geometry. Model weights and temporary reconstruction files are omitted. With the original local ComfyUI installation, run **generate.py** for TRELLIS.2, then **surface.py** for each of chest, shrine and brazier. Run **reduce.py** in Blender and **prepare.py** in Python with NumPy and SciPy. This uses the recovered wolf and brazier surfaces, fits the lid to the sampled chest profile and reprojects the colours. Rebuilding with **studio.py** in Blender overwrites manual changes.

### Verification

**checks/relics.test.mjs** checks triangle quality, both lids, bounds, animation, glow and disposal. **checks/relics.cjs** exercises the Old Barrow in a temporary Chromium profile, including a mimic, the sealed hoard, shrine use, brazier batching and an offline reload. **checks/upgrade.cjs** loads a Stockade save. The comparison scripts use **../stockade/wilds**. **checks/relics.json** records the 1080p High measurements in the Old Barrow and near an opened chest.

## Storage, gardening and defences

| Structure | Visible triangles | Refinements |
|---|---:|---|
| Storage chest | 2,568 | Arched green lid, iron bands, brass studs and clasp |
| Garden bed | 3,346 | Dressed timber sides, corner pegs and furrowed soil |
| Spike trap | 1,800 | Nine outward-leaning stakes with carved tips on a timber lattice |
| Palisade | 2,032 | Seven staggered logs, a cross rail and rope lashings |

These are static building models. The workshop's animated dungeon chest is a separate asset. The game still tracks storage by chest ID and grows six plants per planted bed. The palisade keeps its original hidden collision surface. The three other pieces remain nonblocking. The new models have more triangles than the original primitives. Each uses one visible mesh and shares geometry with other active copies and placement previews.

### Editing the models

Open **sculpt/stockade/Stockade.blend** in Blender 4.2. The objects are spaced apart for editing. Use Edit Mode and the **Paint** corner colour attribute on triangulated faces. Keep the object names. After saving, run these commands from this folder.

```powershell
$blender = 'C:\Program Files\Blender Foundation\Blender 4.2\blender.exe'
& $blender --background sculpt/stockade/Stockade.blend --python-exit-code 1 --python sculpt/stockade/bake.py
node --test checks/stockade.test.mjs
```

The bake exports four GLBs and **wilds/js/models/stockade.js**. Increment the cache name in **wilds/sw.js** before releasing changed models. Rebuilding the Blender project with **studio.py** replaces manual changes.

The archive includes the four transparent references, ComfyUI API graphs, scripts and fitted geometry. It omits model weights and intermediate reconstruction files. The spike trap reference was rendered in Blender with **reference.py**. In the original ComfyUI setup, run **generate.py** for TRELLIS.2 geometry and paint, then **surface.py** once for each of chest, garden, spikes and palisade. Run **reduce.py** in Blender, **prepare.py** in Python with NumPy and SciPy, then **studio.py** and **bake.py** in Blender. The fitted geometry uses the reconstructed chest lid curve, garden surface, stake tips and projected colours. The game loads only the baked data.

### Verification

**checks/stockade.test.mjs** covers mesh integrity, previews, rotation, placement costs, streaming, storage, crop stages, trap damage and palisade wear. **checks/stockade.cjs** exercises the game in an isolated Chromium profile and reloads it offline. The original Stockade upgrade test used a Timber save with all eleven structures, stored wood, planted herbs and defence wear. **checks/stockade.json** contains the 1080p High performance samples. Stockade was compared with Timber.

## Walls, floors and roofs

The log wall keeps the original five horizontal spans and two supports. The floor uses a continuous timber base with individual bevelled boards, flowing grain and dark nail heads. The roof has staggered green shingles, timber edging and two exposed rafters. All three pieces use one visible mesh each. Live copies and their placement previews share geometry.

The four-metre grid, 45-degree rotation steps, repeated placement, prices and shared-cell rules are unchanged. The wall still uses its original seven collision shapes under the visible timber. The floor and roof remain nonblocking. The wooden roof keeps its original three-metre rest and protection range. Each module still follows the ground height at its own centre, so pieces on a slope can sit at different heights.

| Piece | Triangles | Footprint |
|---|---:|---|
| Log wall | 3,100 | 4 m span |
| Plank floor | 2,774 | 4 m × 4 m |
| Shingled roof | 3,120 | 4.5 m × 4.5 m |

The lower roof trim keeps the original 25 cm overhang. The shingle rows stop inside the grid cell so a neighbouring tile can turn through 90 degrees without cutting across them. The extra surface detail increases triangle counts. Performance varies by hardware.

### Editing the models

Open **sculpt/timber/Timber.blend** in Blender 4.2. The viewport offsets only separate the objects for editing. Work in Edit Mode and use the **Paint** corner colour attribute on triangulated faces. The roof vertices include their height above the building origin. Save the project, then run the following from this folder.

```powershell
$blender = 'C:\Program Files\Blender Foundation\Blender 4.2\blender.exe'
& $blender --background sculpt/timber/Timber.blend --python-exit-code 1 --python sculpt/timber/bake.py
node --test checks/timber.test.mjs
```

The bake writes the three GLBs and **wilds/js/models/timber.js**. Change the cache name in **wilds/sw.js** for a later release. Rebuilding the project with **studio.py** overwrites manual changes.

The archive includes reference images, prompts, ComfyUI API graphs, scripts and fitted geometry. It omits model weights and temporary point clouds. To reconstruct in the original ComfyUI setup, run **generate.py**, then run **surface.py** for each of floor, roof and wall. Run **reduce.py** in Blender, **prepare.py** in Python with NumPy and SciPy, then **studio.py** and **bake.py** in Blender. The fitted models use the reduced floor and roof as structural cores. The wall resamples the reconstruction's colour and relief along regular log profiles for consistent ends.

### Verification

**checks/timber.test.mjs** checks the geometry, alignment, previews, costs, collisions, repeated placement, streaming and protection ranges. **checks/timber.cjs** tests the installed game in a temporary Chromium profile, including stacked pieces, movement against a wall and offline reload. The original Timber upgrade check used a Hearth save. **checks/timber.json** records the 1080p High measurements with nine modular pieces and a moving camera. The original Timber comparisons used Hearth as their baseline.

## Earlier campfires, shelters and cooking

TRELLIS.2 reconstructed four references in the local ComfyUI environment. Blender reduced the surfaces and exported the painted game models. The campfire has a fieldstone ring, crossed logs and embers. The watch fire has a braced tripod with an iron basket. The cook pot hangs by its arched handle above a smaller fire ring. The lean-to retains its open front, timber deck and sleeping mat. The exploration version leaves the ground clear for the existing supply chest.

| Model | Triangles | Use |
|---|---:|---|
| Campfire | 1,554 | Player fire and scaled landmark ring |
| Lean-to | 3,198 | Player shelter |
| Supply shelter | 2,398 | Exploration site |
| Cook pot | 3,152 | Existing cooking and brewing station |
| Watch fire | 1,652 | Existing defensive fire |

Each structure uses one visible mesh. Placed copies and their previews share geometry while loaded. The original shelter and landmark shapes remain as invisible collision meshes. The game caches both camp layouts so revisiting those sites can skip the assembly step. The visuals use more triangles than the previous simple shapes. Performance varies by device.

### Editing the models

Open **sculpt/hearth/Hearth.blend** in Blender 4.2. Adjust the triangulated surfaces in Edit Mode and paint the **Paint** corner colour attribute. The objects are separated for viewing. Export uses local coordinates. Save the project and run the following from the extracted folder.

```powershell
$blender = 'C:\Program Files\Blender Foundation\Blender 4.2\blender.exe'
& $blender --background sculpt/hearth/Hearth.blend --python-exit-code 1 --python sculpt/hearth/bake.py
node --test checks/hearth.test.mjs
```

The bake writes the five GLBs and **wilds/js/models/hearth.js**. Update the cache name in **wilds/sw.js** before distributing further changes. Running **studio.py** rebuilds the Blender project from **forms.json** and overwrites manual edits.

The archive includes the original PNGs, prompts, ComfyUI API graphs, fitted meshes and build scripts. It omits model weights and temporary voxel and surface data. To reconstruct with the original local ComfyUI setup, run **generate.py**, then **surface.py** separately for fire, shelter, cookpot and watchfire. Run **reduce.py** in Blender, **prepare.py** in Python with NumPy and SciPy, then **studio.py** and **bake.py** in Blender.

### Checks

**checks/hearth.test.mjs** checks mesh integrity, placement previews, rotations, costs, object removal, shared geometry, streaming and gameplay ranges. **checks/hearth.cjs** runs placement, movement through the doorway, collisions, firelight, recipes and offline reload in a temporary Chromium profile. The original Hearth upgrade test used a Meadow save containing all four structures.

The 128-chunk comparison in **checks/hearth-terrain.json** checks terrain, resource transforms and original landmark collision geometry. **checks/hearth.json** records 1080p High measurements near four structures and during travel. The comparison scripts expect **../meadow/wilds** alongside this build.

## Earlier grass, herbs, mushrooms and cacti

Four local TRELLIS.2 reconstructions supplied the forms for five Blender meshes. Both grass models start from the same tuft. The background grass uses eight bent blades with darker roots and lighter tips. The harvestable fiber keeps its five golden seed heads. The healing herb has five violet flowers with gold centres. Each mushroom patch has four red caps with cream spots. The cactus has ribbed arms, small spines and three pink fruit.

| Model | Triangles | How the game draws it |
|---|---:|---|
| Ground grass | 24 | One thin-instanced mesh per chunk |
| Fiber grass | 554 | Three shared variants |
| Herb | 1,168 | Three shared variants |
| Mushroom patch | 880 | Three shared variants |
| Cactus | 1,108 | Three shared variants |

The grass has 24 triangles per tuft, up from four. The terrain code prepares the blade geometry once, reuses the colour buffer when seasons change and retains the original density at each quality level. The Greenwood and Mirefen follow the calendar. Frostfell and Sunscar keep their regional colours. Grass remains scenery. The four harvestable models still use the normal picking, inventory and regrowth systems.

Some resource positions overlap in the original world. Near spawn the herb at X −6, Z 12 grows through a boulder. The flower heads sit higher to keep them visible. Aim at a violet petal or gather the stone first.

### Editing the five meshes

Open **sculpt/meadow/Meadow.blend** in Blender 4.2. Adjust the triangulated surfaces in Edit Mode. The objects are spaced out for display and export in their local coordinates. **Paint** stores facet colours. For ground grass, keep each blade's vertices separate and assign its faces a single **Foliage** value from 0 to 3. The game uses those groups to apply the local grass palette. The other four models use −1 for fixed paint.

Save the project and run these commands from the extracted directory.

```powershell
$blender = 'C:\Program Files\Blender Foundation\Blender 4.2\blender.exe'
& $blender --background sculpt/meadow/Meadow.blend --python-exit-code 1 --python sculpt/meadow/bake.py
node --test checks/meadow.test.mjs
```

This updates the five GLBs and **wilds/js/models/meadow.js**. Change the cache name in **wilds/sw.js** for a later release. Running **studio.py** regenerates the project from **forms.json** and will overwrite manual edits.

To repeat reconstruction with the original local ComfyUI setup, run **generate.py** with the four PNGs in place, then **surface.py** once per name (grass, herb, mushroom, cactus). Run **reduce.py** in Blender, **prepare.py** in Python with NumPy and SciPy, then **studio.py** and **bake.py** in Blender. The archive includes the references, prompts, ComfyUI API graphs and fitted meshes. It omits model weights, dense point clouds and temporary surface files.

### Verification

**checks/meadow.test.mjs** exercises all twelve harvestable variants, mesh integrity, central rays, gathering, yields and grass colour changes in each region. **checks/meadow.cjs** uses the game camera to gather all four types and checks their return at the original coordinates. The original Meadow upgrade check used a Grove save.

**checks/meadow-terrain.json** records the 128-chunk comparison of terrain, resource placement and grass transforms. **checks/meadow.json** records 1080p High results from two fixed and two moving runs per build. Each sample covers 300 frames after 60 warm-up frames. Performance will vary by device. The original Meadow comparison used **../grove/wilds**.

## Earlier trees, berries and stone

**Grove-comparison.mp4** rotates the old and refined models side by side on a separate stage. The oak and marsh tree show both spring and autumn. The gameplay build retains the same resource locations, seasonal rules, harvest timers, tree fall, regrowth and collision system. Existing camera modes and the model workshop still work as before.

The 5 TRELLIS.2 reconstructions supply 8 painted meshes. The pine and snowpine share the original five seasonal groups. Each oak and bog tree has eight groups. Leaf pigments change with the existing calendar while the bark, roots and trailing moss keep their paint. Deadwood stays bare. The bush has seven bunches of red fruit. The iron deposit uses a smaller, darker outcrop with the existing silver and rust-coloured veins.

| Model | Triangles | Pooled variants |
|---|---:|---:|
| Pine | 980 | 6 |
| Frostfell pine | 980 | 4 |
| Oak | 1030 | 5 |
| Marsh tree | 1174 | 4 |
| Deadwood | 766 | 3 |
| Berry bush | 1114 | 3 |
| Mossy boulders | 376 | 6 |
| Iron deposit | 366 | 3 |

The game keeps a single source mesh per variant. The shared source is hidden and its copies still use the original placement, seed, rotation and scale. Aiming rays follow the new surfaces. The game still checks solid obstacles around their centres. The meshes have more triangles than the previous procedural props, so test other devices independently.

### Editing and rebuilding

Open **sculpt/grove/Grove.blend** in Blender 4.2. The display offsets separate the meshes in the viewport. Use Edit Mode to adjust a mesh and the **Paint** colour attribute for its facets. Keep the meshes triangulated. The face attribute **Foliage** uses −1 for fixed paint and zero-based clump indices for seasonal surfaces. Keep the group IDs when editing. Save the file and run the following from the extracted directory.

```powershell
$blender = 'C:\Program Files\Blender Foundation\Blender 4.2\blender.exe'
& $blender --background sculpt/grove/Grove.blend --python-exit-code 1 --python sculpt/grove/bake.py
node --test checks/grove.test.mjs
```

Baking writes the eight GLBs and **wilds/js/models/grove.js** using local mesh coordinates. Bump the offline cache name in **wilds/sw.js** before distributing later edits. **studio.py** rebuilds the project from **forms.json** and overwrites manual Blender changes.

For a full reconstruction in the original ComfyUI environment, run **generate.py** on the reference PNGs, then **surface.py** once for each input name (pine, oak, deadwood, berry, rock). In Blender run **reduce.py**. Use Python with NumPy and SciPy for **prepare.py**, then run **studio.py** and **bake.py** in Blender. The image references, prompts and ComfyUI API graphs are included. Large intermediate voxel and surface files are excluded from the archive.

### Checks

**checks/grove.test.mjs** covers the meshes, central picking rays, shared materials, seasonal tinting and harvesting. **checks/grove.cjs** exercises harvesting and regrowth in Chromium. The original Grove benchmarks used **../explorer/wilds** as the baseline.

**checks/grove-terrain.json** records the terrain and resource placement comparison across 128 chunks. **checks/grove.json** contains the browser measurements for a fixed view and a moving camera on 1080p High.

## Earlier explorer model and animation

Press **V** to cycle through the existing views. Third person and overhead show the refined explorer. The original first-person presentation is unchanged. The hood, tunic, gloves, boots and bedroll pack share one 9,128-triangle mesh and a 14-bone rig. The two hand attachments still use the equipment from Arsenal.

Walk and sprint advance with distance. Hip, knee and ankle angles come from the foot path in Blender. Jump and dodge follow the existing vertical velocity and remaining dodge distance. Torso motion layers over the legs during a swing. The existing bow solver keeps the drawing hand on the arrow. The comparison video uses a separate stage with slowed motion for inspection.

Open **sculpt/explorer/Explorer.blend** in Blender 4.2 and switch to Material Preview. Timeline markers identify the 12 takes. Each includes 33 samples, with the last sample closing cyclic motion. **explorer.glb** includes the individual takes. Runtime timing, equipment attachments, aiming and transitions are applied in the game.

| Motion | Frames | Motion | Frames |
|---|---:|---|---:|
| Idle | 1–33 | Dodge | 241–273 |
| Walk | 41–73 | Chop | 281–313 |
| Sprint | 81–113 | Sweep | 321–353 |
| Jump | 121–153 | Thrust | 361–393 |
| Swim | 161–193 | Punch | 401–433 |
| Fly | 201–233 | Draw | 441–473 |

Save the Blender project before baking edited poses, mesh positions, weights or face colours. Keep the existing rest joints, triangle faces, Paint colour attribute and at most two bone influences per vertex. Run these commands from the extracted directory.

```powershell
$blender = 'C:\Program Files\Blender Foundation\Blender 4.2\blender.exe'
& $blender --background sculpt/explorer/Explorer.blend --python sculpt/explorer/bake.py
& $blender --background sculpt/explorer/Explorer.blend --python sculpt/explorer/export.py
node --test checks/explorer.test.mjs
```

The game loads **wilds/js/models/explorer.js** and **stride.js**. Change the service worker cache name when publishing further edits. **rig.py** rebuilds the editable project from **explorer-skin.json** and overwrites manual changes.

The two reference images, prompts and ComfyUI TRELLIS.2 API graphs are in **sculpt/explorer**. For a full reconstruction in the original local ComfyUI setup, run **generate.py**, then **surface.py explorer** and **surface.py pack**. Run **reduce.py** in Blender, **prepare.py** with NumPy and SciPy, then **rig.py** in Blender. The ZIP excludes dense intermediates. Regular Blender edits and playback work without regenerating them.

**checks/explorer.cjs** covers camera modes, shadows, movement and bow alignment in a temporary Chromium profile. The Explorer release tested an Arsenal save during offline cache replacement. The recorded Explorer comparison used **../arsenal/wilds**. **checks/avatar-bench.json** records two 300-frame samples per build at 1080p High, with the torch, axes, spear and bow in third person.

On the RTX 3070 Ti Laptop GPU, the median scene draw count was 96 in both earlier runs and 76 and 77 in the refined runs. Both builds averaged about 60 FPS. These short tests cover the equipped scene on this machine.

## Earlier weapons and tools

The stone and iron axes have distinct blades, handles and bindings. The spear uses a heavier flint point than the arrow. The recurve bow flexes with the original draw amount and the archer's drawing hand tracks the nock. The torch flame bends while the handle stays rigid. The red and cream float rocks at the surface and dips in the original bite window. Fishing retains the existing float-only presentation.

| Model | Triangles | Blender frames 1–33 | Frames 49–81 |
|---|---:|---|---|
| Stone axe | 1,336 | Chop | Sweep |
| Iron axe | 1,260 | Chop | Sweep |
| Spear | 1,306 | Thrust | — |
| Bow | 1,444 | Draw | — |
| Arrow | 314 | Rigid projectile | — |
| Torch | 1,208 | Flame | — |
| Fishing float | 324 | Drift | Bite |

The side-by-side reel uses a separate stage, rotating the game models and slowing the swings and draw for inspection. Gameplay retains the original 300 ms and 420 ms first-person swing timers, 800 ms bow draw, arrow movement and fishing rules. The game still uses the same first-person, third-person and overhead controls.

Open **sculpt/arsenal/Arsenal.blend** in Blender 4.2 and use Material Preview. Each object has a display parent to separate the items for editing. The individual GLBs omit those offsets. The bow and flame have editable shape keys. The static arrow follows the game projectile or rides on the bowstring.

To bake edits to the triangulated meshes, Paint colours, shape keys and animation curves from PowerShell in the extracted folder, run

```powershell
$blender = 'C:\Program Files\Blender Foundation\Blender 4.2\blender.exe'
& $blender --background sculpt/arsenal/Arsenal.blend --python sculpt/arsenal/bake.py
& $blender --background sculpt/arsenal/Arsenal.blend --python sculpt/arsenal/export.py
```

The game reads **wilds/js/models/arsenal.js** with the original action timers. Bump the service worker cache name when publishing further edits. **rig.py** rebuilds the Blender file from **tools.json** and overwrites manual edits.

The imagegen references, prompts and local ComfyUI TRELLIS.2 graphs are in **sculpt/arsenal**. To reconstruct from those images with the original local ComfyUI setup, run **generate.py** for stone, iron, spear, bow and torch, then **surface.py** once per name. Run **reduce.py** in Blender, **prepare.py** with NumPy and SciPy, then **rig.py** in Blender. The arrow uses a second, lighter reduction of the spear point. The shaft details, feathers, string and fishing float use fitted geometry. Dense intermediate files are excluded from the ZIP.

Standalone checks run with `node --test wildlife.test.mjs checks/frontier.test.mjs checks/legends.test.mjs checks/arsenal.test.mjs`. The original Arsenal tests used **../legends/wilds** for comparison. **checks/arsenal.cjs** exercises all views and portrait framing. **checks/equipped.json** records the four 1080p High runs with a lit torch, axe swings, spear thrusts and bow draws. The earlier animal benchmark files describe their respective releases.

## Earlier ice wolves and legends

Each animal uses one painted mesh. The game advances its stride from the distance travelled, including the original size multiplier. The ice wolf and Old Rime brace and snap on their existing attack timers. The First Wolf keeps its instant hit and plays the follow-through from the bite contact frame. The Tyrant spreads its pincers and arcs the tail over its back. The Mother takes a lower hop and expands her throat before release.

| Model | In-game scale | Triangles | Bones | Frames 1–33 | 49–81 | 97–129 |
|---|---:|---:|---:|---|---|---|
| Ice wolf | 1× | 3,700 | 15 | Pursuit | Bite | — |
| Old Rime | 1.9× | 3,956 | 15 | Pursuit | Bite | — |
| Sand Tyrant | 2.3× | 4,060 | 28 | Scuttle | Sting | Lunge |
| Mother of the Mire | 2.4× | 3,504 | 13 | Hop | Spit | — |
| First Wolf | 1.8× | 2,736 | 15 | Pursuit | Bite | — |

The comparison uses matching magnification within each pair on a separate stage. Open **sculpt/legends/Legends.blend** in Blender 4.2 and use Material Preview to see the painted faces. The five GLBs in that folder contain individual clips. To bake animation edits from the saved Blender project, use PowerShell in this folder.

```powershell
$blender = 'C:\Program Files\Blender Foundation\Blender 4.2\blender.exe'
& $blender --background sculpt/legends/Legends.blend --python sculpt/legends/bake.py
& $blender --background sculpt/legends/Legends.blend --python sculpt/legends/export.py
```

The game bake reads rest geometry and weights from the matching **-skin.json** files. It samples the Blender rotations, root motion, stride, wolf leg translations and throat expansion into **wilds/js/models/legends.js**. Update the skin files for geometry changes and bump **wilds/sw.js** for offline clients.

The arctic wolf uses a fresh imagegen reference, included with its prompt and ComfyUI TRELLIS.2 graph. The local pipeline reduces the generated 1,645,184 triangles with **surface.py icewolf** and Blender **reduce.py**. **prepare.py** fits both arctic coats, then reshapes the earlier TRELLIS timber wolf, scorpion and toad from **sculpt/fauna** and **sculpt/frontier** for the remaining legends. **rig.py** rebuilds the Blender file from the skins, overwriting manual edits.

Run `node --test wildlife.test.mjs checks/frontier.test.mjs checks/legends.test.mjs` for standalone checks. **checks/cavern-parity.mjs** uses **../frontier/wilds**. **checks/legends.cjs** tests the three lairs, reinforcements and final raid in a temporary browser profile. **checks/legends.json** records the High preset benchmark and a separate 12-creature scene with three copies of each frontier model and shadows.

## Earlier scorpions, bog toads and the Stone Warden

The scorpion has paired pincers, eight articulated walking legs and a five-joint tail. The bog toad pushes off with its hind legs, then inflates its throat for the existing spit attack. The Stone Warden plants its feet, lifts both fists and drops into the slam. The Sand Tyrant and Mother of the Mire now have their own versions of these rigs. Elite appearance and combat settings still come from the original game.

| Creature | Triangles | Bones | Frames 1–33 | 49–81 | 97–129 |
|---|---:|---:|---|---|---|
| Scorpion | 3,772 | 28 | Scuttle | Sting | Lunge |
| Bog toad | 2,720 | 13 | Hop | Spit | — |
| Stone Warden | 4,260 | 15 | March | Slam | — |

The preview uses the game models on a separate stage with matching magnification for each pair. In the game, movement controls stride and the original attack timer controls the timing of frame 70. The lunge follows the original dash timer.

Open **sculpt/frontier/Frontier.blend** in Blender 4.2 and switch to Material Preview. The same folder contains **scorpion.glb**, **toad.glb** and **warden.glb** with separate clips. To bake edits from the saved Blender project, run these commands in PowerShell from the extracted folder.

```powershell
$blender = 'C:\Program Files\Blender Foundation\Blender 4.2\blender.exe'
& $blender --background sculpt/frontier/Frontier.blend --python sculpt/frontier/bake.py
& $blender --background sculpt/frontier/Frontier.blend --python sculpt/frontier/export.py
```

The game bake records root translation, bone rotations, stride length and toad throat scale in **wilds/js/models/frontier.js**. It gets mesh geometry and weights from the matching **-skin.json** files. Geometry edits export directly to GLB, and require updating those inputs for the game. Increment the cache version in **wilds/sw.js** when changing game files.

The built-in imagegen tool supplied the three PNG references. The original prompts are **scorpion-prompt.txt**, **toad-prompt.txt** and **warden-prompt.txt** in **sculpt/frontier** alongside the TRELLIS.2 API graphs. The local workflow uses ComfyUI for shape and colour, Blender for reduction and animation, and the preparation script for joint weights, articulated scorpion legs and facial details. For full regeneration follow the workflow below using **sculpt/frontier** and the names **scorpion**, **toad**, **warden**. Back up any manual changes before running **rig.py**, which rebuilds the Blender project.

Run `node --test wildlife.test.mjs checks/frontier.test.mjs` for the standalone checks. **checks/frontier.json** records the 1080p High browser tests including a scene with four of each creature and shadows. **checks/frontier.cjs** exercises the third-floor Warden and both regional variants in a temporary Playwright profile.

## Earlier wraiths, slimes and mimics

The wraith's hood, sleeves, claws and robe hem move as it glides and casts. The slime compresses and stretches around its base with a delayed movement through the crown. The smaller slimelet reuses the same mesh and animation data at 55% scale. The mimic stays disguised as an ordinary chest until the existing reveal. Its lid pivots at the rear hinge, and the tongue follows the motion through three joints.

| Model | Triangles | Bones | Frames 1–33 | 49–81 | 97–129 |
|---|---:|---:|---|---|---|
| Wraith | 3,374 | 11 | Glide | Cast | — |
| Slime | 1,490 | 5 | Ripple | Pounce | — |
| Mimic | 3,338 | 5 | Shuffle | Bite | Lunge |

Open **sculpt/depths/Depths.blend** in Blender 4.2 and choose Material Preview. The same directory contains **wraith.glb**, **slime.glb** and **mimic.glb**. The game maps Blender frame 70 to the existing attack timer, and the mimic lunge to the dash timer. Each creature uses one painted mesh. The comparison video uses a separate stage with equal magnification within each pair.

The PNG references were generated with the built-in imagegen tool. The exact prompts are saved in **wraith-prompt.txt**, **slime-prompt.txt** and **mimic-prompt.txt** alongside the ComfyUI TRELLIS.2 API graphs. The pipeline uses the existing ComfyUI installation to generate shape and colour. Blender reduces the meshes and animates the fitted rigs. The preparation script adjusts colours and restores small details such as the claws and eye highlights.

After saving pose edits, run the following commands from the extracted folder to update the game and individual exports.

```powershell
$blender = 'C:\Program Files\Blender Foundation\Blender 4.2\blender.exe'
& $blender --background sculpt/depths/Depths.blend --python sculpt/depths/bake.py
& $blender --background sculpt/depths/Depths.blend --python sculpt/depths/export.py
```

The bake writes **wilds/js/models/depths.js**. It reads the root translation, bone rotations and slime root scale from Blender. Rest geometry, weights and colours come from the **-skin.json** files. Mesh edits made in Blender export directly to GLB and need corresponding skin input updates for the game. For full regeneration use the pipeline below with **sculpt/depths** and the names **wraith**, **slime**, **mimic**. Back up edits first because **rig.py** replaces the Blender file.

Run `node --test wildlife.test.mjs` for standalone checks. **checks/depths.json** records the 1080p High measurements with separate travel, dungeon and twelve-creature scenes. That comparison used the Caverns build. **checks/depths.cjs** tests a second-floor encounter with Playwright in a temporary profile.

## Earlier skeletons, spiders and bats

The skeleton holds its blade in the right hand through a walk, wind-up and strike. The spider alternates two groups of four legs and tucks them during the existing lunge. The bat flexes both wings as it hovers and dips. Each creature uses one painted mesh and one main-pass draw. Movement and damage still come from the existing AI. The comparison uses game models on a separate stage with equal magnification within each pair.

| Creature | Triangles | Bones | Frames 1–33 | 49–81 | 97–129 |
|---|---:|---:|---|---|---|
| Skeleton | 4,826 | 15 | Walk | Strike | — |
| Cave spider | 3,230 | 19 | Scuttle | Bite | Lunge |
| Bat | 2,278 | 8 | Flight | Swoop | — |

Open **sculpt/caverns/Caverns.blend** in Blender 4.2 and use Material Preview to see the vertex colours. The separate animated files are **skeleton.glb**, **spider.glb** and **bat.glb**. The game adjusts playback speed to match the existing movement and attack timers. The attack reaches contact at Blender frame 70.

Save the Blender file after editing poses. Run these commands in PowerShell from the extracted folder to rebuild the game animation data and the GLBs.

```powershell
$blender = 'C:\Program Files\Blender Foundation\Blender 4.2\blender.exe'
& $blender --background sculpt/caverns/Caverns.blend --python sculpt/caverns/bake.py
& $blender --background sculpt/caverns/Caverns.blend --python sculpt/caverns/export.py
```

The game bake reads root translation and bone rotations from Blender and the rest meshes from the matching **-skin.json** files. It writes **wilds/js/models/caverns.js**. Update those skin inputs for geometry changes. The GLB export reads the Blender meshes directly.

The built-in imagegen tool supplied three PNG references. The matching **skeleton-prompt.txt**, **spider-prompt.txt** and **bat-prompt.txt** and TRELLIS.2 API graphs are in **sculpt/caverns**. TRELLIS generated the central skeleton, spider and bat. The preparation scripts fit the articulated limbs, hand-held blade and eight separate spider legs, restore facial details and preserve thin bat wing membranes.

For full regeneration on the original machine, use the ComfyUI environment and Blender workflow described below with **sculpt/caverns** and the names **skeleton**, **spider**, **bat**. Back up edits before rebuilding the armatures with **rig.py**. The archive omits intermediate dense geometry and model weights.

Run `node --test wildlife.test.mjs` to check the rigs and combat timing. **checks/caverns.json** contains browser measurements at 1080p High with separate surface, travel, dungeon and twelve-creature scenes. The recorded comparison used the Woodland build.

## Earlier bears, boars and rabbits

The bear takes a heavy stride and raises a forepaw during the existing attack wind-up. The boar lowers its head and extends its stride in a charge. The rabbit gathers its hind feet and lets its ears follow the hop. The rabbit uses the same game clock and jump heights as before. The comparison video uses a separate camera and scales each pair equally for inspection.

| Model | Triangles | Bones | Blender frames 1–33 | 49–81 | 97–129 |
|---|---:|---:|---|---|---|
| Bear | 2,560 | 15 | Walk | Run | Wind-up and release |
| Boar | 2,400 | 15 | Walk | Run | Wind-up and release |
| Rabbit | 1,760 | 17 | Hop | Bound | — |

Open **sculpt/woodland/Woodland.blend** in Blender 4.2 and switch to Material Preview. The folder also contains a separate animated GLB for each animal. To resample edited animation curves for the game and re-export the GLBs, save the Blender file and run these commands in PowerShell from the extracted folder.

```powershell
$blender = 'C:\Program Files\Blender Foundation\Blender 4.2\blender.exe'
& $blender --background sculpt/woodland/Woodland.blend --python sculpt/woodland/bake.py
& $blender --background sculpt/woodland/Woodland.blend --python sculpt/woodland/export.py
```

The bake reads the rig channels and uses the matching **-skin.json** files for the rest mesh, colours and weights. Mesh edits made in Blender export directly to GLB. For the game, update the skin inputs as well. The runtime data is in **wilds/js/models/woodland.js**. Change the offline cache version in **wilds/sw.js** after editing the game files.

The built-in imagegen tool created the three PNG references in **sculpt/woodland**. The exact prompts are **bear-prompt.txt**, **boar-prompt.txt** and **rabbit-prompt.txt**. The matching **-api.json** files contain the ComfyUI TRELLIS.2 graphs. For a full local regeneration follow the pipeline below with **sculpt/woodland** as the source folder and **bear**, **boar**, **rabbit** as the animal names. Back up your edits before regenerating. Running **rig.py** replaces the Blender file.

Run `node --test wildlife.test.mjs` to check the models, loops, foot contact, attack timing and draw counts. The terrain parity test uses **../expedition/wilds**. See **checks/woodland.json** for the two runs per build with four of each animal moving together at 1920 × 1080 on High.

## Earlier wolf and deer refinement

Choose Wolf or Deer in the existing model workshop. Both have 15 bones, including articulated knees, feet, neck and tail. The companion, alpha, ice wolves and Rime retain their coat variants. The base mesh uses 2,480 triangles for the wolf and 2,680 for the deer, including the eye details. Each animal still uses one main-pass draw. Members of a herd share geometry and have individual poses.

In two Chromium runs per build at 1920 × 1080 on an RTX 3070 Ti Laptop GPU, both versions averaged about 60 FPS with 12 moving animals and shadows. The median draw count was 26 in both builds. These short tests do not establish performance on phones. See **checks/wildlife.json**. Run `node --test wildlife.test.mjs` with Node 24 to check the rigs, cleanup, ground contact and draw count.

### Edit the wolf and deer

Open **sculpt/fauna/Wildlife.blend** in Blender 4.2. Use Material Preview and select the rig for the animal you want. The walk uses frames 1–33 and the trot uses 49–81. The first and last poses of each loop match. The game interpolates between these clips by movement speed. The rig controls ankle height to keep the feet grounded as the upper and lower legs rotate.

The game reads **wilds/js/models/fauna.js**. To resample edited animation curves or export the individual GLBs after saving the Blender file, run the corresponding command from the extracted folder.

```powershell
$blender = 'C:\Program Files\Blender Foundation\Blender 4.2\blender.exe'
& $blender --background sculpt/fauna/Wildlife.blend --python sculpt/fauna/bake.py
& $blender --background sculpt/fauna/Wildlife.blend --python sculpt/fauna/export.py
```

The game bake uses the original **wolf-skin.json** and **deer-skin.json** for geometry, weights and colours. It reads the existing animation channels from Blender. New geometry or changes to the armature structure would require updating these inputs too. The GLB exporter uses the meshes in the Blender file directly.

The built-in imagegen tool created the two transparent references in **sculpt/fauna**. The exact prompts are in **wolf-prompt.txt** and **deer-prompt.txt**. The corresponding ComfyUI API graphs use TRELLIS.2 for shape and colour. The local pipeline runs **generate.py** and **surface.py** with ComfyUI Python, **reduce.py** with Blender, **prepare.py** with ComfyUI Python, then **rig.py** with Blender. Run **surface.py** once with argument `wolf` and once with `deer`. The local generator reads the existing sprite-tools TRELLIS graph. Running the full pipeline rebuilds the editable rig file. The ZIP omits temporary point clouds, paint grids and high-resolution meshes.

## Earlier terrain performance pass

Terrain generation now reuses nearby locations when placing vegetation, checks only the local trail spur and shares biome calculations. Seasonal changes reuse the ground colour buffer. The HUD and minimap skip unchanged updates, and the game reuses lighting values and skips sky calculations underground.

| Measure | Wolf Vault | Refined |
|---|---:|---:|
| Median CPU time to build one chunk | 3.04 ms | 1.25 ms |
| CPU time to recolour 128 chunks | 148 ms | 66 ms |
| Time spent streaming terrain on the travel route | 414 ms | 271 ms |
| 95th percentile frame time during travel | 22.65 ms | 21.60 ms |
| Average FPS during travel | 59.74 | 59.81 |

The first two rows average four CPU runs per build in Babylon's NullEngine. Each run creates 128 chunks. Both builds produced the same hash for the tested geometry, colours, grass transforms and resource placements. The last three rows average two browser runs per build in Chromium at 1920 × 1080, High, on an RTX 3070 Ti Laptop GPU. The automated route moved the camera about 400 metres over 300 frames. Streaming time is cumulative across that route, including loading and unloading. The runs varied and both builds held close to 60 FPS. Other devices and longer sessions may differ.

The earlier measurements are in **checks/terrain-results.json** and **checks/refinement.json**. The terrain comparison expects Wolf Vault at `../expedition`. The new browser comparisons use the prior performance build at `../refined`. They use a temporary browser profile and local ports. The included game and wildlife tests run independently of those folders.

## Blender and ComfyUI source

The earlier **sculpt/Wilds-motion.blend** contains the chest and the previous wolf for comparison. The current lid motion is in **sculpt/relics/Relics.blend**. For the current animals use **sculpt/fauna/Wildlife.blend**.

After editing and saving the keyframes, run the following command from this folder. It resamples the Blender channels into the game's motion module. Running `animate.py` instead would rebuild the editable file from scratch.

```powershell
& 'C:\Program Files\Blender Foundation\Blender 4.2\blender.exe' --background sculpt/Wilds-motion.blend --python sculpt/bake.py
```

The guardian in **sculpt/guardian.glb** is the TRELLIS.2 version. Its Hunyuan3D comparison is **sculpt/hunyuan.glb**. Both are untextured, 1,540-triangle meshes. The game gives the sculpture a stone palette and merges it into the entrance doorway. The current shrine has a separate wolf carving. Compare the matching workshop screenshots in **checks**.

The reference is **sculpt/wolf.png**, generated with the built-in imagegen tool using **sculpt/prompt.txt**. To regenerate the sculpt, place that PNG in ComfyUI input and use the **sculpt/trellis-api.json** API graph. The graph uses the installed DINOv3 encoder, TRELLIS.2 INT8 model and shape VAE. The original high-resolution intermediate was 18,268,942 triangles. The game loads only the reduced geometry.

The local scripts reproduce the process without a server. From this folder, run `sculpt/trellis.py` with the ComfyUI Python below, then `sculpt/surface.py` with the same Python. Finally run Blender with `--background --factory-startup --python sculpt/simplify.py -- --trellis`. The first script reads the existing sprite-tools Rotline TRELLIS graph. Allow about 1 GB of scratch space. The uncompressed OBJ is excluded from this ZIP.

## Sound

Open **audio/listen.html** to compare two takes per cue and hear the cleaned selections. The game ships 14 MP3 files totalling about 498 KiB. Six new effects cover chests, shrines, stairs, cave drips, skeletons and traps. Five of these decode only when underground. The stair effect loads with the forest sounds for the first descent. The original synthesizer covers unavailable samples and all other effects.

The supplied takes came from the installed Stable Audio 3 Small SFX model and T5Gemma encoder. The local renderer uses the ComfyUI Python nodes and the existing `Documents/ComfyUI/sprite-tools/audio.py` workflow. Each take has a matching ComfyUI API JSON graph with a reproducible seed. No model weights are bundled.

To change a selection, set `pick: 1` or `pick: 2` under an effect in `audio/audio.yaml`. In PowerShell from this folder run

```powershell
$python = "$HOME\AppData\Local\Comfy-Desktop\ComfyUI-Installs\ComfyUI\ComfyUI\.venv\Scripts\python.exe"
& $python "$HOME\Documents\ComfyUI\sprite-tools\audio.py" build audio/audio.yaml
Copy-Item audio/picked/*.mp3 wilds/audio/
```

To make extra takes with the local GPU, increase the SFX count under `takes` and run `& $python audio/render.py` before rebuilding the picks. The script skips files already present. To hear changed files in a previously cached game, increment the cache version in `wilds/sw.js` and reload the page twice.

The original game license is in `wilds/LICENSE`. The bundled engine's license and notices are in `wilds/vendor`.
