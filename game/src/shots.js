// The screenshot scenes behind ?shot=start|play|overtake|end. Each one plays the real
// rules forward from a fresh race for a fixed amount of simulated time, with the player
// car steered by the same AI driver, so every frame is what a real race looks like and
// the same seed always gives the same frame.
import { STEP, TOTAL_LAPS } from './config.js';
import { driveAI } from './ai.js';
import { PHASE_FINISHED, PHASE_RACE, startCountdown, stepRace } from './race.js';
import { SCREEN_FINISHED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** Run the race forward `seconds` of simulated time with the AI driving the player. */
function simulate(race, seconds) {
  startCountdown(race);
  // Skip the countdown: the race starts at GO.
  race.phase = PHASE_RACE;
  race.raceTime = 0;
  race.lapStartTime = 0;
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (race.phase === PHASE_FINISHED) break;
    stepRace(race, driveAI(race.player, race.track, null), STEP);
  }
}

/**
 * Set `race` to the named scene and return the screen to draw over it and the best lap
 * to show. Names: start (title), play (mid-race), overtake (close racing on the start
 * straight), end (results after a finished race).
 */
export function stageShot(name, race) {
  if (name === 'play') {
    simulate(race, 34);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'overtake') {
    // Simulate until the player is on lap 2 with a rival close by (either side), so the
    // frame shows close racing; the camera sits on the player, so the rival is in view.
    startCountdown(race);
    race.phase = PHASE_RACE;
    race.raceTime = 0;
    race.lapStartTime = 0;
    for (let i = 0; i < Math.round(120 / STEP); i += 1) {
      if (race.phase === PHASE_FINISHED) break;
      stepRace(race, driveAI(race.player, race.track, null), STEP);
      const lap = Math.floor(race.player.progress / race.track.count) + 1;
      if (lap >= 2) {
        const close = race.cars.some(
          (c) => !c.isPlayer && Math.abs(c.progress - race.player.progress) < 300,
        );
        if (close) break;
      }
    }
    return { screen: SCREEN_PLAY, best: race.bestLap };
  }
  if (name === 'end') {
    simulate(race, TOTAL_LAPS * 95);
    if (race.phase !== PHASE_FINISHED) {
      // Autopilot too slow to finish in the budget: teleport the player across the line
      // by simulating longer rather than faking a result.
      simulate(race, TOTAL_LAPS * 95);
    }
    return { screen: race.phase === PHASE_FINISHED ? SCREEN_FINISHED : SCREEN_PLAY, best: race.bestLap };
  }
  // start (default): title screen, cars on the grid, camera on the start line.
  race.cameraX = race.player.x;
  race.cameraY = race.player.y;
  return { screen: SCREEN_TITLE, best: 0 };
}
