/* Game constants: grid, physics, balance numbers, cell types, speed modes and storage keys. No dependencies. */

export const GRID_SIZE = 128;             // the largest sector: every grid array is this size. A sector uses a centred window of SECTOR_SIZES (64 to 128) inside it, the rest stays solid
export const SECTOR_SIZES = [64, 80, 96, 112, 128];
/* Sector size by level: 64 for levels 1-20, then 80 / 96 / 112 for each further 20 levels, 128 from level 81 */
export const sectorSizeFor = (level) => SECTOR_SIZES[Math.max(0, Math.min(SECTOR_SIZES.length - 1, Math.floor((level - 1) / 20)))];
/* Fuel recharge docks hidden in side alcoves: none on the smallest map, two on the largest, one in between */
export const dockCountFor = (size) => (size <= 64 ? 0 : (size >= 128 ? 2 : 1));
/* Daily challenge: seed 'D' + UTC YYYYMMDD on level 10, always a 96 x 96 sector (any seed of that form on level 10 is the daily layout) */
export const DAILY_LEVEL = 10;
export const DAILY_SIZE = 96;
export const isDailySeed = (s) => /^D\d{8}$/.test(String(s || ''));
/* Sector seeds (typed, shared links, saves): uppercase A-Z / 0-9, at most 10 characters */
export const sanitizeSeed = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
/* Dead-stick glide with an empty tank (flight.js): airspeed from pitch and drag, wing lift above the stall speed */
export const GLIDE = Object.freeze({
  stall: 10,          // m/s: below this the wings stop holding the rocket up
  sink: 1.1,          // m/s sink in a clean glide (above stall)
  sinkStall: 7,       // m/s sink once fully stalled
  gravity: 9.8,       // nose down trades height for airspeed, nose up the reverse
  drag: 0.0035,       // per (m/s)^2 of airspeed
  drag0: 0.45,        // m/s^2 of constant bleed
  skid: 6,            // m/s^2 of belly-slide friction on the floor
  deadSpeed: 1.5,     // m/s: slower than this with no fuel counts as stopped...
  deadTime: 2         // ...and after this long stopped the warhead self-destructs
});
/* Camera field of view: base, plus up to FOV_STRETCH with speed and overdrive (render only) */
export const FOV_BASE = 68;
export const FOV_STRETCH = 10;
/* Seeker: LOCK TGT (and the gun while firing) snaps onto the most threatening contact inside this boresight cone first */
export const BORESIGHT_SNAP_DEG = 8;
/* Hover yaw: turn authority (x the normal agility; was 0.6), how fast the spin builds while steering, and how firmly it settles when the
   stick centres (higher = less overshoot). Used by the player and the autopilot alike. */
export const HOVER_TURN = Object.freeze({ mult: 0.92, resp: 9.0, coast: 5.0 });
export const DOCK_RADIUS = 2.4;               // charging radius around a dock pad (metres, horizontal)
export const DOCK_MAX_SPEED = 3.5;            // the rocket must be slower than this to charge
export const DOCK_RATE = 16;                  // fuel % per second while charging
export const CELL_SIZE = 4.0;
export const WALL_H = 7.2;
export const FIXED_DT = 1 / 60;
export const MAX_STEPS_PER_FRAME = 8;   // simulation steps allowed in one rendered frame (guards against a catch-up spiral)
export const SUBSTEPS = 4;
export const MISSILE_RADIUS = 0.42;
export const MAX_SALVO = 40;          // rockets issued at the start of a fresh sector
export const MAX_ROCKETS = 100;       // hard cap on rockets the player can hold (rewards stop here)
// Rocket rewards (balanced: rockets stay scarce). each = per kill / shutdown, all = bonus for wiping a category.
// Per-kill rocket payouts are retired (balance v2.3): rockets come from point packages, supply caches and medals.
export const REWARDS = {
  target: { each: 0, all: 0, label: 'PRIMARY TARGET',  allLabel: 'ALL PRIMARY TARGETS DESTROYED' },
  sentry: { each: 0, all: 0, label: 'SENTRY',          allLabel: 'ALL SENTRIES NEUTRALIZED' },
  laser:  { each: 0, all: 0, label: 'LASER GRID OFF',  allLabel: 'ALL LASER GRIDS OFFLINE' },
  turret: { each: 0, all: 0, label: 'CIWS TURRET',     allLabel: 'ALL CIWS TURRETS DESTROYED' },
  barrel: { each: 0, all: 0, label: 'FUEL BARREL',     allLabel: 'ALL FUEL BARRELS DETONATED' },
  grate:  { each: 0, all: 0, label: 'VENT GRATE',      allLabel: 'ALL VENT GRATES BREACHED' }
};
export const REWARD_BONUS = { directHit: 0, combo3: 0, combo5: 0, stealth: 0, rank: { PANTHER: 0, DOBERMAN: 0, HOUND: 0, FOXHOUND: 0 } };
export const REWARD_CAP_BASE = 12;            // rewards per sector are capped at BASE + PER_TIER * tier
export const REWARD_CAP_PER_TIER = 2;
export const CARRY_CAP = 20;                  // unspent rockets above the standard salvo that carry into the next sector
export const CACHE_ROCKETS = 5;               // supply cache found in a secret chamber (outside the sector cap)
// Hearing: sentries hear the rocket within a radius that grows with throttle
export const HEAR_MIN = 6;                    // radius at minimum speed
export const HEAR_RANGE = 40;                 // added at full throttle (curve: throttle^1.5)
export const HEAR_WALL_DAMP = 0.65;
export const LAUNCH_DROP_TIME = 0.3;          // seconds the rocket falls with cold thrusters after launch
export const LAUNCH_DROP_SPEED = 3.0;         // launch momentum before ignition
export const LAUNCH_GRAVITY = 9.0;
export const FLIP_TIME = 0.5;                 // flip-and-burn: seconds for the 180 degree backflip (thrusters cut)
export const BURN_TIME = 1.2;                 // after the flip the engine burns hard to reverse course
export const AIM_YAW_RATE = 1.1;              // rad/s of launch-angle adjustment at full stick
export const AIM_PITCH_RATE = 0.9;
export const AIM_PITCH_LIMIT = 1.2;           // about 69 degrees up or down
// Points. Kills score base points times a speed multiplier (slow impact x0.75 ... full speed x2).
// Every 100 points pays out a package of 10 rockets.
export const POINTS = {
  target: { each: 150, all: 150 },
  sentry: { each: 40,  all: 80 },
  laser:  { each: 35,  all: 80 },
  turret: { each: 60,  all: 100 },
  barrel: { each: 5,   all: 20 },
  grate:  { each: 10,  all: 20 }
};
export const POINTS_BONUS = { floor: 30, directHit: 50, combo3: 40, combo5: 120, stealth: 150, wall: 25, pickup: 20, medal: 60,
                       rank: { PANTHER: 0, DOBERMAN: 40, HOUND: 80, FOXHOUND: 160 } };
export const MULT_SLOW = 0.75;
export const MULT_FAST = 2.0;
export const POINTS_PER_PACKAGE = 250;
export const PACKAGE_ROCKETS = 5;
// ---- LIDAR VIEW ----
export const LIDAR_CAP = 100000;              // max dots kept / drawn per sector
export const VOX = 0.8;                       // memory resolution: one dot per 0.8-unit cube of surface
export const VOX_N = Math.ceil((GRID_SIZE * CELL_SIZE) / VOX);   // voxels across the facility (x and z)
export const MAX_FLOORS = 1;                  // single-floor sectors only (v3.0)
export const VOX_Y = Math.ceil(WALL_H * MAX_FLOORS / VOX);
export const VOX_HALF = GRID_SIZE * CELL_SIZE * 0.5;
export const LIDAR_KEY_PREFIX = 'O';          // 'O' = v3.0.1 map format (128 grid, single floor, wide edge ids): older saved maps are ignored
export const FLOOR_SEG = GRID_SIZE * GRID_SIZE * 16;   // edge ids: cell * 16 + piece, floor f adds f * FLOOR_SEG (2^18 for the 128 grid; must stay below SHAFT_SEG_BASE)
export const FEAT_BASE = 1 << 25;             // edge ids at or above this are ramp outlines (8 per ramp)
export const RAMP_LEN = 6;
export const RIM_BASE = 1 << 26;              // edge ids at or above this: rims of floor openings (holes, atriums, lifts)
export const LIFT_BASE = 1 << 27;             // edge ids at or above this: lift shaft corner beams
export const LIFT_SPEED = 6.0;                // how fast a lift carries the rocket (units/s)                    // ramp length in cells (gentle: ~17 degrees)
// ---- LANDING ----
export const LAND_SPEED = 9.0;                // (minimum lever speed 7.5 + 1.5) at or below this speed a gentle touch on flat floor lands the rocket
export const LAND_SINK = 4.0;                 // falling faster than this onto the floor detonates
export const LAND_PITCH = 0.45;               // nose more than ~26 degrees down onto the floor detonates
export const LAND_TAKEOFF = 0.14;             // raise the lever past this to lift off again
export const TAKEOFF_SPOOL = 0.45;            // seconds the engine spools up on the ground before the rocket rises
export const TAKEOFF_RISE = 0.85;             // seconds to climb off the floor and pitch up
export const TAKEOFF_HEIGHT = 1.7;            // hover height reached before pulling away
export const LAND_ARM_TIME = 24;              // an armed landing request lapses after this many seconds
export const PROBE_RANGE = 12;               // collision markers read walls, floor and roof out to this distance
export const FUZE_RANGE = 5.0;                // proximity fuze: the warhead goes off this close (centre to centre) to a primary target with a clear line
export const HOVER_SPEED_MAX = 4.0;           // hover mode: the lever runs 0 to 4 m/s
export const HOVER_CLIMB = 2.6;               // hover mode: climb / descent speed at full stick
export const LAND_LEAN = 0.34;                // a landed rocket settles leaning onto one fin (~7 deg camera tilt)
// ---- ROCKET GUN ----
export const GUN_CAP_MIN = 50;                // rounds carried with no upgrade
export const GUN_CAP_MAX = 200;               // fully upgraded (20 steps of 7.5)
export const GUN_STEPS = 20;
export const GUN_RATE = 9;                    // rounds per second while held
export const GUN_SPEED = 120;                 // bullet speed (plus the rocket's own speed)
export const GUN_LIFE = 0.55;                 // seconds before a bullet fades (~70 units)
export const GUN_POOL = 48;
export const GUN_PICKUP = 30;                 // rounds in an ammo crate
export const GUN_NOISE = 16;                  // gunfire is heard at least this far
export const GUN_HITS = { sentry: 3, turret: 6, grate: 2, box: 2 };   // bullets needed; barrels go up in one
export const SWITCH_CONE_MULT = 3;            // laser control boxes can be locked within 3x the seeker cone...
export const SWITCH_CONE_MAX = 55;            // ...up to 55 degrees off the nose
export const SHAFT_REVEAL_R = 10;             // shaft interiors are outlined only within this distance of the rocket
export const SHAFT_SEG_BASE = 1 << 24;        // edge ids at or above this are shaft outlines (cyan)
export const SENTRY_VISION = 14;             // how far sentries can see the rocket (was 22.5)
export const HOSTILE_ACCURACY = 0.5;         // fraction of hostile shots (sentries + CIWS) aimed true; the rest are deliberate near-misses
export const DECOY_RADIUS = 34;               // how far a decoy's noise carries
export const DECOY_LIFE = 7;                  // seconds a decoy keeps making noise
export const DECOYS_PER_SECTOR = 2;
export const MODIFIER_INFO = {
  'BLACKOUT':       'SENSOR INTERFERENCE — LIDAR RANGE -40%',
  'LOW FUEL':       'FUEL BURNS 60% FASTER',
  'KEEN EARS':      'SENTRIES HEAR 50% FARTHER',
  'HEAVY SECURITY': '50% MORE SENTRIES'
};
export const MODIFIER_CAP_BONUS = 4;          // hazard pay: extra reward cap in a modified sector           // radius multiplier per wall-cell of thickness between sentry and rocket
export const MAX_LEVELS = 100;
export const LEVELS_PER_TIER = 5;
export const MAX_TIERS = MAX_LEVELS / LEVELS_PER_TIER;
export const MAX_TETHER_PTS = 140;
export const SEEKER_CONE_DEG = 15;
export const SEEKER_CONE_COS = Math.cos((SEEKER_CONE_DEG * Math.PI) / 180);
export const MAX_LOCK_RANGE = 68.0;

export const CELL_WALL = 1;
export const CELL_FLOOR = 0;
export const CELL_RUNWAY = 2;
export const CELL_CRACKED = 3;   // destroyable wall: solid until a blast shatters it
export const CELL_SHAFT_LOW = 4;   // 4 / 5 / 6 = a shaft through the wall whose opening is the bottom / middle / top third
export const CELL_SHAFT_HIGH = 6;
export const CELL_RAMP = 7;      // a sloped ramp on the lower floor, rising one floor over RAMP_LEN cells
export const CELL_VOID = 8;      // no floor slab: the space above a ramp on the floor above
export const isWalkable = (v) => v === CELL_FLOOR || v === CELL_RUNWAY;
export const isShaft = (v) => v >= CELL_SHAFT_LOW && v <= CELL_SHAFT_HIGH;
export const isWallLike = (v) => v === CELL_WALL || v === CELL_CRACKED || isShaft(v);

export const SPEED_MIN = 7.5;    // throttle lever fully down
export const SPEED_MAX = 30.0;   // absolute ceiling the max-speed upgrade can reach
export const SPEED_START_CAP = 20.0;  // max speed before any upgrade (the lever's top end)
export const SPEED_STEP = 0.5;
export const CRUISE_THROTTLE = 0.378;
export const UPG_MAX_LEVEL = 10;
export const SAVE_KEY = 'nikita-save-v1';
export const LOG_LINES = 250;         // telemetry log: the ring buffer holds this many lines (oldest overwritten)
export const LOG_EVERY_STEPS = 30;    // telemetry log: one sample every 30 fixed steps (0.5 s) during autopilot flight
/* Autopilot settings (the Autopilot Settings menu). Weights 0..2: 1.0 keeps a task at its default place in the ladder, 0 switches it off.
   The defaults are the autopilot as it always behaved. Corrupt saved values are clamped back into these ranges on load. */
export const AUTO_PREFS_KEY = 'nikita.autoPrefs';
export const AUTO_PREF_DEFS = Object.freeze({
  wExplore:  { min: 0, max: 2, step: 0.1, def: 1 },
  wLaser:    { min: 0, max: 2, step: 0.1, def: 1 },
  wEngage:   { min: 0, max: 2, step: 0.1, def: 1 },
  wBarrel:   { min: 0, max: 2, step: 0.1, def: 1 },
  wPickup:   { min: 0, max: 2, step: 0.1, def: 1 },
  wBreach:   { min: 0, max: 2, step: 0.1, def: 1 },
  wHunt:     { min: 0, max: 2, step: 0.1, def: 1 },
  deferHunt:     { def: true },     // hold the primary objective while reachable laser boxes, turrets / sentries or barrels remain
  opportunistic: { def: false },    // clear secondary targets close to the exploration route
  autoRefuel:    { def: true },     // visit recharge docks when fuel is low
  refuelPct:   { min: 15, max: 60, step: 1, def: 15 },    // fuel % under which a seen dock is visited (on top of the range-based reserve)
  speedCapPct: { min: 50, max: 100, step: 5, def: 100 },  // autonomous flight never commands more than this share of the top speed
  reconOnHit:  { def: true },       // fired on by a unit it is not engaging: fly to the shooter's position and sweep for it
  reconSec:    { min: 2, max: 10, step: 1, def: 4 },      // seconds of 360 sweep at the shooter's position before giving up
  traceLaser:  { def: true },       // a laser barrier seen without its switch box: follow it to the nearest end to find the box
  coverPeek:   { def: true },       // sustained fire from the unit being engaged: duck behind the nearest corner for ~1.2 s
  saveAmmo:    { def: true },       // keep the last 10 rounds for defense units and laser boxes (no barrel clearing)
  resupplyOnEmpty: { def: true }    // magazine empty: fetch a seen ammo crate first when fuel and distance allow, else run the primary target down at full speed
});
export const AUTO_PRESETS = Object.freeze({
  BALANCED: {},
  CLEAR_ALL: { wLaser: 1.4, wEngage: 1.6, wBarrel: 1.4, wPickup: 1.2, wBreach: 1.2, wHunt: 0.4, opportunistic: true, refuelPct: 25 },
  SPEEDRUN: { wLaser: 0.5, wEngage: 0.3, wBarrel: 0, wPickup: 0.5, wBreach: 0, wHunt: 2, deferHunt: false },
  STEALTH: { wExplore: 2, wEngage: 0.2, wBarrel: 0, wBreach: 0, wHunt: 0.6, deferHunt: false, refuelPct: 30, speedCapPct: 60 }
});

export const AUTO_MEM_KEY = 'nikita.autoMem';   // the autopilot's explored-map memory per sector (older format)
export const XMAP_KEY = 'nikita.xmap';          // the plotted explore map per sector
// Explore map values: one cell per map tile, per floor, plotted only from what the lidar has actually revealed
/* Explore-map tile colours, indexed by XV value (radar and full-screen map). */
export const XMAP_COLORS = Object.freeze(['', '#5a6b63', '#7fe8ff', '#33c7e0', '#1f8fa8', '#14482f', '#3fd18a', '#c9a6ff', '#ff3344', '#ffdd55', '#ffaa00']);

export const XV = { UNK: 0, SOLID: 1, SH_TOP: 2, SH_MID: 3, SH_BOT: 4, OPEN: 5, RAMP: 6, HOLE: 7, HAZ: 8, ROUTE: 9, CRACK: 10 };

export const SPEED_MODES = {
  1: { name: '[1] CRAWL',     speed: 7.5,  fov: 62, turnMult: 1.38, fuelRate: 0.58, detectMult: 0.65, exhaustColor: 0xffaa33, exhaustScale: 0.22, exhaustCadence: 0.055, plumeXZ: 0.68, plumeY: 0.58, inertia: 13.5, rollMult: 0.42, badgeClass: 'tier-1' },
  2: { name: '[2] CRUISE',    speed: 16.0, fov: 75, turnMult: 1.00, fuelRate: 1.00, detectMult: 1.00, exhaustColor: 0xff6611, exhaustScale: 0.36, exhaustCadence: 0.028, plumeXZ: 0.95, plumeY: 1.05, inertia: 9.2, rollMult: 0.42, badgeClass: 'tier-2' },
  3: { name: '[3] OVERDRIVE', speed: 30.0, fov: 92, turnMult: 0.64, fuelRate: 1.72, detectMult: 1.15, exhaustColor: 0x33eeff, exhaustScale: 0.56, exhaustCadence: 0.014, plumeXZ: 1.38, plumeY: 1.95, inertia: 5.5, rollMult: 0.58, badgeClass: 'tier-3' }
};

/* Autopilot tuning (js/autopilot.js). Times are seconds of game time, distances metres, gains are stick units per radian / metre.
   Change a number here and nowhere else. */
export const AUTOPILOT_TUNING = Object.freeze({
  // --- cadence
  decideEvery: 1,            // mission decision (explore / pickup / engage / hunt)
  replanEvery: 1.5,          // is the current route still valid
  hazardEvery: 2,            // hazard layers (turbines, bulkheads, laser grids, turret cover)
  fanEvery: 0.1,             // forward clearance fan
  // --- timers and give-ups
  stuckAfter: 1.2, stuckMinMove: 0.8,         // less than 0.8 m of progress (any direction) in 1.2 s = stuck; a turn of stuckTurn rad also counts as progress
  stuckTurn: 1.0, stuckBlockFor: 20,          // heading change that is not "stuck"; how long the blocked tile ahead is kept out of routes
  stuckNudgeFor: 0.5, stuckNudgeYaw: 0.6, stuckNudgeClimb: 0.5, stuckNudgeSpeed: 1.2,   // clearance nudge after a stall: yaw / climb added toward the open side, minimum speed
  scanMax: 10, boxWaitMax: 8, spotMax: 12,    // 360 scan, shooting a switch box, fighting a turret from its spot
  engageMax: 25,                              // longest a turret engagement is kept as the mission
  gateMax: 25, gateBlockFor: 30,              // a laser gate that will not open: give up, avoid that grid for a while
  gateWaitMax: 6,                             // s waiting at a gate's stand-off line with no safe gap (or not lined up): drop the gate at once, an alternate route or the next task takes over
  turretIgnoreFor: 60,                        // a turret that could not be killed is ignored for this long
  // --- guidance (heading and altitude PD, look-ahead pursuit)
  yawGain: 2.4, yawDamp: 0.35,                // yaw stick = gain * heading error - damp * yaw rate
  climbGain: 1.4, climbDamp: 0.25,            // climb stick = gain * altitude error - damp * vertical speed
  lookBase: 2, lookPerSpeed: 0.6, lookMin: 2.5, lookMax: 9,   // look-ahead distance = clamp(base + perSpeed * speed)
  oppMaxCost: 14,                               // opportunistic clearing: a secondary target is taken on the way only if its route costs at most this (tiles)
  tierSpread: 6,                                // priority score of a task = its default rank (7 explore .. 1 hunt) + spread * (weight - 1)
  reconTravelMax: 15, reconMaxCost: 120, reconNear: 1,   // recon: give up the flight after 15 s or 120 route tiles; stop within 1 tile of the shooter
  traceProbe: 1.5, traceProbeSpeed: 4.5,      // laser trace: with no mapped route toward a barrier end, face the end and fly at it (m/s, still limited by the clearance ahead) for this long so the lidar maps the way, instead of spinning on the spot
  spotAlignRad: 0.21, spotBlockedAfter: 0.6,  // at a firing spot a blocked line only counts once the nose has been within 12 degrees of the target for 0.6 s...
  spotRetryMax: 3, boxRetryReach: 22,         // ...with no round fired and no clear line: that spot is dropped and another is planned (up to 3 times; a new box spot lies within 22 m)
  boxPriorityRange: 16, boxRangeMargin: 2,    // laser switch: inside this range of its box (or while waiting at the box) no other contact may steer the nose; firing spots lie at least this far inside the gun's range
  traceMaxCost: 220, traceOff: 3,      // laser trace: route cost cap, sweep at each end (s), stand-off from the beam line (m)
  coverTime: 1.2, coverMax: 3.5, coverCool: 4, coverHits: 3, coverWindow: 2.5, coverRadius: 3,   // cover peek: hold once out of sight, longest duck, cooldown, rounds in the window that trigger it, search radius (tiles)
  ammoReserve: 10,                              // smart ammo reserve: rounds kept for defense units and laser boxes
  wpRetry: 6,                                   // s before a custom map waypoint that had no route is tried again
  wpReach: 1.2, wpPassRange: 3, vertTol: 0.9, // waypoint reached / passed, height tolerance at a floor change
  roomMargin: 0.9,                            // keep this far from floor and ceiling
  // --- speed and walls
  brakeFrac: 0.5, brakeCap: 9,                // planning deceleration = min(cap, frac * measured braking)
  fanMargin: 1.8, crawlSpeed: 1.2,            // stop this far short of the free distance ahead; slowest crawl with a clear centre line
  turnSpeedFloor: 0.15,                       // speed factor never drops below this while turning
  wallMargin: 1.3, wallGain: 0.9,             // side wall closer than this pushes the yaw away
  wallSlowBase: 1.5, wallSlowGain: 5, wallSlowGap: 0.4,   // speed cap beside a wall = base + gain * (gap - slowGap)
  // --- command smoothing (per second)
  yawSlew: 5, climbSlew: 4, accelSlew: 9,
  // --- route search costs (tiles)
  costDiag: 1.414, costWall: 0.35, costHazard: 2.5, costSoft: 3, costGate: 12, costDanger: 6, costLink: 2.5,
  frontierBearing: 2.5, frontierDanger: 25, frontierSlack: 32,
  pickupMaxCost: 18,                          // a pickup is only fetched if its route costs at most this
  // --- energy reserve: below this cruise range, a seen repair kit becomes the priority
  energyReserveM: 120,                        // metres of range left at cruise speed
  energyPickupMaxCost: 90, energyRangeShare: 0.8, dockMargin: 1.8, dockHoldMax: 14,   // a low-fuel detour to a recharge dock may cost up to 90 tiles and never more than 70% of the range left
  // --- last gasp: nearly out of fuel with no repair kit in reach, the remaining burn is spent on a score (barrel, turret, sentry, cracked wall)
  lastGaspSec: 3.5,                           // burn time left (seconds) below which the last-gasp run starts
  lastGaspEvery: 0.25,                        // target re-pick cadence while it is active
  lastGaspTurnRate: 1.2, lastGaspSpeed: 10, lastGaspReachSpeed: 6,    // run speed (m/s) and the speed assumed when judging what is still reachable
  lastGaspPulse: FUZE_RANGE - 0.5,            // pulse (proximity detonation) range for barrels, turrets and sentries
  lastGaspPrimaryGap: 3,                      // never pick a target whose blast (radius + this) would reach a primary target: that ends the sector
  // --- faster on wide-open straights (the braking envelope and the clearance cap still apply on top)
  straightThrottle: 0.7,                      // top speed there, as a lever position (cruise is CRUISE_THROTTLE, 0.378)
  straightOpenMin: 12, straightOpenFull: 24,  // clear distance ahead (and to the next waypoint) where the extra speed starts / is full
  straightMaxErr: 0.12,                       // heading error (rad, ~7 deg) above which it stays at cruise
  straightStopMargin: 4,                      // stopping distance plus this must fit inside the clear distance
  // --- breaching cracked walls (blast only: the warhead goes off, which costs the rocket)
  breachMinRockets: 10,                       // only with at least this many rockets left (the hunt needs some)
  breachReachMargin: 1.0,                     // go off this far inside the blast's reach of the wall
  breachSpotMax: 8, breachMax: 40,            // give up after this long at the wall / on the whole breach
  // --- mission ladder (decide): emergency floors and per-tier search limits
  huntRocketFloor: 6, huntHullFloor: 30,      // at or below these, go straight for the primary targets
  laserMaxCost: 40,                           // tier 2: route cost to a laser switch firing spot
  turretRingMin: 9, turretRingMax: 15,        // tier 3: firing spots this far from a CIWS turret...
  sentryRingMin: 8, sentryRingMax: 16,        //         ...and from a sentry
  engageMaxCost: 30,
  barrelSafetyMargin: 2.5,                    // tier 4: fire control refuses a shot with the rocket nearer than blast + margin to any barrel of the chain
  barrelSpotMin: 12, barrelSpotPad: 4.5, barrelSpotMax: 28,   // tier 4 firing spots: at least max(12, blast + 4.5) m from the barrel (and 1 m outside fire control's refusal radius), at most 28 m
  barrelMaxCost: 30,
  thermalMargin: 1.5,                         // firing spots for sentries and barrels stay this far inside thermal range
  breachLure: 40, breachLureFor: 180,         // a wall blown open in the last 3 min pulls the explorer to the frontier behind it
  pulsePlaneBand: 1.6,                        // inside this distance of a 3-line grid's beam plane the gap height is always held
  pickupStuckMax: 2,                          // stuck this many times on the way to one pickup: give it up
  dashSpeed: 12, dashClear: 11, dashErr: 0.2, dashHoldErr: 0.35, dashAltTol: 0.35, dashHoldAlt: 0.7,   // shaft dash: at a tunnel's height with a clear run, hover goes off and the rocket flies on at this speed (m/s); it stays off past the exit until a turn, a stop or a height change is needed
  rampSlope: 0.3, rampPitchGain: 0.25, rampPitchMax: 0.5, rampSpeed: 12, rampCoast: 4,   // ramp climb (hover off): slope = rise / run of a ramp, pitch = atan(slope) + gain * height error (rad), run speed, metres past the ramp's end it may still brake over
  rampMinRise: 0.5, rampLevelOut: 0.25, rampErr: 0.3, rampHoldErr: 0.5,                 // hover goes off with this much height still to climb, comes back at the top below this height; heading error limits (rad)
  shaftLineUp: 4,                             // within this distance of a tunnel mouth, hold its height (and crawl until there)
  // --- zero-ammo fallback: RESUPPLY (fetch an ammo crate) or TERMINAL_IMPACT (full-speed run at a primary target)
  zeroAmmoRounds: 0,                          // at or below this many rounds the magazine counts as empty
  ammoFuelReserve: 15,                        // % fuel that must be left after the crate detour and the run to the target
  ammoFarFactor: 1.6, termNearFactor: 0.75,   // a crate up to 1.6 x the target's distance is still worth the detour; with one target left and it under 0.75 x the crate's distance, strike at once
  ammoDetourFactor: 1.25,                     // crate -> target leg: straight-line distance times this
  resupplyMaxCost: 140,                       // route cost (tiles) a crate may be away
  terminalYawDeg: 18, terminalAltTol: 3, terminalClear: 12, terminalBoostMin: 15,   // dash starts within 18 deg of the target, within 3 m of its height, with 12 m clear ahead (or the distance to it, less 5 m); overdrive speed with more than 15% boost
  // --- fire control
  aimYawGain: 4.6, aimYawDamp: 0.5, aimClimbGain: 2.2, aimSpeedCap: 2.8,   // steer onto the lead point (snappy, rate-damped so the nose settles) and slow down, but only once the contact is in clear sight and inside aimCapRange
  aimCapRange: 18,                            // aim override and the aimSpeedCap apply only with a clear line and inside this range (m; barrels keep their own fire range); before that the route's speed and heading stay
  engageYawGain: 4.5,                         // facing a contact from a firing spot / turning onto a laser switch box
  firstFireDeg: 13,                           // first contact: fire while the nose is closing on the aim point and within this many degrees...
  firstFireCenterDeg: 3,                      // ...until it has once been this close; from then on only the strict hit test fires
  hitFrac: 1.15,                              // fire when the predicted sideways miss is under this fraction of the hit radius
  lockFramesMin: 1, trackAlpha: 6,            // steps in view to confirm a track (1 = shoot on first contact); velocity smoothing rate
  giveUpAfter: 6, ignoreFor: 20,              // no kill in 6 s: ignore that contact for 20 s (the clock waits while the rocket is still closing the range or climbing, see giveUpClimbMiss)
  giveUpClimbMiss: 1.0, giveUpClimbSpeed: 0.2, // once rounds were fired, the give-up clock waits while the height miss is above this (m) and the rocket climbs / sinks faster than this (m/s)
  missionTargetBonus: 1000,                   // fire-control score added to the contact the mission is flying to (box, turret, sentry, barrel): it beats any other contact
  closeRate: 0.5,                             // m/s: an out-of-range contact counts as being closed on above this
  centerReleaseMult: 2,                       // the first-contact 'centred' latch is released again when the heading error passes firstFireCenterDeg times this
  boxClimbVert: 1.5,                          // laser box height window (m) while the rocket is climbing / sinking onto it
  reserveRounds: 4,                           // rounds kept for threats
  burstExtra: 2, burstPause: 0.15,            // rounds beyond the kill count per burst, pause between bursts
  fire: {                                     // per contact kind
    CIWS: { range: 30, hitR: 1.0, vert: 0.8 },
    SENTRY: { range: 28, hitR: 0.7, vert: 0.95 },
    'LASER BOX': { range: 36, hitR: 0.75, vert: 1.1 },
    BARREL: { range: 34, hitR: 0.6, vert: 0.8 }
  },
  // --- threats and evasion
  sentryThreatRange: 16,
  evadeBobAmp: 0.9, evadeBobAmpFiring: 0.35, evadeBobRate: 4.4,    // altitude bob (stick units, rad/s)
  evadeWeaveAmp: 0.55, evadeWeaveRate: 5.6,                        // heading weave
  evadeMinSpeed: 4.5                                               // never sit still under fire
});

/* Lidar map dot colour (r, g, b) by autopilot mission; anything not listed (manual flight, turret fights) uses EXPLORE. */
export const LIDAR_MODE_COLORS = Object.freeze({
  EXPLORE: [0.12, 1.0, 0.45],   // green
  WAYPOINT: [1.0, 0.33, 1.0],   // magenta: flying to the pilot's map waypoint
  PICKUP: [1.0, 0.52, 0.05],    // orange
  HUNT: [1.0, 0.1, 0.06]        // red
});

/* The flown rocket: the upgrade bay's model (js/rocketmodel.js, about 4.8 units long) at flight size (about 2.1 units). */
export const ROCKET_MODEL_SCALE = 0.44;
/* Third-person chase camera (visual only). */
export const CHASE_CAM = Object.freeze({
  dist: 3.1,      // behind the rocket
  up: 1.3,        // above it at full distance (about 23 degrees: the top of the airframe stays in view)
  min: 0.9,       // closest it pulls in before a wall
  look: 6,        // looks at this point ahead of the nose
  lag: 7,         // position smoothing (1/s)
  wallGap: 0.45   // stays this far short of a wall
});
