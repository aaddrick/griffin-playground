// Building made easy for small hands: pieces appear held in place, snap onto
// the floor or the piece below, and glue themselves to what they touch.
// Stick (the pin tool) lets a whole glued build go, so it falls as one.
import { RAPIER, pos, toM, V } from './physics';
import { G, Part, glues, glueParts, gluesOf, burst } from './game';
import { sfx } from './sfx';

export const BUILD_KINDS = new Set(['block', 'plank', 'wall', 'floor', 'roof', 'window', 'door', 'ramp', 'slide', 'stairs']);
const FROZEN_KINDS = new Set(['block', 'plank', 'wall', 'floor', 'roof', 'window', 'slide', 'stairs']);

interface Box { l: number; r: number; t: number; b: number }
/** world bounds of an axis-aligned (unrotated) part */
export function wbox(p: Part, at?: V): Box {
  const c = at ?? pos(p.body), b = p.box ?? { l: -p.w / 2, r: p.w / 2, t: -p.h / 2, b: p.h / 2 };
  if (Math.abs(Math.sin(p.body.rotation())) > 0.3) { const r = Math.max(p.w, p.h) / 2; return { l: c.x - r, r: c.x + r, t: c.y - r, b: c.y + r }; }
  return { l: c.x + b.l, r: c.x + b.r, t: c.y + b.t, b: c.y + b.b };
}
const overlapX = (a: Box, b: Box) => Math.min(a.r, b.r) - Math.max(a.l, b.l);
const overlapY = (a: Box, b: Box) => Math.min(a.b, b.b) - Math.max(a.t, b.t);

function buildParts(except: Part): Part[] {
  const out: Part[] = [];
  for (const e of G.ents) if (e.alive && BUILD_KINDS.has(e.kind) && e.main !== except) out.push(e.main);
  return out;
}

/** move a freshly placed piece so it sits neatly on what is below it, and line up edges */
export function snap(p: Part) {
  const S = G.S, c = pos(p.body);
  const me = wbox(p, c);
  let dy = 0, dx = 0, best = 30 * S;
  // onto the ground
  const ground = G.H - G.FLOOR;
  if (Math.abs(me.b - ground) < best) { best = Math.abs(me.b - ground); dy = ground - me.b; }
  for (const q of buildParts(p)) {
    const o = wbox(q);
    if (overlapX(me, o) > 4 && Math.abs(me.b - o.t) < best) { best = Math.abs(me.b - o.t); dy = o.t - me.b; }
  }
  const moved = { l: me.l, r: me.r, t: me.t + dy, b: me.b + dy };
  // line up side edges with a piece we stand on or next to (walls on floor corners)
  let bx = 18 * S;
  for (const q of buildParts(p)) {
    const o = wbox(q);
    if (overlapY(moved, o) < -6 && Math.abs(moved.b - o.t) > 6) continue;
    for (const [a, b] of [[moved.l, o.l], [moved.r, o.r], [moved.l, o.r], [moved.r, o.l]] as const) if (Math.abs(a - b) < bx) { bx = Math.abs(a - b); dx = b - a; }
  }
  if (dx || dy) p.body.setTranslation(toM({ x: c.x + dx, y: c.y + dy }), true);
}

/** parts this one touches (bounds within a few px), including the ground */
export function buildTouches(p: Part): Part[] {
  const me = wbox(p), out: Part[] = [], pad = 5 * G.S;
  for (const q of buildParts(p)) {
    const o = wbox(q);
    if (overlapX(me, o) > -pad && overlapY(me, o) > -pad && (overlapX(me, o) > 2 || overlapY(me, o) > 2)) out.push(q);
  }
  if (Math.abs(me.b - (G.H - G.FLOOR)) < pad) out.push(G.ground);
  return out;
}

/** a new building piece: hold it still, snap it, glue it */
export function place(p: Part) {
  const kind = p.ent.kind;
  if (FROZEN_KINDS.has(kind)) { p.body.setBodyType(RAPIER.RigidBodyType.Fixed, true); p.frozen = true; }
  snap(p);
  const near = buildTouches(p).filter((q) => !gluesOf(p).some((g) => g.a === q || g.b === q));
  for (const q of near) if (!(q === G.ground && kind === 'door')) glueParts(p, q);
  if (near.length) { sfx.glue(); burst(pos(p.body), 5, 'dot', 0xfff1a8, 2); }
}

/** every part glued to this one, directly or through others (not the ground) */
export function groupOf(p: Part): Part[] {
  const seen = new Set<Part>([p]), todo = [p];
  while (todo.length) {
    const x = todo.pop()!;
    for (const g of glues) { const o = g.a === x ? g.b : g.b === x ? g.a : null; if (o && o !== G.ground && !seen.has(o)) { seen.add(o); todo.push(o); } }
  }
  return [...seen];
}

/** Stick on a held build: let the whole glued group go so it falls as one */
export function release(p: Part) {
  for (const q of groupOf(p)) if (q.frozen) { q.frozen = false; q.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true); }
}
