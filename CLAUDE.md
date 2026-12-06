# Griffin Playground

Kid-friendly (ages 5-10), original physics sandbox. Keep it non-violent: no damage, blood
or weapons; reactions must be silly and reversible. Never copy names, art or characters
from existing games. No network calls, analytics, ads or third-party scripts at runtime.

- Build: `npm run build`. Smoke test: `npm run build && CHROME=/usr/bin/google-chrome npm run smoke`.
- Game code is in pixels; `src/physics.ts` converts to meters (PPM = 50).
- Buddy muscles use acceleration-based joint motors; held-toy arm control and balance are
  direct angular-velocity nudges in `Character.tick`. Retune with `tuneMuscles()` and check
  that buddies still stand at phone scale (G.S about 0.62).
- UI is picture-only with 76px targets; give every button an aria-label.
- Art is chunky pixel art: the park renders into a 1/G.PX texture (PX = 3) scaled up with
  nearest-neighbour. Keep strokes at least 3.5*s wide so outlines survive. Shelf icons are SVGs
  pixelated at boot by `pixelateIcons()`; speech bubbles stay crisp in `G.ui`.
- The park is wider than the screen: positions are world px (0..G.WW); the camera's left edge is
  G.camX (drag empty space, side arrows, or G.follow for a driving car). Input converts to world
  px in `local()`. Water and lava tubs live in `src/zones.ts` (lava only boings things out and
  makes buddies sooty; water floats things and washes soot off). Cars are in `src/car.ts`.
- Buddies have a small brain (`Character.think`): walk, sit, nap, wave, fetch nearby toys, only
  while free (never when held, dizzy, riding or floating). Sit/ride poses are joint motor
  targets (`poseTarget`), not velocity nudges. Four shapes (buddy, bean, stretch, robot) share
  the rig via `SHAPES`; `g0` is the feet-to-hips offset.
- Machines live in `src/machines.ts`: sources (battery, button, lever, timer) and things that react
  (lamp, fan, motor wheel with a wire). Wires, ropes and springs are `cords` in `src/game.ts`
  (undo keeps them); the hinge tool is a free `glueParts(..., 'hinge')`. Never change bodies inside
  a Rapier query callback (collect, then apply). Waving uses the shoulder motor target, not
  velocity nudges (nudges cartwheeled buddies); buddies only wave with empty hands.
- First-time help is `src/tutorial.ts` (ghost hand: drag a buddy, give a toy, ring the doorbell;
  remembered in localStorage). The park auto-saves to localStorage (`gp-save-v1`, local only) and
  restores when the screen size matches. Playground composites live in `src/playground.ts`.
- Flowing liquid lives in `src/liquid.ts`: water, lava and pebble drops are small frictionless Rapier balls
  (not Ents, own cap `dropCap()`, excluded from `roomFor` via `G.liquidN`), with neighbour stickiness, a
  gentle pull and a speed cap (no CCD). Tubs drink drops; buckets hold them and scoop from tubs; the tap
  (faucet) pours when tapped on or powered. Lava drops only boing and soot buddies; lava + water = steam + pebble.
