# Devlog — The Curling House

## v0.1.0 — First ice (2026-12-20)

M1 core, built locally at the chain from The Clockmender's Rings
(game #56, second 3D game of the loop). A frozen loch at dawn:
granite stones with red/yellow handles, tartan-and-slate UI kit,
serif display type, pine shore, snow banks, warming hut, lanterns.

- **Core verb:** release the stone. Discrete aim (←/→), weight (↑/↓,
  guard→takeout), curl toggle (C, in/out turn, late-biting curl),
  Space to release. Short aim arrow only — no trajectory oracle.
- **Three ends:** First Ice, The Guard, The Button — preplaced yellow
  stones including centre guards that force a curl-around or a takeout.
  Three red stones per end, target 2, S/A/B rank by margin.
- **Deterministic sim** in `physics.js` (friction, curl, elastic
  collisions, hog/back rules, house scoring, named free denials).
  Solver beam search over legal discrete shots certifies every target
  (3 points reachable on all three ends); no-input / straight-centre /
  max-weight bots fail everywhere; random shots win ≤5.3%.
- **Depth systems defined and unit-tested, sealed in UI:** sweeping
  (stamina, cuts friction + curl), frost patches (friction zones),
  light/heavy stone weight (collision transfer + friction). They bind
  in play at M4.
- **Presentation:** ACES + soft shadows, painted ice (house rings,
  hog/back lines), procedural granite/wood/sky, camera behind the
  hack following the running stone, ice spray, WebAudio slide rumble /
  clacks / chimes, showpiece menu over the live loch, settings with
  shake / reduce-flashing / sound / volume.

## v0.2.0 — Six ends (2026-12-20)

M2: ends IV–VI join the sheet, sawtooth-paced after the three
teaching ends.

- **Corner Guards** (target 2, rest beat) — corner guards watch the
  wings while the counter sits behind the right one; the middle is
  open if your weight is true.
- **Frozen Fast** (target 2) — two yellows frozen nose-to-tail on
  the button behind a left guard; strike the front stone square.
- **The Double** (target 3, climax) — two counters at an angle
  behind a centre guard; the double takeout clears both, then the
  third stone must draw.
- Every target solver-certified with a replayable line; no-input /
  straight / max-weight bots fail all six ends; seeded random shots
  stay under the 8% gate (measured per end in `tests/bot.js`).
- Menu panel compacted so six parchment end cards fit a 720p
  viewport without scrolling; V–VI cards carry the Pine Hollow
  district label ahead of the M3 relighting.

## v0.3.0 — Twelve ends, three rinks (2026-12-20)

M3: the sheet is complete — twelve ends across three rinks, each
relit in the world, not just relabelled on the card.

- **Pine Hollow** (V–VIII): colder sky and fog, a second closer
  wall of pines, warmer lantern pools. The Split (own the empty
  middle) and The Crowd (count three among four yellows) join
  Frozen Fast and The Double.
- **Night Floodlit** (IX–XII): star-dark sky, moon-blue key light,
  three floodlight masts throwing cold pools on the sheet, lantern
  globes up. Lantern Light rests, The Wick and The Port test new
  angles, Last Stone closes at count three.
- Menu cards group under rink headers (dawn gold / pine green /
  night blue) in a two-column parchment grid that fits 720p; the
  HUD plaque names the rink; the hint line sits on a slate pill so
  it reads over bright ice.
- All twelve targets solver-certified with replayable lines;
  no-input / straight / max-weight bots fail every end; seeded
  random stays under the 8% gate.
