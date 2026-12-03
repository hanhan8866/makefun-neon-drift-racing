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
  // The crawl floor keeps the car steerable at low speed, so a pinned car is never
  // left with a dead steering wheel. A car at a dead stop with no drive input still
  // cannot rotate in place.
  const speedAbs = Math.abs(vForward);
  const driving = car.speed >= 1 || drive.throttle > 0 || drive.brake;
  const crawl = driving ? Math.max(0.35, Math.min(1, car.speed / 140)) : 0;
  let steerAuthority = crawl * (1 - 0.42 * Math.min(1, speedAbs / car.topSpeed));
  // While the car is scraping the wall, the driver's steering barely rotates it,
  // so full lock cannot spin it a full 360 deg while pinned.
  if (car.wallHit) steerAuthority *= 0.2;

  // Drifting: hard lock at speed breaks the rear loose — less grip, more slide,
  // skid marks. The window is wide enough to use (moderate lock, moderate speed).
  // Note there is deliberately NO extra steering while drifting: the old 1.3x
  // boost spun the car into the wall instead of letting it hold a slide.
  car.drifting = Math.abs(drive.steer) > 0.6 && speedAbs > 240 && !car.offTrack;
  const grip = car.offTrack ? CAR.gripGrass : car.drifting ? CAR.gripDrift : CAR.gripRoad;
  const turnRate =
    drive.steer * CAR.steerRate * steerAuthority * (vForward < -5 ? -1 : 1);
  car.angle += turnRate * dt;

  // Wall guidance: while the car touches the wall, the wall itself turns it to
  // face along the track (the forward tangent). A car that pins pointing ~100-150
  // deg off the direction of travel cannot slide out on its own — grip forces its
  // velocity to follow its heading, so merely damping steering leaves it creeping
  // backwards along the wall (or frozen). The guidance is proportional (fast when
  // far off, gentle near alignment, capped at ~86 deg/s) and only acts while the
  // car touches the wall, so normal driving, drifting and the autopilot are
  // unaffected. It also holds the heading near the tangent, so a held full lock
  // cannot spin the car past alignment into a 360.
  if (car.wallHit) {
    const tangent = track.headings[car.nearIndex];
    let rel = car.angle - tangent;
    while (rel > Math.PI) rel -= 2 * Math.PI;
    while (rel < -Math.PI) rel += 2 * Math.PI;
    const alignRate = Math.max(-1.5, Math.min(1.5, -rel * 3));
    car.angle += alignRate * dt;
  }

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
  // The wall sits at the outer edge of the runoff ring (halfWidth + 8), not on the
  // asphalt: the band between the asphalt edge (halfWidth - 6, where off-track
  // starts) and the wall is real grass/runoff that slows the car, as the README
  // claims. The old clamp (halfWidth - 13) made off-track unreachable.
  let wall = false;
  const edge = track.signedDistance(car.x, car.y, car.nearIndex);
  car.nearIndex = edge.index;
  const limit = track.halfWidth + 8;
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
    // Slide along the wall instead of grinding to a halt: keep the tangential
    // speed, scrub only the into-wall component. (The old code damped the whole
    // velocity by 0.82 every wall frame, so a car pushed into the wall slowed to
    // ~0 and — with steering proportional to speed — could never turn out.)
    const vN = car.vx * nx + car.vy * ny;
    const vTx = car.vx - nx * vN;
    const vTy = car.vy - ny * vN;
    car.vx = vTx * 0.995 + nx * vN * 0.5;
    car.vy = vTy * 0.995 + ny * vN * 0.5;
    wall = true;
  }
  car.wallHit = wall;
  car.speed = Math.hypot(car.vx, car.vy);
  return { wall };
}
