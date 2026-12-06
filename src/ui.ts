// The toy shelf: picture-only buttons in eight tabs, plus undo, pause and sound.
import { ICONS } from './icons';
import { input, dropPick } from './input';
import { clearLiquid, saveLiquid } from './liquid';
import { G, doUndo, removeEnt, pushUndo, snapshot } from './game';
import { world, G_BASE } from './physics';
import { zones } from './zones';
import { sfx, setSound, soundOn, unlockAudio } from './sfx';

const TABS: { id: string; icon: string; label: string; items: [string, string][] }[] = [
  { id: 'hands', icon: 'tabHands', label: 'Hands', items: [['grab', 'Grab and throw'], ['pin', 'Stick in place'], ['glue', 'Glue together'], ['hinge', 'Spinny pivot'], ['rope', 'Rope'], ['spring', 'Spring'], ['poof', 'Poof']] },
  { id: 'friends', icon: 'tabFriends', label: 'Friends', items: [['buddy', 'Buddy'], ['bean', 'Little round buddy'], ['stretch', 'Tall buddy'], ['robot', 'Robot buddy'], ['puppy', 'Puppy'], ['duck', 'Rubber duck'], ['balloon', 'Balloon'], ['ball', 'Ball']] },
  { id: 'dress', icon: 'tabDress', label: 'Dress up', items: [['hatTop', 'Top hat'], ['hatCrown', 'Crown'], ['hatBeanie', 'Beanie'], ['hatFlower', 'Flower'], ['hatProp', 'Propeller hat'], ['hatBow', 'Bow'], ['hatOff', 'No hat']] },
  { id: 'toys', icon: 'tabToys', label: 'Toys', items: [['squirter', 'Water squirter'], ['sword', 'Foam sword'], ['wand', 'Bubble wand'], ['popper', 'Confetti popper'], ['maraca', 'Shaker'], ['horn', 'Honker'], ['icecream', 'Ice cream'], ['umbrella', 'Umbrella'], ['rocket', 'Rocket']] },
  { id: 'play', icon: 'tabPlay', label: 'Play', items: [['swing', 'Swing'], ['slide', 'Slide'], ['seesaw', 'See-saw'], ['pad', 'Bouncy pad'], ['beachball', 'Beach ball'], ['whoopee', 'Whoopee cushion'], ['cushion', 'Cushion'], ['car', 'Toy car'], ['wagon', 'Wagon'], ['bucket', 'Bucket']] },
  { id: 'build', icon: 'tabBuild', label: 'Build', items: [['block', 'Block'], ['plank', 'Plank'], ['wall', 'Wall'], ['floor', 'Floor'], ['roof', 'Roof'], ['window', 'Window'], ['door', 'Door'], ['stairs', 'Stairs'], ['ramp', 'Ramp'], ['bed', 'Bed'], ['table', 'Table'], ['chair', 'Chair']] },
  { id: 'machines', icon: 'tabMachines', label: 'Machines', items: [['wire', 'Wire'], ['battery', 'Battery'], ['button', 'Button'], ['lever', 'Lever'], ['timer', 'Blinker'], ['lamp', 'Lamp'], ['bell', 'Bell'], ['fan', 'Fan'], ['wheel', 'Wheel'], ['motor', 'Motor wheel'], ['faucet', 'Tap']] },
  { id: 'world', icon: 'tabWorld', label: 'World', items: [['water', 'Pour water'], ['lava', 'Pour lava'], ['earth', 'Earth gravity'], ['moon', 'Moon gravity'], ['float', 'Floaty'], ['slow', 'Slow motion'], ['night', 'Day and night'], ['tidy', 'Hold to tidy up']] },
];
const GRAV: Record<string, number> = { earth: 1, moon: 0.3, float: 0 };

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export function buildUI(onTidy: () => void) {
  const tabsEl = $('tabs'), tray = $('tray');
  let tab = 'friends';
  const btn = (id: string, label: string, cls = '') => `<button class="${cls}" data-id="${id}" aria-label="${label}" title="${label}">${ICONS[id] ?? ''}${id === 'tidy' ? '<svg class="ring" viewBox="0 0 48 48"><circle cx="24" cy="24" r="21"/></svg>' : ''}</button>`;
  tabsEl.innerHTML = TABS.map((t) => `<button role="tab" data-tab="${t.id}" aria-label="${t.label}" title="${t.label}">${ICONS[t.icon]}</button>`).join('');

  const renderTray = () => {
    const t = TABS.find((x) => x.id === tab)!;
    tray.innerHTML = t.items.map(([id, label]) => btn(id, label)).join('');
    tray.scrollLeft = 0;
    syncPressed();
    updateCue();
  };
  const syncPressed = () => {
    tabsEl.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
    tray.querySelectorAll<HTMLButtonElement>('[data-id]').forEach((b) => {
      const id = b.dataset.id!;
    dropPick(); // a half-made rope never stays stuck in the air
      let on = id === input.tool;
      if (id in GRAV) on = world.gravity.y === G_BASE * GRAV[id];
      if (id === 'slow') on = G.slow;
      if (id === 'night') on = G.night;
      if (id !== 'tidy') b.setAttribute('aria-pressed', String(on));
    });
  };
  const updateCue = () => { const more = tray.scrollWidth - tray.clientWidth - tray.scrollLeft > 8; $('shelf').classList.toggle('more', more); };
  tray.addEventListener('scroll', updateCue);
  new ResizeObserver(updateCue).observe(tray);

  tabsEl.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-tab]'); if (!b) return;
    unlockAudio(); tab = b.dataset.tab!; sfx.click(); renderTray();
  });

  tray.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-id]'); if (!b) return;
    unlockAudio();
    const id = b.dataset.id!;
    if (id in GRAV) { world.gravity = { x: 0, y: G_BASE * GRAV[id] }; G.gravMode = GRAV[id]; for (const e2 of G.ents) for (const p of e2.parts) p.body.wakeUp(); if (id === 'float') for (const e2 of G.ents) for (const p of e2.parts) if (!p.body.isFixed()) p.body.applyImpulse({ x: 0, y: -p.body.mass() * 1.5 }, true); sfx.sparkle(); }
    else if (id === 'slow') { G.slow = !G.slow; sfx.click(); }
    else if (id === 'night') { G.night = !G.night; sfx.sparkle(); }
    else if (id === 'tidy') { /* handled by hold */ }
    else { input.tool = id; sfx.click(); document.body.dataset.tool = id; }
    syncPressed();
  });

  // hold to tidy up: a ring fills, then everything goes (Undo brings it back)
  let holdStart = 0, raf = 0;
  const stopHold = () => { holdStart = 0; cancelAnimationFrame(raf); tray.querySelector<HTMLElement>('[data-id=tidy]')?.style.setProperty('--p', '0'); };
  tray.addEventListener('pointerdown', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-id=tidy]'); if (!b) return;
    holdStart = performance.now();
    const step = () => {
      if (!holdStart) return;
      const p = Math.min(1, (performance.now() - holdStart) / 1100);
      b.style.setProperty('--p', String(p));
      if (p >= 1) { stopHold(); onTidy(); return; }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  });
  for (const t of ['pointerup', 'pointerleave', 'pointercancel']) tray.addEventListener(t, stopHold);

  // header buttons
  const undoB = $('bUndo'), pauseB = $('bPause'), soundB = $('bSound');
  undoB.innerHTML = ICONS.undo; pauseB.innerHTML = ICONS.pause; soundB.innerHTML = ICONS.soundOn;
  G.onUndoChange = () => { undoB.toggleAttribute('disabled', G.undo.length === 0); };
  G.onUndoChange();
  undoB.onclick = () => { unlockAudio(); dropPick(); doUndo(); };
  pauseB.onclick = () => { dropPick(); G.paused = !G.paused; pauseB.innerHTML = G.paused ? ICONS.play : ICONS.pause; pauseB.setAttribute('aria-pressed', String(G.paused)); $('stage').classList.toggle('paused', G.paused); };
  soundB.onclick = () => { unlockAudio(); setSound(!soundOn()); soundB.innerHTML = soundOn() ? ICONS.soundOn : ICONS.soundOff; soundB.setAttribute('aria-pressed', String(soundOn())); if (soundOn()) sfx.pop(); };

  input.onFull = () => { const s = $('shelf'); s.classList.remove('full'); void s.offsetWidth; s.classList.add('full'); };
  renderTray();
}

export function tidyAll() {
  const liquid = saveLiquid(); clearLiquid();
  for (const e of [...G.ents]) if (e.kind === 'drop' || e.kind === 'bubble') removeEnt(e, { quiet: true });
  const keep = [...G.ents];
  const batch = snapshot(keep);
  batch.liquid = liquid; // Undo brings the water and lava back too
  for (const e of keep) removeEnt(e, { quiet: false });
  pushUndo(batch);
  sfx.sparkle();
}

/** big arrow buttons at the sides of the park: slide the view to see more of the world */
let camL: HTMLButtonElement, camR: HTMLButtonElement;
export function buildCamButtons() {
  const stage = $('stage');
  const mk = (id: string, label: string, dir: number) => {
    const b = document.createElement('button');
    b.id = id; b.className = 'cam'; b.setAttribute('aria-label', label); b.title = label; b.innerHTML = ICONS[id];
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    b.addEventListener('click', () => { G.follow = null; G.camGoal = Math.max(0, Math.min(G.WW - G.W, (Number.isFinite(G.camGoal) ? G.camGoal : G.camX) + dir * G.W * 0.75)); sfx.click(); });
    stage.appendChild(b); return b;
  };
  camL = mk('camL', 'Look left', -1); camR = mk('camR', 'Look right', 1);
  // landmark buttons: tap a picture to fly to that part of the park
  const nav = document.createElement('nav'); nav.id = 'marks'; nav.setAttribute('aria-label', 'Places');
  const spots: [string, string, () => number][] = [
    ['lmHome', 'Go home', () => 0],
    ['lmPool', 'Go to the pool', () => (zones[0].x0 + zones[0].x1) / 2 - G.W / 2],
    ['lmLava', 'Go to the lava pit', () => (zones[1].x0 + zones[1].x1) / 2 - G.W / 2],
    ['lmChest', 'Go to the treasure', () => G.WW - G.W],
  ];
  for (const [id, label, at] of spots) {
    const b = document.createElement('button'); b.className = 'mark'; b.dataset.mark = id; b.setAttribute('aria-label', label); b.title = label; b.innerHTML = ICONS[id];
    b.addEventListener('pointerdown', (e) => e.stopPropagation());
    b.addEventListener('click', () => { G.follow = null; G.camGoal = Math.max(0, Math.min(G.WW - G.W, at())); sfx.click(); });
    nav.appendChild(b); marks.push([b, at]);
  }
  stage.appendChild(nav);
}
const marks: [HTMLButtonElement, () => number][] = [];
export function updateCamButtons() {
  if (!camL) return;
  camL.classList.toggle('off', G.camX < 4); camR.classList.toggle('off', G.camX > G.WW - G.W - 4);
  let best: HTMLButtonElement | null = null, bd = Infinity;
  for (const [b, at] of marks) { const d = Math.abs(Math.max(0, Math.min(G.WW - G.W, at())) - G.camX); if (d < bd) { bd = d; best = b; } }
  for (const [b] of marks) b.classList.toggle('here', b === best && bd < G.W * 0.5);
}

