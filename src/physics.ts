// Thin wrapper over Rapier 2D. Game code works in screen pixels (y down);
// the physics world works in meters. PPM converts between them.
import RAPIER from '@dimforge/rapier2d-compat';
export { RAPIER };

export const PPM = 50;
export const G_BASE = 22; // m/s^2: a little "toy heavy" so throws feel snappy
export let world: RAPIER.World;

export async function initPhysics(): Promise<void> {
  await RAPIER.init();
  world = new RAPIER.World({ x: 0, y: G_BASE });
  world.timestep = 1 / 60;
}

export type Shape =
  | { t: 'box'; w: number; h: number; r?: number }
  | { t: 'ball'; r: number }
  | { t: 'capsule'; len: number; r: number }
  | { t: 'poly'; pts: number[] };

export interface BodyOpts {
  x: number; y: number; angle?: number; fixed?: boolean; shape: Shape;
  density?: number; friction?: number; restitution?: number;
  linDamp?: number; angDamp?: number; ccd?: boolean; sensor?: boolean; gravityScale?: number;
}

export function makeBody(o: BodyOpts): { body: RAPIER.RigidBody; col: RAPIER.Collider } {
  const bd = (o.fixed ? RAPIER.RigidBodyDesc.fixed() : RAPIER.RigidBodyDesc.dynamic())
    .setTranslation(o.x / PPM, o.y / PPM)
    .setRotation(o.angle ?? 0)
    .setLinearDamping(o.linDamp ?? 0.05)
    .setAngularDamping(o.angDamp ?? 0.4)
    .setCcdEnabled(!!o.ccd)
    .setGravityScale(o.gravityScale ?? 1);
  const body = world.createRigidBody(bd);
  const s = o.shape;
  let cd: RAPIER.ColliderDesc;
  switch (s.t) {
    case 'box': {
      const r = Math.max(0, Math.min(s.r ?? 0, s.w / 2 - 1, s.h / 2 - 1)) / PPM;
      cd = r > 0
        ? RAPIER.ColliderDesc.roundCuboid(s.w / 2 / PPM - r, s.h / 2 / PPM - r, r)
        : RAPIER.ColliderDesc.cuboid(s.w / 2 / PPM, s.h / 2 / PPM);
      break;
    }
    case 'ball': cd = RAPIER.ColliderDesc.ball(s.r / PPM); break;
    case 'capsule': cd = RAPIER.ColliderDesc.capsule(s.len / 2 / PPM, s.r / PPM); break;
    case 'poly': cd = RAPIER.ColliderDesc.convexHull(new Float32Array(s.pts.map((v) => v / PPM)))!; break;
  }
  cd.setDensity(o.density ?? 1)
    .setFriction(o.friction ?? 0.7)
    .setRestitution(o.restitution ?? 0.1)
    .setSensor(!!o.sensor)
    .setActiveHooks(RAPIER.ActiveHooks.FILTER_CONTACT_PAIRS)
    .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS | RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS)
    .setContactForceEventThreshold(40);
  const col = world.createCollider(cd, body);
  return { body, col };
}

export interface V { x: number; y: number }
export const pos = (b: RAPIER.RigidBody): V => { const t = b.translation(); return { x: t.x * PPM, y: t.y * PPM }; };
export const vel = (b: RAPIER.RigidBody): V => { const v = b.linvel(); return { x: v.x * PPM, y: v.y * PPM }; };
export const toM = (p: V) => ({ x: p.x / PPM, y: p.y / PPM });
export const rot = (v: V, a: number): V => ({ x: v.x * Math.cos(a) - v.y * Math.sin(a), y: v.x * Math.sin(a) + v.y * Math.cos(a) });
/** world px point -> body-local px point */
export const toLocal = (b: RAPIER.RigidBody, p: V): V => { const c = pos(b); return rot({ x: p.x - c.x, y: p.y - c.y }, -b.rotation()); };
/** body-local px point -> world px point */
export const toWorld = (b: RAPIER.RigidBody, l: V): V => { const c = pos(b), r = rot(l, b.rotation()); return { x: c.x + r.x, y: c.y + r.y }; };
export const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const finite = (b: RAPIER.RigidBody) => { const t = b.translation(); return Number.isFinite(t.x) && Number.isFinite(t.y); };
