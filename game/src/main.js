// Boot and the one loop: input is read every frame, the race advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between title, countdown, race, paused and finished screens.
//
// ?seed=N fixes the scenery. ?shot=start|play|overtake|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady.
import { BEST_KEY, RACERS, STEP } from './config.js';
import { createRandom } from './random.js';
import { createTrack } from './track.js';
import { createRace, PHASE_COUNTDOWN, PHASE_FINISHED, PHASE_RACE, PHASE_TITLE, startCountdown, stepRace, stepTitle } from './race.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_COUNTDOWN, SCREEN_FINISHED, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const track = createTrack();
const race = createRace(track, RACERS);
// Debug hook (?debug=1): exposes the race state for automated play-testing only.
if (params.get('debug') === '1') window.__race = race;
const renderer = createRenderer(canvas, track, createRandom(seed));
renderer.resize();
window.addEventListener('resize', () => renderer.resize());

function readBest() {
  try {
    return Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '0') || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best lap then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, race);
  // The staged race was simulated without rendering, so the eased camera never followed:
  // snap it onto the player before painting.
  race.cameraX = race.player.x;
  race.cameraY = race.player.y;
  let painted = 0;
  function paint() {
    renderer.draw(race, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  const audio = createAudio();
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let lastBeep = 0;

  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    startCountdown(race);
    screen = SCREEN_COUNTDOWN;
    // The "3" beep sounds here, at the moment the 3 appears; the 2 and 1 beeps
    // come from stepRace as the countdown crosses 2 and 1, so display and sound
    // stay in sync. (lastBeep guards against a duplicate.)
    lastBeep = 3;
    audio.countBeep(false);
    announce('Countdown. Three, two, one, go.');
  }

  function finishRace() {
    screen = SCREEN_FINISHED;
    if (race.bestLap > 0 && (best === 0 || race.bestLap < best)) {
      best = race.bestLap;
      saveBest(best);
    }
    audio.finishJingle();
    const me = race.results.find((r) => r.isPlayer);
    announce(`Race complete. You finished place ${me ? me.place : '?'}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_FINISHED) startRace();
      else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    } else if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
  }

  function step() {
    if (race.phase === PHASE_TITLE) {
      stepTitle(race, STEP);
      return;
    }
    const events = stepRace(race, input.drive(), STEP);
    if (events.beep && events.beep !== lastBeep) {
      lastBeep = events.beep;
      audio.countBeep(false);
    }
    if (events.go) audio.countBeep(true);
    if (events.finish) finishRace();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE) {
      stepTitle(race, STEP);
    } else if (screen === SCREEN_PLAY || screen === SCREEN_COUNTDOWN) {
      while (accumulator >= STEP && (screen === SCREEN_PLAY || screen === SCREEN_COUNTDOWN)) {
        step();
        accumulator -= STEP;
        if (race.phase === PHASE_FINISHED) break;
      }
      // The countdown ends inside the race, but the screen is ours: once the race
      // is actually running this is the PLAY screen. Without this the screen stayed
      // COUNTDOWN forever, so P (and auto-pause on tab switch) — which only work
      // on PLAY — could never trigger.
      if (race.phase === PHASE_RACE && screen === SCREEN_COUNTDOWN) screen = SCREEN_PLAY;
      if (race.phase === PHASE_FINISHED && screen !== SCREEN_FINISHED) finishRace();
    } else {
      accumulator = 0;
    }
    // Engine sound follows the player's speed while racing.
    const racing = screen === SCREEN_PLAY || screen === SCREEN_COUNTDOWN;
    audio.update(Math.min(1, Math.abs(race.player.speed) / 470), race.player.drifting, racing);
    renderer.draw(race, screen, best);
  }

  // Leaving the tab pauses a running race rather than letting rivals pull away unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Neon Drift Circuit. Press Enter or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
