// Playground things made of a few parts: swing, see-saw, wagon, rocket and a puppy.
import { Graphics } from 'pixi.js';
import { RAPIER, world, pos, toM, toWorld, V } from './physics';
import { G, Ent, Part, Spec, addPart, register, makers, say, burst, shade, gluesOf } from './game';
import { Character } from './character';
import { sfx } from './sfx';

const ink = 0x2b2330;
const pick = <T,>(a: readonly T[]) => a[(Math.random() * a.length) | 0];
const joint = (a: Part, b: Part, la: V, lb: V) => world.createImpulseJoint(RAPIER.JointData.revolute(toM(la), toM(lb)), a.body, b.body, true);

/* ---------------- swing: a frame with a seat on two ropes ---------------- */
export class Swing extends Ent {
  seat: Part; g = new Graphics(); posts: number;
  constructor(x: number, y: number, sp?: Spec) {
    super('swing'); this.layer = 1; this.group = -(2000 + this.id);
    const s = G.S, gy = G.H - G.FLOOR, top = sp ? y : gy - 200 * s, L = 120 * s;
    this.posts = gy - top;
    addPart(this, { x, y: top, fixed: true, shape: { t: 'box', w: 150 * s, h: 12 * s, r: 4 * s } }, (g) => {
      for (const sx of [-1, 1]) g.moveTo(sx * 68 * s, 0).lineTo(sx * 90 * s, this.posts).stroke({ width: 8 * s, color: 0xd9583c }).moveTo(sx * 68 * s, 0).lineTo(sx * 90 * s, this.posts).stroke({ width: 3.5 * s, color: 0xff8a6a });
      g.roundRect(-75 * s, -6 * s, 150 * s, 12 * s, 4 * s).fill(0xd9583c).stroke({ width: 4 * s, color: ink });
    });
    this.seat = addPart(this, { x, y: top + L, shape: { t: 'box', w: 60 * s, h: 12 * s, r: 4 * s }, density: 1.6, friction: 1.6, angDamp: 2 }, (g) => {
      g.roundRect(-30 * s, -6 * s, 60 * s, 12 * s, 4 * s).fill(0x3fa9ff).stroke({ width: 4 * s, color: ink });
    }, 'seat');
    for (const sx of [-1, 1]) world.createImpulseJoint(RAPIER.JointData.rope(L / 50, toM({ x: sx * 26 * s, y: 0 }), toM({ x: sx * 26 * s, y: 0 })), this.main.body, this.seat.body, true);
    G.layers[1].addChild(this.g);
  }
  spec(): Spec { const b = super.spec(); return b; }
  use(p?: V) { const dir = p && p.x < pos(this.seat.body).x ? 1 : -1; this.seat.body.applyImpulse({ x: dir * this.seat.body.mass() * 4, y: 0 }, true); sfx.whoosh(); for (const e of G.ents) if (e instanceof Character && Math.hypot(e.hipsPos.x - pos(this.seat.body).x, e.hipsPos.y - pos(this.seat.body).y) < 70 * G.S) { for (const q of e.parts) q.body.applyImpulse({ x: dir * q.body.mass() * 4, y: 0 }, true); say(e, e.p.head, 'Wheee!'); } }
  draw() {
    const g = this.g, s = G.S; g.clear();
    for (const sx of [-1, 1]) { const a = toWorld(this.main.body, { x: sx * 26 * s, y: 0 }), b = toWorld(this.seat.body, { x: sx * 26 * s, y: 0 }); g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ width: 4 * s, color: 0x6b4420 }); }
  }
  cleanup() { this.g.destroy(); }
}
makers.swing = (x, y, sp) => register(new Swing(x, y, sp));

/* ---------------- see-saw: a plank on a pivot ---------------- */
export class Seesaw extends Ent {
  plank: Part;
  constructor(x: number, _y: number, sp?: Spec) {
    super('seesaw'); this.layer = 1; this.group = -(3000 + this.id);
    const s = G.S, gy = G.H - G.FLOOR, h = 34 * s;
    addPart(this, { x, y: gy - h / 2, fixed: true, shape: { t: 'poly', pts: [-26 * s, h / 2, 26 * s, h / 2, 0, -h / 2] } }, (g) => {
      g.poly([-26 * s, h / 2, 26 * s, h / 2, 0, -h / 2]).fill(0xffc21a).stroke({ width: 4 * s, color: 0xa87a00, join: 'round' });
    });
    const ang = (sp?.extra?.tilt as number) ?? 0.3;
    this.plank = addPart(this, { x, y: gy - h - 6 * s, angle: ang, shape: { t: 'box', w: 240 * s, h: 14 * s, r: 5 * s }, density: 1, friction: 1.2 }, (g) => {
      g.roundRect(-120 * s, -7 * s, 240 * s, 14 * s, 5 * s).fill(0x6fdc3a).stroke({ width: 4 * s, color: 0x3f8f22 });
      for (const sx of [-1, 1]) g.rect(sx * 100 * s - 4 * s, -20 * s, 8 * s, 14 * s).fill(0x9aa3b8).stroke({ width: 3.5 * s, color: ink });
    }, 'plank');
    const j = joint(this.main, this.plank, { x: 0, y: -h / 2 - 6 * s }, { x: 0, y: 0 }) as RAPIER.RevoluteImpulseJoint;
    j.setLimits(-0.42, 0.42);
  }
  spec(): Spec { const b = super.spec(); b.extra = { tilt: this.plank.body.rotation() }; return b; }
  use(p?: V) {
    const c = pos(this.plank.body), side = p && p.x < c.x ? -1 : 1;
    this.plank.body.applyImpulseAtPoint({ x: 0, y: this.plank.body.mass() * 5 }, toM({ x: c.x + side * 100 * G.S, y: c.y }), true);
    sfx.boing();
  }
}
makers.seesaw = (x, y, sp) => register(new Seesaw(x, y, sp));

/* ---------------- wagon: a cart with free wheels (pull it, or rope it to a car) ---------------- */
export class Wagon extends Ent {
  constructor(x: number, y: number, sp?: Spec) {
    super('wagon'); this.layer = 3; this.group = -(4000 + this.id);
    const s = G.S, w = 96 * s, h = 26 * s, wr = 14 * s;
    y = Math.min(y, G.H - G.FLOOR - 30 * s);
    addPart(this, { x, y, angle: sp?.angle ?? 0, shape: { t: 'box', w, h, r: 5 * s }, density: 1.2, friction: 0.8 }, (g) => {
      g.roundRect(-w / 2, -h / 2 - 12 * s, w, h + 12 * s, 5 * s).fill(0xe8504a).stroke({ width: 4.5 * s, color: ink });
      g.rect(-w / 2 + 6 * s, -h / 2 - 6 * s, w - 12 * s, 5 * s).fill(0xffffff);
      g.moveTo(w / 2, 0).lineTo(w / 2 + 26 * s, -18 * s).stroke({ width: 4 * s, color: ink }); g.circle(w / 2 + 28 * s, -20 * s, 5 * s).fill(0x2b2330);
    });
    for (const sx of [-1, 1]) {
      const at = toWorld(this.main.body, { x: sx * 32 * s, y: h / 2 });
      const p = addPart(this, { x: at.x, y: at.y, shape: { t: 'ball', r: wr }, density: 1, friction: 1.4 }, (g) => { g.circle(0, 0, wr).fill(ink).circle(0, 0, wr * 0.5).fill(0xd8dde8); g.rect(-wr * 0.12, -wr * 0.45, wr * 0.24, wr * 0.9).fill(0x9aa3b8); }, 'wheel');
      joint(this.main, p, { x: sx * 32 * s, y: h / 2 }, { x: 0, y: 0 });
    }
  }
  use() { this.main.body.applyImpulse({ x: this.main.body.mass() * 3, y: -this.main.body.mass() * 2 }, true); sfx.squeak(); }
}
makers.wagon = (x, y, sp) => register(new Wagon(x, y, sp));

/* ---------------- rocket: tap to launch; a parachute brings it back down ---------------- */
export class Rocket extends Ent {
  fuel = 0; chute = false; g = new Graphics();
  constructor(x: number, y: number, sp?: Spec) {
    super('rocket'); this.layer = 3;
    const s = G.S;
    addPart(this, { x, y, angle: sp?.angle ?? 0, shape: { t: 'box', w: 22 * s, h: 64 * s, r: 9 * s }, density: 0.6, friction: 0.6, angDamp: 3 }, (g) => {
      g.poly([-11 * s, -18 * s, 0, -36 * s, 11 * s, -18 * s]).fill(0xff4f4f).stroke({ width: 4 * s, color: ink, join: 'round' });
      g.roundRect(-11 * s, -20 * s, 22 * s, 46 * s, 4 * s).fill(0xf2f4f8).stroke({ width: 4 * s, color: ink });
      g.circle(0, -6 * s, 5 * s).fill(0x3fa9ff).stroke({ width: 3.5 * s, color: ink });
      for (const sx of [-1, 1]) g.poly([sx * 11 * s, 10 * s, sx * 20 * s, 30 * s, sx * 11 * s, 26 * s]).fill(0xff4f4f).stroke({ width: 3.5 * s, color: ink, join: 'round' });
    });
    this.main.gfx.addChild(this.g);
  }
  use() { if (this.fuel > 0) return; this.fuel = 1.1; this.chute = false; sfx.whoosh(); say(this, this.main, pick(['3, 2, 1...', 'Blast off!', 'Zoom!'])); }
  tick(dt: number) {
    const b = this.main.body, s = G.S;
    if (this.fuel > 0) {
      this.fuel -= dt;
      // with glued riders, the rocket and riders rise together at a gentle, steady 8 m/s
      const seen = new Set<Ent>();
      for (const gl of gluesOf(this.main)) { const o = gl.a === this.main ? gl.b : gl.a; if (o.ent !== this && o.ent.kind !== 'ground') seen.add(o.ent); }
      const a = b.rotation(), up = { x: Math.sin(a), y: -Math.cos(a) }, m = b.mass();
      if (seen.size) {
        for (const q of [this.main, ...[...seen].flatMap((e) => e.parts)]) { if (q.body.isFixed()) continue; const v = q.body.linvel(); q.body.setLinvel({ x: v.x * 0.95, y: v.y + (-8 - v.y) * 0.15 }, true); }
      } else b.applyImpulse({ x: up.x * m * 40 * dt, y: up.y * m * 40 * dt }, true);
      b.setAngvel(b.angvel() * 0.8 - a * 0.3, true); // keep pointing up-ish
      if (Math.random() < 0.7) burst(toWorld(b, { x: 0, y: 34 * s }), 1, 'dot', pick([0xffc21a, 0xffffff, 0xd8d8d8]), 2);
      if (this.fuel <= 0) this.chute = true;
    }
    if (this.chute) {
      const v = b.linvel();
      if (v.y > 1.6) b.setLinvel({ x: v.x * 0.97, y: v.y + (1.6 - v.y) * 0.3 }, true);
      // anything glued to the rocket rides the parachute down too (a buddy lands softly)
      const riders = new Set<Ent>(); for (const gl of gluesOf(this.main)) { const o = gl.a === this.main ? gl.b : gl.a; if (o.ent !== this && o.ent.kind !== 'ground') riders.add(o.ent); }
      for (const e of riders) for (const p of e.parts) { const pv = p.body.linvel(); if (pv.y > 1.6) p.body.setLinvel({ x: pv.x * 0.97, y: pv.y + (1.6 - pv.y) * 0.3 }, true); }
      b.setAngvel(b.angvel() * 0.8 - b.rotation() * 0.2, true);
      if (v.y < 0.2 && Math.abs(v.y) < 0.2 && pos(b).y > G.H - G.FLOOR - 60 * s) this.chute = false;
    }
  }
  draw() {
    const g = this.g, s = G.S; g.clear();
    if (this.chute) {
      g.moveTo(-10 * s, -20 * s).lineTo(-34 * s, -88 * s).moveTo(10 * s, -20 * s).lineTo(34 * s, -88 * s).stroke({ width: 3 * s, color: ink });
      g.moveTo(-40 * s, -86 * s).arc(0, -86 * s, 40 * s, Math.PI, 0).lineTo(-40 * s, -86 * s).fill(0xffc21a).stroke({ width: 4 * s, color: ink });
      g.moveTo(-14 * s, -86 * s).quadraticCurveTo(-12 * s, -118 * s, 0, -126 * s).moveTo(14 * s, -86 * s).quadraticCurveTo(12 * s, -118 * s, 0, -126 * s).stroke({ width: 3 * s, color: ink });
    }
  }
}
makers.rocket = (x, y, sp) => register(new Rocket(x, y, sp));

/* ---------------- puppy: follows the nearest buddy, hops and wags ---------------- */
export class Puppy extends Ent {
  col: number; wag = 0; hopT = 1; face = 1; g = new Graphics();
  constructor(x: number, y: number, sp?: Spec) {
    super('puppy'); this.layer = 3;
    const s = G.S;
    this.col = (sp?.extra?.col as number) ?? pick([0xd9a066, 0xf2f4f8, 0x8a5d2c]);
    addPart(this, { x, y: Math.min(y, G.H - G.FLOOR - 20 * s), shape: { t: 'box', w: 50 * s, h: 30 * s, r: 12 * s }, density: 0.7, friction: 1, restitution: 0.2, angDamp: 4 }, () => {});
    this.main.gfx.addChild(this.g);
  }
  spec(): Spec { const b = super.spec(); b.extra = { col: this.col }; return b; }
  use() { sfx.arf(1.2); say(this, this.main, pick(['Arf!', 'Yip!', 'Woof!'])); this.main.body.applyImpulse({ x: 0, y: -this.main.body.mass() * 6 }, true); this.wag = 1.5; }
  tick(dt: number) {
    const b = this.main.body, s = G.S, me = pos(b);
    this.wag = Math.max(0, this.wag - dt);
    b.setAngvel(b.angvel() * 0.8 - b.rotation() * 0.4, true); // stays on its feet
    this.hopT -= dt;
    if (this.hopT > 0) return;
    this.hopT = 0.6 + Math.random() * 0.8;
    let best: Character | null = null, bd = 600 * s;
    for (const e of G.ents) if (e instanceof Character && e.popT <= 0) { const d = Math.abs(e.hipsPos.x - me.x); if (d < bd) { bd = d; best = e; } }
    const onGround = me.y > G.H - G.FLOOR - 30 * s && Math.abs(b.linvel().y) < 1;
    if (!best || !onGround) return;
    const dx = best.hipsPos.x - me.x;
    if (Math.abs(dx) < 60 * s) { this.wag = 1; if (Math.random() < 0.15) { sfx.arf(1.2); say(this, this.main, pick(['Arf!', 'Yip!'])); } return; }
    this.face = dx > 0 ? 1 : -1;
    b.applyImpulse({ x: this.face * b.mass() * 2.6, y: -b.mass() * 4 }, true);
  }
  draw(t: number) {
    const g = this.g, s = G.S, c = this.col, dk = shade(c, -70), f = this.face; g.clear();
    const tail = this.wag > 0 ? Math.sin(t * 30) * 0.6 : 0.2;
    g.moveTo(-f * 22 * s, -6 * s).lineTo(-f * (22 + Math.cos(tail) * 14) * s, (-6 - Math.sin(tail + 0.6) * 14) * s).stroke({ width: 5 * s, color: dk, cap: 'round' });
    g.roundRect(-25 * s, -12 * s, 50 * s, 26 * s, 11 * s).fill(c).stroke({ width: 4 * s, color: dk });
    for (const lx of [-14, 12]) g.rect(lx * s, 10 * s, 7 * s, 6 * s).fill(dk);
    g.circle(f * 20 * s, -14 * s, 13 * s).fill(c).stroke({ width: 4 * s, color: dk });
    g.roundRect(f * 12 * s - 5 * s, -26 * s, 9 * s, 16 * s, 4 * s).fill(dk);
    g.rect(f * 22 * s, -18 * s, 3.5 * s, 3.5 * s).fill(ink); g.rect(f * 31 * s - 2 * s, -12 * s, 5 * s, 4 * s).fill(ink);
    g.rect(f * 22 * s, -6 * s, 6 * s, 4 * s).fill(0xff8ab0);
  }
}
makers.puppy = (x, y, sp) => register(new Puppy(x, y, sp));
