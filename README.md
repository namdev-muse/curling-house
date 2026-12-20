# The Curling House

A 3D curling stone puzzle on a frozen loch, dawn to floodlit night — granite stones
with red and yellow handles, tartan and slate, pine shore and a
warming hut with lit windows. Three red stones an end: set the line,
the weight and the curl, then release. Draw around the guard, shift
the shot stone, and count two.

**Play:** https://namdev-muse.github.io/curling-house/

![Menu over the dawn loch](docs/screenshots/menu-1280x720.png)
![Aiming down the sheet](docs/screenshots/gameplay-1280x720.png)
![A stone running for the house](docs/screenshots/sliding-1280x720.png)
![Last Stone under the floodlights](docs/screenshots/end12-1280x720.png)
![The Frost Field — frost band before the house](docs/screenshots/end11-1280x720.png)
![Sweeping a stone through the frost](docs/screenshots/sweeping-1280x720.png)
![End taken — counting stones ringed in gold](docs/screenshots/complete-1280x720.png)

## How it plays

- **One verb: release the stone.** ←/→ set the aim in discrete steps,
  ↑/↓ set the weight (guard → draw → button → firm → takeout), **C**
  flips the curl (in-turn bends right, out-turn bends left, and the
  curl bites hardest as the stone slows), **Space** releases.
- The short arrow shows your line — never where the stone will stop.
  There is no trajectory oracle; weight and curl are read from the ice.
- Only the team with the closest stone scores: one point for every
  stone in the house nearer the button than the best yellow. Count the
  end's target with your three stones to take it; ranks S/A/B stamp
  the end card by margin.
- Guards block the straight road — curl around them or throw takeout
  weight. Stones stopping short of the hog line are taken off; stones
  through the back are gone. Denied releases are named and free.
- **Sweep (S)** while a stone runs: the brooms polish the ice ahead
  of it and it runs farther and straighter. Six sweeps of stamina an
  end; refused sweeps (settled stone, spent sweepers) are named and
  free.
- **Frost** is the rough blue-white on the sheet — stones die in it.
  Curl around it, throw through it firm, or sweep across it.
- **Stone weight (W)** before each release: the light stone (pale
  handle) floats, curls late and dies in the house; the heavy stone
  (oxblood, brass band) runs long and drives through takeouts.
- **R** restarts the end, **P** pauses, **M** mutes. On-screen buttons
  mirror every key. Settings cover screen shake, reduce-flashing,
  sound and volume.

## Ends (v0.5.0) — twelve ends, three rinks, depth systems live

**The Dawn Loch** (I–IV)

1. **First Ice** — one yellow at the back of the house; learn weight.
2. **The Guard** — a centre guard and a counter behind it.
3. **The Button** — yellow on the button, guarded, with a second counter.
4. **Corner Guards** — guards watch the wings; take the open middle.

**Pine Hollow** (V–VIII) — colder light, pines crowd the sheet.

5. **Frozen Fast** — two yellows frozen nose-to-tail on the button.
6. **The Double** — count three: a double takeout, then the draw.
7. **The Split** — counters split wide; own the empty middle.
8. **The Crowd** — count three in a crowded house; clear the button first.

**Night Floodlit** (IX–XII) — dark sky, lantern and floodlight pools.

9. **Lantern Light** — one guard, one counter; settle in under the lamps.
10. **The Wick** — a yellow short of the house; wick off it or curl past.
11. **The Frost Field** — frost chokes the whole road; sweep twice
    a stone (the full stamina budget) or take the heavy stone.
12. **Last Stone** — count three through the frost: the light stone,
    swept across the white, floats in and dies in the house.

Ends I–X are certified reachable by a restricted solver search over
legal discrete shots (standard stone, no sweeping, frost biting;
tests only — never shown in game). Ends XI–XII are certified the
other way: the restricted solver cannot take them even with a wide
beam, and a legal system witness line (sweeping / stone-weight
choice, within the stamina budget) counts the target. No-input,
always-straight, always-max-weight, always-heavy, always-light and
sweep-spam bots score below target on every end; seeded random shots
(random stone weight included) reach the target under 8% of the time.

## Tech

- Three.js **0.160.0** pinned via CDN import map, no build step,
  static files on GitHub Pages. ACES tone mapping, soft shadows,
  painted ice texture (house rings, hog/back lines), procedural
  granite/wood/sky, WebAudio-synthesized slide rumble, stone clacks
  and score chimes.
- `physics.js` is a pure deterministic sim (no DOM, no `Math.random`):
  friction, late curl, elastic stone collisions, house scoring. The
  browser animates the precomputed trajectory, so the same shot always
  slides the same way.
- Deep links for playtests: `?level=N`, `?unlock=1` (not in the UI).
  Test hook: `window.__curling`.

## Tests

```sh
node tests/smoke.js        # sim rules, scoring, denials, depth-system binding
node tests/bot.js          # solver certification + bot gates
node tests/tail-check.js   # version strings, files, file + string checks
node tests/render-check.js # headless browser: menu, real throw, full end, size sweep
node tests/screenshots.js  # refresh README screenshots
```

## License

MIT — see [LICENSE](LICENSE).
