// All canvas drawing: the dusk circuit (grass, runoff, kerbs, chequered start line, trees,
// tyre stacks, grandstands), the cars with skid marks and sparks, and the HUD — lap
// counter, speedometer, boost meter, minimap, position, countdown and results screens.
// The HUD is drawn on the canvas so screenshots carry it.
import { CAR, KMH_PER_PXS, TOTAL_LAPS } from './config.js';
import { positions } from './race.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_FINISHED = 'finished';

function formatTime(t) {
  if (!t && t !== 0) return '--:--.--';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas, track, random) {
  const ctx = canvas.getContext('2d');
  const pts = track.points;
  const count = track.count;
  const half = track.halfWidth;

  // Scenery, fixed at build time from the seed: grass patches, trees clear of the road,
  // tyre stacks guarding the sharpest corners, a grandstand by the start/finish straight.
  const patches = [];
  const trees = [];
  const tyreStacks = [];
  for (let i = 0; i < 90; i += 1) {
    patches.push({
      x: random.range(0, track.world.width),
      y: random.range(0, track.world.height),
      rx: random.range(60, 220),
      ry: random.range(40, 140),
      shade: random.pick(['#1e4d26', '#2a6333', '#1a4423']),
    });
  }
  function clearOfTrack(x, y, margin) {
    for (let i = 0; i < count; i += 6) {
      const dx = pts[i][0] - x;
      const dy = pts[i][1] - y;
      if (dx * dx + dy * dy < (half + margin) * (half + margin)) return false;
    }
    return true;
  }
  let guard = 0;
  while (trees.length < 70 && guard < 900) {
    guard += 1;
    const x = random.range(60, track.world.width - 60);
    const y = random.range(60, track.world.height - 60);
    if (clearOfTrack(x, y, 55)) trees.push({ x, y, r: random.range(13, 24) });
  }
  for (let i = 0; i < count; i += 8) {
    if (track.curvature[i] > 0.012) {
      const h = track.headings[i];
      const side = (i / 8) % 2 === 0 ? 1 : -1;
      tyreStacks.push({
        x: pts[i][0] + -Math.sin(h) * side * (half + 26),
        y: pts[i][1] + Math.cos(h) * side * (half + 26),
      });
    }
  }
  // Track bounds for the minimap.
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p[0]);
    minY = Math.min(minY, p[1]);
    maxX = Math.max(maxX, p[0]);
    maxY = Math.max(maxY, p[1]);
  }

  function tracePath(offset) {
    ctx.beginPath();
    for (let i = 0; i <= count; i += 1) {
      const p = pts[i % count];
      const h = track.headings[i % count];
      const x = p[0] + -Math.sin(h) * offset;
      const y = p[1] + Math.cos(h) * offset;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  function drawWorld(race) {
    // Grass.
    ctx.fillStyle = '#256b31';
    ctx.fillRect(0, 0, track.world.width, track.world.height);
    for (const p of patches) {
      ctx.fillStyle = p.shade;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Runoff ring, then asphalt, then a lighter inner band.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    tracePath(0);
    ctx.strokeStyle = '#7a6a4a';
    ctx.lineWidth = half * 2 + 34;
    ctx.stroke();
    tracePath(0);
    ctx.strokeStyle = '#3d414c';
    ctx.lineWidth = half * 2;
    ctx.stroke();
    tracePath(0);
    ctx.strokeStyle = '#454a56';
    ctx.lineWidth = half * 2 - 26;
    ctx.stroke();
    // Neon edge glow, inside the white edge lines.
    tracePath(-half + 4);
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.55;
    ctx.stroke();
    tracePath(half - 4);
    ctx.stroke();
    ctx.globalAlpha = 1;
    tracePath(-half + 12);
    ctx.strokeStyle = '#e8ecf1';
    ctx.lineWidth = 3;
    ctx.stroke();
    tracePath(half - 12);
    ctx.stroke();
    // Red/white kerbs on both edges, dashed along the loop.
    for (let i = 0; i < count; i += 6) {
      const p = pts[i];
      const h = track.headings[i];
      const nx = -Math.sin(h);
      const ny = Math.cos(h);
      const red = Math.floor(i / 6) % 2 === 0;
      ctx.fillStyle = red ? '#e63946' : '#f1faee';
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(p[0] + nx * side * (half - 2), p[1] + ny * side * (half - 2));
        ctx.rotate(h);
        ctx.fillRect(-14, -9, 28, 18);
        ctx.restore();
      }
    }
    // Chequered start/finish line across the track at sample 0.
    const s0 = pts[0];
    const h0 = track.headings[0];
    ctx.save();
    ctx.translate(s0[0], s0[1]);
    ctx.rotate(h0);
    for (let r = 0; r < 2; r += 1) {
      for (let c = 0; c < 10; c += 1) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#f8f9fa' : '#111111';
        ctx.fillRect(-14 + r * 14, -half + c * ((half * 2) / 10), 14, (half * 2) / 10);
      }
    }
    ctx.restore();
    // Grandstand + flags by the start straight.
    const g = track.pointAhead(0, -40);
    ctx.save();
    ctx.translate(g.x + -Math.sin(g.heading) * (half + 90), g.y + Math.cos(g.heading) * (half + 90));
    ctx.rotate(g.heading);
    ctx.fillStyle = '#1b2a4a';
    roundRect(ctx, -130, -46, 260, 92, 8);
    ctx.fill();
    ctx.fillStyle = '#ffd166';
    for (let i = 0; i < 5; i += 1) ctx.fillRect(-110 + i * 52, -36, 34, 20);
    ctx.fillStyle = '#e8ecf1';
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('NEON DRIFT', 0, 34);
    ctx.restore();
    // Tyre stacks.
    for (const t of tyreStacks) {
      ctx.fillStyle = '#14161a';
      ctx.beginPath();
      ctx.arc(t.x, t.y, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2c3038';
      ctx.beginPath();
      ctx.arc(t.x, t.y, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    // Trees.
    for (const t of trees) {
      ctx.fillStyle = '#123f1c';
      ctx.beginPath();
      ctx.arc(t.x + 4, t.y + 5, t.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2f7d3a';
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#57a75a';
      ctx.beginPath();
      ctx.arc(t.x - t.r * 0.25, t.y - t.r * 0.25, t.r * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawSkids(race) {
    ctx.lineCap = 'round';
    for (const m of race.skidMarks) {
      ctx.strokeStyle = `rgba(12, 12, 16, ${0.5 * m.life})`;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(m.x - Math.cos(m.angle) * 12, m.y - Math.sin(m.angle) * 12);
      ctx.lineTo(m.x + Math.cos(m.angle) * 12, m.y + Math.sin(m.angle) * 12);
      ctx.stroke();
    }
    for (const p of race.particles) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawCar(car, isPlayer) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    if (isPlayer) {
      ctx.fillStyle = 'rgba(255, 207, 61, 0.9)';
      ctx.beginPath();
      ctx.moveTo(0, -CAR.width / 2 - 22);
      ctx.lineTo(-9, -CAR.width / 2 - 8);
      ctx.lineTo(9, -CAR.width / 2 - 8);
      ctx.closePath();
      ctx.fill();
    }
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 4;
    ctx.fillStyle = car.color;
    roundRect(ctx, -CAR.length / 2, -CAR.width / 2, CAR.length, CAR.width, 6);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.fillStyle = car.dark;
    roundRect(ctx, -CAR.length / 2 + 4, -CAR.width / 2 + 3, CAR.length - 8, 5, 2);
    ctx.fill();
    roundRect(ctx, -CAR.length / 2 + 4, CAR.width / 2 - 8, CAR.length - 8, 5, 2);
    ctx.fill();
    // Cockpit + windshield.
    ctx.fillStyle = '#101826';
    roundRect(ctx, -6, -CAR.width / 2 + 5, 16, CAR.width - 10, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(180, 220, 255, 0.75)';
    roundRect(ctx, 8, -CAR.width / 2 + 6, 5, CAR.width - 12, 2);
    ctx.fill();
    // Rear wing and headlights.
    ctx.fillStyle = car.dark;
    ctx.fillRect(-CAR.length / 2 - 2, -CAR.width / 2, 4, CAR.width);
    ctx.fillStyle = '#fff6c9';
    ctx.fillRect(CAR.length / 2 - 3, -CAR.width / 2 + 3, 3, 4);
    ctx.fillRect(CAR.length / 2 - 3, CAR.width / 2 - 7, 3, 4);
    // Number.
    ctx.fillStyle = '#101826';
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(car.isPlayer ? '1' : car.name[0], -CAR.length / 2 + 12, 0);
    ctx.restore();
  }

  function drawMinimap(race, x, y, w, h) {
    const sx = w / (maxX - minX);
    const sy = h / (maxY - minY);
    const s = Math.min(sx, sy) * 0.94;
    const ox = x + (w - (maxX - minX) * s) / 2;
    const oy = y + (h - (maxY - minY) * s) / 2;
    ctx.fillStyle = 'rgba(10, 14, 22, 0.72)';
    roundRect(ctx, x - 8, y - 8, w + 16, h + 16, 10);
    ctx.fill();
    ctx.beginPath();
    for (let i = 0; i <= count; i += 4) {
      const p = pts[i % count];
      const px = ox + (p[0] - minX) * s;
      const py = oy + (p[1] - minY) * s;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.strokeStyle = '#8b95a7';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = '#22d3ee';
    ctx.lineWidth = 2;
    ctx.stroke();
    for (const car of race.cars) {
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.arc(ox + (car.x - minX) * s, oy + (car.y - minY) * s, car.isPlayer ? 6 : 4.5, 0, Math.PI * 2);
      ctx.fill();
      if (car.isPlayer) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = 'rgba(10, 14, 22, 0.72)';
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  function drawHUD(race, screen, best) {
    // Narrow windows (e.g. 480 px): draw the HUD in a virtual 760 px-wide space
    // scaled down, so panels and text never overlap or overflow. At >= 760 px
    // the scale is 1 and nothing changes.
    const u = Math.min(1, canvas.width / 760);
    ctx.save();
    ctx.scale(u, u);
    const W = canvas.width / u;
    const H = canvas.height / u;
    const player = race.player;
    const place = positions(race).get(player);
    // On the finish screen the car has stopped: show 0, and the final lap time
    // instead of a clock that kept running while rivals finished. (The old code
    // froze the speedometer at the finish speed while LAP TIME kept ticking.)
    const finished = screen === SCREEN_FINISHED;
    const kmh = finished ? 0 : Math.round(Math.abs(player.speed) * KMH_PER_PXS);
    const lapTimeShown = finished
      ? (race.lapTimes.length > 0 ? race.lapTimes[race.lapTimes.length - 1] : race.bestLap)
      : (race.raceTime - race.lapStartTime);
    ctx.textBaseline = 'alphabetic';
    // Top-left: lap + times.
    panel(18, 16, 250, 132);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#22d3ee';
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.fillText('NEON DRIFT CIRCUIT', 34, 40);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 40px system-ui, sans-serif';
    ctx.fillText(`LAP ${Math.min(player.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 34, 84);
    ctx.fillStyle = '#c8d2de';
    ctx.font = '600 16px system-ui, sans-serif';
    ctx.fillText(`LAP TIME  ${formatTime(lapTimeShown)}`, 34, 110);
    const bestShown = race.bestLap || best;
    ctx.fillText(`BEST LAP  ${bestShown > 0 ? formatTime(bestShown) : '--:--.--'}`, 34, 134);
    // Top-right: position + minimap.
    panel(W - 268, 16, 250, 56);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 34px system-ui, sans-serif';
    ctx.fillText(`P${place}/4`, W - 34, 54);
    ctx.fillStyle = '#c8d2de';
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('POSITION', W - 252, 40);
    ctx.fillText(`TIME ${formatTime(race.raceTime)}`, W - 252, 62);
    drawMinimap(race, W - 252, 92, 218, 130);
    // Bottom-right: speedometer + boost.
    panel(W - 268, H - 128, 250, 110);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 56px system-ui, sans-serif';
    ctx.fillText(String(kmh), W - 100, H - 58);
    ctx.fillStyle = '#c8d2de';
    ctx.font = '600 16px system-ui, sans-serif';
    ctx.fillText('km/h', W - 34, H - 58);
    ctx.fillText('SPEED', W - 252, H - 96);
    // Speed arc.
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(W - 48, H - 92, 26, Math.PI * 0.75, Math.PI * 2.25);
    ctx.stroke();
    ctx.strokeStyle = kmh > 200 ? '#ff4d6d' : '#22d3ee';
    ctx.beginPath();
    ctx.arc(W - 48, H - 92, 26, Math.PI * 0.75, Math.PI * 0.75 + Math.PI * 1.5 * Math.min(1, kmh / 260));
    ctx.stroke();
    // Boost bar.
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    roundRect(ctx, W - 252, H - 40, 218, 12, 6);
    ctx.fill();
    ctx.fillStyle = player.boostMeter > 25 ? '#7dff5e' : '#ff4d6d';
    roundRect(ctx, W - 252, H - 40, 218 * (player.boostMeter / 100), 12, 6);
    ctx.fill();
    ctx.fillStyle = '#c8d2de';
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('BOOST — SHIFT', W - 252, H - 48);
    // Bottom-left: controls, on a dark pill so the track underneath never eats
    // the text (the old 0.85-alpha bare text washed out over bright asphalt).
    const hint = 'WASD / ARROWS drive · SPACE brake · SHIFT boost · P pause · M sound';
    ctx.font = '600 14px system-ui, sans-serif';
    const hintW = ctx.measureText(hint).width;
    ctx.fillStyle = 'rgba(10, 14, 22, 0.72)';
    roundRect(ctx, 12, H - 38, hintW + 20, 26, 8);
    ctx.fill();
    ctx.fillStyle = '#e8ecf1';
    ctx.textAlign = 'left';
    ctx.fillText(hint, 22, H - 20);
    // Stuck against the wall at crawl speed: tell the player how to get out.
    // Drawn above the speedometer panel's top edge (H - 128), not at H - 64:
    // centred at W / 2 the text is ~290 px wide, so at narrow widths it ran
    // into the panel (at 480 px the panel starts at W - 268 = 492, the text
    // reached ~525). At H - 150 it clears the panel at every width.
    if (race.phase === 'race' && player.wallHit && player.speed < 40) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffcf3d';
      ctx.font = '700 22px system-ui, sans-serif';
      ctx.fillText('STUCK? Hold S to reverse out', W / 2, H - 150);
    }
    // Centre messages.
    if (race.phase === 'countdown') {
      // Countdown is 3 s; the shown number is its ceiling, so it changes exactly
      // when the beep for the next number sounds, and GO! appears at 0 — the old
      // code subtracted 0.6 s, so GO! showed 0.6 s early and beeps lagged 0.6 s.
      const n = Math.ceil(race.countdown);
      ctx.textAlign = 'center';
      ctx.fillStyle = n <= 1 ? '#7dff5e' : '#ffffff';
      ctx.font = '800 120px system-ui, sans-serif';
      ctx.fillText(n <= 0 ? 'GO!' : String(Math.max(1, n)), W / 2, H / 2 + 40);
    } else if (race.messageTime > 0 && race.message) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffcf3d';
      ctx.font = '800 64px system-ui, sans-serif';
      ctx.globalAlpha = Math.min(1, race.messageTime);
      ctx.fillText(race.message, W / 2, H / 2 - 120);
      ctx.globalAlpha = 1;
    }
    if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = 'rgba(8, 10, 16, 0.55)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 56px system-ui, sans-serif';
      ctx.fillText('PAUSED', W / 2, H / 2);
      ctx.fillStyle = '#c8d2de';
      ctx.font = '600 20px system-ui, sans-serif';
      ctx.fillText('Press P to resume', W / 2, H / 2 + 44);
    }
    ctx.restore();
  }

  function drawTitle(race, best) {
    const u = Math.min(1, canvas.width / 760);
    ctx.save();
    ctx.scale(u, u);
    const W = canvas.width / u;
    const H = canvas.height / u;
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(6, 10, 18, 0.25)');
    g.addColorStop(1, 'rgba(6, 10, 18, 0.82)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#22d3ee';
    ctx.font = '700 22px system-ui, sans-serif';
    ctx.fillText('A TOP-DOWN CIRCUIT RACER · 3 LAPS · 4 CARS', W / 2, H / 2 - 118);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 84px system-ui, sans-serif';
    ctx.fillText('NEON DRIFT', W / 2, H / 2 - 36);
    ctx.fillStyle = '#ffcf3d';
    ctx.font = '800 84px system-ui, sans-serif';
    ctx.fillText('CIRCUIT', W / 2, H / 2 + 48);
    ctx.fillStyle = '#e8ecf1';
    ctx.font = '600 22px system-ui, sans-serif';
    ctx.fillText('Out-brake the field. Mind the kerbs. Three laps, no excuses.', W / 2, H / 2 + 96);
    const pulse = 0.65 + 0.35 * Math.sin(performance.now() / 280);
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 26px system-ui, sans-serif';
    ctx.fillText('PRESS ENTER OR CLICK TO START', W / 2, H / 2 + 152);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#c8d2de';
    ctx.font = '600 17px system-ui, sans-serif';
    ctx.fillText('WASD / arrows — drive · SPACE — brake / reverse · SHIFT — boost · P — pause · M — sound', W / 2, H / 2 + 192);
    if (best > 0) ctx.fillText(`Best lap: ${formatTime(best)}`, W / 2, H / 2 + 222);
    ctx.restore();
  }

  function drawFinished(race) {
    const u = Math.min(1, canvas.width / 760);
    ctx.save();
    ctx.scale(u, u);
    const W = canvas.width / u;
    const H = canvas.height / u;
    ctx.fillStyle = 'rgba(6, 10, 18, 0.72)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffcf3d';
    ctx.font = '800 56px system-ui, sans-serif';
    ctx.fillText('RACE COMPLETE', W / 2, H / 2 - 150);
    const me = race.results.find((r) => r.isPlayer);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 26px system-ui, sans-serif';
    ctx.fillText(`You finished P${me ? me.place : '?'}/4 — ${formatTime(me && me.time)}`, W / 2, H / 2 - 104);
    const rowH = 44;
    const top = H / 2 - 64;
    const tableW = 460;
    const x0 = W / 2 - tableW / 2;
    race.results.forEach((r, i) => {
      const y = top + i * rowH;
      ctx.fillStyle = r.isPlayer ? 'rgba(255, 207, 61, 0.16)' : 'rgba(255,255,255,0.05)';
      roundRect(ctx, x0, y, tableW, rowH - 6, 8);
      ctx.fill();
      ctx.fillStyle = r.color;
      ctx.beginPath();
      ctx.arc(x0 + 30, y + (rowH - 6) / 2, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 20px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`${r.place}.  ${r.name}`, x0 + 52, y + 27);
      ctx.textAlign = 'right';
      ctx.fillText(r.time ? formatTime(r.time) : 'DNF', x0 + tableW - 18, y + 27);
    });
    ctx.fillStyle = '#c8d2de';
    ctx.font = '600 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`Best lap ${formatTime(race.bestLap)}  ·  Press ENTER to race again`, W / 2, top + race.results.length * rowH + 34);
    ctx.restore();
  }

  return {
    resize() {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.floor(canvas.clientWidth * dpr);
      canvas.height = Math.floor(canvas.clientHeight * dpr);
    },
    draw(race, screen, best) {
      const W = canvas.width;
      const H = canvas.height;
      // Camera: follow the player, eased; scale keeps ~1400 world px across the view.
      const scale = Math.max(W / 1500, H / 1000);
      const tx = race.player.x;
      const ty = race.player.y;
      race.cameraX += (tx - race.cameraX) * 0.12;
      race.cameraY += (ty - race.cameraY) * 0.12;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      // Grass beyond the world edge, so the void outside the circuit reads as grass.
      ctx.fillStyle = '#256b31';
      ctx.fillRect(0, 0, W, H);
      ctx.setTransform(scale, 0, 0, scale, W / 2 - race.cameraX * scale, H / 2 - race.cameraY * scale);
      drawWorld(race);
      drawSkids(race);
      // Cars furthest back first so the player draws on top.
      const order = [...race.cars].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
      for (const car of order) drawCar(car, car.isPlayer);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (screen === SCREEN_TITLE) drawTitle(race, best);
      else {
        drawHUD(race, screen, best);
        if (screen === SCREEN_FINISHED) drawFinished(race);
      }
    },
  };
}
