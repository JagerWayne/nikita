# NIKITA // SHADOW OPS — Diagnostic Audit

Scope: `CLAUDE.md`, `index.html`, `js/**`, `css/**`, `tools/**`, `sw.js` at commit `9d4b641` (APP_VERSION `3.5.3`). Static review plus `eslint` (`no-undef`, `no-unused-vars`) and scripted cross-checks. No source file was modified.

Severity: **CRITICAL** = breaks play/data · **HIGH** = wrong behaviour likely in normal play · **MEDIUM** = edge case or rule violation with visible effect · **LOW** = hygiene / minor cost · **INFO** = verified clean or by design.

## 1. Architecture & Dependency Integrity

- **[INFO]** `js/game.js:1-20` — Import graph is acyclic: only `game.js` imports the mixins; no mixin imports `game.js` or another mixin; leaf modules (`constants`, `math`, `hazards`, `textures`, `audio`, `vfx`, `autopilot`, `hangar`, `rocketmodel`, `titleview`) import no mixin. No fix needed.
- **[INFO]** `sw.js:10,35,50,101` — `no-undef` hits on `importScripts`, `Request`, `Response` are service-worker globals (lint config artefact, not bugs). Fix: lint `sw.js` with `env: serviceworker`.
- **[LOW]** `js/autopilot.js:411` — `GG` assigned, never used. Fix: delete the binding.
- **[LOW]** `js/autopilot.js:575` — `m` assigned, never used in `steer()`. Fix: drop `m = g.missile` from the destructure.
- **[LOW]** `js/pwa.js:12` — `nkConfirm` reported unused because it is exported only as a global for modules. Fix: add `/* exported nkConfirm */` (or assign `window.nkConfirm = nkConfirm`).
- **[LOW]** `js/pwa.js:98,108`, `js/share.js:57,66,96,97`, `sw.js:58` — unused `catch (e)` / callback params. Fix: use optional catch binding `catch {}` / `_`.
- **[LOW]** `js/combat.js:193` — `getElementById('tbtn-flip')` targets a removed element (dead no-op). Fix: delete the lookup.
- **[LOW]** `js/level.js:132` — `updateAmbientMotes()` has no caller (dead code, also reads `performance.now()`). Fix: delete or wire into the render path.
- **[LOW]** `index.html` (50 `style="…"` attributes, e.g. `:232`, `:254`, `:389`) — `CLAUDE.md` says “no inline CSS”. Fix: move to classes in `css/overlays.css` / `css/hud.css`.
- **[INFO]** `index.html` IDs `ap-*`, `btn-share`, `pause-info`, `radar-status`, `tier3-ui`, `nk-share-title` are unreferenced by id in JS/CSS by design (bound via `data-ap` / `data-pwa-share` / `aria-labelledby`). `nk-reset`, `nk-relaunch` are created at runtime. No missing or duplicate IDs.

## 2. Runtime & Simulation Bugs

- **[HIGH]** `css/hud.css:504` vs `css/overlays.css:6` — `#map-overlay` (z 55) sits above `.modal-backdrop` (z 20). `visibilitychange` / `blur` / `popstate` (`js/input.js:293,301,886`) call `setPaused(true)` while the full map is open → pause menu renders hidden under the map with the simulation paused. Fix: call `closeFullMap()` in `setPaused(true)` (`js/game.js` `setPaused`).
- **[MEDIUM]** `index.html:232` — `#ap-debug` (z 60) overlays `#map-overlay` (z 55) and the bottom-left gauge cluster when Autopilot Debug is on. Fix: give `#ap-debug` z-index < 55 and anchor it top-centre or behind a toggle.
- **[MEDIUM]** `js/flight.js:968` / `js/hud.js:757` — `m.skidAt` is never reset; `gameClock` restarts at 0 each sector (`js/level.js:207`), so `gameClock - skidAt` is negative in the next sector and an engine-out shows “DEAD STICK — SKIDDING” while airborne. Fix: set `m.skidAt = -9` at launch (`js/combat.js:296`, next to `m.fuelOut = -1`) and test `>= 0 && < 0.15`.
- **[MEDIUM]** `js/autopilot.js:1040,1117` — approach fallbacks read `this._S.dist` after `pathGoal()`; `pathGoal()` returns `-1` before allocating `_S` when `xgrid` is null or `start < 0`, so a first-ever search failing early dereferences `null`. Fix: `if (!this._S) { …end/abort… }` before reading `dist`.
- **[MEDIUM]** `js/combat.js:593-611`, `js/input.js:585-597` — `toggleTargetLock()` (and `throwDecoy`, `pressHover`, `pressAuto`) mutate simulation state from DOM events between fixed steps; replays of the same seed diverge with input timing. Fix: queue input commands and apply them at the start of `stepSimulation()`.
- **[LOW]** `js/autopilot.js:745,746,633,508` — `boxWait`, `dockHold`, `boxTried`, `gate` objects/Sets are allocated inside `steer()` / `gateControl()` (event-rate, but violates the “step path allocates nothing” rule). Fix: preallocate structs in the constructor and reset fields.
- **[LOW]** `js/game.js:417` — `stepLidar(dt)` gets the real `dt` while the world uses `effectiveDt` (0.25× in KILLCAM), so thermal/map cadence runs 4× faster than the slowed world during the kill cam. Fix: pass `effectiveDt` if lidar should follow world time (behaviour choice; document either way).
- **[LOW]** `js/flight.js:446`, `js/combat.js:457,515` — `m.pos.clone()` / `b.pos.clone()` inside the step path (detonation, chain blasts). Fix: copy into a pooled `Vector3` (e.g. `_blast`) or store scalars in the pending-blast record.
- **[INFO]** Division guards verified: `js/enemies.js` sentry velocity (`dt > 0`), `js/autopilot.js` `updateTracks` (`dt > 0`), `js/hud.js` lead pip `tof = dist / (GUN_SPEED + speed)`, `js/lidar.js` `keep = rays / simRays` (`simRays ≥ 80`), `js/hud.js` `fullMapResize` (`w,h ≥ 1`), `js/flight.js` skid friction (`Math.max(1, …)`).
- **[INFO]** Sector-transition resets verified: `lastImpact`, `waypoint`, cadence timers (`js/level.js:236-240`), `fc`/`recon`/`trace`/`cover` state (`engage()`), `deadT`/`fuelOut` (`js/combat.js:296`), FOV/shake (`resetCamFov` in `startSector`), `gameClock` (`js/level.js:207`).

## 3. Determinism & Fixed-Timestep Audit

- **[MEDIUM]** `js/enemies.js:169-180` — `hostileAim()` uses `Math.random()` to decide hit vs near-miss; a hit ends the rocket (`js/game.js:319-321`), so seeded sectors are not reproducible run-to-run (identical across refresh rates). Fix: seeded simulation RNG (`mulberry32(sectorSeed)`) owned by the game, used by all sim code.
- **[MEDIUM]** `js/lidar.js:964-971` — lidar ray directions use `Math.random()` inside `stepLidar()`; explore map and autopilot decisions differ run-to-run. Fix: same seeded sim RNG.
- **[LOW]** `js/combat.js:35,45,457,508,525,528`, `js/flight.js:96,589,990,1053-1054`, `js/enemies.js:346-347` — remaining sim-path `Math.random()` (gun spread/recoil, chain delay, shove, ECM jitter, land roll, scrape roll, ECM sparks). Fix: seeded sim RNG; keep `Math.random()` for visual-only calls.
- **[LOW]** `js/combat.js:407-...` → `js/vfx.js:209-239` — `triggerBlast()` (sim) spawns VFX that consume the global `Math.random()` stream, shifting any future seeded use. Fix: give `VFXSystem` its own RNG.
- **[LOW]** `js/flight.js:1269` — `setThrottle()` (called from `updateMissile` at boost depletion) reads `performance.now()`; only gates a feed message, no state. Fix: use `gameClock`.
- **[LOW]** `js/level.js:1269` — pickup `phase` from `Math.random()` at generation (visual bob only, `js/progress.js:132`). Fix: derive from the seeded level `rng`.
- **[INFO]** Fixed in v3.3.0 and verified: lidar frame-rate guard no longer changes `simRays` (`js/lidar.js:38-43`); per-sector cadence timer reset (`js/level.js:240`). 60 Hz vs 120 Hz traces identical on sectors 12 and 30 (godMode/infFuel autopilot runs, seeded harness RNG).
- **[INFO]** `performance.now()` / `Date.now()` elsewhere are render/UI only: `js/flight.js:1134,1165,1178,1248`, `js/hud.js:276,285,496,538,558`, `js/lidar.js:508,1114`, `js/input.js`, `js/hangar.js`.

## 4. Performance & Memory

- **[MEDIUM]** `js/hud.js:38` — `const dirs = {…}` object literal rebuilt every frame in `renderHUDCanvas()`. Fix: hoist to a module constant.
- **[MEDIUM]** `js/hud.js:102,103,131,187` — `col`, `mark`, `drawBrackets`, `renderLOSBracket` closures created every frame. Fix: convert to `hudMethods` methods taking `ctx`.
- **[LOW]** `js/hud.js:382,384` and `js/lidar.js:539,544` — radar `fa`/`toRX`/`toRZ` and route `toX`/`toZ` closures + `for…of` over `xroute` per radar frame (~30 Hz). Fix: inline arithmetic, indexed loops.
- **[LOW]** `js/flight.js:60,131,801` — `push`, `wash`, `stop` closures allocated every step in `applyRocketFX` / `applyHoverFX` / lift handling. Fix: module-level helpers with explicit args.
- **[LOW]** `js/enemies.js:393` — `raiseAlert` closure per step; `js/lidar.js:1063,1070` — `see`/`mark` closures every thermal tick (20 Hz). Fix: methods / preallocated helpers.
- **[LOW]** `js/combat.js:37` — `bullets.find(x => !x.active)` closure per round (8 Hz). Fix: indexed scan.
- **[LOW]** `js/game.js:553` — `requestAnimationFrame((t) => this.loop(t))` allocates a closure per frame. Fix: bind once (`this._loopFn = this.loop.bind(this)`).
- **[LOW]** `js/flight.js:473,571,815-936`, `js/combat.js:428-482`, `js/enemies.js:230-355`, `js/lidar.js:1074-1106` — `for…of` over entity arrays in step code (CLAUDE rule: indexed loops in the step path). Fix: indexed `for` loops.
- **[INFO]** Three.js lifecycle verified: level rebuild disposes geometries and non-shared materials (`js/level.js:192-204`; no per-level textures exist); decoys disposed (`js/enemies.js:220-221`); `RocketModel.buildAssembly` disposes before rebuild; `Hangar.close()` / `TitleView.dispose()` free geometry, materials and renderer; hangar `resize`/`keydown` listeners balanced (`js/hangar.js:120-131`). `js/input.js` binds 138 listeners once at startup (no re-binding).

## 5. PWA, Assets & Release Hygiene

- **[INFO]** `js/boot/files.js` — all 43 listed files exist; every served app file is listed (`sw.js`, `LICENSE`, `.nojekyll`, `.claude/` correctly excluded). `js/boot/sizes.js` byte sizes match disk for all entries.
- **[INFO]** `js/boot/version.js:1` — `APP_VERSION = '3.5.3'` matches the deployed site; `sw.js:7-9` derives the cache name from `?v=` so each release isolates its cache.
- **[INFO]** `tools/check-deps.mjs` — `three 0.187.0`, `qrcode-generator 2.0.4` current; import map and `vendor/` folders consistent.
- **[MEDIUM]** `css/overlays.css:184` — `#nk-strip` (update/offline progress, z 99998) is pinned bottom-centre over `#fire-btn` (`css/mobile.css:77-79`) and the event feed. Fix: offset `#nk-strip` to `bottom: calc(var(--safe-b) + 56px)` while `#hud-layer` is visible, or move it to the top edge.
- **[LOW]** `css/hud.css:291-321` vs `css/mobile.css:41-48` — `#radar-container` base rule sets `pointer-events: none`, overridden to `auto` only in `mobile.css`; removing `mobile.css` silently disables the long-press map. Fix: set `pointer-events: auto` in the base rule.
- **[LOW]** `css/hud.css:179-188` vs `css/mobile.css:19-24` — `#hud-bottom-left` positioning is defined twice with conflicting `left/transform`; the base values are dead. Fix: keep one definition.
- **[LOW]** `CLAUDE.md` — layout section omits `js/share.js` behaviour change (`seedUrl`, `data-pwa-share="seed"`) and the `nikita.autoPrefs` key; mixin leaf list omits `titleview`. Fix: update the working notes.
