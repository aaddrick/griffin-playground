// Places in the wide park: a splashy pool and a silly lava pit, each a raised tub with stone rims.
// Water floats things and washes soot off. Lava never hurts: it boings things out with a puff of
// smoke, and a buddy goes sooty and yells "Hot hot!" until a dip in the water (or time) cleans it.
import { Graphics } from 'pixi.js';
import { world, makeBody, pos, toM } from './physics';
import { G, Ent, Part, burst, drip, say } from './game';
import { Character, noWalk } from './character';
import { sfx } from './sfx';

export interface Zone { kind: 'water' | 'lava'; x0: number; x1: number; top: number; rims: Part[]; fx: number; w: number; h: number }
export const zones: Zone[] = [];
const art = new Graphics();
const inside = new WeakMap<Part, boolean>();
const cool = new WeakMap<Ent, number>();
const HOT = ['Hot hot!', 'Toasty!', 'Ooh warm!', 'Hot toes!', 'Hop hop!'];

/** f = centre as a fraction of the world width; w, h in px at S = 1 */
function makeZone(kind: Zone['kind'], fx: number, w: number, h: number, ground: Ent) {
  const z: Zone = { kind, x0: 0, x1: 0, top: 0, rims: [], fx, w, h };
  for (let i = 0; i < 2; i++) {
    const s = G.S, rw = 26 * s, rh = h * s;
    const { body, col } = makeBody({ x: 0, y: 0, fixed: true, shape: { t: 'box', w: rw, h: rh, r: 4 * s }, friction: 0.8 });
    const p: Part = { body, col, ent: ground, gfx: art, role: 'rim', w: rw, h: rh, r: rw, squash: 0, pinned: false };
    G.byCol.set(col.handle, p); ground.parts.push(p); z.rims.push(p);
  }
  zones.push(z);
}

export function initZones(ground: Ent) {
  G.layers[4].addChild(art);
  makeZone('water', 0.43, 440, 96, ground);
  makeZone('lava', 0.8, 300, 72, ground);
}

/** put the tubs on the ground line (called on every resize) */
export function layoutZones() {
  const gy = G.H - G.FLOOR;
  for (const z of zones) {
    const cx = G.WW * z.fx, hw = z.w * G.S / 2, rh = z.rims[0].h;
    z.x0 = cx - hw; z.x1 = cx + hw; z.top = gy - rh + 12 * G.S;
    noWalk[zones.indexOf(z)] = z;
    z.rims[0].body.setTranslation(toM({ x: z.x0 - z.rims[0].w / 2, y: gy - rh / 2 }), true);
    z.rims[1].body.setTranslation(toM({ x: z.x1 + z.rims[1].w / 2, y: gy - rh / 2 }), true);
  }
}

export const zoneAt = (x: number, y: number) => zones.find((z) => x > z.x0 && x < z.x1 && y > z.top);

/** every physics step: float, splash, wash and boing */
export function stepZones(dt: number) {
  const g = world.gravity.y;
  for (const e of G.ents) {
    if (e.kind === 'drop' || e.kind === 'bubble') continue;
    let lava: Zone | null = null;
    for (const p of e.parts) {
      const b = p.body; if (!b.isDynamic() || !b.isEnabled()) continue;
      const q = pos(b), z = zoneAt(q.x, q.y + p.h * 0.3);
      const was = inside.get(p) ?? false;
      inside.set(p, !!z);
      if (!z) continue;
      if (z.kind === 'lava') { lava = z; continue; }
      // water: lift by displaced volume, soft drag, splash on the way in
      const frac = Math.min(1, Math.max(0.15, (q.y - z.top) / Math.max(10, p.h) + 0.5));
      const vol = b.mass() / Math.max(0.2, p.col.density());
      const buoy = (e as Ent & { buoy?: number }).buoy ?? 1;
      b.applyImpulse({ x: 0, y: -vol * 1.25 * buoy * g * frac * dt }, true);
      const v = b.linvel(), k = Math.max(0, 1 - 2.6 * dt);
      b.setLinvel({ x: v.x * k, y: v.y * k }, true); b.setAngvel(b.angvel() * k, true);
      if (!was) {
        const sp = Math.abs(v.y) * 50;
        if (sp > 120) { for (let i = 0; i < Math.min(8, sp / 60); i++) drip({ x: q.x + (Math.random() - 0.5) * 30, y: z.top - 4 }); if (sp > 260) sfx.splash(); }
        if (e instanceof Character) { e.splash(); e.soot = 0; }
      }
    }
    if (lava && (cool.get(e) ?? 0) < G.time) boing(e, lava);
  }
}

function boing(e: Ent, z: Zone) {
  cool.set(e, G.time + 0.9);
  const c = pos(e.main.body), mid = (z.x0 + z.x1) / 2;
  // up and out toward the nearer rim, a bit faster for buddies so they land outside
  const out = c.x < mid ? -1 : 1, up = 15 * Math.sqrt(G.S), side = 4.2 * Math.sqrt(G.S) * out;
  for (const p of e.parts) if (p.body.isDynamic()) p.body.setLinvel({ x: side, y: -up }, true);
  burst({ x: c.x, y: z.top }, 10, 'dot', 0x9a9a9a, 4);
  burst({ x: c.x, y: z.top }, 5, 'star', 0xffc21a, 4);
  sfx.boing();
  if (e instanceof Character) {
    e.soot = 14; e.surpriseT = 1.2; e.dizzy = 0;
    say(e, e.p.head, HOT[Math.floor(Math.random() * HOT.length)]); sfx.giggle(e.pitch * 1.25);
  }
}

/** drawn in front of things so whatever is in the tub looks inside it */
export function drawZones(t: number) {
  art.clear();
  const s = G.S, gy = G.H - G.FLOOR;
  for (const z of zones) {
    const water = z.kind === 'water';
    // liquid with a wobbly surface
    art.moveTo(z.x0, gy);
    for (let x = z.x0; x <= z.x1; x += 8) art.lineTo(x, z.top + Math.sin(x / 26 + t * (water ? 2.2 : 1.3)) * 3 * s);
    art.lineTo(z.x1, gy).closePath().fill({ color: water ? 0x3fa9ff : 0xff6a1a, alpha: water ? 0.55 : 0.92 });
    art.moveTo(z.x0, z.top);
    for (let x = z.x0; x <= z.x1; x += 8) art.lineTo(x, z.top + Math.sin(x / 26 + t * (water ? 2.2 : 1.3)) * 3 * s);
    art.stroke({ width: 5 * s, color: water ? 0xc8f0ff : 0xffd23a });
    // bubbles (water) or slow glowing blobs (lava)
    for (let i = 0; i < 6; i++) {
      const x = z.x0 + ((i * 97 + t * (water ? 30 : 12)) % (z.x1 - z.x0)), k = (t * 0.6 + i * 0.37) % 1;
      if (water) art.circle(x, gy - 6 * s - k * (gy - z.top - 12 * s), 3.5 * s).fill({ color: 0xffffff, alpha: 0.6 });
      else art.circle(x, z.top + 10 * s + (1 - k) * (gy - z.top - 20 * s) * 0.6, (4 + 4 * Math.sin(k * Math.PI)) * s).fill(0xffc21a);
    }
    // stone rims with a pixel brick pattern
    for (const r of z.rims) {
      const q = pos(r.body), w = r.w, h = r.h;
      art.rect(q.x - w / 2, q.y - h / 2, w, h).fill(water ? 0xb9c3cf : 0x8a7a88).stroke({ width: 4.5 * s, color: water ? 0x6b7686 : 0x4f4352 });
      for (let y = q.y - h / 2 + 14 * s; y < q.y + h / 2; y += 14 * s) art.moveTo(q.x - w / 2, y).lineTo(q.x + w / 2, y);
      art.stroke({ width: 3.5 * s, color: water ? 0x8d98a8 : 0x6a5c6c });
    }
    // a sign so kids know what's there: a drop or a little flame, painted on the left rim
    const r0 = pos(z.rims[0].body), sy = r0.y - z.rims[0].h / 2 - 26 * s;
    art.rect(r0.x - 2 * s, sy, 4 * s, 26 * s).fill(0x8a5d2c);
    if (water) art.circle(r0.x, sy - 6 * s, 10 * s).fill(0x3fa9ff).stroke({ width: 4 * s, color: 0x1f6fb8 });
    else art.poly([r0.x - 9 * s, sy + 2 * s, r0.x + 9 * s, sy + 2 * s, r0.x, sy - 20 * s]).fill(0xff6a1a).stroke({ width: 4 * s, color: 0xb33a12 });
  }
  void world;
}

/** rising smoke from sooty buddies */
export function sootPuffs(c: Character) {
  if (Math.random() < 0.05) { const h = pos(c.p.head.body); burst({ x: h.x, y: h.y - 20 * G.S }, 1, 'dot', 0x8a8a8a, 1); }
}
