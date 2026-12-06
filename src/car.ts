// A toy car: a chunky body on two wheels. Tap it to go, go backwards, then stop. Drop a buddy
// on the seat and they ride along (pull them out with a finger). The camera follows a moving car.
import { RAPIER, world, pos, toM, toWorld, rot, V } from './physics';
import { Graphics } from 'pixi.js';
import { G, Ent, Part, Spec, addPart, register, makers, say, burst } from './game';
import { Character } from './character';
import { sfx } from './sfx';
const pick = <T,>(a: readonly T[]) => a[(Math.random() * a.length) | 0];

const CAR_COLS = [0xff5d5d, 0x3fa9ff, 0xffc21a, 0x6fdc3a];

export class Car extends Ent {
  dir = 0; col: number; rider: Character | null = null; seatJoint: RAPIER.ImpulseJoint | null = null; backJoint: RAPIER.ImpulseJoint | null = null;
  wheels: Part[] = []; hl = new Graphics(); stuckT = 0; chkX = 0;
  /** floats a little higher than its weight says, so a car that lands in the pool bobs */
  buoy = 2.6;
  constructor(x: number, y: number, sp?: Spec) {
    super('car'); this.layer = 3; this.group = -(1000 + this.id);
    const s = G.S, w = 136 * s, h = 34 * s, wr = 19 * s;
    y = Math.min(y, G.H - G.FLOOR - (20 + 19) * s - 2);
    this.col = (sp?.extra?.col as number) ?? CAR_COLS[this.id % CAR_COLS.length];
    this.dir = (sp?.extra?.dir as number) ?? 0;
    const c = this.col, dk = 0x2b2330;
    addPart(this, { x, y, angle: sp?.angle ?? 0, shape: { t: 'box', w, h, r: 10 * s }, density: 2.6, friction: 0.7 }, (g) => {
      // windscreen and seat back, then the body in front so a rider sits "inside"
      g.poly([18 * s, -h / 2, 30 * s, -h / 2 - 30 * s, 38 * s, -h / 2 - 30 * s, 34 * s, -h / 2]).fill(0xbff0ff).stroke({ width: 4 * s, color: dk });
      g.rect(-52 * s, -h / 2 - 26 * s, 12 * s, 28 * s).fill(c).stroke({ width: 4 * s, color: dk });
      g.roundRect(-44 * s, -h / 2 - 9 * s, 44 * s, 11 * s, 4 * s).fill(0x8a5cff).stroke({ width: 4 * s, color: dk });
      g.roundRect(-w / 2, -h / 2, w, h, 10 * s).fill(c).stroke({ width: 4.5 * s, color: dk });
      g.rect(-w / 2 + 10 * s, -h / 2 + 6 * s, w - 20 * s, 5 * s).fill(0xffffff);
      g.rect(w / 2 - 12 * s, -4 * s, 10 * s, 8 * s).fill(0xfff1a8).stroke({ width: 3.5 * s, color: dk });
      g.rect(-w / 2 + 2 * s, -2 * s, 8 * s, 6 * s).fill(0xff4f6d);
    });
    this.main.gfx.addChild(this.hl);
    for (const sx of [-1, 1]) {
      const at = toWorld(this.main.body, { x: sx * 46 * s, y: 20 * s });
      const p = addPart(this, { x: at.x, y: at.y, shape: { t: 'ball', r: wr }, density: 1.1, friction: 1.8, restitution: 0.05 }, (g) => {
        g.circle(0, 0, wr).fill(0x2b2330).circle(0, 0, wr * 0.55).fill(0xd8dde8).stroke({ width: 3.5 * s, color: 0x9aa3b8 });
        g.rect(-wr * 0.12, -wr * 0.5, wr * 0.24, wr).fill(0x9aa3b8);
      }, 'wheel');
      const jd = RAPIER.JointData.revolute({ x: sx * 46 * s / 50, y: 20 * s / 50 }, { x: 0, y: 0 });
      world.createImpulseJoint(jd, this.main.body, p.body, true);
      this.wheels.push(p);
    }
  }
  spec(): Spec { const b = super.spec(); b.extra = { col: this.col, dir: this.dir }; return b; }

  upsideT = 0;
  tick(dt: number) {
    if (this.rider && (!this.rider.alive || this.rider.popT > 0)) this.unseat(this.rider);
    // tipped over? after a moment it hops back onto its wheels
    const b = this.main.body, a = Math.atan2(Math.sin(b.rotation()), Math.cos(b.rotation()));
    const slow = Math.hypot(b.linvel().x, b.linvel().y) < 1.5;
    this.upsideT = Math.abs(a) > 1.1 && slow && !b.isFixed() ? this.upsideT + dt : 0;
    if (this.upsideT > 1.2) {
      // turn the whole car (and its driver, so the seat joints stay happy) back onto its wheels
      this.upsideT = 0; sfx.boing(); burst(pos(b), 5, 'star', 0xffc21a, 3); say(this, this.main, 'Hup!');
      const c = pos(b);
      for (const p of [...this.parts, ...(this.rider ? this.rider.parts : [])]) {
        const q = pos(p.body), r = rot({ x: q.x - c.x, y: q.y - c.y }, -a);
        p.body.setTranslation(toM({ x: c.x + r.x, y: c.y + r.y - 30 * G.S }), true);
        p.body.setRotation(p.body.rotation() - a, true); p.body.setLinvel({ x: 0, y: -1 }, true); p.body.setAngvel(0, true);
      }
    }
    if (this.dir === 0) { this.stuckT = 0; for (const w of this.wheels) w.body.setAngvel(w.body.angvel() * 0.85, true); return; } // parking brake
    // driving into a wall (like the pool's edge)? if it has not got anywhere for a moment, it does a big hop over
    const x = pos(b).x;
    if (this.dir * (x - this.chkX) > 40 * G.S) { this.chkX = x; this.stuckT = 0; } else this.stuckT += dt;
    if (this.stuckT > 1.3) {
      this.stuckT = 0; this.chkX = x; sfx.boing(); burst(pos(b), 6, 'star', 0xffc21a, 3);
      for (const p of this.parts) p.body.setLinvel({ x: this.dir * 3.2 * Math.sqrt(G.S), y: -10.5 * Math.sqrt(G.S) }, true);
      if (this.rider) for (const p of this.rider.parts) p.body.setLinvel({ x: this.dir * 3.2 * Math.sqrt(G.S), y: -10.5 * Math.sqrt(G.S) }, true);
      say(this, this.main, 'Hop!');
    }
    const target = this.dir * 13;
    for (const w of this.wheels) { const b = w.body, dv = target - b.angvel(); b.applyTorqueImpulse(dv * 0.55 * b.mass() * 0.08 * dt * 60, true); }
    // toy-car steadiness: gently level out so it doesn't pop wheelies (big jumps still tumble)
    const cb = this.main.body, ca = Math.atan2(Math.sin(cb.rotation()), Math.cos(cb.rotation()));
    if (Math.abs(ca) < 0.9) cb.setAngvel(cb.angvel() * 0.92 - ca * 0.25, true);
    // a moving car gives the odd "vroom" puff from the exhaust
    if (Math.random() < dt * 3) burst(toWorld(this.main.body, { x: -this.dir * 70 * G.S, y: 6 * G.S }), 1, 'dot', 0xd8d8d8, 1);
  }

  /** the seat glows while a buddy is carried nearby, so kids see where to drop them */
  draw(t: number) {
    this.hl.clear();
    if (this.rider) return;
    const sp = this.seatPos();
    const near = G.ents.some((e) => e instanceof Character && e.held > 0 && !e.riding && Math.hypot(pos(e.p.hips.body).x - sp.x, pos(e.p.hips.body).y - sp.y) < 220 * G.S);
    if (!near) return;
    const s = G.S, a = 0.5 + 0.35 * Math.sin(t * 10);
    this.hl.roundRect(-50 * s, -46 * s, 56 * s, 34 * s, 8 * s).stroke({ width: 5 * s, color: 0xfff1a8, alpha: a });
    this.hl.poly([-22 * s, -50 * s, -30 * s, -64 * s, -14 * s, -64 * s]).fill({ color: 0xfff1a8, alpha: a });
  }

  use() {
    this.dir = this.dir === 0 ? 1 : this.dir === 1 ? -1 : 0;
    this.chkX = pos(this.main.body).x; this.stuckT = 0;
    sfx.squeak(); setTimeout(() => sfx.squeak(), 140);
    say(this, this.main, this.dir === 0 ? 'Stop!' : this.dir === 1 ? 'Vroom!' : 'Beep beep!');
    G.follow = this.dir !== 0 ? this : null;
  }

  seatPos(): V { return toWorld(this.main.body, { x: -22 * G.S, y: -32 * G.S }); }

  seat(c: Character) {
    if (this.rider || c.riding) return;
    const hp = pos(c.p.hips.body), sp = this.seatPos(), d = { x: sp.x - hp.x, y: sp.y - hp.y };
    for (const p of c.parts) { const q = pos(p.body); p.body.setTranslation(toM({ x: q.x + d.x, y: q.y + d.y }), true); p.body.setLinvel(this.main.body.linvel(), true); }
    c.p.hips.body.setRotation(this.main.body.rotation(), true);
    const rel = c.p.hips.body.rotation() - this.main.body.rotation();
    const jd = RAPIER.JointData.fixed({ x: -22 * G.S / 50, y: -32 * G.S / 50 }, 0, { x: 0, y: 0 }, -rel);
    this.seatJoint = world.createImpulseJoint(jd, this.main.body, c.p.hips.body, true);
    // hold the back upright too, so the rider sits tall instead of folding over the seat
    const cy = (c.defs.parts.find((d) => d.role === 'chest')?.y ?? -26) * c.s, a = this.main.body.rotation();
    const cw = { x: sp.x - Math.sin(a) * cy * -1, y: sp.y + Math.cos(a) * cy };
    c.p.chest.body.setTranslation(toM(cw), true); c.p.chest.body.setRotation(a, true);
    this.backJoint = world.createImpulseJoint(RAPIER.JointData.fixed({ x: -22 * G.S / 50, y: (-32 * G.S + cy) / 50 }, 0, { x: 0, y: 0 }, 0), this.main.body, c.p.chest.body, true);
    this.rider = c; c.riding = this;
    c.group = this.group; for (const h of c.hands) if (h.item) h.item.group = this.group;
    for (const p of c.parts) if (/^(thigh|shin|foot)/.test(p.role)) { p.col.setSensor(true); p.body.setAngularDamping(6); p.body.setLinearDamping(3); }
    c.setMuscle(c.muscle);
    say(c, c.p.head, 'Road trip!'); sfx.hi(c.pitch);
  }

  unseat(c: Character) {
    if (this.rider !== c) return;
    if (this.seatJoint && this.seatJoint.isValid()) world.removeImpulseJoint(this.seatJoint, true);
    if (this.backJoint && this.backJoint.isValid()) world.removeImpulseJoint(this.backJoint, true);
    this.seatJoint = null; this.backJoint = null; this.rider = null; c.riding = null;
    c.group = c.id; for (const h of c.hands) if (h.item) h.item.group = c.id;
    for (const p of c.parts) if (/^(thigh|shin|foot)/.test(p.role)) { p.col.setSensor(false); p.body.setAngularDamping(1); p.body.setLinearDamping(0.1); }
    c.setMuscle(c.muscle);
  }

  cleanup() { if (this.rider) this.unseat(this.rider); if (G.follow === this) G.follow = null; }
}
makers.car = (x, y, s) => register(new Car(x, y, s));

/** a buddy let go near a free car seat climbs in */
export function seatNear(c: Character) {
  if (c.riding || c.popT > 0) return false;
  const hp = pos(c.p.hips.body);
  for (const e of G.ents) if (e instanceof Car && !e.rider) { const s = e.seatPos(); if (Math.hypot(s.x - hp.x, s.y - hp.y) < 115 * G.S) { e.seat(c); return true; } }
  // dropped on a car that already has a driver: the driver says so
  for (const e of G.ents) if (e instanceof Car && e.rider) { const s = e.seatPos(); if (Math.hypot(s.x - hp.x, s.y - hp.y) < 115 * G.S) { say(e.rider, e.rider.p.head, pick(['Full!', 'My seat!', 'Room for one!'])); sfx.squeak(); break; } }
  return false;
}
