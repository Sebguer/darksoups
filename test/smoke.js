// Headless smoke test for DARK SOUPS. Runs the real game.js in a vm sandbox
// with stubbed DOM/canvas, then drives a full cook-and-serve loop via DS hooks.
'use strict';
const fs = require('fs');
const vm = require('vm');

// universal no-op proxy: callable, any property returns another noop
function makeNoop() {
  const fn = function () { return noop; };
  const noop = new Proxy(fn, {
    get: (t, p) => {
      if (p === Symbol.toPrimitive) return () => 0;
      if (p === 'width') return 0;
      return noop;
    },
    set: () => true,
    apply: () => noop,
    construct: () => noop,
  });
  return noop;
}
const noopCtx = makeNoop();

const handlers = {};
const canvas = {
  width: 960, height: 600,
  getContext: () => noopCtx,
  addEventListener: () => {},
};
const sandbox = {
  console,
  document: {
    getElementById: () => canvas,
    createElement: () => ({ width: 0, height: 0, getContext: () => noopCtx }),
    addEventListener: (t, f) => { handlers[t] = f; },
  },
  requestAnimationFrame: () => {},
  setTimeout: () => 0,
  clearTimeout: () => {},
  Math, JSON, Object, Array, Number, String, Symbol, Promise,
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);

const src = fs.readFileSync('/home/michaelg/darksoups/game.js', 'utf8');
vm.runInContext(src, sandbox, { filename: 'game.js' });

const DS = sandbox.window.DS;
const assert = (cond, msg) => { if (!cond) { console.error('FAIL: ' + msg); process.exitCode = 1; } else console.log('ok: ' + msg); };

function keydown(k) { handlers.keydown({ key: k, preventDefault() {} }); }
function keyup(k) { handlers.keyup({ key: k }); }
function step(n, dt) { for (let i = 0; i < n; i++) { DS.update(dt || 0.016); if (DS.P) { DS.P.hp = DS.P.maxhp; } DS.enemies.length = 0; } }

// --- title -> play
assert(DS.state === 'title', 'starts on title');
keydown('Enter'); keyup('Enter');
step(2);
assert(DS.state === 'play', 'enter starts the game');
const P = DS.P;
assert(P && P.hp === 100, 'player exists with hp');

// --- movement
const x0 = P.x;
keydown('d'); step(30); keyup('d');
assert(P.x > x0 + 20, 'player moves right (' + x0.toFixed(0) + ' -> ' + P.x.toFixed(0) + ')');

// --- roll consumes stamina + gives iframes
const st0 = P.st;
keydown(' '); step(1); keyup(' ');
assert(P.roll > 0, 'roll starts');
assert(P.st < st0, 'roll consumed stamina');
assert(P.ifr > 0, 'roll grants iframes');
step(40);

// --- attack
keydown('j'); step(1); keyup('j');
assert(P.atkCd > 0, 'attack triggers cooldown');
step(60);

// helper: stand at tile-center-adjacent spot, face a direction, press E
function standAndPress(x, y, fx, fy) {
  P.x = x; P.y = y; P.fx = fx; P.fy = fy; P.kbT = 0;
  keydown('e'); step(1); keyup('e'); step(1);
}

// --- grab onion from crate at tile (1,0): stand below, face up
standAndPress(1.5 * 48, 1.6 * 48, 0, -1);
assert(P.carry === 'onion', 'picked up onion from crate (got: ' + P.carry + ')');

// --- place on board at (5,0), chop by holding E
standAndPress(5.5 * 48, 1.6 * 48, 0, -1);
const board = DS.boards['5,0'];
assert(board.item === 'onion', 'onion placed on board');
assert(P.carry === null, 'hands now empty');
keydown('e'); step(120); keyup('e'); // ~1.9s of chopping
assert(board.item === 'onion_c', 'onion chopped (got: ' + board.item + ')');

// --- pick up chopped onion, put in pot at (9,0)
standAndPress(5.5 * 48, 1.6 * 48, 0, -1);
assert(P.carry === 'onion_c', 'picked up chopped onion');
standAndPress(9.5 * 48, 1.6 * 48, 0, -1);
const pot = DS.pots['9,0'];
assert(pot.items.length === 1 && pot.items[0] === 'onion', 'chopped onion in pot');

// --- full abyssal broth: needs onion x2 + tomato. Add one more onion and a tomato.
function chopAndPot(rawKey, crateX, crateY) {
  standAndPress(crateX, crateY, (crateX < 100 || crateX > 700) ? (crateX < 100 ? -1 : 1) : 0, (crateY < 100) ? -1 : 0);
  assert(P.carry === rawKey, 'grabbed ' + rawKey + ' (got: ' + P.carry + ')');
  standAndPress(5.5 * 48, 1.6 * 48, 0, -1);
  keydown('e'); step(120); keyup('e');
  standAndPress(5.5 * 48, 1.6 * 48, 0, -1);
  assert(P.carry === rawKey + '_c', 'chopped ' + rawKey);
  standAndPress(9.5 * 48, 1.6 * 48, 0, -1);
}
chopAndPot('onion', 1.5 * 48, 1.6 * 48);
// tomato crate is at (15,3): stand to its left, face right
chopAndPot('tomato', 14.3 * 48, 3.5 * 48);
assert(pot.state === 'cook', 'pot cooking with 3 ingredients (state: ' + pot.state + ', items: ' + pot.items + ')');

// --- wait out the cook
step(180, 0.05); // 9s
assert(pot.state === 'done', 'soup done (state: ' + pot.state + ')');
assert(pot.result === 'abyssal', 'recognized abyssal broth (got: ' + pot.result + ')');

// --- take soup, serve at window (13,0). Force a matching order first.
standAndPress(9.5 * 48, 1.6 * 48, 0, -1);
assert(P.carry === 'soup_abyssal', 'carrying abyssal broth');
DS.orders.length = 0;
DS.orders.push({ recipe: 'abyssal', t: 60, max: 60 });
const souls0 = P.souls;
standAndPress(13.5 * 48, 1.6 * 48, 0, -1);
assert(DS.feasts === 1, 'feast served (feasts: ' + DS.feasts + ')');
assert(P.souls > souls0, 'souls awarded (' + souls0 + ' -> ' + P.souls + ')');
assert(P.carry === null, 'soup handed over');

// --- death drops a bloodstain, respawn reclaims
P.souls = 77;
P.hp = 1;
DS.enemies.length = 0;
// pierce damage via an expired-order style hit: use direct API — simulate by spawning enemy on top
// simpler: call update with an expired order
DS.orders.length = 0;
DS.orders.push({ recipe: 'mercy', t: 0.001, max: 60 });
DS.update(0.016);
assert(DS.state === 'dead', 'player died (state: ' + DS.state + ')');
assert(DS.stain && DS.stain.amt === 77, 'bloodstain holds 77 souls');
// wait for respawn
for (let i = 0; i < 250; i++) DS.update(0.016);
assert(DS.state === 'play', 'respawned (state: ' + DS.state + ')');
assert(DS.P.souls === 0, 'souls lost on death');
// walk to stain
DS.P.x = DS.stain.x; DS.P.y = DS.stain.y;
DS.enemies.length = 0;
DS.update(0.016);
assert(DS.stain === null, 'bloodstain reclaimed');
assert(DS.P.souls === 77, 'souls restored');

// --- boss: trigger, feed, kill
DS.feasts = 5;
DS.startBoss();
const boss = DS.boss;
assert(boss && boss.state === 'intro', 'boss spawned');
for (let i = 0; i < 200; i++) { DS.update(0.016); DS.P.hp = DS.P.maxhp; DS.enemies.length = 0; }
assert(boss.state !== 'intro', 'boss active (state: ' + boss.state + ')');
// feed him what he demands
DS.P.carry = 'soup_' + boss.demand;
DS.P.x = boss.x + 40; DS.P.y = boss.y;
keydown('e'); DS.update(0.016); keyup('e');
assert(boss.hp === 70, 'boss ate soup, took 30 (hp: ' + boss.hp + ')');
assert(boss.state === 'stagger', 'boss staggered');
// two more feedings
for (let n = 0; n < 2; n++) {
  // wait out stagger
  for (let i = 0; i < 400; i++) { DS.update(0.016); DS.P.hp = DS.P.maxhp; DS.enemies.length = 0; if (DS.boss.state === 'idle') break; }
  DS.P.carry = 'soup_' + DS.boss.demand;
  DS.P.x = DS.boss.x + 40; DS.P.y = DS.boss.y;
  keydown('e'); DS.update(0.016); keyup('e');
}
assert(DS.boss.hp <= 10, 'boss nearly dead (hp: ' + DS.boss.hp + ')');
// finish with pan
DS.P.x = DS.boss.x + 40; DS.P.y = DS.boss.y; DS.P.fx = -1; DS.P.fy = 0; DS.P.st = 100; DS.P.atkCd = 0;
for (let i = 0; i < 40 && DS.boss.state !== 'dying'; i++) {
  DS.P.st = 100; DS.P.atkCd = 0; DS.P.roll = 0;
  keydown('j'); DS.update(0.05); keyup('j'); DS.update(0.05);
  DS.P.hp = DS.P.maxhp; DS.enemies.length = 0;
  DS.P.x = DS.boss.x + 40; DS.P.y = DS.boss.y; DS.P.fx = -1; DS.P.fy = 0;
}
assert(DS.boss.state === 'dying', 'boss defeated (state: ' + DS.boss.state + ', hp: ' + DS.boss.hp + ')');
for (let i = 0; i < 200; i++) DS.update(0.016);
assert(DS.state === 'victory', 'victory screen (state: ' + DS.state + ')');

// --- restart from victory
keydown('Enter'); keyup('Enter'); DS.update(0.016);
assert(DS.state === 'play' && DS.feasts === 0, 'new game from victory');

// --- long random soak: no crashes over ~60s of simulated play with random inputs
const inputs = ['w', 'a', 's', 'd', ' ', 'j', 'e', 'q'];
let ok = true;
try {
  for (let i = 0; i < 3600; i++) {
    if (i % 13 === 0) { const k = inputs[i % inputs.length]; handlers.keydown({ key: k, preventDefault() {} }); }
    if (i % 17 === 0) { const k = inputs[(i + 3) % inputs.length]; handlers.keyup({ key: k }); }
    DS.update(0.016);
    if (DS.state === 'dead' && Math.random() < 0.01) DS.P.souls = 50;
  }
} catch (err) { ok = false; console.error(err); }
assert(ok, 'soak test: 3600 frames of random input without crashing (end state: ' + DS.state + ')');

console.log(process.exitCode ? '\nSMOKE TEST FAILED' : '\nSMOKE TEST PASSED');
