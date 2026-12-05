import './style.css';
import { Application, Container, Graphics } from 'pixi.js';
import { initPhysics, world, RAPIER, pos, toWorld } from './physics';
import { G, syncGfx, drawFx, drawBubbles, glues, makers } from './game';
import { Character, tuneMuscles } from './character';
import { Balloon, Bubble, Drop } from './items';
import { bindInput, applyGrabs, activeGrabs, input } from './input';
import { initScene, layoutScene, animateScene, rescue, starter } from './scene';
import { buildUI, tidyAll, showGhostHint, hideGhostHint } from './ui';

async function boot() {
  await initPhysics();
  const stage = document.getElementById('stage')!;
  const app = new Application();
  await app.init({ resizeTo: stage, backgroundAlpha: 0, antialias: true, resolution: Math.min(window.devicePixelRatio || 1, 2), autoDensity: true });
  stage.prepend(app.canvas);
  G.app = app;
  for (let i = 0; i < 6; i++) { const c = new Container(); G.layers.push(c); app.stage.addChild(c); }
  G.overlay = new Graphics(); G.fxG = new Graphics();
  G.layers[5].addChild(G.overlay, G.fxG);

  const resize = () => {
    const r = stage.getBoundingClientRect();
    if (Math.abs(r.width - G.W) < 1 && Math.abs(r.height - G.H) < 1 && G.ents.length) return;
    G.W = r.width; G.H = r.height; G.FLOOR = Math.max(40, Math.min(64, r.height * 0.1));
    G.S = Math.max(0.74, Math.min(1.1, Math.min(G.W / 980, G.H / 560)));
    G.maxBodies = G.W * G.H < 450000 ? 260 : 420;
    layoutScene();
  };
  initScene();
  resize();
  new ResizeObserver(() => { resize(); }).observe(stage);

  const hooks: RAPIER.PhysicsHooks = {
    filterContactPair(c1, c2) {
      const a = G.byCol.get(c1), b = G.byCol.get(c2);
      if (a && b && a.ent.group !== 0 && a.ent.group === b.ent.group) return null;
      return RAPIER.SolverFlags.COMPUTE_IMPULSE;
    },
    filterIntersectionPair() { return true; },
  };
  const eq = new RAPIER.EventQueue(true);

  bindInput(stage);
  buildUI(tidyAll);
  starter();
  const first = G.ents.find((e) => e instanceof Character) as Character | undefined;
  if (first) { const p = pos(first.p.chest.body); showGhostHint(p.x, p.y); }
  input.onGrabBuddy = hideGhostHint;

  const STEP = 1 / 60;
  let acc = 0;
  app.ticker.add((tk) => {
    const dtReal = Math.min(0.1, tk.deltaMS / 1000);
    if (!G.paused) {
      acc += dtReal;
      let n = 0;
      while (acc >= STEP && n < 4) {
        const dt = STEP * (G.slow ? 0.35 : 1);
        world.timestep = dt;
        G.time += dt;
        applyGrabs(dt);
        for (const e of [...G.ents]) if (e.alive) e.tick(dt);
        try { world.step(eq, hooks); } catch (err) {
          // the physics engine cannot recover from an internal panic: say oops and start fresh
          console.error(err); G.paused = true;
          const s = document.getElementById('stage'); if (s) s.classList.add('oops');
          setTimeout(() => location.reload(), 900); return;
        }
        eq.drainCollisionEvents((h1, h2, started) => {
          if (!started) return;
          const a = G.byCol.get(h1), b = G.byCol.get(h2); if (!a || !b) return;
          for (const [x, y] of [[a, b], [b, a]]) {
            if (x.ent instanceof Bubble && x.ent.alive) x.ent.touch(y);
            if (x.ent instanceof Drop && x.ent.alive) x.ent.hit(x, 0, y);
          }
        });
        eq.drainContactForceEvents((ev) => {
          const a = G.byCol.get(ev.collider1()), b = G.byCol.get(ev.collider2()); if (!a || !b) return;
          const f = ev.totalForceMagnitude();
          if (a.ent.alive) a.ent.hit(a, f, b);
          if (b.ent.alive) b.ent.hit(b, f, a);
        });
        rescue();
        acc -= STEP; n++;
      }
      if (n === 4) acc = 0;
    }
    syncGfx();
    const t = G.time;
    for (const e of G.ents) e.draw(t);
    drawOverlay();
    drawFx(); drawBubbles(); animateScene(t);
  });

  function drawOverlay() {
    const g = G.overlay; g.clear();
    for (const e of G.ents) if (e instanceof Balloon) e.drawRope(g);
    for (const gl of glues) {
      if (!gl.j.isValid()) continue;
      const p = toWorld(gl.a.body, gl.la);
      const col = gl.kind === 'axle' ? 0xffc21a : gl.kind === 'hinge' ? 0xa56bff : 0xfff1a8;
      g.circle(p.x, p.y, 5 * G.S).fill(col).stroke({ width: 1.5, color: 0x8a6d00, alpha: 0.6 });
    }
    for (const e of G.ents) for (const p of e.parts) if (p.pinned && p.gfx.visible) { const q = pos(p.body); g.circle(q.x, q.y, 7 * G.S).fill(0xff4f6d).stroke({ width: 2, color: 0xc43c2e }).circle(q.x - 2, q.y - 2, 2.2 * G.S).fill({ color: 0xffffff, alpha: 0.6 }); }
    for (const gr of activeGrabs()) {
      if (!gr.part.ent.alive || gr.fixed) continue;
      const a = toWorld(gr.part.body, gr.local);
      g.moveTo(a.x, a.y).lineTo(gr.target.x, gr.target.y).stroke({ width: 3, color: 0xffffff, alpha: 0.7 }).circle(gr.target.x, gr.target.y, 10).fill({ color: 0xffffff, alpha: 0.8 });
    }
  }

  // test hook (used by tests/smoke.mjs)
  (window as unknown as { __gp: unknown }).__gp = { G, world, makers, input, pos, tuneMuscles, RAPIER };
  document.body.dataset.ready = '1';
}

boot().catch((err) => {
  console.error(err);
  const s = document.getElementById('stage'); if (s) s.dataset.error = String(err);
});
