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
