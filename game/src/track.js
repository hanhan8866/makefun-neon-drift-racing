// The circuit: a closed Catmull-Rom spline through TRACK_POINTS, sampled into a centreline
// of SAMPLE_COUNT points, each with position, heading and curvature. Also owns the
// nearest-point lookup and the unwrapped lap progress used for lap counting and positions.
import { SAMPLE_COUNT, TRACK_HALF_WIDTH, TRACK_POINTS, WORLD } from './config.js';

/** Sample one point of the closed Catmull-Rom spline at parameter t (0..1). */
function splinePoint(t) {
  const n = TRACK_POINTS.length;
  const f = t * n;
  const i = Math.floor(f) % n;
  const u = f - Math.floor(f);
  const p0 = TRACK_POINTS[(i - 1 + n) % n];
  const p1 = TRACK_POINTS[i];
  const p2 = TRACK_POINTS[(i + 1) % n];
  const p3 = TRACK_POINTS[(i + 2) % n];
  const u2 = u * u;
  const u3 = u2 * u;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * u + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * u2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * u3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * u + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * u2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * u3),
  ];
}

export function createTrack() {
  const points = [];
  for (let i = 0; i < SAMPLE_COUNT; i += 1) points.push(splinePoint(i / SAMPLE_COUNT));
  // Heading and curvature per sample.
  const headings = [];
  const curvature = [];
  for (let i = 0; i < SAMPLE_COUNT; i += 1) {
    const a = points[(i - 1 + SAMPLE_COUNT) % SAMPLE_COUNT];
    const b = points[(i + 1) % SAMPLE_COUNT];
    headings.push(Math.atan2(b[1] - a[1], b[0] - a[0]));
  }
  for (let i = 0; i < SAMPLE_COUNT; i += 1) {
    let d = headings[(i + 1) % SAMPLE_COUNT] - headings[(i - 1 + SAMPLE_COUNT) % SAMPLE_COUNT];
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    curvature.push(Math.abs(d));
  }
  const count = SAMPLE_COUNT;

  /** Distance from (x, y) to the centreline, signed: positive is left of the driving direction. */
  function signedDistance(x, y, nearIndex) {
    let best = nearIndex;
    let bestD2 = Infinity;
    for (let k = -24; k <= 24; k += 1) {
      const i = (nearIndex + k + count) % count;
      const dx = points[i][0] - x;
      const dy = points[i][1] - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
    const p = points[best];
    const h = headings[best];
    const cross = (x - p[0]) * -Math.sin(h) + (y - p[1]) * Math.cos(h);
    return { index: best, distance: Math.sqrt(bestD2), signed: cross };
  }

  /** Full scan (only used once at spawn, before a near index exists). */
  function nearestIndex(x, y) {
    let best = 0;
    let bestD2 = Infinity;
    for (let i = 0; i < count; i += 1) {
      const dx = points[i][0] - x;
      const dy = points[i][1] - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
    return best;
  }

  /** Point on the centreline `ahead` samples past `index`, plus its heading. */
  function pointAhead(index, ahead) {
    const i = (index + ahead + count) % count;
    return { x: points[i][0], y: points[i][1], heading: headings[i], curvature: curvature[i] };
  }

  /** Average curvature over the next `ahead` samples: how sharp the road ahead is. */
  function curvatureAhead(index, ahead) {
    let sum = 0;
    for (let k = 0; k < ahead; k += 1) sum += curvature[(index + k) % count];
    return sum / ahead;
  }

  return {
    points,
    headings,
    curvature,
    count,
    halfWidth: TRACK_HALF_WIDTH,
    world: WORLD,
    signedDistance,
    nearestIndex,
    pointAhead,
    curvatureAhead,
  };
}
