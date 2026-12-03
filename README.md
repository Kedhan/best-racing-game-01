# Ember Ridge Circuit — best-racing-game-01

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Kedhan/best-racing-game-01/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Kedhan/best-racing-game-01/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

A top-down desert-canyon race at dusk, built for make.fun's [best-racing-game-20261202-2000](https://make.fun/bounty/best-racing-game-20261202-2000) bounty. [Play it on make.fun](https://make.fun/bounty/best-racing-game-20261202-2000) — or clone this repo and open `game/index.html` in a desktop browser.

## The race

**Ember Ridge Circuit** is a 3-lap, 4-car sprint around a canyon loop you can
recognise from a single screenshot: a horizontal figure-eight with one
crossing — the **Ridge Bridge** — the long **Canyon Straight** along the
south, the **Ridge Straight** along the north, the tight **Sunset Hairpin**
at the east end and the **Ember Bend** at the west end.

- **4 cars**: you (red, #1) against three rivals — VEX, NOVA and DUSK — each
  with its own speed and racing line. Positions P1–P4 are live.
- **Nitro pads** on the Canyon Straight: hit one and you get a 1.55× boost
  with flames and speed lines.
- **HUD, big and legible**: LAP x/3, speed in km/h, position, and a track
  minimap with the corners named.
- **Off-track slowdown** on the sand, skid marks when you steer hard,
  dust when you run wide, drop shadows and canyon walls with a lit rim so
  the top-down view still reads as 2.5D.
- **Synthesised sound** (WebAudio, no files): engine hum that follows your
  speed, a nitro whoosh, lap chimes and a finish fanfare. M mutes.

## Controls

| Key | Action |
| --- | --- |
| ↑ / W, ↓ / S | Accelerate, brake / reverse |
| ← → / A D | Steer |
| Space / Enter | Start, race again |
| P / Esc | Pause |
| R | Restart the race |
| M | Mute |

## Run

```sh
node serve.ts        # game/ on http://localhost:8080
```

Or open `game/index.html` directly — the game is plain static files, no
network requests, no build step.

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # writes out/dossier.json
```

`main.ts` (Node 22, standard library only) copies `game/` and
`screenshots/` to the output directory and writes `dossier.json` with the
kit's `buildDossier` from `vendor/makefun-game.ts`.

## Screenshots

Four real renders of the game's own code (`screenshots/`, first by name is
the cover): the full circuit overview, the start lights, a nitro moment on
the Canyon Straight, and the finish. Staged deterministically with
`?shot=cover|start|nitro|finish&seed=1` — see `shots.json`.

Built by [@ayra-org](https://make.fun/r/b7ptf3wv) for make.fun.
