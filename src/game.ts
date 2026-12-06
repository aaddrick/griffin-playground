// Shared game state: entities, their physics parts and drawings, glue joints,
// particles, speech bubbles and undo.
import { Application, Container, Graphics, Text } from 'pixi.js';
import { RAPIER, world, makeBody, BodyOpts, pos, toM, toLocal, toWorld, V, PPM } from './physics';
import { sfx } from './sfx';

export interface Part {
  body: RAPIER.RigidBody; col: RAPIER.Collider; ent: Ent; gfx: Container; role: string;
  w: number; h: number; r: number; squash: number; pinned: boolean;
  /** local bounds (unrotated), for snapping and build touches */
  box?: { l: number; r: number; t: number; b: number };
  /** a building piece held in place while you build (like pinning to the background) */
  frozen?: boolean;
}
export interface Spec { kind: string; x: number; y: number; angle: number; extra?: Record<string, unknown> }

export class Ent {
  static nextId = 1;
  id = Ent.nextId++;
  parts: Part[] = [];
  alive = true;
  /** parts of the same non-zero group never collide (a buddy's own limbs, a held toy) */
  group = 0;
  layer = 2;
  /** machines: 1 sends a signal (on), 2 does something when a signal reaches it (powered) */
  sig: 0 | 1 | 2 = 0; on = false; powered = false;
  constructor(public kind: string) {}
  get main(): Part { return this.parts[0]; }
  tick(_dt: number): void {}
  draw(_t: number): void {}
  /** quick tap with the hand tool */
  use(_p?: V): void {}
  /** a hard contact on one of our parts (force in newtons) */
  hit(_part: Part, _force: number, _other?: Part): void {}
  spec(): Spec { const p = pos(this.main.body); return { kind: this.kind, x: p.x, y: p.y, angle: this.main.body.rotation() }; }
  /** called just before removal */
  cleanup(): void {}
}

export const makers: Record<string, (x: number, y: number, s?: Spec) => Ent> = {};

export const G = {
  app: null as unknown as Application,
  layers: [] as Container[],
  ui: null as unknown as Container,
  PX: 3,
  fxG: null as unknown as Graphics,
  overlay: null as unknown as Graphics,
  ents: [] as Ent[],
  byCol: new Map<number, Part>(),
  W: 800, H: 600, FLOOR: 64, S: 1,
  /** world width (the park is wider than the screen) and the camera's left edge, in px */
  WW: 2400, camX: 0, camGoal: NaN as number, follow: null as Ent | null,
  ground: null as unknown as Part,
  walls: [] as RAPIER.RigidBody[],
  pointer: { x: -1, y: -1, active: false },
  paused: false, slow: false, gravMode: 0,
  /** day and night: night is the goal, dark eases toward it */
  night: false, dark: 0,
  time: 0,
  undo: [] as Batch[],
  maxBodies: 420,
  /** drops of liquid in the park (they have their own cap, see liquid.ts) */
  liquidN: 0,
  onEntRemoved: (_e: Ent) => {},
  onUndoChange: () => {},
  onRestoreLiquid: (_l: unknown) => {},
};
export const MAX_BODIES = 420;

export function addPart(ent: Ent, o: BodyOpts, draw: (g: Graphics) => void, role = 'main'): Part {
  const { body, col } = makeBody(o);
  const gfx = new Container();
  const g = new Graphics(); draw(g); gfx.addChild(g);
  G.layers[ent.layer].addChild(gfx);
  const s = o.shape;
  const w = s.t === 'box' ? s.w : s.t === 'ball' ? s.r * 2 : s.t === 'capsule' ? s.r * 2 : 40;
  const h = s.t === 'box' ? s.h : s.t === 'ball' ? s.r * 2 : s.t === 'capsule' ? s.len + s.r * 2 : 40;
  let box = { l: -w / 2, r: w / 2, t: -h / 2, b: h / 2 };
  if (s.t === 'poly') { const xs = s.pts.filter((_, i) => i % 2 === 0), ys = s.pts.filter((_, i) => i % 2 === 1); box = { l: Math.min(...xs), r: Math.max(...xs), t: Math.min(...ys), b: Math.max(...ys) }; }
  const part: Part = { body, col, ent, gfx, role, w: s.t === 'poly' ? box.r - box.l : w, h: s.t === 'poly' ? box.b - box.t : h, r: Math.max(w, h) / 2, squash: 0, pinned: !!o.fixed && ent.kind !== 'ground' && ent.kind !== 'pad', box };
  ent.parts.push(part);
  G.byCol.set(col.handle, part);
  return part;
}

export function register<T extends Ent>(e: T): T { G.ents.push(e); return e; }

export function bodyCount() { return world.bodies.len(); }
export const roomFor = (n: number) => bodyCount() - G.liquidN + n <= G.maxBodies;

export function removeEnt(e: Ent, opts: { undoable?: boolean; quiet?: boolean } = {}) {
  if (!e.alive) return;
  if (opts.undoable) pushUndo(snapshot([e]));
  G.onEntRemoved(e);
  e.cleanup();
  e.alive = false;
  for (const p of e.parts) {
    if (!opts.quiet) confetti(pos(p.body), 8);
    G.byCol.delete(p.col.handle);
    if (p.body.isValid()) world.removeRigidBody(p.body);
    p.gfx.destroy({ children: true });
  }
  glues.splice(0, glues.length, ...glues.filter((gl) => gl.a.ent.alive && gl.b.ent.alive));
  cords.splice(0, cords.length, ...cords.filter((c) => c.a.ent.alive && c.b.ent.alive));
  const i = G.ents.indexOf(e); if (i >= 0) G.ents.splice(i, 1);
  if (!opts.quiet) sfx.pop();
}

/* ---------------- undo: things plus the links between them ---------------- */
type Ref = [number, string];
type Link =
  | { t: 'glue'; a: Ref; b: Ref | null; at: V; kind?: Glue['kind'] }
  | { t: 'cord'; kind: Cord['t']; a: Ref; b: Ref | null; la: V; lb: V; len: number }
  | { t: 'pin'; p: Ref; frozen: boolean }
  | { t: 'hold'; c: number; hand: number; item: number }
  | { t: 'tie'; balloon: number; target: Ref; local: V };
export interface Batch { specs: (Spec & { oid: number })[]; links: Link[]; liquid?: number[][] }

const ref = (p: Part): Ref => [p.ent.id, p.role];
/** remember a set of things and how they are glued, pinned, held and tied */
export function snapshot(ents: Ent[]): Batch {
  const ids = new Set(ents.map((e) => e.id)), inSet = (p: Part) => ids.has(p.ent.id);
  const specs = ents.map((e) => ({ ...e.spec(), oid: e.id }));
  const links: Link[] = [];
  for (const gl of glues) {
    // keep glue to anything: inside the batch, the ground, or things that stay in the park
    if (inSet(gl.a) || inSet(gl.b)) {
      const [x, y] = inSet(gl.a) ? [gl.a, gl.b] : [gl.b, gl.a];
      links.push({ t: 'glue', a: ref(x), b: y.ent.kind === 'ground' ? null : ref(y), at: toWorld(gl.a.body, gl.la), kind: gl.kind === 'hinge' && gl.free ? 'hinge' : undefined });
    }
  }
  for (const c of cords) {
    if (!inSet(c.a) && !inSet(c.b)) continue;
    const [x, y, lx, ly] = inSet(c.a) ? [c.a, c.b, c.la, c.lb] : [c.b, c.a, c.lb, c.la];
    links.push({ t: 'cord', kind: c.t, a: ref(x), b: y.ent.kind === 'ground' ? null : ref(y), la: lx, lb: ly, len: c.len });
  }
  for (const e of ents) {
    for (const p of e.parts) if (p.pinned || p.frozen) links.push({ t: 'pin', p: ref(p), frozen: !!p.frozen });
    const c = e as Ent & { hands?: { item: Ent | null }[] };
    c.hands?.forEach((h, i) => { if (h.item && ids.has(h.item.id)) links.push({ t: 'hold', c: e.id, hand: i, item: h.item.id }); });
    const b = e as Ent & { tied?: Part | null; tiedAt?: V };
    if (b.tied && inSet(b.tied) && b.tiedAt) links.push({ t: 'tie', balloon: e.id, target: ref(b.tied), local: b.tiedAt });
  }
  return { specs, links };
}
export function restore(batch: Batch) {
  if (batch.liquid) G.onRestoreLiquid(batch.liquid);
  const made = new Map<number, Ent>();
  // a saved park can never hold more than the body cap (a hand-made save once crashed the physics)
  for (const s of batch.specs) { const m = makers[s.kind]; if (m && roomFor(16)) { made.set(s.oid, m(s.x, s.y, s)); confetti({ x: s.x, y: s.y }, 6); } }
  const part = (r: Ref) => (made.get(r[0]) ?? G.ents.find((e) => e.id === r[0] && e.alive))?.parts.find((p) => p.role === r[1]);
  for (const l of batch.links) {
    if (l.t === 'pin') { const p = part(l.p); if (p) { p.body.setBodyType(RAPIER.RigidBodyType.Fixed, true); if (l.frozen) p.frozen = true; else p.pinned = true; } }
  }
  for (const l of batch.links) {
    if (l.t === 'glue') { const a = part(l.a), b = l.b ? part(l.b) : G.ground; if (a && b) glueParts(a, b, l.at, l.kind); }
    if (l.t === 'cord') { const a = part(l.a), b = l.b ? part(l.b) : G.ground; if (a && b && a !== b) addCord(l.kind, a, b, toWorld(a.body, l.la), toWorld(b.body, l.lb), l.len); }
    if (l.t === 'hold') { const c = made.get(l.c) as Ent & { grab?: (i: Ent, h: unknown) => boolean; hands?: unknown[] }, it = made.get(l.item); if (c?.grab && it && c.hands) c.grab(it, c.hands[l.hand]); }
    if (l.t === 'tie') { const b = made.get(l.balloon) as Ent & { tie?: (p: Part, at: V) => void }, p = part(l.target); if (b?.tie && p) b.tie(p, toWorld(p.body, l.local)); }
  }
}
export function pushUndo(b: Batch) {
  if (!b.specs.length && !b.liquid?.length) return;
  G.undo.push(b); if (G.undo.length > 20) G.undo.shift();
  G.onUndoChange();
}
export function doUndo() {
  const b = G.undo.pop(); G.onUndoChange();
  if (!b) return false;
  restore(b);
  sfx.sparkle();
  return true;
}

/* ---------------- glue ---------------- */
export interface Glue { j: RAPIER.ImpulseJoint; a: Part; b: Part; la: V; kind: 'fixed' | 'hinge' | 'axle'; free?: boolean }
export const glues: Glue[] = [];

/** Join two parts where they are now. Wheels get an axle, doors get a hinge, the rest a weld. */
export function glueParts(a: Part, b: Part, at?: V, force?: Glue['kind']): Glue {
  const pa = pos(a.body), pb = pos(b.body);
  let kind: Glue['kind'] = 'fixed';
  let p: V = at ?? { x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2 };
  const wheel = (x: Part) => x.ent.kind === 'wheel' || x.ent.kind === 'motor';
  const free = force === 'hinge';
  if (free) kind = 'hinge';
  else if (wheel(a) || wheel(b)) { kind = 'axle'; const w = wheel(a) ? a : b; p = pos(w.body); }
  else if (a.ent.kind === 'door' || b.ent.kind === 'door') {
    kind = 'hinge'; const d = a.ent.kind === 'door' ? a : b, o = d === a ? b : a;
    const top = toWorld(d.body, { x: 0, y: -d.h / 2 + 6 }), bot = toWorld(d.body, { x: 0, y: d.h / 2 - 6 }), oc = pos(o.body);
    p = Math.hypot(top.x - oc.x, top.y - oc.y) < Math.hypot(bot.x - oc.x, bot.y - oc.y) ? top : bot;
  }
  const la = toLocal(a.body, p), lb = toLocal(b.body, p);
  let data: RAPIER.JointData;
  if (kind === 'fixed') data = RAPIER.JointData.fixed(toM(la), -a.body.rotation(), toM(lb), -b.body.rotation());
  else data = RAPIER.JointData.revolute(toM(la), toM(lb));
  const j = world.createImpulseJoint(data, a.body, b.body, true);
  j.setContactsEnabled(false);
  if (kind === 'hinge' && !free) (j as RAPIER.RevoluteImpulseJoint).setLimits(-1.7, 1.7);
  const gl: Glue = { j, a, b, la, kind, free };
  glues.push(gl);
  for (const x of [a.ent, b.ent]) (x as Ent & { onGlued?: (g: Glue) => void }).onGlued?.(gl);
  return gl;
}
export function unglue(gl: Glue) {
  if (gl.j.isValid()) world.removeImpulseJoint(gl.j, true);
  const i = glues.indexOf(gl); if (i >= 0) glues.splice(i, 1);
}
/* ---------------- cords: wires (signals only), ropes and springs ---------------- */
export interface Cord { t: 'wire' | 'rope' | 'spring'; a: Part; b: Part; la: V; lb: V; len: number; j: RAPIER.ImpulseJoint | null }
export const cords: Cord[] = [];
/** join two things at two points (world px). A rope stops them going further apart; a spring pulls them back. */
export function addCord(t: Cord['t'], a: Part, b: Part, pa: V, pb: V, len?: number): Cord {
  const la = toLocal(a.body, pa), lb = toLocal(b.body, pb);
  const L = Math.max(20 * G.S, len ?? Math.hypot(pa.x - pb.x, pa.y - pb.y));
  let j: RAPIER.ImpulseJoint | null = null;
  if (t === 'rope') j = world.createImpulseJoint(RAPIER.JointData.rope(L / PPM, toM(la), toM(lb)), a.body, b.body, true);
  if (t === 'spring') {
    // stiffness scaled by the lighter end, so a spring feels the same on a ball or a buddy
    const m = Math.max(0.3, Math.min(a.body.isFixed() ? Infinity : a.body.mass(), b.body.isFixed() ? Infinity : b.body.mass()));
    j = world.createImpulseJoint(RAPIER.JointData.spring(L / PPM, 60 * m, 3 * m, toM(la), toM(lb)), a.body, b.body, true);
  }
  const c: Cord = { t, a, b, la, lb, len: L, j };
  cords.push(c);
  return c;
}
export function removeCord(c: Cord) {
  if (c.j && c.j.isValid()) world.removeImpulseJoint(c.j, true);
  const i = cords.indexOf(c); if (i >= 0) cords.splice(i, 1);
}
export function gluesOf(p: Part) { return glues.filter((g) => g.a === p || g.b === p); }

/** Parts currently touching p (or within a few px). */
export function touching(p: Part): Part[] {
  const out = new Set<Part>();
  world.contactPairsWith(p.col, (c2) => {
    const q = G.byCol.get(c2.handle); if (!q || q === p) return;
    let n = 0; world.contactPair(p.col, c2, (m) => { for (let i = 0; i < m.numContacts(); i++) if (m.contactDist(i) < 6 / PPM) n++; });
    if (n > 0) out.add(q);
  });
  return [...out];
}

/* ---------------- particles and speech ---------------- */
interface Fx { x: number; y: number; vx: number; vy: number; life: number; col: number; r: number; shape: 'dot' | 'star' | 'rect' | 'drop'; spin: number; g: number }
const fx: Fx[] = [];
const COLS = [0xff5d8f, 0x3fa9ff, 0xffc21a, 0x6fdc3a, 0xa56bff, 0xff8a3d, 0x2fd6b8];
export const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export function burst(p: V, n: number, shape: Fx['shape'], col?: number, speed = 4) {
  if (reduced) n = Math.ceil(n / 3);
  for (let i = 0; i < n && fx.length < 600; i++) {
    const a = rnd(0, Math.PI * 2), v = rnd(speed * 0.35, speed);
    fx.push({ x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1.5, life: 1, col: col ?? COLS[(Math.random() * COLS.length) | 0], r: rnd(3, 6), shape, spin: rnd(0, 6), g: 0.14 });
  }
}
export function burstCone(p: V, ang: number, spread: number, n: number, speed: number) {
  if (reduced) n = Math.ceil(n / 3);
  for (let i = 0; i < n && fx.length < 600; i++) {
    const a = ang + rnd(-spread, spread), v = rnd(speed * 0.4, speed);
    fx.push({ x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1.2, col: COLS[(Math.random() * COLS.length) | 0], r: rnd(3, 6), shape: 'rect', spin: rnd(0, 6), g: 0.12 });
  }
}
export const confetti = (p: V, n = 24) => burst(p, n, 'rect', undefined, 6);
export function dust(p: V, n = 6) { for (let i = 0; i < n; i++) fx.push({ x: p.x + rnd(-10, 10), y: p.y, vx: rnd(-1.5, 1.5), vy: rnd(-1.2, -0.3), life: 0.8, col: 0xe8dcc0, r: rnd(4, 8), shape: 'dot', spin: 0, g: -0.01 }); }
export function drip(p: V) { fx.push({ x: p.x + rnd(-6, 6), y: p.y, vx: 0, vy: 0.5, life: 0.7, col: 0x6cc8ff, r: 3, shape: 'drop', spin: 0, g: 0.2 }); }

export function star(g: Graphics, x: number, y: number, r: number, col: number, a = 0) {
  const pts: number[] = [];
  for (let i = 0; i < 10; i++) { const ang = a + (i * Math.PI) / 5 - Math.PI / 2, rr = i % 2 ? r * 0.45 : r; pts.push(x + Math.cos(ang) * rr, y + Math.sin(ang) * rr); }
  g.poly(pts).fill(col);
}

export function drawFx() {
  const g = G.fxG; g.clear();
  for (let i = fx.length - 1; i >= 0; i--) {
    const p = fx[i];
    p.x += p.vx; p.y += p.vy; p.vy += p.g; p.vx *= 0.99; p.life -= 0.022; p.spin += 0.2;
    if (p.life <= 0) { fx.splice(i, 1); continue; }
    const al = Math.min(1, p.life * 1.5);
    if (p.shape === 'star') { star(g, p.x, p.y, p.r * 1.4, p.col, p.spin); g.alpha = 1; }
    else if (p.shape === 'rect') g.rect(p.x - p.r / 2, p.y - p.r * Math.abs(Math.cos(p.spin)) / 2, p.r, p.r * Math.abs(Math.cos(p.spin)) + 1).fill({ color: p.col, alpha: al });
    else if (p.shape === 'drop') g.ellipse(p.x, p.y, p.r * 0.8, p.r * 1.2).fill({ color: p.col, alpha: al });
    else g.circle(p.x, p.y, p.r * (0.5 + p.life / 2)).fill({ color: p.col, alpha: al * 0.8 });
  }
}

interface Bubble { t: Text; bg: Graphics; c: Container; ent: Ent; part: Part; life: number }
const bubbles: Bubble[] = [];
export function say(ent: Ent, part: Part, text: string) {
  for (const b of bubbles) if (b.ent === ent) b.life = 0;
  const c = new Container(), bg = new Graphics();
  const t = new Text({ text, style: { fontFamily: 'ui-rounded, "Arial Rounded MT Bold", "Trebuchet MS", system-ui, sans-serif', fontWeight: '800', fontSize: 18, fill: 0x1f2a44 } });
  t.anchor.set(0.5);
  const w = t.width + 22;
  bg.rect(-w / 2 - 3, -19, w + 6, 38).fill(0x1f2a44).rect(-w / 2, -16, w, 32).fill(0xffffff).rect(-6, 16, 12, 6).fill(0x1f2a44).rect(-3, 16, 6, 3).fill(0xffffff).rect(-3, 22, 6, 4).fill(0x1f2a44);
  c.addChild(bg, t); G.ui.addChild(c);
  bubbles.push({ t, bg, c, ent, part, life: 100 });
}
export function drawBubbles() {
  for (let i = bubbles.length - 1; i >= 0; i--) {
    const b = bubbles[i];
    if (--b.life <= 0 || !b.ent.alive) { b.c.destroy({ children: true }); bubbles.splice(i, 1); continue; }
    const p = pos(b.part.body);
    // a speaker outside the view keeps quiet on screen (a bubble pinned to the edge points at nothing)
    b.c.visible = p.x > G.camX - 10 && p.x < G.camX + G.W + 10;
    b.c.position.set(Math.max(G.camX + 60, Math.min(G.camX + G.W - 60, p.x)), Math.max(26, p.y - b.part.r - 40));
    b.c.alpha = Math.min(1, b.life / 15);
  }
}

/** sync each part's drawing with its body, with squash and stretch */
export function syncGfx() {
  for (const e of G.ents) for (const p of e.parts) {
    const t = p.body.translation();
    p.gfx.position.set(t.x * PPM, t.y * PPM);
    p.gfx.rotation = p.body.rotation();
    if (p.squash > 0.01) { const s = reduced ? 0 : p.squash * 0.22; p.gfx.scale.set(1 + s, 1 - s); p.squash *= 0.82; }
    else if (p.gfx.scale.x !== 1) p.gfx.scale.set(1, 1);
  }
}

export function shade(c: number, amt: number) {
  const r = Math.max(0, Math.min(255, (c >> 16) + amt)), g = Math.max(0, Math.min(255, ((c >> 8) & 255) + amt)), b = Math.max(0, Math.min(255, (c & 255) + amt));
  return (r << 16) | (g << 8) | b;
}
