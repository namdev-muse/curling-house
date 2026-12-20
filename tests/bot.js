// The Curling House v0.5.0 — bot gates. Frost bites in every sim, as
// in play. Ends I-X: the restricted solver (standard stone, no
// sweeping) certifies the target. Ends XI-XII (the M4 system ends):
// the restricted solver must FAIL even with a wide beam, and a legal
// system witness line — sweeping / stone-weight choice — must count
// the target on full-rate replay. One-strategy and seeded-random
// bots (random stone weight included) must fail everywhere.
import * as P from '../physics.js';

let passed = 0, failed = 0;
const check = (name, cond, extra) => {
  if (cond) { passed++; console.log('  PASS ' + name); }
  else { failed++; console.error('  FAIL ' + name + (extra !== undefined ? ' — ' + extra : '')); }
};

function rng(seed) {
  return () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
}

// Legal system witness lines for the M4 ends (found by the systems
// solver / simple-line search, replayed here at full rate).
const WITNESSES = {
  10: { aim: -4, power: 25, spin: 1, weight: 'standard', sweep: [2.5, 4.2] }, // sweep twice through the frost field
  11: { aim: -8, power: 31, spin: 1, weight: 'light', sweep: [2.5, 4.2] },    // light stone swept across the white
};

for (let i = 0; i < P.LEVELS.length; i++) {
  const level = P.LEVELS[i];
  const systemEnd = i >= 10;
  const solved = P.solveEnd(i, { beamWidth: systemEnd ? 24 : 12 });
  const replay = P.playEnd(i, solved.line);
  console.log(`  end ${i + 1} ${level.name}: restricted solver ${solved.points} pts, replay ${replay.score.red} pts, line ${JSON.stringify(solved.line)}`);
  if (systemEnd) {
    check(`end ${i + 1} restricted solver cannot take it (systems required)`,
      replay.score.red < level.target, `replay=${replay.score.red}`);
    const w = WITNESSES[i];
    const staminaUsed = w.sweep.length * P.STONES_PER_END;
    const witness = P.playEnd(i, [w, w, w]);
    console.log(`  end ${i + 1} system witness ${JSON.stringify(w)} x3: ${witness.score.red} pts, stamina ${staminaUsed}/${P.SWEEP_STAMINA}`);
    check(`end ${i + 1} system witness counts target within stamina`,
      witness.score.red >= level.target && staminaUsed <= P.SWEEP_STAMINA,
      `witness=${witness.score.red}`);
    check(`end ${i + 1} witness uses a depth system`,
      w.sweep.length > 0 || w.weight !== 'standard');
  } else {
    check(`end ${i + 1} target ${level.target} solver-certified + replayable (frost on)`,
      replay.score.red >= level.target, `replay=${replay.score.red}`);
  }

  check(`end ${i + 1} no-input bot fails`,
    P.scoreStones(P.createEnd(i).stones).red < level.target);

  const strategies = {
    'always-straight-centre': [P.DEFAULT_SHOT, P.DEFAULT_SHOT, P.DEFAULT_SHOT],
    'always-max-weight': [0, 1, 2].map(() => ({ aim: 0, power: P.POWER_MAX, spin: 1 })),
    'always-heavy-max': [0, 1, 2].map(() => ({ aim: 0, power: P.POWER_MAX, spin: 1, weight: 'heavy' })),
    'always-light-draw': [0, 1, 2].map(() => ({ aim: -6, power: 21, spin: 1, weight: 'light' })),
    'sweep-spam-straight': [0, 1, 2].map(() => ({ ...P.DEFAULT_SHOT, sweep: [1, 2.5] })),
  };
  for (const [name, shots] of Object.entries(strategies)) {
    const res = P.playEnd(i, shots);
    check(`end ${i + 1} ${name} bot fails (scored ${res.score.red})`,
      res.score.red < level.target);
  }

  let wins = 0, points = 0;
  const N = 300;
  const weights = Object.keys(P.STONE_WEIGHTS);
  for (let n = 0; n < N; n++) {
    const r = rng(1234 + n * 7 + i);
    const shots = [0, 1, 2].map(() => ({
      aim: Math.floor(r() * 33) - 16,
      power: 1 + Math.floor(r() * P.POWER_MAX),
      spin: r() < 0.5 ? 1 : -1,
      weight: weights[Math.floor(r() * 3)],
    }));
    const res = P.playEnd(i, shots);
    points += res.score.red;
    if (res.score.red >= level.target) wins++;
  }
  console.log(`  end ${i + 1} random bot (random stone weight): ${wins}/${N} wins, avg ${(points / N).toFixed(2)} pts`);
  check(`end ${i + 1} random bot rarely reaches target (<8%)`, wins / N < 0.08, `${wins}/${N}`);
}

console.log(`bot: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
