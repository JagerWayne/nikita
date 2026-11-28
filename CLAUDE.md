# NIKITA // SHADOW OPS: working notes for Claude

Dependency-free HTML5 game: plain HTML, CSS and ES modules on a vendored Three.js. No build step, no bundler, no framework. Keep it that way.

## File layout

```
index.html          markup (HUD, menus, modals), the import map and <link>/<script> tags only. No inline CSS or JS.
css/                main.css -> hud.css -> overlays.css -> mobile.css -> hangar.css (link order = cascade order; later files override)
js/main.js          entry module: checks Three.js can load, then dynamically imports js/game.js
js/game.js          NikitaGame: constructor, loop(), stepSimulation(), sector flow; mixes in the groups below
js/input.js level.js flight.js combat.js enemies.js lidar.js progress.js ui.js hud.js
                    NikitaGame prototype mixins: each exports `<name>Methods`, a plain object of methods
js/constants.js math.js hazards.js textures.js audio.js vfx.js autopilot.js hangar.js rocketmodel.js titleview.js    leaf modules (no NikitaGame knowledge)
js/rocketmodel.js   the procedural rocket (6 assemblies shaped by game.upg); used by the bay AND the flown rocket, so they always match
js/hangar.js        the 3D upgrade bay: a view handed the game object (own WebGL canvas, kept); open() builds, close() disposes
js/titleview.js     the turning rocket on the title screen; game.js draws it instead of the game scene while the title shows (wantsFrame), disposed when it leaves
js/pwa.js           CLASSIC script (not a module): service worker, install, update check, boot watchdog
js/boot/            classic scripts: version.js, files.js (cache manifest), sizes.js (generated), diagnostics.js, share-config.js
js/share.js         classic script: Share Game dialog; `seedUrl()` builds the `?seed=XXXX&level=N` deep link behind the `data-pwa-share="seed"` button (reads `window.NIKITA_SECTOR`)
sw.js               service worker; app code (css/, js/) is network-first, everything else cache-first
vendor/             vendored libraries in version-named folders (three-0.187.0, qrcode-generator-2.0.4); documented in vendor/README.md
tools/              make-sizes.mjs, check-deps.mjs
```

The game must be served over HTTP (ES modules do not load from `file://`).

## Sectors (v3.0)

- Single floor only. `GRID_SIZE` is 128 (the array size); each sector uses a centred window of `gridN` cells (`sectorSizeFor(level)`: 64, 80, 96, 112, 128) starting at `gridOff`. Everything outside the window is solid rock. Generator coordinates are global (window offset included); the radar draws the window only.
- Local storage keys: `nikita-save-v1` (progress), `nikita.prefs` (settings), `nikita.autoPrefs` (autopilot settings, `AUTO_PREFS_KEY`).
- Fuel comes only from hidden recharge docks (`dockCountFor`: 0 / 1 / 2) at the end of side alcoves, stored as `type: 'DOCK'` pickups that are never collected (`updateDock` in progress.js). REPAIR kits restore hull only.

## Mixin rule: zero circular dependencies

- `NikitaGame` is declared only in `js/game.js`. The mixin files (`input`, `level`, `flight`, `combat`, `enemies`, `lidar`, `progress`, `ui`, `hud`) **never import `js/game.js`**, and never import each other.
- Mixins import only leaf modules (`constants`, `math`, `hazards`, `textures`, `audio`, `vfx`, `autopilot`, `hangar`, `rocketmodel`, `titleview`) and `three`. Leaf modules never import mixins or `game.js`.
- Mixin methods use `this` for all state and for calling methods of other groups. A new method goes in the group that owns the behaviour; `game.js` throws at load if two groups define the same name.
- Shared per-frame scratch objects (`_v1`, `_e1`, ...) live in `js/math.js`. They are reused by everything: never keep a reference across calls or into a callback.
- Classic scripts (`pwa.js`, `boot/*`) and modules share only globals. `nkConfirm` and `NIKITA_VERSION` come from `pwa.js`; modules declare them with a `/* global ... */` comment.

## Physics determinism

- The simulation is a fixed step: `FIXED_DT = 1 / 60` in `js/constants.js`, driven by the accumulator in `loop()` and capped by `MAX_STEPS_PER_FRAME` (8). Never feed a variable frame time into `stepSimulation()` or anything it calls.
- Seeded sectors must play out identically on any refresh rate. Never use wall-clock time (`performance.now()`, `Date.now()`) or `rawDt` in simulation code.
- **Simulation RNG.** All simulation randomness (shot accuracy and recoil, hostile aim, lidar rays, ECM jitter, blast shoves, landing and scrape rolls) comes from `this.simRng()`, a `mulberry32` stream that `generateLevel()` reseeds per sector from `numericSeed`. Never use `Math.random()` in simulation code. Effects use their own stream (`this.vfx.rnd()`, owned by `VFXSystem`) or `hash01`, so they never shift the simulation. `Math.random()` is left only in render-only code (camera shake, title art, procedural textures).
- **Fixed-step action queue.** DOM events never change simulation state directly for the tactical actions (target lock, decoy, hover, autopilot toggle): `input.js` calls `queueAction(code)`, and `drainActions()` applies them at the start of `stepSimulation()`. The queue is preallocated and cleared by `resetAllInputs()`. Code inside the step (the autopilot) calls the action methods directly.
- **Lidar is split.** `stepLidar(dt)` runs inside `stepSimulation()`: rays, the explore map (`xgrid`), scan %, thermal contacts and map hazards, from the missile's pose (`lidarSimOrigin()`) on `gameClock`. `updateLidar(rawDt)` runs per frame and is visual only (uniforms, GPU uploads, fades, badge). The render path (camera, HUD, radar) must never write simulation state such as `xgrid` or `thermalVis`.
- **Cameras are visual only.** The chase camera (`updateChaseCam`, toggled with C / CAM, saved as `prefs.camChase`) and the autopilot's lever / stick display (`updateAutoControlsUI`) run in the render path: they read the grid, `renderPose`, `pilot._prevCmd` and `missile`, and write only the camera, the rocket mesh and the DOM.
- **Render interpolation is visual only.** `snapshotRenderPose()` runs at the start of each step and `updateRenderPose(alpha)` runs once per frame in `loop()`; both write only `this.prevPose` / `this.renderPose`. **Never write `missile.pos` (or other physics state) from the render path**, and never scale physics by `alpha`. The camera reads `renderPose`; the simulation reads `missile`.
- A change to simulation code is checked by stepping seeded sectors before and after and comparing positions: the numbers must match exactly.

## Upgrade bay rules

- Upgrades are bought only through `buyUpgrade(key)`; costs and limits only from `upgradeCost` / `upgradeMax`. Save key stays `nikita-save-v1`.
- `openUpgrades` / `closeUpgrades` (`ui.js`) show the modal and call `hangar.open()` / `hangar.close()`. While it is open, `loop()` draws only the bay (the simulation keeps stepping).
- `close()` must dispose every geometry and material the bay made (`renderer.info.memory.geometries` returns to 0). New upgrade keys need a module entry in `js/hangar.js` and geometry in `js/rocketmodel.js` (the flown rocket picks it up through `syncRocketModel()` at startup, when the bay closes and on NEW game). Never build Three.js objects inside `stepSimulation()`: their UUIDs consume `Math.random()`.

## Autopilot rules

- Every tuning number is in `AUTOPILOT_TUNING` (`js/constants.js`). Change it there, not inline.
- `decide()` is a strict mission ladder (once a second, game clock): emergencies (rockets/hull floor -> HUNT, low fuel -> repair kit), then 1 EXPLORE, 2 LASER_SWITCH (a box in thermal sight jumps ahead of 1), 3 ENGAGE (turrets + sentries), 4 CLEAR_BARREL, 5 PICKUP, 6 BREACH, 7 HUNT. Availability checks use `pathGoal()` (goal tile only, reused maps); routes are built with `tilesTo()` only when a plan is made. Barrel and blast radii come from `js/hazards.js`.
- Turret range and laser beam timing come from `js/hazards.js`. The game (`enemies.js`, `level.js`) and the autopilot both call it: never copy those formulas.
- The step path (`sense`, `steer`, `fire` and what they call) allocates no objects, arrays or closures: it fills structs made in the constructor and walks arrays with indexed loops (no `for...of`). `steer()` returns a reused struct: read it at once. Planning and the once-a-second `decide()` may allocate.
- The autopilot never detonates or changes game state from inside `steer()`: it sets a flag (`breachFire`) and `autoPlayTick()` acts on it at the start of the next step.
- Map colour (`LIDAR_MODE_COLORS`) is read in `updateLidar()` from `pilot.mission`: visual only.
- Check autopilot changes with seeded `autoPlay` runs at 60 and 120 Hz: the step-by-step trace must be identical.

## Mandatory release checklist (before every commit that changes the app)

1. Every new or renamed file under `css/` or `js/` (and any new static file) is listed in `js/boot/files.js`. Do not list `sw.js`.
2. Bump `APP_VERSION` in `js/boot/version.js`. It is the only version number and it names the offline cache; without a bump, installed copies keep the old files.
3. Run `node tools/make-sizes.mjs` after the last file change. It rewrites `js/boot/sizes.js` and fails if a listed file is missing.
4. Run `node tools/check-deps.mjs` (needs network). If a vendored library is outdated, upgrade it into a new `vendor/<name>-<version>/` folder and update `files.js`, the import map in `index.html` and `vendor/README.md`.
5. Add a short note to `README.md` for user-visible changes.
6. When the change is verified: commit, push the working branch, then fast-forward `main` and push it (GitHub Pages deploys `main`), and check the live site serves the new `APP_VERSION`. The owner asked for this every time.

Commit `js/boot/sizes.js` together with the change. If an install gets stuck, the page accepts `?reset` to wipe its cache.
