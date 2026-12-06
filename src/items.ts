// Toys, building pieces and little effects that are real physics bodies.
import { Graphics } from 'pixi.js';
import { RAPIER, world, pos, vel, toM, toWorld, rot, V } from './physics';
import { G, Ent, Part, Spec, addPart, register, makers, removeEnt, confetti, burst, burstCone, star, shade, roomFor, say, cords } from './game';
import { Character, Holdable } from './character';
import { sfx } from './sfx';

const pick = <T,>(a: readonly T[]) => a[(Math.random() * a.length) | 0];
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const TOY = [0xff5d8f, 0x3fa9ff, 0xffc21a, 0x6fdc3a, 0xa56bff, 0xff8a3d];

/* ---------------- simple props and building pieces ---------------- */
interface PropDef { shape: (s: number) => import('./physics').Shape; density: number; friction?: number; restitution?: number; fixed?: boolean; draw: (g: Graphics, s: number, col: number) => void; cols?: number[]; layer?: number; sound?: 'clack' | 'bounce' | 'flump' }

const wood = 0xc99a5f, woodDk = 0x8a5d2c;
const PROPS: Record<string, PropDef> = {
  block: { shape: (s) => ({ t: 'box', w: 44 * s, h: 44 * s, r: 5 * s }), density: 1.3, layer: 1, sound: 'clack', cols: [0xe8674a, 0xd9583c, 0xf07a55],
    draw: (g, s, c) => { const w = 44 * s; g.roundRect(-w / 2, -w / 2, w, w, 5 * s).fill(c).stroke({ width: 4 * s, color: shade(c, -70) });
      g.moveTo(-w / 2 + 3, -w / 6).lineTo(w / 2 - 3, -w / 6).moveTo(-w / 2 + 3, w / 6).lineTo(w / 2 - 3, w / 6).moveTo(0, -w / 2 + 3).lineTo(0, -w / 6).moveTo(-w / 4, -w / 6).lineTo(-w / 4, w / 6).moveTo(w / 4, -w / 6).lineTo(w / 4, w / 6).moveTo(0, w / 6).lineTo(0, w / 2 - 3).stroke({ width: 3.5 * s, color: shade(c, -50), alpha: 0.7 }); } },
  plank: { shape: (s) => ({ t: 'box', w: 170 * s, h: 16 * s, r: 5 * s }), density: 1, layer: 1, sound: 'clack',
    draw: (g, s) => { const w = 170 * s, h = 16 * s; g.roundRect(-w / 2, -h / 2, w, h, 5 * s).fill(wood).stroke({ width: 4 * s, color: woodDk }); g.moveTo(-w / 2 + 14 * s, -1).lineTo(-12 * s, -1).moveTo(16 * s, 2 * s).lineTo(w / 2 - 18 * s, 2 * s).stroke({ width: 3.5 * s, color: woodDk, alpha: 0.6 }); } },
  wall: { shape: (s) => ({ t: 'box', w: 18 * s, h: 120 * s, r: 4 * s }), density: 1, layer: 1, sound: 'clack', cols: [0xfff1d6, 0xd8f0ff, 0xffe0ec],
    draw: (g, s, c) => { const w = 18 * s, h = 120 * s; g.roundRect(-w / 2, -h / 2, w, h, 4 * s).fill(c).stroke({ width: 4 * s, color: shade(c, -90) }); for (let y = -h / 2 + 20 * s; y < h / 2; y += 20 * s) g.moveTo(-w / 2 + 3, y).lineTo(w / 2 - 3, y).stroke({ width: 3, color: shade(c, -60), alpha: 0.5 }); } },
  floor: { shape: (s) => ({ t: 'box', w: 130 * s, h: 18 * s, r: 4 * s }), density: 1, layer: 1, sound: 'clack',
    draw: (g, s) => { const w = 130 * s, h = 18 * s; g.roundRect(-w / 2, -h / 2, w, h, 4 * s).fill(0xb07a48).stroke({ width: 4 * s, color: 0x7a4f26 }); for (let x = -w / 2 + 26 * s; x < w / 2; x += 26 * s) g.moveTo(x, -h / 2 + 2).lineTo(x, h / 2 - 2).stroke({ width: 3, color: 0x7a4f26, alpha: 0.6 }); } },
  roof: { shape: (s) => ({ t: 'poly', pts: [-80 * s, 22 * s, 80 * s, 22 * s, 0, -44 * s] }), density: 0.9, layer: 1, sound: 'clack', cols: [0xe8504a, 0x3f7fd9, 0x2fa86b],
    draw: (g, s, c) => { g.poly([-80 * s, 22 * s, 80 * s, 22 * s, 0, -44 * s]).fill(c).stroke({ width: 4.8 * s, color: shade(c, -70), join: 'round' }); for (let i = 1; i < 4; i++) { const y = 22 * s - i * 16 * s, hw = 80 * s * (1 - i * 16 / 66); g.moveTo(-hw + 4, y).lineTo(hw - 4, y).stroke({ width: 3, color: shade(c, -50), alpha: 0.6 }); } } },
  window: { shape: (s) => ({ t: 'box', w: 56 * s, h: 56 * s, r: 5 * s }), density: 0.7, layer: 1, sound: 'clack',
    draw: (g, s) => { const w = 56 * s; g.roundRect(-w / 2, -w / 2, w, w, 5 * s).fill({ color: 0xbfe8ff, alpha: 0.75 }).stroke({ width: 6.4 * s, color: 0xffffff }); g.moveTo(0, -w / 2).lineTo(0, w / 2).moveTo(-w / 2, 0).lineTo(w / 2, 0).stroke({ width: 4.8 * s, color: 0xffffff }); g.moveTo(-w / 2 + 8 * s, -6 * s).lineTo(-6 * s, -w / 2 + 8 * s).stroke({ width: 4.8 * s, color: 0xffffff, alpha: 0.7 }); } },
  door: { shape: (s) => ({ t: 'box', w: 14 * s, h: 100 * s, r: 4 * s }), density: 0.8, layer: 1, sound: 'clack',
    draw: (g, s) => { const w = 14 * s, h = 100 * s; g.roundRect(-w / 2, -h / 2, w, h, 4 * s).fill(0x9b5de5).stroke({ width: 4 * s, color: 0x5f2fa3 }); g.circle(0, 4 * s, 3.5 * s).fill(0xffc21a); } },
  ball: { shape: (s) => ({ t: 'ball', r: 24 * s }), density: 0.6, restitution: 0.75, friction: 0.5, layer: 2, sound: 'bounce', cols: TOY,
    draw: (g, s, c) => { const r = 24 * s; g.circle(0, 0, r).fill(c).moveTo(-r, 0).lineTo(r, 0).stroke({ width: 5.6 * s, color: 0xffffff }).moveTo(0, -r).quadraticCurveTo(-r * 0.7, 0, 0, r).stroke({ width: 5.6 * s, color: 0xffffff }); g.circle(-r * 0.35, -r * 0.4, r * 0.24).fill({ color: 0xffffff, alpha: 0.45 }); } },
  cushion: { shape: (s) => ({ t: 'box', w: 70 * s, h: 26 * s, r: 12 * s }), density: 0.4, restitution: 0.3, friction: 1, layer: 1, sound: 'flump', cols: [0xffb3c7, 0xb8e0ff, 0xd5f5b0],
    draw: (g, s, c) => { const w = 70 * s, h = 26 * s; g.roundRect(-w / 2, -h / 2, w, h, 12 * s).fill(c).stroke({ width: 4 * s, color: shade(c, -60) }); g.circle(0, 0, 2.5 * s).fill(shade(c, -60)); } },
  // a ramp for cars (a building piece: it stays where you put it)
  ramp: { shape: (s) => ({ t: 'poly', pts: [-90 * s, 30 * s, 90 * s, 30 * s, 90 * s, -30 * s] }), density: 1, layer: 1, sound: 'clack', cols: [0xffc21a, 0x6fdc3a, 0x3fa9ff],
    draw: (g, s, c) => { g.poly([-90 * s, 30 * s, 90 * s, 30 * s, 90 * s, -30 * s]).fill(c).stroke({ width: 4.5 * s, color: shade(c, -80), join: 'round' }); for (let i = 1; i < 4; i++) { const x = -90 * s + i * 45 * s; g.moveTo(x, 30 * s).lineTo(x, 30 * s - (i * 45 * s) * (60 / 180)); } g.stroke({ width: 3.5 * s, color: shade(c, -50) }); } },
  // playground slide: a ladder side and a long slippery slope (a building piece)
  slide: { shape: (s) => ({ t: 'poly', pts: [-95 * s, -70 * s, -65 * s, -70 * s, 110 * s, 70 * s, -95 * s, 70 * s] }), density: 1, friction: 0.05, layer: 1, sound: 'clack', cols: [0xff5d5d, 0x3fa9ff, 0xffc21a],
    draw: (g, s, c) => {
      g.moveTo(-90 * s, 70 * s).lineTo(-90 * s, -70 * s).moveTo(-70 * s, 70 * s).lineTo(-70 * s, -70 * s).stroke({ width: 6 * s, color: 0x9aa3b8 });
      for (let y = -55; y < 70; y += 22) g.moveTo(-90 * s, y * s).lineTo(-70 * s, y * s).stroke({ width: 4 * s, color: 0x9aa3b8 });
      g.poly([-70 * s, -76 * s, -60 * s, -76 * s, 112 * s, 62 * s, 112 * s, 72 * s, 98 * s, 72 * s]).fill(c).stroke({ width: 4.5 * s, color: shade(c, -80), join: 'round' });
      g.moveTo(-62 * s, -66 * s).lineTo(100 * s, 64 * s).stroke({ width: 3.5 * s, color: 0xffffff, alpha: 0.6 });
      g.rect(-95 * s, -78 * s, 34 * s, 8 * s).fill(shade(c, -30)).stroke({ width: 3.5 * s, color: shade(c, -80) });
    } },
  // stairs: drawn as steps, shaped as a slope so feet never catch
  stairs: { shape: (s) => ({ t: 'poly', pts: [-60 * s, 45 * s, 60 * s, 45 * s, 60 * s, -45 * s] }), density: 1, layer: 1, sound: 'clack',
    draw: (g, s) => { const n = 4, w = 120 * s / n, h = 90 * s / n; const pts: number[] = [-60 * s, 45 * s]; for (let i = 0; i < n; i++) pts.push(-60 * s + i * w, 45 * s - (i + 1) * h, -60 * s + (i + 1) * w, 45 * s - (i + 1) * h); pts.push(60 * s, 45 * s); g.poly(pts).fill(wood).stroke({ width: 4 * s, color: woodDk, join: 'round' }); } },
  bed: { shape: (s) => ({ t: 'box', w: 120 * s, h: 34 * s, r: 8 * s }), density: 0.8, restitution: 0.55, friction: 0.9, layer: 1, sound: 'flump', cols: [0x8a5cff, 0x3fa9ff, 0xff8ab0],
    draw: (g, s, c) => { g.roundRect(-60 * s, -17 * s, 120 * s, 34 * s, 8 * s).fill(wood).stroke({ width: 4 * s, color: woodDk }); g.roundRect(-56 * s, -22 * s, 112 * s, 18 * s, 7 * s).fill(c).stroke({ width: 4 * s, color: shade(c, -70) }); g.roundRect(-54 * s, -28 * s, 30 * s, 12 * s, 5 * s).fill(0xffffff).stroke({ width: 3.5 * s, color: 0x9aa3b8 }); g.rect(-60 * s, -40 * s, 8 * s, 57 * s).fill(woodDk); } },
  table: { shape: (s) => ({ t: 'box', w: 110 * s, h: 56 * s, r: 4 * s }), density: 0.5, layer: 1, sound: 'clack',
    draw: (g, s) => { g.rect(-50 * s, -20 * s, 9 * s, 48 * s).fill(woodDk).rect(41 * s, -20 * s, 9 * s, 48 * s).fill(woodDk); g.roundRect(-55 * s, -28 * s, 110 * s, 12 * s, 4 * s).fill(wood).stroke({ width: 4 * s, color: woodDk }); } },
  chair: { shape: (s) => ({ t: 'box', w: 44 * s, h: 64 * s, r: 4 * s }), density: 0.5, layer: 1, sound: 'clack', cols: [0x6fdc3a, 0xff8a3d, 0x3fa9ff],
    draw: (g, s, c) => { g.rect(-20 * s, -32 * s, 8 * s, 64 * s).fill(shade(c, -50)); g.rect(14 * s, 0, 7 * s, 32 * s).fill(shade(c, -50)); g.roundRect(-22 * s, -4 * s, 44 * s, 10 * s, 3 * s).fill(c).stroke({ width: 3.5 * s, color: shade(c, -80) }); g.roundRect(-22 * s, -32 * s, 10 * s, 30 * s, 3 * s).fill(c).stroke({ width: 3.5 * s, color: shade(c, -80) }); } },
  beachball: { shape: (s) => ({ t: 'ball', r: 36 * s }), density: 0.08, restitution: 0.8, friction: 0.5, layer: 2, sound: 'bounce',
    draw: (g, s) => { const r = 36 * s; const cs = [0xff5d5d, 0xffffff, 0x3fa9ff, 0xffffff, 0xffc21a, 0xffffff]; for (let i = 0; i < 6; i++) { const a0 = (i / 6) * Math.PI * 2, a1 = ((i + 1) / 6) * Math.PI * 2; g.moveTo(0, 0).arc(0, 0, r, a0, a1).lineTo(0, 0).fill(cs[i]); } g.circle(0, 0, r).stroke({ width: 4 * s, color: 0x2b2330 }); g.circle(0, 0, 6 * s).fill(0xffffff).stroke({ width: 3.5 * s, color: 0x2b2330 }); } },
  // a whoopee cushion: sit on it (or drop anything on it) for a rude noise
  whoopee: { shape: (s) => ({ t: 'box', w: 60 * s, h: 26 * s, r: 13 * s }), density: 0.4, restitution: 0.2, friction: 1, layer: 1, cols: [0xff5d8f],
    draw: (g, s, c) => { g.rect(26 * s, -4 * s, 12 * s, 8 * s).fill(c).stroke({ width: 3.5 * s, color: 0xb8325e }); g.ellipse(0, 0, 31 * s, 14 * s).fill(c).stroke({ width: 4 * s, color: 0xb8325e }); g.ellipse(-8 * s, -5 * s, 11 * s, 4 * s).fill({ color: 0xffffff, alpha: 0.45 }); g.circle(12 * s, 3 * s, 2.5 * s).fill(0xb8325e); } },
  // a rubber duck: light, so it floats high in the pool
  duck: { shape: (s) => ({ t: 'box', w: 40 * s, h: 28 * s, r: 12 * s }), density: 0.3, restitution: 0.2, friction: 0.8, layer: 2, sound: 'flump', cols: [0xffd23a],
    draw: (g, s, c) => { g.roundRect(-20 * s, -6 * s, 40 * s, 20 * s, 10 * s).fill(c).stroke({ width: 4 * s, color: 0xc78f00 }); g.circle(8 * s, -12 * s, 10 * s).fill(c).stroke({ width: 4 * s, color: 0xc78f00 }); g.rect(16 * s, -12 * s, 10 * s, 5 * s).fill(0xff8a3d); g.rect(8 * s, -16 * s, 4 * s, 4 * s).fill(0x1f2a44); g.rect(-12 * s, 0, 12 * s, 4 * s).fill(0xffe98a); } },
};

export class Prop extends Ent {
  col: number;
  constructor(kind: string, x: number, y: number, sp?: Spec) {
    super(kind);
    const d = PROPS[kind], s = G.S;
    this.layer = d.layer ?? 2;
    this.col = (sp?.extra?.col as number) ?? (d.cols ? pick(d.cols) : 0);
    addPart(this, { x, y, angle: sp?.angle ?? 0, shape: d.shape(s), density: d.density, friction: d.friction ?? 0.8, restitution: d.restitution ?? 0.05, fixed: !!sp?.extra?.pinned }, (g) => d.draw(g, s, this.col));
  }
  spec(): Spec { const b = super.spec(); b.extra = { col: this.col }; return b; }
  use() {
    if (this.kind === 'whoopee') { this.cool = 1.2; this.main.squash = 1; sfx.pfft(); say(this, this.main, 'Pbbbt!'); return; }
    if (this.kind !== 'duck') return;
    sfx.squeak(); say(this, this.main, 'Quack!'); this.main.body.applyImpulse({ x: 0, y: -this.main.body.mass() * 4 }, true);
  }
  cool = 0;
  tick(dt: number) { this.cool -= dt; }
  hit(_p: Part, force: number, other?: Part) {
    const n = force / Math.max(1, this.main.body.mass() * 22);
    if (this.kind === 'whoopee' && n > 4 && this.cool <= 0 && other && other.ent.kind !== 'ground') {
      this.cool = 1.2; this.main.squash = 1; sfx.pfft(); burst(toWorld(this.main.body, { x: 32 * G.S, y: 0 }), 6, 'dot', 0xe8dcc0, 2);
      const who = other.ent instanceof Character ? other.ent : null;
      if (who) { say(who, who.p.head, pick(['Pbbbt!', 'Wasn\'t me!', 'Hee hee!', 'Oops!'])); who.giggleT = 1.4; sfx.giggle(who.pitch); }
      else say(this, this.main, 'Pbbbt!');
      return;
    }
    if (n < 10) return;
    this.main.squash = Math.min(0.5, n / 80);
    const snd = PROPS[this.kind].sound;
    if (snd) sfx[snd](Math.min(1, n / 50));
  }
}
for (const k of Object.keys(PROPS)) makers[k] = (x, y, s) => register(new Prop(k, x, y, s));

/* ---------------- wheels and motors ---------------- */
export class Wheel extends Ent {
  dir = 1; spin = 0;
  constructor(kind: 'wheel' | 'motor', x: number, y: number, sp?: Spec) {
    super(kind);
    const s = G.S, r = 24 * s;
    this.dir = (sp?.extra?.dir as number) ?? 1;
    if (kind === 'motor') this.sig = 2;
    addPart(this, { x, y, shape: { t: 'ball', r }, density: 1.2, friction: 1.4, restitution: 0.1 }, (g) => {
      g.circle(0, 0, r).fill(0x3b3f4a).circle(0, 0, r * 0.62).fill(kind === 'motor' ? 0xff8a3d : 0xd8dde8);
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; g.moveTo(0, 0).lineTo(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55); }
      g.stroke({ width: 4 * s, color: kind === 'motor' ? 0xb35412 : 0x9aa3b8 }).circle(0, 0, r * 0.18).fill(0x3b3f4a);
      if (kind === 'motor') { g.arc(0, 0, r * 0.85, -0.6, 0.6).stroke({ width: 4 * s, color: 0xffc21a }); g.poly([r * 0.85 * Math.cos(0.6) - 5 * s, r * 0.85 * Math.sin(0.6), r * 0.85 * Math.cos(0.6) + 5 * s, r * 0.85 * Math.sin(0.6), r * 0.85 * Math.cos(0.75), r * 0.85 * Math.sin(0.75) + 6 * s]).fill(0xffc21a); }
    });
  }
  spec(): Spec { const b = super.spec(); b.extra = { dir: this.dir }; return b; }
  tick(dt: number) {
    if (this.kind !== 'motor') return;
    // the motor drives itself: works on its own and through any axle it is glued with
    const b = this.main.body; const target = this.dir * 9;
    // with a wire, the motor waits for power (a button, lever, timer or battery)
    const waiting = !this.powered && cords.some((c) => c.t === 'wire' && (c.a.ent === this || c.b.ent === this));
    if (waiting) b.setAngvel(b.angvel() * 0.9, true); // switched off: the motor holds still
    if (this.dir !== 0 && !waiting) { const dv = target - b.angvel(); b.applyTorqueImpulse(dv * 0.35 * b.mass() * 0.06 * dt * 60, true); }
    this.spin += dt;
  }
  use() { if (this.kind !== 'motor') return; this.dir = this.dir === 1 ? -1 : this.dir === -1 ? 0 : 1; sfx.click(); burst(pos(this.main.body), 4, 'star', this.dir === 0 ? 0x9aa3b8 : 0xffc21a, 2); }
}
makers.wheel = (x, y, s) => register(new Wheel('wheel', x, y, s));
makers.motor = (x, y, s) => register(new Wheel('motor', x, y, s));

/* ---------------- boing pad ---------------- */
export class Pad extends Ent {
  cool = 0;
  constructor(x: number, y: number) {
    super('pad'); this.layer = 1;
    const s = G.S, w = 120 * s, h = 22 * s;
    y = Math.min(y, G.H - G.FLOOR - h / 2);
    addPart(this, { x, y, fixed: true, shape: { t: 'box', w, h, r: 10 * s }, restitution: 0.4, friction: 0.6 }, (g) => {
      g.roundRect(-w / 2, -h / 2, w, h, 10 * s).fill(0x6fdc3a).stroke({ width: 4.8 * s, color: 0x3f8f22 }); g.roundRect(-w / 2 + 10 * s, -h / 2 + 4 * s, w - 20 * s, 4 * s, 2 * s).fill({ color: 0xffffff, alpha: 0.5 });
      for (const sx of [-1, 1]) g.moveTo(sx * 30 * s - 6 * s, h / 2 - 3 * s).lineTo(sx * 30 * s, -h / 2 + 3 * s).lineTo(sx * 30 * s + 6 * s, h / 2 - 3 * s).stroke({ width: 3.5 * s, color: 0x3f8f22, alpha: 0.5 });
    });
  }
  tick(dt: number) {
    this.cool -= dt; if (this.cool > 0) return;
    // anything resting on the pad keeps bouncing
    let bounced = false;
    world.contactPairsWith(this.main.col, (c2) => {
      const q = G.byCol.get(c2.handle); if (!q || q.body.isFixed() || q.ent.kind === 'drop') return;
      if (pos(q.body).y > pos(this.main.body).y) return;
      const v = q.body.linvel(); if (v.y < -4) return;
      const ents = q.ent instanceof Character ? q.ent.parts : [q];
      for (const p of ents) p.body.setLinvel({ x: p.body.linvel().x, y: Math.min(p.body.linvel().y, -14) }, true);
      bounced = true;
    });
    if (bounced) { this.main.squash = 1; sfx.boing(); burst(pos(this.main.body), 5, 'dot', 0x9be15d, 3); this.cool = 0.25; }
  }
}
makers.pad = (x, y) => register(new Pad(x, y));

/* ---------------- balloons ---------------- */
export class Balloon extends Ent {
  rope: RAPIER.ImpulseJoint | null = null; tied: Part | null = null; tiedAt: V = { x: 0, y: 0 }; col: number;
  constructor(x: number, y: number, sp?: Spec) {
    super('balloon'); this.layer = 4;
    const s = G.S, r = 22 * s;
    this.col = (sp?.extra?.col as number) ?? pick([0xa56bff, 0xff4f6d, 0x3fa9ff, 0xffc21a, 0xff5d8f]);
    addPart(this, { x, y, shape: { t: 'ball', r }, density: 0.15, linDamp: 1.2, angDamp: 2, restitution: 0.5, gravityScale: 0 }, (g) => {
      g.ellipse(0, 0, r, r * 1.15).fill(this.col).poly([-4 * s, r * 1.12, 4 * s, r * 1.12, 0, r * 1.02]).fill(this.col);
      g.ellipse(-r * 0.35, -r * 0.45, r * 0.2, r * 0.32).fill({ color: 0xffffff, alpha: 0.45 });
    });
  }
  spec(): Spec { const b = super.spec(); b.extra = { col: this.col }; return b; }
  tie(p: Part, at: V) {
    const s = G.S; const lp = rot({ x: at.x - pos(p.body).x, y: at.y - pos(p.body).y }, -p.body.rotation());
    // a very long string (say after undo puts an arm back down) is shortened: the balloon hops closer
    let dist = Math.hypot(pos(this.main.body).x - at.x, pos(this.main.body).y - 25 * s - at.y);
    if (dist > 170 * s) { this.main.body.setTranslation(toM({ x: at.x + 30 * s, y: Math.max(60, at.y - 140 * s) }), true); this.main.body.setLinvel({ x: 0, y: 0 }, true); dist = Math.hypot(30 * s, Math.min(140 * s, at.y - 60) - 25 * s); }
    this.rope = world.createImpulseJoint(RAPIER.JointData.rope(Math.max(70 * s, dist) / 50, toM({ x: 0, y: 25 * s }), toM(lp)), this.main.body, p.body, true);
    this.rope.setContactsEnabled(false); this.main.body.setLinearDamping(3); this.tied = p; this.tiedAt = lp; sfx.squeak();
  }
  tick(dt: number) {
    const b = this.main.body, g = world.gravity.y;
    if (this.tied && (!this.tied.ent.alive || !this.rope?.isValid())) { this.tied = null; this.rope = null; }
    // lift: enough that three or four balloons carry a buddy
    const lift = this.tied ? (g > 0 ? 9 + g * 0.15 : 1.5) * G.S * G.S : b.mass() * 5;
    b.applyImpulse({ x: Math.sin(G.time * 1.3 + this.id) * 0.25 * dt, y: -lift * dt }, true);
    // loose balloons drift off the top and pop into confetti
    if (!b.isFixed() && !this.tied && pos(b).y < 26 * G.S) { const p = pos(b); confetti({ x: p.x, y: 20 }, 16); sfx.pop(); removeEnt(this, { quiet: true }); }
  }
  use() { const p = pos(this.main.body); confetti(p, 20); sfx.pop(); removeEnt(this, { quiet: true }); }
  hit() { sfx.squeak(); }
  drawRope(g: Graphics) {
    if (!this.tied || !this.rope?.isValid()) return;
    const s = G.S, a = toWorld(this.main.body, { x: 0, y: 25 * s }), b = toWorld(this.tied.body, this.tiedAt);
    g.moveTo(a.x, a.y).quadraticCurveTo((a.x + b.x) / 2 + 8, (a.y + b.y) / 2, b.x, b.y).stroke({ width: 6, color: 0x5a5466 });
  }
}
makers.balloon = (x, y, s) => register(new Balloon(x, y, s));

/* ---------------- water drops and bubbles ---------------- */
export class Drop extends Ent {
  life = 2;
  constructor(x: number, y: number, v: V) {
    super('drop'); this.layer = 4; this.group = -1;
    const s = G.S;
    addPart(this, { x, y, shape: { t: 'ball', r: 4 * s }, density: 2.5, restitution: 0.1, ccd: true, linDamp: 0.2 }, (g) => { g.circle(0, 0, 4.5 * s).fill({ color: 0x5cc4ff, alpha: 0.9 }).circle(-1.2 * s, -1.2 * s, 1.4 * s).fill(0xffffff); });
    this.main.body.setLinvel(toM(v), true);
  }
  tick(dt: number) { this.life -= dt; if (this.life <= 0) removeEnt(this, { quiet: true }); }
  hit(_p: Part, _f: number, other?: Part) {
    if (!other) return;
    if (other.ent instanceof Character) other.ent.splash();
    burst(pos(this.main.body), 2, 'drop', 0x5cc4ff, 2);
    this.life = Math.min(this.life, 0.05);
  }
  spec(): Spec { return { kind: 'none', x: 0, y: 0, angle: 0 }; }
}

export class Bubble extends Ent {
  life = 7; r: number; carry: Character | null = null;
  constructor(x: number, y: number, v: V) {
    super('bubble'); this.layer = 4;
    const s = G.S; this.r = rnd(10, 16) * s; const r = this.r;
    addPart(this, { x, y, shape: { t: 'ball', r }, density: 0.05, sensor: true, gravityScale: -0.08, linDamp: 1.2 }, (g) => {
      g.circle(0, 0, r).fill({ color: 0xcfefff, alpha: 0.25 }).stroke({ width: 3.5 * s, color: 0xffffff, alpha: 0.85 });
      g.arc(0, 0, r * 0.7, Math.PI * 1.1, Math.PI * 1.45).stroke({ width: 4 * s, color: 0xffffff, alpha: 0.9 });
    });
    this.main.body.setLinvel(toM(v), true);
  }
  tick(dt: number) {
    this.life -= dt;
    if (this.carry) {
      const c = this.carry; if (!c.alive || c.floatT <= 0 || c.popT > 0) { this.popIt(); return; }
      const p = pos(c.p.chest.body); this.main.body.setTranslation(toM(p), true);
      this.main.gfx.scale.set(70 / this.r * G.S);
      return;
    }
    if (this.life <= 0 || pos(this.main.body).y < 10) this.popIt();
  }
  touch(other: Part) {
    if (this.carry) return;
    if (other.ent instanceof Character && other.ent.floatT <= 0 && other.ent.popT <= 0) {
      this.carry = other.ent; other.ent.bubbleUp(); this.life = 5;
      this.main.body.setGravityScale(0, true);
    } else if (!(other.ent instanceof Bubble) && other.ent.kind !== 'ground') { this.popIt(); }
  }
  use() { this.popIt(); }
  popIt() { if (!this.alive) return; const p = pos(this.main.body); burst(p, 6, 'dot', 0xffffff, 3); sfx.pop(); if (this.carry) this.carry.floatT = 0; removeEnt(this, { quiet: true }); }
  spec(): Spec { return { kind: 'none', x: 0, y: 0, angle: 0 }; }
}

function room(n = 1) { return roomFor(n); }

/* ---------------- hold-and-use toys ---------------- */
interface ToyDef { shape: (s: number) => import('./physics').Shape; grip: (s: number) => V; density: number; draw: (g: Graphics, s: number) => void; use: (t: Toy, by?: Character) => void }

const TOYS: Record<string, ToyDef> = {
  squirter: { shape: (s) => ({ t: 'box', w: 46 * s, h: 18 * s, r: 7 * s }), grip: (s) => ({ x: -12 * s, y: 8 * s }), density: 0.6,
    // toy water blaster: round tank on top, chunky body, fat nozzle (not a pistol shape)
    draw: (g, s) => { g.roundRect(-16 * s, 3 * s, 11 * s, 14 * s, 5 * s).fill(0xffc21a).stroke({ width: 4 * s, color: 0xc78f00 }); g.roundRect(-24 * s, -8 * s, 44 * s, 16 * s, 8 * s).fill(0x3fa9ff).stroke({ width: 4.5 * s, color: 0x1f6fb8 }); g.roundRect(18 * s, -5 * s, 12 * s, 10 * s, 4 * s).fill(0xff8a3d).stroke({ width: 4 * s, color: 0xb35412 }); g.circle(-3 * s, -15 * s, 11 * s).fill(0xbff0ff).stroke({ width: 4.5 * s, color: 0x1f6fb8 }); g.rect(-11 * s, -14 * s, 16 * s, 7 * s).fill(0x3fa9ff); g.rect(-8 * s, -21 * s, 4 * s, 4 * s).fill(0xffffff); },
    use: (t) => { t.sprayT = 1.1; } },
  sword: { shape: (s) => ({ t: 'box', w: 96 * s, h: 13 * s, r: 6 * s }), grip: (s) => ({ x: -38 * s, y: 0 }), density: 0.25,
    draw: (g, s) => { g.roundRect(-28 * s, -6.5 * s, 76 * s, 13 * s, 6.5 * s).fill(0x2fd6b8).stroke({ width: 4 * s, color: 0x16907a }); g.roundRect(-48 * s, -5 * s, 22 * s, 10 * s, 4 * s).fill(0xff8a3d).stroke({ width: 3.5 * s, color: 0xb35412 }); g.roundRect(-30 * s, -11 * s, 6 * s, 22 * s, 3 * s).fill(0xffc21a); g.roundRect(-20 * s, -3 * s, 60 * s, 3 * s, 1.5 * s).fill({ color: 0xffffff, alpha: 0.5 }); },
    use: (t, by) => { if (by) by.swing(); else { t.main.body.applyTorqueImpulse(0.6, true); sfx.fwump(); } } },
  wand: { shape: (s) => ({ t: 'box', w: 62 * s, h: 8 * s, r: 4 * s }), grip: (s) => ({ x: -24 * s, y: 0 }), density: 0.4,
    draw: (g, s) => { g.roundRect(-31 * s, -4 * s, 46 * s, 8 * s, 4 * s).fill(0xff5d8f).stroke({ width: 3.5 * s, color: 0xb8325f }); g.circle(23 * s, 0, 10 * s).stroke({ width: 6.4 * s, color: 0xa56bff }); g.circle(23 * s, 0, 7 * s).fill({ color: 0xcfefff, alpha: 0.5 }); },
    use: (t) => { t.bubbleT = 1.2; } },
  maraca: { shape: (s) => ({ t: 'box', w: 40 * s, h: 18 * s, r: 9 * s }), grip: (s) => ({ x: -14 * s, y: 0 }), density: 0.4,
    draw: (g, s) => { g.rect(-20 * s, -3 * s, 16 * s, 6 * s).fill(0xc99a5f).stroke({ width: 3.5 * s, color: 0x6b4420 }); g.circle(8 * s, 0, 12 * s).fill(0xff8a3d).stroke({ width: 4 * s, color: 0xb35412 }); g.rect(4 * s, -6 * s, 4 * s, 4 * s).fill(0xffc21a).rect(10 * s, 2 * s, 4 * s, 4 * s).fill(0x6fdc3a); },
    use: (t, by) => { sfx.shake(); setTimeout(() => sfx.shake(), 110); setTimeout(() => sfx.shake(), 220); burst(toWorld(t.main.body, { x: 10 * G.S, y: -10 * G.S }), 3, 'star', pick(TOY), 2); if (by) { by.giggleT = 0.8; t.main.body.setAngvel(14, true); } } },
  horn: { shape: (s) => ({ t: 'poly', pts: [-20 * s, -5 * s, -20 * s, 5 * s, 20 * s, 14 * s, 20 * s, -14 * s] }), grip: (s) => ({ x: -16 * s, y: 0 }), density: 0.4,
    draw: (g, s) => { g.poly([-8 * s, -5 * s, -8 * s, 5 * s, 20 * s, 14 * s, 20 * s, -14 * s]).fill(0xffc21a).stroke({ width: 4 * s, color: 0xa87a00, join: 'round' }); g.circle(-15 * s, 0, 8 * s).fill(0xff4f4f).stroke({ width: 3.5 * s, color: 0xa8282e }); },
    use: (t) => { sfx.honk(); const tip = toWorld(t.main.body, { x: 24 * G.S, y: 0 }); burst(tip, 4, 'dot', 0xffffff, 3); for (const e of G.ents) if (e instanceof Character && e !== t.holder && Math.hypot(e.hipsPos.x - tip.x, e.hipsPos.y - tip.y) < 220 * G.S) e.surprise(); } },
  icecream: { shape: (s) => ({ t: 'poly', pts: [-18 * s, -12 * s, -18 * s, 12 * s, 20 * s, 0] }), grip: (s) => ({ x: 8 * s, y: 0 }), density: 0.3,
    draw: (g, s) => { g.poly([-6 * s, -9 * s, -6 * s, 9 * s, 20 * s, 0]).fill(0xe0a050).stroke({ width: 3.5 * s, color: 0x8a5d2c, join: 'round' }); g.circle(-10 * s, 0, 11 * s).fill(0xffb3c7).stroke({ width: 4 * s, color: 0xd96a8f }); g.rect(-16 * s, -5 * s, 3.5 * s, 3.5 * s).fill(0xff4f4f); },
    use: (t, by) => { if (by) { say(by, by.p.head, pick(['Yum!', 'Mmm!', 'Cold!', 'Brain freeze!'])); by.giggleT = 1; sfx.giggle(by.pitch); } else sfx.click(); burst(toWorld(t.main.body, { x: -10 * G.S, y: 0 }), 4, 'dot', 0xffb3c7, 2); } },
  // an umbrella: whoever holds it floats down gently
  umbrella: { shape: (s) => ({ t: 'box', w: 50 * s, h: 10 * s, r: 4 * s }), grip: (s) => ({ x: -20 * s, y: 0 }), density: 0.3,
    draw: (g, s) => { g.moveTo(-24 * s, 0).lineTo(22 * s, 0).stroke({ width: 4 * s, color: 0x2b2330 }); g.arc(-26 * s, 4 * s, 4 * s, 0, Math.PI).stroke({ width: 3.5 * s, color: 0x2b2330 }); g.moveTo(22 * s, -26 * s).arc(22 * s, 0, 26 * s, -Math.PI / 2, Math.PI / 2).lineTo(22 * s, -26 * s).fill(0x3fa9ff).stroke({ width: 4 * s, color: 0x1f6fb8 }); g.moveTo(22 * s, -26 * s).quadraticCurveTo(36 * s, 0, 22 * s, 26 * s).stroke({ width: 3.5 * s, color: 0x1f6fb8 }); },
    use: (t, by) => { t.open = !t.open; sfx.whoosh(); if (by) say(by, by.p.head, t.open ? 'Open!' : 'Shut!'); } },
  popper: { shape: (s) => ({ t: 'poly', pts: [-18 * s, -6 * s, -18 * s, 6 * s, 18 * s, 14 * s, 18 * s, -14 * s] }), grip: (s) => ({ x: -14 * s, y: 0 }), density: 0.5,
    draw: (g, s) => { g.poly([-18 * s, -6 * s, -18 * s, 6 * s, 18 * s, 14 * s, 18 * s, -14 * s]).fill(0xffc21a).stroke({ width: 4 * s, color: 0xc78f00, join: 'round' }); for (const [y, c] of [[-6, 0xff5d8f], [2, 0x3fa9ff], [9, 0x6fdc3a]] as const) g.moveTo(-10 * s, y * s * 0.4).lineTo(16 * s, y * s).stroke({ width: 4.8 * s, color: c }); },
    use: (t) => {
      const tip = toWorld(t.main.body, { x: 22 * G.S, y: 0 }); const a = t.main.body.rotation();
      burstCone(tip, a, 0.6, 40, 11);
      sfx.confetti();
      for (const e of G.ents) if (e instanceof Character && e !== t.holder) { const d = e.hipsPos; if (Math.hypot(d.x - tip.x, d.y - tip.y) < 260) { e.surprise(); e.giggleT = 1; } }
      t.main.body.applyImpulse({ x: -Math.cos(a) * 0.2, y: -Math.sin(a) * 0.2 }, true);
    } },
};
export class Toy extends Ent implements Holdable {
  holder: Character | null = null; holdJoint: RAPIER.ImpulseJoint | null = null; grip: V;
  sprayT = 0; bubbleT = 0; acc = 0; open = true; fetchable = true;
  constructor(kind: string, x: number, y: number, sp?: Spec) {
    super(kind); this.layer = 4;
    const d = TOYS[kind], s = G.S;
    this.grip = d.grip(s);
    addPart(this, { x, y, angle: sp?.angle ?? 0, shape: d.shape(s), density: d.density, friction: 0.8, restitution: kind === 'sword' ? 0.5 : 0.2 }, (g) => d.draw(g, s));
  }
  flip(f: number) { this.main.gfx.children[0].scale.y = f; }
  useItem(by?: Character) { TOYS[this.kind].use(this, by); }
  use() { this.useItem(this.holder ?? undefined); }
  tick(dt: number) {
    if (this.holder && !this.holder.alive) this.holder = null;
    const b = this.main.body;
    // an open umbrella: whoever holds it falls slowly, like a leaf
    if (this.kind === 'umbrella' && this.open) {
      const who = this.holder ? this.holder.parts : [this.main];
      for (const p of who) { const v = p.body.linvel(), max = 2.2; if (v.y > max) p.body.setLinvel({ x: v.x, y: v.y + (max - v.y) * 0.25 }, true); }
    }
    if (this.sprayT > 0) {
      this.sprayT -= dt; this.acc += dt;
      while (this.acc > 0.035) {
        this.acc -= 0.035; if (!room()) break;
        const a = b.rotation(), tip = toWorld(b, { x: 30 * G.S, y: 0 }), v = vel(b), sp = 820 + rnd(-60, 60);
        const ang = a + rnd(-0.07, 0.07);
        const d = register(new Drop(tip.x, tip.y, { x: v.x + Math.cos(ang) * sp, y: v.y + Math.sin(ang) * sp - 40 })); d.group = this.group || -1;
        if (!this.holder) b.applyImpulse({ x: -Math.cos(a) * 0.02, y: -Math.sin(a) * 0.02 }, true);
        sfx.spray();
      }
    }
    if (this.bubbleT > 0) {
      this.bubbleT -= dt; this.acc += dt;
      while (this.acc > 0.18) {
        this.acc -= 0.18; if (!room()) break;
        const a = b.rotation(), tip = toWorld(b, { x: 34 * G.S, y: 0 });
        register(new Bubble(tip.x + Math.cos(a) * 14, tip.y + Math.sin(a) * 14, { x: Math.cos(a) * rnd(80, 160), y: Math.sin(a) * 120 - rnd(40, 90) }));
      }
    }
  }
  hit(_p: Part, force: number, other?: Part) {
    if (this.kind === 'sword' && force > 30 && other && !(other.ent instanceof Character)) sfx.fwump();
  }
  cleanup() { this.holder?.drop(this); }
}
for (const k of Object.keys(TOYS)) makers[k] = (x, y, s) => register(new Toy(k, x, y, s));

/** things a toy-tool tap does when it lands on an existing thing */
export function giveTo(kind: string, target: Part, at: V): boolean {
  if (TOYS[kind] && target.ent instanceof Character) {
    const c = target.ent; const hand = c.freeHandNear(at); if (!hand) return false;
    const hp = c.handPos(hand); const t = makers[kind](hp.x, hp.y) as Toy;
        return c.grab(t, hand);
  }
  if (kind === 'balloon' && !target.body.isFixed() && target.ent.kind !== 'ground') {
    const top = target.ent instanceof Character ? pos(target.ent.p.head.body).y - 60 * G.S : at.y - 72 * G.S;
    const b = makers.balloon(at.x + (target.ent instanceof Character ? 40 * G.S : 0), Math.max(60, Math.min(top, at.y - 72 * G.S))) as Balloon; b.tie(target, at); return true;
  }
  return false;
}

export const TOY_KINDS = Object.keys(TOYS);
export { star, confetti };

/* ---------------- treasure chest: tap it for a surprise toy ---------------- */
export class Chest extends Ent {
  open = 0; lid: Graphics;
  constructor(x: number, y: number, sp?: Spec) {
    super('chest'); this.layer = 1;
    const s = G.S, w = 70 * s, h = 44 * s;
    addPart(this, { x, y, angle: sp?.angle ?? 0, shape: { t: 'box', w, h, r: 4 * s }, density: 2, friction: 0.9 }, (g) => {
      g.rect(-w / 2, -h / 2, w, h).fill(0xb0703a).stroke({ width: 4.5 * s, color: 0x5e3a1a });
      g.rect(-w / 2, -h / 2 + 10 * s, w, 6 * s).fill(0xffc21a).rect(-5 * s, -h / 2 + 6 * s, 10 * s, 14 * s).fill(0xffc21a).stroke({ width: 3.5 * s, color: 0xa87a00 });
      for (const x0 of [-w / 2 + 8 * s, w / 2 - 14 * s]) g.rect(x0, -h / 2, 6 * s, h).fill(0x8a5428);
    });
    this.lid = new Graphics(); this.main.gfx.addChild(this.lid);
  }
  draw() {
    const s = G.S, w = 70 * s, h = 44 * s, a = Math.min(1, this.open) * 1.1;
    this.lid.clear(); this.lid.position.set(-w / 2, -h / 2); this.lid.rotation = -a;
    this.lid.roundRect(0, -16 * s, w, 16 * s, 8 * s).fill(0xc98446).stroke({ width: 4.5 * s, color: 0x5e3a1a }).rect(w / 2 - 5 * s, -6 * s, 10 * s, 8 * s).fill(0xffc21a);
    if (this.open > 0) this.lid.circle(w / 2, 10 * s, 14 * s).fill({ color: 0xfff1a8, alpha: 0.5 * Math.min(1, this.open) });
  }
  tick(dt: number) { if (this.open > 0) this.open = Math.max(0, this.open - dt * 0.4); }
  use() {
    if (this.open > 0.6 || !roomFor(4)) return;
    this.open = 2.5;
    const p = pos(this.main.body);
    confetti({ x: p.x, y: p.y - 30 * G.S }, 30); sfx.sparkle();
    const kind = pick(['squirter', 'sword', 'wand', 'popper', 'ball', 'duck', 'balloon', 'cushion']);
    const t = makers[kind](p.x, p.y - 70 * G.S);
    t.main.body.setLinvel({ x: rnd(-2, 2), y: -7 }, true);
    say(this, this.main, pick(['Treasure!', 'Ooh!', 'Surprise!']));
  }
}
makers.chest = (x, y, s) => register(new Chest(x, y, s));
