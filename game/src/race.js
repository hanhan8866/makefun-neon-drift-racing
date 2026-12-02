// Race state: the grid, laps, timing and positions. Progress is unwrapped along the
// centreline (lap * samples + nearest sample), so crossing the start/finish line is just
// progress passing a multiple of the track length — no checkpoint list to game.
import { STEP, TOTAL_LAPS } from './config.js';
import { createCar, stepCar } from './car.js';
import { driveAI } from './ai.js';

export const PHASE_TITLE = 'title';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACE = 'race';
export const PHASE_FINISHED = 'finished';

export function createRace(track, racers) {
  const cars = racers.map((spec) => createCar(spec, 0, 0, 0));
  const race = {
    track,
    cars,
    player: cars.find((c) => c.isPlayer),
    phase: PHASE_TITLE,
    countdown: 0,
    raceTime: 0,
    lapStartTime: 0,
    lapTimes: [],
    bestLap: 0,
    message: '',
    messageTime: 0,
    wrongWayTime: 0,
    results: [],
    skidMarks: [],
    particles: [],
    cameraX: 0,
    cameraY: 0,
  };
  resetGrid(race);
  race.cameraX = race.player.x;
  race.cameraY = race.player.y;
  return race;
}

/** Grid spot `i`: two rows of two, just behind the start/finish line (sample 0).
 * Rows are 48 px apart — more than a car length — so neighbouring cars never
 * start overlapped (car-car collision would shove them apart on lap 1). */
function gridSpot(track, i) {
  const row = Math.floor(i / 2);
  const col = i % 2;
  const back = 26 + row * 48;
  const index = (track.count - back + track.count) % track.count;
  const p = track.points[index];
  const h = track.headings[index];
  const lateral = col === 0 ? -42 : 42;
  return {
    x: p[0] + -Math.sin(h) * lateral,
    y: p[1] + Math.cos(h) * lateral,
    angle: h,
    index,
    progress: -back,
  };
}

/** Put every car back on the grid (used at build and on every restart). */
export function resetGrid(race) {
  race.cars.forEach((car, i) => {
    const spot = gridSpot(race.track, i);
    car.x = spot.x;
    car.y = spot.y;
    car.angle = spot.angle;
    car.vx = 0;
    car.vy = 0;
    car.speed = 0;
    car.nearIndex = spot.index;
    car.progress = spot.progress;
    car.lap = 1;
    car.finished = false;
    car.finishTime = 0;
    car.boostMeter = 100;
  });
  race.skidMarks = [];
  race.particles = [];
}

export function startCountdown(race) {
  resetGrid(race);
  race.phase = PHASE_COUNTDOWN;
  race.countdown = 3;
  race.raceTime = 0;
  race.lapStartTime = 0;
  race.lapTimes = [];
  race.bestLap = 0;
  race.results = [];
  race.message = '';
  race.wrongWayTime = 0;
}

function updateProgress(car, track, prevIndex) {
  const now = car.nearIndex;
  let delta = now - prevIndex;
  if (delta < -track.count / 2) delta += track.count;
  if (delta > track.count / 2) delta -= track.count;
  car.progress += delta;
  car.lap = Math.max(1, Math.min(TOTAL_LAPS, Math.floor(car.progress / track.count) + 1));
}

/** Positions by progress (finished cars first, by finish time). Returns 1-based place per car. */
export function positions(race) {
  const order = [...race.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  const place = new Map();
  order.forEach((car, i) => place.set(car, i + 1));
  return place;
}

function addSkid(race, car) {
  const marks = race.skidMarks;
  const last = marks[marks.length - 1];
  if (last && Math.hypot(last.x - car.x, last.y - car.y) < 14) return;
  marks.push({ x: car.x, y: car.y, angle: car.angle, life: 1 });
  if (marks.length > 420) marks.splice(0, marks.length - 420);
}

function burst(race, x, y, color, n, speed) {
  for (let i = 0; i < n; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const s = speed * (0.4 + Math.random() * 0.8);
    race.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1, color, size: 2 + Math.random() * 3 });
  }
  if (race.particles.length > 300) race.particles.splice(0, race.particles.length - 300);
}

/**
 * Advance the race one fixed step. `playerDrive` is the player's input (ignored on title /
 * countdown); AI cars always drive themselves. Returns events for sound: { beep, go, finish }.
 */
export function stepRace(race, playerDrive, dt) {
  const events = { beep: 0, go: false, finish: false };
  if (race.phase === PHASE_COUNTDOWN) {
    const before = Math.ceil(race.countdown);
    race.countdown -= dt;
    const after = Math.ceil(race.countdown);
    if (after !== before && after >= 1) events.beep = after;
    if (race.countdown <= 0) {
      race.phase = PHASE_RACE;
      race.raceTime = 0;
      race.lapStartTime = 0;
      events.go = true;
      race.message = 'GO!';
      race.messageTime = 1;
    }
    return events;
  }
  if (race.phase !== PHASE_RACE) return events;

  race.raceTime += dt;
  if (race.messageTime > 0) race.messageTime -= dt;
  advanceCars(race, playerDrive, dt);

  // Wrong-way warning: far behind the start line on lap 1, or reversing for a
  // while. (Reversing briefly to escape a wall scrape is fine — the timer only
  // fires after sustained reversing.)
  const pv = race.player;
  const vForward = pv.vx * Math.cos(pv.angle) + pv.vy * Math.sin(pv.angle);
  if (!pv.finished && pv.lap === 1 && pv.progress < -60) {
    race.message = 'WRONG WAY!';
    race.messageTime = 0.5;
  } else if (!pv.finished && vForward < -40) {
    race.wrongWayTime += dt;
    if (race.wrongWayTime > 1.2) {
      race.message = 'WRONG WAY!';
      race.messageTime = 0.5;
    }
  } else {
    race.wrongWayTime = 0;
  }

  // Player finished: let the rivals race on to the line (fast-forwarded, no rendering)
  // so the results table shows real finish times instead of DNFs, then freeze the race.
  if (race.player.finished && race.phase === PHASE_RACE) {
    for (let i = 0; i < Math.round(120 / STEP) && race.cars.some((c) => !c.finished); i += 1) {
      race.raceTime += STEP;
      advanceCars(race, playerDrive, STEP);
    }
    race.phase = PHASE_FINISHED;
    const order = [...race.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    race.results = order.map((car, i) => ({
      place: i + 1,
      name: car.name,
      color: car.color,
      time: car.finished ? car.finishTime : null,
      isPlayer: car.isPlayer,
    }));
    events.finish = true;
  }

  for (const mark of race.skidMarks) mark.life -= dt * 0.12;
  race.skidMarks = race.skidMarks.filter((m) => m.life > 0);
  for (const p of race.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.92;
    p.vy *= 0.92;
    p.life -= dt * 1.6;
  }
  race.particles = race.particles.filter((p) => p.life > 0);
  return events;
}

/** One fixed step for every car: drive, physics, lap counting, sparks, skids.
 * Finished cars keep circulating on a cooldown lap (AI-driven, capped speed) so
 * they clear the finish line instead of parking on it and blocking rivals. */
function advanceCars(race, playerDrive, dt) {
  for (const car of race.cars) {
    const drive = car.finished
      ? driveAI(car, race.track, null)
      : car.isPlayer
        ? playerDrive
        : driveAI(car, race.track, race.player.progress);
    const lapBefore = car.lap;
    const prevIndex = car.nearIndex;
    const result = stepCar(car, drive, race.track, dt);
    updateProgress(car, race.track, prevIndex);
    if (result.wall) burst(race, car.x, car.y, '#ffd76a', 5, 120);
    if (car.drifting) {
      addSkid(race, car);
      if (Math.random() < 0.3) burst(race, car.x, car.y, '#cfd6dd', 1, 40);
    }
    if (car.finished) continue;
    // Lap completed?
    const lapNow = Math.floor(car.progress / race.track.count) + 1;
    if (car.isPlayer && lapNow > lapBefore && car.progress >= 0) {
      const lapTime = race.raceTime - race.lapStartTime;
      race.lapTimes.push(lapTime);
      if (race.bestLap === 0 || lapTime < race.bestLap) race.bestLap = lapTime;
      race.lapStartTime = race.raceTime;
      if (lapNow > TOTAL_LAPS) {
        car.finished = true;
        car.finishTime = race.raceTime;
        car.topSpeed *= 0.45;
      } else if (lapNow === TOTAL_LAPS) {
        race.message = 'FINAL LAP';
        race.messageTime = 2;
      } else {
        race.message = `LAP ${lapNow}`;
        race.messageTime = 1.4;
      }
    }
    if (!car.isPlayer && car.progress >= TOTAL_LAPS * race.track.count && !car.finished) {
      car.finished = true;
      car.finishTime = race.raceTime;
      car.topSpeed *= 0.45;
    }
  }

  // Car-car collision: overlapping cars are pushed apart and trade a little speed
  // along the impact normal. Finished cars still count — they keep circulating on
  // a cooldown lap, so an unfinished car must be deflected around them, not pass
  // through. (Skipping finished cars let rivals overlap them at the line.)
  const MIN_DIST = 44;
  for (let i = 0; i < race.cars.length; i += 1) {
    for (let j = i + 1; j < race.cars.length; j += 1) {
      const a = race.cars[i];
      const b = race.cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d >= MIN_DIST || d === 0) continue;
      const nx = dx / d;
      const ny = dy / d;
      const push = (MIN_DIST - d) / 2;
      a.x -= nx * push;
      a.y -= ny * push;
      b.x += nx * push;
      b.y += ny * push;
      const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rel < 0) {
        const impulse = -rel * 0.6;
        a.vx -= nx * impulse;
        a.vy -= ny * impulse;
        b.vx += nx * impulse;
        b.vy += ny * impulse;
        burst(race, (a.x + b.x) / 2, (a.y + b.y) / 2, '#ffd76a', 4, 90);
      }
    }
  }
}

/** Title-screen drift: cars sit on the grid, camera eases toward the start line. */
export function stepTitle(race, dt) {
  race.cameraX += (race.player.x - race.cameraX) * Math.min(1, dt * 1.5);
  race.cameraY += (race.player.y - race.cameraY) * Math.min(1, dt * 1.5);
}
