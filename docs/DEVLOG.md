# Devlog — The Curling House

## v1.0.0 — Count two (2026-12-20)

Release. Twelve ends across three rinks — dawn loch, pine hollow,
night floodlit — with sweeping, frost and stone-weight choice all
binding: the last two ends cannot be taken without them. No gameplay,
feel or UI change from the playtested v0.5.0 build; this is the
release bump, refreshed screenshots and the gate verdict.

- Solver-certified targets on every end; no-input, straight-centre,
  max-weight, always-heavy, always-light and sweep-spam bots fail
  every end; seeded random shots reach target under 8%.
- Visual scorecard avg 2.6, no category below 2 (art/world/lighting/
  UI 3) — PEAK bar met. Final live playthrough FUN GO.

## v0.5.0 — First light on the loch (2026-12-20)

M5: the PEAK presentation pass. No sim or balance change — the ice
just finally looks like a place.

- **Authored world detail:** dawn cloud bands and a low sun disc in
  the sky; ice with deep-water patches, hairline cracks, broom arcs
  and worn paint in the rings; wind-packed sparkle snow; board top
  rails, posts and tartan club bunting; shoulder peaks behind the
  mountains; snow dusting tucked into the pine tiers.
- **The hut lives:** window muntins and sill snow, a green door with
  a brass knob, woodpile, hooped barrels, icicles under the eaves,
  warm window glow and chimney smoke drifting over the sheet.
- **Light you can see:** lantern glow sprites, floodlight glow with
  visible light cones on the night rink.
- **Feedback in under a second:** flat chevron aim line with a
  dotted arc bending with the chosen turn (line + turn only, still
  no oracle); release spray and ring; clack rings sized by force; a
  fading trail where the stone has actually been; gold rings under
  counting red stones and slate under the best yellow, so the score
  reads off the ice; gold sparkles over the house when an end falls.
- **Frost reads:** deeper blue-white with a dark dashed rim — no
  longer lost under floodlight glare.
- **Menu/HUD:** a dominant Continue action above the end cards, SVG
  icons everywhere (no blank glyph buttons), the result card docked
  to the right so the house and final stones stay in view, rank
  stamp clear of the text, and an aim camera that keeps the hack
  stone visible above the hint.
- Gentle snowfall over the loch, always.

## v0.4.0 — The brooms come out (2026-12-20)

M4: the depth systems bind. Sweeping, frost and stone weight were
defined and unit-tested from M1 and sealed in the UI; now they are
the game, and the last two ends cannot be taken without them.

- **Sweeping (S / Sweep button):** tap while a stone runs; the
  brooms scrub ahead of it over a polished sheen and it runs farther
  and straighter (friction ×0.42, curl ×0.35 for 1.25 s). Six
  stamina an end, shown as broom pips on the plaque. The tap
  re-simulates the running stone from that moment — the past
  trajectory is identical, so the stone never jumps. Refused sweeps
  (no stone running, already sweeping, sweepers spent, stone
  settled) are named and free.
- **Frost patches:** pale rough white discs painted exactly where
  the sim's friction zones are (×1.75). Marked on ends II–XII; hints
  teach reading them (curl left of the white, sweep through it).
- **Stone weight (W / Stone button):** light (pale handle, slight),
  standard, heavy (oxblood, brass band, taller) — readable from the
  hack. Light floats, curls late and dies in the house; heavy runs
  long and drives through takeouts. Constants retuned so the
  tradeoffs bite (masses 0.72 / 1.0 / 1.38).
- **System ends:** XI is redesigned as The Frost Field (frost band
  across the whole road, counters at the front of the house) and
  XII Last Stone gets a frost band before wide counters. Certified
  in `tests/bot.js`: the restricted solver (standard stone, no
  sweeping, wide beam, frost on) scores 1 and 2 against targets 2
  and 3, while legal witness lines count 3 — XI by sweeping twice a
  stone (the full stamina budget), XII with the light stone swept
  across the white. Ends I–X remain restricted-solver certified.
- One-strategy bots extended: always-heavy-max, always-light-draw
  and sweep-spam-straight all fail every end (sweep-spam exposed a
  soft End IV, fixed by moving its counter and adding frost).
  Random bot now also randomises stone weight; still under 8%.
- Sealed "?" chips replaced by live system chips (brooms left,
  frost count, stone tradeoff); how-to rewritten for the systems.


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
