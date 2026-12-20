// The Curling House v0.1.0 — bot gates: solver certifies every end's
// target reachable with legal discrete shots; no-input, one-strategy
// and seeded-random bots must fail.
import * as P from '../physics.js';

let passed = 0, failed = 0;
const check = (name, cond, extra) => {
  if (cond) { passed++; console.log('  PASS ' + name); }
  else { failed++; console.error('  FAIL ' + name + (extra !== undefined ? ' — ' + extra : '')); }
};

function rng(seed) {
  return () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
}

for (let i = 0; i < P.LEVELS.length; i++) {
  const level = P.LEVELS[i];
  const solved = P.solveEnd(i);
  const replay = P.playEnd(i, solved.line); // full-rate replay of the witness
  console.log(`  end ${i + 1} ${level.name}: solver ${solved.points} pts, replay ${replay.score.red} pts, line ${JSON.stringify(solved.line)}`);
  check(`end ${i + 1} target ${level.target} solver-certified + replayable`,
    replay.score.red >= level.target, `replay=${replay.score.red}`);

  check(`end ${i + 1} no-input bot fails`,
    P.scoreStones(P.createEnd(i).stones).red < level.target);

  const straight = P.playEnd(i, [P.DEFAULT_SHOT, P.DEFAULT_SHOT, P.DEFAULT_SHOT]);
  check(`end ${i + 1} always-straight-centre bot fails (scored ${straight.score.red})`,
    straight.score.red < level.target);

  const hammer = P.playEnd(i, [
    { aim: 0, power: P.POWER_MAX, spin: 1 },
    { aim: 0, power: P.POWER_MAX, spin: 1 },
    { aim: 0, power: P.POWER_MAX, spin: 1 },
  ]);
  check(`end ${i + 1} always-max-weight bot fails (scored ${hammer.score.red})`,
    hammer.score.red < level.target);

  let wins = 0, points = 0;
  const N = 300;
  for (let n = 0; n < N; n++) {
    const r = rng(1234 + n * 7 + i);
    const shots = [0, 1, 2].map(() => ({
      aim: Math.floor(r() * 33) - 16,
      power: 1 + Math.floor(r() * P.POWER_MAX),
      spin: r() < 0.5 ? 1 : -1,
    }));
    const res = P.playEnd(i, shots);
    points += res.score.red;
    if (res.score.red >= level.target) wins++;
  }
  console.log(`  end ${i + 1} random bot: ${wins}/${N} wins, avg ${(points / N).toFixed(2)} pts`);
  check(`end ${i + 1} random bot rarely reaches target (<8%)`, wins / N < 0.08, `${wins}/${N}`);
}

console.log(`bot: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
