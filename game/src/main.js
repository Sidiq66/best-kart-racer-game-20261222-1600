// Marigold Bay Kart Cup — an original sunset-harbour kart racer.
// Eight karts, three laps, item crates, drifting and a finish gantry,
// rendered as a pseudo-3D road on a 2D canvas. Static files only:
// no network requests, no libraries, every sound and sprite synthesised.
//
// Controls: arrows / WASD drive, SPACE uses the held item, SHIFT drifts
// (release for a mini-boost), P pauses, R restarts, M mutes. Mouse clicks
// the menu buttons and can hold either side of the screen to steer;
// touch buttons appear on touch devices.

import { drawKart, drawItemBox, drawPeel, drawScenery, rr, shade } from './art.js';
import { ensureAudio, setEngine, toggleMute, isMuted, sfx } from './audio.js';

const W = 1280, H = 720;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const SEG_LEN = 200;              // world units per road segment
const RUMBLE = 3;                 // segments per rumble-strip colour swap
const ROAD_W = 2100;              // road half-width in world units
const CAM_H = 1150;               // camera height
const CAM_DEPTH = 0.84;           // 1 / tan(fieldOfView / 2)
const PLAYER_Z = CAM_H * CAM_DEPTH;
const DRAW_DIST = 170;            // segments drawn ahead
const FOG_DENSITY = 4.2;
const MAX_SPEED = 11200;          // world units per second
const BOOST_SPEED = 14400;
const OFFROAD_LIMIT = 4300;
const TOTAL_LAPS = 3;
const CENTRIFUGAL = 0.30;

const PLAYER = { name: 'You', number: 7, color: '#e63946', suit: '#1d3557', helmet: '#e63946' };
const RIVALS = [
  { name: 'Juno',    number: 3,  color: '#4361ee', suit: '#14213d', helmet: '#4361ee', skill: 0.935 },
  { name: 'Bramble', number: 5,  color: '#2a9d8f', suit: '#264653', helmet: '#2a9d8f', skill: 0.925 },
  { name: 'Taffy',   number: 9,  color: '#ff5d8f', suit: '#590d22', helmet: '#ff8fab', skill: 0.915 },
  { name: 'Milo',    number: 2,  color: '#ffb703', suit: '#7f4f24', helmet: '#ffb703', skill: 0.905 },
  { name: 'Sorrel',  number: 11, color: '#8338ec', suit: '#3a0ca3', helmet: '#8338ec', skill: 0.895 },
  { name: 'Pepper',  number: 4,  color: '#fb8500', suit: '#6a040f', helmet: '#fb8500', skill: 0.885 },
  { name: 'Wren',    number: 8,  color: '#06d6a0', suit: '#073b4c', helmet: '#06d6a0', skill: 0.875 },
];

const ITEMS = {
  boost:  { label: 'Sunburst Boost', icon: '»', color: '#fb8500', blurb: 'a fiery burst of speed' },
  shield: { label: 'Bubble Shield',  icon: '◎', color: '#118ab2', blurb: 'blocks one spin-out' },
  peel:   { label: 'Marigold Peel',  icon: '✿', color: '#ffb703', blurb: 'dropped behind you' },
  star:   { label: 'Comet Star',     icon: '★', color: '#8338ec', blurb: 'fast and untouchable' },
};
const ITEM_KEYS = Object.keys(ITEMS);

// Deterministic RNG so scenery and screenshot scenes are stable.
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
const overlap = (x1, w1, x2, w2, pct = 1) => {
  const h1 = (w1 * pct) / 2, h2 = (w2 * pct) / 2;
  return !(x1 + h1 < x2 - h2 || x1 - h1 > x2 + h2);
};
function fmtTime(sec) {
  if (!isFinite(sec) || sec == null) return '--:--.-';
  const m = Math.floor(sec / 60), s = sec - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}
const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

// ---------------------------------------------------------------- track ---
const segments = [];
let trackLength = 0;
const itemRows = [];   // { z, boxes: [{lane, active, respawn}] }
let minimapPts = [];

function lastY() { return segments.length === 0 ? 0 : segments[segments.length - 1].p2.world.y; }

function addSegment(curve, y) {
  const n = segments.length;
  segments.push({
    index: n,
    curve,
    p1: { world: { x: 0, y: lastY(), z: n * SEG_LEN }, camera: {}, screen: {} },
    p2: { world: { x: 0, y, z: (n + 1) * SEG_LEN }, camera: {}, screen: {} },
    sprites: [],
    fog: 0, clip: 0, looped: false,
    checker: n < 2,
    startLine: n >= 2 && n < 4,
  });
}
function addRoad(enter, hold, leave, curve, y = 0) {
  const startY = lastY();
  const endY = startY + y * SEG_LEN;
  const total = enter + hold + leave;
  for (let n = 0; n < enter; n++) addSegment(curve * (n / enter), lerp(startY, endY, n / total));
  for (let n = 0; n < hold; n++) addSegment(curve, lerp(startY, endY, (enter + n) / total));
  for (let n = 0; n < leave; n++) addSegment(curve * (1 - n / leave), lerp(startY, endY, (enter + hold + n) / total));
}
const straight = (n = 25) => addRoad(n, n, n, 0);
const curveRoad = (n, curve, y = 0) => addRoad(n, n, n, curve, y);

function buildTrack() {
  segments.length = 0;
  itemRows.length = 0;
  addRoad(25, 25, 25, 0, 0);            // start straight under the gantry
  curveRoad(30, 2, 6);                  // harbour sweep right, climbing
  curveRoad(28, -3, 4);                 // lantern bend left
  straight(18);
  curveRoad(34, 4, -8);                 // marigold fields, fast right downhill
  curveRoad(26, -2, -3);
  curveRoad(30, -5, 5);                 // tight lighthouse hairpin-ish left
  straight(16);
  curveRoad(32, 3, 10);                 // grandstand climb
  curveRoad(28, 5, -6);                 // cliff edge right
  curveRoad(30, -4, -4);
  straight(20);
  curveRoad(36, -3, 3);                 // ferry dock esses…
  curveRoad(30, 3, -3);
  curveRoad(26, -2, 0);
  straight(22);                         // run to the finish gantry
  // close the loop smoothly back to height 0
  const remaining = -lastY() / SEG_LEN;
  addRoad(20, 20, 20, 1, remaining);

  trackLength = segments.length * SEG_LEN;

  // Roadside scenery, seeded so every visit sees the same bay.
  const rng = mulberry32(20261222);
  const kinds = ['tree', 'tree', 'lantern', 'flowers', 'tree', 'board', 'flowers', 'lantern', 'house'];
  for (let i = 8; i < segments.length; i++) {
    const seg = segments[i];
    if (i % 3 === 0) {
      const side = rng() < 0.5 ? -1 : 1;
      seg.sprites.push({ kind: kinds[Math.floor(rng() * kinds.length)], offset: side * (2.5 + rng() * 1.8), seed: Math.floor(rng() * 90) + 1 });
    }
    if (i % 5 === 2) {
      const side = rng() < 0.5 ? -1 : 1;
      seg.sprites.push({ kind: kinds[Math.floor(rng() * kinds.length)], offset: side * (2.8 + rng() * 2.4), seed: Math.floor(rng() * 90) + 1 });
    }
    if (i % 47 === 20) seg.sprites.push({ kind: 'stand', offset: (i % 94 === 20 ? -1 : 1) * 4.0, seed: i });
    if (i % 61 === 33) seg.sprites.push({ kind: 'board', offset: (i % 122 === 33 ? 1 : -1) * 3.0, seed: Math.floor(rng() * 5) });
    if (i % 83 === 50) seg.sprites.push({ kind: 'lighthouse', offset: 5.2, seed: i });
    if (i % 29 === 10) seg.sprites.push({ kind: 'flowers', offset: (rng() < 0.5 ? -1 : 1) * 1.8, seed: Math.floor(rng() * 90) + 1 });
  }
  // grandstands flanking the start/finish straight
  for (const i of [6, 14, segments.length - 14, segments.length - 6]) {
    segments[i].sprites.push({ kind: 'stand', offset: i % 2 ? -4.0 : 4.0, seed: i * 3 });
  }
  // Item crates in rows of three across the road.
  for (let i = 42; i < segments.length - 20; i += 52) {
    itemRows.push({
      segIndex: i,
      z: i * SEG_LEN + SEG_LEN / 2,
      boxes: [-0.55, 0, 0.55].map((lane) => ({ lane, active: true, respawn: 0 })),
    });
  }
  // Minimap outline: integrate heading from curvature.
  minimapPts = [];
  let heading = -Math.PI / 2, mx = 0, my = 0;
  for (const seg of segments) {
    heading += seg.curve * 0.0042;
    mx += Math.cos(heading); my += Math.sin(heading);
    minimapPts.push([mx, my]);
  }
  const xs = minimapPts.map((p) => p[0]), ys = minimapPts.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  minimapPts = minimapPts.map(([px, py]) => [(px - minX) / Math.max(1, maxX - minX), (py - minY) / Math.max(1, maxY - minY)]);
}

function findSegment(z) {
  const wrapped = ((z % trackLength) + trackLength) % trackLength;
  return segments[Math.floor(wrapped / SEG_LEN) % segments.length];
}

// ---------------------------------------------------------------- state ---
const game = {
  state: 'title',           // title | countdown | race | paused | finished
  frozen: false,            // screenshot scenes hold still
  animT: 0,
  countT: 0, lastCount: 4,
  raceTime: 0,
  skyOffset: 0, hillOffset: 0,
  message: '', messageT: 0, messageColor: '#fff3d6',
  particles: [],
  camExtra: 0, camLane: null,   // screenshot framing helpers
  showHelp: false,
  touchMode: false,
};

const player = {
  dist: 0, x: 0, speed: 0, steerVis: 0,
  heldItem: null, rouletteT: 0, rouletteItem: 'boost',
  boostT: 0, shield: false, starT: 0, spinT: 0,
  driftT: 0, drifting: false, bumpCd: 0,
  lap: 1, lapStart: 0, lapTimes: [], finished: false, finishTime: null, rank: 8,
};
let rivals = [];
let peels = [];   // { dist (absolute, may exceed one lap), lane, owner }

function resetRace() {
  // Grid: two columns, player in the last row, gantry ahead.
  player.dist = -2950; player.x = -0.42; player.speed = 0; player.steerVis = 0;
  player.heldItem = null; player.rouletteT = 0;
  player.boostT = 0; player.shield = false; player.starT = 0; player.spinT = 0;
  player.driftT = 0; player.drifting = false; player.bumpCd = 0;
  player.lap = 1; player.lapStart = 0; player.lapTimes = [];
  player.finished = false; player.finishTime = null; player.rank = 8;
  rivals = RIVALS.map((r, i) => {
    const row = Math.floor(i / 2);
    return {
      ...r,
      dist: -450 - row * 700,
      lane: i % 2 === 0 ? 0.42 : -0.42,
      laneTarget: i % 2 === 0 ? 0.42 : -0.42,
      speed: 0, spinT: 0, finished: false, finishTime: null,
      wanderSeed: i * 1.71 + 0.6, peelTimer: 14 + i * 7,
    };
  });
  // the seventh rival shares the player's row
  rivals[6].dist = -2880; rivals[6].lane = 0.42; rivals[6].laneTarget = 0.42;
  peels = [];
  for (const row of itemRows) for (const b of row.boxes) { b.active = true; b.respawn = 0; }
  game.raceTime = 0;
  game.message = ''; game.messageT = 0;
  game.particles = [];
  game.camExtra = 0; game.camLane = null;
}

function showMessage(text, color = '#fff3d6', dur = 2.2) {
  game.message = text; game.messageColor = color; game.messageT = dur;
}

function standings() {
  const all = [
    { racer: PLAYER, dist: player.dist, finished: player.finished, finishTime: player.finishTime, isPlayer: true },
    ...rivals.map((r) => ({ racer: r, dist: r.dist, finished: r.finished, finishTime: r.finishTime, isPlayer: false })),
  ];
  all.sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.dist - a.dist;
  });
  return all;
}

// ---------------------------------------------------------------- input ---
const keys = {};
const pointer = { down: false, x: 0, y: 0 };
let buttons = [];   // rebuilt each frame by the overlay painters

window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  ensureAudio();
  if (e.repeat) return;
  keys[e.code] = true;
  if (e.code === 'Space') useItem();
  if (e.code === 'Enter') {
    if (game.state === 'title' || game.state === 'finished') startCountdown();
    else if (game.state === 'paused') game.state = 'race';
  }
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (game.state === 'race') game.state = 'paused';
    else if (game.state === 'paused') game.state = 'race';
  }
  if (e.code === 'KeyR' && game.state !== 'title') startCountdown();
  if (e.code === 'KeyM') showMessage(isMuted() ? 'Sound on' : 'Sound off', '#fff3d6', 1.2), toggleMute();
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });

function canvasPos(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - rect.left) * (W / rect.width),
    y: (e.clientY - rect.top) * (H / rect.height),
  };
}
canvas.addEventListener('pointerdown', (e) => {
  ensureAudio();
  if (e.pointerType === 'touch') game.touchMode = true;
  const p = canvasPos(e);
  pointer.down = true; pointer.x = p.x; pointer.y = p.y;
  for (const b of buttons) {
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
      sfx.click();
      b.action();
      pointer.down = false;
      return;
    }
  }
  // clicking the item slot uses the item
  if (game.state === 'race' && p.x > W / 2 - 52 && p.x < W / 2 + 52 && p.y < 118) useItem();
});
canvas.addEventListener('pointermove', (e) => {
  const p = canvasPos(e);
  pointer.x = p.x; pointer.y = p.y;
});
window.addEventListener('pointerup', () => { pointer.down = false; });

function inputAxis() {
  let steer = 0, gas = false, brake = false, drift = false;
  if (keys.ArrowLeft || keys.KeyA) steer -= 1;
  if (keys.ArrowRight || keys.KeyD) steer += 1;
  if (keys.ArrowUp || keys.KeyW) gas = true;
  if (keys.ArrowDown || keys.KeyS) brake = true;
  if (keys.ShiftLeft || keys.ShiftRight) drift = true;
  if (pointer.down && game.state === 'race') {
    if (pointer.x < W * 0.38) steer -= 1;
    else if (pointer.x > W * 0.62) steer += 1;
    gas = true;
  }
  return { steer, gas, brake, drift };
}

function startCountdown() {
  ensureAudio();
  resetRace();
  game.state = 'countdown';
  game.countT = 3.6;
  game.lastCount = 4;
  game.frozen = false;
}

function useItem() {
  if (game.state !== 'race' || !player.heldItem || player.spinT > 0) return;
  const item = player.heldItem;
  player.heldItem = null;
  if (item === 'boost') {
    player.boostT = Math.max(player.boostT, 2.4);
    sfx.boost();
    showMessage('SUNBURST BOOST!', '#ffd166', 1.4);
  } else if (item === 'shield') {
    player.shield = true;
    sfx.shield();
    showMessage('Bubble Shield up!', '#8ecae6', 1.4);
  } else if (item === 'peel') {
    peels.push({ dist: player.dist - 500, lane: player.x, owner: 'player' });
    sfx.peelDrop();
    showMessage('Marigold Peel dropped!', '#ffb703', 1.4);
  } else if (item === 'star') {
    player.starT = 6;
    player.boostT = Math.max(player.boostT, 6);
    sfx.boost();
    showMessage('COMET STAR!', '#e0aaff', 1.6);
  }
}

// --------------------------------------------------------------- update ---
function spawnParticles(x, y, n, colors, speed, life, size, grav = 0) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.35 + Math.random() * 0.85);
    game.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.35,
      life: life * (0.6 + Math.random() * 0.7), maxLife: life,
      color: colors[i % colors.length], size: size * (0.6 + Math.random() * 0.9), grav,
    });
  }
}

function update(dt) {
  game.animT += dt;
  if (game.messageT > 0) game.messageT -= dt;
  for (const p of game.particles) {
    p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.grav * dt;
  }
  game.particles = game.particles.filter((p) => p.life > 0);

  if (game.state === 'countdown') {
    game.countT -= dt;
    const count = Math.ceil(game.countT - 0.6);
    if (count !== game.lastCount && count >= 1 && count <= 3) {
      game.lastCount = count;
      sfx.countBeep();
    }
    if (game.countT <= 0.6) {
      game.state = 'race';
      game.raceTime = 0;
      player.lapStart = 0;
      sfx.goBeep();
      showMessage('GO!', '#90e0a8', 1.1);
    }
    setEngine(0.12, true);
    return;
  }
  if (game.state !== 'race') { setEngine(0, false); return; }

  game.raceTime += dt;
  const input = inputAxis();
  const playerSeg = findSegment(player.dist);
  const speedPct = player.speed / MAX_SPEED;
  const boosting = player.boostT > 0;
  const topSpeed = boosting ? BOOST_SPEED : MAX_SPEED;

  // --- player driving
  if (player.spinT > 0) {
    player.spinT -= dt;
    player.speed = Math.max(0, player.speed - 7000 * dt);
  } else {
    if (input.gas) player.speed += (boosting ? 6200 : 4700) * dt * (1 - player.speed / (topSpeed * 1.25));
    else player.speed -= 2400 * dt;
    if (input.brake) player.speed -= 8200 * dt;
    if (boosting) player.speed += 2600 * dt;
  }
  const offroad = Math.abs(player.x) > 1.02;
  if (offroad && player.speed > OFFROAD_LIMIT) player.speed -= 6800 * dt;
  player.speed = clamp(player.speed, 0, BOOST_SPEED);
  if (!boosting && player.speed > MAX_SPEED) player.speed = Math.max(MAX_SPEED, player.speed - 3600 * dt);

  // drifting: hold SHIFT through a turn, release for a mini-boost
  const wantDrift = input.drift && input.steer !== 0 && player.speed > MAX_SPEED * 0.42 && player.spinT <= 0;
  if (wantDrift) {
    if (!player.drifting) { player.drifting = true; player.driftT = 0; }
    player.driftT += dt;
    if (Math.random() < 0.75) {
      spawnParticles(W / 2 + (Math.random() < 0.5 ? -120 : 120), 668, 2,
        player.driftT > 0.75 ? ['#ffd166', '#fb8500'] : ['#bde0fe', '#ffffff'], 130, 0.4, 4, 500);
    }
    if (Math.random() < 0.12) sfx.drift();
  } else if (player.drifting) {
    if (player.driftT > 0.75 && player.spinT <= 0) {
      player.boostT = Math.max(player.boostT, 1.0);
      sfx.boost();
      showMessage('Drift boost!', '#ffd166', 0.9);
    }
    player.drifting = false; player.driftT = 0;
  }

  const steerPower = 2.15 * (player.drifting ? 1.5 : 1);
  const dx = dt * steerPower * Math.min(1, speedPct * 1.6);
  if (player.spinT <= 0) player.x += input.steer * dx;
  player.x -= dx * speedPct * playerSeg.curve * CENTRIFUGAL * 2.1;
  player.x = clamp(player.x, -2.6, 2.6);
  player.steerVis = lerp(player.steerVis, input.steer, Math.min(1, dt * 7));

  const prevDist = player.dist;
  player.dist += player.speed * dt;
  game.skyOffset += playerSeg.curve * speedPct * dt * 0.55;
  game.hillOffset += playerSeg.curve * speedPct * dt * 1.15;

  if (player.boostT > 0) player.boostT -= dt;
  if (player.starT > 0) player.starT -= dt;
  if (player.bumpCd > 0) player.bumpCd -= dt;

  // laps + finish
  const lapNow = Math.floor(player.dist / trackLength) + 1;
  if (lapNow > player.lap && !player.finished) {
    player.lapTimes.push(game.raceTime - player.lapStart);
    player.lapStart = game.raceTime;
    player.lap = lapNow;
    if (player.lap === TOTAL_LAPS) { showMessage('FINAL LAP!', '#ffd166', 2.0); sfx.finalLap(); }
    else if (player.lap <= TOTAL_LAPS) { showMessage(`Lap ${player.lap} of ${TOTAL_LAPS}`, '#fff3d6', 1.6); sfx.lap(); }
  }
  if (!player.finished && player.dist >= TOTAL_LAPS * trackLength) {
    player.finished = true;
    player.finishTime = game.raceTime;
    player.lapTimes.push(game.raceTime - player.lapStart);
    game.state = 'finished';
    const rank = standings().findIndex((s) => s.isPlayer) + 1;
    player.rank = rank;
    sfx.fanfare();
    spawnParticles(W / 2, 240, 130, ['#ffb703', '#ff5d8f', '#8ecae6', '#90e0a8', '#e0aaff'], 340, 2.4, 6, 420);
    showMessage(`FINISH — ${ORDINALS[rank - 1]}!`, '#ffd166', 4);
  }

  // --- item crates
  const lapBase = Math.floor(player.dist / trackLength) * trackLength;
  for (const row of itemRows) {
    for (const box of row.boxes) {
      if (!box.active) {
        box.respawn -= dt;
        if (box.respawn <= 0) box.active = true;
        continue;
      }
      for (const base of [lapBase, lapBase + trackLength, lapBase - trackLength]) {
        const boxDist = base + row.z;
        if (prevDist < boxDist && player.dist >= boxDist && Math.abs(player.x - box.lane) < 0.42) {
          box.active = false; box.respawn = 9;
          if (!player.heldItem && player.rouletteT <= 0) {
            player.rouletteT = 0.75;
            sfx.pickup();
          } else {
            showMessage('Item crate!', '#ffe8a3', 0.8);
            sfx.pickup();
          }
        }
      }
    }
  }
  if (player.rouletteT > 0) {
    player.rouletteT -= dt;
    player.rouletteItem = ITEM_KEYS[Math.floor(game.animT * 14) % ITEM_KEYS.length];
    if (Math.random() < 0.5) sfx.rouletteTick();
    if (player.rouletteT <= 0) {
      // racers further back draw stronger items
      const rank = standings().findIndex((s) => s.isPlayer) + 1;
      const pool = rank <= 2 ? ['peel', 'shield', 'boost', 'peel']
        : rank <= 5 ? ['boost', 'shield', 'peel', 'boost']
        : ['star', 'boost', 'boost', 'shield'];
      player.heldItem = pool[Math.floor(Math.random() * pool.length)];
      const item = ITEMS[player.heldItem];
      showMessage(`${item.label} — SPACE to use`, '#ffe8a3', 1.8);
      sfx.pickup();
    }
  }

  // --- rivals
  for (const r of rivals) {
    const seg = findSegment(r.dist);
    let target = MAX_SPEED * r.skill;
    target *= 1 - Math.min(0.16, Math.abs(seg.curve) * 0.022);
    const gap = r.dist - player.dist;
    if (gap > 9000) target *= 0.93;              // leaders ease off a touch
    else if (gap < -9000) target *= 1.06;        // trailers push to catch up
    if (r.spinT > 0) { r.spinT -= dt; target = 900; }
    const accel = r.speed < target ? 3400 : 6000;
    r.speed += clamp(target - r.speed, -accel * dt, accel * dt);
    r.dist += r.speed * dt;
    r.laneTarget = Math.sin(game.raceTime * 0.35 + r.wanderSeed) * 0.55 - seg.curve * 0.05;
    r.lane += clamp(r.laneTarget - r.lane, -dt * 0.55, dt * 0.55);
    r.lane = clamp(r.lane, -0.85, 0.85);
    if (!r.finished && r.dist >= TOTAL_LAPS * trackLength) {
      r.finished = true; r.finishTime = game.raceTime;
    }
    // rivals occasionally drop a peel for whoever follows
    r.peelTimer -= dt;
    if (r.peelTimer <= 0) {
      r.peelTimer = 20 + Math.random() * 22;
      if (gap > 600 && gap < 9000) peels.push({ dist: r.dist - 500, lane: r.lane, owner: r.name });
    }
    // collisions with the player
    if (Math.abs(r.dist - player.dist) < 380 && overlap(player.x, 0.62, r.lane, 0.62, 0.9)) {
      if (player.starT > 0) {
        if (r.spinT <= 0) { r.spinT = 1.6; r.speed *= 0.3; sfx.spin(); showMessage(`${r.name} spun out!`, '#e0aaff', 1.2); }
      } else if (player.bumpCd <= 0 && player.spinT <= 0) {
        player.bumpCd = 0.7;
        player.speed *= 0.8;
        player.x += (player.x < r.lane ? -1 : 1) * 0.16;
        sfx.bump();
        spawnParticles(W / 2, 640, 14, ['#ffffff', '#ffd166'], 180, 0.45, 4, 500);
      }
    }
    // rivals hitting the player's peels
    for (const peel of peels) {
      if (peel.owner === 'player' && Math.abs(r.dist - peel.dist) < 320 && Math.abs(r.lane - peel.lane) < 0.4 && r.spinT <= 0) {
        r.spinT = 1.7; r.speed *= 0.25;
        peel.dist = -1e12;
        showMessage(`${r.name} hit your peel!`, '#ffb703', 1.4);
        sfx.spin();
      }
    }
  }

  // --- peels under the player
  for (const peel of peels) {
    if (peel.owner !== 'player' && Math.abs(player.dist - peel.dist) < 320 &&
        Math.abs(player.x - peel.lane) < 0.4 && player.spinT <= 0) {
      peel.dist = -1e12;
      if (player.starT > 0) {
        showMessage('Comet Star shrugs it off!', '#e0aaff', 1.2);
      } else if (player.shield) {
        player.shield = false;
        showMessage('Shield saved you!', '#8ecae6', 1.4);
        sfx.shield();
      } else {
        player.spinT = 1.25;
        player.speed *= 0.32;
        player.drifting = false;
        showMessage('You hit a Marigold Peel!', '#ffb703', 1.6);
        sfx.spin();
        spawnParticles(W / 2, 650, 26, ['#ffb703', '#fb8500', '#fff3d6'], 240, 0.7, 5, 520);
      }
    }
  }
  peels = peels.filter((p) => p.dist > player.dist - 30000);

  player.rank = standings().findIndex((s) => s.isPlayer) + 1;
  setEngine(clamp(player.speed / BOOST_SPEED, 0, 1), true);
}

// --------------------------------------------------------------- render ---
function project(p, camX, camY, camZ) {
  p.camera.x = (p.world.x || 0) - camX;
  p.camera.y = (p.world.y || 0) - camY;
  p.camera.z = (p.world.z || 0) - camZ;
  p.screen.scale = CAM_DEPTH / Math.max(1, p.camera.z);
  p.screen.x = Math.round(W / 2 + p.screen.scale * p.camera.x * W / 2);
  p.screen.y = Math.round(H / 2 - p.screen.scale * p.camera.y * H / 2);
  p.screen.w = Math.round(p.screen.scale * ROAD_W * W / 2);
}

function polygon(x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
  ctx.closePath(); ctx.fill();
}

const ROAD_COLORS = [
  { road: '#66537a', grass: '#3f9d63', rumble: '#ffb703', lane: '#ffe8a3' },
  { road: '#5d4a6e', grass: '#37915a', rumble: '#fff3d6', lane: null },
];

function renderSegment(seg) {
  const c = ROAD_COLORS[Math.floor(seg.index / RUMBLE) % 2];
  const p1 = seg.p1.screen, p2 = seg.p2.screen;
  ctx.fillStyle = c.grass;
  ctx.fillRect(0, p2.y, W, p1.y - p2.y);
  const r1 = p1.w * 1.16, r2 = p2.w * 1.16;
  polygon(p1.x - r1, p1.y, p1.x + r1, p1.y, p2.x + r2, p2.y, p2.x - r2, p2.y, c.rumble);
  polygon(p1.x - p1.w, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x - p2.w, p2.y, c.road);
  if (seg.checker) {
    const cols = 8;
    for (let i = 0; i < cols; i++) {
      const f1 = -1 + (2 * i) / cols, f2 = -1 + (2 * (i + 1)) / cols;
      polygon(p1.x + f1 * p1.w, p1.y, p1.x + f2 * p1.w, p1.y,
              p2.x + f2 * p2.w, p2.y, p2.x + f1 * p2.w, p2.y,
              (i + seg.index) % 2 ? '#241433' : '#fff8ec');
    }
  } else if (c.lane) {
    for (const f of [-1 / 3, 1 / 3]) {
      const lw1 = Math.max(1, p1.w * 0.014), lw2 = Math.max(1, p2.w * 0.014);
      polygon(p1.x + f * p1.w - lw1, p1.y, p1.x + f * p1.w + lw1, p1.y,
              p2.x + f * p2.w + lw2, p2.y, p2.x + f * p2.w - lw2, p2.y, c.lane);
    }
  }
  if (seg.fog > 0.01) {
    ctx.fillStyle = `rgba(247,160,114,${(seg.fog * 0.72).toFixed(3)})`;
    ctx.fillRect(0, p2.y, W, p1.y - p2.y);
  }
}

function drawSky() {
  const grad = ctx.createLinearGradient(0, 0, 0, H * 0.62);
  grad.addColorStop(0, '#3a1c71');
  grad.addColorStop(0.42, '#93356e');
  grad.addColorStop(0.72, '#d76d77');
  grad.addColorStop(1, '#ffaf7b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  // low sun with a halo, drifting against the curves
  const sunX = ((W * 0.74 - game.skyOffset * 46) % (W + 420) + W + 420) % (W + 420) - 210;
  const halo = ctx.createRadialGradient(sunX, 296, 8, sunX, 296, 230);
  halo.addColorStop(0, 'rgba(255,214,140,0.85)');
  halo.addColorStop(0.35, 'rgba(255,160,90,0.35)');
  halo.addColorStop(1, 'rgba(255,160,90,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 240, 56, 480, 480);
  ctx.fillStyle = '#ffe3a3';
  ctx.beginPath(); ctx.arc(sunX, 296, 58, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,175,123,0.55)';
  ctx.fillRect(sunX - 58, 306, 116, 5);
  ctx.fillRect(sunX - 58, 320, 116, 7);
  // clouds
  const rng = mulberry32(77);
  ctx.fillStyle = 'rgba(255,205,190,0.5)';
  for (let i = 0; i < 9; i++) {
    const baseX = rng() * (W + 500);
    const cy = 46 + rng() * 190;
    const cw = 90 + rng() * 170;
    let cx = ((baseX - game.skyOffset * 22) % (W + 500) + W + 500) % (W + 500) - 250;
    for (const [ox, oy, ow] of [[0, 0, 1], [-0.35, 8, 0.62], [0.38, 6, 0.7]]) {
      ctx.beginPath();
      ctx.ellipse(cx + ox * cw, cy + oy, cw * ow * 0.5, cw * 0.13, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // birds
  ctx.strokeStyle = 'rgba(43,16,85,0.75)';
  ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const bx = ((i * 263 + game.animT * 14) % (W + 160)) - 80;
    const by = 92 + (i % 3) * 34 + Math.sin(game.animT * 2 + i) * 5;
    const flap = Math.sin(game.animT * 7 + i * 1.7) * 5;
    ctx.beginPath();
    ctx.moveTo(bx - 13, by + flap);
    ctx.quadraticCurveTo(bx - 4, by - 6, bx, by);
    ctx.quadraticCurveTo(bx + 4, by - 6, bx + 13, by + flap);
    ctx.stroke();
  }
  // layered harbour hills
  const ridge = (baseY, amp, color, offset, seed) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, H * 0.62);
    for (let x = 0; x <= W; x += 32) {
      const y = baseY
        - Math.abs(Math.sin((x + offset) * 0.004 + seed)) * amp
        - Math.sin((x + offset) * 0.011 + seed * 2) * amp * 0.35;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, H * 0.62);
    ctx.closePath(); ctx.fill();
  };
  ridge(392, 96, 'rgba(91,58,110,0.85)', game.hillOffset * 26, 1.3);
  ridge(420, 64, 'rgba(61,43,82,0.95)', game.hillOffset * 58, 4.1);
  // ground base the road sits on
  const ground = ctx.createLinearGradient(0, H * 0.5, 0, H);
  ground.addColorStop(0, '#37915a');
  ground.addColorStop(1, '#1f5c3a');
  ctx.fillStyle = ground;
  ctx.fillRect(0, H * 0.52, W, H * 0.48);
}

function drawGantry(seg) {
  const p = seg.p1.screen;
  const half = p.w;
  if (half < 14) return;
  const postH = half * 1.02;
  const bannerH = Math.max(16, half * 0.30);
  const x1 = p.x - half * 1.28, x2 = p.x + half * 1.28;
  const topY = p.y - postH;
  for (const px of [x1, x2]) {
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 ? '#fff8ec' : '#241433';
      ctx.fillRect(px - half * 0.035, p.y - postH * (i + 1) / 6, half * 0.07, postH / 6);
    }
    // pennant flag
    ctx.fillStyle = '#ffb703';
    ctx.beginPath();
    ctx.moveTo(px, topY - bannerH - half * 0.16);
    ctx.lineTo(px + half * 0.30, topY - bannerH - half * 0.08);
    ctx.lineTo(px, topY - bannerH);
    ctx.closePath(); ctx.fill();
  }
  // checker strip over a plum banner
  const bw = x2 - x1 + half * 0.14;
  const bx = x1 - half * 0.07;
  const sq = bannerH / 2;
  for (let i = 0; i * sq < bw; i++) {
    for (let j = 0; j < 2; j++) {
      ctx.fillStyle = (i + j) % 2 ? '#241433' : '#fff8ec';
      ctx.fillRect(bx + i * sq, topY - bannerH + j * sq, Math.min(sq, bx + bw - (bx + i * sq)), sq);
    }
  }
  ctx.fillStyle = '#4a1d6b';
  ctx.fillRect(bx, topY, bw, bannerH * 0.92);
  ctx.strokeStyle = '#ffb703';
  ctx.lineWidth = Math.max(1.5, half * 0.012);
  ctx.strokeRect(bx, topY, bw, bannerH * 0.92);
  ctx.fillStyle = '#ffe8a3';
  ctx.font = `900 ${Math.round(bannerH * 0.58)}px "Trebuchet MS",sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('MARIGOLD BAY KART CUP', p.x, topY + bannerH * 0.48);
  // hanging lanterns under the banner
  for (let i = 0; i < 7; i++) {
    const lx = bx + bw * (i + 0.5) / 7;
    const ly = topY + bannerH * 0.92 + half * 0.07 + Math.sin(game.animT * 3 + i) * half * 0.012;
    ctx.fillStyle = ['#ffd166', '#ff5d8f', '#8ecae6'][i % 3];
    ctx.beginPath();
    ctx.ellipse(lx, ly, half * 0.045, half * 0.06, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function renderWorld() {
  drawSky();
  const camLane = game.camLane != null ? game.camLane : player.x;
  const camZRaw = player.dist - PLAYER_Z - game.camExtra;
  const camZ = ((camZRaw % trackLength) + trackLength) % trackLength;
  const baseSegment = findSegment(camZ);
  const basePercent = (((camZ % SEG_LEN) + SEG_LEN) % SEG_LEN) / SEG_LEN;
  const playerSegment = findSegment(player.dist);
  const playerPercent = (((player.dist % SEG_LEN) + SEG_LEN) % SEG_LEN) / SEG_LEN;
  const playerY = lerp(playerSegment.p1.world.y, playerSegment.p2.world.y, playerPercent);

  let maxy = H;
  let x = 0;
  let dx = -(baseSegment.curve * basePercent);
  for (let n = 0; n < DRAW_DIST; n++) {
    const seg = segments[(baseSegment.index + n) % segments.length];
    seg.looped = seg.index < baseSegment.index;
    seg.fog = 1 - Math.exp(-FOG_DENSITY * Math.pow(n / DRAW_DIST, 2) * 0.55);
    seg.clip = maxy;
    const loopZ = seg.looped ? trackLength : 0;
    project(seg.p1, camLane * ROAD_W - x, CAM_H + playerY, camZ - loopZ);
    project(seg.p2, camLane * ROAD_W - x - dx, CAM_H + playerY, camZ - loopZ);
    x += dx;
    dx += seg.curve;
    if (seg.p1.camera.z <= CAM_DEPTH || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxy) continue;
    renderSegment(seg);
    maxy = seg.p1.screen.y;
  }

  // group dynamic things by segment for the back-to-front sprite pass
  const rivalsBySeg = new Map();
  for (const r of rivals) {
    const rel = r.dist - player.dist;
    if (rel < -700 || rel > DRAW_DIST * SEG_LEN) continue;
    const idx = findSegment(r.dist).index;
    if (!rivalsBySeg.has(idx)) rivalsBySeg.set(idx, []);
    rivalsBySeg.get(idx).push(r);
  }
  const peelsBySeg = new Map();
  for (const peel of peels) {
    const rel = peel.dist - player.dist;
    if (rel < -400 || rel > DRAW_DIST * SEG_LEN) continue;
    const idx = findSegment(peel.dist).index;
    if (!peelsBySeg.has(idx)) peelsBySeg.set(idx, []);
    peelsBySeg.get(idx).push(peel);
  }
  const rowsBySeg = new Map(itemRows.map((row) => [row.segIndex, row]));

  for (let n = DRAW_DIST - 1; n >= 0; n--) {
    const seg = segments[(baseSegment.index + n) % segments.length];
    if (seg.p1.camera.z <= CAM_DEPTH) continue;
    const scale = seg.p1.screen.scale;
    const destY = seg.p1.screen.y;
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, W, seg.clip); ctx.clip();
    ctx.globalAlpha = 1 - seg.fog * 0.82;
    for (const spr of seg.sprites) {
      const destX = seg.p1.screen.x + scale * spr.offset * ROAD_W * W / 2;
      const half = seg.p1.screen.w;
      const widths = { tree: 0.72, lantern: 0.24, flowers: 0.62, stand: 1.55, board: 0.82, house: 0.95, lighthouse: 0.55 };
      const w = half * (widths[spr.kind] || 1);
      if (destX + w < -60 || destX - w > W + 60) continue;
      drawScenery(ctx, spr.kind, destX, destY, w, spr.seed, game.animT);
    }
    if (seg.index === 3) drawGantry(seg);
    const row = rowsBySeg.get(seg.index);
    if (row) {
      for (const box of row.boxes) {
        if (!box.active) continue;
        const destX = seg.p1.screen.x + scale * box.lane * ROAD_W * W / 2;
        drawItemBox(ctx, destX, destY, Math.max(8, seg.p1.screen.w * 0.30), game.animT);
      }
    }
    for (const peel of peelsBySeg.get(seg.index) || []) {
      const pct = (((peel.dist % SEG_LEN) + SEG_LEN) % SEG_LEN) / SEG_LEN;
      const s = lerp(seg.p1.screen.scale, seg.p2.screen.scale, pct);
      const px = lerp(seg.p1.screen.x, seg.p2.screen.x, pct) + s * peel.lane * ROAD_W * W / 2;
      const py = lerp(seg.p1.screen.y, seg.p2.screen.y, pct);
      const half = lerp(seg.p1.screen.w, seg.p2.screen.w, pct);
      drawPeel(ctx, px, py, Math.max(8, half * 0.30));
    }
    for (const r of rivalsBySeg.get(seg.index) || []) {
      const pct = (((r.dist % SEG_LEN) + SEG_LEN) % SEG_LEN) / SEG_LEN;
      const s = lerp(seg.p1.screen.scale, seg.p2.screen.scale, pct);
      const kx = lerp(seg.p1.screen.x, seg.p2.screen.x, pct) + s * r.lane * ROAD_W * W / 2;
      const ky = lerp(seg.p1.screen.y, seg.p2.screen.y, pct);
      const half = lerp(seg.p1.screen.w, seg.p2.screen.w, pct);
      const kw = half * 0.44;
      const spinLean = r.spinT > 0 ? Math.sin((1.7 - r.spinT) * 14) * 0.45 : 0;
      drawKart(ctx, kx, ky, kw, r, { t: game.animT + r.number, label: true, lean: spinLean });
    }
    ctx.restore();
  }
  ctx.globalAlpha = 1;

  // boost speed streaks
  if (player.boostT > 0 && game.state === 'race') {
    ctx.strokeStyle = 'rgba(255,240,200,0.5)';
    ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (let i = 0; i < 14; i++) {
      const side = i % 2 ? 1 : -1;
      const y = 90 + ((i * 97 + game.animT * 900) % 540);
      const x0 = side > 0 ? W - 30 - (i * 37) % 150 : 30 + (i * 37) % 150;
      ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 - side * 64, y + 16); ctx.stroke();
    }
  }

  // the player's kart
  const speedPct = player.speed / MAX_SPEED;
  let kartX = W / 2 + player.steerVis * 30;
  let kartW = 322;
  if (game.camLane != null) {
    const halfAtPlayer = CAM_DEPTH / (PLAYER_Z + game.camExtra) * ROAD_W * W / 2;
    kartX = W / 2 + (player.x - game.camLane) * halfAtPlayer;
    kartW = clamp(halfAtPlayer * 0.60, 210, 340);
  }
  const offroad = Math.abs(player.x) > 1.02 && player.speed > 1500;
  const bounce = Math.sin(game.animT * 31) * 2.4 * speedPct + (offroad ? Math.sin(game.animT * 71) * 4.5 : 0);
  const spinLean = player.spinT > 0 ? Math.sin((1.25 - player.spinT) * 13) * 0.5 : 0;
  drawKart(ctx, kartX, 694 + bounce, kartW, PLAYER, {
    t: game.animT,
    lean: player.steerVis * 0.055 + spinLean,
    flames: player.boostT > 0,
    shield: player.shield,
    star: player.starT > 0,
  });
  // drift charge bar above the kart
  if (player.drifting) {
    const bw = 150, frac = clamp(player.driftT / 0.75, 0, 1);
    ctx.fillStyle = 'rgba(30,16,48,0.65)';
    rr(ctx, kartX - bw / 2, 408, bw, 14, 7); ctx.fill();
    ctx.fillStyle = frac >= 1 ? '#ffd166' : '#8ecae6';
    if (frac > 0) { rr(ctx, kartX - bw / 2 + 2, 410, (bw - 4) * frac, 10, 5); ctx.fill(); }
    ctx.fillStyle = '#fff3d6';
    ctx.font = '700 13px "Trebuchet MS",sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(frac >= 1 ? 'RELEASE FOR BOOST!' : 'DRIFTING…', kartX, 400);
  }
  // particles
  for (const p of game.particles) {
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size * 0.72);
  }
  ctx.globalAlpha = 1;
  // soft vignette
  const vig = ctx.createRadialGradient(W / 2, H / 2, H * 0.52, W / 2, H / 2, H * 0.98);
  vig.addColorStop(0, 'rgba(20,8,30,0)');
  vig.addColorStop(1, 'rgba(20,8,30,0.34)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);
}

// ------------------------------------------------------------------ HUD ---
function panel(x, y, w, h, alpha = 0.66) {
  ctx.fillStyle = `rgba(34,18,54,${alpha})`;
  rr(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,183,3,0.55)';
  ctx.lineWidth = 2; ctx.stroke();
}
function text(str, x, y, size, color = '#fff3d6', align = 'left', weight = 800) {
  ctx.font = `${weight} ${size}px "Trebuchet MS",sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function drawButton(x, y, w, h, label, action, primary = false) {
  const hover = pointer.x >= x && pointer.x <= x + w && pointer.y >= y && pointer.y <= y + h;
  ctx.fillStyle = primary ? (hover ? '#ffc93c' : '#ffb703') : (hover ? 'rgba(90,58,130,0.95)' : 'rgba(52,32,84,0.92)');
  rr(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = primary ? '#fff3d6' : 'rgba(255,183,3,0.7)';
  ctx.lineWidth = 2.5; ctx.stroke();
  text(label, x + w / 2, y + h / 2 + 1, 23, primary ? '#3a1c00' : '#fff3d6', 'center', 900);
  buttons.push({ x, y, w, h, action });
}

function drawHUD() {
  if (game.state === 'title') return;
  const lapShown = clamp(player.lap, 1, TOTAL_LAPS);
  // lap + times, top-left
  panel(18, 16, 216, 104);
  text(`LAP ${lapShown}/${TOTAL_LAPS}`, 36, 46, 34, '#ffd166', 'left', 900);
  text(`TIME  ${fmtTime(game.raceTime)}`, 36, 82, 19);
  const best = player.lapTimes.length ? Math.min(...player.lapTimes) : null;
  text(`BEST  ${fmtTime(best)}`, 36, 106, 17, '#cdbcf0');
  // position + live standings, top-right
  if (game.state !== 'finished') { panel(W - 234, 16, 216, 252);
  text('POS', W - 216, 42, 19, '#cdbcf0', 'left', 800);
  text(`${ORDINALS[player.rank - 1]}`, W - 216, 82, 46, '#ffd166', 'left', 900);
  text('/ 8', W - 118, 92, 22, '#cdbcf0', 'left', 800);
  standings().forEach((s, i) => {
    const y = 128 + i * 17.5;
    if (s.isPlayer) {
      ctx.fillStyle = 'rgba(255,183,3,0.28)';
      rr(ctx, W - 226, y - 8.5, 200, 17, 6); ctx.fill();
    }
    ctx.fillStyle = s.racer.color;
    ctx.beginPath(); ctx.arc(W - 212, y, 5.5, 0, Math.PI * 2); ctx.fill();
    text(`${i + 1}. ${s.racer.name}`, W - 200, y + 0.5, 15, s.isPlayer ? '#ffe8a3' : '#e9defc', 'left', s.isPlayer ? 900 : 700);
    if (s.finished) text(fmtTime(s.finishTime), W - 34, y + 0.5, 13, '#90e0a8', 'right', 700);
  });
  }
  // held item slot, top-centre
  if (game.state !== 'finished') {
  const slotX = W / 2 - 46, slotY = 16;
  panel(slotX, slotY, 92, 92, 0.72);
  const shown = player.rouletteT > 0 ? player.rouletteItem : player.heldItem;
  if (shown) {
    const item = ITEMS[shown];
    ctx.fillStyle = item.color;
    ctx.beginPath(); ctx.arc(W / 2, slotY + 40, 27, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff3d6'; ctx.lineWidth = 3; ctx.stroke();
    text(item.icon, W / 2, slotY + 42, 34, '#fff8ec', 'center', 900);
    text(player.rouletteT > 0 ? '…' : item.label.split(' ')[0].toUpperCase(), W / 2, slotY + 80, 14, '#ffe8a3', 'center', 900);
  } else {
    ctx.strokeStyle = 'rgba(255,243,214,0.4)';
    ctx.setLineDash([6, 6]); ctx.lineWidth = 2.5;
    rr(ctx, slotX + 12, slotY + 12, 68, 56, 10); ctx.stroke();
    ctx.setLineDash([]);
    text('ITEM', W / 2, slotY + 82, 14, '#cdbcf0', 'center', 900);
  }
  }
  // minimap, bottom-left
  const mapX = 18, mapY = H - 178, mapW = 178, mapH = 160;
  panel(mapX, mapY, mapW, mapH, 0.6);
  text('MARIGOLD BAY', mapX + mapW / 2, mapY + 18, 14, '#ffd166', 'center', 900);
  const px = (p) => mapX + 16 + p[0] * (mapW - 32);
  const py = (p) => mapY + 34 + p[1] * (mapH - 48);
  ctx.strokeStyle = 'rgba(255,243,214,0.9)';
  ctx.lineWidth = 5; ctx.lineJoin = 'round';
  ctx.beginPath();
  minimapPts.forEach((p, i) => { if (i === 0) ctx.moveTo(px(p), py(p)); else ctx.lineTo(px(p), py(p)); });
  ctx.closePath(); ctx.stroke();
  const dotFor = (dist, color, isPlayer) => {
    const wrapped = ((dist % trackLength) + trackLength) % trackLength;
    const p = minimapPts[Math.floor(wrapped / SEG_LEN) % minimapPts.length];
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(px(p), py(p), isPlayer ? 6.5 : 4.5, 0, Math.PI * 2); ctx.fill();
    if (isPlayer) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.stroke(); }
  };
  for (const r of rivals) dotFor(r.dist, r.color, false);
  dotFor(player.dist, PLAYER.color, true);
  // speedometer, bottom-right
  const kmh = Math.round(player.speed / MAX_SPEED * 148);
  panel(W - 196, H - 138, 178, 120, 0.6);
  const cx = W - 107, cy = H - 62, rad = 52;
  ctx.strokeStyle = 'rgba(255,243,214,0.25)';
  ctx.lineWidth = 10; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(cx, cy, rad, Math.PI * 0.85, Math.PI * 2.15); ctx.stroke();
  const frac = clamp(player.speed / BOOST_SPEED, 0, 1);
  ctx.strokeStyle = player.boostT > 0 ? '#fb8500' : '#ffd166';
  ctx.beginPath(); ctx.arc(cx, cy, rad, Math.PI * 0.85, Math.PI * (0.85 + 1.3 * frac)); ctx.stroke();
  text(String(kmh), cx, cy - 4, 40, '#fff3d6', 'center', 900);
  text('km/h', cx, cy + 26, 15, '#cdbcf0', 'center', 800);
  if (player.boostT > 0) text('BOOST!', cx, H - 128, 16, '#ffb703', 'center', 900);
  // controls hint + status flags
  if (game.state === 'race') {
    text('←→ steer · ↑ gas · SPACE item · SHIFT drift · P pause', W / 2, H - 20, 15, 'rgba(255,243,214,0.75)', 'center', 700);
    if (Math.abs(player.x) > 1.02 && player.speed > 2000) {
      text('OFF TRACK!', W / 2, 150, 24, '#ff8fab', 'center', 900);
    }
    if (player.shield) text('◎ shield', W / 2 + 74, 62, 16, '#8ecae6', 'left', 800);
    if (player.starT > 0) text(`★ ${player.starT.toFixed(0)}s`, W / 2 + 74, 86, 16, '#e0aaff', 'left', 800);
  }
  if (isMuted()) text('muted (M)', 36, 140, 15, '#cdbcf0');
  // centre message banner
  if (game.messageT > 0 && game.message) {
    const pop = 1 + Math.max(0, game.messageT - 1.9) * 0.35;
    ctx.save();
    ctx.translate(game.state === 'finished' ? W * 0.29 : W / 2, 176);
    ctx.scale(pop, pop);
    ctx.font = '900 44px "Trebuchet MS",sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 9; ctx.strokeStyle = 'rgba(34,18,54,0.85)';
    ctx.strokeText(game.message, 0, 0);
    ctx.fillStyle = game.messageColor;
    ctx.fillText(game.message, 0, 0);
    ctx.restore();
  }
  // touch controls
  if (game.touchMode && game.state === 'race') {
    for (const [label, x] of [['◀', 226], ['▶', 316], ['ITEM', W - 330], ['GAS', W - 240]]) {
      ctx.fillStyle = 'rgba(34,18,54,0.5)';
      ctx.beginPath(); ctx.arc(x, H - 84, 40, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,183,3,0.7)'; ctx.lineWidth = 2.5; ctx.stroke();
      text(label, x, H - 83, label.length > 1 ? 17 : 26, '#fff3d6', 'center', 900);
    }
  }
}

function drawCountdown() {
  if (game.state !== 'countdown') return;
  const count = clamp(Math.ceil(game.countT - 0.6), 1, 3);
  // start lights
  for (let i = 0; i < 3; i++) {
    const lx = W / 2 + (i - 1) * 92;
    ctx.fillStyle = 'rgba(34,18,54,0.8)';
    ctx.beginPath(); ctx.arc(lx, 196, 34, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = i < 4 - count ? '#e63946' : 'rgba(255,243,214,0.25)';
    ctx.beginPath(); ctx.arc(lx, 196, 25, 0, Math.PI * 2); ctx.fill();
  }
  ctx.font = '900 150px "Trebuchet MS",sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 16; ctx.strokeStyle = 'rgba(34,18,54,0.9)';
  ctx.strokeText(String(count), W / 2, 338);
  ctx.fillStyle = '#ffd166';
  ctx.fillText(String(count), W / 2, 338);
  text('Hold ↑ to rev — go on green!', W / 2, 448, 22, '#fff3d6', 'center', 800);
}

function drawTitle() {
  if (game.state !== 'title') return;
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, 'rgba(30,12,54,0.42)');
  grad.addColorStop(0.55, 'rgba(30,12,54,0)');
  grad.addColorStop(1, 'rgba(30,12,54,0.55)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '900 92px "Trebuchet MS",sans-serif';
  ctx.lineWidth = 15; ctx.strokeStyle = 'rgba(43,16,85,0.92)';
  ctx.strokeText('MARIGOLD BAY', W / 2, 104);
  const titleGrad = ctx.createLinearGradient(0, 58, 0, 150);
  titleGrad.addColorStop(0, '#ffe8a3');
  titleGrad.addColorStop(1, '#fb8500');
  ctx.fillStyle = titleGrad;
  ctx.fillText('MARIGOLD BAY', W / 2, 104);
  ctx.font = '900 54px "Trebuchet MS",sans-serif';
  ctx.lineWidth = 11;
  ctx.strokeText('K A R T   C U P', W / 2, 172);
  ctx.fillStyle = '#fff3d6';
  ctx.fillText('K A R T   C U P', W / 2, 172);
  text('Eight karts · three laps around the sunset harbour · first across the gantry wins', W / 2, 218, 20, '#ffe8a3', 'center', 700);
  if (game.showHelp) {
    panel(W / 2 - 330, 248, 660, 252, 0.88);
    const lines = [
      ['Drive', '← → or A / D to steer, ↑ / W gas, ↓ / S brake'],
      ['Drift', 'hold SHIFT while steering, release for a boost'],
      ['Items', 'drive through a golden crate, SPACE to use it'],
      ['Sunburst Boost', ITEMS.boost.blurb],
      ['Bubble Shield', ITEMS.shield.blurb],
      ['Marigold Peel', ITEMS.peel.blurb + ' — rivals spin on it'],
      ['Comet Star', ITEMS.star.blurb + ' for six seconds'],
      ['Mouse / touch', 'click buttons; hold a screen side to steer'],
    ];
    lines.forEach(([k, v], i) => {
      text(k, W / 2 - 300, 282 + i * 27, 18, '#ffd166', 'left', 900);
      text(v, W / 2 - 92, 282 + i * 27, 18, '#fff3d6', 'left', 700);
    });
  }
  drawButton(W / 2 - 150, 528, 300, 62, '🏁  START RACE', startCountdown, true);
  drawButton(W / 2 - 150, 604, 300, 50, game.showHelp ? 'Hide help' : 'How to play', () => { game.showHelp = !game.showHelp; });
  text('Enter also starts · M mutes', W / 2, 686, 15, 'rgba(255,243,214,0.8)', 'center', 700);
}

function drawPaused() {
  if (game.state !== 'paused') return;
  ctx.fillStyle = 'rgba(24,10,44,0.62)';
  ctx.fillRect(0, 0, W, H);
  panel(W / 2 - 210, 218, 420, 280, 0.92);
  text('PAUSED', W / 2, 278, 46, '#ffd166', 'center', 900);
  text(`Lap ${clamp(player.lap, 1, TOTAL_LAPS)}/${TOTAL_LAPS} · ${ORDINALS[player.rank - 1]} of 8 · ${fmtTime(game.raceTime)}`, W / 2, 326, 19, '#e9defc', 'center', 700);
  drawButton(W / 2 - 140, 356, 280, 56, 'Resume', () => { game.state = 'race'; }, true);
  drawButton(W / 2 - 140, 424, 280, 50, 'Restart race', startCountdown);
}

function drawFinished() {
  if (game.state !== 'finished') return;
  const rank = player.rank;
  const panelX = 756, panelY = 92, panelW = 470, panelH = 500;
  panel(panelX, panelY, panelW, panelH, 0.9);
  text(rank === 1 ? '🏆 YOU WIN!' : `FINISH — ${ORDINALS[rank - 1]}`, panelX + panelW / 2, panelY + 46, 40, '#ffd166', 'center', 900);
  text(`Marigold Bay Kart Cup · ${fmtTime(player.finishTime)}`, panelX + panelW / 2, panelY + 88, 17, '#cdbcf0', 'center', 700);
  standings().forEach((s, i) => {
    const y = panelY + 132 + i * 36;
    if (s.isPlayer) {
      ctx.fillStyle = 'rgba(255,183,3,0.3)';
      rr(ctx, panelX + 18, y - 16, panelW - 36, 33, 9); ctx.fill();
    }
    text(ORDINALS[i], panelX + 44, y, 20, i === 0 ? '#ffd166' : '#e9defc', 'center', 900);
    ctx.fillStyle = s.racer.color;
    ctx.beginPath(); ctx.arc(panelX + 92, y, 9, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff3d6'; ctx.lineWidth = 2; ctx.stroke();
    text(s.racer.name, panelX + 114, y, 20, s.isPlayer ? '#ffe8a3' : '#fff3d6', 'left', s.isPlayer ? 900 : 700);
    let result;
    if (s.finished) result = fmtTime(s.finishTime);
    else {
      const remain = TOTAL_LAPS * trackLength - s.dist;
      result = `+${(remain / (MAX_SPEED * 0.9)).toFixed(1)}s`;
    }
    text(result, panelX + panelW - 36, y, 18, '#cdbcf0', 'right', 700);
  });
  if (player.lapTimes.length) {
    text(`Your laps: ${player.lapTimes.map(fmtTime).join('  ·  ')}`, panelX + panelW / 2, panelY + 434, 16, '#e9defc', 'center', 700);
  }
  drawButton(panelX + panelW / 2 - 140, panelY + panelH - 50, 280, 44, 'Race again', startCountdown, true);
}

// ------------------------------------------------------------ shot scenes --
// ?shot=grid|race|boost|finish&seed=1 freezes a real race state so the
// entry screenshots are deterministic renders of this same code.
function seedConfetti() {
  const rng = mulberry32(4242);
  const colors = ['#ffb703', '#ff5d8f', '#8ecae6', '#90e0a8', '#e0aaff', '#fff3d6'];
  game.particles = [];
  for (let i = 0; i < 150; i++) {
    game.particles.push({
      x: 60 + rng() * 700, y: 40 + rng() * 430,
      vx: (rng() - 0.5) * 60, vy: 40 + rng() * 90,
      life: 2, maxLife: 2, color: colors[i % colors.length],
      size: 5 + rng() * 6, grav: 0,
    });
  }
}

function applyShot(name) {
  resetRace();
  game.frozen = true;
  if (name === 'grid') {
    game.state = 'countdown';
    game.countT = 3.0; game.lastCount = 3;
    game.camExtra = 1000; game.camLane = 0;
    game.animT = 0.4;
    player.rank = 8;
  } else if (name === 'race') {
    game.state = 'race';
    const row = itemRows[2];
    player.dist = trackLength + row.z - 2500;
    player.x = -0.18; player.speed = 9300; player.steerVis = 0.55;
    player.lap = 2; player.lapTimes = [41.2]; player.lapStart = 41.2;
    game.raceTime = 58.6; game.animT = 12.3;
    player.heldItem = 'shield';
    rivals[0].dist = player.dist + 980; rivals[0].lane = -0.72;
    rivals[1].dist = player.dist + 1850; rivals[1].lane = 0.72;
    rivals[2].dist = player.dist - 2600; rivals[2].lane = 0.4;
    rivals[3].dist = player.dist - 3400; rivals[3].lane = -0.4;
    rivals[4].dist = player.dist - 4300; rivals[4].lane = 0.1;
    rivals[5].dist = player.dist - 5200; rivals[5].lane = -0.2;
    rivals[6].dist = player.dist - 6100; rivals[6].lane = 0.3;
    peels.push({ dist: player.dist + 3600, lane: 0.45, owner: 'Juno' });
    player.rank = 3;
    showMessage('Item crates ahead!', '#ffe8a3', 3);
  } else if (name === 'boost') {
    game.state = 'race';
    player.dist = 2 * trackLength + Math.floor(trackLength * 0.60) + 5200;
    player.x = 0.22; player.speed = 13700; player.steerVis = 1;
    player.boostT = 2.0; player.drifting = true; player.driftT = 0.9;
    player.lap = 3; player.lapTimes = [41.2, 39.8]; player.lapStart = 81.0;
    game.raceTime = 97.4; game.animT = 21.7;
    rivals[0].dist = player.dist + 1150; rivals[0].lane = -0.3;
    rivals[1].dist = player.dist - 2100; rivals[1].lane = 0.42;
    rivals[2].dist = player.dist - 3300; rivals[2].lane = -0.38;
    rivals[3].dist = player.dist - 4500; rivals[3].lane = 0.15;
    rivals[4].dist = player.dist - 5600; rivals[4].lane = -0.1;
    rivals[5].dist = player.dist - 6700; rivals[5].lane = 0.3;
    rivals[6].dist = player.dist - 7800; rivals[6].lane = -0.3;
    const rng = mulberry32(99);
    game.particles = [];
    for (let i = 0; i < 42; i++) {
      game.particles.push({
        x: 500 + rng() * 280, y: 610 + rng() * 70,
        vx: (rng() - 0.5) * 260, vy: -40 - rng() * 130,
        life: 0.6, maxLife: 0.6,
        color: ['#ffd166', '#fb8500', '#bde0fe'][i % 3],
        size: 4 + rng() * 5, grav: 0,
      });
    }
    player.rank = 2;
    showMessage('SUNBURST BOOST!', '#ffd166', 3);
  } else if (name === 'finish') {
    game.state = 'finished';
    player.dist = TOTAL_LAPS * trackLength - 3200;
    player.x = -0.12; player.speed = 9900; player.boostT = 1.2;
    player.lap = 3; player.lapTimes = [41.2, 39.8, 37.4];
    player.finished = true; player.finishTime = 118.4; player.rank = 1;
    game.raceTime = 118.4; game.animT = 33.1;
    const gaps = [2700, 4700, 6800, 8800, 11000, 13200, 15500];
    rivals.forEach((r, i) => {
      r.dist = player.dist - gaps[i];
      r.lane = [-0.35, 0.4, -0.1, 0.25, -0.45, 0.1, -0.25][i];
    });
    seedConfetti();
    showMessage('FINISH — 1st!', '#ffd166', 4);
  }
}

// ----------------------------------------------------------------- loop ---
function render() {
  buttons = [];
  renderWorld();
  drawHUD();
  drawCountdown();
  drawTitle();
  drawPaused();
  drawFinished();
}

buildTrack();
resetRace();
game.state = 'title';
game.camExtra = 1000;
game.camLane = 0;

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) applyShot(shot);

let lastTs = performance.now();
function frame(ts) {
  const dt = Math.min(1 / 30, Math.max(0, (ts - lastTs) / 1000));
  lastTs = ts;
  if (!game.frozen) update(dt);
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Small handle for automated smoke tests; harmless in normal play.
window.__kart = { game, player, rivals: () => rivals, standings, startCountdown, trackLength: () => trackLength };
