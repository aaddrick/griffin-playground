// Pointer input: one finger per thing, several fingers at once. Grabbing pulls
// the touched point toward the finger with a soft spring, so letting go flings.
import { world, pos, toM, toLocal, toWorld, V, PPM, RAPIER } from './physics';
import { startPour, stopPour, poofLiquid } from './liquid';
import { G, Ent, Part, makers, removeEnt, gluesOf, glueParts, unglue, touching, roomFor, burst, confetti, cords, addCord, removeCord, Cord } from './game';
import { Character, Holdable, HAT_TOOLS } from './character';
import { giveTo, Toy, Balloon } from './items';
import { sfx, unlockAudio } from './sfx';
import { tutorial } from './tutorial';
import { seatNear } from './car';
import { BUILD_KINDS, place, release, groupOf, buildTouches } from './build';

export type Tool = 'grab' | 'pin' | 'glue' | 'poof' | string;
export const input = { tool: 'grab' as Tool, onFirstTouch: () => {}, onGrabBuddy: () => {}, onFull: () => {},
  /** the first end chosen with the wire, rope or spring tool */
  pick: null as { part: Part; at: V; tool: string; hold?: boolean } | null };
/** let go of the first end picked with a cord tool (it was held still while choosing the second) */
export function dropPick() {
  const pk = input.pick; input.pick = null;
  if (pk?.hold && pk.part.ent.alive && pk.part.body.isValid() && !pk.part.pinned && !pk.part.frozen) pk.part.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
}
const CORD_TOOLS = new Set(['wire', 'rope', 'spring']);
/** can this thing take a wire (machines, and motor wheels that then wait for power) */
const wireable = (e: Ent) => e.sig !== 0;
/** distance from p to the drawn line of a cord */
function cordAt(p: V, max: number): Cord | null {
  let best: Cord | null = null, bd = max;
  for (const c of cords) {
    const a = toWorld(c.a.body, c.la), b = toWorld(c.b.body, c.lb);
    const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy || 1;
    const f = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L));
    const d = Math.hypot(a.x + dx * f - p.x, a.y + dy * f - p.y);
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}

interface Grab { part: Part; local: V; target: V; sx: number; fixed: boolean; off: V; t0: number; start: V; moved: number; group?: { p: Part; off: V }[] }
const grabs = new Map<number, Grab>();
/** fingers dragging empty space scroll the park */
const pans = new Map<number, { sx: number; cam: number }>();
export const activeGrabs = () => [...grabs.values()];

/** NEEDED bodies per spawn kind, for the room check */
const COST: Record<string, number> = { buddy: 13, bean: 13, stretch: 13, robot: 13, wagon: 3, swing: 2, seesaw: 2, car: 3 };
const BUDDY_TOOLS = new Set(['buddy', 'bean', 'stretch', 'robot']);

export function partAt(p: V, slop = 14): Part | null {
  let best: Part | null = null;
  let body: Part | null = null;
  world.intersectionsWithPoint(toM(p), (c) => {
    const q = G.byCol.get(c.handle);
    if (q && q.ent.kind !== 'ground' && q.ent.kind !== 'drop' && q.gfx.visible && (!best || q.ent.layer >= best.ent.layer)) best = q;
    if (q && q.ent instanceof Character && q.gfx.visible) body = q;
    return true;
  });
  // a finger on a buddy's body moves the buddy, even where a held toy overlaps it
  const b0 = best as Part | null;
  if (b0 && body && (b0.ent as Ent & { holder?: unknown }).holder) return body;
  if (best) return best;
  // forgiving hit test for thin limbs and small toys
  const pr = world.projectPoint(toM(p), true, undefined, undefined, undefined, undefined, (c) => { const q = G.byCol.get(c.handle); return !!q && q.ent.kind !== 'ground' && q.ent.kind !== 'drop' && q.gfx.visible; });
  if (pr) { const d = Math.hypot(pr.point.x * PPM - p.x, pr.point.y * PPM - p.y); if (d <= slop) return G.byCol.get(pr.collider.handle) ?? null; }
  return null;
}

/** pointer position in world px (the camera scrolls the park sideways) */
function local(e: PointerEvent, el: HTMLElement): V { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left + G.camX, y: e.clientY - r.top }; }
const screenX = (e: PointerEvent, el: HTMLElement) => e.clientX - el.getBoundingClientRect().left;

export function bindInput(el: HTMLElement) {
  G.onEntRemoved = (e) => { for (const [id, g] of grabs) if (g.part.ent === e || g.group?.some((x) => x.p.ent === e)) grabs.delete(id); };
  let first = true;
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault(); unlockAudio();
    if (first) { first = false; input.onFirstTouch(); }
    const p = local(e, el); G.pointer = { ...p, active: true };
    try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    let part = partAt(p); const tool = input.tool;
    if (!CORD_TOOLS.has(tool) || (input.pick && input.pick.tool !== tool)) dropPick();

    // pour water or lava where the finger presses, for as long as it presses
    if (tool === 'water' || tool === 'lava') { startPour(e.pointerId, tool); return; }
    if (CORD_TOOLS.has(tool)) {
      const pk = input.pick;
      const ok = (q: Part | null) => !!q && (tool !== 'wire' || wireable(q.ent));
      // machine parts are small: a wire tap near one counts as on it
      if (tool === 'wire' && !ok(part)) {
        let best: Part | null = null, bd = 44 * G.S;
        for (const e of G.ents) if (wireable(e)) { const q = pos(e.main.body), d = Math.hypot(q.x - p.x, q.y - p.y) - e.main.r; if (d < bd) { bd = d; best = e.main; } }
        if (best) part = best;
      }
      if (!pk) {
        if (!part) { const c = cordAt(p, 16 * G.S); if (c && c.t === tool) { removeCord(c); sfx.pop(); burst(p, 4, 'dot', 0xffffff, 3); } return; }
        if (!ok(part)) { sfx.click(); return; }
        // hold a loose thing still while the second end is chosen (buddies keep their balance on their own)
        const hold = tool !== 'wire' && !part.body.isFixed() && !(part.ent instanceof Character);
        if (hold) { part.body.setBodyType(RAPIER.RigidBodyType.Fixed, true); }
        input.pick = { part, at: p, tool, hold }; sfx.click(); burst(p, 4, 'star', 0xffc21a, 2);
        return;
      }
      dropPick();
      // ropes and springs can hang from the sky: tap empty space for the second end
      const other = part ?? (tool === 'wire' ? null : G.ground);
      if (!other || !ok(other) || other.ent === pk.part.ent || !pk.part.ent.alive) { sfx.click(); return; }
      const same = cords.find((c) => c.t === tool && ((c.a === pk.part && c.b === other) || (c.b === pk.part && c.a === other)));
      if (same) { removeCord(same); sfx.pop(); return; }
      const at = tool === 'wire' ? pos(other.body) : p, from = tool === 'wire' ? pos(pk.part.body) : toWorld(pk.part.body, toLocal(pk.part.body, pk.at));
      // a buddy roped to the sky is lifted a little, so the rope makes a swing
      const lift = tool === 'rope' && other === G.ground && pk.part.ent instanceof Character ? 0.85 : 1;
      addCord(tool as Cord['t'], pk.part, other, from, at, Math.hypot(from.x - at.x, from.y - at.y) * lift);
      sfx.glue(); burst(at, 6, 'star', tool === 'wire' ? 0xffc21a : 0xc99a5f, 3);
      return;
    }
    if (HAT_TOOLS[tool]) {
      // dress up: tap a buddy to put this hat on (tapping with the same hat takes it off)
      if (part && part.ent instanceof Character) { const c = part.ent; c.setHat(c.acc === HAT_TOOLS[tool] ? 'none' : HAT_TOOLS[tool]); }
      else if (!part && tool === 'grab') return;
      return;
    }
    if (tool === 'hinge') {
      if (!part) return;
      // tapping an existing pivot takes it away
      const old = gluesOf(part).find((g) => g.free && Math.hypot(toWorld(g.a.body, g.la).x - p.x, toWorld(g.a.body, g.la).y - p.y) < 22 * G.S);
      if (old) { unglue(old); sfx.pop(); return; }
      // pivot onto whatever is behind the tap point, or onto the background (a spinner)
      let other: Part | null = null;
      world.intersectionsWithPoint(toM(p), (c) => { const q = G.byCol.get(c.handle); if (q && q !== part && q.ent.kind !== 'ground' && q.ent.kind !== 'drop' && !(q.ent === part.ent && q.ent instanceof Character)) other = q; return true; });
      if (!other) other = touching(part).find((q) => q.ent.kind !== 'drop' && !(q.ent === part.ent)) ?? null;
      if (!other || (other as Part).ent.kind === 'ground') other = G.ground;
      glueParts(part, other, p, 'hinge');
      sfx.glue(); burst(p, 6, 'star', 0xa56bff, 3);
      return;
    }

    if (tool === 'poof') {
      if (!part) { poofLiquid(p); return; }
      if (part.ent instanceof Character) part.ent.popAndReform();
      else if (part.ent.kind !== 'pad' || true) removeEnt(part.ent, { undoable: true });
      return;
    }
    if (tool === 'pin') {
      if (!part || part.ent.kind === 'pad') return;
      if (part.frozen) { release(part); sfx.boing(); burst(pos(part.body), 6, 'star', 0xffc21a, 3); return; }
      const fix = !part.pinned;
      part.body.setBodyType(fix ? RAPIER.RigidBodyType.Fixed : RAPIER.RigidBodyType.Dynamic, true);
      part.pinned = fix; sfx.click(); burst(pos(part.body), 3, 'star', 0xff4f6d, 2);
      return;
    }
    if (tool === 'glue') {
      if (!part) return;
      const near = [...new Set([...touching(part), ...(BUILD_KINDS.has(part.ent.kind) ? buildTouches(part) : [])])].filter((q) => !gluesOf(part).some((g) => g.a === q || g.b === q) && !(q.ent === part.ent && q.ent instanceof Character));
      if (near.length) { for (const q of near) glueParts(part, q); sfx.glue(); burst(pos(part.body), 6, 'dot', 0xfff1a8, 3); }
      else { const gs = gluesOf(part); if (gs.length) { gs.forEach(unglue); sfx.pop(); burst(pos(part.body), 4, 'dot', 0xffffff, 3); } else sfx.click(); }
      return;
    }
    if (tool !== 'grab' && makers[tool]) {
      if (part && giveTo(tool, part, p)) { sfx.spawn(); tutorial.gave(); return; }
      if (!part) {
        const need = COST[tool] ?? 1;
        if (!roomFor(need)) { sfx.full(); input.onFull(); return; }
        const y = Math.min(p.y, G.H - G.FLOOR - 30 * G.S);
        const e2 = BUDDY_TOOLS.has(tool) ? makers[tool](p.x, Math.min(p.y + 65 * G.S, G.H - G.FLOOR)) : makers[tool](p.x, tool === 'pad' ? p.y : Math.max(60, y));
        if (e2 instanceof Character) e2.greet();
        if (BUILD_KINDS.has(tool)) place(e2.main);
        sfx.spawn(); burst(p, 6, 'dot');
        return;
      }
      // tapping an existing thing with a spawn tool falls through to grabbing it
    }
    if (!part) {
      if (tool === 'grab') { pans.set(e.pointerId, { sx: screenX(e, el), cam: G.camX }); G.follow = null; G.camGoal = NaN; }
      return;
    }
    const g: Grab = { part, sx: screenX(e, el), local: toLocal(part.body, p), target: p, fixed: part.body.isFixed(), off: { x: pos(part.body).x - p.x, y: pos(part.body).y - p.y }, t0: performance.now(), start: p, moved: 0 };
    if (part.frozen) {
      g.group = groupOf(part).filter((q) => q.frozen).map((q) => ({ p: q, off: { x: pos(q.body).x - p.x, y: pos(q.body).y - p.y } }));
      for (const x of g.group) x.p.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true);
    }
    grabs.set(e.pointerId, g);
    if (part.ent instanceof Character) { input.onGrabBuddy(); part.ent.held++; part.ent.greet(); part.ent.idle = 0; }
  });

  el.addEventListener('pointermove', (e) => {
    const p = local(e, el); G.pointer = { ...p, active: true };
    const pan = pans.get(e.pointerId);
    if (pan) { G.camX = Math.max(0, Math.min(G.WW - G.W, pan.cam - (screenX(e, el) - pan.sx))); return; }
    const g = grabs.get(e.pointerId); if (!g) return;
    g.sx = screenX(e, el);
    if (!g.part.ent.alive || !g.part.body.isValid()) { grabs.delete(e.pointerId); return; }
    g.target = p; g.moved = Math.max(g.moved, Math.hypot(p.x - g.start.x, p.y - g.start.y));
    // pulling a held toy away takes it from the buddy
    const t = g.part.ent as Toy;
    if (t instanceof Toy && t.holder && g.moved > 18) t.holder.drop(t);
    // pulling a rider out of a car
    const c = g.part.ent;
    if (c instanceof Character && c.riding && g.moved > 18) c.riding.unseat(c);
    if (g.group) {
      // the move itself happens in applyGrabs, at a capped speed, so a held build never smacks things
    } else if (g.fixed && g.part.ent.kind !== 'ground') {
      const q = { x: p.x + g.off.x, y: Math.min(p.y + g.off.y, G.H - G.FLOOR - g.part.h / 2) };
      if (Number.isFinite(q.x) && Number.isFinite(q.y)) g.part.body.setTranslation(toM(q), true);
    }
  });

  const end = (e: PointerEvent) => {
    pans.delete(e.pointerId); stopPour(e.pointerId);
    const g = grabs.get(e.pointerId);
    if (e.pointerType !== 'mouse') G.pointer.active = false;
    if (!g) return;
    grabs.delete(e.pointerId);
    const ent = g.part.ent;
    if (ent instanceof Character) ent.held = Math.max(0, ent.held - 1);
    if (g.group) for (const x of g.group) if (x.p.ent.alive && x.p.frozen) { x.p.body.setBodyType(RAPIER.RigidBodyType.Fixed, true); x.p.body.setLinvel({ x: 0, y: 0 }, false); }
    if (!ent.alive) return;
    const quick = performance.now() - g.t0 < 280 && g.moved < 12;
    if (quick) { ent.use(g.target); return; }
    if (g.part.frozen && g.part.ent.alive) place(g.part);
    // drop a toy near a buddy's free hand and they grab it
    if (ent instanceof Toy && !ent.holder) handOff(ent);
    if (ent instanceof Character) seatNear(ent);
    if (ent instanceof Balloon && !ent.tied) {
      const hit = nearestHand(pos(ent.main.body), 60);
      if (hit) ent.tie(hit.c.hands[hit.i].part, hit.c.handPos(hit.c.hands[hit.i]));
    }
  };
  for (const t of ['pointerup', 'pointercancel'] as const) el.addEventListener(t, end);
  el.addEventListener('pointerleave', () => { G.pointer.active = false; });
}

function nearestHand(p: V, max: number) {
  let best: { c: Character; i: number } | null = null, bd = max;
  for (const e of G.ents) if (e instanceof Character && e.popT <= 0) e.hands.forEach((h, i) => { if (h.item) return; const hp = e.handPos(h); const d = Math.hypot(hp.x - p.x, hp.y - p.y); if (d < bd) { bd = d; best = { c: e, i }; } });
  return best as { c: Character; i: number } | null;
}
function handOff(t: Holdable) {
  const gp = toWorld(t.main.body, t.grip);
  const hit = nearestHand(gp, 55) ?? nearestHand(pos(t.main.body), 55);
  if (hit && hit.c.grab(t, hit.c.hands[hit.i])) tutorial.gave();
}

/** called every physics step: pull grabbed points toward fingers */
export function applyGrabs(dt: number) {
  for (const g of grabs.values()) {
    // carrying something to the screen edge scrolls the park, and the held thing comes along
    const edge = 56;
    if (g.sx < edge || g.sx > G.W - edge) { G.follow = null; G.camGoal = NaN; G.camX = Math.max(0, Math.min(G.WW - G.W, G.camX + (g.sx < edge ? -1 : 1) * 7 * G.S)); }
    g.target = { x: g.sx + G.camX, y: g.target.y };
    if (g.group) {
      const live = g.group.filter((x) => x.p.ent.alive && x.p.body.isValid());
      if (!live.length) continue;
      const lowest = Math.max(...live.map((x) => g.target.y + x.off.y + (x.p.box?.b ?? x.p.h / 2)));
      const want = { x: g.target.x, y: g.target.y + Math.min(0, G.H - G.FLOOR - lowest) };
      const now = { x: pos(live[0].p.body).x - live[0].off.x, y: pos(live[0].p.body).y - live[0].off.y };
      let dx = want.x - now.x, dy = want.y - now.y; const d = Math.hypot(dx, dy), cap = 9 * G.S; // about 5 m/s at most
      if (d > cap) { dx *= cap / d; dy *= cap / d; }
      if (Number.isFinite(dx) && Number.isFinite(dy)) for (const x of live) { const q = pos(x.p.body); x.p.body.setNextKinematicTranslation(toM({ x: q.x + dx, y: q.y + dy })); }
      continue;
    }
    const b = g.part.body;
    if (!g.part.ent.alive || !b.isValid()) continue;
    if (b.isFixed()) continue;
    const wp = toWorld(b, g.local);
    const c = pos(b), lv = b.linvel(), w = b.angvel();
    const rx = (wp.x - c.x) / PPM, ry = (wp.y - c.y) / PPM;
    const vp = { x: lv.x - w * ry, y: lv.y + w * rx };
    let dx = (g.target.x - wp.x) / PPM, dy = (g.target.y - wp.y) / PPM;
    const want = { x: dx * 14, y: dy * 14 };
    const sp = Math.hypot(want.x, want.y); if (sp > 40) { want.x *= 40 / sp; want.y *= 40 / sp; }
    const ent = g.part.ent;
    const m = ent instanceof Character ? ent.mass * 0.55 : ent instanceof Toy && ent.holder ? ent.holder.mass * 0.5 : b.mass();
    let ix = (want.x - vp.x) * m * 0.35, iy = (want.y - vp.y) * m * 0.35 - m * world.gravity.y * dt * 0.6;
    const im = Math.hypot(ix, iy), cap = m * 3; if (im > cap) { ix *= cap / im; iy *= cap / im; }
    if (Number.isFinite(ix) && Number.isFinite(iy)) b.applyImpulseAtPoint({ x: ix, y: iy }, toM(wp), true);
    dx = dy = 0;
  }
}
export { confetti };
