# Changelog

What changed in The Wilds, newest first. Each version is a group of merged pull
requests, dated the day the last of them was merged. The
[devlog on itch.io](https://cptnope.itch.io/survival-game-web-demo/devlog)
covers every version: up to v0.11.0 each has a post of its own, and from
v0.12.0 on a post may cover several, under the newest one's number.
The README has the full notes for every update.

## v0.18.0 (2026-12-22)

### Changed
- Refined the explorer's stride, turns and tool poses, along with wildlife,
  dungeon creatures, ice wolves and the three legends.
- Reworked terrain, trails, landmarks, foliage, camp structures and dungeon
  props. [Compare before and after](docs/pace-5/README.md).
- Smoothed movement and camera follow in first person, third person and
  overhead. Terrain streaming now spreads work across frames. Heavy scenes
  can still hitch.
- Updated forest and dungeon sounds. The game caches 14 local clips and
  can synthesise effects when a clip is unavailable.
- Bundled Babylon.js 9.32.0 for local and offline play. Existing save keys,
  controls and progression carry over.

## v0.17.0 (2026-12-10)

### Added
- **Controller support.** Plug in or pair an Xbox, PlayStation or Switch pad
  and press a button. The left stick moves and the right stick looks. RT
  gathers, attacks, places and casts; LT draws the bow; A jumps, B dodges, X
  uses, Y heals; RB is the heavy sweep and LB descends or dives. Click the
  left stick to sprint and the right to change view. The D-pad has the
  torch, the dog, and turning a build preview or zooming the camera.
- **Menus without a mouse.** The D-pad or left stick moves a highlight, A
  chooses, B goes back, LB and RB step through the sections, left and right
  move a slider and the right stick scrolls. The highlight is kept through
  crafting and chest transfers.
- **Hints in the pad's own words.** While a controller is in use, every
  hint, the field notes, the edge buttons and the menu's list of controls
  name its buttons: Cross and R2 on a PlayStation pad, the swapped letters
  on a Switch pad. A key, a click or a touch switches them back.
- **Rumble** when you are hurt, on pads and browsers that support it.

### Changed
- On a phone with a controller attached, the on-screen stick and buttons
  hide until the screen is touched.

### Not yet
- No real controller has been used to test this, only a stand-in that
  reports what a standard pad reports. Buttons cannot be remapped and the
  look axes cannot be inverted.

## v0.16.1 (2026-12-09)

### Fixed
- **The game pausing at random on a phone.** Losing window focus opened the
  pause menu. That suits a keyboard, but on a phone the window loses focus
  for reasons of its own: on itch.io the game sits in a frame, and a touch on
  the page around it paused the game. With touch controls in use, only
  leaving the tab or the app pauses now. Held controls are no longer dropped
  on a lost focus either.

Thanks to Jace Holman, who played it on his phone and reported both the
pausing and the clunky controls in the Indie Game Players & Developers group
on Facebook. This release and v0.16.0 are the answer to that report.

## v0.16.0 (2026-12-09)

A player on a phone reported that the game kept pausing at random and that
the touch controls were clunky. This release deals with the long frames and
the controls; v0.16.1 deals with the pausing itself.

### Changed
- **Steadier frames** ([#36](https://github.com/CptNope/Survival-Game/pull/36)).
  - Country is built a piece at a time and let go one chunk a frame.
  - Aiming rays are only tried against what is within reach.
  - Trunks, boulders, ore and cactus are circles to walk round, not solid as
    drawn. The engine's own collision test runs only near something built.
  - Chunks, not single trees, are asked whether they are in view.
  - Deer, rabbits and wolves are copies of three originals each.
  - Shaders for the torch, fires and shadow changes are made during loading.
  - Only one heavy job (a chunk, an animal, a place) runs in any frame.
  - The HUD writes to the page only what has changed.
  - The automatic graphics setting acts at once on a struggling device, gives
    up shadows when fewer pixels do not help, and remembers where it settled.
- **Touch controls for two thumbs.**
  - The stick starts under your thumb anywhere in the lower left.
  - Dragging from a held button (HIT, BOW) turns the view.
  - RUN is a switch, and goes off when you stop.
  - HIT is the large button in the corner, with JUMP beside it.
  - The look speed setting now applies to touch.

### Fixed
- A pine stopped you two paces short of its trunk. You can now walk up to it.
- Long presses, double taps and pinches on the controls no longer open a
  menu, select text or zoom the page.

## v0.15.0 (2026-11-22)

### Added
- **An ending** ([#33](https://github.com/CptNope/Survival-Game/pull/33)).
  Once the three frontier legends are slain, the First Wolf leads the next
  pack night, wherever you are.
  - The First Wolf, an alpha and three more wolves. One fewer on Gentle, one
    more on Harsh.
  - Break it for The First Wolf's Tooth, a legendary charm, and a summary of
    the expedition headed "The Wilds are yours". Play continues afterwards.
  - Outlast it, outrun it or fall, and it is back on the next pack night.
  - Two closing field notes: slay all three legends, and break the First Wolf.

### Fixed
- After a pack had come, the map said "A pack hunts tonight" until morning.
  It now names the next pack night.

## v0.14.0 (2026-11-22)

### Added
- **Difficulty settings** ([#32](https://github.com/CptNope/Survival-Game/pull/32)).
  Gentle, Standard and Harsh, on the title screen and the pause menu,
  changeable at any time.
  - Gentle: blows hurt 40% less, needs build 30% slower, packs come one
    short, and no alpha wolves on ordinary nights.
  - Harsh: blows hurt 40% more, needs build a quarter faster, and packs come
    one stronger.
  - Standard is the game as it was.

## v0.13.0 (2026-11-22)

### Added
- **The cook pot** ([#31](https://github.com/CptNope/Survival-Game/pull/31)).
  A new structure that cooks stews two servings at a time. A serving is
  carried and eaten anywhere: a full meal and a long effect.
  - Hunter's stew: +15% damage and 15% less damage taken for 5 minutes.
  - Fish chowder: +15% move and swing speed for 5 minutes.
  - Winter pottage: the cold builds 70% slower for 6 minutes.
  - The pot warms like a campfire and roasts and brews like one too.

## v0.12.0 (2026-11-22)

### Added
- **Alpha wolves** ([#30](https://github.com/CptNope/Survival-Game/pull/30)).
  Wolves now toughen by tier and have an elite form: a larger, black-coated
  alpha with 2.4 times the health and a harder bite, which always leaves gear.
  - Greenwood packs are led by an alpha from the second pack night.
  - From the fourth day an alpha turns up now and then on ordinary nights.

### Changed
- The map draws the Greenwood and Mirefen in the season's colours.

## v0.11.0 (2026-11-22)

### Added
- **Camp defences** ([#29](https://github.com/CptNope/Survival-Game/pull/29)).
  Three pieces that work on everything that hunts you.
  - Spike trap: damage and a stagger to a hunter standing on it; breaks after
    ten catches.
  - Palisade: a fence hunters cannot cross until they tear it down.
  - Watch fire: hunters near it move slower, and it warms like a campfire.

### Fixed
- Storage chests and garden beds no longer have a campfire's stones, logs and
  coals inside them.
- The build menu no longer says a log wall blocks wolves, which it never did.

## v0.10.0 (2026-11-22)

### Added
- **Pack nights** ([#28](https://github.com/CptNope/Survival-Game/pull/28)).
  On the last night of every season a pack of the region's hunters comes for
  you at midnight, with a warning at dusk.
  - Three on the first pack night, growing each season, largest in winter;
    an elite leader outside the Greenwood from the second pack night on.
  - Break the pack for gear, spoils and experience; outlast it until dawn for
    a little experience; or get clear of it for nothing.
  - No sleeping from the warning until the pack is dealt with.
  - The map says which night the next pack comes, and the expedition summary
    counts packs broken.

## v0.9.0 (2026-11-19)

### Added
- **Bounties** ([#27](https://github.com/CptNope/Survival-Game/pull/27)).
  Every trader and watchtower has a notice board with a job on it: hunt the
  region's hunters, deliver what it is short of, or clear a nearby den. Go
  back to the board for a piece of gear and experience.
  - One job to a board and three in hand at once. Boards post something new
    every three days.
  - A watchtower shows its notice after you have looked around from the top.
  - The map lists the jobs in hand, and the expedition summary counts
    bounties claimed.

## v0.8.0 (2026-11-19)

### Added
- **Seasons** ([#26](https://github.com/CptNope/Survival-Game/pull/26)). A
  year of twelve days: spring, summer, autumn and winter, three days each.
  - Spring grows garden beds half as fast again and brings gathered plants
    back in half the time.
  - Summer has mild nights and thirsty days.
  - Autumn gives one more from every bush, herb, mushroom and garden bed.
  - Winter is cold even at noon, gathered plants wait for spring, and hunted
    animals give one more cut of meat.
- Snow and blizzards in winter, and all year in Frostfell.
- The ground, the grass and the trees of the Greenwood and Mirefen change
  colour with the season, over its first morning.
- The season on the clock, the calendar on the map, dawn banners for a new
  season and the day before one, and winters seen out on the expedition
  summary.

### Changed
- The weather on a given day now depends on the season, so it differs from
  0.7.0. Nothing new is saved: the season comes from the day count.

## v0.7.0 (2026-11-19)

### Added
- **More places** ([#25](https://github.com/CptNope/Survival-Game/pull/25)),
  on a second layer so that nothing from 0.6.0 moved:
  - Traders, with three swaps and a piece of gear on a board that changes
    every morning.
  - Shrines to the boar, the tortoise and the hare, each lending a boon for
    four minutes once a day.
  - Cairns, whose notes lead to a buried cache marked on the map.
  - Wrecks on the lake beds, with a chest to dive for.
- Map marks for each, and caches, wrecks and trades on the expedition summary.

## v0.6.0 (2026-11-19)

### Added
- **Points of interest** ([#24](https://github.com/CptNope/Survival-Game/pull/24)).
  Places out in the country that do something when you reach them, in about
  three of every four 160 m squares:
  - Watchtowers, which put nearby landmarks, ways underground and other places
    on your map.
  - Waystones, which you wake and then travel between. One stands by the
    clearing as the way home.
  - Dens, defended by three of the region's hunters, with gear and a hoard for
    clearing one. They refill after four days.
  - Havens, one kind per region and usable once a day: an old orchard, a hot
    spring, an oasis and a stilt hut.
- Map marks for each kind of place, and hollow marks for anything seen from a
  watchtower but not yet reached.
- Places found and dens cleared on the expedition summary.

## v0.5.1 (2026-11-18)

### Added
- This changelog, and donation and help links in the README and `SUPPORT.md`
  ([#20](https://github.com/CptNope/Survival-Game/pull/20)).

### Changed
- The page title, the installed app and the link preview now say The Wilds (#20).

### Fixed
- **One walking pace** ([#21](https://github.com/CptNope/Survival-Game/pull/21)).
  Keyboard walking was about four times slower than
  intended and the touch stick about four times faster. Both now move at the
  same speed, set in units a second: walk 6, sprint 9.5. Each frame's step is
  limited to what the collision check can follow, so slow frames cost a little
  pace instead of sticking the player to the ground.

## v0.5.0 (2026-11-17)

### Added
- **The explorer** ([#19](https://github.com/CptNope/Survival-Game/pull/19)).
  A rebuilt, jointed player model for the third-person and overhead views: a
  hooded explorer with a pack and bedroll, with real shoulders, elbows, hips
  and knees. It walks, sprints, steps backwards, sidesteps, carries an axe or
  spear, holds a torch upright and draws the bow.
- **Graphics setting** ([#18](https://github.com/CptNope/Survival-Game/pull/18)).
  Low, Medium, High and Auto in the pause menu. Auto lowers the drawing
  resolution, then shadows and ground cover, when the frame rate drops, and
  raises them again when it recovers.
- A Map button in the menu bar, and tabs to move between Craft, Build, Gear,
  Perks and Map without closing a menu first (#18).

### Changed
- **Smooth and sharp** (#18). The interface was rebuilt on one scale so it
  holds from a small phone to a 4K monitor, with separate touch layouts for
  upright and sideways phones. No text is under 12 px and every touch target
  is at least 44 px.
- Trees, rocks, ore and plants are drawn as instances of a few shared models,
  which cut materials in the starting area from 383 to 68 and the worst
  terrain-loading hitch from 55 ms to 12 ms in headless measurements (#18).
- The world draws at an eighth of the rate behind a menu (#18).
- Avatar motion is eased at a rate that does not depend on frame rate, and a
  teleport is no longer read as a sprint (#19).

## v0.4.0 (2026-11-16)

### Added
- **Companions and comforts** ([#17](https://github.com/CptNope/Survival-Game/pull/17)).
  A stray dog to tame that follows and fights beside you, storage chests,
  and tonics that grant a boon.
- **Legends and homestead** ([#16](https://github.com/CptNope/Survival-Game/pull/16)).
  A boss in each frontier region, a map, fishing, and garden beds.
- **Frontiers** ([#15](https://github.com/CptNope/Survival-Game/pull/15)).
  Three regions beyond the meadow (tundra, desert and marsh), a bow, and
  perks to choose as you level.
- **Views and dangers** ([#14](https://github.com/CptNope/Survival-Game/pull/14)).
  First-person, third-person and overhead cameras, a dodge, a quick heal,
  and deadlier dungeons: elites, slimes, mimics, spike traps, shrines and
  themes.

### Fixed
- Garden beds lost their crops when the page reloaded; beds and chests are
  now restored after the buildings they belong to (#17).

## v0.3.0 (2026-11-16)

### Added
- **Depths and loot** ([#13](https://github.com/CptNope/Survival-Game/pull/13)).
  Procedurally generated dungeons, new enemies and a boss, and found gear
  graded from Common to Legendary by the bonuses it rolls.
- **Expedition overhaul** ([#12](https://github.com/CptNope/Survival-Game/pull/12)).
  Sound, a day and night sky, swimming, field notes that teach the game,
  sleeping, and a preview of a building before it is placed.

### Fixed
- Movement keys stayed dead after using a menu until the canvas was clicked,
  and the game now falls back gracefully when mouse capture is refused (#12).

## v0.2.0 (2026-10-28)

The first pass after the prototype: pull requests 1 to 11, merged between 23
and 28 October 2026.

### Added
- Startup checks in real desktop and mobile Chrome, run on every change
  ([#10](https://github.com/CptNope/Survival-Game/pull/10)).
- Real 192 px and 512 px install icons, and more reliable offline caching
  ([#9](https://github.com/CptNope/Survival-Game/pull/9)).
- **Touch controls** ([#8](https://github.com/CptNope/Survival-Game/pull/8)).
  A thumbstick, drag to look, action buttons, a collapsible pack and a
  safe-area aware HUD for phones.
- **Weather, modular building, wolves and cooking**
  ([#7](https://github.com/CptNope/Survival-Game/pull/7)). Rain and storms,
  floors, walls and roofs that snap together, hostile wolves at night, and
  meat to hunt and cook over a fire.
- **Hunger, shelter and saves** ([#6](https://github.com/CptNope/Survival-Game/pull/6)).
  Hunger, thirst and cold, lean-to shelters and campfires, and a versioned
  save kept in the browser.
- **Landmarks and wildlife** ([#5](https://github.com/CptNope/Survival-Game/pull/5)).
  Trails and landmarks to discover with a field compass, and rabbits.
- A regression test suite that runs in CI.
- **Ore and foraging** ([#3](https://github.com/CptNope/Survival-Game/pull/3)).
  Iron deposits, fiber plants, herbs and berry bushes, iron tools, and
  healing recipes.
- **Wilderness models** ([#2](https://github.com/CptNope/Survival-Game/pull/2)).
  Trees, rocks, deer and dropped supplies generated in code, with a model
  viewer.
- **Survival expedition upgrade** ([#1](https://github.com/CptNope/Survival-Game/pull/1)).
  A pause screen, reticle, resource quick view, meters, crafting menu and
  first objectives.

### Changed
- **Responsive controls and a livelier world**
  ([#4](https://github.com/CptNope/Survival-Game/pull/4)). Sprinting, tighter
  movement, terrain streamed over several frames to avoid hitches, grass
  drawn in one call per chunk, and deer near the start.
- Credit Jeremy Anderson Tech in the README
  ([#11](https://github.com/CptNope/Survival-Game/pull/11)).

## v0.1.0 (2025-05-09)

### Added
- First release: procedural terrain from Perlin noise, harvesting trees and
  rocks, crafting, animals and combat, experience and levels, a day and night
  cycle, flying by double jump, and Progressive Web App support.
