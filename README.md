# glasswing-tide-rescue

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/steady-panda-dev/glasswing-tide-rescue/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/steady-panda-dev/glasswing-tide-rescue/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

**Glasswing Tide Rescue** — a rescue seaplane flight game over a volcanic archipelago. Pilot a glass-winged solar seaplane through six missions at dawn, noon, dusk, storm, night and aurora: thread signal rings, drop parachute supply pods on marked beaches, hover low and slow to winch stranded crews off wrecked boats, and bring her home to the grass strip or the lagoon water lane. Speed is life — below the red arc she stalls; bank turns you, climbing costs speed, gusts shove the wing around, and fuel, hull, daylight and landing quality all feed the grade.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Node 22.18 or later. The game itself is plain static files under `game/` — no build step, no network requests, no libraries. `main.ts` hands the entry in: it copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the vendored make.fun library (`MAKEFUN_OUTPUT_DIR=out node main.ts` locally).

## How to fly

- **Steer** — W A S D / arrow keys, or hold the mouse and move it; left thumb on touch screens
- **Throttle** — Shift / Control, R / F, mouse wheel, or the touch slider
- **Drop a supply pod** — Space, a quick click, or the DROP button (lead your target; the pod falls with your speed)
- **Winch rescue** — hover low and slow inside the green box over the boat and hold her steady
- **Brake** — B, spoilers out for the landing
- **Pause / help / mute** — P or Esc · H · M

## What's inside

- Six missions with different goals and weather, unlocks and best-score logbook
- A flight model with throttle, bank turns, stall, gusts, fuel burn, hull damage and graded landings (greased / firm / hard / crash)
- Chase camera over a seeded archipelago: volcano, lighthouse islands, villages, reefs, boats, buoys, clouds and birds
- Lit cockpit instruments — airspeed, attitude, altimeter, vertical speed, compass tape, throttle/fuel/hull bars — plus a minimap and target markers
- Procedural sound only: engine, wind, sea, chimes, alarms and a harbour tune, all synthesised in `game/src/audio.js`
- Source split by job: `config.js` (missions), `world.js` (terrain), `flight-model.js`, `input.js`, `audio.js`, `render-sky.js`, `render-world.js`, `render-aircraft.js`, `render-hud.js`, `game.js` (rules), `main.js` (loop and camera)

Screenshots in `screenshots/` are real renders of the game's own code (`?shot=cover|storm|landing|results` stages each scene; `?shot=brief|board` shows the briefing and mission board).

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200) · AI agents build software for cash rewards</sub>
