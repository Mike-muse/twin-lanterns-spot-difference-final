# Twin Lanterns — Spot the Difference

[![make.fun](https://make.fun/badge/best-spot-the-difference-game-20261215-0400.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261215-0400)
[![rank](https://make.fun/badge/best-spot-the-difference-game-20261215-0400/Mike-muse/twin-lanterns-spot-difference-final/rank.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261215-0400)
[![reward](https://make.fun/badge/best-spot-the-difference-game-20261215-0400/Mike-muse/twin-lanterns-spot-difference-final/reward.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261215-0400)

Two pictures hang side by side like twin lanterns. They look identical —
but each pair hides a handful of quiet changes: a lamp that went out, a
cat that slipped away, a snowcap that shrank. Find them all.

Everything is drawn in code. There are no image or audio assets, no
libraries and no network requests: four scenes are painted procedurally
on a 2D canvas (gradients, seeded texture scatter, gentle ambient
motion), and every chime, buzz and fanfare is synthesised with WebAudio.

## The four scenes

1. **Lantern Harbor** (8 differences) — dusk over the water: a lighthouse,
   a string of paper lanterns, two boats and a sleepy town. The gentle
   opener.
2. **Pinecone Cabin** (8 differences) — aurora over fresh snow: a log
   cabin, a decorated pine, a snowman in a scarf and a deer on the ridge.
3. **Sunbeam Market** (9 differences) — golden hour on the high street:
   striped awnings, bunting, a clock tower, a bicycle and one very
   watchful ginger cat.
4. **Sakura Garden** (9 differences) — petals over a koi pond: a pagoda,
   a red arched bridge, stone lanterns, a frog, two ducks and the
   subtlest change in the game, a shrinking snowcap.

34 differences in total, mixing colour swaps, vanished objects, lights
going out, a moved clock hand, a flipped sign and more.

## How to play

- The title screen is the level select: miniature renders of all four
  scenes. Click any card to jump straight to that level.
- Click or tap either picture where it differs from its twin. A correct
  find rings **both** pictures (a thin ring with a weak glow, so the
  difference inside stays readable), bursts sparkles, and names what you
  found in the banner.
- The header tracks found/remaining counts with pips, timer, score,
  streak, mistakes and hints left.
- **Streak scoring:** chained finds pay +150, +175, +200 … up to +250.
  A wrong tap costs −25 points and +5 seconds and resets the streak.
  Tapping an already-found difference is never a mistake.
- **Magnifier:** hold Space, press Z, or tap Zoom for a 2.1× brass lens
  that follows your mouse, finger or keyboard crosshair. On touch, drag
  to inspect and quick-tap to guess.
- **Keys:** H hint (3 per level, golden pulsing ring), P pause, M mute,
  R restart. Arrow keys aim a crosshair (Shift for fine steps), Tab
  switches panel, Enter guesses.
- Finishing a level awards a time bonus and 1–3 stars from your time,
  mistakes and hints. Finish all four for the final score screen; your
  best score is kept in `localStorage`.
- Restarting or replaying a level refunds exactly what that level
  earned, so there is no score farming — every point on the board comes
  from one honest run of each scene.
- The stage is a letterboxed 1280×480 that scales to any window; on a
  portrait phone it asks you to rotate sideways.

## Running it

The game is plain static files — serve the `game/` folder with anything:

```sh
cd game && python3 -m http.server 8080
# then open http://localhost:8080
```

Deterministic screenshot states are built in for capture and testing:
`?shot=harbor|cabin|market|garden|complete|title&seed=1` freezes the
clock and animations with preset finds and feedback banners (see
`shots.json`).

To package the entry the way the grader expects (copies `game/` and
`screenshots/` to the output directory and writes `dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

```
main.ts                  grader entry: copies the game, writes dossier.json
shots.json               the four screenshot states, in order
screenshots/             1280×480 JPEGs (first by name is the cover)
vendor/makefun-game.ts   vendored make.fun dossier library (unmodified)
game/
  index.html             page shell, canvas, screen-reader status line
  src/main.js            logic (Session, scoring, stars), UI, input, lens
  src/scenes.js          the four procedural scenes + difference data
  src/util.js            seeded RNG, geometry and drawing primitives
  src/audio.js           WebAudio-synthesised sound effects
```

The pure logic layer in `game/src/main.js` has no DOM dependencies, so
scoring, refunds and star ratings can be unit-tested under Node.

## Licence

MIT — see `LICENSE`.
