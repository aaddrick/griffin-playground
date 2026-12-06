// The park: sky decoration, hills, grass, the ground and side walls, a rescue
// for anything that escapes, and the starting scene.
import { Graphics, Container } from 'pixi.js';
import { world, makeBody, pos, toM, finite, RAPIER } from './physics';
import { G, Ent, Part, makers, addCord, glueParts } from './game';
import { place } from './build';
import { Character } from './character';
import { Toy, Balloon } from './items';
import { initZones, layoutZones, zones } from './zones';
import { Car } from './car';

const bg = new Graphics();
const clouds = new Container();
let sun: Graphics;

export function initScene() {
  G.layers[0].addChild(bg, clouds);
  for (let i = 0; i < 12; i++) {
    const c = new Graphics();
    c.circle(0, 0, 22).circle(26, -10, 27).circle(54, 0, 21).circle(28, 6, 20).fill({ color: 0xffffff, alpha: 0.9 });
    c.position.set(i * 330 + 40, 50 + (i % 4) * 34); c.scale.set(0.8 + (i % 2) * 0.3);
    clouds.addChild(c);
  }
  sun = new Graphics(); G.layers[0].addChild(sun);
  // ground and walls are a real entity so things can be glued to the ground
  const ground = new Ent('ground'); ground.layer = 0;
  const { body, col } = makeBody({ x: 0, y: 0, fixed: true, shape: { t: 'box', w: 20000, h: 400 }, friction: 0.9, restitution: 0.1 });
  const part: Part = { body, col, ent: ground, gfx: new Container(), role: 'ground', w: 20000, h: 400, r: 3000, squash: 0, pinned: false };
  ground.parts.push(part); G.byCol.set(col.handle, part); G.ground = part;
  for (let i = 0; i < 3; i++) {
    const w = makeBody({ x: 0, y: 0, fixed: true, shape: i < 2 ? { t: 'box', w: 400, h: 6000 } : { t: 'box', w: 20000, h: 400 }, friction: 0.6 });
    const wp: Part = { body: w.body, col: w.col, ent: ground, gfx: new Container(), role: 'wall', w: 400, h: 6000, r: 3000, squash: 0, pinned: false };
    G.byCol.set(w.col.handle, wp); G.walls.push(w.body);
  }
  initZones(ground);
}

let lastGround = NaN;
export function layoutScene() {
  const { WW: W, H, FLOOR } = G;
  // anything held in place rides along when the ground line moves (window resize, rotation)
  const shift = Number.isFinite(lastGround) ? H - FLOOR - lastGround : 0;
  lastGround = H - FLOOR;
  if (shift) for (const e of G.ents) for (const p of e.parts) if (p.body.isFixed()) { const q = pos(p.body); p.body.setTranslation(toM({ x: q.x, y: q.y + shift }), true); }
  G.ground.body.setTranslation(toM({ x: W / 2, y: H - FLOOR + 200 }), true);
  G.walls[0].setTranslation(toM({ x: -200, y: H / 2 }), true);
  G.walls[1].setTranslation(toM({ x: W + 200, y: H / 2 }), true);
  G.walls[2].setTranslation(toM({ x: W / 2, y: -200 - 2 }), true); // ceiling sits just above the visible top
  bg.clear();
  bg.moveTo(0, H - FLOOR);
  for (let x = 0; x <= W; x += 20) bg.lineTo(x, H - FLOOR - 46 - Math.sin(x / 150) * 30);
  bg.lineTo(W, H - FLOOR).closePath().fill(0xa5e07a);
  bg.moveTo(0, H - FLOOR);
  for (let x = 0; x <= W; x += 20) bg.lineTo(x, H - FLOOR - 18 - Math.sin(x / 90 + 2) * 12);
  bg.lineTo(W, H - FLOOR).closePath().fill(0x8fd65f);
  bg.rect(0, H - FLOOR, W, FLOOR).fill(0x6cc644).rect(0, H - FLOOR, W, 8).fill(0x86d95a);
  for (let x = 10; x < W; x += 34) bg.poly([x, H - FLOOR + 22, x + 5, H - FLOOR + 9, x + 10, H - FLOOR + 22]).fill(0x5bb336);
  drawSun(0);
  layoutZones();
  // keep things inside after a resize: lift or slide whole things, never single parts
  for (const e of G.ents) {
    let dy = 0, dx = 0;
    for (const p of e.parts) {
      if (p.body.isFixed() && e.kind !== 'pad') continue;
      const q = pos(p.body);
      dy = Math.min(dy, H - FLOOR - (q.y + p.h / 2) - 1);
      if (q.x > W - 10) dx = Math.min(dx, W - 30 - q.x);
      // never leave anything stuck inside a stone rim after a resize
      for (const z of zones) for (const r of z.rims) { const rq = pos(r.body); if (Math.abs(q.x - rq.x) < r.w / 2 + 4 && q.y > rq.y - r.h / 2) dy = Math.min(dy, rq.y - r.h / 2 - (q.y + p.h / 2) - 2); }
    }
    if (dy < -3 || dx < 0) for (const p of e.parts) { const q = pos(p.body); p.body.setTranslation(toM({ x: q.x + dx, y: q.y + (dy < -3 ? dy : 0) }), true); }
  }
}

function drawSun(t: number) {
  const x = G.W - 80, y = 70; sun.clear(); // drawn in screen space: animateScene keeps it with the camera
  sun.circle(x, y, 36).fill(0xffe066);
  // a sleepy sun face
  const ink = { width: 4, color: 0xd99a00, cap: 'round' as const };
  for (const [cx, cy, r, a0] of [[x - 11, y - 4, 5, 0.3], [x + 11, y - 4, 5, 0.3], [x, y + 6, 8, 0.4]]) sun.moveTo(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r).arc(cx, cy, r, a0, Math.PI - a0).stroke(ink);
  sun.circle(x - 20, y + 8, 5).fill({ color: 0xff9f5b, alpha: 0.4 }).circle(x + 20, y + 8, 5).fill({ color: 0xff9f5b, alpha: 0.4 });
  void t;
}

export function animateScene(t: number) {
  clouds.children.forEach((c, i) => { c.x += 0.12 * ((i % 4) + 1) * 0.5; if (c.x > G.WW + 80) c.x = -120; });
  sun.x = G.camX * 0.9; // the sun drifts slowly, far away
  void t;
}

/** anything that leaves the park (or breaks) comes back from the top */
export function rescue() {
  for (const e of G.ents) for (const p of e.parts) {
    const b = p.body; if (!b.isValid() || !b.isEnabled()) continue;
    const q = finite(b) ? pos(b) : { x: NaN, y: NaN };
    if (!Number.isFinite(q.x) || !Number.isFinite(q.y) || !Number.isFinite(b.rotation()) || q.y < -300 || q.y > G.H + 300 || q.x < -300 || q.x > G.WW + 300) {
      if (e instanceof Character) { e.reformAt = { x: G.camX + G.W / 2, y: G.H / 2 }; e.popAndReform(); break; }
      b.setTranslation(toM({ x: G.camX + G.W / 2, y: 80 }), true); b.setLinvel({ x: 0, y: 0 }, true); b.setAngvel(0, true); b.setRotation(0, true);
    }
  }
}

/** a little house, two buddies, some toys */
export function starter() {
  const { W, H, FLOOR, S } = G, gy = H - FLOOR;
  const hx = W * 0.62;
  const fl = makers.floor(hx, gy - 9 * S); place(fl.main);
  const wl = makers.wall(hx - 56 * S, gy - 18 * S - 60 * S); place(wl.main);
  const wr = makers.wall(hx + 56 * S, gy - 18 * S - 60 * S); place(wr.main);
  const roof = makers.roof(hx, gy - 18 * S - 120 * S - 22 * S); place(roof.main);
  const win = makers.window(hx, gy - 18 * S - 75 * S); place(win.main);
  // a doorbell: press the button by the house and the bell on the wall rings
  const db = makers.button(hx - 112 * S, gy - 12 * S), bell = makers.bell(hx - 56 * S - 27 * S, gy - 18 * S - 85 * S);
  glueParts(bell.main, wl.main, pos(bell.main.body)); addCord('wire', db.main, bell.main, pos(db.main.body), pos(bell.main.body));
  const b1 = makers.buddy(W * 0.22, gy) as Character;
  // narrow screens: the squirter buddy waits by the pool instead, so home is not crowded
  const b2x = W >= 640 ? W * 0.4 : zones[0].x0 - 110 * S;
  const b2 = makers.buddy(b2x, gy) as Character;
  const sq = makers.squirter(b2x, gy - 200 * S) as Toy;
  b2.grab(sq, b2.hands[1]);
  // narrow screens: no starter pad, it sits under the first buddy and keeps bouncing it
  if (W >= 640) makers.pad(Math.max(70 * S, W * 0.07), gy - 11 * S);
  makers.ball(W >= 640 ? (W * 0.4 + hx) / 2 - 70 * S : hx + 100 * S, gy - 120 * S); // never on the doorbell
  const hp = b1.handPos(b1.hands[0]);
  const bl = makers.balloon(hp.x - 50 * S * b1.facing, Math.max(70, hp.y - 140 * S)) as Balloon;
  bl.tie(b1.hands[0].part, hp);
  makers.sword(hx, gy - 40 * S);
  // further along the wide park: a car by a ramp, ducks in the pool, a ball near the lava pit
  const WW = G.WW, pool = zones[0], lava = zones[1];
  // ramp with a run-up, and room to land before the pool rim
  const rx = pool.x0 - 330 * S, cx = Math.max(hx + 210 * S, rx - 330 * S);
  const car = makers.car(cx, gy - 45 * S) as Car;
  const rider = makers.bean(cx - 120 * S, gy) as Character; car.seat(rider);
  const rp = makers.ramp(rx, gy - 30 * S); place(rp.main);
  for (let i = 0; i < 2; i++) makers.duck(pool.x0 + (120 + i * 170) * S, pool.top - 30 * S);
  makers.ball((pool.x1 + lava.x0) / 2, gy - 120 * S);
  makers.buddy((pool.x1 + lava.x0) / 2 + 90 * S, gy);
  // a ready-made machine to discover: step on the button and the lamp lights and the fan blows
  const mx = (pool.x1 + lava.x0) / 2 + 200 * S;
  const btn = makers.button(mx, gy - 12 * S), lamp = makers.lamp(mx + 75 * S, gy - 23 * S);
  const fan = makers.fan(mx + 150 * S, gy - 24 * S, { kind: 'fan', x: 0, y: 0, angle: 0, extra: { face: -1 } });
  addCord('wire', btn.main, lamp.main, pos(btn.main.body), pos(lamp.main.body));
  addCord('wire', btn.main, fan.main, pos(btn.main.body), pos(fan.main.body));
  makers.cushion(Math.min(WW - 120 * S, lava.x1 + 200 * S), gy - 30 * S);
  makers.pad(Math.min(WW - 100 * S, lava.x1 + 420 * S), gy - 11 * S);
  makers.chest(WW - 140 * S, gy - 30 * S);
  void RAPIER; void world;
}
