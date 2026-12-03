// Turbo Coast GP — a top-down seaside grand prix.
// Three laps of a winding coastal circuit against five rival cars.
// Canvas 2D, no libraries, no network. Deterministic seeded scenery.

const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
let W = 0, H = 0, DPR = 1;
function resize() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth; H = window.innerHeight;
  cv.width = W * DPR; cv.height = H * DPR;
}
addEventListener('resize', resize); resize();

// ---------- seeded random ----------
let seed = 20261202;
function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }

// ---------- track: closed Catmull-Rom spline ----------
// v2 circuit: coastal sweep, tight hairpin, chicane, narrow bridge section.
const CTRL = [
  [0, -1500], [850, -1480], [1450, -1050], [1180, -520], [1520, -80],
  [1080, 180], [1420, 520], [1050, 900], [420, 760], [180, 1180],
  [-420, 1050], [-700, 560], [-420, 180], [-780, -120], [-520, -520],
  [-1050, -760], [-1480, -520], [-1520, -1050], [-820, -1300],
];
const N = 720;               // centerline samples
const ROAD = 150;            // road half-width
const pts = [];
for (let i = 0; i < N; i++) {
  const t = i / N * CTRL.length, k = Math.floor(t), f = t - k;
  const p = j => CTRL[(k + j + CTRL.length) % CTRL.length];
  const [p0, p1, p2, p3] = [p(-1), p(0), p(1), p(2)];
  const cr = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (-a + 3 * b - 3 * c + d) * f * f * f);
  pts.push({ x: cr(p0[0], p1[0], p2[0], p3[0]), y: cr(p0[1], p1[1], p2[1], p3[1]) });
}
for (let i = 0; i < N; i++) {
  const a = pts[(i + N - 1) % N], b = pts[(i + 1) % N];
  const dx = b.x - a.x, dy = b.y - a.y, m = Math.hypot(dx, dy) || 1;
  pts[i].tx = dx / m; pts[i].ty = dy / m;           // tangent
  pts[i].nx = -dy / m; pts[i].ny = dx / m;          // normal
  pts[i].ang = Math.atan2(dy, dx);
  // variable width: narrow through chicane + hairpin, wide on straights
  const u = i / N;
  const narrow = Math.exp(-Math.pow((u - 0.30) / 0.045, 2)) + Math.exp(-Math.pow((u - 0.63) / 0.04, 2));
  pts[i].w = ROAD - 52 * Math.min(1, narrow);
}
const BOOSTS = [90, 260, 430, 610];                 // boost pad sample indices
const LAPS = 3;

// scenery: palms, grandstands, beach umbrellas placed off-road
const palms = [], stands = [], umbs = [];
for (let i = 0; i < 260; i++) {
  const s = Math.floor(rnd() * N), side = rnd() < 0.5 ? -1 : 1, d = ROAD + 70 + rnd() * 420;
  palms.push({ x: pts[s].x + pts[s].nx * side * d, y: pts[s].y + pts[s].ny * side * d, r: 16 + rnd() * 20, a: rnd() * 6.28 });
}
for (const s of [8, 200, 380, 560]) {
  stands.push({ x: pts[s].x + pts[s].nx * (ROAD + 130), y: pts[s].y + pts[s].ny * (ROAD + 130), a: pts[s].ang });
}
for (let i = 0; i < 60; i++) {
  const s = Math.floor(rnd() * N), d = ROAD + 90 + rnd() * 300;
  umbs.push({ x: pts[s].x - pts[s].nx * d, y: pts[s].y - pts[s].ny * d, c: ['#ff5d5d', '#ffd166', '#4ecdc4', '#f78fb3'][i % 4] });
}

// ---------- cars ----------
const RIVALS = [
  { name: 'Mira', color: '#8e44ad', skill: 0.985 },
  { name: 'Kaito', color: '#2471a3', skill: 0.972 },
  { name: 'Sofia', color: '#e67e22', skill: 0.96 },
  { name: 'Bram', color: '#229954', skill: 0.948 },
  { name: 'Lena', color: '#c0392b', skill: 0.936 },
];
function makeCar(color, name, grid) {
  const s = (N - 14 - grid * 7 + N) % N, off = (grid % 2 ? 55 : -55);
  return {
    name, color, x: pts[s].x + pts[s].nx * off, y: pts[s].y + pts[s].ny * off,
    ang: pts[s].ang, vx: 0, vy: 0, prog: -14 - grid * 7, idx: s,
    lap: 1, lapStart: 0, best: 0, last: 0, finished: 0, boost: 0, off,
  };
}
let player, rivals, state, countT, raceT, msg, msgT, paused;
function reset() {
  player = makeCar('#f1c40f', 'You', 5);
  rivals = RIVALS.map((r, i) => { const c = makeCar(r.color, r.name, i); c.skill = r.skill; c.wob = rnd() * 6.28; return c; });
  state = 'title'; countT = 0; raceT = 0; msg = ''; msgT = 0; paused = false;
}
reset();

// ---------- input ----------
const keys = {};
addEventListener('keydown', e => {
  keys[e.code] = true;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.code === 'Enter' || e.code === 'Space') {
    if (state === 'title' || state === 'finish') startRace();
  }
  if (e.code === 'KeyP' && (state === 'race' || state === 'count')) paused = !paused;
  if (e.code === 'KeyR' && state !== 'title') startRace();
});
addEventListener('keyup', e => keys[e.code] = false);
let mouseSteer = 0, mouseGas = false;
cv.addEventListener('pointermove', e => { mouseSteer = (e.clientX / W - 0.5) * 2; });
cv.addEventListener('pointerdown', e => { mouseGas = true; if (state === 'title' || state === 'finish') startRace(); });
addEventListener('pointerup', () => mouseGas = false);

function startRace() {
  const keep = state;
  reset(); state = 'count'; countT = 3.999; raceT = 0;
  for (const c of [player, ...rivals]) c.lapStart = 0;
  void keep;
}

// nearest centerline sample near a car's last index
function nearest(c) {
  let best = c.idx, bd = 1e18;
  for (let d = -30; d <= 60; d++) {
    const i = (c.idx + d + N) % N;
    const dx = c.x - pts[i].x, dy = c.y - pts[i].y, q = dx * dx + dy * dy;
    if (q < bd) { bd = q; best = i; }
  }
  return { i: best, dist: Math.sqrt(bd) };
}
function advance(c) {
  const { i, dist } = nearest(c);
  let delta = i - c.idx;
  if (delta > N / 2) delta -= N; if (delta < -N / 2) delta += N;
  const before = Math.floor(c.prog / N);
  c.prog += delta; c.idx = i;
  const after = Math.floor(c.prog / N);
  if (after > before && c.prog > 0) {
    c.lap = after + 1;
    c.last = raceT - c.lapStart; c.lapStart = raceT;
    if (!c.best || c.last < c.best) c.best = c.last;
    if (c === player) {
      if (after >= LAPS) { state = 'finish'; }
      else showMsg(after === LAPS - 1 ? 'FINAL LAP!' : 'LAP ' + (after + 1));
    }
    if (after >= LAPS && !c.finished) c.finished = raceT;
  }
  return dist;
}
function showMsg(t) { msg = t; msgT = 2.2; }

// ---------- driving ----------
function drivePlayer(dt, auto) {
  const c = player;
  const speed = Math.hypot(c.vx, c.vy);
  let steer = 0, gas = 0, brake = 0, hand = false;
  if (auto) {
    const look = pts[(c.idx + 26) % N];
    const want = Math.atan2(look.y - c.y, look.x - c.x);
    let d = want - c.ang;
    while (d > Math.PI) d -= 6.283; while (d < -Math.PI) d += 6.283;
    steer = Math.max(-1, Math.min(1, d * 2.2));
    gas = Math.abs(d) > 0.85 && speed > 330 ? 0 : 1;
    brake = Math.abs(d) > 0.85 && speed > 330 ? 1 : 0;
  } else {
    if (keys.ArrowLeft || keys.KeyA) steer -= 1;
    if (keys.ArrowRight || keys.KeyD) steer += 1;
    if (mouseGas) steer += mouseSteer * 0.7;
    if (keys.ArrowUp || keys.KeyW || mouseGas) gas = 1;
    if (keys.ArrowDown || keys.KeyS) brake = 1;
    hand = !!keys.Space;
  }
  const dist = advance(c);
  const offRoad = dist > pts[c.idx].w - 18;
  c.ang += steer * dt * (hand ? 3.4 : 2.35) * Math.min(1, speed / 160 + 0.15) * (speed > 5 ? 1 : 0);
  const fx = Math.cos(c.ang), fy = Math.sin(c.ang);
  const fwd = c.vx * fx + c.vy * fy;
  const maxV = (offRoad ? 300 : 640) + (c.boost > 0 ? 260 : 0);
  if (gas && fwd < maxV) { c.vx += fx * 560 * dt; c.vy += fy * 560 * dt; }
  if (brake) {
    if (fwd > 30) { c.vx -= fx * 820 * dt; c.vy -= fy * 820 * dt; }
    else if (fwd > -170) { c.vx -= fx * 320 * dt; c.vy -= fy * 320 * dt; }
  }
  // grip: kill sideways velocity (less with handbrake = drift)
  const lx = -fy, ly = fx, lat = c.vx * lx + c.vy * ly;
  const grip = hand ? 2.2 : 9;
  c.vx -= lx * lat * Math.min(1, grip * dt);
  c.vy -= ly * lat * Math.min(1, grip * dt);
  const drag = offRoad ? 0.85 : 0.22;
  c.vx -= c.vx * drag * dt; c.vy -= c.vy * drag * dt;
  if (c.boost > 0) c.boost -= dt;
  c.x += c.vx * dt; c.y += c.vy * dt;
  // soft barrier far off the road
  const n2 = nearest(c);
  const lim = pts[n2.i].w + 130;
  if (n2.dist > lim) {
    const p = pts[n2.i], dx = c.x - p.x, dy = c.y - p.y, m = Math.hypot(dx, dy) || 1;
    c.x = p.x + dx / m * lim; c.y = p.y + dy / m * lim;
    c.vx *= 0.55; c.vy *= 0.55;
  }
  // boost pads
  for (const b of BOOSTS) {
    const p = pts[b];
    if (Math.hypot(c.x - p.x, c.y - p.y) < 85 && c.boost <= 0) { c.boost = 1.6; if (!auto) showMsg('BOOST!'); }
  }
  c.speed = Math.hypot(c.vx, c.vy);
  c.offRoad = offRoad;
}
function driveRival(c, dt) {
  // follow the centerline with a personal offset; slow for curvature
  const ahead = pts[(c.idx + 30) % N], here = pts[c.idx];
  let bend = Math.abs(ahead.ang - here.ang);
  if (bend > Math.PI) bend = 6.283 - bend;
  let target = 615 * c.skill * (1 - Math.min(0.52, bend * 1.15));
  const gap = player.prog - c.prog;                    // gentle rubber-banding
  target *= 1 + Math.max(-0.05, Math.min(0.07, gap / 9000));
  c.wob += dt * 0.7;
  const lane = Math.sin(c.wob) * 62;
  const look = pts[(c.idx + 22) % N];
  const tx = look.x + look.nx * lane, ty = look.y + look.ny * lane;
  const want = Math.atan2(ty - c.y, tx - c.x);
  let d = want - c.ang;
  while (d > Math.PI) d -= 6.283; while (d < -Math.PI) d += 6.283;
  c.ang += Math.max(-2.6 * dt, Math.min(2.6 * dt, d * 4 * dt));
  const sp = Math.hypot(c.vx, c.vy);
  const ns = sp + Math.max(-700 * dt, Math.min(430 * dt, target - sp));
  c.vx = Math.cos(c.ang) * ns; c.vy = Math.sin(c.ang) * ns;
  c.x += c.vx * dt; c.y += c.vy * dt;
  advance(c);
  c.speed = ns;
}
function position() {
  return 1 + rivals.filter(r => r.prog > player.prog).length;
}

// ---------- drawing ----------
function carShape(c) {
  ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.ang);
  ctx.fillStyle = 'rgba(0,0,0,.28)';
  ctx.beginPath(); ctx.ellipse(4, 6, 34, 17, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#16181d';                            // tyres
  for (const [tx, ty] of [[17, -16], [17, 16], [-18, -16], [-18, 16]]) ctx.fillRect(tx - 8, ty - 5, 16, 10);
  ctx.fillStyle = c.color;                              // body
  ctx.beginPath();
  ctx.moveTo(34, 0); ctx.lineTo(20, -13); ctx.lineTo(-8, -15); ctx.lineTo(-30, -11);
  ctx.lineTo(-34, 0); ctx.lineTo(-30, 11); ctx.lineTo(-8, 15); ctx.lineTo(20, 13);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.85)';              // stripe
  ctx.fillRect(-30, -3.5, 60, 7);
  ctx.fillStyle = '#1d2b3a';                            // cockpit
  ctx.beginPath(); ctx.ellipse(-2, 0, 13, 8.5, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = c.color;                              // rear wing
  ctx.fillRect(-38, -19, 9, 38);
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(-38, -19, 9, 5); ctx.fillRect(-38, 14, 9, 5);
  if (c.boost > 0) {                                    // boost flame
    ctx.fillStyle = 'rgba(80,200,255,.85)';
    ctx.beginPath(); ctx.moveTo(-38, -7); ctx.lineTo(-72 - Math.random() * 22, 0); ctx.lineTo(-38, 7); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}
function drawWorld(camX, camY, zoom) {
  ctx.save();
  ctx.translate(W / 2, H / 2); ctx.scale(zoom, zoom); ctx.translate(-camX, -camY);
  const view = Math.max(W, H) / zoom + 500;
  // sea
  const sea = ctx.createLinearGradient(camX - view, camY - view, camX + view, camY + view);
  sea.addColorStop(0, '#1280b8'); sea.addColorStop(0.55, '#0d6ea8'); sea.addColorStop(1, '#0a5a8c');
  ctx.fillStyle = sea;
  ctx.fillRect(camX - view, camY - view, view * 2, view * 2);
  ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.lineWidth = 5;
  for (let i = 0; i < 46; i++) {
    const wx = camX - view + ((i * 733) % (view * 2)), wy = camY - view + ((i * 389) % (view * 2));
    ctx.beginPath(); ctx.arc(wx, wy, 42, 0.3, 2.4); ctx.stroke();
  }
  // island: fat stroke under the track = sand, then grass
  const stroke = (width, style) => {
    ctx.strokeStyle = style; ctx.lineWidth = width; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i <= N; i++) ctx.lineTo(pts[i % N].x, pts[i % N].y);
    ctx.stroke();
  };
  stroke(ROAD * 2 + 560, '#ecd28f');                    // sand
  stroke(ROAD * 2 + 330, '#57b368');                    // grass
  stroke(ROAD * 2 + 300, '#4da85e');
  // road surface as variable-width ribbon (kerb underlay, then asphalt)
  const ribbon = (extra, styleFn) => {
    for (let i = 0; i < N; i += 3) {
      const a = pts[i], b = pts[(i + 3) % N];
      ctx.fillStyle = styleFn(i);
      ctx.beginPath();
      ctx.moveTo(a.x + a.nx * (a.w + extra), a.y + a.ny * (a.w + extra));
      ctx.lineTo(b.x + b.nx * (b.w + extra), b.y + b.ny * (b.w + extra));
      ctx.lineTo(b.x - b.nx * (b.w + extra), b.y - b.ny * (b.w + extra));
      ctx.lineTo(a.x - a.nx * (a.w + extra), a.y - a.ny * (a.w + extra));
      ctx.closePath(); ctx.fill();
    }
  };
  ribbon(14, i => (i / 18 | 0) % 2 ? '#e33f3f' : '#f6f6f6');   // kerbs
  ribbon(0, () => '#3c4149');                                   // asphalt
  ribbon(-9, () => '#454b55');
  // centre dashes
  ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 7; ctx.setLineDash([46, 54]);
  ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i <= N; i++) ctx.lineTo(pts[i % N].x, pts[i % N].y);
  ctx.stroke(); ctx.setLineDash([]);
  // boost pads
  for (const b of BOOSTS) {
    const p = pts[b];
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.ang);
    ctx.fillStyle = 'rgba(64,200,255,.8)';
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.moveTo(-40 + k * 34, -52); ctx.lineTo(-8 + k * 34, 0); ctx.lineTo(-40 + k * 34, 52);
      ctx.lineTo(-24 + k * 34, 0); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  // start/finish checker line + gantry
  const s0 = pts[0];
  ctx.save(); ctx.translate(s0.x, s0.y); ctx.rotate(s0.ang);
  for (let r = 0; r < 4; r++) for (let cix = 0; cix < 12; cix++) {
    ctx.fillStyle = (r + cix) % 2 ? '#111' : '#fff';
    ctx.fillRect(-16 + r * 8, -ROAD + cix * (ROAD * 2 / 12), 8, ROAD * 2 / 12);
  }
  ctx.fillStyle = '#20303f';
  ctx.fillRect(-14, -ROAD - 46, 28, 40); ctx.fillRect(-14, ROAD + 6, 28, 40);
  ctx.fillStyle = '#f1c40f'; ctx.fillRect(-16, -ROAD - 52, 32, ROAD * 2 + 104);
  ctx.fillStyle = '#20303f'; ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.save(); ctx.rotate(Math.PI / 2); ctx.fillText('TURBO COAST GP', 0, 0); ctx.restore();
  ctx.restore();
  // ---- paddock & pit lane beside the start straight ----
  {
    const p0 = pts[6];
    ctx.save(); ctx.translate(p0.x, p0.y); ctx.rotate(p0.ang);
    ctx.fillStyle = '#5b6672'; ctx.fillRect(-620, ROAD + 58, 1240, 64);      // pit lane
    ctx.fillStyle = '#f6f6f6';
    for (let i = 0; i < 20; i++) ctx.fillRect(-610 + i * 62, ROAD + 86, 34, 7);
    ctx.fillStyle = '#39424d'; ctx.fillRect(-640, ROAD + 122, 1280, 190);    // paddock apron
    const teams = ['#f1c40f', '#8e44ad', '#2471a3', '#e67e22', '#229954', '#c0392b'];
    for (let g = 0; g < 6; g++) {
      const gx = -600 + g * 205;
      ctx.fillStyle = '#dfe6ee'; ctx.fillRect(gx, ROAD + 150, 180, 132);     // garage
      ctx.fillStyle = teams[g]; ctx.fillRect(gx, ROAD + 150, 180, 34);       // team banner
      ctx.fillStyle = '#20303f'; ctx.font = 'bold 21px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.fillText('TEAM ' + (g + 1), gx + 90, ROAD + 168);
      ctx.fillStyle = '#2b3540'; ctx.fillRect(gx + 22, ROAD + 196, 136, 86); // open bay
      ctx.fillStyle = teams[g]; ctx.fillRect(gx + 52, ROAD + 232, 76, 26);   // car inside
      ctx.fillStyle = '#fff'; ctx.fillRect(gx + 82, ROAD + 240, 16, 10);
      for (let t = 0; t < 4; t++) {                                          // tyre stacks
        ctx.fillStyle = '#16181d';
        ctx.beginPath(); ctx.arc(gx + 16 + t * 4, ROAD + 300 - t * 13, 13, 0, 6.29); ctx.fill();
      }
    }
    ctx.fillStyle = '#fff'; ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.fillText('PADDOCK', 0, ROAD + 140);
    ctx.restore();
  }
  // ---- big trackside monitor: live standings ----
  for (const mi of [26, 330]) {
    const mp = pts[mi];
    ctx.save();
    ctx.translate(mp.x + mp.nx * (ROAD + 240), mp.y + mp.ny * (ROAD + 240));
    ctx.rotate(mp.ang);
    ctx.fillStyle = '#20303f'; ctx.fillRect(-16, 96, 32, 120);               // mast
    ctx.fillStyle = '#101820'; ctx.fillRect(-215, -150, 430, 252);           // screen frame
    ctx.fillStyle = '#0b2a44'; ctx.fillRect(-200, -135, 400, 222);
    ctx.fillStyle = '#ffd166'; ctx.font = 'bold 30px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.fillText('LIVE  LAP ' + Math.min(LAPS, player.lap) + '/' + LAPS, 0, -106);
    const order = [player, ...rivals].slice().sort((a, b) => b.prog - a.prog);
    order.forEach((c, i) => {
      const y = -66 + i * 29;
      ctx.fillStyle = c.color; ctx.fillRect(-188, y - 11, 26, 22);
      ctx.fillStyle = c === player ? '#ffd166' : '#fff';
      ctx.font = 'bold 23px system-ui, sans-serif'; ctx.textAlign = 'left';
      ctx.fillText((i + 1) + '. ' + c.name, -150, y);
      ctx.textAlign = 'right';
      ctx.fillText(c.finished ? fmt(c.finished) : 'LAP ' + Math.min(LAPS, c.lap), 188, y);
    });
    ctx.restore();
  }
  // grandstands: bigger, packed with spectators and flags
  for (const st of stands) {
    ctx.save(); ctx.translate(st.x, st.y); ctx.rotate(st.a);
    ctx.fillStyle = '#6e7b8c'; ctx.fillRect(-210, -78, 420, 156);
    for (let row = 0; row < 7; row++) {
      ctx.fillStyle = row % 2 ? '#8494a8' : '#77879c';
      ctx.fillRect(-210, -70 + row * 20, 420, 18);
      for (let i = 0; i < 46; i++) {
        ctx.fillStyle = ['#ff6b6b', '#ffd166', '#4ecdc4', '#f7f7f7', '#5b8def', '#f78fb3'][(i + row * 3) % 6];
        ctx.beginPath();
        ctx.arc(-198 + i * 8.8 + (row % 2) * 4, -61 + row * 20, 3.6, 0, 6.29); ctx.fill();
      }
    }
    ctx.fillStyle = '#e33f3f'; ctx.fillRect(-222, -98, 444, 22);             // roof
    for (let f = 0; f < 7; f++) {                                            // flags
      const fx = -190 + f * 63;
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(fx, -98); ctx.lineTo(fx, -140); ctx.stroke();
      ctx.fillStyle = ['#ffd166', '#4ecdc4', '#ff6b6b'][f % 3];
      ctx.beginPath(); ctx.moveTo(fx, -140); ctx.lineTo(fx + 34, -130); ctx.lineTo(fx, -120); ctx.fill();
    }
    ctx.restore();
  }
  // umbrellas + palms
  for (const u of umbs) {
    ctx.fillStyle = u.c;
    ctx.beginPath(); ctx.arc(u.x, u.y, 24, 0, 6.29); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    ctx.beginPath(); ctx.arc(u.x, u.y, 10, 0, 6.29); ctx.fill();
  }
  for (const p of palms) {
    if (Math.abs(p.x - camX) > view || Math.abs(p.y - camY) > view) continue;
    ctx.strokeStyle = '#2e8b4f'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    for (let k = 0; k < 6; k++) {
      const a = p.a + k * 1.047;
      ctx.beginPath(); ctx.moveTo(p.x, p.y);
      ctx.quadraticCurveTo(p.x + Math.cos(a) * p.r * 0.7, p.y + Math.sin(a) * p.r * 0.7 - 6,
        p.x + Math.cos(a) * p.r * 1.25, p.y + Math.sin(a) * p.r * 1.25 + 9);
      ctx.stroke();
    }
    ctx.fillStyle = '#8a5a33';
    ctx.beginPath(); ctx.arc(p.x, p.y, 6, 0, 6.29); ctx.fill();
  }
  for (const r of rivals) carShape(r);
  carShape(player);
  ctx.restore();
}
function fmt(t) {
  if (!t) return '--:--.-';
  const m = Math.floor(t / 60), s = t - m * 60;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
}
function panel(x, y, w, h) {
  ctx.fillStyle = 'rgba(10,24,38,.78)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 2; ctx.stroke();
}
function drawHUD() {
  ctx.textBaseline = 'middle';
  panel(18, 16, 252, 104);
  ctx.fillStyle = '#fff'; ctx.textAlign = 'left';
  ctx.font = '800 40px system-ui, sans-serif';
  ctx.fillText('LAP ' + Math.min(LAPS, player.lap) + '/' + LAPS, 36, 50);
  ctx.font = '600 21px system-ui, sans-serif'; ctx.fillStyle = '#bfe3ff';
  ctx.fillText('Time ' + fmt(raceT) + '   Best ' + fmt(player.best), 36, 94);
  panel(W - 218, 16, 200, 104);
  ctx.textAlign = 'center'; ctx.fillStyle = '#ffd166';
  ctx.font = '800 52px system-ui, sans-serif';
  ctx.fillText('P' + position(), W - 118, 56);
  ctx.font = '600 19px system-ui, sans-serif'; ctx.fillStyle = '#bfe3ff';
  ctx.fillText('of 6 racers', W - 118, 98);
  // speedometer
  const kmh = Math.round((player.speed || 0) * 0.36);
  panel(W - 238, H - 148, 220, 130);
  ctx.fillStyle = '#fff'; ctx.font = '800 58px system-ui, sans-serif';
  ctx.fillText(String(kmh), W - 128, H - 102);
  ctx.font = '600 19px system-ui, sans-serif'; ctx.fillStyle = '#bfe3ff';
  ctx.fillText('km/h', W - 128, H - 62);
  ctx.fillStyle = 'rgba(255,255,255,.22)';
  ctx.fillRect(W - 218, H - 44, 180, 12);
  ctx.fillStyle = player.boost > 0 ? '#40c8ff' : '#ffd166';
  ctx.fillRect(W - 218, H - 44, 180 * Math.min(1, kmh / 380), 12);
  // minimap
  const mw = 210, mh = 190, mx = 18, my = H - mh - 18;
  panel(mx, my, mw, mh);
  const sx = v => mx + mw / 2 + v * 0.052, sy = v => my + mh / 2 + v * 0.052;
  ctx.strokeStyle = '#e8f4ff'; ctx.lineWidth = 5; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(sx(pts[0].x), sy(pts[0].y));
  for (let i = 6; i <= N; i += 6) ctx.lineTo(sx(pts[i % N].x), sy(pts[i % N].y));
  ctx.stroke();
  for (const r of rivals) {
    ctx.fillStyle = r.color;
    ctx.beginPath(); ctx.arc(sx(r.x), sy(r.y), 5, 0, 6.29); ctx.fill();
  }
  ctx.fillStyle = '#ffd166'; ctx.strokeStyle = '#20303f'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(sx(player.x), sy(player.y), 7, 0, 6.29); ctx.fill(); ctx.stroke();
  if (msgT > 0) {
    ctx.textAlign = 'center'; ctx.fillStyle = '#ffd166';
    ctx.font = '900 64px system-ui, sans-serif';
    ctx.strokeStyle = 'rgba(10,24,38,.85)'; ctx.lineWidth = 10;
    ctx.strokeText(msg, W / 2, H * 0.24); ctx.fillText(msg, W / 2, H * 0.24);
  }
  if (player.offRoad && state === 'race') {
    ctx.textAlign = 'center'; ctx.fillStyle = '#ff9f6e';
    ctx.font = '700 24px system-ui, sans-serif';
    ctx.fillText('OFF TRACK — grip lost!', W / 2, H - 36);
  }
}
function drawTitle() {
  drawWorld(0, -100, Math.min(W, H) / 3900);
  ctx.fillStyle = 'rgba(6,26,42,.45)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd166'; ctx.font = '900 84px system-ui, sans-serif';
  ctx.strokeStyle = 'rgba(10,24,38,.9)'; ctx.lineWidth = 14;
  ctx.strokeText('TURBO COAST GP', W / 2, H * 0.2);
  ctx.fillText('TURBO COAST GP', W / 2, H * 0.2);
  ctx.fillStyle = '#fff'; ctx.font = '600 27px system-ui, sans-serif';
  ctx.fillText('Three laps of the seaside circuit against five rivals', W / 2, H * 0.2 + 64);
  panel(W / 2 - 330, H * 0.52, 660, 196);
  ctx.font = '600 24px system-ui, sans-serif'; ctx.fillStyle = '#eaf6ff';
  const lines = [
    '↑ / W accelerate    ↓ / S brake & reverse',
    '← → / A D steer    SPACE handbrake drift',
    'Hold mouse to drive, move it to steer',
    'Hit the blue boost pads. P pause · R restart',
  ];
  lines.forEach((l, i) => ctx.fillText(l, W / 2, H * 0.52 + 42 + i * 40));
  ctx.fillStyle = '#ffd166'; ctx.font = '800 34px system-ui, sans-serif';
  ctx.fillText('Press ENTER or click to race', W / 2, H * 0.52 + 252);
}
function drawFinish() {
  drawWorld(player.x, player.y, 0.62);
  ctx.fillStyle = 'rgba(6,26,42,.55)'; ctx.fillRect(0, 0, W, H);
  const order = [player, ...rivals].slice().sort((a, b) => b.prog - a.prog);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd166'; ctx.font = '900 72px system-ui, sans-serif';
  ctx.strokeStyle = 'rgba(10,24,38,.9)'; ctx.lineWidth = 12;
  const head = position() === 1 ? '🏆 YOU WIN!' : 'FINISH — P' + position();
  ctx.strokeText(head, W / 2, H * 0.16); ctx.fillText(head, W / 2, H * 0.16);
  panel(W / 2 - 300, H * 0.26, 600, 330);
  ctx.font = '700 27px system-ui, sans-serif';
  order.forEach((c, i) => {
    const y = H * 0.26 + 44 + i * 48;
    ctx.fillStyle = c.color;
    ctx.beginPath(); ctx.arc(W / 2 - 240, y, 14, 0, 6.29); ctx.fill();
    ctx.textAlign = 'left'; ctx.fillStyle = c === player ? '#ffd166' : '#fff';
    ctx.fillText((i + 1) + '.  ' + c.name, W / 2 - 205, y);
    ctx.textAlign = 'right'; ctx.fillStyle = '#bfe3ff';
    ctx.fillText(c === player ? fmt(raceT) : (c.finished ? fmt(c.finished) : 'racing…'), W / 2 + 255, y);
    ctx.textAlign = 'center';
  });
  ctx.fillStyle = '#fff'; ctx.font = '600 24px system-ui, sans-serif';
  ctx.fillText('Best lap ' + fmt(player.best) + '   ·   Press ENTER to race again', W / 2, H * 0.26 + 386);
}

// ---------- main loop ----------
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - last) / 1000); last = now;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (!paused) step(dt);
  render();
}
function step(dt) {
  if (msgT > 0) msgT -= dt;
  if (state === 'count') {
    countT -= dt;
    if (countT <= 0) { state = 'race'; showMsg('GO!'); }
  } else if (state === 'race') {
    raceT += dt;
    drivePlayer(dt, false);
    for (const r of rivals) driveRival(r, dt);
  } else if (state === 'title') {
    // attract mode: everyone cruises the circuit behind the title
    drivePlayer(dt, true);
    for (const r of rivals) driveRival(r, dt);
  }
}
function render() {
  if (state === 'title') { drawTitle(); return; }
  if (state === 'finish') { drawFinish(); return; }
  const zoom = Math.min(W, H) / 1150;
  const lookX = player.x + player.vx * 0.32, lookY = player.y + player.vy * 0.32;
  drawWorld(lookX, lookY, zoom);
  drawHUD();
  if (state === 'count') {
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffd166'; ctx.font = '900 150px system-ui, sans-serif';
    ctx.strokeStyle = 'rgba(10,24,38,.9)'; ctx.lineWidth = 18;
    const n = String(Math.ceil(countT));
    ctx.strokeText(n, W / 2, H * 0.38); ctx.fillText(n, W / 2, H * 0.38);
  }
  if (paused) {
    ctx.fillStyle = 'rgba(6,26,42,.55)'; ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
    ctx.font = '800 56px system-ui, sans-serif';
    ctx.fillText('PAUSED — P to resume', W / 2, H / 2);
  }
}

// ---------- staged screenshot scenes (?shot=start|play|boost|finish) ----------
const shot = new URLSearchParams(location.search).get('shot');
if (shot) {
  const sim = (seconds, auto) => {
    const dt = 1 / 60;
    for (let t = 0; t < seconds; t += dt) {
      raceT += dt;
      drivePlayer(dt, auto);
      for (const r of rivals) driveRival(r, dt);
    }
  };
  if (shot === 'start') {
    sim(14, true); state = 'title';
  } else if (shot === 'play') {
    state = 'race'; sim(26, true); showMsg('LAP 2'); msgT = 9;
  } else if (shot === 'boost') {
    state = 'race'; sim(38, true);
    // place the player just before a boost pad at speed for the shot
    const b = BOOSTS[1], p = pts[(b - 16 + N) % N];
    player.x = p.x; player.y = p.y; player.idx = (b - 16 + N) % N;
    player.ang = p.ang; player.vx = Math.cos(p.ang) * 600; player.vy = Math.sin(p.ang) * 600;
    sim(0.55, true); showMsg('BOOST!'); msgT = 9;
  } else if (shot === 'finish') {
    state = 'race'; sim(95, true);
    player.prog = LAPS * N + 40; state = 'finish';
    rivals.forEach((r, i) => { r.prog = LAPS * N - 60 - i * 130; r.finished = raceT + 2.4 + i * 1.7; });
  }
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  render();
} else {
  requestAnimationFrame(frame);
}
