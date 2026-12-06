// Headless smoke test: serves dist/, plays a scripted session at desktop and
// phone sizes, and fails on any page error or broken physics.
// Usage: npm run build && npm run smoke   (needs Playwright + a Chrome/Chromium)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist');
const OUT = process.env.SHOTS || path.resolve(root, '../test-results');
fs.mkdirSync(OUT, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const f = path.join(root, decodeURIComponent(req.url.split('?')[0]).replace(/^\/$/, '/index.html'));
  if (!f.startsWith(root) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
}).listen(0);
const url = `http://127.0.0.1:${server.address().port}/`;
const { chromium } = await import('playwright-core');
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined });
let failed = false;
const fail = (m) => { console.error('FAIL', m); failed = true; };
const stats = (p) => p.evaluate(() => {
  const { G, pos } = window.__gp;
  const bud = G.ents.filter((e) => e.kind === 'buddy');
  return {
    ents: G.ents.length,
    nan: G.ents.some((e) => e.parts.some((q) => !Number.isFinite(q.body.translation().x) || !Number.isFinite(q.body.translation().y))),
    buddies: bud.map((b) => ({ x: Math.round(pos(b.p.chest.body).x), headAboveHips: Math.round(pos(b.p.hips.body).y - pos(b.p.head.body).y), tilt: +b.p.chest.body.rotation().toFixed(2), mood: b.mood(), items: b.hands.filter((h) => h.item).length })),
  };
});
for (const vp of [{ name: 'desktop', width: 1200, height: 760 }, { name: 'phone', width: 390, height: 780, touch: true }]) {
  const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height }, hasTouch: !!vp.touch });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(url);
  await page.waitForSelector('body[data-ready="1"]', { timeout: 20000 });
  await page.waitForTimeout(3000);
  const box = await page.locator('#stage').boundingBox();
  const s0 = await stats(page);
  console.log(vp.name, 'settled', JSON.stringify(s0));
  const standing = s0.buddies.filter((b) => b.headAboveHips >= 30).length;
  if (standing < Math.ceil(s0.buddies.length / 2)) fail(`${vp.name}: buddies not standing after settle ${JSON.stringify(s0.buddies)}`);
  await page.screenshot({ path: `${OUT}/${vp.name}-1-start.png` });
  // drag and fling a buddy
  const c = await page.evaluate(() => { const { G, pos } = window.__gp; const b = G.ents.find((e) => e.kind === 'buddy'); return pos(b.p.chest.body); });
  await page.mouse.move(box.x + c.x, box.y + c.y); await page.mouse.down();
  for (let i = 0; i < 14; i++) { await page.mouse.move(box.x + c.x + i * 12, box.y + c.y - i * 16); await page.waitForTimeout(16); }
  await page.screenshot({ path: `${OUT}/${vp.name}-2-drag.png` });
  await page.mouse.up(); await page.waitForTimeout(2500);
  // hand a sword to a buddy, swing it, and make sure they keep it
  await page.click('[data-tab=toys]'); await page.click('[data-id=sword]');
  const hb = await page.evaluate(() => { const { G, pos } = window.__gp; const b = G.ents.find((e) => e.kind === 'buddy' && !e.riding && !e.hands.some((h) => h.item) && pos(e.p.chest.body).x > G.camX + 20 && pos(e.p.chest.body).x < G.camX + G.W - 20); if (!b) return null; b.brainT = 99; b.setAct('idle'); const q = pos(b.p.chest.body); return { x: q.x - G.camX, y: q.y }; });
  if (hb) {
    await page.mouse.click(box.x + hb.x, box.y + hb.y);
    await page.click('[data-tab=hands]'); await page.click('[data-id=grab]');
    await page.waitForTimeout(800);
    const hb2 = await page.evaluate(() => { const { G, pos } = window.__gp; const b = G.ents.find((e) => e.kind === 'buddy' && e.hands.some((h) => h.item?.kind === 'sword')); if (!b) return null; b.brainT = 99; b.setAct('idle'); const q = pos(b.p.chest.body); return { x: q.x - G.camX, y: q.y }; });
    if (!hb2) fail(`${vp.name}: buddy did not take the sword`);
    else {
      await page.mouse.click(box.x + hb2.x, box.y + hb2.y); await page.waitForTimeout(2000);
      const kept = await page.evaluate(() => window.__gp.G.ents.some((e) => e.kind === 'buddy' && (e.hands.some((h) => h.item?.kind === 'sword') || e.keep.some((k) => k?.kind === 'sword'))));
      if (!kept) console.log(vp.name, 'sword state', await page.evaluate(() => JSON.stringify(window.__gp.G.ents.filter((e) => e.kind === 'sword').map((t) => ({ holder: !!t.holder, alive: t.alive })))));
      console.log(vp.name, 'sword kept after swing', kept);
      if (!kept) fail(`${vp.name}: sword dropped after a swing`);
    }
  }
  // spawn one of everything from every tab
  for (const tab of ['friends', 'toys', 'build']) {
    await page.click(`[data-tab=${tab}]`);
    const ids = await page.$$eval('#tray [data-id]', (bs) => bs.map((b) => b.dataset.id));
    let i = 0;
    for (const id of ids) {
      await page.click(`[data-id=${id}]`);
      await page.mouse.click(box.x + box.width * (0.08 + (i++ * 0.09) % 0.84), box.y + box.height * 0.25);
      await page.waitForTimeout(120);
    }
  }
  // use toys: tap the buddy holding the squirter
  await page.click('[data-tab=hands]'); await page.click('[data-id=grab]');
  const holder = await page.evaluate(() => { const { G, pos } = window.__gp; const b = G.ents.find((e) => e.kind === 'buddy' && e.hands.some((h) => h.item)); return b ? pos(b.p.chest.body) : null; });
  if (holder) { await page.mouse.click(box.x + holder.x, box.y + holder.y); } else fail(`${vp.name}: no buddy holding a toy`);
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${OUT}/${vp.name}-3-toys.png` });
  // pin, glue, poof
  await page.click('[data-id=pin]');
  const ballP = await page.evaluate(() => { const { G, pos } = window.__gp; const b = G.ents.find((e) => e.kind === 'ball'); return pos(b.main.body); });
  await page.mouse.click(box.x + ballP.x, box.y + ballP.y);
  await page.click('[data-id=grab]');
  await page.mouse.move(box.x + ballP.x, box.y + ballP.y); await page.mouse.down(); await page.mouse.move(box.x + ballP.x + 40, box.y - 400); await page.mouse.up();
  await page.click('[data-id=poof]');
  const bp = await page.evaluate(() => { const { G, pos } = window.__gp; const b = G.ents.find((e) => e.kind === 'buddy'); return pos(b.p.chest.body); });
  await page.mouse.click(box.x + bp.x, box.y + bp.y);
  await page.click('[data-tab=world]'); await page.click('[data-id=moon]'); await page.waitForTimeout(1500);
  await page.click('[data-id=float]'); await page.waitForTimeout(1500);
  await page.click('[data-id=earth]'); await page.waitForTimeout(3500);
  const s1 = await stats(page);
  console.log(vp.name, 'after play', JSON.stringify(s1));
  if (s1.nan) fail(`${vp.name}: NaN positions`);
  await page.screenshot({ path: `${OUT}/${vp.name}-4-after.png` });
  // hold to tidy, then undo
  const heldBefore = await page.evaluate(() => window.__gp.G.ents.filter((e) => e.kind === 'buddy' && e.hands.some((h) => h.item)).length);
  await page.locator('[data-id=tidy]').scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
  const t = await page.locator('[data-id=tidy]').boundingBox();
  await page.mouse.move(t.x + t.width / 2, t.y + t.height / 2); await page.mouse.down(); await page.waitForTimeout(1400); await page.mouse.up();
  const n0 = await page.evaluate(() => window.__gp.G.ents.length);
  await page.click('#bUndo'); await page.waitForTimeout(500);
  const n1 = await page.evaluate(() => window.__gp.G.ents.length);
  console.log(vp.name, 'tidy ->', n0, 'undo ->', n1);
  if (n0 > 2 || n1 < 5) fail(`${vp.name}: tidy/undo did not work (${n0} -> ${n1})`);
  // undo keeps links: the starter house stays glued and held toys stay held
  await page.waitForTimeout(1200);
  const links = await page.evaluate(() => { const { G } = window.__gp; return { held: G.ents.filter((e) => e.kind === 'buddy' && (e.hands.some((h) => h.item) || (e.popT > 0 && e.keep?.some(Boolean)))).length }; });
  console.log(vp.name, 'after undo', JSON.stringify(links));
  if (links.held < heldBefore) fail(`${vp.name}: undo lost held toys (${heldBefore} -> ${links.held})`);
  // regression: pinning a tied balloon and dragging it to the top must not freeze the park
  const bal = await page.evaluate(() => { const { G, pos } = window.__gp; const b = G.ents.find((e) => e.kind === 'balloon' && e.tied); return b ? pos(b.main.body) : null; });
  if (bal) {
    await page.click('[data-tab=hands]'); await page.click('[data-id=pin]'); await page.mouse.click(box.x + bal.x, box.y + bal.y);
    await page.click('[data-id=grab]');
    await page.mouse.move(box.x + bal.x, box.y + bal.y); await page.mouse.down();
    for (let i = 1; i <= 10; i++) { await page.mouse.move(box.x + bal.x, box.y + bal.y - i * 30); await page.waitForTimeout(30); }
    await page.mouse.up(); await page.waitForTimeout(800);
    const t0 = await page.evaluate(() => window.__gp.G.time); await page.waitForTimeout(500); const t1 = await page.evaluate(() => window.__gp.G.time);
    if (!(t1 > t0)) fail(`${vp.name}: park froze after dragging a pinned balloon`);
  }
  // clear the park and build a house one piece at a time
  await page.click('[data-tab=world]');
  await page.locator('[data-id=tidy]').scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
  const t2 = await page.locator('[data-id=tidy]').boundingBox();
  await page.mouse.move(t2.x + t2.width / 2, t2.y + t2.height / 2); await page.mouse.down(); await page.waitForTimeout(1400); await page.mouse.up();
  // build a house one piece at a time: pieces must hold still and glue up
  await page.click('[data-tab=build]');
  const gy = box.height - await page.evaluate(() => window.__gp.G.FLOOR);
  const S = await page.evaluate(() => window.__gp.G.S);
  const hx = box.width * 0.5;
  for (const [id, dx, dy] of [['floor', 0, -10], ['wall', -56, -90], ['wall', 56, -90], ['roof', 0, -175]]) {
    await page.click(`[data-id=${id}]`);
    await page.mouse.click(box.x + hx + dx * S, box.y + gy + dy * S);
  }
  await page.waitForTimeout(2000);
  const house = await page.evaluate(() => { const { G, pos } = window.__gp; const k = ['floor', 'wall', 'roof']; const ps = G.ents.filter((e) => k.includes(e.kind)).slice(-4).map((e) => e.main);
    return { frozen: ps.filter((p) => p.frozen).length, bottoms: ps.map((p) => Math.round(G.H - G.FLOOR - (pos(p.body).y + p.box.b))) }; });
  console.log(vp.name, 'house', JSON.stringify(house));
  if (house.frozen < 4) fail(`${vp.name}: house pieces did not hold still`);
  await page.screenshot({ path: `${OUT}/${vp.name}-1b-house.png` });
  // the wide park: drag empty sky to scroll, the side arrow, then water, lava and a car
  await page.click('[data-tab=hands]'); await page.click('[data-id=grab]');
  const cam0 = await page.evaluate(() => window.__gp.G.camX);
  await page.mouse.move(box.x + box.width * 0.85, box.y + 90); await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.5, box.y + 90, { steps: 6 }); await page.mouse.move(box.x + box.width * 0.15, box.y + 90, { steps: 6 }); await page.mouse.up();
  const cam1 = await page.evaluate(() => window.__gp.G.camX);
  await page.click('[data-mark=lmLava]'); await page.waitForTimeout(1200);
  const cam2 = await page.evaluate(() => window.__gp.G.camX);
  if (vp.name === 'desktop') { await page.click('#camL'); await page.waitForTimeout(900); }
  console.log(vp.name, 'scroll', Math.round(cam0), Math.round(cam1), Math.round(cam2));
  if (!(cam1 > cam0 + box.width * 0.4) || !(cam2 > cam1 + 20)) fail(`${vp.name}: the park did not scroll`);
  const wide = await page.evaluate(async () => {
    const { G, makers, pos, zones } = window.__gp; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const [pool, lava] = zones;
    const a = makers.buddy((pool.x0 + pool.x1) / 2, pool.top - 100);
    const b = makers.buddy((lava.x0 + lava.x1) / 2, lava.top - 40);
    const car = makers.car(pool.x0 - 330 * G.S, G.H - G.FLOOR - 60);
    await wait(900);
    const c = makers.buddy(pos(car.main.body).x, G.H - G.FLOOR - 160);
    car.seat(c); const x0 = pos(car.main.body).x; car.use();
    await wait(2200);
    const bx = pos(b.p.hips.body).x;
    return { wet: a.wet > 0, soot: b.soot > 0, outOfLava: bx < lava.x0 || bx > lava.x1, carMoved: Math.round(pos(car.main.body).x - x0), rider: !!car.rider, follow: G.follow === car,
      nan: G.ents.some((e) => e.parts.some((p) => !Number.isFinite(pos(p.body).x))) };
  });
  console.log(vp.name, 'wide', JSON.stringify(wide));
  if (!wide.wet) fail(`${vp.name}: pool did not splash a buddy`);
  if (!wide.soot || !wide.outOfLava) fail(`${vp.name}: lava did not boing a buddy out`);
  if (wide.carMoved < 60 || !wide.rider) fail(`${vp.name}: car did not drive with a rider`);
  if (wide.nan) fail(`${vp.name}: NaN after wide-park play`);
  await page.screenshot({ path: `${OUT}/${vp.name}-5-wide.png` });
  // buddies act on their own, and a parked rider sits still
  const brain = await page.evaluate(async () => {
    const { G, makers, pos } = window.__gp; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    G.follow = null; G.camX = 0;
    for (const e of G.ents) if (e.kind === 'car') e.dir = 0; // park every car so none bumps the test car
    const seen = new Set();
    const fresh = makers.buddy(G.W * 0.22, G.H - G.FLOOR - 130); fresh.brainT = 1.5; // a buddy on clear ground, free to choose
    for (let i = 0; i < 30; i++) { await wait(400); for (const b of G.ents) if (b.kind === 'buddy') seen.add(b.act); if (fresh.act === 'idle' && fresh.brainT > 1.5) fresh.brainT = 1.5; }
    for (const b of G.ents) if (b.kind === 'buddy') { b.brainT = 999; b.setAct('idle'); }
    // park the test car on a quiet patch: clear anything loose nearby so nothing bumps it
    const cx = G.W * 0.5;
    for (const e of [...G.ents]) if (e.kind !== 'ground' && e.kind !== 'house' && e.parts.length && Math.abs(pos(e.parts[0].body).x - cx) < 420 * G.S && !(e.kind === 'car' && e.rider) && !G.ents.some((c) => c.kind === 'car' && c.rider === e)) window.__gp.removeEnt(e);
    await wait(300);
    const car = makers.car(cx, G.H - G.FLOOR - 60); await wait(600);
    const r = makers.robot(cx, G.H - G.FLOOR - 150); car.seat(r); r.brainT = 999;
    await wait(1500);
    const sm = [];
    const who = []; for (let i = 0; i < 7; i++) { await wait(150); let f = 0, w = ''; const cv = car.main.body.linvel(); for (const p of r.parts) { if (!['hips', 'chest', 'head'].includes(p.role)) continue; const v = p.body.linvel(); const sp = Math.hypot(v.x - cv.x, v.y - cv.y); if (sp > f) { f = sp; w = p.role; } } sm.push(f); who.push(w + ':' + f.toFixed(1)); } // speed relative to the car
    const fast = sm.sort((a, b) => a - b)[3]; // median: one bump from a passing buddy is fine, constant buzzing is not
    const starter = G.ents.find((e) => e.kind === 'car' && e !== car && e.rider);
    const upright = !starter || pos(starter.rider.p.hips.body).y - pos(starter.rider.p.head.body).y > 30 * G.S;
    const si = upright ? null : ({ carRot: +starter.main.body.rotation().toFixed(2), x: Math.round(pos(starter.main.body).x), dir: starter.dir, chest: +starter.rider.p.chest.body.rotation().toFixed(2), hipsY: Math.round(pos(starter.rider.p.hips.body).y), headY: Math.round(pos(starter.rider.p.head.body).y) });
    return { acts: [...seen], riderMaxSpeed: +fast.toFixed(2), who: who.join(' '), carV: +Math.hypot(car.main.body.linvel().x, car.main.body.linvel().y).toFixed(2), seated: !!car.rider, starterUpright: upright, si };
  });
  console.log(vp.name, 'brain', JSON.stringify(brain));
  if (!brain.acts.some((a) => a !== 'idle')) fail(`${vp.name}: buddies never did anything on their own`);
  if (!brain.starterUpright) fail(`${vp.name}: the starter car's rider tipped over`);
  if (!brain.seated || brain.riderMaxSpeed > 2.5) fail(`${vp.name}: parked rider jitters or fell out`);
  // machines: a wire made with the real tool, signals, fan, button, rope, spring, pivot, and undo
  const mset = await page.evaluate(async () => {
    const { G, makers, pos, removeEnt } = window.__gp; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    for (const e of [...G.ents]) if (e.kind !== 'ground') removeEnt(e, { quiet: true });
    G.camX = 0; G.camGoal = NaN; G.follow = null;
    const S = G.S, fy = G.H - G.FLOOR;
    window.__m = { bat: makers.battery(60 * S, fy - 30 * S), lamp: makers.lamp(150 * S, fy - 30 * S) };
    await wait(800);
    const p = (e) => { const q = pos(e.main.body); return { x: q.x - G.camX, y: q.y }; };
    return { a: p(window.__m.bat), b: p(window.__m.lamp) };
  });
  await page.click('[data-tab=machines]'); await page.click('[data-id=wire]');
  await page.mouse.click(box.x + mset.a.x, box.y + mset.a.y); await page.waitForTimeout(150);
  await page.mouse.click(box.x + mset.b.x, box.y + mset.b.y); await page.waitForTimeout(400);
  const mach = await page.evaluate(async () => {
    const { G, makers, pos, cords, glues, addCord, glueParts, snapshot, restore, removeEnt } = window.__gp; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const S = G.S, fy = G.H - G.FLOOR, out = {}; const { bat, lamp } = window.__m;
    out.wired = cords.length === 1; out.lampLit = lamp.powered;
    bat.use(); await wait(200); out.lampOff = !lamp.powered; bat.use();
    const lev = makers.lever(240 * S, fy - 15 * S), mot = makers.motor(330 * S, fy - 30 * S);
    addCord('wire', lev.main, mot.main, { x: 240 * S, y: fy - 15 * S }, { x: 330 * S, y: fy - 30 * S });
    await wait(1500); const x0 = pos(mot.main.body).x; await wait(800); out.motorWaits = Math.abs(pos(mot.main.body).x - x0) < 10 * S;
    lev.use(); await wait(900); out.motorGoes = pos(mot.main.body).x - x0 > 40 * S;
    removeEnt(mot, { quiet: true }); removeEnt(lev, { quiet: true });
    const fan = makers.fan(80 * S, fy - 24 * S), fb = makers.battery(40 * S, fy - 25 * S), ball = makers.ball(170 * S, fy - 24 * S); await wait(400);
    const bx = pos(ball.main.body).x; addCord('wire', fan.main, fb.main, pos(fan.main.body), pos(fb.main.body)); await wait(1200);
    out.fanBlows = pos(ball.main.body).x - bx > 80 * S;
    for (const e of [fan, fb, ball]) removeEnt(e, { quiet: true });
    const btn = makers.button(400 * S, fy - 12 * S), l2 = makers.lamp(470 * S, fy - 30 * S); await wait(400);
    addCord('wire', btn.main, l2.main, pos(btn.main.body), pos(l2.main.body)); await wait(200);
    const up = !l2.powered; const blk = makers.block(400 * S, fy - 80 * S);
    let down = false; for (let i = 0; i < 20 && !down; i++) { await wait(100); down = l2.powered; }
    removeEnt(blk, { quiet: true }); let off = false; for (let i = 0; i < 15 && !off; i++) { await wait(100); off = !l2.powered; }
    out.button = up && down && off; if (!out.button) { const on = []; window.__gp.world.contactPairsWith(btn.main.col, (c2) => { const q = G.byCol.get(c2.handle); if (q) on.push(q.ent.kind); }); out.buttonInfo = [up, down, off, Math.round(pos(btn.main.body).x), +btn.main.body.rotation().toFixed(2), on.join('/')]; }
    const hb = makers.ball(600 * S, 200 * S), an = { x: 600 * S, y: 60 * S };
    const rc = addCord('rope', hb.main, G.ground, pos(hb.main.body), an); hb.main.body.setLinvel({ x: 6, y: 0 }, true);
    let maxd = 0; for (let i = 0; i < 10; i++) { await wait(100); const q = pos(hb.main.body); maxd = Math.max(maxd, Math.hypot(q.x - an.x, q.y - an.y)); }
    out.rope = maxd < rc.len + 6 * S;
    const sb = makers.block(760 * S, 220 * S), sa = { x: 760 * S, y: 80 * S };
    addCord('spring', sb.main, G.ground, pos(sb.main.body), sa); await wait(1500);
    out.spring = pos(sb.main.body).y - sa.y < 400 * S;
    const pl = makers.plank(900 * S, 300 * S); const pc = pos(pl.main.body); glueParts(pl.main, G.ground, pc, 'hinge');
    makers.ball(960 * S, 150 * S); let turn = 0; for (let i = 0; i < 20; i++) { await wait(100); turn = Math.max(turn, Math.abs(pl.main.body.rotation())); }
    out.pivot = turn > 0.15 && Math.hypot(pos(pl.main.body).x - pc.x, pos(pl.main.body).y - pc.y) < 10 * S;
    if (!out.pivot) out.pivotInfo = [+turn.toFixed(2), Math.round(Math.hypot(pos(pl.main.body).x - pc.x, pos(pl.main.body).y - pc.y))];
    const before = [cords.length, glues.length, G.ents.length];
    const keep = G.ents.filter((e) => e.kind !== 'ground'); const b = snapshot(keep); for (const e of keep) removeEnt(e, { quiet: true });
    restore(b); await wait(300);
    out.undo = JSON.stringify(before) === JSON.stringify([cords.length, glues.length, G.ents.length]);
    out.nan = G.ents.some((e) => e.parts.some((q) => !Number.isFinite(pos(q.body).x)));
    return out;
  });
  console.log(vp.name, 'machines', JSON.stringify(mach));
  for (const [k, v] of Object.entries(mach)) if (!k.endsWith('Info') && (k === 'nan' ? v : !v)) fail(`${vp.name}: machines check ${k}`);
  await page.screenshot({ path: `${OUT}/${vp.name}-6-machines.png` });
  // a wave says hi without tipping the buddy over (it used to cartwheel them)
  const wave = await page.evaluate(async () => {
    const { G, makers, pos, removeEnt } = window.__gp; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    for (const e of [...G.ents]) if (e.kind !== 'ground') removeEnt(e, { quiet: true });
    const b = makers.buddy(G.W * 0.5, G.H - G.FLOOR); b.brainT = 1e9; await wait(1500);
    const t = makers.sword(b.handPos(b.hands[1]).x, b.handPos(b.hands[1]).y); b.grab(t, b.hands[1]); await wait(600);
    b.wave(); const busyWaves = b.waveT > 0; b.drop(t); removeEnt(t, { quiet: true }); await wait(1200); // a buddy holding a toy doesn't wave
    let tilt = 0, sp = 0;
    const trace = [];
    for (let k = 0; k < 3; k++) { b.wave(); for (let i = 0; i < 30; i++) { await wait(50); for (const q of b.parts) { const v = q.body.linvel(); sp = Math.max(sp, Math.hypot(v.x, v.y)); } const a = b.p.chest.body.rotation(); tilt = Math.max(tilt, Math.abs(Math.atan2(Math.sin(a), Math.cos(a)))); if (i % 3 === 0) trace.push([k, i, +b.waveT.toFixed(1), Math.round(Math.atan2(Math.sin(a), Math.cos(a)) * 57), b.act, b.mood(), Math.round(pos(b.p.chest.body).x), Math.round(pos(b.p.chest.body).y), G.ents.length, G.gravMode, +b.muscle.toFixed(2)]); } }
    return { tiltDeg: Math.round(tilt * 57.3), speed: +sp.toFixed(1), S: +G.S.toFixed(2), busyWaves, trace: tilt > 1 ? trace : undefined };
  });
  console.log(vp.name, 'wave', JSON.stringify(wave));
  if (wave.tiltDeg > 60 || wave.speed > 10 || wave.busyWaves) fail(`${vp.name}: waving tipped the buddy over ${JSON.stringify(wave)}`);
  // the catalog: playground set, rocket, puppy, whoopee cushion, umbrella, hats, furniture, night
  const cat = await page.evaluate(async () => {
    const { G, makers, pos, removeEnt, snapshot, restore } = window.__gp; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    for (const e of [...G.ents]) if (e.kind !== 'ground') removeEnt(e, { quiet: true });
    G.camX = 0; const S = G.S, fy = G.H - G.FLOOR, o = {}, X = (i) => 150 * S + i * 320 * S;
    const sw = makers.swing(X(0), fy), ss = makers.seesaw(X(1), fy), sl = makers.slide(X(2), fy - 70 * S);
    const b = makers.buddy(X(2) - 70 * S, fy - 260 * S); b.brainT = 999;
    await wait(400); const bx = pos(b.p.hips.body).x;
    const sa = ss.plank.body.rotation(); ss.use({ x: X(1) - 50 * S, y: 0 }); await wait(600); o.seesaw = Math.abs(ss.plank.body.rotation() - sa) > 0.2;
    const s0 = pos(sw.seat.body).x; sw.use({ x: 0, y: 0 }); await wait(500); o.swing = Math.abs(pos(sw.seat.body).x - s0) > 15 * S;
    await wait(1500); o.slide = pos(b.p.hips.body).x - bx > 80 * S;
    for (const e of [...G.ents]) if (e.kind !== 'ground') removeEnt(e, { quiet: true });
    const rk = makers.rocket(X(1), fy - 40 * S); await wait(500); const ry = pos(rk.main.body).y; rk.use(); let top = ry;
    for (let i = 0; i < 15; i++) { await wait(100); top = Math.min(top, pos(rk.main.body).y); }
    o.rocket = ry - top > 150 * S && rk.chute; await wait(4500); o.rocketLands = pos(rk.main.body).y > fy - 80 * S;
    // a buddy glued to the rocket still gets a real ride up
    const rb = makers.buddy(X(1) + 40 * S, fy - 60 * S); rb.brainT = 999; await wait(800);
    window.__gp.glueParts(rb.p.chest, rk.main, pos(rk.main.body)); const ry2 = pos(rk.main.body).y; rk.use(); let top2 = ry2;
    let rv = 0; for (let i = 0; i < 20; i++) { await wait(100); top2 = Math.min(top2, pos(rk.main.body).y); rv = Math.max(rv, Math.hypot(rb.p.chest.body.linvel().x, rb.p.chest.body.linvel().y)); }
    o.rocketRider = ry2 - top2 > 100 * S; o.rocketRiderGentle = rv < 22; o.rocketRiderV = Math.round(rv); o.rocketRiderLift = Math.round(ry2 - top2); await wait(4500); removeEnt(rb, { quiet: true });
    const pup = makers.puppy(X(0), fy - 20 * S), bud = makers.bean(X(0) + 260 * S, fy); bud.brainT = 999; const px = pos(pup.main.body).x; await wait(3500);
    o.puppy = pos(pup.main.body).x - px > 40 * S;
    const wh = makers.whoopee(X(2), fy - 10 * S); await wait(300); makers.block(X(2), fy - 120 * S); await wait(800); o.whoopee = wh.cool > 0;
    const um = makers.umbrella(0, 0), ub = makers.buddy(X(3), 120 * S); ub.brainT = 999; await wait(50);
    um.main.body.setTranslation({ x: ub.handPos(ub.hands[1]).x / 50, y: ub.handPos(ub.hands[1]).y / 50 }, true); ub.grab(um, ub.hands[1]);
    let vmax = 0; for (let i = 0; i < 10; i++) { await wait(100); vmax = Math.max(vmax, ub.p.hips.body.linvel().y); } o.umbrella = vmax < 6;
    ub.setHat('crown'); o.hat = ub.acc === 'crown';
    for (const k of ['maraca', 'horn', 'icecream', 'beachball', 'bed', 'table', 'chair', 'stairs', 'wagon', 'bell']) makers[k](X(0) + Math.random() * X(3), fy - 150 * S);
    await wait(1200);
    const keep = G.ents.filter((e) => e.kind !== 'ground'), n = keep.length, bt = snapshot(keep); for (const e of keep) removeEnt(e, { quiet: true });
    restore(bt); await wait(800); o.undo = G.ents.filter((e) => e.kind !== 'ground').length === n;
    G.night = true; await wait(1200); o.night = G.dark > 0.5; G.night = false;
    o.nan = G.ents.some((e) => e.parts.some((q) => !Number.isFinite(pos(q.body).x)));
    return o;
  });
  console.log(vp.name, 'catalog', JSON.stringify(cat));
  for (const [k, v] of Object.entries(cat)) if (k === 'nan' ? v : !v) fail(`${vp.name}: catalog check ${k}`);
  await page.screenshot({ path: `${OUT}/${vp.name}-7-catalog.png` });
  // flowing water and lava: pours spread, a bucket holds and tips, scoops from the pool, lava + water = pebbles, lava boings
  const liq = await page.evaluate(async () => {
    const { G, makers, pos, removeEnt, zones, spill, drops, clearLiquid } = window.__gp; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    for (const e of [...G.ents]) if (e.kind !== 'ground') removeEnt(e, { quiet: true }); clearLiquid();
    G.follow = null; G.camGoal = NaN; G.camX = 0; const S = G.S, fy = G.H - G.FLOOR, X = G.W * 0.4, o = {};
    for (let i = 0; i < 60; i++) { spill('water', X + (i % 6) * 6 * S, 140 + Math.floor(i / 6) * 5 * S, 0, 40); if (i % 6 === 5) await wait(30); }
    await wait(2500); const xs = drops.map((d) => d.x); o.spreads = Math.max(...xs) - Math.min(...xs) > 100 * S;
    clearLiquid();
    const bk = makers.bucket(X, fy - 10 * S); await wait(600); const bp = pos(bk.main.body);
    for (let i = 0; i < 24; i++) { spill('water', bp.x + ((i % 4) - 1.5) * 8 * S, bp.y - 110 * S); await wait(40); }
    await wait(2000); const inB = drops.filter((d) => bk.holds(d)).length; o.bucketHolds = inB >= 12;
    bk.use(); await wait(2500); const inB2 = drops.filter((d) => bk.holds(d)).length; o.bucketTips = inB2 < inB / 2;
    removeEnt(bk, { quiet: true }); clearLiquid();
    // scoop: a bucket dipped in the pool fills up
    const pool = zones.find((z) => z.kind === 'water'); G.camX = Math.max(0, (pool.x0 + pool.x1) / 2 - G.W / 2);
    const sb = makers.bucket((pool.x0 + pool.x1) / 2, pool.top + 30 * S); await wait(1500); o.scoops = drops.filter((d) => sb.holds(d)).length >= 8;
    removeEnt(sb, { quiet: true }); clearLiquid(); G.camX = 0;
    // lava meets water: steam and pebbles
    for (let i = 0; i < 30; i++) { spill('water', X + (i % 6) * 6 * S, fy - 20 * S - Math.floor(i / 6) * 8 * S); }
    await wait(800); for (let i = 0; i < 12; i++) { spill('lava', X + 15 * S, 120 + i * 6 * S, 0, 40); await wait(30); }
    await wait(2500); o.pebbles = drops.some((d) => d.k === 'stone');
    clearLiquid();
    // lava never hurts: a buddy hops away sooty
    const b = makers.buddy(X, fy); b.brainT = 1e9; await wait(1200);
    for (let i = 0; i < 10; i++) { spill('lava', pos(b.p.head.body).x, pos(b.p.head.body).y - 50 * S); await wait(40); }
    let sooty = false; for (let i = 0; i < 30 && !sooty; i++) { await wait(100); sooty = b.soot > 0; } o.lavaSoots = sooty;
    o.lavaHarmless = b.alive && G.ents.filter((e) => e.kind === 'buddy').length === 1;
    removeEnt(b, { quiet: true }); clearLiquid();
    // a tap pours water when tapped on
    const f = makers.faucet(X, fy - 200 * S); f.use(); await wait(1200); o.faucet = drops.length > 10; f.use(); o.tapStays = Math.abs(pos(f.main.body).y - (fy - 200 * S)) < 2;
    // wired to a battery, the tap pours by itself
    clearLiquid(); const bat = makers.battery(X - 120 * S, fy - 30 * S); await wait(300);
    window.__gp.addCord('wire', bat.main, f.main, pos(bat.main.body), pos(f.main.body)); await wait(1200); o.tapWired = drops.length > 10;
    removeEnt(bat, { quiet: true }); clearLiquid();
    // a lifted bucket stays upright; a tap tips it toward the tapped side
    const ub = makers.bucket(X + 200 * S, fy - 10 * S); await wait(500);
    ub.main.body.setLinvel({ x: 3, y: -8 }, true); ub.main.body.setAngvel(4, true); await wait(700);
    o.bucketUpright = Math.abs(ub.main.body.rotation()) < 0.35;
    await wait(800); const uc = pos(ub.main.body); ub.use({ x: uc.x - 40 * S, y: uc.y }); await wait(600); o.tipsLeft = ub.main.body.rotation() < -0.8;
    removeEnt(ub, { quiet: true });
    removeEnt(f, { quiet: true });
    // the cap holds, and toys can still be made with lots of liquid about
    for (let i = 0; i < 500; i++) spill('water', 50 + (i % 40) * 14 * S, 60 + Math.floor(i / 40) * 12 * S);
    o.capped = drops.length <= (G.maxBodies < 300 ? 170 : 320); o.drops = drops.length;
    // full park: pouring lava still works (old drops are reused)
    for (let i = 0; i < 20; i++) spill('lava', G.W * 0.5, 80); o.pourWhenFull = drops.filter((d) => d.k === 'lava').length >= 15;
    await wait(1500); o.toyRoom = !!makers.ball(G.W * 0.5, 100);
    o.nan = drops.some((d) => !Number.isFinite(d.x));
    for (const bx of [0.3, 0.6]) { const nb = makers.buddy(G.W * bx, fy); nb.brainT = 1e9; } // friends for the checks that follow
    return o;
  });
  console.log(vp.name, 'liquid', JSON.stringify(liq));
  for (const [k, v] of Object.entries(liq)) if (k === 'nan' ? v : !v) fail(`${vp.name}: liquid check ${k}`);
  await page.screenshot({ path: `${OUT}/${vp.name}-8-liquid.png` });
  const fps = await page.evaluate(() => window.__gp.G.app.ticker.FPS);
  console.log(vp.name, 'fps', Math.round(fps));
  // the park is saved on this device and comes back after a reload
  const before = await page.evaluate(() => { dispatchEvent(new Event('pagehide')); return window.__gp.G.ents.filter((e) => e.kind !== 'ground').length; });
  await page.reload(); await page.waitForSelector('body[data-ready="1"]', { timeout: 20000 }); await page.waitForTimeout(1500);
  const after = await page.evaluate(() => window.__gp.G.ents.filter((e) => e.kind !== 'ground').length);
  const dropsBack = await page.evaluate(() => window.__gp.drops.length);
  console.log(vp.name, 'liquid restored', dropsBack);
  if (dropsBack < 50) fail(`${vp.name}: the liquid did not come back after a reload`);
  console.log(vp.name, 'saved', before, 'restored', after);
  if (Math.abs(after - before) > 2) fail(`${vp.name}: the park did not come back after a reload`);
  // tutorial: if the buddy was flung out of view, the camera glides to a buddy (no dead end)
  const tut = await page.evaluate(async () => {
    const { G, pos, removeEnt, startTutorial, tutorialStep, input } = window.__gp; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    G.follow = null; G.camGoal = NaN; G.camX = G.WW - G.W;
    for (const e of [...G.ents]) if (e.kind === 'buddy' && pos(e.p.chest.body).x > G.camX - 40) removeEnt(e, { quiet: true });
    startTutorial(true); input.onGrabBuddy(); await wait(2500);
    const inView = G.ents.some((e) => e.kind === 'buddy' && pos(e.p.chest.body).x > G.camX + 20 && pos(e.p.chest.body).x < G.camX + G.W - 20);
    const ghost = document.getElementById('ghost').classList.contains('on');
    // a hand-made save with far too many buddies never goes past the body cap
    const { restore, snapshot, world } = window.__gp; const bud = G.ents.find((e) => e.kind === 'buddy');
    const one = snapshot([bud]); const big = { specs: [], links: [] };
    for (let i = 0; i < 300; i++) big.specs.push({ ...one.specs[0], oid: 900000 + i, x: 100 + (i % 20) * 60, y: 100 });
    restore(big); const capped = world.bodies.len() - G.liquidN <= G.maxBodies;
    return { step: tutorialStep(), inView, ghost, cam: Math.round(G.camX), capped };
  });
  console.log(vp.name, 'tutorial seek', JSON.stringify(tut));
  if (!tut.capped) fail(`${vp.name}: restore went past the body cap`);
  if (tut.step !== 1 || !tut.inView || !tut.ghost) fail(`${vp.name}: tutorial did not bring a buddy into view`);
  if (errs.length) fail(`${vp.name}: page errors ${errs.join(' | ')}`);
  await page.close();
}
await browser.close(); server.close();
process.exit(failed ? 1 : 0);
