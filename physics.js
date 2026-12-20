// The Curling House v0.4.0 — deterministic pure simulation.
// No DOM, no canvas, no Math.random: the same shot always slides the
// same way, so pars/targets are solver-certified in tests and the
// browser only animates the precomputed trajectory.
//
// Sheet coordinates (metres-ish, compressed for play): hack at z=0,
// button (house centre) at z=TEE, x across the sheet. The player
// throws red-handled stones; preplaced opponent stones are yellow.
//
// Depth systems bind in play from M4: sweeping (tap S while sliding,
// stamina per end), frost patches (marked zones that bite) and stone
// weight (light/standard/heavy before each stone) interact — the last
// two ends cannot be taken without them (certified in tests/bot.js).

export const VERSION = '0.4.0';

export const TEE = 20;            // z of the button
export const HOUSE_R = 1.9;       // outer ring radius
export const STONE_R = 0.19;
export const SHEET_HALF = 2.6;    // |x| beyond this is out
export const HOG_Z = 13.6;        // must cross to stay in play
export const BACK_Z = TEE + 2.7;  // beyond this is out
export const FRICTION = 0.8;      // m/s^2 deceleration on clean ice
export const CURL_K = 0.085;      // lateral accel scale (see step)
export const RESTITUTION = 0.94;
export const DT = 1 / 60;

export const AIM_MIN = -16, AIM_MAX = 16;      // discrete aim steps
export const AIM_STEP_DEG = 0.32;              // degrees per step
export const POWER_MIN = 1, POWER_MAX = 32;    // discrete weight steps
export const DEFAULT_SHOT = { aim: 0, power: 12, spin: 1 }; // guard weight
export const STONES_PER_END = 3;

export function shotSpeed(power) { return 4.3 + power * 0.065; }
export function shotAngle(aim) { return aim * AIM_STEP_DEG * Math.PI / 180; }

// Stone-weight system: mass changes friction and collision transfer.
export const STONE_WEIGHTS = {
  light: { mass: 0.72, label: 'Light stone', note: 'floats, curls late, dies in the house' },
  standard: { mass: 1.0, label: 'Standard stone', note: 'the honest all-rounder' },
  heavy: { mass: 1.38, label: 'Heavy stone', note: 'runs long, drives through takeouts' },
};

// Sweeping system: each tap spends stamina and, for SWEEP_TIME
// seconds, cuts friction and curl — the stone runs farther, straighter.
export const SWEEP_STAMINA = 6;
export const SWEEP_TIME = 1.25;
export const SWEEP_FRICTION_MUL = 0.42;
export const SWEEP_CURL_MUL = 0.35;

// Frost patches: marked ice zones that bite — friction rises inside.
export const FROST_FRICTION_MUL = 1.75;

// --- Ends -------------------------------------------------------------
// opp: preplaced yellow stones {x, z}. target: player points to win
// the end. frost: marked patches that bite (visible in world). hint
// teaches at first contact — one system at a time, then combined.
export const LEVELS = [
  {
    name: 'First Ice', district: 'The Dawn Loch',
    target: 2,
    opp: [{ x: 0.85, z: TEE + 0.75 }],
    frost: [],
    hint: 'Weight is everything: ↑ adds weight, ←/→ aim, C flips the curl. Draw two reds inside the yellow.',
  },
  {
    name: 'The Guard', district: 'The Dawn Loch',
    target: 2,
    opp: [{ x: 0, z: 15.6 }, { x: -0.45, z: TEE + 0.35 }],
    frost: [{ x: 1.15, z: 17.6, r: 0.85 }],
    hint: 'A centre guard blocks the road and white frost bites on the right. Curl left of both — or take the guard out.',
  },
  {
    name: 'The Button', district: 'The Dawn Loch',
    target: 2,
    opp: [{ x: 0.12, z: TEE + 0.05 }, { x: -0.5, z: 16.2 }, { x: 0.95, z: TEE - 0.7 }],
    frost: [{ x: -1.2, z: 18.1, r: 0.8 }, { x: 1.25, z: 17.2, r: 0.75 }],
    hint: 'Yellow sits on the button behind a guard. Shift the shot stone, then draw the second counter.',
  },
  {
    name: 'Corner Guards', district: 'The Dawn Loch',
    target: 2,
    opp: [{ x: -1.05, z: 16.0 }, { x: 1.05, z: 16.0 }, { x: 0.35, z: TEE + 0.35 }],
    frost: [{ x: 0, z: 17.4, r: 0.7 }, { x: 0.65, z: 18.7, r: 0.8 }],
    hint: 'Corner guards watch the wings; frost guards the middle road. Draw true weight past the white — count two, chase three.',
  },
  {
    name: 'Frozen Fast', district: 'Pine Hollow',
    target: 2,
    opp: [{ x: 0.1, z: TEE - 0.35 }, { x: 0.1, z: TEE + 0.03 }, { x: -0.8, z: 15.9 }],
    frost: [{ x: 1.2, z: 17.8, r: 0.8 }],
    hint: 'Two yellows frozen nose-to-tail. Take the heavy stone (W) and strike the front stone square to drive the pair apart.',
  },
  {
    name: 'The Double', district: 'Pine Hollow',
    target: 3,
    opp: [{ x: -0.25, z: TEE - 0.5 }, { x: 0.35, z: TEE + 0.45 }, { x: 0, z: 15.7 }],
    frost: [{ x: -1.15, z: 17.5, r: 0.8 }, { x: 1.15, z: 18.3, r: 0.75 }],
    hint: 'Count three. A double takeout hides in the angle between the yellows — clear both, then draw the third.',
  },
  {
    name: 'The Split', district: 'Pine Hollow',
    target: 2,
    opp: [{ x: 0, z: 15.8 }, { x: -0.85, z: TEE + 0.3 }, { x: 0.85, z: TEE + 0.3 }],
    frost: [{ x: 0, z: 18.0, r: 0.75 }],
    hint: 'Counters split wide, frost on the centre road. Sweep (S) a draw through the white, or curl around it.',
  },
  {
    name: 'The Crowd', district: 'Pine Hollow',
    target: 3,
    opp: [{ x: -0.35, z: 15.9 }, { x: 0.05, z: TEE }, { x: 0.8, z: TEE + 0.6 }, { x: -0.85, z: TEE + 0.55 }],
    frost: [{ x: -1.2, z: 17.6, r: 0.8 }, { x: 1.25, z: 18.2, r: 0.75 }],
    hint: 'Count three in a crowded house. Clear the button stone first, then fill the space it leaves.',
  },
  {
    name: 'Lantern Light', district: 'Night Floodlit',
    target: 2,
    opp: [{ x: 0.7, z: 16.1 }, { x: -0.6, z: TEE + 0.5 }],
    frost: [{ x: 0.9, z: 18.4, r: 0.7 }],
    hint: 'First end under the floodlights. One guard, one counter — draw inside it twice and settle in.',
  },
  {
    name: 'The Wick', district: 'Night Floodlit',
    target: 2,
    opp: [{ x: -0.6, z: 18.4 }, { x: 0.35, z: TEE + 0.3 }, { x: -0.9, z: TEE + 0.8 }],
    frost: [{ x: -1.15, z: 16.9, r: 0.75 }],
    hint: 'A yellow stands short of the house, left of the road. Wick off it — or curl past and take the button.',
  },
  {
    // M4 system end: frost chokes the whole road — a plain stone dies
    // in the white. Sweeping twice per stone (the full stamina budget)
    // or the heavy stone carries through; restricted solver fails.
    name: 'The Frost Field', district: 'Night Floodlit',
    target: 2,
    opp: [{ x: -0.5, z: TEE - 0.4 }, { x: 0.55, z: TEE + 0.1 }],
    frost: [{ x: -1.6, z: 16.9, r: 1.0 }, { x: -0.8, z: 16.9, r: 1.0 }, { x: 0, z: 16.9, r: 1.0 }, { x: 0.8, z: 16.9, r: 1.0 }, { x: 1.6, z: 16.9, r: 1.0 }, { x: -1.6, z: 18.5, r: 1.0 }, { x: -0.8, z: 18.5, r: 1.0 }, { x: 0, z: 18.5, r: 1.0 }, { x: 0.8, z: 18.5, r: 1.0 }, { x: 1.6, z: 18.5, r: 1.0 }],
    hint: 'Frost chokes the whole road — a plain draw dies in the white. Sweep twice (S) as it crosses, or take the heavy stone.',
  },
  {
    // M4 system climax: frost band before wide counters — the light
    // stone, swept across the white, floats in and dies in the house
    // where standard dies short and heavy runs through.
    name: 'Last Stone', district: 'Night Floodlit',
    target: 3,
    opp: [{ x: 0.3, z: 15.8 }, { x: -0.9, z: TEE - 0.2 }, { x: 0.9, z: TEE - 0.2 }],
    frost: [{ x: -1.6, z: 17.2, r: 0.9 }, { x: -0.8, z: 17.2, r: 0.9 }, { x: 0, z: 17.2, r: 0.9 }, { x: 0.8, z: 17.2, r: 0.9 }, { x: 1.6, z: 17.2, r: 0.9 }, { x: -1.6, z: 18.6, r: 0.9 }, { x: -0.8, z: 18.6, r: 0.9 }, { x: 0, z: 18.6, r: 0.9 }, { x: 0.8, z: 18.6, r: 0.9 }, { x: 1.6, z: 18.6, r: 0.9 }],
    hint: 'Count three through the frost. The light stone (W) floats and dies in the house — sweep it across the white.',
  },
];

// --- State ------------------------------------------------------------
export function createEnd(levelIndex) {
  const level = LEVELS[levelIndex];
  return {
    levelIndex,
    stones: level.opp.map((s, i) => ({
      id: 'y' + i, team: 'yellow', x: s.x, z: s.z, mass: 1, out: false,
    })),
    thrown: 0,
    shot: { ...DEFAULT_SHOT },
    phase: 'aim', // aim | sliding | done
    paused: false,
    stamina: SWEEP_STAMINA,
    weight: 'standard',
  };
}

export function clampShot(shot) {
  return {
    aim: Math.max(AIM_MIN, Math.min(AIM_MAX, Math.round(shot.aim))),
    power: Math.max(POWER_MIN, Math.min(POWER_MAX, Math.round(shot.power))),
    spin: shot.spin < 0 ? -1 : 1,
  };
}

// Named, free denials — refusing a release never costs a stone.
export function releaseDenial(state) {
  if (state.paused) return 'Paused — the loch holds its breath. Press P to resume.';
  if (state.phase === 'sliding') return 'A stone is still running — let it settle.';
  if (state.phase === 'done' || state.thrown >= STONES_PER_END) {
    return 'The end is scored. Press R to throw it again.';
  }
  return null;
}

// Named, free sweep denials — a refused sweep spends no stamina.
// sweepingUntil is sim-time; now is the running stone's sim-time.
export function sweepDenial(state, now = 0, sweepingUntil = -Infinity) {
  if (state.paused) return 'Paused — the loch holds its breath. Press P to resume.';
  if (state.phase !== 'sliding') return 'No stone running — the brooms wait for a release.';
  if (now < sweepingUntil) return 'Already sweeping — let the brooms work.';
  if (state.stamina <= 0) return 'The sweepers are spent — no stamina left this end.';
  return null;
}

export function scoreStones(stones) {
  const inHouse = stones.filter((s) => !s.out
    && Math.hypot(s.x, s.z - TEE) <= HOUSE_R + STONE_R);
  const dist = (s) => Math.hypot(s.x, s.z - TEE);
  const reds = inHouse.filter((s) => s.team === 'red').sort((a, b) => dist(a) - dist(b));
  const yellows = inHouse.filter((s) => s.team === 'yellow').sort((a, b) => dist(a) - dist(b));
  if (!reds.length && !yellows.length) return { red: 0, yellow: 0, best: null };
  if (yellows.length && (!reds.length || dist(yellows[0]) < dist(reds[0]))) {
    const limit = reds.length ? dist(reds[0]) : Infinity;
    return { red: 0, yellow: yellows.filter((s) => dist(s) < limit).length, best: 'yellow' };
  }
  const limit = yellows.length ? dist(yellows[0]) : Infinity;
  return { red: reds.filter((s) => dist(s) < limit).length, yellow: 0, best: 'red' };
}

export function rankFor(points, target, stones) {
  if (points < target) return null;
  if (points >= target + 1) return 'S';
  const best = Math.min(...stones
    .filter((s) => s.team === 'red' && !s.out)
    .map((s) => Math.hypot(s.x, s.z - TEE)), Infinity);
  return best <= 0.45 ? 'A' : 'B';
}

// --- Shot simulation ----------------------------------------------------
// opts: { weight: 'light'|'standard'|'heavy', sweepTimes: [seconds],
//         frost: [{x,z,r}] } — depth systems, live in play from M4.
// Returns { frames, events, stones, score, duration } where frames are
// per-step snapshots [{t, stones:[{id,x,z,out}]}], events carry stone
// clacks / exits for sound and particles. Input stones are not mutated.
export function simulateShot(stonesIn, shotIn, opts = {}) {
  const shot = clampShot(shotIn);
  const weight = STONE_WEIGHTS[opts.weight] || STONE_WEIGHTS.standard;
  const frost = opts.frost || [];
  const sweepTimes = (opts.sweepTimes || []).slice(0, SWEEP_STAMINA);
  const angle = shotAngle(shot.aim);
  const speed = shotSpeed(shot.power);
  const bodies = stonesIn.map((s) => ({ ...s, vx: 0, vz: 0, spin: 0, moving: false }));
  const shooter = {
    id: 'r' + bodies.filter((b) => b.team === 'red').length,
    team: 'red', x: 0, z: 0, mass: weight.mass, out: false,
    vx: Math.sin(angle) * speed, vz: Math.cos(angle) * speed,
    spin: shot.spin, moving: true,
  };
  bodies.push(shooter);
  const frames = [];
  const events = [];
  let t = 0;
  const record = opts.record !== false;
  const dt = opts.dt || DT;
  const snapshot = () => { if (!record) return; frames.push({
    t,
    stones: bodies.map((b) => ({ id: b.id, team: b.team, x: b.x, z: b.z, mass: b.mass, out: b.out })),
  }); };
  snapshot();
  for (let step = 0; step < 20 / dt; step++) {
    const anyMoving = bodies.some((b) => b.moving && !b.out);
    if (!anyMoving) break;
    const sweeping = sweepTimes.some((st) => t >= st && t < st + SWEEP_TIME);
    for (const b of bodies) {
      if (!b.moving || b.out) continue;
      const sp = Math.hypot(b.vx, b.vz);
      if (sp < 0.02) { b.vx = 0; b.vz = 0; b.moving = false; continue; }
      let friction = FRICTION / Math.sqrt(b.mass);
      for (const f of frost) {
        if (Math.hypot(b.x - f.x, b.z - f.z) <= f.r) friction *= FROST_FRICTION_MUL;
      }
      if (sweeping && b === shooter) friction *= SWEEP_FRICTION_MUL;
      // Curl: lateral acceleration perpendicular to travel, growing as
      // the stone slows (the classic late curl). Only the thrown stone
      // carries spin; struck stones run straight.
      if (b.spin) {
        const curlMul = sweeping && b === shooter ? SWEEP_CURL_MUL : 1;
        const aLat = b.spin * CURL_K * Math.min(2.6, 1.9 / Math.max(sp, 0.45)) * curlMul;
        b.vx += (b.vz / sp) * aLat * dt;
        b.vz += (-b.vx / sp) * aLat * dt;
      }
      const dec = Math.min(sp, friction * dt);
      const sp2 = Math.hypot(b.vx, b.vz);
      b.vx -= (b.vx / sp2) * dec;
      b.vz -= (b.vz / sp2) * dec;
      b.x += b.vx * dt;
      b.z += b.vz * dt;
      if (Math.abs(b.x) > SHEET_HALF + STONE_R || b.z > BACK_Z || b.z < -1) {
        b.out = true; b.moving = false;
        events.push({ t, type: 'out', id: b.id, x: b.x, z: b.z });
      }
    }
    // Elastic stone-stone collisions (impulse along the line of centres).
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i], b = bodies[j];
        if (a.out || b.out) continue;
        const dx = b.x - a.x, dz = b.z - a.z;
        const d2 = dx * dx + dz * dz;
        const minD = STONE_R * 2;
        if (d2 >= minD * minD || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const nx = dx / d, nz = dz / d;
        const rel = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
        if (rel <= 0) continue;
        const impulse = (1 + RESTITUTION) * rel / (1 / a.mass + 1 / b.mass);
        a.vx -= (impulse / a.mass) * nx; a.vz -= (impulse / a.mass) * nz;
        b.vx += (impulse / b.mass) * nx; b.vz += (impulse / b.mass) * nz;
        a.moving = Math.hypot(a.vx, a.vz) > 0.02;
        b.moving = Math.hypot(b.vx, b.vz) > 0.02;
        // Separate overlap so resting stones never interpenetrate.
        const push = (minD - d) / 2;
        a.x -= nx * push; a.z -= nz * push;
        b.x += nx * push; b.z += nz * push;
        events.push({ t, type: 'clack', x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, force: rel });
      }
    }
    t += dt;
    snapshot();
  }
  // Hog-line rule: a thrown stone that stops short of the hog without
  // touching anything is removed. (Guards it struck stay where they lie.)
  const touched = events.some((e) => e.type === 'clack');
  if (!shooter.out && shooter.z < HOG_Z && !touched) {
    shooter.out = true;
    events.push({ t, type: 'hog', id: shooter.id, x: shooter.x, z: shooter.z });
  }
  const stones = bodies.map((b) => ({
    id: b.id, team: b.team, x: b.x, z: b.z, mass: b.mass, out: b.out,
  }));
  return { frames, events, stones, score: scoreStones(stones), duration: t, shot };
}

// Heuristic value of a stone layout for the solver: real points count
// most; proximity shapes the search before the end is decided.
function layoutValue(stones) {
  const score = scoreStones(stones);
  let value = score.red * 10 - score.yellow * 10;
  for (const s of stones) {
    if (s.out) continue;
    const d = Math.hypot(s.x, s.z - TEE);
    if (s.team === 'red') value += Math.max(0, 3.2 - d) * 1.6;
    else value -= Math.max(0, 3.2 - d) * 1.2;
  }
  return value;
}

// Solver (tests only — never shown to the player): beam search over
// legal discrete shots certifies that an end's target is reachable and
// returns one witnessing line. Frost always bites. With systems:true
// the search also chooses stone weight and sweep plans per stone
// (stamina budget enforced); without, it is the restricted solver —
// standard stone, no sweeping — used to certify that the last two
// ends need the depth systems. Candidate grid is coarse but every
// candidate is a legal input, so a found line is truly playable.
export const SWEEP_PLANS = [[], [2.5], [3.2], [2.5, 4.2]];
export function solveEnd(levelIndex, { beamWidth = 12, systems = false } = {}) {
  const level = LEVELS[levelIndex];
  const aims = [];
  for (let a = AIM_MIN; a <= AIM_MAX; a += 2) aims.push(a);
  const powers = [];
  for (let p = 15; p <= POWER_MAX; p += 2) powers.push(p);
  powers.push(POWER_MAX);
  const weights = systems ? Object.keys(STONE_WEIGHTS) : ['standard'];
  const plans = systems ? SWEEP_PLANS : [[]];
  let beam = [{ stones: createEnd(levelIndex).stones, line: [], stamina: 0 }];
  for (let stone = 0; stone < STONES_PER_END; stone++) {
    const next = [];
    for (const node of beam) {
      for (const aim of aims) {
        for (const power of powers) {
          for (const spin of [1, -1]) {
            for (const weight of weights) {
              for (const sweep of plans) {
                if (node.stamina + sweep.length > SWEEP_STAMINA) continue;
                const r = simulateShot(node.stones, { aim, power, spin },
                  { record: false, dt: 1 / 30, frost: level.frost, weight, sweepTimes: sweep });
                next.push({
                  stones: r.stones,
                  line: [...node.line, { aim, power, spin, weight, sweep }],
                  value: layoutValue(r.stones),
                  points: r.score.red,
                  stamina: node.stamina + sweep.length,
                });
              }
            }
          }
        }
      }
    }
    next.sort((a, b) => b.value - a.value);
    // Keep diversity: dedupe near-identical layouts.
    const kept = [];
    const seen = new Set();
    for (const node of next) {
      const key = node.stones.filter((s) => !s.out)
        .map((s) => s.team[0] + Math.round(s.x * 4) + ',' + Math.round(s.z * 4)).join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      kept.push(node);
      if (kept.length >= beamWidth) break;
    }
    beam = kept;
  }
  const best = beam.reduce((a, b) => (b.points > a.points ? b : a), beam[0]);
  return { points: best.points, line: best.line };
}

// Play a whole end with a fixed shot list (bots / tests). Each shot
// may carry weight + sweep (sweep times); frost defaults to the end's
// marked patches, as in play.
export function playEnd(levelIndex, shots, opts = {}) {
  let stones = createEnd(levelIndex).stones;
  let last = null;
  for (const shot of shots.slice(0, STONES_PER_END)) {
    last = simulateShot(stones, shot, {
      frost: LEVELS[levelIndex].frost,
      weight: shot.weight || opts.weight,
      sweepTimes: shot.sweep || shot.sweepTimes || opts.sweepTimes,
      ...opts,
    });
    stones = last.stones;
  }
  return { stones, score: scoreStones(stones), last };
}
