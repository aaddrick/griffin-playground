# Griffin Playground

An original, kid-friendly 2D physics sandbox for ages 5 to 10. Bouncy jointed buddies,
silly toys, houses and machines. Nothing breaks and nobody gets hurt: every reaction is
reversible (dizzy stars, wet drips, squash, giggles, pop into confetti and reform).

No ads, accounts, chat, analytics or network calls. Everything runs offline in the browser.

## Play

```sh
npm install
npm run dev        # http://localhost:5173
npm run build      # static site in dist/ (open from any static host or folder server)
```

## How it plays

The toy shelf is picture-only, in five tabs:

| Tab | What's inside |
| --- | --- |
| Hands | Grab and throw, Stick (pin in place), Glue, Poof |
| Friends | Buddy, ball, balloon, cushion, bouncy pad |
| Toys | Water squirter, foam sword, bubble wand, confetti popper |
| Build | Block, plank, wall, floor, roof, window, door, wheel, motor wheel |
| World | Earth, Moon and Floaty gravity, slow motion, hold-to-tidy |

- Pick something from Friends, Toys or Build, then tap the park to add it.
- Tap a toy onto a buddy (or drop it near their hand) and they hold it. Tap the buddy to use it.
- Glue joins whatever the tapped piece is touching. Wheels get an axle, doors get a hinge.
  Tap a glued piece again with Glue to unstick it. Glue a floor to the ground to anchor a house.
- Tap a motor wheel to switch it forward, backward or off.
- Poof pops a buddy into confetti and they come right back. Poofed things can be brought back with Undo.
- Several fingers can grab at once.

## Code map

| File | Role |
| --- | --- |
| `src/physics.ts` | Rapier 2D wrapper (pixels in game code, meters in physics) |
| `src/game.ts` | Entities, parts, glue joints, particles, speech bubbles, undo |
| `src/character.ts` | Buddy ragdolls: 13 parts, muscles, balance, moods, holding |
| `src/items.ts` | Props, building pieces, wheels, pad, balloons, toys, drops, bubbles |
| `src/input.ts` | Pointer tools, grabbing and throwing |
| `src/scene.ts` | Park background, ground, rescue, starting scene |
| `src/ui.ts`, `src/icons.ts` | Toy shelf and icons |
| `src/sfx.ts` | Generated sound effects (no audio files) |
| `tests/smoke.mjs` | Headless play-through at desktop and phone sizes |

Stack: TypeScript, Vite, PixiJS 8, Rapier 2D (`@dimforge/rapier2d-compat`).

## Test

```sh
npm run build && CHROME=/path/to/chrome npm run smoke
```

The smoke test plays a scripted session (drag and fling, spawn everything, use toys, pin,
glue, poof, gravity modes, hold-to-tidy and undo) and fails on page errors, NaN positions
or buddies that can't stand. Screenshots land in `test-results/`.
