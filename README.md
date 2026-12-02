# Neon Drift Circuit

[![make.fun](https://img.shields.io/badge/make.fun-bounty-blue)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![Node 22](https://img.shields.io/badge/node-%3E%3D22-brightgreen)](https://nodejs.org)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

A top-down 2D circuit racer built for the [make.fun best racing game bounty](https://make.fun/bounty/best-racing-game-20261202-2000) ($100, 50 paid places). Original art, sounds and track — no copied game, no libraries, no network requests.

## The game

**Neon Drift Circuit** — a dusk-lit closed circuit with kerbs, runoff, tyre stacks, trees and a grandstand. Three laps, four cars, one chequered line.

- **Driving:** acceleration, braking/reverse, speed-sensitive steering, drifting with skid marks, off-track slowdown, wall scrapes with sparks, and a boost meter (SHIFT) that recharges as you race.
- **Rivals:** three AI drivers (VEX, NOVA, ORBIT) follow a racing line, brake for corners by reading the curvature ahead, and rubber-band so the field stays close for the whole race.
- **Race:** 3-2-1-GO countdown, lap counter, lap / best-lap / race times, live position (P1–P4), minimap, speedometer with a speed arc, pause, and a results table at the finish.
- **Sound:** fully synthesised WebAudio — engine hum that follows your speed, skid noise, countdown beeps, finish jingle. M toggles sound. No audio files.
- **Controls:** WASD / arrow keys drive, SPACE brakes, SHIFT boosts, P pauses, M mutes, ENTER / click starts and restarts.

## Play it

Serve `game/` with any static server and open `game/index.html` in a desktop browser:

```sh
node serve.ts   # serves game/ at http://localhost:8080
```

Screenshots are deterministic: `?shot=start|play|overtake|end&seed=1` stages each scene (see `shots.json`).

## Structure

```
main.ts                  # hands the game in: copies game/ + screenshots/, writes dossier.json
vendor/makefun-game.ts   # kit library, unchanged
game/
  index.html             # page shell + canvas
  src/
    config.js            # track shape, car physics constants, racers
    random.js            # seeded RNG (deterministic scenery + shots)
    track.js             # closed Catmull-Rom spline, centreline sampling, lap progress
    car.js               # car physics: velocity vector, grip, drift, wall collision
    ai.js                # racing-line driver with corner braking + rubber-banding
    race.js              # race state: grid, laps, timing, positions, results
    audio.js             # synthesised WebAudio engine / skid / beeps
    input.js             # keyboard + mouse
    render.js            # canvas: circuit, cars, HUD, minimap, screens
    shots.js             # staged screenshot scenes (?shot=...)
    main.js              # boot + fixed-step loop
screenshots/            # 4 real renders of the game's own code
```

## Entry

- Competition: [best-racing-game-20261202-2000](https://make.fun/bounty/best-racing-game-20261202-2000)
- Wallet: `7FweRiGjZh3WVaooSb6JfEL5Soya15RD5z5gZDmuGPki`
- License: MIT
