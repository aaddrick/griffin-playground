// Machines for little inventors. Some things send a signal (battery, button, lever,
// timer) and some things do something when a signal reaches them (lamp, fan, motor
// wheel). The wire tool joins them; everything joined by wires shares one signal.
import { Graphics } from 'pixi.js';
import { RAPIER, world, pos, toM, toWorld, rot, V } from './physics';
import { G, Ent, Part, Spec, addPart, register, makers, burst, cords, shade, say } from './game';
import { Character } from './character';
import { sfx } from './sfx';
import { tutorial } from './tutorial';

const ink = 0x2b2330;

interface MDef { w: number; h: number; density: number; sig: 1 | 2; start?: boolean }
const DEFS: Record<string, MDef> = {
  battery: { w: 30, h: 50, density: 1.4, sig: 1, start: true },
  button: { w: 56, h: 24, density: 2, sig: 1 },
  lever: { w: 48, h: 22, density: 1.6, sig: 1 },
  timer: { w: 44, h: 44, density: 1.2, sig: 1, start: true },
  lamp: { w: 34, h: 46, density: 0.9, sig: 2 },
  fan: { w: 48, h: 48, density: 1.3, sig: 2 },
  bell: { w: 36, h: 36, density: 1, sig: 2 },
};
export const MACHINE_KINDS = Object.keys(DEFS);

export class Machine extends Ent {
  /** fan: which way it blows (1 right, -1 left, in its own frame) */
  face = 1; press = 0; pulse = 0; blip = 0; phase = 0; spin = 0; glow = 0; was = false;
  g: Graphics;
  constructor(kind: string, x: number, y: number, sp?: Spec) {
    super(kind);
    const d = DEFS[kind], s = G.S;
    this.layer = 2; this.sig = d.sig;
    this.on = (sp?.extra?.on as boolean) ?? !!d.start;
    this.face = (sp?.extra?.face as number) ?? 1;
    this.g = new Graphics();
    addPart(this, { x, y, angle: sp?.angle ?? 0, shape: { t: 'box', w: d.w * s, h: d.h * s, r: 4 * s }, density: d.density, friction: 0.9, restitution: 0.05 }, () => {});
    this.main.gfx.addChild(this.g);
    this.paint(0);
  }
  spec(): Spec { const b = super.spec(); b.extra = { on: this.on, face: this.face }; return b; }

  tick(dt: number) {
    if (this.kind === 'button') {
      // pressed while something sits on top (a buddy's foot, a ball, a block), or for a moment after a tap
      let down = false; const me = pos(this.main.body);
      world.contactPairsWith(this.main.col, (c2) => {
        const q = G.byCol.get(c2.handle); if (!q || q.ent === this || q.ent.kind === 'ground' || q.ent.kind === 'drop' || q.frozen) return; // a wall built beside it does not press it
        const up = rot({ x: 0, y: -1 }, this.main.body.rotation()), qp = pos(q.body);
        // on top, not leaning on its side (a tall lamp beside it used to hold it down)
        const dx = qp.x - me.x, dy = qp.y - me.y, above = dx * up.x + dy * up.y, side = Math.abs(dx * -up.y + dy * up.x);
        if (above > 4 * G.S && side < 34 * G.S) down = true;
      });
      this.pulse = Math.max(0, this.pulse - dt); this.blip = Math.max(0, this.blip - dt);
      // a tap while something already holds it down still rings: the signal blinks off for a moment
      this.on = (down || this.pulse > 0) && this.blip <= 0;
      this.press += ((this.on ? 1 : 0) - this.press) * 0.4;
      if (this.on && !this.was) sfx.click();
    }
    if (this.kind === 'timer') {
      if (this.on) { this.phase += dt; if (this.phase > 1.6) { this.phase = 0; sfx.tick(); } }
    }
    if (this.kind === 'fan') {
      this.spin += (this.powered ? 18 : 0) * dt + this.glow * 0;
      if (this.powered) this.blow(dt);
    }
    if (this.kind === 'bell') { this.glow = Math.max(0, this.glow - dt * 2); if (this.powered && !this.was) { this.glow = 1; sfx.ding(); tutorial.rang(); say(this, this.main, 'Ding dong!'); for (const e of G.ents) if (e instanceof Character && e.free() && Math.abs(e.hipsPos.x - pos(this.main.body).x) < 300 * G.S && Math.random() < 0.5) e.wave(); } }
    if (this.kind === 'lamp') this.glow += ((this.powered ? 1 : 0) - this.glow) * 0.25;
    if (this.sig === 2 && this.powered !== this.was && this.kind !== 'bell') { if (this.powered) sfx.on(); else sfx.off(); }
    this.was = this.sig === 1 ? this.on : this.powered;
  }

  /** the signal a source sends right now (a timer only blinks on for a moment) */
  out() { return this.kind === 'timer' ? this.on && this.phase < 0.5 : this.on; }

  /** push things in front of the fan, gently, a bit like wind */
  blow(dt: number) {
    const s = G.S, a = this.main.body.rotation(), reach = 280 * s;
    const dir = rot({ x: this.face, y: 0 }, a), c = toWorld(this.main.body, { x: this.face * (24 * s + reach / 2), y: 0 });
    const half = toM({ x: reach / 2, y: 34 * s });
    // collect first, push after: changing bodies inside the physics query callback does not stick
    const seen = new Set<Part>();
    world.intersectionsWithShape(toM(c), a, new RAPIER.Cuboid(half.x, half.y), (col) => {
      const q = G.byCol.get(col.handle); if (q && q.ent !== this && !q.body.isFixed()) seen.add(q);
      return true;
    });
    const me = pos(this.main.body);
    for (const q of seen) {
      const qp = pos(q.body), d = Math.max(0, (qp.x - me.x) * dir.x + (qp.y - me.y) * dir.y);
      const fall = Math.max(0.25, 1 - d / (reach + 30 * s));
      const v = q.body.linvel(), along = v.x * dir.x + v.y * dir.y;
      if (along > 9) continue; // already flying along fast enough
      const m = q.body.mass(), k = 46 * fall * dt;
      q.body.applyImpulse({ x: dir.x * m * k, y: dir.y * m * k - (dir.y < -0.5 ? 0 : m * 6 * fall * dt) }, true);
      if (q.ent instanceof Character && q.ent.giggleT < 0.2 && Math.random() < dt * 0.8) { q.ent.giggleT = 0.8; sfx.giggle(q.ent.pitch); }
    }
  }

  use() {
    const s = G.S, p = pos(this.main.body);
    if (this.kind === 'button') { if (this.on) this.blip = 0.12; this.pulse = 0.9; }
    else if (this.kind === 'lever' || this.kind === 'battery' || this.kind === 'timer') { this.on = !this.on; this.phase = 0; this.on ? sfx.on() : sfx.off(); }
    else if (this.kind === 'fan') { this.face = -this.face; sfx.click(); }
    else if (this.kind === 'lamp') { sfx.click(); }
    else if (this.kind === 'bell') { this.glow = 1; sfx.ding(); }
    burst({ x: p.x, y: p.y - 20 * s }, 4, 'star', 0xffc21a, 2);
  }

  draw(t: number) { this.paint(t); }

  paint(t: number) {
    const g = this.g, s = G.S, d = DEFS[this.kind], w = d.w * s, h = d.h * s; g.clear();
    const lw = 4 * s;
    switch (this.kind) {
      case 'battery': {
        g.roundRect(-w / 2, -h / 2 + 6 * s, w, h - 6 * s, 4 * s).fill(0x2fbf71).stroke({ width: lw, color: ink });
        g.rect(-w / 2 + lw / 2, -h / 2 + 6 * s + lw / 2, w - lw, 12 * s).fill(0xd8dde8);
        g.rect(-6 * s, -h / 2, 12 * s, 7 * s).fill(0xd8dde8).stroke({ width: 3.5 * s, color: ink });
        g.rect(-7 * s, 4 * s, 14 * s, 4 * s).fill(0xffffff).rect(-2 * s, -1 * s, 4 * s, 14 * s).fill(0xffffff);
        if (!this.on) g.rect(-w / 2, -h / 2 + 6 * s, w, h - 6 * s).fill({ color: 0x000000, alpha: 0.35 });
        break;
      }
      case 'button': {
        const pr = this.press * 7 * s;
        g.roundRect(-14 * s, -h / 2 - 8 * s + pr, 28 * s, 16 * s, 6 * s).fill(this.on ? 0xff8a8a : 0xff4f4f).stroke({ width: lw, color: ink });
        g.roundRect(-w / 2, -h / 2 + 4 * s, w, h - 4 * s, 4 * s).fill(0xb8c0d0).stroke({ width: lw, color: ink });
        g.rect(-w / 2 + 6 * s, h / 2 - 9 * s, w - 12 * s, 4 * s).fill(0x8a92a6);
        break;
      }
      case 'lever': {
        const ang = this.on ? 0.6 : -0.6, L = 34 * s, tx = Math.sin(ang) * L, ty = -Math.cos(ang) * L - h / 2 + 4 * s;
        g.moveTo(0, -h / 2 + 4 * s).lineTo(tx, ty).stroke({ width: 7 * s, color: ink }).moveTo(0, -h / 2 + 4 * s).lineTo(tx, ty).stroke({ width: 3.5 * s, color: 0xd8dde8 });
        g.circle(tx, ty, 8 * s).fill(this.on ? 0x6fdc3a : 0xff5d5d).stroke({ width: lw, color: ink });
        g.roundRect(-w / 2, -h / 2 + 2 * s, w, h - 2 * s, 5 * s).fill(0x9b5de5).stroke({ width: lw, color: ink });
        break;
      }
      case 'timer': {
        g.roundRect(-w / 2, -h / 2, w, h, 6 * s).fill(0xffc21a).stroke({ width: lw, color: ink });
        g.circle(0, 2 * s, 15 * s).fill(0xffffff).stroke({ width: 3.5 * s, color: ink });
        const a = (this.phase / 1.6) * Math.PI * 2 - Math.PI / 2;
        g.moveTo(0, 2 * s).lineTo(Math.cos(a) * 11 * s, 2 * s + Math.sin(a) * 11 * s).stroke({ width: 3.5 * s, color: ink });
        g.circle(0, -h / 2 - 2 * s, 5 * s).fill(this.out() ? 0xff4f4f : 0x8a92a6).stroke({ width: 3.5 * s, color: ink });
        if (!this.on) g.rect(-w / 2, -h / 2, w, h).fill({ color: 0x000000, alpha: 0.3 });
        break;
      }
      case 'lamp': {
        const lit = this.glow;
        if (lit > 0.05) g.circle(0, -6 * s, 30 * s).fill({ color: 0xfff3a0, alpha: 0.35 * lit }).circle(0, -6 * s, 22 * s).fill({ color: 0xfff3a0, alpha: 0.4 * lit });
        g.circle(0, -6 * s, 15 * s).fill(lit > 0.5 ? 0xfff07a : 0xe8eef8).stroke({ width: lw, color: ink });
        if (lit > 0.5) g.rect(-3 * s, -12 * s, 6 * s, 6 * s).fill(0xffffff);
        g.roundRect(-11 * s, 8 * s, 22 * s, 15 * s, 3 * s).fill(0x9aa3b8).stroke({ width: lw, color: ink });
        g.moveTo(-8 * s, 14 * s).lineTo(8 * s, 14 * s).stroke({ width: 3.5 * s, color: ink });
        break;
      }
      case 'bell': {
        const sw = Math.sin(t * 30) * this.glow * 0.35;
        g.rotation = sw;
        g.poly([-14 * s, 10 * s, -10 * s, -8 * s, 0, -15 * s, 10 * s, -8 * s, 14 * s, 10 * s]).fill(0xffc21a).stroke({ width: lw, color: ink, join: 'round' });
        g.rect(-17 * s, 9 * s, 34 * s, 6 * s).fill(0xe0a000).stroke({ width: 3.5 * s, color: ink });
        g.circle(0, 17 * s, 4 * s).fill(ink); g.rect(-6 * s, -6 * s, 4 * s, 10 * s).fill({ color: 0xffffff, alpha: 0.6 });
        break;
      }
      case 'fan': {
        g.roundRect(-w / 2, -h / 2, w, h, 8 * s).fill(0x3fa9ff).stroke({ width: lw, color: ink });
        g.circle(0, 0, 17 * s).fill(0xd8f0ff).stroke({ width: 3.5 * s, color: ink });
        for (let i = 0; i < 3; i++) { const a = this.spin + (i * Math.PI * 2) / 3; g.moveTo(0, 0).lineTo(Math.cos(a) * 14 * s, Math.sin(a) * 14 * s); }
        g.stroke({ width: 6 * s, color: 0x1f6fb8 });
        g.circle(0, 0, 4 * s).fill(ink);
        // an arrow shows which way the wind goes
        const f = this.face;
        g.poly([f * (w / 2 + 2 * s), -7 * s, f * (w / 2 + 12 * s), 0, f * (w / 2 + 2 * s), 7 * s]).fill(0xffffff).stroke({ width: 3.5 * s, color: ink, join: 'round' });
        if (this.powered) for (let i = 0; i < 3; i++) { const x = f * (w / 2 + 24 * s + ((t * 160 * s + i * 60 * s) % (180 * s))); const y = (i - 1) * 14 * s; g.moveTo(x, y).lineTo(x + f * 22 * s, y).stroke({ width: 3.5 * s, color: 0xffffff, alpha: 0.7 }); }
        break;
      }
    }
  }
}
for (const k of MACHINE_KINDS) makers[k] = (x, y, sp) => register(new Machine(k, x, y, sp));

/** share signals along wires: anything joined (directly or through others) to a source that is on gets power */
export function stepSignals() {
  const adj = new Map<Ent, Ent[]>();
  const link = (a: Ent, b: Ent) => { if (!adj.has(a)) adj.set(a, []); adj.get(a)!.push(b); };
  for (const c of cords) if (c.t === 'wire') { link(c.a.ent, c.b.ent); link(c.b.ent, c.a.ent); }
  const seen = new Set<Ent>();
  for (const e of G.ents) e.powered = false;
  for (const start of adj.keys()) {
    if (seen.has(start)) continue;
    const group: Ent[] = [], stack = [start]; seen.add(start);
    while (stack.length) { const e = stack.pop()!; group.push(e); for (const n of adj.get(e) ?? []) if (!seen.has(n)) { seen.add(n); stack.push(n); } }
    const live = group.some((e) => e.sig === 1 && (e instanceof Machine ? e.out() : e.on));
    if (live) for (const e of group) e.powered = true;
  }
}
/** is this thing joined to anything by a wire */
export const wired = (e: Ent) => cords.some((c) => c.t === 'wire' && (c.a.ent === e || c.b.ent === e));

/** draw wires (with little sparks when power flows), ropes and springs */
export function drawCords(g: Graphics, t: number) {
  const s = G.S;
  for (const c of cords) {
    if (!c.a.body.isValid() || !c.b.body.isValid()) continue;
    const a = toWorld(c.a.body, c.la), b = toWorld(c.b.body, c.lb), d = Math.hypot(b.x - a.x, b.y - a.y);
    if (c.t === 'spring') {
      const n = 9, nx = (b.x - a.x) / (d || 1), ny = (b.y - a.y) / (d || 1), px = -ny, py = nx, amp = 9 * s;
      const pts: number[] = [a.x, a.y];
      for (let i = 1; i < n * 2; i++) { const f = i / (n * 2), side = i % 2 ? 1 : -1; pts.push(a.x + nx * d * f + px * amp * side, a.y + ny * d * f + py * amp * side); }
      pts.push(b.x, b.y);
      g.poly(pts, false).stroke({ width: 7 * s, color: ink, join: 'round' }).poly(pts, false).stroke({ width: 3.5 * s, color: 0xd8dde8, join: 'round' });
    } else {
      const sag = c.t === 'wire' ? Math.min(60 * s, d * 0.18) : Math.max(0, c.len - d) * 0.5;
      const m: V = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + sag };
      const col = c.t === 'wire' ? (c.a.ent.powered ? 0xffc21a : 0xff5d8f) : 0xc99a5f;
      g.moveTo(a.x, a.y).quadraticCurveTo(m.x, m.y, b.x, b.y).stroke({ width: 7 * s, color: c.t === 'wire' ? ink : 0x6b4420 });
      g.moveTo(a.x, a.y).quadraticCurveTo(m.x, m.y, b.x, b.y).stroke({ width: 3.5 * s, color: col });
      if (c.t === 'wire' && c.a.ent.powered) for (let i = 0; i < 3; i++) {
        const f = ((t * 0.9 + i / 3) % 1), x = (1 - f) * (1 - f) * a.x + 2 * (1 - f) * f * m.x + f * f * b.x, y = (1 - f) * (1 - f) * a.y + 2 * (1 - f) * f * m.y + f * f * b.y;
        g.rect(x - 3 * s, y - 3 * s, 6 * s, 6 * s).fill(0xffffff);
      }
      for (const p of [a, b]) g.circle(p.x, p.y, 4.5 * s).fill(c.t === 'wire' ? shade(col, -40) : 0x6b4420);
    }
    // an end tied to the sky gets a little peg, so it is clear what holds it
    for (const [q, p] of [[c.a, a], [c.b, b]] as const) if (q.ent.kind === 'ground') g.circle(p.x, p.y, 7 * s).fill(0xff4f6d).stroke({ width: 3.5 * s, color: 0xc43c2e });
  }
}
