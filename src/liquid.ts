// Flowing water and lava. Each drop of liquid is a small round body with no friction, so drops
// roll past each other, run downhill, spread into puddles and fill anything shaped like a cup.
// A little stickiness between neighbours (none for water, lots for lava) makes them move together.
// Water lifts and washes; lava never hurts: it boings buddies away and makes them sooty. When lava
// meets water it hisses into steam and a harmless pebble.
// Drops are not Ents (there can be hundreds), so they never count toward the body cap for toys.
import { Graphics } from 'pixi.js';
import { RAPIER, world, PPM, pos, toWorld, toLocal, V } from './physics';
import { G, Ent, Spec, addPart, register, makers, burst, say, cords } from './game';
import { Character } from './character';
import { zoneAt } from './zones';
import { sfx } from './sfx';

export type LKind = 'water' | 'lava' | 'stone';
interface Drop { body: RAPIER.RigidBody; col: RAPIER.Collider; k: LKind; r: number; age: number; x: number; y: number; dead: boolean }
export const drops: Drop[] = [];
const art = new Graphics();
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(a: readonly T[]) => a[(Math.random() * a.length) | 0];
const HOT = ['Hot hot!', 'Toasty!', 'Hot toes!', 'Hop hop!', 'Ooh warm!'];
const COL = { water: [0x3fa9ff, 0xbfeaff, 0x1f6fb8], lava: [0xff6a1a, 0xffd23a, 0xb33a12], stone: [0x8a7a88, 0xb9adb8, 0x4f4352] } as const;
const STICK = { water: 0.03, lava: 0.12, stone: 0 };
/** a gentle pull between nearby drops (surface tension), so puddles stay blobby instead of a film */
const PULL = { water: 0.025, lava: 0.05, stone: 0 };

/** how many drops fit: fewer on small screens so phones stay smooth */
export const dropCap = () => (G.maxBodies < 300 ? 170 : 320);
const radius = () => 5.5 * G.S;

export function initLiquid() { G.layers[4].addChild(art); G.onRestoreLiquid = loadLiquid; }

/** add one drop of liquid (px, px/s); false when there is no room */
export function spill(k: LKind, x: number, y: number, vx = 0, vy = 0): boolean {
  if (drops.length >= dropCap() && !recycle()) return false;
  const r = radius() * rnd(0.88, 1.08);
  const bd = RAPIER.RigidBodyDesc.dynamic().setTranslation(x / PPM, y / PPM).setLinvel(vx / PPM, vy / PPM)
    .lockRotations().setLinearDamping(k === 'lava' ? 0.6 : 0.08);
  const body = world.createRigidBody(bd);
  const cd = RAPIER.ColliderDesc.ball(r / PPM).setDensity(k === 'water' ? 1 : 1.6).setRestitution(0)
    .setFriction(k === 'stone' ? 0.8 : 0)
    .setFrictionCombineRule(k === 'stone' ? RAPIER.CoefficientCombineRule.Average : RAPIER.CoefficientCombineRule.Min);
  const col = world.createCollider(cd, body);
  drops.push({ body, col, k, r, age: 0, x, y, dead: false });
  G.liquidN = drops.length;
  return true;
}

function kill(d: Drop) { if (d.dead) return; d.dead = true; if (d.body.isValid()) world.removeRigidBody(d.body); }
function sweep() { let j = 0; for (const d of drops) if (!d.dead) drops[j++] = d; drops.length = j; G.liquidN = j; }

/** full: reuse the oldest drop, so pouring never just stops. Pebbles go first, then puddles on the
 * open floor, then anything else; liquid in a bucket goes last. */
function recycle() {
  const floor = G.H - G.FLOOR - radius() * 3;
  const score = (d: Drop) => d.age + (d.k === 'stone' ? 3e6 : 0) + (d.y > floor ? 2e6 : 0) + (inAnyBucket(d.x, d.y) ? 0 : 1e6);
  let best: Drop | null = null, bs = -1;
  for (const d of drops) if (!d.dead) { const s = score(d); if (s > bs) { bs = s; best = d; } }
  if (!best) return false;
  // a little puff where the old drop goes, so it doesn't just blink out
  burst({ x: best.x, y: best.y }, 1, 'dot', COL[best.k][1], 1);
  kill(best); sweep(); return true;
}

export function clearLiquid() { for (const d of drops) kill(d); sweep(); pours.clear(); }
/** the poof tool on a puddle: drops near p go away */
export function poofLiquid(p: V, rad = 110 * G.S) {
  let n = 0; for (const d of drops) if (Math.hypot(d.x - p.x, d.y - p.y) < rad) { kill(d); n++; }
  if (n) { sweep(); burst(p, 8, 'dot', 0xffffff, 3); sfx.pop(); }
  return n > 0;
}

/* ---------------- pouring with a finger ---------------- */
const pours = new Map<number, { k: LKind; acc: number }>();
export function startPour(id: number, k: LKind) { pours.set(id, { k, acc: 1 }); }
export function stopPour(id: number) { pours.delete(id); }
export const pouring = () => pours.size > 0;

/* ---------------- each physics step ---------------- */
const cell = new Map<number, Drop[]>();
let csize = 12;
const key = (cx: number, cy: number) => cx * 73856093 ^ cy * 19349663;
function near(x: number, y: number, rad: number, fn: (d: Drop) => void) {
  const x0 = Math.floor((x - rad) / csize), x1 = Math.floor((x + rad) / csize), y0 = Math.floor((y - rad) / csize), y1 = Math.floor((y + rad) / csize);
  for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) { const l = cell.get(key(cx, cy)); if (l) for (const d of l) if (!d.dead) fn(d); }
}
const cool = new WeakMap<Ent, number>();
let hissT = 0;

export function stepLiquid(dt: number) {
  // pour where fingers are pressing (water flows faster than lava)
  for (const p of pours.values()) {
    p.acc += dt * (p.k === 'water' ? 40 : 26);
    while (p.acc >= 1) { p.acc -= 1; if (!spill(p.k, G.pointer.x + rnd(-4, 4) * G.S, G.pointer.y + rnd(-3, 3) * G.S, rnd(-15, 15), 60)) { p.acc = 0; break; } }
  }
  for (const f of faucets) f.flow(dt);
  for (const b of buckets) b.scoop(dt);
  if (!drops.length) return;

  // where is everything (px), and a grid to find neighbours fast
  const r0 = radius(); csize = r0 * 2.4; cell.clear();
  for (const d of drops) {
    if (!d.body.isValid()) { d.dead = true; continue; }
    const t = d.body.translation(); d.x = t.x * PPM; d.y = t.y * PPM; d.age += dt;
    const k = key(Math.floor(d.x / csize), Math.floor(d.y / csize)); let l = cell.get(k); if (!l) cell.set(k, l = []); l.push(d);
  }
  const limit = G.H + 200;
  for (const d of drops) {
    if (d.dead) continue;
    // fell out of the world
    if (d.y > limit || d.x < -100 || d.x > G.WW + 100) { kill(d); continue; }
    // into a tub: the pool drinks water, the lava pit drinks lava, and opposites hiss
    const z = d.age > 0.3 ? zoneAt(d.x, d.y) : undefined;
    if (z && !inAnyBucket(d.x, d.y)) {
      if (z.kind === 'water' && d.k === 'lava' || z.kind === 'lava' && d.k === 'water') steam({ x: d.x, y: z.top });
      kill(d); continue;
    }
    if (d.k === 'stone' || d.body.isSleeping()) continue;
    // stick to neighbours a little (viscosity), and lava + water make steam and a pebble
    let ax = 0, ay = 0, n = 0, px = 0, py = 0;
    const v = d.body.linvel(), h = (d.r + r0) * 1.15, h2 = (d.r + r0) * 1.5;
    near(d.x, d.y, h2, (o) => {
      if (o === d || o.k === 'stone') return;
      const dx = o.x - d.x, dy = o.y - d.y, dd = dx * dx + dy * dy; if (dd > h2 * h2) return;
      if (dd < h * h && d.k === 'lava' && o.k === 'water' && !o.dead) { kill(o); toStone(d); steam({ x: d.x, y: d.y }); return; }
      if (o.k !== d.k) return;
      if (dd < h * h) { const ov = o.body.linvel(); ax += ov.x; ay += ov.y; n++; }
      else { const l = Math.sqrt(dd) || 1; px += dx / l; py += dy / l; }
    });
    if ((d.k as LKind) === 'stone') continue;
    let nx = v.x, ny = v.y;
    if (n) { const s = STICK[d.k]; nx += (ax / n - v.x) * s; ny += (ay / n - v.y) * s; }
    nx += px * PULL[d.k] + rnd(-0.06, 0.06); ny += py * PULL[d.k]; // a tiny wobble: a stack of drops always slumps
    // drops fall no faster than rain, so they never slip through a thin wall
    const sp = Math.hypot(nx, ny), max = 10 * Math.sqrt(G.S);
    if (sp > max) { nx *= max / sp; ny *= max / sp; }
    if (Math.abs(nx - v.x) + Math.abs(ny - v.y) > 0.01) d.body.setLinvel({ x: nx, y: ny }, true);
  }
  if (drops.some((d) => d.dead)) sweep();
  touchThings(dt);
}

function toStone(d: Drop) {
  d.k = 'stone'; d.col.setFriction(0.8); d.col.setFrictionCombineRule(RAPIER.CoefficientCombineRule.Average); d.body.setLinearDamping(0.3);
}
function steam(p: V) {
  burst(p, 3, 'dot', 0xffffff, 3); burst(p, 1, 'dot', 0xd8d8d8, 2);
  if (G.time > hissT) { hissT = G.time + 0.25; sfx.hiss(); }
}

/** liquid lifts what is in it, slows it down, and does silly things to buddies */
function touchThings(dt: number) {
  const g = world.gravity.y, r0 = radius();
  for (const e of G.ents) {
    if (e.kind === 'drop' || e.kind === 'bubble' || e.kind === 'ground') continue;
    let water = 0, lava = 0, from: V | null = null;
    for (const p of e.parts) {
      const b = p.body; if (!b.isDynamic() || !b.isEnabled()) continue;
      const q = pos(b), rad = Math.max(p.w, p.h) / 2 + r0;
      let n = 0, wet = 0, hot = 0;
      near(q.x, q.y, rad, (d) => { if (d.k === 'stone') return; if (Math.abs(d.x - q.x) < p.w / 2 + d.r && Math.abs(d.y - q.y) < p.h / 2 + d.r) { n++; if (d.k === 'water') wet++; else { hot++; from = d; } } });
      if (!n) continue;
      water += wet; lava += hot;
      // float: lift by the part of it that is under the surface (lava is heavier, so things float higher)
      const area = Math.max(1, p.w * p.h), frac = Math.min(1, n * Math.PI * r0 * r0 / area);
      const vol = b.mass() / Math.max(0.2, p.col.density()), dens = hot > wet ? 1.6 : 1;
      const buoy = (e as Ent & { buoy?: number }).buoy ?? 1;
      b.applyImpulse({ x: 0, y: -vol * 1.15 * dens * buoy * g * frac * dt }, true);
      const v = b.linvel(), k = Math.max(0, 1 - 2.2 * frac * dt);
      b.setLinvel({ x: v.x * k, y: v.y * k }, true);
    }
    if (!(e instanceof Character) || e.popT > 0) continue;
    if (water > 1) { e.soot = 0; if ((cool.get(e) ?? 0) < G.time) { cool.set(e, G.time + 1.2); e.splash(); } }
    if (lava > 0 && from && !e.held && (cool.get(e) ?? 0) < G.time) lavaBoing(e, from);
  }
}

/** lava never hurts: the buddy hops up and away, sooty and giggling */
function lavaBoing(c: Character, d: { x: number; y: number }) {
  cool.set(c, G.time + 0.9);
  const h = c.hipsPos, out = h.x < d.x ? -1 : 1, up = 13 * Math.sqrt(G.S);
  for (const p of c.parts) if (p.body.isDynamic()) p.body.setLinvel({ x: 3.5 * Math.sqrt(G.S) * out, y: -up }, true);
  burst({ x: h.x, y: h.y + 20 * G.S }, 8, 'dot', 0x9a9a9a, 4); burst({ x: h.x, y: h.y + 20 * G.S }, 4, 'star', 0xffc21a, 4);
  sfx.boing(); c.soot = 14; c.surpriseT = 1.2; c.dizzy = 0;
  say(c, c.p.head, pick(HOT)); sfx.giggle(c.pitch * 1.25);
}

/* ---------------- drawing: chunky blobs that melt together in the pixel texture ---------------- */
export function drawLiquid(t: number) {
  art.clear();
  if (!drops.length) return;
  const x0 = G.camX - 40, x1 = G.camX + G.W + 40;
  // outline pass, then fill, then a light top edge where nothing sits above
  for (const k of ['stone', 'lava', 'water'] as const) {
    const c = COL[k]; let any = false;
    for (const d of drops) if (d.k === k && d.x > x0 && d.x < x1) { art.circle(d.x, d.y, d.r * 1.55 + 2.5 * G.S); any = true; }
    if (!any) continue;
    art.fill(c[2]);
    for (const d of drops) if (d.k === k && d.x > x0 && d.x < x1) art.circle(d.x, d.y, d.r * 1.55);
    art.fill(c[0]);
    for (const d of drops) {
      if (d.k !== k || d.x < x0 || d.x > x1) continue;
      let top = true; near(d.x, d.y - d.r * 2, d.r, (o) => { if (o !== d && o.k === d.k) top = false; });
      if (k === 'lava') { if (Math.sin(t * 3 + d.x * 0.07 + d.y * 0.05) > 0.55) art.circle(d.x, d.y, d.r * 0.8); }
      else if (top) art.circle(d.x - d.r * 0.3, d.y - d.r * 0.6, d.r * 0.55);
    }
    art.fill(c[1]);
  }
}
/** lava glows at night: where to draw a warm light */
export const lavaLights = () => drops.filter((d, i) => d.k === 'lava' && i % 4 === 0 && d.x > G.camX - 40 && d.x < G.camX + G.W + 40);

/* ---------------- saving (on this device only) ---------------- */
export const saveLiquid = () => drops.filter((d) => !d.dead).map((d) => [d.k === 'water' ? 0 : d.k === 'lava' ? 1 : 2, Math.round(d.x), Math.round(d.y)]);
export function loadLiquid(a: unknown) {
  if (!Array.isArray(a)) return;
  for (const it of a.slice(0, dropCap())) {
    if (!Array.isArray(it)) continue;
    const [k, x, y] = it as number[];
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > G.WW || y < 0 || y > G.H) continue;
    if (spill(k === 1 ? 'lava' : k === 2 ? 'stone' : 'water', x, y) && k === 2) toStone(drops[drops.length - 1]);
  }
}

/* ---------------- a bucket: a real cup that liquid stays in; dip it in a tub to fill it, tap to tip it ---------------- */
const buckets: Bucket[] = [];
function inAnyBucket(x: number, y: number) { for (const b of buckets) if (b.holds({ x, y })) return true; return false; }

export class Bucket extends Ent {
  tipT = 0; dir = 1; acc = 0; walls: RAPIER.Collider[] = []; w: number; h: number;
  constructor(x: number, y: number, sp?: Spec) {
    super('bucket'); this.layer = 2;
    const s = G.S, w = this.w = 60 * s, h = this.h = 54 * s, t = 9 * s;
    // the body sits at the bucket's middle; the bottom is the first collider, the two sides are added below
    addPart(this, { x, y, angle: sp?.angle ?? 0, shape: { t: 'box', w, h: t, r: 3 * s }, density: 1.4, friction: 0.9, restitution: 0.05 }, (g) => {
      g.moveTo(-w / 2 + 6 * s, -h / 2 - 12 * s).quadraticCurveTo(0, -h - 10 * s, w / 2 - 6 * s, -h / 2 - 12 * s).stroke({ width: 4 * s, color: 0x2b2330 });
      g.rect(-w / 2, -h + t / 2, t, h).rect(w / 2 - t, -h + t / 2, t, h).rect(-w / 2, -t / 2, w, t).fill(0xff5d8f).stroke({ width: 4 * s, color: 0xa8325f });
      g.rect(-w / 2 - 2 * s, -h + t / 2 - 4 * s, t + 4 * s, 6 * s).rect(w / 2 - t - 2 * s, -h + t / 2 - 4 * s, t + 4 * s, 6 * s).fill(0xffc21a);
    });
    // the bottom box is centred on the body; shift it so the body origin is at the bottom and walls rise above it
    for (const sx of [-1, 1]) {
      const cd = RAPIER.ColliderDesc.cuboid(t / 2 / PPM, h / 2 / PPM).setTranslation(sx * (w / 2 - t / 2) / PPM, (-h / 2 + t / 2) / PPM)
        .setDensity(1.4).setFriction(0.9).setActiveHooks(RAPIER.ActiveHooks.FILTER_CONTACT_PAIRS);
      const c = world.createCollider(cd, this.main.body); this.walls.push(c); G.byCol.set(c.handle, this.main);
    }
    this.main.h = h; this.main.box = { l: -w / 2, r: w / 2, t: -h + t / 2, b: t / 2 };
    buckets.push(this);
  }
  /** a point inside the cup (between the walls, above the bottom) */
  holds(p: V) { const l = toLocal(this.main.body, p), s = G.S; return Math.abs(l.x) < this.w / 2 - 6 * s && l.y < 2 * s && l.y > -this.h - 4 * s; }
  /** tap: tip it over toward the side that was tapped, then stand it back up */
  use(p?: V) { const c = pos(this.main.body); this.tipT = 1.8; this.dir = p && p.x < c.x ? -1 : 1; sfx.whoosh(); }
  tick() {
    const b = this.main.body;
    if (b.isFixed()) return;
    // a bucket stays upright like it hangs from its handle, even while carried, unless it is tipping
    if (this.tipT > 0) this.tipT -= 1 / 60;
    const want = this.tipT > 0.7 ? this.dir * 2.1 : 0, a = b.rotation(), err = Math.atan2(Math.sin(want - a), Math.cos(want - a));
    const k = this.tipT > 0 ? 6 : 4;
    if (this.tipT > 0 || Math.abs(err) > 0.05) b.setAngvel(b.angvel() * 0.6 + Math.max(-5, Math.min(5, err * k)) * 0.4, true);
  }
  /** dipped in a tub while upright: fill up with whatever is in there */
  scoop(dt: number) {
    if (!this.alive) return;
    const b = this.main.body, c = toWorld(b, { x: 0, y: -this.h / 2 }), z = zoneAt(c.x, c.y);
    if (!z || Math.abs(b.rotation()) > 0.6) return;
    let inside = 0; for (const d of drops) if (!d.dead && this.holds(d)) inside++;
    if (inside >= 22) return;
    this.acc += dt * 30;
    while (this.acc >= 1) { this.acc -= 1; const p = toWorld(b, { x: rnd(-this.w / 2 + 14 * G.S, this.w / 2 - 14 * G.S), y: -this.h * 0.45 }); spill(z.kind, p.x, p.y); }
  }
  cleanup() { for (const c of this.walls) G.byCol.delete(c.handle); const i = buckets.indexOf(this); if (i >= 0) buckets.splice(i, 1); }
}
makers.bucket = (x, y, s) => register(new Bucket(x, y, s));

/* ---------------- a faucet: tap to turn it on, or wire it to a button ---------------- */
const faucets: Faucet[] = [];
export class Faucet extends Ent {
  acc = 0; g = new Graphics();
  constructor(x: number, y: number, sp?: Spec) {
    super('faucet'); this.layer = 2; this.sig = 2;
    this.on = (sp?.extra?.on as boolean) ?? false;
    const s = G.S;
    // a tap stays where it is put (drag it to move it), so it pours straight down
    addPart(this, { x, y, angle: sp?.angle ?? 0, fixed: true, shape: { t: 'box', w: 56 * s, h: 26 * s, r: 5 * s }, density: 1.3, friction: 0.9 }, (g) => {
      g.roundRect(-28 * s, -13 * s, 56 * s, 26 * s, 6 * s).fill(0xb9c3cf).stroke({ width: 4 * s, color: 0x4f5a6a });
      g.rect(14 * s, 10 * s, 12 * s, 14 * s).fill(0xb9c3cf).stroke({ width: 4 * s, color: 0x4f5a6a });
      g.rect(-22 * s, -7 * s, 22 * s, 5 * s).fill(0xffffff);
    });
    this.main.gfx.addChild(this.g); this.paint();
    faucets.push(this);
  }
  running() { return this.wiredUp() ? this.powered : this.on; }
  wiredUp() { return cords.some((c) => c.t === 'wire' && (c.a.ent === this || c.b.ent === this)); }
  use() { if (this.wiredUp()) { sfx.click(); return; } this.on = !this.on; (this.on ? sfx.on : sfx.off)(); }
  paint() {
    const s = G.S, g = this.g; g.clear();
    // the round tap handle turns blue when water is running
    g.circle(-14 * s, -18 * s, 9 * s).fill(this.running() ? 0x3fa9ff : 0xff5d8f).stroke({ width: 4 * s, color: 0x2b2330 });
    g.rect(-16 * s, -12 * s, 4 * s, 6 * s).fill(0x4f5a6a);
  }
  draw() { this.paint(); }
  spec(): Spec { const b = super.spec(); b.extra = { on: this.on }; return b; }
  flow(dt: number) {
    if (!this.alive || !this.running()) return;
    this.acc += dt * 24;
    const b = this.main.body;
    while (this.acc >= 1) {
      this.acc -= 1;
      const p = toWorld(b, { x: 20 * G.S, y: 30 * G.S });
      const a = b.rotation(), sp = 90;
      if (!spill('water', p.x + rnd(-2, 2), p.y, -Math.sin(a) * sp, Math.cos(a) * sp)) { this.acc = 0; break; }
    }
  }
  cleanup() { const i = faucets.indexOf(this); if (i >= 0) faucets.splice(i, 1); }
}
makers.faucet = (x, y, s) => register(new Faucet(x, y, s));
