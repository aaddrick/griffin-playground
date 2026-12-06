import './style.css';
import { Application, Container, Graphics, RenderTexture, Sprite } from 'pixi.js';
import { initPhysics, world, RAPIER, pos, toWorld } from './physics';
import { G, syncGfx, drawFx, drawBubbles, glues, cords, addCord, glueParts, makers, snapshot, restore, removeEnt } from './game';
import { tuneMuscles } from './character';
import { Balloon, Bubble, Drop } from './items';
import { stepZones, drawZones, zones } from './zones';
import { initLiquid, stepLiquid, drawLiquid, saveLiquid, loadLiquid, lavaLights, drops, spill, clearLiquid } from './liquid';
import './car';
import './playground';
import { stepSignals, drawCords } from './machines';
import { bindInput, applyGrabs, activeGrabs, input } from './input';
import { initScene, layoutScene, animateScene, rescue, starter } from './scene';
import { pixelateIcons } from './icons';
import { buildUI, tidyAll, buildCamButtons, updateCamButtons } from './ui';
import { startTutorial, tutorial, tutorialStep } from './tutorial';

async function boot() {
  await initPhysics();
  const stage = document.getElementById('stage')!;
  const app = new Application();
  await app.init({ resizeTo: stage, backgroundAlpha: 0, antialias: false, resolution: Math.min(window.devicePixelRatio || 1, 2), autoDensity: true, roundPixels: true });
  stage.prepend(app.canvas);
  G.app = app;
  // Pixel art: the whole park is drawn into a small texture (one art pixel = G.PX screen px)
  // and blown up with nearest-neighbour scaling, so every asset shares one chunky pixel grid.
  const park = new Container();
  const rt = RenderTexture.create({ width: 102.4, height: 64, resolution: 1, scaleMode: 'nearest', antialias: false });
  const view = new Sprite(rt);
  G.ui = new Container();
  app.stage.addChild(view, G.ui);
  for (let i = 0; i < 6; i++) { const c = new Container(); G.layers.push(c); park.addChild(c); }
  G.overlay = new Graphics(); G.fxG = new Graphics();
  const nightG = new Graphics();
  G.layers[5].addChild(nightG, G.overlay, G.fxG);

  const resize = () => {
    const r = stage.getBoundingClientRect();
    if (Math.abs(r.width - G.W) < 1 && Math.abs(r.height - G.H) < 1 && G.ents.length) return;
    G.W = r.width; G.H = r.height; G.FLOOR = Math.max(40, Math.min(64, r.height * 0.1));
    G.S = Math.max(0.74, Math.min(1.1, Math.min(G.W / 980, G.H / 560)));
    G.maxBodies = G.W * G.H < 450000 ? 260 : 420;
    G.WW = Math.max(G.WW, Math.round(G.W * 2.6), Math.round(3600 * G.S));
    G.camX = Math.max(0, Math.min(G.WW - G.W, G.camX));
    rt.resize(Math.ceil(G.W / G.PX), Math.ceil(G.H / G.PX));
    park.scale.set(1 / G.PX); view.scale.set(G.PX);
    layoutScene();
  };
  initScene();
  initLiquid();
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
  await pixelateIcons();
  buildUI(tidyAll);
  buildCamButtons();
  resize(); // the shelf is built now, so the park has its real size
  // the park is saved on this device (never sent anywhere) and comes back next time,
  // as long as the screen is about the same size; otherwise a fresh starter park
  const SAVE = 'gp-save-v1';
  let restored = false, crashed = false;
  try {
    const raw = localStorage.getItem(SAVE);
    if (raw) { const sv = JSON.parse(raw); if (Math.abs(sv.S - G.S) < 0.02 && Math.abs(sv.H - G.H) < 40 && sv.batch?.specs?.length) { restore(sv.batch); loadLiquid(sv.liquid); restored = true; } }
  } catch (err) { console.warn('save not restored', err); /* a broken save just means a fresh park */ }
  if (!restored) starter();
  const save = () => { if (crashed) return; try { const keep = G.ents.filter((e) => e.kind !== 'ground' && e.kind !== 'drop' && e.kind !== 'bubble'); localStorage.setItem(SAVE, JSON.stringify({ S: G.S, H: G.H, batch: snapshot(keep), liquid: saveLiquid() })); } catch { /* storage full or off: fine */ } };
  setInterval(save, 15000); addEventListener('pagehide', save); document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  input.onGrabBuddy = tutorial.grabbed;
  startTutorial();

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
        stepZones(dt);
        stepLiquid(dt);
        stepSignals();
        for (const e of [...G.ents]) if (e.alive) e.tick(dt);
        try { world.step(eq, hooks); } catch (err) {
          // the physics engine cannot recover from an internal panic: say oops and start fresh
          // forget the save so a park that crashes is never loaded again
          console.error(err); G.paused = true; crashed = true; try { localStorage.removeItem(SAVE); } catch { /* ignore */ }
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
    drawNight(dtReal); drawOverlay();
    drawLiquid(t); drawZones(t); drawFx(); drawBubbles(); animateScene(t);
    moveCamera(); updateCamButtons();
    park.x = -Math.round(G.camX / G.PX); G.ui.x = -Math.round(G.camX / G.PX) * G.PX;
    app.renderer.render({ container: park, target: rt, clear: true, clearColor: [0, 0, 0, 0] });
  });

  function moveCamera() {
    // follow a driving car, or ease toward a goal set by the edge buttons
    if (G.follow && G.follow.alive) G.camGoal = pos(G.follow.main.body).x - G.W / 2;
    else G.follow = null;
    if (Number.isFinite(G.camGoal)) { G.camX += (G.camGoal - G.camX) * 0.12; if (Math.abs(G.camGoal - G.camX) < 1 && !G.follow) G.camGoal = NaN; }
    G.camX = Math.max(0, Math.min(G.WW - G.W, G.camX));
  }

  /** night: a deep blue wash with stars, and lit lamps glowing through it */
  function drawNight(dt: number) {
    G.dark += ((G.night ? 1 : 0) - G.dark) * Math.min(1, dt * 2.4); // eases in about a second, at any frame rate
    const g = nightG; g.clear();
    if (G.dark < 0.01) return;
    g.rect(G.camX - 10, 0, G.W + 20, G.H).fill({ color: 0x14183a, alpha: 0.55 * G.dark });
    for (let i = 0; i < 40; i++) { const x = ((i * 977) % 1000) / 1000 * G.W, y = ((i * 571) % 1000) / 1000 * G.H * 0.5; const tw = 0.5 + 0.5 * Math.sin(G.time * 2 + i); g.rect(G.camX + x, y, 3 * G.S, 3 * G.S).fill({ color: 0xffffff, alpha: G.dark * (0.4 + 0.6 * tw) }); }
    // lava drops glow warm in the dark
    if (G.dark > 0.05) for (const d of lavaLights()) g.circle(d.x, d.y, 40 * G.S).fill({ color: 0xff8a3d, alpha: 0.1 * G.dark });
    for (const e of G.ents) { const lit = (e as unknown as { glow?: number }).glow ?? 0; if (e.kind === 'lamp' && lit > 0.05) { const p = pos(e.main.body); g.circle(p.x, p.y - 6 * G.S, 120 * G.S).fill({ color: 0xfff3a0, alpha: 0.12 * lit * G.dark }).circle(p.x, p.y - 6 * G.S, 70 * G.S).fill({ color: 0xfff3a0, alpha: 0.18 * lit * G.dark }); } }
  }

  function drawOverlay() {
    const g = G.overlay; g.clear();
    for (const e of G.ents) if (e instanceof Balloon) e.drawRope(g);
    drawCords(g, G.time);
    // the first end picked with the wire, rope or spring tool: a ring and a line to the finger
    const pk = input.pick;
    if (pk && pk.part.ent.alive) {
      const a = pk.tool === 'wire' ? pos(pk.part.body) : pk.at, r = (14 + Math.sin(G.time * 8) * 3) * G.S;
      g.circle(a.x, a.y, r).stroke({ width: 4 * G.S, color: 0xffc21a });
      if (G.pointer.active || G.pointer.x >= 0) g.moveTo(a.x, a.y).lineTo(G.pointer.x, G.pointer.y).stroke({ width: 3.5 * G.S, color: 0xffffff, alpha: 0.6 });
    } else if (pk) input.pick = null;
    for (const gl of glues) {
      if (!gl.j.isValid()) continue;
      const p = toWorld(gl.a.body, gl.la);
      const col = gl.kind === 'axle' ? 0xffc21a : gl.kind === 'hinge' ? 0xa56bff : 0xfff1a8;
      g.circle(p.x, p.y, 5 * G.S).fill(col).stroke({ width: 3, color: 0x8a6d00, alpha: 0.6 });
    }
    for (const e of G.ents) for (const p of e.parts) if (p.pinned && p.gfx.visible) { const q = pos(p.body); g.circle(q.x, q.y, 7 * G.S).fill(0xff4f6d).stroke({ width: 3.2, color: 0xc43c2e }).circle(q.x - 2, q.y - 2, 2.2 * G.S).fill({ color: 0xffffff, alpha: 0.6 }); }
    for (const gr of activeGrabs()) {
      if (!gr.part.ent.alive || gr.fixed) continue;
      const a = toWorld(gr.part.body, gr.local);
      g.moveTo(a.x, a.y).lineTo(gr.target.x, gr.target.y).stroke({ width: 4.8, color: 0xffffff, alpha: 0.7 }).circle(gr.target.x, gr.target.y, 10).fill({ color: 0xffffff, alpha: 0.8 });
    }
  }

  // test hook (used by tests/smoke.mjs)
  (window as unknown as { __gp: unknown }).__gp = { zones, G, world, makers, input, pos, tuneMuscles, RAPIER, snapshot, restore, removeEnt, cords, glues, addCord, glueParts, startTutorial, tutorialStep, drops, spill, clearLiquid };
  document.body.dataset.ready = '1';
}

boot().catch((err) => {
  console.error(err);
  const s = document.getElementById('stage'); if (s) s.dataset.error = String(err);
});
