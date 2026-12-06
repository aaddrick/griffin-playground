// Picture-only toy shelf icons (inline SVG, original art).
const sv = (body: string) => `<svg viewBox="0 0 48 48" aria-hidden="true">${body}</svg>`;
export const ICONS: Record<string, string> = {
  lmHome: sv('<path d="M6 24L24 8l18 16" fill="#e8504a" stroke="#8a2a26" stroke-width="3" stroke-linejoin="round"/><rect x="11" y="23" width="26" height="18" fill="#fff1d6" stroke="#9c8a70" stroke-width="2.5"/><rect x="20" y="29" width="8" height="12" fill="#a56bff"/>'),
  lmPool: sv('<path d="M24 5C17 16 12 22 12 29a12 12 0 0024 0c0-7-5-13-12-24z" fill="#3fa9ff" stroke="#1f6fb8" stroke-width="3"/><rect x="17" y="24" width="4" height="7" fill="#c8f0ff"/>'),
  lmLava: sv('<path d="M24 4c3 9 12 13 12 25a12 12 0 01-24 0c0-6 3-9 5-12 1 4 3 6 5 6-1-8 0-14 2-19z" fill="#ff6a1a" stroke="#b33a12" stroke-width="3" stroke-linejoin="round"/><path d="M24 26c2 4 5 6 5 10a5 5 0 01-10 0c0-3 3-6 5-10z" fill="#ffd23a"/>'),
  lmChest: sv('<rect x="7" y="20" width="34" height="20" fill="#b0703a" stroke="#5e3a1a" stroke-width="3"/><path d="M7 20a8 8 0 018-8h18a8 8 0 018 8z" fill="#c98446" stroke="#5e3a1a" stroke-width="3"/><rect x="21" y="18" width="6" height="9" fill="#ffc21a" stroke="#a87a00" stroke-width="2"/>'),
  bean: sv('<rect x="11" y="26" width="26" height="15" rx="7" fill="#ffcf2a" stroke="#b88f00" stroke-width="2"/><circle cx="24" cy="17" r="12" fill="#ffcf2a" stroke="#b88f00" stroke-width="2"/><rect x="18" y="14" width="3.5" height="3.5" fill="#1f2a44"/><rect x="26.5" y="14" width="3.5" height="3.5" fill="#1f2a44"/><path d="M20 21q4 3 8 0" stroke="#1f2a44" stroke-width="2" fill="none"/><path d="M16 41v4M32 41v4" stroke="#b88f00" stroke-width="4" stroke-linecap="round"/>'),
  stretch: sv('<rect x="19" y="16" width="10" height="16" rx="4" fill="#22c3a6" stroke="#138a74" stroke-width="2"/><circle cx="24" cy="9" r="7" fill="#22c3a6" stroke="#138a74" stroke-width="2"/><rect x="20.5" y="7" width="2.5" height="2.5" fill="#1f2a44"/><rect x="25" y="7" width="2.5" height="2.5" fill="#1f2a44"/><path d="M19 19l-6 12M29 19l6 12M21 32v14M27 32v14" stroke="#138a74" stroke-width="3.5" stroke-linecap="round"/>'),
  robot: sv('<rect x="15" y="25" width="18" height="14" rx="2" fill="#9aa3b8" stroke="#5c6478" stroke-width="2"/><rect x="12" y="6" width="24" height="18" rx="3" fill="#9aa3b8" stroke="#5c6478" stroke-width="2"/><rect x="15" y="9" width="18" height="11" rx="2" fill="#dff6ff"/><rect x="18" y="12" width="3.5" height="3.5" fill="#1f2a44"/><rect x="26.5" y="12" width="3.5" height="3.5" fill="#1f2a44"/><path d="M24 6V2" stroke="#5c6478" stroke-width="2"/><circle cx="24" cy="2" r="2" fill="#ffc21a"/><path d="M15 28l-5 7M33 28l5 7M19 39v6M29 39v6" stroke="#5c6478" stroke-width="4" stroke-linecap="round"/>'),
  car: sv('<path d="M14 22l5-9h12l4 9" fill="#bff0ff" stroke="#2b2330" stroke-width="2.5" stroke-linejoin="round"/><rect x="4" y="21" width="40" height="12" rx="4" fill="#ff5d5d" stroke="#2b2330" stroke-width="2.5"/><circle cx="13" cy="35" r="6" fill="#2b2330"/><circle cx="35" cy="35" r="6" fill="#2b2330"/><circle cx="13" cy="35" r="2.5" fill="#d8dde8"/><circle cx="35" cy="35" r="2.5" fill="#d8dde8"/>'),
  duck: sv('<rect x="6" y="24" width="34" height="16" rx="8" fill="#ffd23a" stroke="#c78f00" stroke-width="2.5"/><circle cx="30" cy="18" r="9" fill="#ffd23a" stroke="#c78f00" stroke-width="2.5"/><rect x="37" y="17" width="8" height="5" fill="#ff8a3d"/><rect x="30" y="14" width="3.5" height="3.5" fill="#1f2a44"/>'),
  ramp: sv('<path d="M4 40h40V12z" fill="#ffc21a" stroke="#a87a00" stroke-width="2.5" stroke-linejoin="round"/><path d="M18 40v-7M30 40v-14" stroke="#a87a00" stroke-width="2"/>'),
  camL: sv('<path d="M30 8L12 24l18 16z" fill="#fff" stroke="#3a2e4a" stroke-width="3" stroke-linejoin="round"/>'),
  camR: sv('<path d="M18 8l18 16-18 16z" fill="#fff" stroke="#3a2e4a" stroke-width="3" stroke-linejoin="round"/>'),
  grab: sv('<path d="M15 27V13a3 3 0 016 0v9-13a3 3 0 016 0v13-11a3 3 0 016 0v12-7a3 3 0 016 0v13c0 8-6 13-13 13-6 0-10-3-13-9l-5-8a3 3 0 015-4z" fill="#ffd9b3" stroke="#c47a45" stroke-width="2.2" stroke-linejoin="round"/>'),
  pin: sv('<circle cx="24" cy="17" r="11" fill="#ff4f6d" stroke="#c43c2e" stroke-width="2.5"/><circle cx="20" cy="13" r="3.5" fill="#fff" opacity=".7"/><path d="M24 28v15" stroke="#777" stroke-width="3.5" stroke-linecap="round"/>'),
  glue: sv('<rect x="14" y="16" width="20" height="26" rx="6" fill="#fff6c9" stroke="#d1a800" stroke-width="2.5"/><path d="M19 16v-5h10v5" fill="#ff8a3d" stroke="#b35412" stroke-width="2.5"/><path d="M24 11V5" stroke="#b35412" stroke-width="3" stroke-linecap="round"/><circle cx="24" cy="29" r="4" fill="#ffc21a"/>'),
  poof: sv('<g fill="#ffc21a" stroke="#d99a00" stroke-width="1.8"><path d="M24 4l4 11 11 4-11 4-4 11-4-11-11-4 11-4z"/><path d="M38 31l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/></g><rect x="7" y="34" width="5" height="5" fill="#3fa9ff" transform="rotate(20 9 36)"/><rect x="34" y="6" width="4" height="4" fill="#ff5d8f"/>'),
  buddy: sv('<rect x="16" y="24" width="16" height="16" rx="6" fill="#ff5d8f" stroke="#b8325f" stroke-width="2"/><circle cx="24" cy="15" r="10" fill="#ff5d8f" stroke="#b8325f" stroke-width="2"/><circle cx="20.5" cy="14" r="3" fill="#fff"/><circle cx="27.5" cy="14" r="3" fill="#fff"/><circle cx="21" cy="14.5" r="1.5" fill="#1f2a44"/><circle cx="28" cy="14.5" r="1.5" fill="#1f2a44"/><path d="M20 19q4 3.5 8 0" stroke="#1f2a44" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M16 27l-5 8M32 27l5 8M20 40v5M28 40v5" stroke="#b8325f" stroke-width="4" stroke-linecap="round"/>'),
  ball: sv('<circle cx="24" cy="24" r="16" fill="#3fa9ff"/><path d="M8 24h32M24 8c-7 9-7 23 0 32" stroke="#fff" stroke-width="3.5" fill="none"/>'),
  balloon: sv('<ellipse cx="24" cy="18" rx="12" ry="14" fill="#a56bff"/><ellipse cx="19" cy="13" rx="3.5" ry="5" fill="#fff" opacity=".5"/><path d="M24 32q-4 6 0 12" stroke="#666" stroke-width="2" fill="none"/>'),
  cushion: sv('<rect x="6" y="18" width="36" height="16" rx="8" fill="#ffb3c7" stroke="#c46b85" stroke-width="2.5"/><circle cx="24" cy="26" r="2" fill="#c46b85"/>'),
  pad: sv('<rect x="5" y="27" width="38" height="10" rx="5" fill="#6fdc3a" stroke="#3f8f22" stroke-width="2.5"/><path d="M13 21l4-8 4 8M27 21l4-8 4 8" stroke="#3f8f22" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'),
  squirter: sv('<rect x="7" y="16" width="30" height="12" rx="5" fill="#3fa9ff" stroke="#1f6fb8" stroke-width="2.2"/><rect x="11" y="25" width="8" height="12" rx="3" fill="#ffc21a" stroke="#c78f00" stroke-width="2"/><circle cx="35" cy="13" r="2.5" fill="#5cc4ff"/><circle cx="41" cy="18" r="2.5" fill="#5cc4ff"/><circle cx="43" cy="11" r="2" fill="#5cc4ff"/>'),
  sword: sv('<rect x="18" y="20" width="27" height="8" rx="4" fill="#2fd6b8" stroke="#16907a" stroke-width="2" transform="rotate(-35 24 24)"/><rect x="5" y="22" width="12" height="7" rx="3" fill="#ff8a3d" stroke="#b35412" stroke-width="2" transform="rotate(-35 24 24)"/>'),
  wand: sv('<rect x="6" y="28" width="22" height="5" rx="2.5" fill="#ff5d8f" transform="rotate(-30 17 30)"/><circle cx="32" cy="17" r="8" fill="none" stroke="#a56bff" stroke-width="3.5"/><circle cx="40" cy="7" r="4" fill="#cfefff" stroke="#fff" stroke-width="1.5"/><circle cx="44" cy="15" r="2.5" fill="#cfefff" stroke="#fff"/>'),
  popper: sv('<path d="M8 30l6 8 22-14-14-16z" fill="#ffc21a" stroke="#c78f00" stroke-width="2.2" stroke-linejoin="round"/><rect x="34" y="6" width="4" height="4" fill="#ff5d8f"/><rect x="40" y="14" width="4" height="4" fill="#3fa9ff"/><rect x="30" y="2" width="3" height="3" fill="#6fdc3a"/>'),
  block: sv('<rect x="8" y="8" width="32" height="32" rx="4" fill="#e8674a" stroke="#9c3220" stroke-width="2.5"/><path d="M9 19h30M9 29h30M24 9v10M16 19v10M32 19v10M24 29v10" stroke="#9c3220" stroke-width="1.8" opacity=".7"/>'),
  plank: sv('<g transform="rotate(-28 24 24)"><rect x="2" y="19" width="44" height="10" rx="2" fill="#e0b070" stroke="#8a5d2c" stroke-width="2.5"/><path d="M8 23h14M27 26h12" stroke="#8a5d2c" stroke-width="2"/></g>'),
  wall: sv('<rect x="18" y="4" width="12" height="40" rx="3" fill="#fff1d6" stroke="#a88b55" stroke-width="2.5"/><path d="M19 14h10M19 24h10M19 34h10" stroke="#a88b55" stroke-width="1.5" opacity=".6"/>'),
  floor: sv('<rect x="6" y="10" width="5" height="18" fill="#f3e6d0" stroke="#9c8a70" stroke-width="2"/><rect x="37" y="10" width="5" height="18" fill="#f3e6d0" stroke="#9c8a70" stroke-width="2"/><rect x="2" y="28" width="44" height="14" fill="#9a6538" stroke="#5e3a1a" stroke-width="2.5"/><path d="M13 29v12M24 29v12M35 29v12" stroke="#5e3a1a" stroke-width="2"/>'),
  roof: sv('<path d="M4 36h40L24 10z" fill="#e8504a" stroke="#9c2a25" stroke-width="2.5" stroke-linejoin="round"/>'),
  window: sv('<rect x="9" y="9" width="30" height="30" rx="4" fill="#bfe8ff" stroke="#fff" stroke-width="3.5"/><path d="M24 9v30M9 24h30" stroke="#fff" stroke-width="3"/><rect x="9" y="9" width="30" height="30" rx="4" fill="none" stroke="#7ab8db" stroke-width="1.5"/>'),
  door: sv('<rect x="15" y="4" width="18" height="40" rx="3" fill="#9b5de5" stroke="#5f2fa3" stroke-width="2.5"/><circle cx="28" cy="25" r="2.5" fill="#ffc21a"/>'),
  wheel: sv('<circle cx="24" cy="24" r="17" fill="#3b3f4a"/><circle cx="24" cy="24" r="10" fill="#d8dde8"/><path d="M24 14v20M14 24h20" stroke="#9aa3b8" stroke-width="2.5"/>'),
  motor: sv('<circle cx="24" cy="24" r="17" fill="#3b3f4a"/><circle cx="24" cy="24" r="10" fill="#ff8a3d"/><path d="M37 15a15 15 0 010 18" stroke="#ffc21a" stroke-width="3.5" fill="none"/><path d="M33 33l5 2 1-6" fill="#ffc21a"/>'),
  earth: sv('<circle cx="24" cy="24" r="17" fill="#3fa9ff"/><path d="M12 18c5-2 7 3 12 1s6 4 3 8-8 1-10 6M28 36c3-2 6-1 8-4" stroke="#6fdc3a" stroke-width="5" fill="none" stroke-linecap="round"/>'),
  moon: sv('<circle cx="24" cy="24" r="17" fill="#dfe4f0" stroke="#9aa3b8" stroke-width="2"/><circle cx="18" cy="19" r="4" fill="#bfc6d6"/><circle cx="29" cy="29" r="5" fill="#bfc6d6"/><circle cx="31" cy="15" r="2.5" fill="#bfc6d6"/>'),
  float: sv('<circle cx="17" cy="28" r="9" fill="#cfefff" stroke="#7ab8db" stroke-width="2"/><circle cx="32" cy="16" r="7" fill="#cfefff" stroke="#7ab8db" stroke-width="2"/><circle cx="34" cy="35" r="5" fill="#cfefff" stroke="#7ab8db" stroke-width="2"/><path d="M14 25a4 4 0 014-3" stroke="#fff" stroke-width="2" fill="none"/>'),
  slow: sv('<ellipse cx="24" cy="30" rx="15" ry="9" fill="#9be15d" stroke="#4f9a1f" stroke-width="2.5"/><path d="M13 28q11-18 22 0" fill="#c58a4a" stroke="#8a5d2c" stroke-width="2.5"/><circle cx="41" cy="27" r="4" fill="#9be15d" stroke="#4f9a1f" stroke-width="2.5"/>'),
  tidy: sv('<path d="M11 40l6-20h14l6 20z" fill="#ffc21a" stroke="#c78f00" stroke-width="2.5" stroke-linejoin="round"/><path d="M24 20V5" stroke="#8a5d2c" stroke-width="4" stroke-linecap="round"/><path d="M16 30v8M24 30v8M32 30v8" stroke="#c78f00" stroke-width="2"/>'),
  undo: sv('<path d="M18 12L8 21l10 9" stroke="currentColor" stroke-width="4.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M9 21h17a11 11 0 010 22h-6" stroke="currentColor" stroke-width="4.5" fill="none" stroke-linecap="round"/>'),
  pause: sv('<rect x="12" y="9" width="8" height="30" rx="3" fill="currentColor"/><rect x="28" y="9" width="8" height="30" rx="3" fill="currentColor"/>'),
  play: sv('<path d="M14 8l24 16-24 16z" fill="currentColor" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>'),
  soundOn: sv('<path d="M6 18h8l10-8v28l-10-8H6z" fill="currentColor"/><path d="M30 16c4 4 4 12 0 16M35 11c7 7 7 19 0 26" stroke="currentColor" stroke-width="3.5" fill="none" stroke-linecap="round"/>'),
  soundOff: sv('<path d="M6 18h8l10-8v28l-10-8H6z" fill="currentColor"/><path d="M31 18l10 12M41 18L31 30" stroke="currentColor" stroke-width="3.5" stroke-linecap="round"/>'),
  tabFriends: sv('<circle cx="17" cy="16" r="9" fill="#ff5d8f"/><circle cx="32" cy="19" r="8" fill="#3fa9ff"/><rect x="9" y="25" width="16" height="17" rx="6" fill="#ff5d8f"/><rect x="25" y="27" width="14" height="15" rx="6" fill="#3fa9ff"/><circle cx="14" cy="15" r="2" fill="#fff"/><circle cx="20" cy="15" r="2" fill="#fff"/><circle cx="30" cy="18" r="2" fill="#fff"/><circle cx="35" cy="18" r="2" fill="#fff"/>'),
  tabToys: sv('<rect x="5" y="17" width="26" height="11" rx="5" fill="#3fa9ff" stroke="#1f6fb8" stroke-width="2"/><rect x="9" y="25" width="7" height="11" rx="3" fill="#ffc21a"/><circle cx="37" cy="14" r="6" fill="none" stroke="#a56bff" stroke-width="3"/><circle cx="40" cy="30" r="5" fill="#cfefff" stroke="#7ab8db" stroke-width="1.5"/>'),
  tabBuild: sv('<path d="M6 24L24 9l18 15" fill="#e8504a" stroke="#9c2a25" stroke-width="2.5" stroke-linejoin="round"/><rect x="11" y="23" width="26" height="19" fill="#fff1d6" stroke="#a88b55" stroke-width="2.5"/><rect x="20" y="30" width="8" height="12" fill="#9b5de5"/><rect x="14" y="27" width="5" height="5" fill="#bfe8ff"/>'),
  tabHands: sv('<path d="M15 27V13a3 3 0 016 0v9-13a3 3 0 016 0v13-11a3 3 0 016 0v12-7a3 3 0 016 0v13c0 8-6 13-13 13-6 0-10-3-13-9l-5-8a3 3 0 015-4z" fill="#ffd9b3" stroke="#c47a45" stroke-width="2.2" stroke-linejoin="round"/>'),
  tabWorld: sv('<circle cx="24" cy="24" r="12" fill="#ffe066" stroke="#d99a00" stroke-width="2"/><g stroke="#ffc21a" stroke-width="3" stroke-linecap="round"><path d="M24 4v5M24 39v5M4 24h5M39 24h5M10 10l3.5 3.5M34.5 34.5L38 38M38 10l-3.5 3.5M13.5 34.5L10 38"/></g>'),
};

/** Turn every shelf icon into chunky pixel art at boot: rasterise the SVG onto a small grid,
 *  snap edges to solid pixels and add a one-pixel dark outline, so the buttons match the park. */
export async function pixelateIcons(N = 24) {
  const c = document.createElement('canvas'); c.width = c.height = N;
  const x = c.getContext('2d', { willReadFrequently: true }); if (!x) return;
  for (const k of Object.keys(ICONS)) {
    try {
      const svg = ICONS[k].replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
      const img = new Image(); img.src = 'data:image/svg+xml,' + encodeURIComponent(svg);
      await img.decode();
      x.clearRect(0, 0, N, N); x.imageSmoothingEnabled = true; x.drawImage(img, 1, 1, N - 2, N - 2);
      const d = x.getImageData(0, 0, N, N), a = d.data, solid = new Uint8Array(N * N);
      for (let i = 0; i < N * N; i++) { solid[i] = a[i * 4 + 3] >= 110 ? 1 : 0; a[i * 4 + 3] = solid[i] ? 255 : 0; }
      for (let y = 0; y < N; y++) for (let xx = 0; xx < N; xx++) {
        const i = y * N + xx; if (solid[i]) continue;
        const near = (xx > 0 && solid[i - 1]) || (xx < N - 1 && solid[i + 1]) || (y > 0 && solid[i - N]) || (y < N - 1 && solid[i + N]);
        if (near) { a[i * 4] = 0x3a; a[i * 4 + 1] = 0x2e; a[i * 4 + 2] = 0x4a; a[i * 4 + 3] = 255; }
      }
      x.putImageData(d, 0, 0);
      ICONS[k] = `<img class="px" src="${c.toDataURL()}" alt="" aria-hidden="true" draggable="false">`;
    } catch { /* keep the smooth icon if this browser cannot rasterise it */ }
  }
}
