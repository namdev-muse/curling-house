// The Curling House v0.5.0 — smoke tests for the pure sim.
import * as P from '../physics.js';

let passed = 0, failed = 0;
const check = (name, cond, extra) => {
  if (cond) { passed++; console.log('  PASS ' + name); }
  else { failed++; console.error('  FAIL ' + name + (extra !== undefined ? ' — ' + extra : '')); }
};
const near = (a, b, eps = 0.05) => Math.abs(a - b) <= eps;

check('version 0.5.0', P.VERSION === '0.5.0');
check('twelve ends (M4)', P.LEVELS.length === 12);
check('end names', P.LEVELS.map((l) => l.name).join('|') === 'First Ice|The Guard|The Button|Corner Guards|Frozen Fast|The Double|The Split|The Crowd|Lantern Light|The Wick|The Frost Field|Last Stone');
check('targets sawtooth to count-three climaxes',
  P.LEVELS.map((l) => l.target).join('/') === '2/2/2/2/2/3/2/3/2/2/2/3');
check('three rinks of four ends',
  P.LEVELS.map((l) => l.district).join('|') ===
  'The Dawn Loch|The Dawn Loch|The Dawn Loch|The Dawn Loch|Pine Hollow|Pine Hollow|Pine Hollow|Pine Hollow|Night Floodlit|Night Floodlit|Night Floodlit|Night Floodlit');
check('every end has opponent stones + hint',
  P.LEVELS.every((l) => l.opp.length >= 1 && l.hint.length > 20 && l.district.length > 3));

// Scoring: closest team counts stones inside the opponent's best.
const S = (team, x, z, out = false) => ({ id: team + x, team, x, z, mass: 1, out });
check('empty house scores 0-0', P.scoreStones([]).red === 0 && P.scoreStones([]).yellow === 0);
check('two reds inside one yellow = 2',
  P.scoreStones([S('red', 0.2, P.TEE), S('red', -0.5, P.TEE), S('yellow', 1.0, P.TEE)]).red === 2);
check('yellow shot stone blanks reds',
  P.scoreStones([S('red', 0.6, P.TEE), S('yellow', 0.1, P.TEE)]).yellow === 1);
check('stone outside house does not count',
  P.scoreStones([S('red', 0, P.TEE - P.HOUSE_R - 0.5)]).red === 0);
check('out stones never count',
  P.scoreStones([S('red', 0, P.TEE, true)]).red === 0);

// Ranks by margin over target.
check('rank S above target', P.rankFor(3, 2, [S('red', 0, P.TEE)]) === 'S');
check('rank A on target with a close stone', P.rankFor(2, 2, [S('red', 0.3, P.TEE)]) === 'A');
check('rank B on target, stone far', P.rankFor(2, 2, [S('red', 1.2, P.TEE)]) === 'B');
check('no rank below target', P.rankFor(1, 2, [S('red', 0, P.TEE)]) === null);

// Named free denials.
const st = P.createEnd(0);
check('release allowed at aim', P.releaseDenial(st) === null);
check('denial while sliding', /still running/.test(P.releaseDenial({ ...st, phase: 'sliding' })));
check('denial while paused', /Paused/.test(P.releaseDenial({ ...st, paused: true })));
check('denial after end scored', /end is scored/.test(P.releaseDenial({ ...st, phase: 'done' })));

// Shot clamping keeps inputs legal and discrete.
check('clamp aim/power/spin', JSON.stringify(P.clampShot({ aim: 99, power: 0, spin: -5 }))
  === JSON.stringify({ aim: P.AIM_MAX, power: P.POWER_MIN, spin: -1 }));

// Determinism: same shot, same resting place, bit for bit.
const a = P.simulateShot([], { aim: -6, power: 21, spin: 1 });
const b = P.simulateShot([], { aim: -6, power: 21, spin: 1 });
check('deterministic slide', a.stones[0].x === b.stones[0].x && a.stones[0].z === b.stones[0].z);
check('draw weight reaches the button', near(a.stones[0].x, 0, 0.15) && near(a.stones[0].z, P.TEE, 0.25),
  JSON.stringify(a.stones[0]));
check('curl bends the stone sideways', (() => {
  const r = P.simulateShot([], { aim: 0, power: 21, spin: 1 });
  const l = P.simulateShot([], { aim: 0, power: 21, spin: -1 });
  return r.stones[0].x > 0.45 && l.stones[0].x < -0.45;
})());
check('default shot is guard weight (stops short of house)', (() => {
  const r = P.simulateShot([], P.DEFAULT_SHOT);
  return r.stones[0].z < P.TEE - P.HOUSE_R && !r.stones[0].out;
})());
check('frames recorded for animation', a.frames.length > 300 && a.duration > 5);
check('input stones not mutated', (() => {
  const opp = P.createEnd(2).stones;
  const before = JSON.stringify(opp);
  P.simulateShot(opp, { aim: 0, power: 29, spin: 1 });
  return JSON.stringify(opp) === before;
})());

// Hog line + out of play.
check('short stone removed at hog line',
  P.simulateShot([], { aim: 0, power: 2, spin: 1 }).stones[0].out === true);
check('through stone runs out the back',
  P.simulateShot([], { aim: 0, power: 32, spin: 1 }).stones[0].out === true);

// Takeout: a heavy-weight centre hit removes the button stone.
check('takeout clears the button stone', (() => {
  const r = P.simulateShot([S('yellow', 0.12, P.TEE + 0.05)], { aim: -2, power: 29, spin: 1 });
  const y = r.stones.find((s) => s.team === 'yellow');
  return y.out || Math.hypot(y.x, y.z - P.TEE) > 1.2;
})());

// Depth systems bind in play (M4): each changes outcome, and the
// last two ends are built so they are required (bot.js certifies).
check('frost marked on ends II-XII, none on the teaching end',
  P.LEVELS[0].frost.length === 0 && P.LEVELS.slice(1).every((l) => l.frost.length >= 1));
check('frost field + last stone carry a frost band',
  P.LEVELS[10].frost.length === 10 && P.LEVELS[11].frost.length === 10);
check('sweep stamina is six per end', P.createEnd(0).stamina === 6 && P.SWEEP_STAMINA === 6);
check('stone starts standard', P.createEnd(0).weight === 'standard');
check('sweep denial when no stone running',
  /brooms wait/.test(P.sweepDenial(P.createEnd(0))));
check('sweep denial when stamina spent',
  /spent/.test(P.sweepDenial({ ...P.createEnd(0), phase: 'sliding', stamina: 0 }, 3, -Infinity)));
check('sweep denial while already sweeping',
  /Already sweeping/.test(P.sweepDenial({ ...P.createEnd(0), phase: 'sliding' }, 3, 4)));
check('sweep allowed while sliding with stamina',
  P.sweepDenial({ ...P.createEnd(0), phase: 'sliding' }, 3, 2) === null);
check('weight tradeoffs named',
  /dies in the house/.test(P.STONE_WEIGHTS.light.note)
  && /takeouts/.test(P.STONE_WEIGHTS.heavy.note));
check('sweeping runs farther and straighter', (() => {
  const plain = P.simulateShot([], { aim: 0, power: 19, spin: 1 }).stones[0];
  const swept = P.simulateShot([], { aim: 0, power: 19, spin: 1 },
    { sweepTimes: [1, 2, 3, 4, 5] }).stones[0];
  return swept.z > plain.z + 0.5 && swept.x < plain.x - 0.1;
})());
check('frost patch bites (stone stops shorter)', (() => {
  const plain = P.simulateShot([], { aim: -6, power: 21, spin: 1 }).stones[0];
  const frosty = P.simulateShot([], { aim: -6, power: 21, spin: 1 },
    { frost: [{ x: -0.35, z: 17.5, r: 1.1 }] }).stones[0];
  return frosty.z < plain.z - 0.4;
})());
check('heavy stone drives a takeout farther than light', (() => {
  const target = [S('yellow', 0.12, P.TEE + 0.05)];
  const heavy = P.simulateShot(target, { aim: -2, power: 27, spin: 1 }, { weight: 'heavy' });
  const light = P.simulateShot(target, { aim: -2, power: 27, spin: 1 }, { weight: 'light' });
  const dist = (r) => { const y = r.stones.find((s) => s.team === 'yellow'); return y.out ? 99 : Math.hypot(y.x, y.z - P.TEE); };
  return dist(heavy) > dist(light) + 0.3;
})());
check('light stone curls/floats differently from heavy on a draw', (() => {
  const heavy = P.simulateShot([], { aim: -6, power: 21, spin: 1 }, { weight: 'heavy' }).stones[0];
  const light = P.simulateShot([], { aim: -6, power: 21, spin: 1 }, { weight: 'light' }).stones[0];
  return Math.abs(heavy.z - light.z) > 0.4;
})());

console.log(`smoke: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
