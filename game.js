'use strict';
/* ============================================================
   DARK SOUPS — an overcooked soulslike
   Cook. Serve. Die. Reclaim your souls. Feed the Glutton.
   ============================================================ */

// ---------- constants ----------
const T = 48, MAPW = 16, MAPH = 10;
const W = 960, H = 600;
const OFFX = (W - MAPW * T) / 2;      // 96
const OFFY = 92;

const MAP = [
  '#OO##BB##SS##VV#',
  '#..............#',
  '#..............#',
  'M....CC..CC....T',
  '#....CC..CC....#',
  '#..G........G..#',
  '#..............#',
  'X..............#',
  '#F.............#',
  '################',
];

const RECIPES = {
  abyssal: { name: 'Abyssal Broth',   needs: ['onion', 'onion', 'tomato'],       liquid: '#7a5cae', flavor: 'The darkness is sated, for now.' },
  mercy:   { name: 'Stew of Mercy',   needs: ['mushroom', 'mushroom', 'onion'],  liquid: '#c9a86a', flavor: 'A brief kindness in a cruel kitchen.' },
  crimson: { name: 'Crimson Pottage', needs: ['tomato', 'tomato', 'mushroom'],   liquid: '#a83232', flavor: 'Thick as the blood of the fallen.' },
};
const RECIPE_KEYS = Object.keys(RECIPES);
const RAW = ['onion', 'tomato', 'mushroom'];

const CHOP_TIME = 1.4, COOK_TIME = 8, BURN_TIME = 15;
const FEASTS_FOR_BOSS = 5;
const SERVE_SOULS = 50;

// ---------- canvas ----------
const cv = document.getElementById('game');
const cx = cv.getContext('2d');
if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    this.moveTo(x + r, y); this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r);
    this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r); this.closePath();
    return this;
  };
}

// ---------- audio ----------
let AC = null;
function initAudio() {
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; } }
  if (AC && AC.state === 'suspended') AC.resume();
}
function tone(freq, dur, type, vol, glideTo) {
  if (!AC) return;
  try {
    const o = AC.createOscillator(), g = AC.createGain(), t0 = AC.currentTime;
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t0);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, glideTo), t0 + dur);
    g.gain.setValueAtTime(vol || 0.08, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(AC.destination);
    o.start(t0); o.stop(t0 + dur + 0.02);
  } catch (e) {}
}
function noiseSfx(dur, vol, filt) {
  if (!AC) return;
  try {
    const n = Math.floor(AC.sampleRate * dur), buf = AC.createBuffer(1, n, AC.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = AC.createBufferSource(); s.buffer = buf;
    const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filt || 900;
    const g = AC.createGain(); g.gain.value = vol || 0.1;
    s.connect(f); f.connect(g); g.connect(AC.destination); s.start();
  } catch (e) {}
}
const sfx = {
  chop:    () => { noiseSfx(0.05, 0.12, 2200); tone(190, 0.05, 'square', 0.05); },
  chopDone:() => { tone(520, 0.09, 'triangle', 0.07, 780); },
  pickup:  () => { tone(500, 0.05, 'triangle', 0.05); },
  place:   () => { tone(310, 0.06, 'sine', 0.06); },
  plop:    () => { tone(240, 0.10, 'sine', 0.07, 130); },
  serve:   () => { tone(660, 0.16, 'triangle', 0.08); setTimeout(() => tone(880, 0.24, 'triangle', 0.08), 110); },
  cookDone:() => { tone(990, 0.3, 'triangle', 0.07); },
  burn:    () => { tone(140, 0.4, 'sawtooth', 0.06, 60); noiseSfx(0.35, 0.08, 500); },
  roll:    () => { noiseSfx(0.16, 0.09, 700); },
  swing:   () => { noiseSfx(0.08, 0.07, 1600); },
  hit:     () => { tone(130, 0.09, 'sawtooth', 0.09, 70); },
  hurt:    () => { tone(90, 0.2, 'square', 0.11, 45); noiseSfx(0.12, 0.1, 600); },
  death:   () => { tone(150, 1.4, 'sine', 0.12, 40); setTimeout(() => tone(100, 1.8, 'sine', 0.1, 30), 350); },
  flask:   () => { tone(220, 0.28, 'sine', 0.08, 90); setTimeout(() => tone(180, 0.2, 'sine', 0.06, 80), 200); },
  souls:   () => { tone(1180, 0.22, 'sine', 0.05, 1500); tone(760, 0.3, 'sine', 0.04); },
  bonfire: () => { tone(392, 0.5, 'sine', 0.05); setTimeout(() => tone(494, 0.55, 'sine', 0.05), 160); setTimeout(() => tone(587, 0.8, 'sine', 0.05), 340); },
  expire:  () => { tone(110, 0.35, 'sawtooth', 0.08, 55); },
  roar:    () => { tone(70, 0.9, 'sawtooth', 0.13, 32); noiseSfx(0.7, 0.1, 300); },
  eat:     () => { noiseSfx(0.1, 0.13, 800); setTimeout(() => noiseSfx(0.1, 0.13, 700), 150); setTimeout(() => noiseSfx(0.12, 0.13, 600), 300); },
  slam:    () => { tone(60, 0.35, 'sine', 0.15, 30); noiseSfx(0.3, 0.14, 350); },
  victory: () => { [392, 494, 587, 784].forEach((f, i) => setTimeout(() => tone(f, 0.6, 'triangle', 0.07), i * 180)); },
  upgrade: () => { tone(523, 0.14, 'triangle', 0.07); setTimeout(() => tone(659, 0.2, 'triangle', 0.07), 100); },
  deny:    () => { tone(160, 0.12, 'square', 0.06); },
};

// ---------- input ----------
const keys = {};
let pressQueue = [];
let JP = new Set();
const PREVENT = [' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'];
document.addEventListener('keydown', (e) => {
  initAudio();
  const k = e.key.toLowerCase();
  if (!keys[k]) pressQueue.push(k);
  keys[k] = true;
  if (PREVENT.includes(k)) e.preventDefault();
});
document.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });

// ---------- helpers ----------
function tileAt(c, r) { return (MAP[r] && MAP[r][c]) || '#'; }
function isSolid(c, r) { const ch = tileAt(c, r); return !(ch === '.' || ch === 'G'); }
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function dist(ax, ay, bx, by) { return Math.hypot(bx - ax, by - ay); }
function rand(a, b) { return a + Math.random() * (b - a); }
function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function key2(c, r) { return c + ',' + r; }

// axis-separated circle-vs-grid movement (circle approximated as AABB)
function moveCircle(o, r, dx, dy) {
  o.x += dx;
  resolveAxis(o, r, true, dx);
  o.y += dy;
  resolveAxis(o, r, false, dy);
}
function resolveAxis(o, r, horiz, delta) {
  const c0 = Math.floor((o.x - r) / T), c1 = Math.floor((o.x + r) / T);
  const r0 = Math.floor((o.y - r) / T), r1 = Math.floor((o.y + r) / T);
  for (let rr = r0; rr <= r1; rr++) {
    for (let cc = c0; cc <= c1; cc++) {
      if (!isSolid(cc, rr)) continue;
      const tx0 = cc * T, ty0 = rr * T;
      if (o.x + r <= tx0 || o.x - r >= tx0 + T || o.y + r <= ty0 || o.y - r >= ty0 + T) continue;
      if (horiz) {
        if (delta > 0) o.x = tx0 - r; else if (delta < 0) o.x = tx0 + T + r;
        else o.x = (o.x < tx0 + T / 2) ? tx0 - r : tx0 + T + r;
      } else {
        if (delta > 0) o.y = ty0 - r; else if (delta < 0) o.y = ty0 + T + r;
        else o.y = (o.y < ty0 + T / 2) ? ty0 - r : ty0 + T + r;
      }
    }
  }
}

// ---------- game state ----------
let state = 'title';   // title | play | pause | dead | victory
let P = null;
let enemies = [], orders = [], particles = [], popups = [], msgs = [];
let pots = {}, boards = {}, counters = {};
let boss = null, stain = null;
let feasts = 0, deaths = 0, upgN = 0;
let orderTimer = 0, spawnTimer = 6, restHold = 0, deadT = 0, fade = 0, shake = 0;
let bossIntroT = 0, victoryT = 0, gameTime = 0, hintT = 0;
let grates = [], stainWarned = false;

function newGame() {
  P = {
    x: 2.5 * T, y: 8.5 * T, r: 14,
    fx: 0, fy: -1,
    hp: 100, maxhp: 100, st: 100, maxst: 100, stDelay: 0, stFlash: 0,
    carry: null, roll: 0, rollDx: 0, rollDy: 0, ifr: 0,
    atkCd: 0, atkAnim: 0, drink: 0, drinkHealed: false,
    flask: 3, flaskMax: 3, souls: 0,
    kbT: 0, kbx: 0, kby: 0, hurtFlash: 0,
  };
  enemies = []; orders = []; particles = []; popups = []; msgs = [];
  pots = {}; boards = {}; counters = {}; grates = [];
  boss = null; stain = null; stainWarned = false;
  feasts = 0; deaths = 0; upgN = 0;
  orderTimer = 4; spawnTimer = 7; restHold = 0; deadT = 0; fade = 1; shake = 0;
  bossIntroT = 0; victoryT = 0; gameTime = 0; hintT = 22;
  for (let r = 0; r < MAPH; r++) for (let c = 0; c < MAPW; c++) {
    const ch = tileAt(c, r);
    if (ch === 'S') pots[key2(c, r)] = { items: [], state: 'idle', t: 0, result: null };
    if (ch === 'B') boards[key2(c, r)] = { item: null, prog: 0 };
    if (ch === 'C') counters[key2(c, r)] = { item: null };
    if (ch === 'G') grates.push({ c, r });
  }
  spawnEnemy('rat');
  message('The kitchen hungers. Serve ' + FEASTS_FOR_BOSS + ' feasts to summon the master.');
}

function message(text, dur) { msgs.push({ text, t: 0, dur: dur || 4 }); if (msgs.length > 3) msgs.shift(); }
function popup(x, y, text, color) { popups.push({ x, y, text, color: color || '#d8d0b8', t: 0 }); }

function spawnEnemy(type, atGrate) {
  const g = atGrate || pick(grates);
  if (!g) return;
  const e = {
    type, x: g.c * T + T / 2, y: g.r * T + T / 2,
    hp: type === 'rat' ? 30 : 55, maxhp: type === 'rat' ? 30 : 55,
    r: type === 'rat' ? 10 : 13,
    cd: 1.2, hitFlash: 0, kbT: 0, kbx: 0, kby: 0,
    hopT: rand(0.5, 1.5), hopping: 0, emerge: 0.6, wob: rand(0, 6),
  };
  enemies.push(e);
}

// ---------- player damage / death ----------
function hurtPlayer(dmg, sx, sy, pierce) {
  if (!P || state !== 'play') return;
  if (P.ifr > 0 && !pierce) return;
  P.hp -= dmg;
  P.hurtFlash = 0.25;
  shake = Math.max(shake, 7);
  sfx.hurt();
  if (sx !== undefined) {
    const d = Math.max(1, dist(sx, sy, P.x, P.y));
    P.kbx = (P.x - sx) / d * 240; P.kby = (P.y - sy) / d * 240; P.kbT = 0.16;
  }
  P.ifr = Math.max(P.ifr, 0.5);
  if (P.hp <= 0) die();
}

function die() {
  P.hp = 0;
  state = 'dead'; deadT = 0; deaths++;
  sfx.death();
  const hadStain = stain && stain.amt > 0;
  if (P.souls > 0) {
    stain = { x: clamp(P.x, T + 20, (MAPW - 1) * T - 20), y: clamp(P.y, T + 20, (MAPH - 1) * T - 20), amt: P.souls };
    if (hadStain) message('Your unclaimed souls are gone forever.');
  } else if (!P.souls) {
    // nothing dropped
  }
  P.souls = 0;
}

function respawn() {
  P.x = 2.5 * T; P.y = 8.5 * T;
  P.hp = P.maxhp; P.st = P.maxst; P.flask = P.flaskMax;
  P.carry = null; P.roll = 0; P.ifr = 1.2; P.drink = 0; P.kbT = 0;
  enemies = [];
  spawnEnemy('rat');
  spawnTimer = 8;
  if (boss && boss.state !== 'dying') {
    boss.hp = boss.max; boss.state = 'idle'; boss.t = 0; boss.atkTimer = 3.5;
    boss.demand = pick(RECIPE_KEYS);
    boss.x = 8 * T; boss.y = 5.5 * T;
    message('The Glutton awaits, unharmed. His hunger is eternal.');
  }
  state = 'play'; fade = 1;
}

// ---------- interaction ----------
function findTarget() {
  const px = Math.floor(P.x / T), py = Math.floor(P.y / T);
  const probeX = P.x + P.fx * 34, probeY = P.y + P.fy * 34;
  let best = null, bestD = 1e9;
  for (let r = py - 1; r <= py + 1; r++) {
    for (let c = px - 1; c <= px + 1; c++) {
      const ch = tileAt(c, r);
      if ('OTMBSVXCF'.indexOf(ch) < 0) continue;
      const cxp = c * T + T / 2, cyp = r * T + T / 2;
      if (dist(P.x, P.y, cxp, cyp) > 78) continue;
      const d = dist(probeX, probeY, cxp, cyp);
      if (d < bestD) { bestD = d; best = { c, r, ch }; }
    }
  }
  return best;
}

function doInteractPress(tg) {
  const ch = tg.ch, k = key2(tg.c, tg.r);
  // crates
  if (ch === 'O' || ch === 'T' || ch === 'M') {
    if (P.carry) { message('Your hands are full.'); sfx.deny(); return; }
    P.carry = ch === 'O' ? 'onion' : ch === 'T' ? 'tomato' : 'mushroom';
    sfx.pickup(); return;
  }
  if (ch === 'B') {
    const b = boards[k];
    if (P.carry && RAW.includes(P.carry) && !b.item) { b.item = P.carry; b.prog = 0; P.carry = null; sfx.place(); return; }
    if (!P.carry && b.item && b.item.endsWith('_c')) { P.carry = b.item; b.item = null; b.prog = 0; sfx.pickup(); return; }
    if (P.carry && b.item) { message('The board is occupied.'); sfx.deny(); }
    return;
  }
  if (ch === 'S') {
    const pot = pots[k];
    if (pot.state === 'idle' && P.carry && P.carry.endsWith('_c')) {
      pot.items.push(P.carry.replace('_c', '')); P.carry = null; sfx.plop();
      if (pot.items.length >= 3) { pot.state = 'cook'; pot.t = 0; }
      return;
    }
    if (pot.state === 'idle' && P.carry && RAW.includes(P.carry)) { message('It must be chopped first.'); sfx.deny(); return; }
    if (pot.state === 'done' && !P.carry) {
      P.carry = 'soup_' + pot.result;
      pot.items = []; pot.state = 'idle'; pot.t = 0; pot.result = null;
      sfx.pickup();
      if (P.carry === 'soup_sludge') message('Nameless sludge. Only the bin will accept it.');
      return;
    }
    if (pot.state === 'burnt' && !P.carry) {
      P.carry = 'burnt'; pot.items = []; pot.state = 'idle'; pot.t = 0; pot.result = null;
      sfx.pickup(); message('Charred beyond redemption.');
      return;
    }
    if (pot.state === 'cook') { message('It is not yet ready.'); }
    return;
  }
  if (ch === 'C') {
    const ct = counters[k];
    if (P.carry && !ct.item) { ct.item = P.carry; P.carry = null; sfx.place(); return; }
    if (!P.carry && ct.item) { P.carry = ct.item; ct.item = null; sfx.pickup(); return; }
    return;
  }
  if (ch === 'X') {
    if (P.carry) { message('Cast into the abyss.'); P.carry = null; sfx.plop(); }
    return;
  }
  if (ch === 'V') {
    if (boss) { message('The patrons have fled. Only the Glutton remains.'); sfx.deny(); return; }
    if (!P.carry || !P.carry.startsWith('soup_')) { sfx.deny(); return; }
    const rk = P.carry.replace('soup_', '');
    if (rk === 'sludge') { message('No patron craves this.'); sfx.deny(); return; }
    const idx = orders.findIndex(o => o.recipe === rk);
    if (idx < 0) { message('No patron craves the ' + RECIPES[rk].name + '.'); sfx.deny(); return; }
    orders.splice(idx, 1);
    P.carry = null;
    feasts++;
    P.souls += SERVE_SOULS;
    popup(P.x + OFFX, P.y + OFFY - 30, '+' + SERVE_SOULS + ' souls', '#e8d88a');
    message(RECIPES[rk].name + ' is served. ' + RECIPES[rk].flavor);
    sfx.serve();
    if (feasts >= FEASTS_FOR_BOSS && !boss) startBoss();
    return;
  }
}

function feedBoss() {
  if (!boss || boss.state === 'dying' || boss.state === 'stagger') return false;
  if (!P.carry || !P.carry.startsWith('soup_')) return false;
  if (dist(P.x, P.y, boss.x, boss.y) > 105) return false;
  const rk = P.carry.replace('soup_', '');
  if (rk !== boss.demand) {
    message('The Glutton spurns it. He demands ' + RECIPES[boss.demand].name + '.');
    sfx.deny();
    return true;
  }
  P.carry = null;
  boss.hp -= 30;
  boss.flash = 0.4;
  sfx.eat();
  popup(boss.x + OFFX, boss.y + OFFY - 70, '-30', '#e8d88a');
  if (boss.hp <= 0) { killBoss(); return true; }
  boss.state = 'stagger'; boss.t = 0;
  message('The Glutton devours it — gorged, he staggers!');
  return true;
}

function startBoss() {
  boss = {
    x: 8 * T, y: 5.5 * T, r: 26,
    hp: 100, max: 100, shownHp: 100,
    state: 'intro', t: 0, atkTimer: 4,
    demand: pick(RECIPE_KEYS),
    tx: 0, ty: 0, minionT: 14, flash: 0, wob: 0,
  };
  orders = [];
  bossIntroT = 3.2;
  shake = 10;
  sfx.roar();
  message('The doors slam shut. The patrons flee into the dark.');
}

function killBoss() {
  boss.state = 'dying'; boss.t = 0;
  P.souls += 500;
  popup(boss.x + OFFX, boss.y + OFFY - 60, '+500 souls', '#e8d88a');
  sfx.victory();
}

// ---------- update ----------
function update(dt) {
  gameTime += dt;
  JP = new Set(pressQueue); pressQueue.length = 0;

  // global particles / popups / msgs always tick
  updateFx(dt);

  if (state === 'title' || state === 'victory') {
    if (JP.has('enter')) { newGame(); state = 'play'; }
    return;
  }
  if (state === 'pause') {
    if (JP.has('escape') || JP.has('p') || JP.has('enter')) state = 'play';
    return;
  }
  if (state === 'dead') {
    deadT += dt;
    if (deadT > 3.4) respawn();
    return;
  }
  if (state !== 'play') return;
  if (JP.has('escape') || JP.has('p')) { state = 'pause'; return; }

  if (fade > 0) fade = Math.max(0, fade - dt * 1.2);
  if (shake > 0) shake = Math.max(0, shake - dt * 22);
  if (hintT > 0) hintT -= dt;
  if (bossIntroT > 0) bossIntroT -= dt;

  updatePlayer(dt);
  updateStations(dt);
  if (!boss) updateOrders(dt);
  updateEnemies(dt);
  if (boss) updateBoss(dt);

  // bloodstain reclaim (state may have flipped to 'dead' mid-frame; the dead
  // player must not reabsorb the stain dropped at their own feet)
  if (state === 'play' && stain && dist(P.x, P.y, stain.x, stain.y) < 26) {
    P.souls += stain.amt;
    popup(stain.x + OFFX, stain.y + OFFY - 16, '+' + stain.amt + ' souls', '#e8d88a');
    message('Souls reclaimed.');
    stain = null;
    sfx.souls();
  }

  // boss victory timing
  if (boss && boss.state === 'dying' && boss.t > 2.2) {
    state = 'victory'; victoryT = 0;
  }
}

function updatePlayer(dt) {
  // timers
  P.ifr = Math.max(0, P.ifr - dt);
  P.atkCd = Math.max(0, P.atkCd - dt);
  P.atkAnim = Math.max(0, P.atkAnim - dt);
  P.hurtFlash = Math.max(0, P.hurtFlash - dt);
  P.stFlash = Math.max(0, P.stFlash - dt);
  P.stDelay = Math.max(0, P.stDelay - dt);
  if (P.stDelay <= 0 && P.roll <= 0) P.st = Math.min(P.maxst, P.st + 42 * dt);

  // input vector
  let ix = 0, iy = 0;
  if (keys['w'] || keys['arrowup']) iy -= 1;
  if (keys['s'] || keys['arrowdown']) iy += 1;
  if (keys['a'] || keys['arrowleft']) ix -= 1;
  if (keys['d'] || keys['arrowright']) ix += 1;
  const il = Math.hypot(ix, iy);
  if (il > 0) { ix /= il; iy /= il; P.fx = ix; P.fy = iy; }

  // drinking
  if (P.drink > 0) {
    P.drink -= dt;
    if (!P.drinkHealed && P.drink < 0.45) {
      P.drinkHealed = true;
      P.hp = Math.min(P.maxhp, P.hp + 45);
      popup(P.x + OFFX, P.y + OFFY - 28, '+45', '#7fb069');
    }
  } else if (JP.has('q') && P.flask > 0 && P.hp < P.maxhp && P.roll <= 0) {
    P.flask--; P.drink = 0.9; P.drinkHealed = false; sfx.flask();
  }

  // roll
  if ((JP.has(' ') || JP.has('k')) && P.roll <= 0 && P.drink <= 0) {
    if (P.st >= 30) {
      P.st -= 30; P.stDelay = 0.6;
      P.roll = 0.30; P.ifr = Math.max(P.ifr, 0.38);
      if (il > 0) { P.rollDx = ix; P.rollDy = iy; } else { P.rollDx = P.fx; P.rollDy = P.fy; }
      sfx.roll();
    } else { P.stFlash = 0.4; sfx.deny(); }
  }

  // attack
  if ((JP.has('j') || JP.has('f')) && P.atkCd <= 0 && P.roll <= 0 && P.drink <= 0) {
    if (P.st >= 20) {
      P.st -= 20; P.stDelay = 0.6;
      P.atkCd = 0.45; P.atkAnim = 0.18;
      sfx.swing();
      // hit enemies in arc
      for (const e of enemies) {
        if (e.emerge > 0) continue;
        const d = dist(P.x, P.y, e.x, e.y);
        if (d > 62 + e.r) continue;
        const nx = (e.x - P.x) / (d || 1), ny = (e.y - P.y) / (d || 1);
        if (nx * P.fx + ny * P.fy < 0.35) continue;
        e.hp -= 25; e.hitFlash = 0.15;
        e.kbx = nx * 260; e.kby = ny * 260; e.kbT = 0.14;
        sfx.hit();
        spark(e.x, e.y, '#e8b04a', 5);
      }
      // chip the boss
      if (boss && boss.state !== 'dying' && boss.state !== 'intro') {
        const d = dist(P.x, P.y, boss.x, boss.y);
        if (d < 62 + boss.r) {
          const nx = (boss.x - P.x) / (d || 1), ny = (boss.y - P.y) / (d || 1);
          if (nx * P.fx + ny * P.fy > 0.2) {
            const dmg = boss.state === 'stagger' ? 8 : 4;
            boss.hp -= dmg; boss.flash = 0.2;
            popup(boss.x + OFFX, boss.y + OFFY - 60, '-' + dmg, '#c9c2ae');
            sfx.hit();
            if (boss.hp <= 0) killBoss();
          }
        }
      }
    } else { P.stFlash = 0.4; sfx.deny(); }
  }

  // movement
  let spd = 152;
  if (P.drink > 0) spd = 60;
  let mvx, mvy;
  if (P.roll > 0) {
    P.roll -= dt;
    mvx = P.rollDx * 400; mvy = P.rollDy * 400;
  } else {
    mvx = ix * spd; mvy = iy * spd;
  }
  if (P.kbT > 0) { P.kbT -= dt; mvx += P.kbx; mvy += P.kby; }
  moveCircle(P, P.r, mvx * dt, mvy * dt);

  // interact
  const tg = findTarget();
  P.target = tg;
  if (JP.has('e')) {
    if (!feedBoss() && tg) doInteractPress(tg);
  }
  // held interactions: chopping, bonfire
  let resting = false;
  if (keys['e'] && tg) {
    const k = key2(tg.c, tg.r);
    if (tg.ch === 'B') {
      const b = boards[k];
      if (b.item && RAW.includes(b.item) && !P.carry && P.roll <= 0) {
        const before = b.prog;
        b.prog += dt / CHOP_TIME;
        if (Math.floor(before * 5) !== Math.floor(b.prog * 5)) sfx.chop();
        if (b.prog >= 1) { b.item = b.item + '_c'; b.prog = 0; sfx.chopDone(); }
      }
    }
    if (tg.ch === 'F') {
      if (boss && boss.state !== 'dying') {
        if (restHold === 0) message('The bonfire is cold while the Glutton reigns.');
        restHold = 0.001; resting = true;
      } else {
        restHold += dt; resting = true;
        if (restHold >= 0.9) {
          restHold = 0;
          P.hp = P.maxhp; P.flask = P.flaskMax; P.st = P.maxst;
          enemies = []; spawnEnemy('rat'); spawnEnemy(feasts >= 1 ? 'bulb' : 'rat');
          spawnTimer = 9;
          sfx.bonfire();
          message('Rested. The kitchen stirs anew...');
          shake = 3;
        }
      }
    }
  }
  if (!resting) restHold = 0;

  // bonfire upgrades
  const bonX = 1.5 * T, bonY = 8.5 * T;
  P.nearBonfire = dist(P.x, P.y, bonX, bonY) < 110 && (!boss || boss.state === 'dying');
  if (P.nearBonfire) {
    const cost = upgradeCost();
    let bought = null;
    if (JP.has('1')) bought = 'vigor';
    if (JP.has('2')) bought = 'endurance';
    if (JP.has('3')) bought = 'flask';
    if (bought) {
      if (P.souls >= cost) {
        P.souls -= cost; upgN++;
        if (bought === 'vigor') { P.maxhp += 25; P.hp = P.maxhp; }
        if (bought === 'endurance') { P.maxst += 25; P.st = P.maxst; }
        if (bought === 'flask') { P.flaskMax += 1; P.flask = P.flaskMax; }
        sfx.upgrade();
        popup(P.x + OFFX, P.y + OFFY - 30, bought.toUpperCase() + ' +', '#e8d88a');
      } else { message('Not enough souls. (' + cost + ' required)'); sfx.deny(); }
    }
  }
}

function upgradeCost() { return Math.floor(100 * Math.pow(1.5, upgN)); }

function updateStations(dt) {
  for (const k in pots) {
    const pot = pots[k];
    if (pot.state === 'cook') {
      pot.t += dt;
      if (Math.random() < dt * 6) {
        const [c, r] = k.split(',').map(Number);
        steam(c * T + T / 2, r * T + 10);
      }
      if (pot.t >= COOK_TIME) {
        const got = pot.items.slice().sort().join(',');
        pot.result = 'sludge';
        for (const rk of RECIPE_KEYS) {
          if (RECIPES[rk].needs.slice().sort().join(',') === got) pot.result = rk;
        }
        pot.state = 'done'; pot.t = 0;
        sfx.cookDone();
      }
    } else if (pot.state === 'done') {
      pot.t += dt;
      if (pot.t >= BURN_TIME) { pot.state = 'burnt'; pot.t = 0; sfx.burn(); message('Something burns...'); }
    }
  }
}

function updateOrders(dt) {
  orderTimer -= dt;
  const maxOrders = 3;
  if ((orderTimer <= 0 || orders.length === 0) && orders.length < maxOrders) {
    const dur = Math.max(70, 105 - feasts * 5);
    orders.push({ recipe: pick(RECIPE_KEYS), t: dur, max: dur });
    orderTimer = 26;
  }
  for (let i = orders.length - 1; i >= 0; i--) {
    orders[i].t -= dt;
    if (orders[i].t <= 0) {
      orders.splice(i, 1);
      hurtPlayer(15, undefined, undefined, true);
      message("An order forsaken. The patrons' wrath scalds you.");
      sfx.expire();
      shake = Math.max(shake, 8);
    }
  }
}

function updateEnemies(dt) {
  // spawning
  if (!boss) {
    spawnTimer -= dt;
    const cap = Math.min(5, 2 + Math.floor(feasts / 2));
    if (spawnTimer <= 0 && enemies.length < cap) {
      spawnEnemy(feasts >= 1 && Math.random() < 0.35 ? 'bulb' : 'rat');
      spawnTimer = Math.max(7, 13 - feasts);
    }
  }
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    e.hitFlash = Math.max(0, e.hitFlash - dt);
    e.cd = Math.max(0, e.cd - dt);
    e.wob += dt * 6;
    if (e.emerge > 0) { e.emerge -= dt; continue; }

    const d = dist(e.x, e.y, P.x, P.y);
    let vx = 0, vy = 0;
    if (state === 'play' && P.hp > 0) {
      const nx = (P.x - e.x) / (d || 1), ny = (P.y - e.y) / (d || 1);
      if (e.type === 'rat') {
        vx = nx * 88; vy = ny * 88;
      } else {
        // bulb hops
        e.hopT -= dt;
        if (e.hopT <= 0 && e.hopping <= 0 && d < 240) { e.hopping = 0.45; e.hopT = rand(1.2, 2.2); e.hdx = nx; e.hdy = ny; }
        if (e.hopping > 0) { e.hopping -= dt; vx = e.hdx * 230; vy = e.hdy * 230; }
        else { vx = nx * 40; vy = ny * 40; }
      }
    }
    if (e.kbT > 0) { e.kbT -= dt; vx += e.kbx; vy += e.kby; }
    moveCircle(e, e.r, vx * dt, vy * dt);

    // contact damage
    if (d < e.r + P.r + 6 && e.cd <= 0 && state === 'play') {
      if (P.ifr <= 0) {
        hurtPlayer(e.type === 'rat' ? 12 : 16, e.x, e.y);
        e.cd = 1.1;
      }
    }
    if (e.hp <= 0) {
      enemies.splice(i, 1);
      const gain = e.type === 'rat' ? 15 : 25;
      P.souls += gain;
      popup(e.x + OFFX, e.y + OFFY - 14, '+' + gain, '#e8d88a');
      spark(e.x, e.y, '#8a8578', 10);
      sfx.souls();
    }
  }
}

function updateBoss(dt) {
  const b = boss;
  b.flash = Math.max(0, b.flash - dt);
  b.wob += dt * 3;
  b.shownHp += (b.hp - b.shownHp) * Math.min(1, dt * 3);

  if (b.state === 'intro') {
    b.t += dt;
    if (b.t > 2.2) { b.state = 'idle'; b.t = 0; }
    return;
  }
  if (b.state === 'dying') {
    b.t += dt;
    if (Math.random() < dt * 20) spark(b.x + rand(-30, 30), b.y + rand(-40, 20), '#e8b04a', 3);
    return;
  }
  if (b.state === 'stagger') {
    b.t += dt;
    if (b.t > 5) { b.state = 'idle'; b.t = 0; b.atkTimer = 2; b.demand = pick(RECIPE_KEYS); message('The Glutton hungers anew: ' + RECIPES[b.demand].name + '.'); }
    return;
  }

  b.minionT -= dt;
  if (b.minionT <= 0) {
    if (enemies.length < 2) spawnEnemy('rat');
    b.minionT = 16;
  }

  const d = dist(b.x, b.y, P.x, P.y);
  if (b.state === 'idle') {
    // lumber toward player
    const nx = (P.x - b.x) / (d || 1), ny = (P.y - b.y) / (d || 1);
    moveCircle(b, b.r, nx * 66 * dt, ny * 66 * dt);
    // contact
    if (d < b.r + P.r + 4 && P.ifr <= 0) hurtPlayer(16, b.x, b.y);
    b.atkTimer -= dt;
    if (b.atkTimer <= 0) {
      if (d < 120) { b.state = 'tele_sweep'; b.t = 0; }
      else { b.state = 'tele_charge'; b.t = 0; b.tx = P.x; b.ty = P.y; }
    }
  } else if (b.state === 'tele_sweep') {
    b.t += dt;
    if (b.t > 0.6) {
      b.state = 'sweep'; b.t = 0;
      sfx.swing();
      const dd = dist(b.x, b.y, P.x, P.y);
      if (dd < 128 && P.ifr <= 0) {
        const nx = (P.x - b.x) / (dd || 1), ny = (P.y - b.y) / (dd || 1);
        const fx = (P.x - b.x) / (dd || 1), fy = (P.y - b.y) / (dd || 1);
        if (nx * fx + ny * fy > -0.2) hurtPlayer(24, b.x, b.y);
      }
    }
  } else if (b.state === 'sweep') {
    b.t += dt;
    if (b.t > 0.4) { b.state = 'idle'; b.t = 0; b.atkTimer = rand(2.4, 3.8); }
  } else if (b.state === 'tele_charge') {
    b.t += dt;
    if (b.t < 0.45) { b.tx = P.x; b.ty = P.y; } // track, then lock
    if (b.t > 0.75) { b.state = 'charge'; b.t = 0; sfx.roar(); }
  } else if (b.state === 'charge') {
    b.t += dt;
    const dd = dist(b.x, b.y, b.tx, b.ty);
    const nx = (b.tx - b.x) / (dd || 1), ny = (b.ty - b.y) / (dd || 1);
    const ox = b.x, oy = b.y;
    moveCircle(b, b.r, nx * 470 * dt, ny * 470 * dt);
    const moved = dist(ox, oy, b.x, b.y);
    // trample
    const dp = dist(b.x, b.y, P.x, P.y);
    if (dp < b.r + P.r + 2 && P.ifr <= 0) hurtPlayer(20, b.x, b.y);
    if (dd < 22 || b.t > 1.15 || (b.t > 0.1 && moved < 470 * dt * 0.25)) {
      b.state = 'slam'; b.t = 0;
    }
  } else if (b.state === 'slam') {
    b.t += dt;
    if (!b.slammed && b.t > 0.32) {
      b.slammed = true;
      sfx.slam(); shake = Math.max(shake, 12);
      ring(b.x, b.y);
      if (dist(b.x, b.y, P.x, P.y) < 100 && P.ifr <= 0) hurtPlayer(30, b.x, b.y);
    }
    if (b.t > 0.7) { b.state = 'idle'; b.t = 0; b.slammed = false; b.atkTimer = rand(2.6, 4); }
  }
}

// ---------- particles / fx ----------
function spark(x, y, color, n) {
  for (let i = 0; i < n; i++) {
    const a = rand(0, Math.PI * 2), s = rand(30, 130);
    particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, dur: rand(0.25, 0.5), color, r: rand(1, 2.5), kind: 'spark' });
  }
}
function steam(x, y) {
  particles.push({ x: x + rand(-8, 8), y, vx: rand(-6, 6), vy: rand(-32, -20), t: 0, dur: rand(0.8, 1.4), color: '#9a938a', r: rand(2, 4), kind: 'steam' });
}
function ember(x, y) {
  particles.push({ x, y, vx: rand(-8, 8), vy: rand(-34, -16), t: 0, dur: rand(0.9, 2.2), color: Math.random() < 0.5 ? '#e08033' : '#c9622a', r: rand(1, 2.4), kind: 'ember' });
}
function ring(x, y) {
  particles.push({ x, y, t: 0, dur: 0.45, kind: 'ring' });
}
function updateFx(dt) {
  // ambient bonfire embers
  if (state !== 'title' && Math.random() < dt * 10) ember(1.5 * T + rand(-8, 8), 8.5 * T - 4);
  if (Math.random() < dt * 3) {
    particles.push({ x: rand(0, W), y: H + 6, vx: rand(-6, 6), vy: rand(-26, -12), t: 0, dur: rand(2.5, 5), color: '#7a4a22', r: rand(0.8, 1.8), kind: 'amb' });
  }
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.t += dt;
    if (p.kind !== 'ring') { p.x += p.vx * dt; p.y += p.vy * dt; }
    if (p.t >= p.dur) particles.splice(i, 1);
  }
  for (let i = popups.length - 1; i >= 0; i--) {
    popups[i].t += dt; popups[i].y -= 24 * dt;
    if (popups[i].t > 1.4) popups.splice(i, 1);
  }
  for (let i = msgs.length - 1; i >= 0; i--) {
    msgs[i].t += dt;
    if (msgs[i].t > msgs[i].dur) msgs.splice(i, 1);
  }
}

// ============================================================
// RENDER
// ============================================================
let vignette = null;
function makeVignette() {
  const oc = document.createElement('canvas');
  oc.width = W; oc.height = H;
  const c = oc.getContext('2d');
  const g = c.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.85);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.75)');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  return oc;
}

function render() {
  cx.save();
  cx.fillStyle = '#0a0806';
  cx.fillRect(0, 0, W, H);

  if (state === 'title') { renderTitle(); cx.restore(); return; }

  if (shake > 0) cx.translate(rand(-shake, shake) * 0.5, rand(-shake, shake) * 0.5);
  cx.translate(OFFX, OFFY);

  renderKitchen();
  if (stain) renderStain();
  renderStations();
  for (const e of enemies) renderEnemy(e);
  if (boss) renderBoss();
  if (state !== 'dead' || deadT < 0.5) renderPlayer();
  renderWorldFx();

  cx.restore();
  cx.save();

  renderParticlesScreen();
  if (!vignette) vignette = makeVignette();
  cx.drawImage(vignette, 0, 0);
  if (boss && boss.state !== 'dying') {
    cx.fillStyle = 'rgba(90,10,10,0.06)';
    cx.fillRect(0, 0, W, H);
  }
  renderHUD();
  renderPopups();
  renderMsgs();

  if (P && P.hurtFlash > 0) {
    cx.fillStyle = 'rgba(120,10,10,' + (P.hurtFlash * 0.6).toFixed(3) + ')';
    cx.fillRect(0, 0, W, H);
  }
  if (fade > 0) { cx.fillStyle = 'rgba(0,0,0,' + fade.toFixed(2) + ')'; cx.fillRect(0, 0, W, H); }

  if (state === 'pause') renderPause();
  if (state === 'dead') renderDead();
  if (state === 'victory') renderVictory();
  if (bossIntroT > 0 && state === 'play') renderBossIntro();
  cx.restore();
}

function renderKitchen() {
  for (let r = 0; r < MAPH; r++) {
    for (let c = 0; c < MAPW; c++) {
      const ch = tileAt(c, r), x = c * T, y = r * T;
      if (ch === '.' || ch === 'G') {
        cx.fillStyle = ((c + r) % 2 === 0) ? '#1b1712' : '#171310';
        cx.fillRect(x, y, T, T);
        cx.fillStyle = 'rgba(0,0,0,0.10)';
        if ((c * 7 + r * 13) % 11 === 0) cx.fillRect(x + 8, y + 26, 8, 3);
        if (ch === 'G') {
          cx.fillStyle = '#0a0806';
          cx.beginPath(); cx.roundRect(x + 7, y + 7, T - 14, T - 14, 4); cx.fill();
          cx.strokeStyle = '#2e2820'; cx.lineWidth = 2;
          for (let i = 0; i < 3; i++) {
            cx.beginPath(); cx.moveTo(x + 10, y + 13 + i * 8); cx.lineTo(x + T - 10, y + 13 + i * 8); cx.stroke();
          }
        }
      } else {
        // counter / wall base
        cx.fillStyle = '#241e16';
        cx.fillRect(x, y, T, T);
        cx.fillStyle = '#2c251c';
        cx.fillRect(x + 1, y + 1, T - 2, T - 6);
        cx.fillStyle = 'rgba(0,0,0,0.35)';
        cx.fillRect(x, y + T - 5, T, 5);
      }
    }
  }
}

function drawItemIcon(type, x, y, s) {
  s = s || 1;
  cx.save();
  cx.translate(x, y);
  cx.scale(s, s);
  if (type === 'onion' || type === 'onion_c') {
    cx.fillStyle = '#cfc0a8';
    if (type === 'onion') {
      cx.beginPath(); cx.arc(0, 1, 7, 0, 7); cx.fill();
      cx.strokeStyle = '#a89878'; cx.lineWidth = 1;
      cx.beginPath(); cx.arc(0, 1, 4, -1.2, 1.2); cx.stroke();
      cx.strokeStyle = '#8a7f5c';
      cx.beginPath(); cx.moveTo(0, -6); cx.lineTo(0, -10); cx.stroke();
    } else {
      cx.beginPath(); cx.arc(-4, 2, 3.5, 0, 7); cx.fill();
      cx.beginPath(); cx.arc(3, 0, 3.5, 0, 7); cx.fill();
      cx.beginPath(); cx.arc(0, 5, 3, 0, 7); cx.fill();
    }
  } else if (type === 'tomato' || type === 'tomato_c') {
    cx.fillStyle = '#a83232';
    if (type === 'tomato') {
      cx.beginPath(); cx.arc(0, 1, 7, 0, 7); cx.fill();
      cx.fillStyle = '#4a6b35';
      cx.fillRect(-2, -8, 4, 4);
    } else {
      cx.beginPath(); cx.arc(-4, 2, 3.5, 0, 7); cx.fill();
      cx.beginPath(); cx.arc(3, 0, 3.5, 0, 7); cx.fill();
      cx.beginPath(); cx.arc(0, 5, 3, 0, 7); cx.fill();
    }
  } else if (type === 'mushroom' || type === 'mushroom_c') {
    if (type === 'mushroom') {
      cx.fillStyle = '#8a5a3a';
      cx.beginPath(); cx.arc(0, -1, 7, Math.PI, 0); cx.fill();
      cx.fillStyle = '#d8cbb0';
      cx.fillRect(-2.5, -1, 5, 8);
    } else {
      cx.fillStyle = '#8a5a3a';
      cx.beginPath(); cx.arc(-4, 1, 3.5, Math.PI, 0); cx.fill();
      cx.beginPath(); cx.arc(3, 3, 3.5, Math.PI, 0); cx.fill();
      cx.fillStyle = '#d8cbb0'; cx.fillRect(-1, 3, 3, 4);
    }
  } else if (type && type.startsWith('soup_')) {
    const rk = type.replace('soup_', '');
    cx.fillStyle = '#3a332a';
    cx.beginPath(); cx.arc(0, 2, 9, 0, Math.PI); cx.fill();
    cx.fillRect(-9, -1, 18, 3);
    cx.fillStyle = rk === 'sludge' ? '#4a5a30' : RECIPES[rk].liquid;
    cx.beginPath(); cx.ellipse(0, 0, 7.5, 3, 0, 0, 7); cx.fill();
  } else if (type === 'burnt') {
    cx.fillStyle = '#141210';
    cx.beginPath(); cx.arc(0, 1, 7, 0, 7); cx.fill();
    cx.fillStyle = '#2a2622';
    cx.beginPath(); cx.arc(-2, -1, 3, 0, 7); cx.fill();
  }
  cx.restore();
}

function renderStations() {
  for (let r = 0; r < MAPH; r++) {
    for (let c = 0; c < MAPW; c++) {
      const ch = tileAt(c, r), x = c * T, y = r * T, mx = x + T / 2, my = y + T / 2;
      const k = key2(c, r);
      if (ch === 'O' || ch === 'T' || ch === 'M') {
        cx.fillStyle = '#3d2f1e';
        cx.beginPath(); cx.roundRect(x + 5, y + 6, T - 10, T - 14, 3); cx.fill();
        cx.strokeStyle = '#584428'; cx.lineWidth = 2;
        cx.strokeRect(x + 8, y + 9, T - 16, T - 20);
        drawItemIcon(ch === 'O' ? 'onion' : ch === 'T' ? 'tomato' : 'mushroom', mx, my - 2, 1);
      } else if (ch === 'B') {
        const b = boards[k];
        cx.fillStyle = '#6a5638';
        cx.beginPath(); cx.roundRect(x + 6, y + 8, T - 12, T - 18, 3); cx.fill();
        cx.fillStyle = '#8a8578';
        cx.fillRect(x + T - 15, y + 4, 3, 12); // knife
        cx.fillStyle = '#4a3a24';
        cx.fillRect(x + T - 16, y + 14, 5, 4);
        if (b && b.item) {
          drawItemIcon(b.item, mx - 3, my, 0.9);
          if (b.prog > 0 && !b.item.endsWith('_c')) {
            cx.fillStyle = '#141210'; cx.fillRect(x + 8, y - 7, T - 16, 5);
            cx.fillStyle = '#c9a86a'; cx.fillRect(x + 9, y - 6, (T - 18) * Math.min(1, b.prog), 3);
          }
        }
      } else if (ch === 'S') {
        const pot = pots[k];
        cx.fillStyle = '#171310';
        cx.beginPath(); cx.arc(mx, my - 2, 17, 0, 7); cx.fill();
        cx.strokeStyle = '#3a332a'; cx.lineWidth = 3;
        cx.beginPath(); cx.arc(mx, my - 2, 17, 0, 7); cx.stroke();
        if (pot) {
          if (pot.state === 'idle' && pot.items.length > 0) {
            pot.items.forEach((it, i) => {
              cx.fillStyle = it === 'onion' ? '#cfc0a8' : it === 'tomato' ? '#a83232' : '#8a5a3a';
              cx.beginPath(); cx.arc(mx - 7 + i * 7, my - 2, 3.5, 0, 7); cx.fill();
            });
          } else if (pot.state === 'cook') {
            cx.fillStyle = '#5a4a34';
            cx.beginPath(); cx.arc(mx, my - 2, 13, 0, 7); cx.fill();
            for (let i = 0; i < 3; i++) {
              const bt = (gameTime * 2 + i * 1.3) % 1;
              cx.fillStyle = 'rgba(220,200,160,' + (0.5 - bt * 0.4).toFixed(2) + ')';
              cx.beginPath(); cx.arc(mx - 6 + i * 6, my - 2 - bt * 6, 2, 0, 7); cx.fill();
            }
            cx.strokeStyle = '#e08033'; cx.lineWidth = 3;
            cx.beginPath(); cx.arc(mx, my - 2, 20, -Math.PI / 2, -Math.PI / 2 + (pot.t / COOK_TIME) * Math.PI * 2); cx.stroke();
          } else if (pot.state === 'done') {
            const rk = pot.result;
            cx.fillStyle = rk === 'sludge' ? '#4a5a30' : RECIPES[rk].liquid;
            cx.beginPath(); cx.arc(mx, my - 2, 13, 0, 7); cx.fill();
            const urgency = pot.t / BURN_TIME;
            if (urgency > 0.55 && Math.floor(gameTime * 5) % 2 === 0) {
              cx.strokeStyle = '#c0392b'; cx.lineWidth = 3;
              cx.beginPath(); cx.arc(mx, my - 2, 20, 0, 7); cx.stroke();
            } else {
              cx.strokeStyle = 'rgba(232,216,138,0.8)'; cx.lineWidth = 2;
              cx.beginPath(); cx.arc(mx, my - 2, 20, 0, 7); cx.stroke();
            }
          } else if (pot.state === 'burnt') {
            cx.fillStyle = '#100e0c';
            cx.beginPath(); cx.arc(mx, my - 2, 13, 0, 7); cx.fill();
            if (Math.random() < 0.08) steam(mx, y + 4);
          }
        }
      } else if (ch === 'V') {
        // serving hatch
        const dark = !!boss;
        cx.fillStyle = dark ? '#0c0a08' : '#241809';
        cx.beginPath(); cx.roundRect(x + 4, y + 8, T - 8, T - 18, 4); cx.fill();
        if (!dark) {
          const g = cx.createRadialGradient(mx, my - 2, 2, mx, my - 2, 22);
          g.addColorStop(0, 'rgba(232,176,74,0.5)');
          g.addColorStop(1, 'rgba(232,176,74,0)');
          cx.fillStyle = g;
          cx.fillRect(x, y, T, T);
          cx.fillStyle = '#e8d88a';
          cx.beginPath(); cx.arc(mx - 8, y + 12, 2, 0, 7); cx.fill();
          cx.beginPath(); cx.arc(mx + 8, y + 12, 2, 0, 7); cx.fill();
        } else {
          cx.strokeStyle = '#2e2820'; cx.lineWidth = 3;
          cx.beginPath(); cx.moveTo(x + 6, y + 10); cx.lineTo(x + T - 6, y + T - 12); cx.stroke();
          cx.beginPath(); cx.moveTo(x + T - 6, y + 10); cx.lineTo(x + 6, y + T - 12); cx.stroke();
        }
      } else if (ch === 'X') {
        cx.fillStyle = '#2a241c';
        cx.beginPath(); cx.roundRect(x + 8, y + 6, T - 16, T - 12, 4); cx.fill();
        cx.fillStyle = '#0a0806';
        cx.beginPath(); cx.ellipse(mx, y + 12, 11, 4, 0, 0, 7); cx.fill();
      } else if (ch === 'F') {
        // bonfire: coiled sword + flame
        cx.fillStyle = '#1c1712';
        cx.beginPath(); cx.ellipse(mx, my + 12, 16, 6, 0, 0, 7); cx.fill();
        const g = cx.createRadialGradient(mx, my, 2, mx, my, 30);
        g.addColorStop(0, 'rgba(232,150,60,0.55)');
        g.addColorStop(1, 'rgba(232,150,60,0)');
        cx.fillStyle = g; cx.fillRect(x - 12, y - 12, T + 24, T + 24);
        const fl = Math.sin(gameTime * 9) * 2;
        cx.fillStyle = '#e08033';
        cx.beginPath();
        cx.moveTo(mx - 7, my + 12);
        cx.quadraticCurveTo(mx - 8, my - 2 + fl, mx, my - 10 + fl);
        cx.quadraticCurveTo(mx + 8, my - 2 - fl, mx + 7, my + 12);
        cx.fill();
        cx.fillStyle = '#f0c060';
        cx.beginPath();
        cx.moveTo(mx - 4, my + 12);
        cx.quadraticCurveTo(mx - 4, my + 2 + fl, mx, my - 3 + fl);
        cx.quadraticCurveTo(mx + 4, my + 2 - fl, mx + 4, my + 12);
        cx.fill();
        cx.fillStyle = '#6a675e';
        cx.fillRect(mx - 1, my - 22, 2, 20); // sword blade
        cx.fillStyle = '#8a8578';
        cx.fillRect(mx - 5, my - 8, 10, 2);
      } else if (ch === 'C') {
        const ct = counters[k];
        cx.fillStyle = '#332c22';
        cx.beginPath(); cx.roundRect(x + 3, y + 3, T - 6, T - 10, 2); cx.fill();
        if (ct && ct.item) drawItemIcon(ct.item, mx, my - 2, 1);
      }
    }
  }
  // interact highlight
  if (P && P.target && state === 'play') {
    const t = P.target;
    cx.strokeStyle = 'rgba(232,216,138,0.35)';
    cx.lineWidth = 2;
    cx.strokeRect(t.c * T + 2, t.r * T + 2, T - 4, T - 4);
  }
  // bonfire rest progress
  if (restHold > 0.02) {
    cx.strokeStyle = '#e8d88a'; cx.lineWidth = 3;
    cx.beginPath(); cx.arc(1.5 * T, 8.5 * T - 30, 10, -Math.PI / 2, -Math.PI / 2 + (restHold / 0.9) * Math.PI * 2); cx.stroke();
  }
}

function renderStain() {
  const pul = 0.5 + Math.sin(gameTime * 4) * 0.2;
  const g = cx.createRadialGradient(stain.x, stain.y, 1, stain.x, stain.y, 18);
  g.addColorStop(0, 'rgba(120,220,140,' + pul.toFixed(2) + ')');
  g.addColorStop(1, 'rgba(120,220,140,0)');
  cx.fillStyle = g;
  cx.beginPath(); cx.arc(stain.x, stain.y, 18, 0, 7); cx.fill();
  cx.fillStyle = '#b8e8c0';
  cx.beginPath(); cx.arc(stain.x, stain.y, 3.5, 0, 7); cx.fill();
}

function renderPlayer() {
  const x = P.x, y = P.y;
  cx.save();
  cx.translate(x, y);
  if (P.roll > 0) {
    cx.rotate((0.30 - P.roll) / 0.30 * Math.PI * 2 * (P.rollDx >= 0 ? 1 : -1));
    cx.scale(1, 0.85);
  }
  if (P.ifr > 0.5 && Math.floor(gameTime * 12) % 2 === 0) cx.globalAlpha = 0.5;
  // shadow
  cx.fillStyle = 'rgba(0,0,0,0.4)';
  cx.beginPath(); cx.ellipse(0, 12, 12, 5, 0, 0, 7); cx.fill();
  // cloak
  cx.fillStyle = '#3a3530';
  cx.beginPath(); cx.arc(0, 2, 13, 0, 7); cx.fill();
  cx.fillStyle = '#4a443c';
  cx.beginPath(); cx.arc(0, -1, 11, Math.PI, 0); cx.fill();
  // apron
  cx.fillStyle = '#6a6156';
  cx.fillRect(-6, 0, 12, 10);
  // face
  cx.fillStyle = '#c9b8a0';
  cx.beginPath(); cx.arc(0, -6, 6, 0, 7); cx.fill();
  // toque
  cx.fillStyle = '#d8d0c0';
  cx.beginPath(); cx.roundRect(-6, -19, 12, 8, 2); cx.fill();
  cx.beginPath(); cx.arc(-4, -18, 4, 0, 7); cx.fill();
  cx.beginPath(); cx.arc(0, -20, 4.5, 0, 7); cx.fill();
  cx.beginPath(); cx.arc(4, -18, 4, 0, 7); cx.fill();
  cx.restore();

  // pan swing
  if (P.atkAnim > 0) {
    const prog = 1 - P.atkAnim / 0.18;
    const base = Math.atan2(P.fy, P.fx);
    const a = base - 1.1 + prog * 2.2;
    const px = x + Math.cos(a) * 30, py = y + Math.sin(a) * 30;
    cx.strokeStyle = '#57514a'; cx.lineWidth = 3;
    cx.beginPath(); cx.moveTo(x + Math.cos(a) * 12, y + Math.sin(a) * 12); cx.lineTo(px, py); cx.stroke();
    cx.fillStyle = '#2e2b28';
    cx.beginPath(); cx.arc(px, py, 8, 0, 7); cx.fill();
    cx.strokeStyle = 'rgba(216,208,192,0.35)'; cx.lineWidth = 2;
    cx.beginPath(); cx.arc(x, y, 34, base - 1.1, a); cx.stroke();
  }

  // carried item
  if (P.carry) drawItemIcon(P.carry, x, y - 30, 1);
  // drinking
  if (P.drink > 0) {
    cx.fillStyle = '#c9a86a';
    cx.beginPath(); cx.roundRect(x + 8, y - 16, 6, 10, 2); cx.fill();
  }
}

function renderEnemy(e) {
  cx.save();
  cx.translate(e.x, e.y);
  if (e.emerge > 0) {
    cx.globalAlpha = 1 - e.emerge / 0.6;
    cx.translate(0, e.emerge * 14);
  }
  if (e.hitFlash > 0) cx.globalAlpha = 0.6;
  cx.fillStyle = 'rgba(0,0,0,0.35)';
  cx.beginPath(); cx.ellipse(0, e.r * 0.8, e.r, e.r * 0.4, 0, 0, 7); cx.fill();
  if (e.type === 'rat') {
    const ang = Math.atan2(P.y - e.y, P.x - e.x);
    cx.rotate(ang);
    cx.fillStyle = e.hitFlash > 0 ? '#c9c2ae' : '#57514a';
    cx.beginPath(); cx.ellipse(0, 0, 12, 7, 0, 0, 7); cx.fill();
    cx.beginPath(); cx.arc(9, 0, 5, 0, 7); cx.fill();
    cx.strokeStyle = '#454039'; cx.lineWidth = 2;
    cx.beginPath(); cx.moveTo(-11, 0);
    cx.quadraticCurveTo(-18, Math.sin(e.wob) * 4, -22, 0); cx.stroke();
    cx.fillStyle = '#c0392b';
    cx.beginPath(); cx.arc(11, -2, 1.3, 0, 7); cx.fill();
    cx.beginPath(); cx.arc(11, 2, 1.3, 0, 7); cx.fill();
  } else {
    const hop = e.hopping > 0 ? Math.sin((0.45 - e.hopping) / 0.45 * Math.PI) * 8 : 0;
    cx.translate(0, -hop);
    cx.fillStyle = e.hitFlash > 0 ? '#e8e0d0' : '#c3b4d1';
    cx.beginPath(); cx.arc(0, 0, 13, 0, 7); cx.fill();
    cx.strokeStyle = '#9a8bb0'; cx.lineWidth = 1.5;
    cx.beginPath(); cx.arc(0, 0, 9, -0.9, 0.9); cx.stroke();
    cx.beginPath(); cx.arc(0, 0, 5.5, -1.1, 1.1); cx.stroke();
    cx.strokeStyle = '#8a7f5c'; cx.lineWidth = 2;
    cx.beginPath(); cx.moveTo(0, -12); cx.quadraticCurveTo(3, -18, 1, -20); cx.stroke();
    cx.fillStyle = '#5a1a1a';
    cx.beginPath(); cx.arc(-4, -3, 2, 0, 7); cx.fill();
    cx.beginPath(); cx.arc(4, -3, 2, 0, 7); cx.fill();
    cx.strokeStyle = '#5a1a1a'; cx.lineWidth = 2;
    cx.beginPath(); cx.moveTo(-3, 4); cx.quadraticCurveTo(0, 2, 3, 4); cx.stroke();
  }
  cx.restore();
  // hp sliver
  if (e.hp < e.maxhp && e.emerge <= 0) {
    cx.fillStyle = '#141210'; cx.fillRect(e.x - 11, e.y - e.r - 10, 22, 4);
    cx.fillStyle = '#7a1a12'; cx.fillRect(e.x - 10, e.y - e.r - 9, 20 * (e.hp / e.maxhp), 2);
  }
}

function renderBoss() {
  const b = boss;
  cx.save();
  cx.translate(b.x, b.y);
  if (b.state === 'dying') {
    cx.globalAlpha = Math.max(0, 1 - b.t / 2);
  }
  const bob = Math.sin(b.wob) * 2;
  // telegraphs
  if (b.state === 'tele_sweep') {
    const a = Math.atan2(P.y - b.y, P.x - b.x);
    cx.fillStyle = 'rgba(192,57,43,' + (0.12 + b.t * 0.25).toFixed(2) + ')';
    cx.beginPath(); cx.moveTo(0, 0);
    cx.arc(0, 0, 128, a - 1.2, a + 1.2); cx.closePath(); cx.fill();
  }
  if (b.state === 'tele_charge') {
    cx.strokeStyle = 'rgba(192,57,43,0.5)'; cx.lineWidth = 3;
    cx.beginPath(); cx.moveTo(0, 0); cx.lineTo(b.tx - b.x, b.ty - b.y); cx.stroke();
    cx.beginPath(); cx.arc(b.tx - b.x, b.ty - b.y, 26, 0, 7); cx.stroke();
  }
  if (b.state === 'slam' && !b.slammed) {
    cx.fillStyle = 'rgba(192,57,43,' + (0.1 + b.t * 0.6).toFixed(2) + ')';
    cx.beginPath(); cx.arc(0, 0, 100, 0, 7); cx.fill();
  }
  // shadow
  cx.fillStyle = 'rgba(0,0,0,0.45)';
  cx.beginPath(); cx.ellipse(0, 26, 30, 11, 0, 0, 7); cx.fill();
  // body
  const flash = b.flash > 0;
  cx.fillStyle = flash ? '#c9c2ae' : (b.state === 'stagger' ? '#4a5a45' : '#4a3a30');
  cx.beginPath(); cx.ellipse(0, 4 + bob, 30, 26, 0, 0, 7); cx.fill();
  // apron
  cx.fillStyle = flash ? '#d8d0c0' : '#6a5a45';
  cx.beginPath(); cx.ellipse(0, 10 + bob, 20, 16, 0, 0, 7); cx.fill();
  cx.strokeStyle = '#3a2f24'; cx.lineWidth = 2;
  cx.beginPath(); cx.moveTo(-14, 2 + bob); cx.lineTo(14, 2 + bob); cx.stroke();
  // head
  cx.fillStyle = flash ? '#e8e0d0' : '#b0987c';
  cx.beginPath(); cx.arc(0, -22 + bob, 14, 0, 7); cx.fill();
  // golden toque
  cx.fillStyle = '#c9a227';
  cx.beginPath(); cx.roundRect(-12, -46 + bob, 24, 14, 3); cx.fill();
  cx.beginPath(); cx.arc(-8, -45 + bob, 6, 0, 7); cx.fill();
  cx.beginPath(); cx.arc(0, -48 + bob, 7, 0, 7); cx.fill();
  cx.beginPath(); cx.arc(8, -45 + bob, 6, 0, 7); cx.fill();
  // eyes
  cx.fillStyle = b.state === 'stagger' ? '#8a8578' : '#c0392b';
  cx.beginPath(); cx.arc(-5, -24 + bob, 2.4, 0, 7); cx.fill();
  cx.beginPath(); cx.arc(5, -24 + bob, 2.4, 0, 7); cx.fill();
  // golden ladle
  const la = b.state === 'sweep' ? -0.5 + (b.t / 0.4) * 2.6 : 0.7 + Math.sin(b.wob) * 0.1;
  cx.save();
  cx.translate(24, -6 + bob);
  cx.rotate(la);
  cx.strokeStyle = '#c9a227'; cx.lineWidth = 4;
  cx.beginPath(); cx.moveTo(0, 0); cx.lineTo(0, -30); cx.stroke();
  cx.fillStyle = '#c9a227';
  cx.beginPath(); cx.arc(0, -34, 7, 0, 7); cx.fill();
  cx.restore();
  // stagger drool / stars
  if (b.state === 'stagger') {
    for (let i = 0; i < 3; i++) {
      const a = gameTime * 3 + i * 2.1;
      cx.fillStyle = '#e8d88a';
      cx.beginPath(); cx.arc(Math.cos(a) * 22, -44 + bob + Math.sin(a) * 6, 2.5, 0, 7); cx.fill();
    }
  }
  cx.restore();

  // demand bubble
  if (b.state !== 'dying' && b.state !== 'intro') {
    const bx = b.x, by = b.y - 66;
    cx.fillStyle = 'rgba(20,16,12,0.85)';
    cx.beginPath(); cx.roundRect(bx - 34, by - 14, 68, 28, 6); cx.fill();
    cx.strokeStyle = '#584428'; cx.lineWidth = 1;
    cx.strokeRect(bx - 34, by - 14, 68, 28);
    cx.fillStyle = '#c9c2ae';
    cx.font = 'italic 10px Georgia, serif';
    cx.textAlign = 'center';
    cx.fillText('bring me', bx - 8, by - 2);
    drawItemIcon('soup_' + b.demand, bx + 18, by, 0.9);
    const needs = RECIPES[b.demand].needs;
    needs.forEach((n, i) => drawItemIcon(n + '_c', bx - 22 + i * 15, by + 7, 0.45));
  }
}

function renderWorldFx() {
  for (const p of particles) {
    if (p.kind === 'ring') {
      const fr = p.t / p.dur;
      cx.strokeStyle = 'rgba(224,128,51,' + (1 - fr).toFixed(2) + ')';
      cx.lineWidth = 4 * (1 - fr) + 1;
      cx.beginPath(); cx.arc(p.x, p.y, 20 + fr * 90, 0, 7); cx.stroke();
    } else if (p.kind !== 'amb') {
      const fr = p.t / p.dur;
      cx.globalAlpha = 1 - fr;
      cx.fillStyle = p.color;
      cx.beginPath(); cx.arc(p.x, p.y, p.r, 0, 7); cx.fill();
      cx.globalAlpha = 1;
    }
  }
}
function renderParticlesScreen() {
  for (const p of particles) {
    if (p.kind !== 'amb') continue;
    const fr = p.t / p.dur;
    cx.globalAlpha = (1 - fr) * 0.7;
    cx.fillStyle = p.color;
    cx.beginPath(); cx.arc(p.x, p.y, p.r, 0, 7); cx.fill();
    cx.globalAlpha = 1;
  }
}

// ---------- HUD ----------
function bar(x, y, w, h, frac, fill, back, border) {
  cx.fillStyle = back; cx.fillRect(x - 1, y - 1, w + 2, h + 2);
  cx.fillStyle = fill; cx.fillRect(x, y, w * clamp(frac, 0, 1), h);
  cx.strokeStyle = border || '#58513f'; cx.lineWidth = 1;
  cx.strokeRect(x - 1.5, y - 1.5, w + 3, h + 3);
}

function renderHUD() {
  if (!P) return;
  // HP / stamina
  bar(14, 14, P.maxhp * 1.6, 10, P.hp / P.maxhp, '#7a1a12', '#1c0f0c');
  const stCol = P.stFlash > 0 && Math.floor(gameTime * 10) % 2 === 0 ? '#8a8578' : '#4a6b35';
  bar(14, 30, P.maxst * 1.6, 8, P.st / P.maxst, stCol, '#131a0e');
  // flasks
  for (let i = 0; i < P.flaskMax; i++) {
    const fx2 = 18 + i * 16;
    cx.fillStyle = i < P.flask ? '#c9a86a' : '#2a241c';
    cx.beginPath(); cx.roundRect(fx2, 46, 9, 13, 3); cx.fill();
    cx.fillStyle = i < P.flask ? '#8a6a3a' : '#1c1712';
    cx.fillRect(fx2 + 2, 43, 5, 4);
  }
  cx.font = '11px Georgia, serif';
  cx.fillStyle = '#8a7d63';
  cx.textAlign = 'left';
  cx.fillText('[Q]', 18 + P.flaskMax * 16 + 4, 57);

  // souls
  cx.textAlign = 'right';
  cx.font = '20px Georgia, serif';
  cx.fillStyle = '#d8d0b8';
  cx.fillText(String(P.souls), W - 40, 34);
  cx.font = '11px Georgia, serif';
  cx.fillStyle = '#8a7d63';
  cx.fillText('souls', W - 40, 48);
  const g = cx.createRadialGradient(W - 25, 28, 1, W - 25, 28, 9);
  g.addColorStop(0, 'rgba(216,208,184,0.9)'); g.addColorStop(1, 'rgba(216,208,184,0)');
  cx.fillStyle = g;
  cx.beginPath(); cx.arc(W - 25, 28, 9, 0, 7); cx.fill();

  // feasts progress
  if (!boss) {
    cx.textAlign = 'right';
    cx.font = '12px Georgia, serif';
    cx.fillStyle = '#8a7d63';
    cx.fillText('feasts ' + feasts + ' / ' + FEASTS_FOR_BOSS, W - 40, 66);
  }

  // orders
  if (!boss) {
    const ow = 148, oh = 60, gap = 10;
    const total = orders.length * ow + (orders.length - 1) * gap;
    let ox = (W - total) / 2;
    for (const o of orders) {
      const frac = o.t / o.max;
      const urgent = o.t < 18;
      cx.fillStyle = 'rgba(30,25,19,0.92)';
      cx.beginPath(); cx.roundRect(ox, 8, ow, oh, 4); cx.fill();
      cx.strokeStyle = urgent && Math.floor(gameTime * 4) % 2 === 0 ? '#c0392b' : '#584428';
      cx.lineWidth = 1.5;
      cx.strokeRect(ox, 8, ow, oh);
      cx.fillStyle = '#c9c2ae';
      cx.font = 'small-caps 13px Georgia, serif';
      cx.textAlign = 'center';
      cx.fillText(RECIPES[o.recipe].name, ox + ow / 2, 24);
      RECIPES[o.recipe].needs.forEach((n, i) => {
        drawItemIcon(n, ox + ow / 2 - 22 + i * 22, 38, 0.75);
      });
      drawItemIcon('soup_' + o.recipe, ox + ow - 18, 38, 0.7);
      bar(ox + 8, oh - 1, ow - 16, 4, frac, urgent ? '#c0392b' : '#c9a86a', '#141210');
      ox += ow + gap;
    }
  }

  // boss bar
  if (boss && boss.state !== 'intro') {
    const bw = 460, bx = (W - bw) / 2, by = H - 30;
    cx.textAlign = 'center';
    cx.font = 'small-caps 16px Georgia, serif';
    cx.fillStyle = '#c9c2ae';
    cx.fillText('The Glutton, Keeper of the Golden Ladle', W / 2, by - 8);
    cx.fillStyle = '#1c0f0c'; cx.fillRect(bx - 1, by - 1, bw + 2, 10);
    cx.fillStyle = '#5a4a20'; cx.fillRect(bx, by, bw * clamp(boss.shownHp / boss.max, 0, 1), 8);
    cx.fillStyle = '#8a1a12'; cx.fillRect(bx, by, bw * clamp(boss.hp / boss.max, 0, 1), 8);
    cx.strokeStyle = '#58513f'; cx.lineWidth = 1;
    cx.strokeRect(bx - 1.5, by - 1.5, bw + 3, 11);
  }

  // bonfire upgrade panel
  if (P.nearBonfire && state === 'play') {
    const px2 = 14, py2 = H - 118;
    cx.fillStyle = 'rgba(16,13,10,0.88)';
    cx.beginPath(); cx.roundRect(px2, py2, 240, 104, 5); cx.fill();
    cx.strokeStyle = '#584428'; cx.strokeRect(px2, py2, 240, 104);
    cx.textAlign = 'left';
    cx.font = 'small-caps 14px Georgia, serif';
    cx.fillStyle = '#e8d88a';
    cx.fillText('Bonfire — cost ' + upgradeCost() + ' souls', px2 + 12, py2 + 20);
    cx.font = '12px Georgia, serif';
    cx.fillStyle = '#c9c2ae';
    cx.fillText('[1] Vigor      +25 max HP', px2 + 12, py2 + 40);
    cx.fillText('[2] Endurance  +25 max stamina', px2 + 12, py2 + 57);
    cx.fillText('[3] Ashen Flask +1 charge', px2 + 12, py2 + 74);
    cx.fillStyle = '#8a7d63';
    cx.fillText('hold [E] to rest', px2 + 12, py2 + 94);
  }

  // hints
  if (hintT > 0 && state === 'play' && !boss) {
    cx.globalAlpha = clamp(hintT / 4, 0, 1) * 0.85;
    cx.textAlign = 'center';
    cx.font = '13px Georgia, serif';
    cx.fillStyle = '#8a7d63';
    cx.fillText('[WASD] move   [E] interact / hold to chop   [SPACE] roll   [J] attack   [Q] flask', W / 2, H - 12);
    cx.globalAlpha = 1;
  }
}

function renderPopups() {
  for (const p of popups) {
    cx.globalAlpha = clamp(1.4 - p.t, 0, 1);
    cx.font = 'bold 14px Georgia, serif';
    cx.textAlign = 'center';
    cx.fillStyle = p.color;
    cx.fillText(p.text, p.x, p.y);
    cx.globalAlpha = 1;
  }
}
function renderMsgs() {
  let y = H - 64;
  for (let i = msgs.length - 1; i >= 0; i--) {
    const m = msgs[i];
    const a = clamp(Math.min(m.t * 3, m.dur - m.t), 0, 1);
    cx.globalAlpha = a;
    cx.font = 'italic 15px Georgia, serif';
    cx.textAlign = 'center';
    cx.fillStyle = '#b8ac90';
    cx.fillText(m.text, W / 2, y);
    cx.globalAlpha = 1;
    y -= 22;
  }
}

// ---------- overlays ----------
function renderTitle() {
  cx.fillStyle = '#070503';
  cx.fillRect(0, 0, W, H);
  renderParticlesScreen();
  cx.textAlign = 'center';
  cx.fillStyle = '#8a7d63';
  cx.font = 'small-caps 17px Georgia, serif';
  cx.fillText('an overcooked soulslike', W / 2, 172);
  cx.fillStyle = '#b8ac90';
  try { cx.letterSpacing = '14px'; } catch (e) {}
  cx.font = 'small-caps bold 74px Georgia, serif';
  cx.fillStyle = '#a89878';
  cx.fillText('DARK SOUPS', W / 2 + 7, 250);
  try { cx.letterSpacing = '0px'; } catch (e) {}
  cx.fillStyle = '#7a1a12';
  cx.fillRect(W / 2 - 180, 274, 360, 2);
  cx.font = 'italic 16px Georgia, serif';
  cx.fillStyle = '#8a7d63';
  cx.fillText('The patrons hunger. The kitchen is cursed. The soup must flow.', W / 2, 312);
  cx.fillText('Serve five feasts, and the Glutton himself will come to dine.', W / 2, 336);
  cx.font = '14px Georgia, serif';
  cx.fillStyle = '#6a5f4c';
  cx.fillText('[WASD] move    [E] interact / hold to chop    [SPACE] dodge roll', W / 2, 400);
  cx.fillText('[J] pan swing    [Q] broth flask    rest at bonfires — spend souls, respawn foes', W / 2, 424);
  const pul = 0.55 + Math.sin(gameTime * 3) * 0.35;
  cx.globalAlpha = pul;
  cx.font = 'small-caps 22px Georgia, serif';
  cx.fillStyle = '#e8d88a';
  cx.fillText('press enter', W / 2, 500);
  cx.globalAlpha = 1;
  cx.font = 'italic 13px Georgia, serif';
  cx.fillStyle = '#57503e';
  cx.fillText('prepare to dine', W / 2, 530);
  if (!vignette) vignette = makeVignette();
  cx.drawImage(vignette, 0, 0);
}

function renderDead() {
  const a = clamp(deadT / 1.2, 0, 1);
  cx.fillStyle = 'rgba(0,0,0,' + (a * 0.78).toFixed(2) + ')';
  cx.fillRect(0, 0, W, H);
  cx.globalAlpha = a;
  try { cx.letterSpacing = '18px'; } catch (e) {}
  cx.font = 'small-caps 68px Georgia, serif';
  cx.textAlign = 'center';
  cx.fillStyle = '#7e0d0d';
  cx.fillText('YOU DIED', W / 2 + 9, H / 2 + 10);
  try { cx.letterSpacing = '0px'; } catch (e) {}
  if (stain && deadT > 1.2) {
    cx.font = 'italic 15px Georgia, serif';
    cx.fillStyle = '#8a7d63';
    cx.fillText(stain.amt + ' souls rest where you fell.', W / 2, H / 2 + 52);
  }
  cx.globalAlpha = 1;
}

function renderPause() {
  cx.fillStyle = 'rgba(0,0,0,0.6)';
  cx.fillRect(0, 0, W, H);
  cx.textAlign = 'center';
  cx.font = 'small-caps 36px Georgia, serif';
  cx.fillStyle = '#c9c2ae';
  cx.fillText('paused', W / 2, H / 2 - 10);
  cx.font = 'italic 14px Georgia, serif';
  cx.fillStyle = '#8a7d63';
  cx.fillText('a moment of respite — [esc] to return to the fire', W / 2, H / 2 + 22);
}

function renderVictory() {
  victoryT += 0.016;
  cx.fillStyle = 'rgba(0,0,0,0.82)';
  cx.fillRect(0, 0, W, H);
  const a = clamp(victoryT / 1.5, 0, 1);
  cx.globalAlpha = a;
  cx.textAlign = 'center';
  try { cx.letterSpacing = '10px'; } catch (e) {}
  cx.font = 'small-caps 52px Georgia, serif';
  cx.fillStyle = '#c9a227';
  cx.fillText('THE FEAST IS KINDLED', W / 2 + 5, H / 2 - 40);
  try { cx.letterSpacing = '0px'; } catch (e) {}
  cx.font = 'italic 16px Georgia, serif';
  cx.fillStyle = '#b8ac90';
  cx.fillText('The Glutton is sated at last. The kitchen falls silent.', W / 2, H / 2 + 4);
  cx.font = '15px Georgia, serif';
  cx.fillStyle = '#8a7d63';
  cx.fillText('feasts served: ' + feasts + '     deaths: ' + deaths + '     souls: ' + (P ? P.souls : 0), W / 2, H / 2 + 44);
  const pul = 0.5 + Math.sin(gameTime * 3) * 0.3;
  cx.globalAlpha = a * pul;
  cx.font = 'small-caps 18px Georgia, serif';
  cx.fillStyle = '#e8d88a';
  cx.fillText('press enter — the kitchen never truly rests', W / 2, H / 2 + 96);
  cx.globalAlpha = 1;
}

function renderBossIntro() {
  const t = 3.2 - bossIntroT;
  const a = t < 0.5 ? t * 2 : bossIntroT < 0.7 ? bossIntroT / 0.7 : 1;
  cx.globalAlpha = clamp(a, 0, 1);
  cx.textAlign = 'center';
  try { cx.letterSpacing = '6px'; } catch (e) {}
  cx.font = 'small-caps 34px Georgia, serif';
  cx.fillStyle = '#b8a05a';
  cx.fillText('The Glutton, Keeper of the Golden Ladle', W / 2 + 3, 150);
  try { cx.letterSpacing = '0px'; } catch (e) {}
  cx.font = 'italic 15px Georgia, serif';
  cx.fillStyle = '#8a7d63';
  cx.fillText('feed him what he demands — strike while he is gorged', W / 2, 180);
  cx.globalAlpha = 1;
}

// ---------- main loop ----------
let last = 0;
function frame(t) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (t - last) / 1000 || 0.016);
  last = t;
  update(dt);
  render();
}
requestAnimationFrame(frame);

// ---------- debug / test hooks ----------
window.DS = {
  update, newGame, RECIPES,
  get state() { return state; }, set state(v) { state = v; },
  get P() { return P; },
  get enemies() { return enemies; },
  get orders() { return orders; },
  get pots() { return pots; },
  get boards() { return boards; },
  get boss() { return boss; }, set boss(v) { boss = v; },
  get feasts() { return feasts; }, set feasts(v) { feasts = v; },
  get stain() { return stain; },
  press(k) { if (!keys[k]) pressQueue.push(k); keys[k] = true; },
  release(k) { keys[k] = false; },
  startBoss,
};
