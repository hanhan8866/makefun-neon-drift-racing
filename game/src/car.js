// One race car: position, heading and a velocity vector. Steering rotates the heading;
// engine force pushes along it; lateral grip scrubs sideways slide (less while drifting).
// Off the tarmac the car loses power and grip; hitting the track edge bounces it back
// with sparks. The same update drives the player and the AI cars.
import { CAR } from './config.js';

export function createCar(spec, x, y, angle) {
  return {
    name: spec.name,
    color: spec.color,
    dark: spec.dark,
    topSpeed: CAR.topSpeed * spec.topSpeed,
    skill: spec.skill,
    isPlayer: spec.isPlayer,
    x,
    y,
    angle,
    vx: 0,
    vy: 0,
    steer: 0,
    throttle: 0,
    brake: false,
    boost: false,
    boostMeter: 100,
    drifting: false,
    offTrack: false,
    wallHit: false,
    speed: 0,
    nearIndex: 0,
    progress: 0,
    lap: 1,
    finished: false,
    finishTime: 0,
  };
}

/**
 * Advance one car one fixed step. `drive` is { steer (-1..1), throttle (0..1), brake, boost }.
 * Returns events: { wall: boolean } when the car scraped the edge this step.
 */
export function stepCar(car, drive, track, dt) {
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const rx = -fy;
  const ry = fx;
  let vForward = car.vx * fx + car.vy * fy;
  let vLat = car.vx * rx + car.vy * ry;

  const near = track.signedDistance(car.x, car.y, car.nearIndex);
  car.nearIndex = near.index;
  car.offTrack = Math.abs(near.signed) > track.halfWidth - 6;

  // Steering: authority grows with speed, fades near top speed; reversing flips it.
  const speedAbs = Math.abs(vForward);
  const steerAuthority = Math.min(1, speedAbs / 140) * (1 - 0.42 * Math.min(1, speedAbs / car.topSpeed));
  const turnRate = drive.steer * CAR.steerRate * steerAuthority * (vForward < -5 ? -1 : 1);
  car.angle += turnRate * dt;

  // Drifting: hard lock at speed breaks the rear loose — less grip, more slide, skid marks.
  car.drifting = Math.abs(drive.steer) > 0.75 && speedAbs > 300 && !car.offTrack;
  const grip = car.offTrack ? CAR.gripGrass : car.drifting ? CAR.gripDrift : CAR.gripRoad;
  vLat *= Math.exp(-grip * dt);

  // Engine / brake / reverse, weaker on grass.
  const power = car.offTrack ? 0.45 : 1;
  let boostAccel = 0;
  if (drive.boost && car.boostMeter > 1 && vForward > 40) {
    boostAccel = 150;
    car.boostMeter = Math.max(0, car.boostMeter - 42 * dt);
  } else {
    car.boostMeter = Math.min(100, car.boostMeter + 11 * dt);
  }
  const top = car.topSpeed + (drive.boost && car.boostMeter > 0 ? 55 : 0);
  if (drive.throttle > 0 && vForward < top) {
    vForward += (CAR.accel * power + boostAccel) * drive.throttle * dt;
  }
  if (drive.brake) {
    if (vForward > 20) vForward -= CAR.brake * dt;
    else if (vForward > -CAR.reverseSpeed) vForward -= CAR.accel * 0.7 * dt;
  }
  // Drag and rolling resistance; grass drags much harder.
  const drag = car.offTrack ? 0.9 : 0.22;
  vForward *= Math.exp(-drag * dt);
  if (vForward > top) vForward = Math.max(top, vForward - 260 * dt);
  if (vForward < -CAR.reverseSpeed) vForward = -CAR.reverseSpeed;
  if (Math.abs(vForward) < 4 && drive.throttle <= 0 && !drive.brake) vForward = 0;

  // Recompose the velocity from the (possibly rotated) heading.
  const nfx = Math.cos(car.angle);
  const nfy = Math.sin(car.angle);
  const nrx = -nfy;
  const nry = nfx;
  car.vx = nfx * vForward + nrx * vLat;
  car.vy = nfy * vForward + nry * vLat;
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Track edge: push back inside, kill the outward velocity, lose speed, spark.
  let wall = false;
  const edge = track.signedDistance(car.x, car.y, car.nearIndex);
  car.nearIndex = edge.index;
  const limit = track.halfWidth - 13;
  if (Math.abs(edge.signed) > limit) {
    const over = Math.abs(edge.signed) - limit;
    const side = Math.sign(edge.signed);
    const h = track.headings[edge.index];
    const nx = -Math.sin(h) * side;
    const ny = Math.cos(h) * side;
    car.x -= nx * over;
    car.y -= ny * over;
    const outward = car.vx * nx + car.vy * ny;
    if (outward > 0) {
      car.vx -= nx * outward * 1.4;
      car.vy -= ny * outward * 1.4;
    }
    car.vx *= 0.82;
    car.vy *= 0.82;
    wall = true;
  }
  car.wallHit = wall;
  car.speed = Math.hypot(car.vx, car.vy);
  return { wall };
}
