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
  for (const b of s0.buddies) if (b.headAboveHips < 30) fail(`${vp.name}: buddy not standing after settle ${JSON.stringify(b)}`);
  await page.screenshot({ path: `${OUT}/${vp.name}-1-start.png` });
  // drag and fling a buddy
  const c = await page.evaluate(() => { const { G, pos } = window.__gp; const b = G.ents.find((e) => e.kind === 'buddy'); return pos(b.p.chest.body); });
  await page.mouse.move(box.x + c.x, box.y + c.y); await page.mouse.down();
  for (let i = 0; i < 14; i++) { await page.mouse.move(box.x + c.x + i * 12, box.y + c.y - i * 16); await page.waitForTimeout(16); }
  await page.screenshot({ path: `${OUT}/${vp.name}-2-drag.png` });
  await page.mouse.up(); await page.waitForTimeout(2500);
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
  const t = await page.locator('[data-id=tidy]').boundingBox();
  await page.mouse.move(t.x + t.width / 2, t.y + t.height / 2); await page.mouse.down(); await page.waitForTimeout(1400); await page.mouse.up();
  const n0 = await page.evaluate(() => window.__gp.G.ents.length);
  await page.click('#bUndo'); await page.waitForTimeout(500);
  const n1 = await page.evaluate(() => window.__gp.G.ents.length);
  console.log(vp.name, 'tidy ->', n0, 'undo ->', n1);
  if (n0 > 2 || n1 < 5) fail(`${vp.name}: tidy/undo did not work (${n0} -> ${n1})`);
  const fps = await page.evaluate(() => window.__gp.G.app.ticker.FPS);
  console.log(vp.name, 'fps', Math.round(fps));
  if (errs.length) fail(`${vp.name}: page errors ${errs.join(' | ')}`);
  await page.close();
}
await browser.close(); server.close();
process.exit(failed ? 1 : 0);
