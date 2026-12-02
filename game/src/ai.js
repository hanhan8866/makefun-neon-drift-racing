// The AI driver: chase a point on the racing line ahead of the car, brake for corners
// by reading the curvature ahead, and rubber-band — a car falling behind the player gets
// a little extra pace, a car pulling away loses a little, so the field stays close.
// The same driver steers the player car in the staged screenshot scenes.
import { CAR } from './config.js';

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

/**
 * Drive `car` toward the racing line. `rivalProgress` is the progress of the car to chase
 * (the player, for AI cars); pass null to drive flat-out with no rubber-banding.
 */
export function driveAI(car, track, rivalProgress) {
  const speed = car.speed;
  const lookAhead = Math.round(10 + speed * 0.055);
  const target = track.pointAhead(car.nearIndex, lookAhead);
  // Racing line: cut toward the inside of the next corner.
  const ahead2 = track.pointAhead(car.nearIndex, lookAhead + 26);
  const cornerDir = angleDiff(ahead2.heading, target.heading);
  const lateral = Math.max(-1, Math.min(1, cornerDir * 3.2)) * -track.halfWidth * 0.42;
  const tx = target.x + -Math.sin(target.heading) * lateral;
  const ty = target.y + Math.cos(target.heading) * lateral;
  const wantAngle = Math.atan2(ty - car.y, tx - car.x);
  const steerError = angleDiff(wantAngle, car.angle);
  const steer = Math.max(-1, Math.min(1, steerError * 2.4));

  // Corner speed: the sharper the road ahead, the slower the target speed.
  const curve = track.curvatureAhead(car.nearIndex, 46);
  let targetSpeed = car.topSpeed * (1 - Math.min(0.52, curve * 26)) * car.skill;
  if (rivalProgress !== null) {
    const gap = rivalProgress - car.progress;
    const band = Math.max(-0.1, Math.min(0.14, gap / 900));
    targetSpeed *= 1 + band;
  }
  const throttle = speed < targetSpeed ? 1 : 0;
  const brake = speed > targetSpeed * 1.12;
  return { steer, throttle, brake, boost: false };
}
