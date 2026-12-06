// Buddies: ragdolls built from 13 jointed parts (head, chest, hips, upper and
// lower arms, thighs, shins, feet). Joint motors act as soft muscles that keep
// a pose; a balance helper lets them stand and get back up. Reactions are all
// silly and reversible: dizzy, wet, sleepy, giggle, squash, pop-and-reform.
import { Graphics } from 'pixi.js';
import { RAPIER, world, pos, vel, toM, toWorld, wrapAngle, V } from './physics';
import { G, Ent, Part, Spec, addPart, register, makers, say, burst, confetti, dust, drip, star, shade, reduced } from './game';
import { sfx } from './sfx';

export const BUDDY_COLORS = [0xff5d8f, 0x3fa9ff, 0x8a5cff, 0x22c3a6, 0xff7a2f, 0x5fcf3a, 0xffcf2a, 0xff6fd8];
export const HAT_TOOLS: Record<string, string> = { hatTop: 'tophat', hatCrown: 'crown', hatBeanie: 'beanie', hatFlower: 'flower', hatProp: 'propeller', hatBow: 'bow', hatOff: 'none' };
const ACCS = ['tuft', 'bow', 'antenna', 'cap', 'leaf', 'tophat', 'crown', 'beanie', 'flower', 'propeller', 'none'] as const;
/** four buddy shapes on the same 13-piece rig */
export const BUDDY_TYPES = ['buddy', 'bean', 'stretch', 'robot'] as const;
export type BuddyType = typeof BUDDY_TYPES[number];
const SHAPES: Record<BuddyType, { kl: number; ka: number; ch: number; cw: number; hw: number; hr: number; box?: boolean }> = {
  buddy: { kl: 1, ka: 1, ch: 34, cw: 36, hw: 30, hr: 31 },
  bean: { kl: 0.72, ka: 0.8, ch: 32, cw: 44, hw: 36, hr: 33 },
  stretch: { kl: 1.35, ka: 1.3, ch: 40, cw: 32, hw: 26, hr: 28 },
  robot: { kl: 1, ka: 1.05, ch: 36, cw: 40, hw: 32, hr: 30, box: true },
};
const ROBOT_COLORS = [0x9aa3b8, 0x7fc8d8, 0xb8a6e0, 0xe0b25a];
const SAY_HI = ['Hi!', 'Hello!', 'Wheee!', 'Again!', 'Hee hee!'];
const SAY_OOF = ['Oof!', 'Boing!', 'Oopsie!', 'Bonk!', 'Wobble!'];
const SAY_POP = ['Ta-da!', "I'm back!", 'Again!', 'Hee hee!'];
const SAY_WET = ['Splash!', 'Brrr!', 'So wet!', 'Hee hee!'];

type Mood = 'happy' | 'held' | 'whee' | 'dizzy' | 'wet' | 'sleepy' | 'giggle' | 'surprised' | 'proud' | 'squashed';

interface JointDef { name: string; a: string; b: string; at: [number, number]; lim: [number, number]; k: number }
interface PartDef { role: string; x: number; y: number; shape: 'box' | 'ball' | 'capsule'; w?: number; h?: number; r: number; len?: number; density: number }

export interface Holdable extends Ent { holder: Character | null; grip: V; holdJoint: RAPIER.ImpulseJoint | null; useItem(by?: Character): void; flip(f: number): void }

export interface Hand { part: Part; shoulder: RAPIER.RevoluteImpulseJoint; item: Holdable | null }

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
export let KMUL = 12, DAMP = 0.7;
export function tuneMuscles(k: number, d: number) { KMUL = k; DAMP = d; }
const pick = <T,>(a: readonly T[]) => a[(Math.random() * a.length) | 0];
/** tubs a buddy should not wander into on its own (set by zones.ts to avoid an import cycle) */
export const noWalk: { x0: number; x1: number }[] = [];
const safeX = (x: number) => x > 40 && x < G.WW - 40 && !noWalk.some((z) => x > z.x0 - 50 && x < z.x1 + 50);

export class Character extends Ent {
  color: number; acc: string; facing: 1 | -1; pitch: number; type: BuddyType; g0 = 65;
  p: Record<string, Part> = {};
  joints: Record<string, RAPIER.RevoluteImpulseJoint> = {};
  defs: { parts: PartDef[]; joints: JointDef[] };
  hands: Hand[] = [];
  held = 0;
  /** sooty from the lava pit: grey tint and smoke puffs, washed off by water */
  soot = 0; sootShown = false;
  /** the car this buddy sits in, if any */
  riding: { unseat(c: Character): void } | null = null;
  dizzy = 0; wet = 0; giggleT = 0; surpriseT = 0; squashT = 0; idle = 0; popT = 0; floatT = 0; swingT = 0;
  /** the brain: what the buddy is up to on its own */
  act: 'idle' | 'walk' | 'sit' | 'nap' | 'wave' = 'idle'; actT = 0; brainT = rnd(0.8, 2); walkTo = 0; stuckT = 0; stepPh = 0;
  wantToy: Holdable | null = null; waveT = 0; walkDir = 0; waveSide: 'L' | 'R' = 'R';
  size = 1;
  stars = 0; blink = rnd(2, 5); muscle = 1; s: number; fallenT = 0;
  prevSpeed = new Map<Part, number>();
  say2(a: string[]) { if (Math.random() < 0.3) say(this, this.p.head, pick(a)); }
  face!: Graphics;

  constructor(x: number, y: number, sp?: Spec, type?: BuddyType) {
    super('buddy');
    this.layer = 3;
    const ex = (sp?.extra ?? {}) as { color?: number; acc?: string; facing?: 1 | -1; type?: BuddyType; size?: number };
    this.type = ex.type ?? type ?? 'buddy';
    this.color = ex.color ?? pick(this.type === 'robot' ? ROBOT_COLORS : BUDDY_COLORS);
    this.acc = ex.acc ?? (this.type === 'robot' ? pick(['antenna', 'antenna', 'propeller', 'none']) : pick(ACCS));
    this.facing = ex.facing ?? (Math.random() < 0.5 ? 1 : -1);
    this.size = ex.size ?? rnd(0.92, 1.08);
    this.pitch = rnd(0.85, 1.35) * (this.type === 'robot' ? 1.3 : this.type === 'bean' ? 1.15 : this.type === 'stretch' ? 0.85 : 1);
    this.group = this.id;
    const s = (this.s = G.S * this.size), f = this.facing;
    const sh = SHAPES[this.type], kl = sh.kl, ka = sh.ka, chestTop = -11 + 2 - sh.ch, sy = chestTop + 3;
    this.g0 = 60 * kl + 5;
    const mir = (a: number, b: number): [number, number] => (f > 0 ? [a, b] : [-b, a * -1]);
    this.defs = {
      parts: [
        { role: 'hips', x: 0, y: 0, shape: 'box', w: sh.hw, h: 22, r: 9, density: 1.2 },
        { role: 'chest', x: 0, y: chestTop + sh.ch / 2, shape: 'box', w: sh.cw, h: sh.ch, r: this.type === 'robot' ? 5 : 12, density: 1.2 },
        sh.box ? { role: 'head', x: 0, y: chestTop + 2 - sh.hr, shape: 'box' as const, w: sh.hr * 2, h: sh.hr * 1.8, r: 7, density: 0.5 }
          : { role: 'head', x: 0, y: chestTop + 2 - sh.hr, shape: 'ball' as const, r: sh.hr, density: 0.44 * (31 / sh.hr) ** 2 },
        ...(['L', 'R'] as const).flatMap((sd) => {
          const sx = sd === 'L' ? -1 : 1;
          return [
            { role: 'uArm' + sd, x: sx * (sh.cw / 2 + 5), y: sy + 10 * ka, shape: 'capsule' as const, len: 16 * ka, r: 6.5, density: 1 },
            { role: 'lArm' + sd, x: sx * (sh.cw / 2 + 5), y: sy + 34 * ka, shape: 'capsule' as const, len: 14 * ka, r: 6, density: 1 },
            { role: 'thigh' + sd, x: sx * 9, y: 20 * kl, shape: 'capsule' as const, len: 14 * kl, r: 7.5, density: 1 },
            { role: 'shin' + sd, x: sx * 9, y: 43 * kl, shape: 'capsule' as const, len: 14 * kl, r: 7, density: 1 },
            { role: 'foot' + sd, x: sx * 9 + 5 * f, y: 60 * kl, shape: 'box' as const, w: 24, h: 10, r: 5, density: 1.4 },
          ];
        }),
      ],
      joints: [
        { name: 'neck', a: 'chest', b: 'head', at: [0, chestTop - 1], lim: [-0.6, 0.6], k: 10 },
        { name: 'waist', a: 'hips', b: 'chest', at: [0, -10], lim: [-0.7, 0.7], k: 28 },
        ...(['L', 'R'] as const).flatMap((sd) => {
          const sx = sd === 'L' ? -1 : 1;
          return [
            { name: 'shoulder' + sd, a: 'chest', b: 'uArm' + sd, at: [sx * (sh.cw / 2 + 5), sy] as [number, number], lim: [-3.1, 3.1] as [number, number], k: 3 },
            { name: 'elbow' + sd, a: 'uArm' + sd, b: 'lArm' + sd, at: [sx * (sh.cw / 2 + 5), sy + 23 * ka] as [number, number], lim: mir(-2.3, 0.15), k: 2 },
            { name: 'hip' + sd, a: 'hips', b: 'thigh' + sd, at: [sx * 9, 9] as [number, number], lim: mir(-1.8, 0.6), k: 30 },
            { name: 'knee' + sd, a: 'thigh' + sd, b: 'shin' + sd, at: [sx * 9, 32 * kl] as [number, number], lim: mir(-0.05, 2.3), k: 30 },
            { name: 'ankle' + sd, a: 'shin' + sd, b: 'foot' + sd, at: [sx * 9, 55 * kl] as [number, number], lim: [-0.5, 0.5] as [number, number], k: 14 },
          ];
        }),
      ],
    };
    // build so the feet touch (x, y): y is the ground-contact line
    const ox = x, oy = y - this.g0 * s;
    for (const d of this.defs.parts) {
      const shape = d.shape === 'box' ? { t: 'box' as const, w: d.w! * s, h: d.h! * s, r: d.r * s }
        : d.shape === 'ball' ? { t: 'ball' as const, r: d.r * s } : { t: 'capsule' as const, len: d.len! * s, r: d.r * s };
      const part = addPart(this, { x: ox + d.x * s, y: oy + d.y * s, shape, density: d.density, friction: d.role.startsWith('foot') ? 1.2 : 0.8, restitution: 0.15, linDamp: 0.1, angDamp: 1 }, (g) => this.drawPart(g, d), d.role);
      this.p[d.role] = part;
    }
    for (const j of this.defs.joints) {
      const A = this.p[j.a], B = this.p[j.b];
      const w = { x: ox + j.at[0] * s, y: oy + j.at[1] * s };
      const pa = pos(A.body), pb = pos(B.body);
      const jd = RAPIER.JointData.revolute(toM({ x: w.x - pa.x, y: w.y - pa.y }), toM({ x: w.x - pb.x, y: w.y - pb.y }));
      jd.limitsEnabled = true; jd.limits = j.lim;
      const jt = world.createImpulseJoint(jd, A.body, B.body, true) as RAPIER.RevoluteImpulseJoint;
      jt.setContactsEnabled(false);
      jt.configureMotorModel(RAPIER.MotorModel.AccelerationBased);
      this.joints[j.name] = jt;
    }
    this.hands = (['L', 'R'] as const).map((sd) => ({ part: this.p['lArm' + sd], shoulder: this.joints['shoulder' + sd], item: null }));
    this.face = new Graphics();
    this.p.head.gfx.addChild(this.face);
    this.setMuscle(1);
  }

  /** muscle strength: 1 standing, ~0.35 while carried, ~0 when floppy */
  setMuscle(m: number) {
    this.muscle = m;
    for (const j of this.defs.joints) {
      const jt = this.joints[j.name];
      const target = this.poseTarget(j.name);
      let kk = j.k;
      if (/^(shoulder|elbow)/.test(j.name)) { const sd = j.name.slice(-1), hand = this.hands[sd === 'L' ? 0 : 1]; if ((hand?.item && this.swingT > 0) || this.floatT > 0) kk = 0; else if (hand?.item) kk = 20; else if (this.waving(sd)) kk = j.k * 2; }
      // riding: softer, well-damped legs (they float free as sensors, so stiff motors would buzz)
      const ride = !!this.riding && /^(hip|knee|ankle)/.test(j.name);
      if (ride) kk = j.k * 0.3;
      const k = kk * KMUL * m; jt.configureMotorPosition(target, k, k > 0 ? 2 * Math.sqrt(k) * DAMP * (ride ? 2.5 : 1) : 0);
    }
  }

  /** joint angles for sitting (on the ground or in a car); 0 is standing straight */
  /** is this side's arm waving hello */
  waving(sd: string) { const h = this.hands[sd === 'L' ? 0 : 1]; return this.waveT > 0 && !h?.item && sd === this.waveSide && this.floatT <= 0; }
  poseTarget(name: string) {
    // waving: the shoulder motor lifts the arm and wiggles it (a motor pushes back on the body
    // far less than steering the arm directly, which used to send buddies cartwheeling)
    if (name.startsWith('shoulder') && this.waving(name.slice(-1))) return (name.endsWith('L') ? 1 : -1) * (2.3 + Math.sin(G.time * 9) * 0.3);
    const f = this.facing, seat = !!this.riding, sit = this.act === 'sit';
    if (!seat && !sit) return 0;
    if (name.startsWith('hip')) return -f * (seat ? 1.45 : 1.5);
    if (name.startsWith('knee')) return seat ? f * 1.45 : 0;
    return 0;
  }
  get parts13() { return this.parts; }
  get mass() { return this.parts.reduce((a, p) => a + p.body.mass(), 0); }
  get hipsPos(): V { return pos(this.p.hips.body); }

  spec(): Spec {
    const h = this.hipsPos;
    return { kind: 'buddy', x: h.x, y: h.y + this.g0 * this.s, angle: 0, extra: { color: this.color, acc: this.acc, facing: this.facing, type: this.type, size: this.size } };
  }

  mood(): Mood {
    if (this.popT > 0) return 'surprised';
    if (this.dizzy > 0) return 'dizzy';
    if (this.squashT > 0) return 'squashed';
    if (this.held) return 'held';
    if (this.giggleT > 0) return 'giggle';
    if (this.surpriseT > 0) return 'surprised';
    const sp = Math.hypot(vel(this.p.chest.body).x, vel(this.p.chest.body).y);
    if (sp > 650) return 'whee';
    if (this.wet > 0) return 'wet';
    if (this.idle > 14 || this.act === 'nap') return 'sleepy';
    if (this.hands.some((h) => h.item)) return 'proud';
    return 'happy';
  }

  /* ---------- per step ---------- */
  tick(dt: number) {
    if (this.popT > 0) { this.popT -= dt; if (this.popT <= 0) this.reform(); return; }
    for (const p of this.parts) { const v = p.body.linvel(); this.prevSpeed.set(p, Math.hypot(v.x, v.y) * 50); }
    for (const k of ['dizzy', 'wet', 'giggleT', 'surpriseT', 'squashT', 'floatT', 'swingT', 'soot', 'waveT'] as const) if (this[k] > 0) this[k] = Math.max(0, this[k] - dt);
    this.blink -= dt; if (this.blink < -0.13) this.blink = rnd(2, 5);
    const chest = this.p.chest.body, moving = Math.hypot(chest.linvel().x, chest.linvel().y) > 0.6;
    this.idle = this.held || (moving && this.act !== 'nap') || this.dizzy > 0 || this.act === 'walk' ? 0 : this.idle + dt;
    if (this.idle > 14 && Math.random() < dt * 0.4) { burst({ x: pos(this.p.head.body).x + 18, y: pos(this.p.head.body).y - 20 }, 1, 'dot', 0xffffff, 1); sfx.snore(this.pitch); }
    if (this.wet > 0 && Math.random() < dt * 6) drip(toWorld(this.p[pick(['head', 'chest', 'lArmL', 'lArmR'])].body, { x: 0, y: 10 }));

    // muscles
    const want = this.dizzy > 0 ? 0.03 : this.held ? 0.35 : this.act === 'nap' ? 0.25 : this.idle > 14 ? 0.7 : 1;
    if (Math.abs(want - this.muscle) > 0.01 || this.swingT > 0 || this.floatT > 0 || this.waveT > 0) this.setMuscle(this.muscle + (want - this.muscle) * Math.min(1, dt * 3));

    // a wave that starts to tip the buddy stops at once, so the arm relaxes and balance takes over
    if (this.waveT > 0 && Math.abs(wrapAngle(this.p.chest.body.rotation())) > 0.5) { this.waveT = 0; this.setMuscle(this.muscle); }
    // arm control: raise arms that hold toys (and swing the sword), arms up when floating
    const cr = this.p.chest.body.rotation(), f = this.facing;
    for (const sd of ['L', 'R']) {
      const hand = this.hands[sd === 'L' ? 0 : 1];
      let want: number | null = null;
      if (hand.item && this.swingT > 0) { const k = 1 - this.swingT / 0.4; want = -f * (2.8 - 2.5 * Math.sin(k * Math.PI / 2)); }
      if (this.floatT > 0 && !hand.item) want = (sd === 'L' ? 1 : -1) * 2.6;
      if (this.waveT > 0 && !hand.item && sd === this.waveSide) want = (sd === 'L' ? 1 : -1) * (2.4 + Math.sin(G.time * 9) * 0.3);
      if (want === null || this.popT > 0 || this.dizzy > 0) continue;
      // a wave aims at a fixed "up" in the world, gently: following the chest made a loop where
      // the waving arm turned the chest, which turned the target, and the buddy cartwheeled
      const waving = this.waveT > 0 && !hand.item && sd === this.waveSide && this.floatT <= 0;
      for (const r of ['uArm' + sd, 'lArm' + sd]) {
        const b = this.p[r].body;
        if (waving) { const err = wrapAngle(want - b.rotation()); b.setAngvel(b.angvel() * 0.6 + Math.max(-6, Math.min(6, err * 5)) * 0.4, true); continue; }
        const err = wrapAngle(cr + want - b.rotation());
        b.setAngvel(b.angvel() * 0.6 + Math.max(-14, Math.min(14, err * 7)) * 0.4 + this.p.chest.body.angvel() * 0.3, true);
      }
    }
    this.think(dt);
    // riding: limbs move with the car instead of flapping about
    if (this.riding) {
      const hv = this.p.hips.body.linvel(), hr = this.p.hips.body.rotation();
      for (const p of this.parts) {
        if (p === this.p.hips) continue;
        const v = p.body.linvel(); p.body.setLinvel({ x: v.x + (hv.x - v.x) * 0.15, y: v.y + (hv.y - v.y) * 0.15 }, true);
        // sit up straight: chest and head turn back toward the seat's upright
        if (p === this.p.chest || p === this.p.head) { const err = wrapAngle(hr - p.body.rotation()); p.body.setAngvel(p.body.angvel() * 0.6 + Math.max(-10, Math.min(10, err * 9)) * 0.4, true); }
        else p.body.setAngvel(p.body.angvel() * 0.85, true);
      }
    }
    // walking: swing the legs; sitting: legs out in front
    const legs = (pose: (sd: 'L' | 'R') => [number, number]) => { for (const sd of ['L', 'R'] as const) { const [tw, sw] = pose(sd); for (const [r, want] of [['thigh' + sd, tw], ['shin' + sd, sw]] as const) { const b = this.p[r].body, err = wrapAngle(cr + want - b.rotation()); b.setAngvel(b.angvel() * 0.5 + Math.max(-12, Math.min(12, err * 8)) * 0.5, true); } } };
    if (this.act === 'walk') { this.stepPh += dt * 9; legs((sd) => { const k = Math.sin(this.stepPh + (sd === 'L' ? 0 : Math.PI)) * 0.55; return [-this.walkDir * k, -this.walkDir * Math.max(0, k) * 0.6]; }); }
    const g = world.gravity.y;
    // bubble float: cancel gravity and drift up
    if (this.floatT > 0) for (const p of this.parts) { p.body.applyImpulse({ x: 0, y: -p.body.mass() * (g * 1.08 + 0.6) * dt }, true); }

    // balance helper: torque toward upright plus a head-up / feet-down couple
    const pinned = this.parts.some((p) => p.pinned);
    if (!this.held && this.dizzy === 0 && g > 0 && !pinned && this.floatT === 0 && !this.riding && this.act !== 'nap') {
      const fallen = pos(this.p.hips.body).y - pos(this.p.head.body).y < 40 * this.s;
      this.fallenT = fallen ? this.fallenT + dt : 0;
      const boost = this.fallenT > 0.8 ? 1.9 : 0.7;
      if (this.fallenT > 0.8 && this.fallenT < 0.9) this.say2(['Up!', 'Hup!', 'Oops!']);
      const M = this.mass, F = M * g * boost * dt;
      this.p.head.body.applyImpulse({ x: 0, y: -F }, true);
      this.p.footL.body.applyImpulse({ x: 0, y: F / 2 }, true);
      this.p.footR.body.applyImpulse({ x: 0, y: F / 2 }, true);
      for (const r of ['chest', 'hips']) {
        const b = this.p[r].body, a = wrapAngle(b.rotation());
        b.setAngvel(b.angvel() * 0.85 - a * 0.18 * (g / 22), true);
      }
    }
  }

  /* ---------- the brain ---------- */
  /** can the buddy do things on its own right now? (never while held, dizzy, riding or floating) */
  free() {
    const a = wrapAngle(this.p.chest.body.rotation());
    return !this.held && this.dizzy === 0 && !this.riding && this.floatT === 0 && this.popT <= 0 && world.gravity.y > 0
      && !this.parts.some((p) => p.pinned) && this.fallenT === 0 && Math.abs(a) < 0.5;
  }
  think(dt: number) {
    const free = this.free();
    if (!free && this.act !== 'nap' && this.act !== 'sit') { if (this.act !== 'idle') this.setAct('idle'); return; }
    if (this.act === 'nap' && (this.held || this.dizzy > 0 || this.riding)) { this.setAct('idle'); return; }
    if (this.actT > 0) { this.actT -= dt; if (this.actT <= 0) this.setAct('idle'); }
    if (this.act === 'walk') this.walk(dt);
    this.brainT -= dt;
    if (this.brainT > 0 || this.act !== 'idle' || !free) return;
    this.brainT = rnd(1.4, 3.4);
    const me = this.hipsPos, freeHand = this.hands.find((h) => !h.item), busy = this.hands.some((h) => h.item);
    // a toy lying nearby? go and get it
    if (freeHand && !busy && Math.random() < 0.55) {
      let best: Holdable | null = null, bd = 380 * this.s;
      for (const e of G.ents) {
        const h = e as unknown as Holdable;
        if (!(e as unknown as { fetchable?: boolean }).fetchable || h.holder || !e.alive) continue; // toys only
        if (G.ents.some((o) => o instanceof Character && o !== this && (o.wantToy === h || (o.popT > 0 && o.keep.includes(h))))) continue;
        const q = pos(e.main.body), d = Math.abs(q.x - me.x);
        if (d < bd && Math.abs(q.y - me.y) < 140 * this.s && safeX(q.x)) { bd = d; best = h; }
      }
      if (best) { this.wantToy = best; this.walkTo = pos(best.main.body).x; this.setAct('walk', 6); say(this, this.p.head, pick(['Ooh!', 'A toy!', 'Mine?'])); return; }
    }
    // a button nearby is too tempting: go and stand on it
    const btn = G.ents.find((e) => e.kind === 'button' && Math.abs(pos(e.main.body).x - me.x) < 420 * this.s && Math.abs(pos(e.main.body).x - me.x) > 20 * this.s);
    if (btn && Math.random() < 0.3 && safeX(pos(btn.main.body).x)) { this.walkTo = pos(btn.main.body).x; this.setAct('walk', 6); say(this, this.p.head, pick(['Button!', 'Boop it!'])); return; }
    const friend = G.ents.find((e) => e instanceof Character && e !== this && e.popT <= 0 && Math.abs(e.hipsPos.x - me.x) < 260 * this.s) as Character | undefined;
    const r = Math.random();
    if (friend && r < 0.25) { this.wave(); if (friend.free() && friend.act === 'idle' && Math.random() < 0.6) setTimeout(() => friend.alive && friend.wave(), 500); return; }
    if (r < 0.62) {
      let to = me.x + (Math.random() < 0.5 ? -1 : 1) * rnd(90, 260) * this.s;
      to = Math.max(60, Math.min(G.WW - 60, to));
      if (safeX(to)) { this.walkTo = to; this.setAct('walk', 5); }
      return;
    }
    if (r < 0.76) { this.setAct('sit', rnd(3, 6)); this.say2(['Sit!', 'Ahh.', 'Comfy!']); return; }
    if (r < 0.79) { this.setAct('nap', rnd(4, 7)); say(this, this.p.head, pick(['Nap time!', 'Yawn!', 'Sleepy...'])); return; }
  }
  setAct(a: Character['act'], t = 0) {
    if (this.act === 'nap' && a !== 'nap' && !this.held) this.say2(['Up!', 'Good nap!', 'Hup!']);
    const was = this.act;
    this.act = a; this.actT = t; this.stuckT = 0;
    if ((was === 'sit') !== (a === 'sit')) this.setMuscle(this.muscle);
    if (a !== 'walk') { this.wantToy = null; this.walkDir = 0; }
  }
  wave() {
    if (!this.free()) return;
    if (this.hands.some((x) => x.item)) return; // busy hands don't wave (a heavy toy could tip them over)
    const h = this.hands[Math.random() < 0.5 ? 0 : 1];
    this.waveSide = h === this.hands[0] ? 'L' : 'R'; this.waveT = 1.6; this.setMuscle(this.muscle);
    say(this, this.p.head, pick(['Hi!', 'Hello!', 'Hiya!', 'Wave!'])); sfx.hi(this.pitch);
  }
  /** a gentle shuffle: legs swing (in tick) while the body slides at walking speed */
  walk(dt: number) {
    if (this.wantToy) {
      const t = this.wantToy;
      if (!t.alive || t.holder) { this.setAct('idle'); return; }
      this.walkTo = pos(t.main.body).x;
      const h = this.hands.find((x) => !x.item);
      if (h && Math.hypot(this.handPos(h).x - pos(t.main.body).x, this.handPos(h).y - pos(t.main.body).y) < 80 * this.s) { this.grab(t, h); this.setAct('idle'); return; }
    }
    const dx = this.walkTo - this.hipsPos.x;
    if (Math.abs(dx) < 14 * this.s) {
      if (this.wantToy) { const h = this.hands.find((x) => !x.item); if (h) { this.grab(this.wantToy, h); } }
      this.setAct('idle'); return;
    }
    this.walkDir = Math.sign(dx);
    const want = this.walkDir * 1.5 * this.s; // m/s
    let vx = 0;
    for (const p of this.parts) { const v = p.body.linvel(); p.body.setLinvel({ x: v.x + (want - v.x) * Math.min(1, dt * 6), y: v.y }, true); vx += v.x; }
    vx /= this.parts.length;
    this.stuckT = Math.abs(vx) < Math.abs(want) * 0.25 ? this.stuckT + dt : 0;
    if (this.stuckT > 1.2 || !safeX(this.hipsPos.x + this.walkDir * 30 * this.s)) this.setAct('idle');
  }

  /* ---------- reactions ---------- */
  hit(part: Part, force: number, other?: Part) {
    if (this.popT > 0) return;
    // severity comes from how fast the part was moving just before the hit,
    // so pushing against the ground while getting up never counts as a bonk
    const v = (this.prevSpeed.get(part) ?? 0) / this.s, rel = other ? v - (this.prevSpeed.get(other) ?? 0) / this.s : v;
    const n = Math.max(0, Math.min(v, Math.abs(rel) + 200)) / 25;
    if (part.role.startsWith('foot')) { if (n > 16 && force > 60) dust(toWorld(part.body, { x: 0, y: 5 })); if (n > 20) sfx.flump(Math.min(1, n / 60)); return; }
    part.squash = Math.max(part.squash, Math.min(1, n / 60));
    if (n < 24) return;
    this.idle = 0;
    if (other && other.ent.kind === 'sword') { this.giggleT = 1.2; this.dizzy = Math.max(this.dizzy, 0.8); this.stars = 2; say(this, this.p.head, 'Boop!'); sfx.giggle(this.pitch); burst(pos(part.body), 6, 'star', 0xffc21a, 3); return; }
    if (other && other.ent.kind === 'drop') return;
    if (n > 110 && !this.riding && !this.held) { this.popAndReform(); return; }
    if (part.role === 'head' || part.role === 'chest' || part.role === 'hips') {
      if (n > 60) { this.dizzy = 2.6; this.stars = 3; say(this, this.p.head, pick(SAY_OOF)); sfx.oof(this.pitch); burst(pos(part.body), 8, 'star', 0xffc21a, 4); }
      else if (n > 40 && this.dizzy < 0.5) { this.dizzy = 1; this.stars = 1; sfx.oof(this.pitch * 1.2); burst(pos(part.body), 3, 'star', 0xffc21a, 3); }
      else { sfx.flump(0.5); }
      // squashed when something lands on the head
      if (part.role === 'head' && other && other.ent !== this && pos(other.body).y < pos(part.body).y - 10) this.squashT = 1.2;
    }
  }

  splash() { if (this.popT > 0) return; if (this.wet < 1) { say(this, this.p.head, pick(SAY_WET)); sfx.splash(); this.giggleT = 0.8; sfx.giggle(this.pitch * 1.1); } this.wet = 6; this.idle = 0; }
  surprise() { if (this.popT > 0 || this.dizzy > 0) return; this.surpriseT = 0.9; this.idle = 0; }
  bubbleUp() { this.floatT = 4.5; this.idle = 0; say(this, this.p.head, 'Floaty!'); sfx.giggle(this.pitch * 1.2); }

  /** quick tap: use what we hold, otherwise hop and giggle */
  use() {
    if (this.popT > 0) return;
    this.idle = 0;
    const items = this.hands.filter((h) => h.item).map((h) => h.item!);
    if (items.length) { for (const it of items) it.useItem(this); return; }
    this.giggleT = 1; sfx.giggle(this.pitch); say(this, this.p.head, pick(SAY_HI));
    for (const p of this.parts) p.body.applyImpulse({ x: 0, y: -p.body.mass() * 7 }, true);
  }
  greet() { if (Math.random() < 0.5) { say(this, this.p.head, pick(SAY_HI)); sfx.hi(this.pitch); } }
  swing() { this.swingT = 0.4; this.setMuscle(this.muscle); sfx.fwump(); }

  /** Poof on a buddy (or a huge hit): burst into confetti and pop back whole. */
  popAndReform() {
    if (this.popT > 0) return;
    this.riding?.unseat(this);
    // toys only leave a hand when a finger pulls them away: remember them and take them back after the pop
    this.keep = this.hands.map((h) => h.item);
    this.dropAll();
    const c = this.hipsPos;
    confetti(c, 40); sfx.confetti();
    for (const e of G.ents) if (e instanceof Character && e !== this) { const d = e.hipsPos; if (Math.hypot(d.x - c.x, d.y - c.y) < 260) e.surprise(); }
    for (const p of this.parts) { p.body.setEnabled(false); p.gfx.visible = false; }
    this.popT = 0.8;
    this.reformAt = { x: Math.max(60, Math.min(G.WW - 60, c.x)), y: Math.min(G.H - G.FLOOR, c.y + this.g0 * this.s) };
  }
  reformAt: V = { x: 0, y: 0 };
  keep: (Holdable | null)[] = [];
  reform() {
    const s = this.s, ox = this.reformAt.x, oy = Math.max(160, this.reformAt.y) - 65 * s;
    for (const d of this.defs.parts) {
      const p = this.p[d.role];
      p.body.setTranslation(toM({ x: ox + d.x * s, y: oy + d.y * s }), true);
      p.body.setRotation(0, true); p.body.setLinvel({ x: 0, y: 0 }, true); p.body.setAngvel(0, true);
      p.body.setEnabled(true); p.gfx.visible = true; p.squash = 1;
    }
    this.dizzy = 0; this.wet = 0; this.floatT = 0;
    this.keep.forEach((it, i) => { if (it && it.alive && !it.holder) this.grab(it, this.hands[i]); });
    this.keep = [];
    this.giggleT = 1.2; say(this, this.p.head, pick(SAY_POP)); sfx.sparkle(); sfx.giggle(this.pitch);
    burst({ x: ox, y: oy - 40 * s }, 10, 'star', 0xffc21a, 4);
  }

  /* ---------- holding ---------- */
  freeHandNear(p: V): Hand | null {
    let best: Hand | null = null, bd = Infinity;
    for (const h of this.hands) { if (h.item) continue; const hp = this.handPos(h); const d = Math.hypot(hp.x - p.x, hp.y - p.y); if (d < bd) { bd = d; best = h; } }
    return best;
  }
  handPos(h: Hand) { return toWorld(h.part.body, { x: 0, y: 13 * this.s }); }
  grab(item: Holdable, hand?: Hand | null) {
    hand = hand ?? this.freeHandNear(pos(item.main.body));
    if (!hand || item.holder) return false;
    const hp = { x: 0, y: 13 * this.s };
    // snap the toy into the hand first so the joint starts relaxed
    const rel = this.facing > 0 ? -0.45 : Math.PI + 0.45, ir = hand.part.body.rotation() + rel, hw = toWorld(hand.part.body, hp), g = item.grip;
    const off = { x: g.x * Math.cos(ir) - g.y * Math.sin(ir), y: g.x * Math.sin(ir) + g.y * Math.cos(ir) };
    item.main.body.setTranslation(toM({ x: hw.x - off.x, y: hw.y - off.y }), true);
    item.main.body.setRotation(ir, true);
    item.main.body.setLinvel(hand.part.body.linvel(), true); item.main.body.setAngvel(0, true);
    const jd = RAPIER.JointData.fixed(toM(hp), rel, toM(item.grip), 0);
    item.holdJoint = world.createImpulseJoint(jd, hand.part.body, item.main.body, true);
    item.holdJoint.setContactsEnabled(false);
    item.holder = this; item.group = this.group; hand.item = item; item.flip(this.facing); item.main.body.setGravityScale(0, true);
    this.setMuscle(this.muscle);
    say(this, this.p.head, 'Mine!'); sfx.hi(this.pitch * 1.15); this.giggleT = 0.6;
    return true;
  }
  drop(item: Holdable) {
    const hand = this.hands.find((h) => h.item === item); if (!hand) return;
    if (item.holdJoint?.isValid()) world.removeImpulseJoint(item.holdJoint, true);
    item.holdJoint = null; item.holder = null; item.group = 0; hand.item = null; item.main.body.setGravityScale(1, true); this.setMuscle(this.muscle);
  }
  dropAll() { for (const h of this.hands) if (h.item) this.drop(h.item); }
  cleanup() { this.riding?.unseat(this); this.dropAll(); }

  /** put a different hat on (redraws the head) */
  setHat(acc: string) {
    this.acc = acc;
    const d = this.defs.parts.find((x) => x.role === 'head'), g = this.p.head.gfx.children[0] as Graphics;
    if (d && g) { g.clear(); this.drawPart(g, d); }
    say(this, this.p.head, acc === 'none' ? 'Breezy!' : pick(['Ooh!', 'Fancy!', 'Snazzy!', 'Love it!'])); sfx.sparkle(); this.giggleT = 0.6;
    burst(pos(this.p.head.body), 8, 'star', 0xffc21a, 3);
  }

  /* ---------- drawing ---------- */
  drawPart(g: Graphics, d: PartDef) {
    const s = this.s, c = this.color, dk = shade(c, -60), lt = shade(c, 40);
    const st = { width: 4.5 * s, color: shade(c, -115) };
    if (d.shape === 'box') {
      const w = d.w! * s, h = d.h! * s;
      g.roundRect(-w / 2, -h / 2, w, h, d.r * s).fill(d.role.startsWith('foot') ? shade(c, -35) : c).stroke(st);
      if (d.role === 'chest') g.ellipse(0, 3 * s, 10 * s, 11 * s).fill({ color: 0xffffff, alpha: 0.35 });
      if (d.role === 'head') { g.roundRect(-w / 2 + 6 * s, -h / 2 + 8 * s, w - 12 * s, h - 18 * s, 4 * s).fill(0xdff6ff); g.rect(-w / 2 - 4 * s, -4 * s, 5 * s, 10 * s).fill(dk).rect(w / 2 - 1 * s, -4 * s, 5 * s, 10 * s).fill(dk); this.drawAcc(g, h / 2, dk); }
      if (d.role === 'hips') g.roundRect(-w / 2 + 3 * s, -h / 2 + 3 * s, w - 6 * s, 5 * s, 2 * s).fill({ color: dk, alpha: 0.25 });
    } else if (d.shape === 'capsule') {
      // drawn about 1.4x thicker than the collider so rotated limbs stay chunky in pixels
      const r = d.r * s * 1.4, len = d.len! * s;
      const lst = { width: 4.5 * s, color: shade(c, -80) };
      g.roundRect(-r, -len / 2 - r, r * 2, len + r * 2, r).fill(shade(c, -15)).stroke(lst);
      g.rect(-r + 4 * s, -len / 2 - r + 5 * s, 4 * s, len).fill(lt);
      if (d.role.startsWith('lArm')) g.circle(0, len / 2 + r * 0.5, r * 0.95).fill(shade(c, 10)).stroke(lst);
    } else {
      const r = d.r * s;
      g.circle(0, 0, r).fill(c).stroke(st);
      g.ellipse(-r * 0.35, -r * 0.5, r * 0.28, r * 0.18).fill({ color: 0xffffff, alpha: 0.35 });
      this.drawAcc(g, r, dk);
    }
  }
  drawAcc(g: Graphics, r: number, dk: number) {
    const s = this.s;
    switch (this.acc) {
      case 'tuft': g.moveTo(-4 * s, -r).quadraticCurveTo(-10 * s, -r - 13 * s, 2 * s, -r - 11 * s).moveTo(3 * s, -r).quadraticCurveTo(8 * s, -r - 15 * s, 13 * s, -r - 6 * s).stroke({ width: 4.8 * s, color: dk, cap: 'round' }); break;
      case 'antenna': g.moveTo(0, -r).lineTo(0, -r - 13 * s).stroke({ width: 4.8 * s, color: dk, cap: 'round' }).circle(0, -r - 15 * s, 5 * s).fill(0xffc21a); break;
      case 'bow': g.poly([0, -r + 2 * s, -12 * s, -r - 8 * s, -12 * s, -r + 8 * s]).fill(0xff4f6d).poly([0, -r + 2 * s, 12 * s, -r - 8 * s, 12 * s, -r + 8 * s]).fill(0xff4f6d).circle(0, -r + 2 * s, 3.5 * s).fill(0xd93a55); break;
      case 'cap': g.arc(0, -r * 0.3, r * 0.98, Math.PI * 1.08, Math.PI * 1.92).fill(0x3fa9ff).roundRect(-2 * s, -r * 0.62, r * 1.2 * this.facing, 5 * s, 2 * s).fill(0x2b86d6); break;
      case 'tophat': g.rect(-r * 0.62, -r - 2 * s, r * 1.24, 6 * s).fill(0x2b2330).rect(-r * 0.4, -r - 26 * s, r * 0.8, 26 * s).fill(0x2b2330).rect(-r * 0.4, -r - 9 * s, r * 0.8, 5 * s).fill(0xff4f6d); break;
      case 'crown': g.poly([-r * 0.5, -r + 4 * s, -r * 0.5, -r - 14 * s, -r * 0.25, -r - 5 * s, 0, -r - 16 * s, r * 0.25, -r - 5 * s, r * 0.5, -r - 14 * s, r * 0.5, -r + 4 * s]).fill(0xffc21a).stroke({ width: 3.5 * s, color: 0xc78f00 }).circle(0, -r - 3 * s, 3 * s).fill(0xff4f6d); break;
      case 'beanie': g.arc(0, -r * 0.35, r * 0.95, Math.PI * 1.05, Math.PI * 1.95).fill(0xff7a2f).rect(-r * 0.95, -r * 0.45, r * 1.9, 7 * s).fill(0xffc21a).circle(0, -r * 1.3, 6 * s).fill(0xffffff); break;
      case 'flower': g.moveTo(r * 0.3, -r * 0.9).lineTo(r * 0.45, -r - 10 * s).stroke({ width: 3.5 * s, color: 0x3f8f22 }); for (let i = 0; i < 5; i++) { const a = i * 1.2566; g.circle(r * 0.45 + Math.cos(a) * 6 * s, -r - 14 * s + Math.sin(a) * 6 * s, 4.5 * s).fill(0xff8fd0); } g.circle(r * 0.45, -r - 14 * s, 4 * s).fill(0xffc21a); break;
      case 'propeller': g.arc(0, -r * 0.3, r * 0.98, Math.PI * 1.08, Math.PI * 1.92).fill(0xff5d5d).moveTo(0, -r * 0.98).lineTo(0, -r - 8 * s).stroke({ width: 3.5 * s, color: 0x2b2330 }); break;
      case 'leaf': g.moveTo(0, -r).lineTo(0, -r - 8 * s).stroke({ width: 4 * s, color: 0x3f8f22 }).ellipse(7 * s, -r - 10 * s, 8 * s, 4 * s).fill(0x6fdc3a); break;
    }
  }
  draw(t: number) {
    const sooty = this.soot > 0;
    if (sooty !== this.sootShown) { this.sootShown = sooty; for (const p of this.parts) p.gfx.tint = sooty ? 0xa8a2aa : 0xffffff; }
    if (sooty && this.soot > 11 && Math.random() < 0.05) { const h = pos(this.p.head.body); burst({ x: h.x, y: h.y - 24 * this.s }, 1, 'dot', 0x8a8a8a, 1); }
    const g = this.face, s = this.s, m = this.mood(), f = this.facing, head = this.p.head.body;
    g.clear();
    const ink = 0x1f2a44;
    // look toward the finger when near, else where we face / move
    let look: V = { x: f * 2 * s, y: 0 };
    const hp = pos(head);
    if (G.pointer.active) { const dx = G.pointer.x - hp.x, dy = G.pointer.y - hp.y, d = Math.hypot(dx, dy); if (d < 500 && d > 1) { const a = -head.rotation(); look = { x: (dx * Math.cos(a) - dy * Math.sin(a)) / d * 3 * s, y: (dx * Math.sin(a) + dy * Math.cos(a)) / d * 3 * s }; } }
    // Pixel face, built on the art-pixel grid (P screen px): 3x3 bead eyes with a sparkle,
    // pink cheeks and a wide U smile. Nothing dark above the eyes, so nobody looks grumpy.
    const P = G.PX, r = SHAPES[this.type].hr * s, q = (v: number) => Math.round(v / P) * P;
    const fx = q(f * 2 * s), ex = q(r * 0.36), ey = q(-r * 0.1), my = q(r * 0.38);
    const lx = q(look.x), ly = q(look.y * 0.6);
    const px = (x: number, y: number, w = 1, h = 1, c = ink) => g.rect(x, y, w * P, h * P).fill(c);
    for (const sx of [-1, 1]) px(fx + sx * (ex + P) - P, ey + 2 * P, 2, 1, m === 'wet' ? 0xc9b3ff : 0xff8fb0);
    for (const sx of [-1, 1]) {
      const cx = fx + sx * ex - 1.5 * P, cy = ey - 1.5 * P; // top-left of a 3x3 eye
      if (m === 'dizzy') { const k = Math.floor(t * 8) % 4; px(cx, cy, 3, 1); px(cx + 2 * P, cy, 1, 3); px(cx, cy + 2 * P, 3, 1); px(cx, cy + P, 1, 1); if (k < 2) px(cx + P, cy + P, 1, 1, 0xffffff); }
      else if (m === 'giggle' || (m === 'proud' && this.blink < 0)) { px(cx, cy + P, 1, 1); px(cx + P, cy, 1, 1); px(cx + 2 * P, cy + P, 1, 1); }
      else if (m === 'sleepy' || (this.blink < 0 && m === 'happy') || m === 'squashed') px(cx, cy + P, 3, 1);
      else if (m === 'wet') { px(cx + (sx < 0 ? 0 : 2 * P), cy, 1, 1); px(cx + P, cy + P, 1, 1); px(cx + (sx < 0 ? 0 : 2 * P), cy + 2 * P, 1, 1); }
      else { const tall = m === 'whee' || m === 'held' || m === 'surprised' ? 1 : 0; px(cx + lx, cy + ly - tall * P, 3, 3 + tall); px(cx + lx, cy + ly - tall * P, 1, 1, 0xffffff); }
    }
    // mouth
    const mx = fx - 2.5 * P, mouth = 0x7a2b3a;
    if (m === 'whee' || m === 'held' || m === 'surprised') { px(mx + P, my - P, 3, m === 'surprised' ? 4 : 3); px(mx + 2 * P, my + (m === 'surprised' ? P : 0), 1, 1, 0xff6b8a); }
    else if (m === 'giggle' || m === 'proud') { px(mx, my - P, 5, 1); px(mx + P, my, 3, 1, mouth); px(mx, my, 1, 1); px(mx + 4 * P, my, 1, 1); px(mx + P, my + P, 3, 1); }
    else if (m === 'dizzy' || m === 'wet') { for (let i = 0; i < 5; i++) px(mx + i * P, my + (i % 2 ? 0 : P), 1, 1); }
    else if (m === 'sleepy') px(mx + 2 * P, my, 1, 1, mouth);
    else if (m === 'squashed') { px(mx + P, my - P, 3, 1); px(mx, my, 1, 1); px(mx + 4 * P, my, 1, 1); }
    else { px(mx, my - P, 1, 1); px(mx + P, my, 3, 1); px(mx + 4 * P, my - P, 1, 1); }
    if (this.acc === 'propeller') { const r = SHAPES[this.type].hr * s, w = Math.cos(t * 18) * 16 * s; g.rect(-Math.abs(w), -r - 12 * s, Math.abs(w) * 2, 4 * s).fill(0xffc21a); }
    // wet tint
    if (this.wet > 0) g.circle(0, 0, SHAPES[this.type].hr * s).fill({ color: 0x6cc8ff, alpha: 0.18 * Math.min(1, this.wet) });
    // dizzy stars orbit (drawn in head space, upright-ish)
    if (m === 'dizzy' && !reduced) for (let i = 0; i < this.stars; i++) { const a = t * 4 + i * (Math.PI * 2 / this.stars); star(g, Math.cos(a) * 32 * s, -40 * s + Math.sin(a) * 6 * s, 5.5 * s, 0xffc21a, a); }
    if (m === 'sleepy') { const z = (t * 0.8) % 1; g.alpha = 1; g.moveTo(22 * s, -36 * s - z * 14 * s).lineTo(30 * s, -36 * s - z * 14 * s).lineTo(22 * s, -28 * s - z * 14 * s).lineTo(30 * s, -28 * s - z * 14 * s).stroke({ width: 3.5 * s, color: 0xffffff }); }
  }
}

for (const t of BUDDY_TYPES) makers[t] = (x, y, s) => register(new Character(x, y, s, t));
