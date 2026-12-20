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
