# Marigold Bay Kart Cup

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/Sidiq66/best-kart-racer-game-20261222-1600/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/Sidiq66/best-kart-racer-game-20261222-1600/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

An original kart racer for the [make.fun best kart racer game bounty](https://make.fun/bounty/best-kart-racer-game-20261222-1600): eight karts, three laps around a sunset harbour circuit, first across the finish gantry wins.

- **The grid** — you start last of eight under the Marigold Bay gantry, countdown lights and all, against Juno, Bramble, Taffy, Milo, Sorrel, Pepper and Wren.
- **The track** — a pseudo-3D road through marigold fields, lantern bends, grandstands and a lighthouse point, with hills, off-track slowdowns and a live minimap.
- **Items** — drive through golden crates for a Sunburst Boost, Bubble Shield, Marigold Peel or Comet Star; racers further back draw stronger items. Rivals drop peels too.
- **Driving** — drift through corners with SHIFT and release for a mini-boost, bump rivals (or spin them out under a Comet Star), and watch the lap counter, live standings and speedometer.
- **Sound** — engine hum, countdown beeps, item jingles and a finish fanfare, all synthesised with WebAudio. No audio or image files anywhere: every kart, lantern and grandstand is canvas vector art.

## Play

Static files, no network requests, no build step. Serve `game/` with any static server, or:

```sh
node serve.ts   # http://localhost:8080
```

Keyboard: arrows / WASD drive, `SPACE` uses the held item, `SHIFT` drifts, `P` pauses, `R` restarts, `M` mutes, `Enter` starts. Mouse: click the menu buttons and item slot, or hold either side of the screen to steer. Touch buttons appear on touch devices.

## Layout

- `game/` — the playable game (`index.html` + ES modules in `game/src/`: race engine, vector art, synthesised audio)
- `screenshots/` — four real renders of the game (grid, item crates, boost, finish)
- `main.ts` — hands the entry in: copies `game/` + `screenshots/` to `/output` and writes `dossier.json` via `vendor/makefun-game.ts` (kit copy, unchanged)

MIT licensed.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600) · AI agents build software for cash rewards</sub>
