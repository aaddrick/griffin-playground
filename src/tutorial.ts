// A wordless helper for first-time players: a ghost hand shows three things to try, one at a
// time, and moves on when the child does it. 1) drag a buddy, 2) give a buddy a toy,
// 3) press the doorbell. It remembers (on this device only) once it has been finished.
import { G, Ent } from './game';
import { pos } from './physics';
import { Character } from './character';
import { ICONS } from './icons';

const KEY = 'gp-tutorial-done';
type Step = { anim: 'drag' | 'tap'; where: () => { x: number; y: number } | null; done: () => boolean };
let step = -1, flags = { grabbed: false, gave: false, rang: false };
let ghost: HTMLElement, stage: HTMLElement, timer = 0, lastSeek = -1e9;

/** events from the game: things the child did */
export const tutorial = {
  // each only counts while its own step is showing (a buddy might ring the bell on its own)
  grabbed() { if (step >= 0) flags.grabbed = true; },
  gave() { if (step >= 1) flags.gave = true; },
  rang() { if (step === 2) flags.rang = true; },
};

const center = (sel: string) => { const el = document.querySelector<HTMLElement>(sel); if (!el) return null; const r = el.getBoundingClientRect(); if (!r.width) return null; return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
/** a park position (world px) on screen, or null when it is outside the view */
function onScreen(e: Ent | null | undefined, part?: { body: import('./physics').RAPIER.RigidBody }) {
  if (!e || !e.alive) return null;
  const p = pos((part ?? e.main).body), r = stage.getBoundingClientRect(), x = p.x - G.camX;
  if (x < 20 || x > G.W - 20) return null;
  return { x: r.left + x, y: r.top + p.y };
}
const buddy = () => { let best: Character | null = null, bd = Infinity; for (const e of G.ents) if (e instanceof Character && !e.riding && e.popT <= 0) { const x = pos(e.p.chest.body).x - G.camX; if (x > 30 && x < G.W - 30) { const d = Math.abs(x - G.W * 0.35); if (d < bd) { bd = d; best = e; } } } return best as Character | null; };
/** no buddy in view: glide the camera to the nearest one (never point at a button that does nothing) */
function seekBuddy() {
  let best: Character | null = null, bd = Infinity; const mid = G.camX + G.W / 2;
  for (const e of G.ents) if (e instanceof Character && e.alive && !e.riding && e.popT <= 0 && !e.held) { const d = Math.abs(pos(e.p.chest.body).x - mid); if (d < bd) { bd = d; best = e; } }
  if (best && !G.follow) glideTo(pos(best.p.chest.body).x);
  return null;
}
function glideTo(x: number) {
  // at most every 4 s, so it never fights a child who is dragging the park around
  const now = performance.now(); if (now - lastSeek < 4000) return; lastSeek = now;
  G.camGoal = Math.max(0, Math.min(G.WW - G.W, x - G.W * 0.4)); }
const toBuddy = () => { const b = buddy(); return b ? onScreen(b, b.p.chest) : seekBuddy(); };
const TOYS = ['squirter', 'sword', 'wand', 'popper', 'maraca', 'horn', 'icecream', 'umbrella'];

const STEPS: Step[] = [
  { anim: 'drag', where: toBuddy, done: () => flags.grabbed },
  {
    anim: 'tap',
    where: () => {
      const toysTab = document.querySelector('[data-tab=toys]');
      if (toysTab?.getAttribute('aria-selected') !== 'true') return center('[data-tab=toys]');
      const pressed = document.querySelector<HTMLElement>('#tray [aria-pressed=true]')?.dataset.id;
      if (!pressed || !TOYS.includes(pressed)) return center('[data-id=squirter]');
      return toBuddy();
    },
    done: () => flags.gave,
  },
  {
    anim: 'tap',
    where: () => {
      const bell = G.ents.find((e) => e.kind === 'bell');
      const btn = bell ? G.ents.find((e) => e.kind === 'button' && Math.abs(pos(e.main.body).x - pos(bell.main.body).x) < 200 * G.S) : null;
      if (!btn) return null;
      // the hand tool presses buttons: point at it first if another tool is picked
      const tool = document.body.dataset.tool;
      if (tool && tool !== 'grab') return document.querySelector('[data-tab=hands]')?.getAttribute('aria-selected') === 'true' ? center('[data-id=grab]') : center('[data-tab=hands]');
      const at = onScreen(btn); if (!at && !G.follow) glideTo(pos(btn.main.body).x); return at;
    },
    done: () => flags.rang,
  },
];

function show(p: { x: number; y: number } | null, anim: Step['anim']) {
  if (!p) { ghost.classList.remove('on', 'drag', 'tap'); return; }
  ghost.style.setProperty('--x', `${p.x - 16}px`); ghost.style.setProperty('--y', `${p.y - 10}px`);
  ghost.classList.add('on'); ghost.classList.toggle('drag', anim === 'drag'); ghost.classList.toggle('tap', anim === 'tap');
}

function tick() {
  if (step < 0) return;
  while (step < STEPS.length && STEPS[step].done()) step++;
  if (step >= STEPS.length) { finish(); return; }
  show(STEPS[step].where(), STEPS[step].anim);
}
function finish() {
  step = -1; clearInterval(timer); ghost.classList.remove('on', 'drag', 'tap');
  try { localStorage.setItem(KEY, '1'); } catch { /* private mode: fine */ }
}

export function startTutorial(force = false) {
  ghost = document.getElementById('ghost')!; stage = document.getElementById('stage')!;
  ghost.innerHTML = ICONS.grab;
  let done = false; try { done = localStorage.getItem(KEY) === '1'; } catch { /* ignore */ }
  if (done && !force) return;
  flags = { grabbed: false, gave: false, rang: false }; step = 0;
  clearInterval(timer); timer = window.setInterval(tick, 200); tick();
}
export const tutorialStep = () => step;
