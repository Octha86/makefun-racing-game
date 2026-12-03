'use strict';
// Turbo Coast GP - a top-down coastal grand prix.
// Challenging circuit: a sharp hairpin, an S-chicane and a narrow cliff
// section, with a paddock of six team garages, crowded grandstands and a
// giant trackside monitor showing the live standings.
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = canvas.width, H = canvas.height;
const shot = new URLSearchParams(location.search).get('shot');

// ---- circuit definition -------------------------------------------------
// Control points of the closed centreline (world units). The shape gives a
// long start straight along the harbour, a tight hairpin at the lighthouse,
// a fast sweep, an S-chicane through the palms and a narrow cliff run.
const CONTROL = [
  [420, 1180], [980, 1220], [1560, 1200], [2050, 1120], [2320, 920],
  [2380, 660], [2240, 470], [1980, 430], [1880, 300], [2050, 180],
  [1900, 90], [1620, 150], [1400, 320], [1180, 250], [980, 380],
  [760, 300], [560, 430], [430, 650], [520, 880], [380, 1040],
];
function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [0, 1].map(i => 0.5 * ((2 * p1[i]) + (-p0[i] + p2[i]) * t +
    (2 * p0[i] - 5 * p1[i] + 4 * p2[i] - p3[i]) * t2 +
    (-p0[i] + 3 * p1[i] - 3 * p2[i] + p3[i]) * t3));
}
const SAMPLES = [];
for (let i = 0; i < CONTROL.length; i++) {
  const p0 = CONTROL[(i + CONTROL.length - 1) % CONTROL.length];
  const p1 = CONTROL[i], p2 = CONTROL[(i + 1) % CONTROL.length];
  const p3 = CONTROL[(i + 2) % CONTROL.length];
  for (let j = 0; j < 40; j++) SAMPLES.push(catmull(p0, p1, p2, p3, j / 40));
}
const SEG = [];
let TRACK_LEN = 0;
for (let i = 0; i < SAMPLES.length; i++) {
  const a = SAMPLES[i], b = SAMPLES[(i + 1) % SAMPLES.length];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  SEG.push({ a, b, len, start: TRACK_LEN });
  TRACK_LEN += len;
}
function wrapS(s) { return ((s % TRACK_LEN) + TRACK_LEN) % TRACK_LEN; }
// Half-width of the road: generous on the straight, tight on the cliff run.
function halfWidthAt(s) {
  const f = wrapS(s) / TRACK_LEN;
  if (f > 0.70 && f < 0.84) return 34;          // narrow cliff section
  if (f > 0.40 && f < 0.50) return 44;          // hairpin approach
  return 58;
}
function pointAt(s, lateral) {
  const d = wrapS(s);
  let lo = 0, hi = SEG.length - 1;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (SEG[mid].start + SEG[mid].len < d) lo = mid + 1; else hi = mid; }
  const seg = SEG[lo], t = seg.len ? (d - seg.start) / seg.len : 0;
  const x = seg.a[0] + (seg.b[0] - seg.a[0]) * t;
  const y = seg.a[1] + (seg.b[1] - seg.a[1]) * t;
  const ang = Math.atan2(seg.b[1] - seg.a[1], seg.b[0] - seg.a[0]);
  return { x: x + Math.cos(ang + Math.PI / 2) * lateral, y: y + Math.sin(ang + Math.PI / 2) * lateral, ang };
}
const BOOST_PADS = [0.16, 0.38, 0.58, 0.88].map(f => f * TRACK_LEN);

// ---- racers ---------------------------------------------------------------
const TEAMS = [
  { name: 'YOU', color: '#ffd23f', dark: '#8a6d00' },
  { name: 'NOVA', color: '#e63946', dark: '#7c1d26' },
  { name: 'ORCA', color: '#2a9d8f', dark: '#14524b' },
  { name: 'VEGA', color: '#4361ee', dark: '#22337c' },
  { name: 'SOL', color: '#f4845f', dark: '#8a3d22' },
  { name: 'MIRA', color: '#9b5de5', dark: '#4d2a73' },
];
const LAPS = 3;
function makeRacer(i) {
  return {
    team: TEAMS[i], isPlayer: i === 0,
    s: -40 - Math.floor(i / 2) * 64, lateral: (i % 2 ? 26 : -26),
    speed: 0, lap: 1, finished: false, finishTime: 0,
    skill: 0.92 + ((i * 37) % 10) * 0.012, wobble: i * 1.7, boost: 0,
  };
}
let racers = TEAMS.map((_, i) => makeRacer(i));
let raceTime = 0, state = 'countdown', countdown = 3.2, message = '';
const keys = {};
addEventListener('keydown', e => { keys[e.key.toLowerCase()] = true; if (e.key.startsWith('Arrow')) e.preventDefault(); });
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
canvas.addEventListener('pointerdown', () => { if (state === 'countdown') countdown = Math.min(countdown, 0.6); });

function standings() {
  return [...racers].sort((a, b) =>
    (b.finished - a.finished) || (a.finished ? a.finishTime - b.finishTime : 0) ||
    ((b.lap - 1) * TRACK_LEN + b.s) - ((a.lap - 1) * TRACK_LEN + a.s));
}
function updateRacer(r, dt) {
  const hw = halfWidthAt(r.s);
  const offRoad = Math.abs(r.lateral) > hw;
  let top = (r.isPlayer ? 430 : 408 * r.skill) * (offRoad ? 0.45 : 1);
  if (r.boost > 0) { top *= 1.45; r.boost -= dt; }
  if (r.isPlayer) {
    const up = keys.arrowup || keys.w, down = keys.arrowdown || keys.s;
    if (up) r.speed += 260 * dt;
    else if (down) r.speed -= 380 * dt;
    else r.speed -= 60 * dt;
    const steer = (keys.arrowleft || keys.a ? -1 : 0) + (keys.arrowright || keys.d ? 1 : 0);
    r.lateral += steer * (90 + r.speed * 0.55) * dt;
    r.lateral = Math.max(-hw - 46, Math.min(hw + 46, r.lateral));
  } else {
    r.speed += (top - r.speed) * Math.min(1, dt * 0.9);
    const target = Math.sin(raceTime * 0.35 + r.wobble) * hw * 0.55;
    r.lateral += (target - r.lateral) * Math.min(1, dt * 1.6);
  }
  r.speed = Math.max(0, Math.min(top, r.speed));
  const prev = r.s;
  r.s += r.speed * dt;
  for (const pad of BOOST_PADS) {
    if (prev < pad && r.s >= pad && Math.abs(r.lateral) < hw * 0.8) r.boost = 1.6;
  }
  if (r.s >= TRACK_LEN) {
    r.s -= TRACK_LEN; r.lap++;
    if (r.lap > LAPS && !r.finished) {
      r.finished = true; r.finishTime = raceTime;
      if (r.isPlayer) { state = 'finished'; }
    } else if (r.isPlayer) message = r.lap === LAPS ? 'FINAL LAP!' : 'LAP ' + r.lap;
  }
}
function update(dt) {
  if (state === 'countdown') {
    countdown -= dt;
    if (countdown <= 0) { state = 'racing'; message = 'GO!'; }
    return;
  }
  if (state !== 'racing' && state !== 'finished') return;
  raceTime += dt;
  for (const r of racers) if (!r.finished || !r.isPlayer) updateRacer(r, dt);
}

// ---- scenery ---------------------------------------------------------------
function drawWorld(cam) {
  ctx.save();
  ctx.translate(W / 2 - cam.x, H / 2 - cam.y);
  // sea and land
  ctx.fillStyle = '#1d7fa8'; ctx.fillRect(cam.x - W / 2, cam.y - H / 2, W, H);
  ctx.fillStyle = '#57a773';
  ctx.beginPath(); ctx.roundRect(120, -160, 2480, 1620, 220); ctx.fill();
  ctx.fillStyle = '#6cbf8a';
  ctx.beginPath(); ctx.roundRect(220, -60, 2280, 1420, 180); ctx.fill();
  // beach ring
  ctx.strokeStyle = '#eed9a4'; ctx.lineWidth = 26;
  ctx.beginPath(); ctx.roundRect(150, -130, 2420, 1560, 200); ctx.stroke();
  drawPaddock();
  drawGrandstand(760, 1330, 560, 0);
  drawGrandstand(2260, 240, 420, Math.PI / 2.4);
  drawTrack();
  drawMonitor(1180, 740);
  // palm trees scattered deterministically, kept clear of the circuit
  for (let i = 0; i < 140; i++) {
    const x = 260 + ((i * 733) % 2200), y = 40 + ((i * 389) % 1240);
    let clear = true;
    for (let j = 0; j < SAMPLES.length; j += 8) {
      if (Math.hypot(SAMPLES[j][0] - x, SAMPLES[j][1] - y) < 120) { clear = false; break; }
    }
    if (clear && !(x > 520 && x < 1780 && y > 560 && y < 1160)) drawPalm(x, y, 0.8 + (i % 5) * 0.12);
  }
  for (const r of racers) drawCar(r);
  ctx.restore();
}
function drawPalm(x, y, s) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(4, -18, 10, -30); ctx.stroke();
  ctx.strokeStyle = '#2e7d4f'; ctx.lineWidth = 4;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    ctx.beginPath(); ctx.moveTo(10, -30);
    ctx.quadraticCurveTo(10 + Math.cos(a) * 22, -30 + Math.sin(a) * 12 - 8,
      10 + Math.cos(a) * 34, -30 + Math.sin(a) * 18 + 4);
    ctx.stroke();
  }
  ctx.restore();
}
function drawTrack() {
  // kerbs then asphalt, segment by segment so the width can narrow
  for (const pass of [[16, '#e63946'], [0, '#3c4048']]) {
    for (let i = 0; i < SAMPLES.length; i += 2) {
      const a = SAMPLES[i], b = SAMPLES[(i + 2) % SAMPLES.length];
      const s = SEG[i].start;
      ctx.strokeStyle = pass[1];
      ctx.lineWidth = halfWidthAt(s) * 2 + pass[0];
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    }
  }
  // centre dashes
  ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 4; ctx.setLineDash([26, 30]);
  ctx.beginPath();
  SAMPLES.forEach((p, i) => i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]));
  ctx.closePath(); ctx.stroke(); ctx.setLineDash([]);
  // boost pads
  for (const pad of BOOST_PADS) {
    const p = pointAt(pad, 0);
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.ang);
    ctx.fillStyle = '#22d3ee';
    for (let k = -1; k <= 1; k++) {
      ctx.beginPath();
      ctx.moveTo(k * 26 - 12, -30); ctx.lineTo(k * 26 + 14, 0); ctx.lineTo(k * 26 - 12, 30);
      ctx.lineTo(k * 26 - 2, 0); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  // start / finish chequer line
  const sp = pointAt(0, 0), hw = halfWidthAt(0);
  ctx.save(); ctx.translate(sp.x, sp.y); ctx.rotate(sp.ang);
  for (let row = 0; row < 2; row++) for (let col = 0; col < 10; col++) {
    ctx.fillStyle = (row + col) % 2 ? '#111' : '#fff';
    ctx.fillRect(row * 14 - 14, -hw + col * (hw * 2 / 10), 14, hw * 2 / 10);
  }
  ctx.restore();
}

// Paddock: pit lane with six team garages behind the start straight.
function drawPaddock() {
  ctx.save();
  ctx.fillStyle = '#9aa3ad'; ctx.fillRect(560, 1010, 1180, 120);
  ctx.fillStyle = '#7d8791'; ctx.fillRect(560, 1118, 1180, 12);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 20px system-ui';
  ctx.fillText('PIT LANE', 580, 1096);
  TEAMS.forEach((team, i) => {
    const x = 600 + i * 188;
    ctx.fillStyle = '#e8edf2'; ctx.fillRect(x, 900, 168, 112);
    ctx.fillStyle = team.color; ctx.fillRect(x, 900, 168, 30);
    ctx.fillStyle = '#26313b'; ctx.fillRect(x + 18, 946, 132, 66);
    ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2;
    for (let d = 1; d < 5; d++) {
      ctx.beginPath(); ctx.moveTo(x + 18, 946 + d * 13); ctx.lineTo(x + 150, 946 + d * 13); ctx.stroke();
    }
    ctx.fillStyle = '#fff'; ctx.font = 'bold 19px system-ui'; ctx.textAlign = 'center';
    ctx.fillText(team.name + ' GARAGE', x + 84, 922);
    ctx.textAlign = 'left';
  });
  ctx.restore();
}
// Grandstand: tiered rows packed with spectators.
function drawGrandstand(x, y, width, rot) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
  ctx.fillStyle = '#cfd8e3'; ctx.fillRect(-width / 2, -46, width, 92);
  ctx.fillStyle = '#4361ee'; ctx.fillRect(-width / 2, -58, width, 16);
  const palette = ['#e63946', '#ffd23f', '#2a9d8f', '#f4845f', '#ffffff', '#9b5de5'];
  for (let row = 0; row < 5; row++) {
    ctx.fillStyle = row % 2 ? '#b9c6d4' : '#a7b7c9';
    ctx.fillRect(-width / 2, -38 + row * 17, width, 15);
    for (let i = 0; i < width / 13; i++) {
      const seed = (i * 31 + row * 57) % 97;
      if (seed < 12) continue;
      ctx.fillStyle = palette[seed % palette.length];
      ctx.beginPath();
      ctx.arc(-width / 2 + 8 + i * 13, -30 + row * 17, 4.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = '#fff'; ctx.font = 'bold 17px system-ui'; ctx.textAlign = 'center';
  ctx.fillText('TURBO COAST GRANDSTAND', 0, -62);
  ctx.textAlign = 'left';
  ctx.restore();
}
// Giant trackside monitor with the live standings.
function drawMonitor(x, y) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = '#39424e'; ctx.fillRect(-8, 60, 16, 90);
  ctx.fillStyle = '#101820'; ctx.fillRect(-190, -120, 380, 190);
  ctx.strokeStyle = '#22d3ee'; ctx.lineWidth = 5; ctx.strokeRect(-190, -120, 380, 190);
  ctx.fillStyle = '#22d3ee'; ctx.font = 'bold 26px system-ui';
  ctx.fillText('LIVE STANDINGS', -168, -86);
  standings().forEach((r, i) => {
    ctx.fillStyle = r.team.color; ctx.fillRect(-168, -66 + i * 24, 18, 15);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 19px system-ui';
    ctx.fillText((i + 1) + '. ' + r.team.name, -140, -52 + i * 24);
    ctx.font = '17px system-ui';
    ctx.fillText(r.finished ? 'FINISH' : 'LAP ' + Math.min(r.lap, LAPS) + '/' + LAPS, 70, -52 + i * 24);
  });
  ctx.restore();
}
function drawCar(r) {
  const p = pointAt(r.s, r.lateral);
  ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.ang);
  if (r.boost > 0) {
    ctx.fillStyle = 'rgba(34,211,238,.85)';
    ctx.beginPath(); ctx.moveTo(-30, -8); ctx.lineTo(-64 - Math.random() * 18, 0); ctx.lineTo(-30, 8); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = 'rgba(0,0,0,.3)';
  ctx.beginPath(); ctx.roundRect(-27, -13, 58, 30, 9); ctx.fill();
  ctx.fillStyle = '#16181d';
  for (const [wx, wy] of [[-18, -17], [16, -17], [-18, 11], [16, 11]]) ctx.fillRect(wx, wy, 15, 7);
  ctx.fillStyle = r.team.color;
  ctx.beginPath(); ctx.roundRect(-30, -14, 60, 28, 9); ctx.fill();
  ctx.fillStyle = r.team.dark; ctx.fillRect(-30, -14, 12, 28);
  ctx.fillStyle = '#dff3ff';
  ctx.beginPath(); ctx.roundRect(8, -9, 15, 18, 5); ctx.fill();
  ctx.fillStyle = '#14202b'; ctx.font = 'bold 12px system-ui'; ctx.textAlign = 'center';
  ctx.fillText(r.team.name, -8, 4); ctx.textAlign = 'left';
  ctx.restore();
}

// ---- HUD --------------------------------------------------------------------
function panel(x, y, w, h) {
  ctx.fillStyle = 'rgba(10,22,32,.78)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fill();
}
function drawHUD() {
  const me = racers[0], order = standings();
  const pos = order.indexOf(me) + 1;
  panel(18, 16, 300, 104);
  ctx.fillStyle = '#ffd23f'; ctx.font = 'bold 30px system-ui';
  ctx.fillText('TURBO COAST GP', 36, 54);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 22px system-ui';
  ctx.fillText('LAP ' + Math.min(me.lap, LAPS) + '/' + LAPS + '   POS ' + pos + '/6', 36, 92);
  // speedometer
  panel(W - 238, H - 150, 220, 132);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 52px system-ui'; ctx.textAlign = 'right';
  ctx.fillText(String(Math.round(me.speed * 0.62)), W - 92, H - 74);
  ctx.font = 'bold 20px system-ui'; ctx.fillText('km/h', W - 36, H - 74);
  ctx.fillStyle = me.boost > 0 ? '#22d3ee' : '#33505f';
  ctx.fillRect(W - 218, H - 44, 180, 14);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 15px system-ui'; ctx.textAlign = 'left';
  ctx.fillText(me.boost > 0 ? 'BOOST!' : 'BOOST PADS = SPEED', W - 218, H - 52);
  drawMinimap();
  if (state === 'countdown') {
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 44px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('TURBO COAST GP', W / 2, 240);
    ctx.font = '24px system-ui';
    ctx.fillText('3 laps - hairpin, chicane and the narrow cliff run', W / 2, 284);
    ctx.fillText('Arrows / WASD to drive - hit the cyan pads to boost', W / 2, 320);
    ctx.fillStyle = '#ffd23f'; ctx.font = 'bold 110px system-ui';
    ctx.fillText(String(Math.max(1, Math.ceil(countdown))), W / 2, 470);
    ctx.textAlign = 'left';
  } else if (message && state === 'racing') {
    ctx.fillStyle = '#ffd23f'; ctx.font = 'bold 54px system-ui'; ctx.textAlign = 'center';
    ctx.fillText(message, W / 2, 120); ctx.textAlign = 'left';
  }
  if (state === 'finished') drawPodium();
}
function drawMinimap() {
  const x = W - 292, y = 16, w = 274, h = 196;
  panel(x, y, w, h);
  const sx = v => x + 14 + (v / 2700) * (w - 28);
  const sy = v => y + 12 + ((v + 160) / 1620) * (h - 24);
  ctx.strokeStyle = '#e8edf2'; ctx.lineWidth = 5; ctx.beginPath();
  SAMPLES.forEach((p, i) => i ? ctx.lineTo(sx(p[0]), sy(p[1])) : ctx.moveTo(sx(p[0]), sy(p[1])));
  ctx.closePath(); ctx.stroke();
  for (const r of racers) {
    const p = pointAt(r.s, r.lateral);
    ctx.fillStyle = r.team.color;
    ctx.beginPath(); ctx.arc(sx(p.x), sy(p.y), r.isPlayer ? 7 : 5, 0, Math.PI * 2); ctx.fill();
    if (r.isPlayer) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); }
  }
}
function drawPodium() {
  ctx.fillStyle = 'rgba(6,16,24,.72)'; ctx.fillRect(0, 0, W, H);
  const order = standings();
  ctx.fillStyle = '#ffd23f'; ctx.font = 'bold 58px system-ui'; ctx.textAlign = 'center';
  ctx.fillText('FINISH - PODIUM', W / 2, 150);
  const heights = [190, 140, 105], xs = [W / 2, W / 2 - 240, W / 2 + 240];
  order.slice(0, 3).forEach((r, i) => {
    const top = 560 - heights[i];
    ctx.fillStyle = ['#ffd23f', '#c0c8d2', '#e09f5f'][i];
    ctx.fillRect(xs[i] - 95, top, 190, heights[i]);
    ctx.fillStyle = '#14202b'; ctx.font = 'bold 64px system-ui';
    ctx.fillText(String(i + 1), xs[i], top + 76);
    const saved = { s: r.s, lateral: r.lateral };
    ctx.save(); ctx.translate(xs[i], top - 44); ctx.scale(1.5, 1.5);
    ctx.fillStyle = r.team.color;
    ctx.beginPath(); ctx.roundRect(-30, -14, 60, 28, 9); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 13px system-ui';
    ctx.fillText(r.team.name, 0, 5); ctx.restore();
    void saved;
    ctx.fillStyle = '#fff'; ctx.font = 'bold 26px system-ui';
    ctx.fillText(r.team.name, xs[i], 606);
  });
  ctx.font = '22px system-ui'; ctx.fillStyle = '#d7e6f2';
  ctx.fillText(order.map((r, i) => (i + 1) + ' ' + r.team.name).join('    '), W / 2, 656);
  ctx.textAlign = 'left';
}
// ---- screenshot scenes --------------------------------------------------------
function setupShot(name) {
  state = 'racing'; raceTime = 74;
  const place = (frac, lap, speed) => racers.forEach((r, i) => {
    r.s = frac * TRACK_LEN - i * 90; r.lateral = (i % 2 ? 24 : -24);
    r.lap = lap; r.speed = speed - i * 14; r.boost = 0;
  });
  if (name === 'start') { state = 'countdown'; countdown = 3; racers = TEAMS.map((_, i) => makeRacer(i)); }
  if (name === 'play') { place(0.455, 2, 300); message = 'HAIRPIN!'; }
  if (name === 'boost') { place(0.16, 2, 470); racers[0].boost = 1.4; racers[0].lateral = 0; message = 'BOOST!'; }
  if (name === 'finish') {
    place(0.995, 3, 380);
    racers.forEach((r, i) => { r.finished = true; r.finishTime = 210 + i * 7; r.lap = LAPS + 1; });
    state = 'finished';
  }
}
if (shot) setupShot(shot);
let last = performance.now(), msgTimer = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!shot) update(dt);
  if (message && !shot) { msgTimer += dt; if (msgTimer > 2.2) { message = ''; msgTimer = 0; } }
  const me = racers[0], p = pointAt(Math.max(me.s, 0), me.lateral);
  drawWorld(shot === 'start' ? { x: 820, y: 1030 } : p);
  drawHUD();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
