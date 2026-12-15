// scenes.js — the four hand-drawn (in code) pictures of Twin Lanterns.
//
// Each scene is a pure function draw(ctx, variant, t):
//   variant 0 = the left-hand original, variant 1 = the right-hand twin
//               with that scene's differences applied,
//   t         = seconds, for gentle ambient motion (swaying lanterns,
//               drifting smoke, falling petals). Screenshot mode freezes t.
// All texture scatter uses seeded RNGs reset per draw, so the twins are
// identical except where a difference deliberately changes something.
// Difference coordinates live in panel space (616 x 356) and point at the
// exact feature that changes; labels are shown in the feedback banner.

import {
  PANEL_W as W,
  PANEL_H as H,
  TAU,
  circ,
  crescent,
  ell,
  glow,
  hash01,
  poly,
  quad,
  rgrad,
  ripples,
  rng,
  rr,
  seg,
  sparkle,
  starField,
  starPath,
  text,
  vgrad,
} from './util.js';

const INK = 'rgba(24,18,38,0.85)';

/** A paper lantern: ribbed oval, caps top and bottom, warm core. */
function paperLantern(ctx, x, y, r, colour, lit = true) {
  if (lit) glow(ctx, x, y, r * 2.1, colour, 0.35);
  ell(ctx, x, y, r * 0.82, r, colour);
  ctx.save();
  ctx.strokeStyle = 'rgba(60,20,20,0.35)';
  ctx.lineWidth = 1.2;
  for (const f of [-0.55, -0.28, 0, 0.28, 0.55]) {
    ctx.beginPath();
    ctx.ellipse(x, y, Math.abs(r * 0.82 * Math.cos(f * 1.4)) + 1, r, 0, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
  ell(ctx, x, y - r * 0.25, r * 0.34, r * 0.42, lit ? 'rgba(255,244,200,0.85)' : 'rgba(255,255,255,0.25)');
  rr(ctx, x - r * 0.34, y - r - 3, r * 0.68, 6, 2);
  ctx.fillStyle = '#5b3a29';
  ctx.fill();
  rr(ctx, x - r * 0.34, y + r - 3, r * 0.68, 6, 2);
  ctx.fill();
  seg(ctx, x, y + r + 3, x, y + r + 12, '#e8b64c', 2);
  circ(ctx, x, y + r + 14, 2.6, '#e8b64c');
}

/** Simple gull: two arcs for wings, tiny body. */
function gull(ctx, x, y, s, colour = '#f4f1ea') {
  ctx.save();
  ctx.strokeStyle = colour;
  ctx.lineWidth = 2.4 * s;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(x - 9 * s, y, 9 * s, Math.PI * 1.15, Math.PI * 1.95);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + 9 * s, y, 9 * s, Math.PI * 1.05, Math.PI * 1.85);
  ctx.stroke();
  ell(ctx, x, y + 1.5 * s, 5 * s, 2.6 * s, colour);
  ctx.restore();
}

/** Layered pine silhouette with snow dusting on the tier edges. */
function pine(ctx, x, baseY, height, colour, snow = null) {
  const tiers = 4;
  rr(ctx, x - height * 0.035, baseY - height * 0.14, height * 0.07, height * 0.14, 3);
  ctx.fillStyle = '#4a3220';
  ctx.fill();
  for (let i = 0; i < tiers; i++) {
    const f = i / tiers;
    const tierW = height * (0.62 - f * 0.38);
    const tierY = baseY - height * 0.1 - f * height * 0.72;
    const tierH = height * 0.34;
    poly(
      ctx,
      [
        [x - tierW / 2, tierY],
        [x, tierY - tierH],
        [x + tierW / 2, tierY],
        [x + tierW * 0.28, tierY - tierH * 0.18],
        [x, tierY - tierH * 0.05],
        [x - tierW * 0.28, tierY - tierH * 0.18],
      ],
      colour,
    );
    if (snow) {
      ctx.save();
      ctx.strokeStyle = snow;
      ctx.lineWidth = Math.max(2, height * 0.022);
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.moveTo(x - tierW * 0.34, tierY - tierH * 0.3);
      ctx.quadraticCurveTo(x, tierY - tierH * 0.52, x + tierW * 0.34, tierY - tierH * 0.3);
      ctx.stroke();
      ctx.restore();
    }
  }
}

/** Lit or dark window with frame and cross muntins. */
function windowPane(ctx, x, y, w, h, lit, frame = '#3a2c22') {
  rr(ctx, x - 2, y - 2, w + 4, h + 4, 3);
  ctx.fillStyle = frame;
  ctx.fill();
  const fill = lit
    ? vgrad(ctx, y, y + h, [
        [0, '#ffe9a8'],
        [1, '#ffb84d'],
      ])
    : vgrad(ctx, y, y + h, [
        [0, '#2c3a52'],
        [1, '#1a2438'],
      ]);
  rr(ctx, x, y, w, h, 2);
  ctx.fillStyle = fill;
  ctx.fill();
  seg(ctx, x + w / 2, y, x + w / 2, y + h, frame, 2);
  seg(ctx, x, y + h / 2, x + w, y + h / 2, frame, 2);
  if (lit) glow(ctx, x + w / 2, y + h / 2, w * 1.5, '#ffcf7a', 0.28);
}

// ---------------------------------------------------------------------------
// Scene 1 — Lantern Harbor (8 differences, the gentle opener)
// ---------------------------------------------------------------------------

function drawHarbor(ctx, variant, t) {
  const R = variant === 1;
  // Dusk sky.
  ctx.fillStyle = vgrad(ctx, 0, 220, [
    [0, '#241d4e'],
    [0.42, '#5c2e63'],
    [0.74, '#b84a5e'],
    [1, '#f08a4b'],
  ]);
  ctx.fillRect(0, 0, W, 222);
  starField(ctx, 101, 90, 0, 0, W, 130, t);
  // Drifting cloud bands catching the last light.
  const cloudRand = rng(7);
  for (let i = 0; i < 7; i++) {
    const cx = cloudRand() * W;
    const cy = 26 + cloudRand() * 105;
    const cw = 60 + cloudRand() * 130;
    ctx.save();
    ctx.globalAlpha = 0.16 + cloudRand() * 0.14;
    ell(ctx, cx, cy, cw / 2, 7 + cloudRand() * 6, i % 2 ? '#ffb59a' : '#8a5a9e');
    ell(ctx, cx + cw * 0.22, cy - 6, cw / 3.4, 6, '#ffc4a8');
    ctx.restore();
  }
  // DIFFERENCE: the crescent moon flips to face the other way.
  glow(ctx, 58, 46, 46, '#ffe9b8', 0.4);
  crescent(ctx, 58, 46, 21, '#ffeec2', '#2c2154', R ? -1 : 1);
  circ(ctx, 50, 40, 3, 'rgba(220,190,130,0.5)');

  // Far headland silhouette.
  poly(
    ctx,
    [
      [0, 208],
      [70, 168],
      [150, 188],
      [235, 158],
      [330, 190],
      [420, 172],
      [520, 196],
      [616, 180],
      [616, 222],
      [0, 222],
    ],
    '#3d2a58',
  );
  poly(
    ctx,
    [
      [0, 222],
      [110, 192],
      [250, 208],
      [400, 194],
      [616, 210],
      [616, 226],
      [0, 226],
    ],
    '#2e2049',
  );

  // Town along the left shore: stacked houses, warm windows, tiled roofs.
  const houses = [
    { x: 8, y: 150, w: 52, h: 66, c: '#6e4460', roof: '#40264a' },
    { x: 58, y: 132, w: 58, h: 84, c: '#7d4a56', roof: '#472a4e' },
    { x: 114, y: 146, w: 50, h: 70, c: '#5f4066', roof: '#38224a' },
    { x: 162, y: 160, w: 46, h: 56, c: '#71455a', roof: '#40264a' },
  ];
  houses.forEach((hs, hi) => {
    ctx.fillStyle = hs.c;
    ctx.fillRect(hs.x, hs.y, hs.w, hs.h);
    poly(
      ctx,
      [
        [hs.x - 5, hs.y + 2],
        [hs.x + hs.w / 2, hs.y - 20],
        [hs.x + hs.w + 5, hs.y + 2],
      ],
      hs.roof,
    );
    // Roof tile strokes.
    ctx.save();
    ctx.strokeStyle = 'rgba(255,190,150,0.18)';
    ctx.lineWidth = 1.4;
    for (let i = 1; i < 4; i++) {
      const ry = hs.y + 2 - i * 5;
      const inset = i * (hs.w / 9);
      seg(ctx, hs.x - 5 + inset, ry, hs.x + hs.w + 5 - inset, ry, 'rgba(255,190,150,0.18)', 1.4);
    }
    ctx.restore();
    const cols = 2;
    const rows = Math.floor(hs.h / 26);
    for (let cxI = 0; cxI < cols; cxI++) {
      for (let ryI = 0; ryI < rows; ryI++) {
        const wx = hs.x + 9 + cxI * (hs.w / 2);
        const wy = hs.y + 12 + ryI * 26;
        // DIFFERENCE: one town window goes dark (house 2, upper-left pane).
        const isDiffWindow = hi === 1 && cxI === 0 && ryI === 1;
        const lit = isDiffWindow ? !R : hash01(hi * 31 + cxI * 7 + ryI * 13) > 0.32;
        windowPane(ctx, wx, wy, 13, 16, lit, '#2e1f38');
      }
    }
  });
  // Harbour wall and mooring posts.
  ctx.fillStyle = '#241a3e';
  ctx.fillRect(0, 212, 250, 12);
  for (let i = 0; i < 6; i++) {
    rr(ctx, 14 + i * 42, 204, 7, 22, 3);
    ctx.fillStyle = '#1c1432';
    ctx.fill();
    circ(ctx, 17.5 + i * 42, 204, 4, '#2e2150');
  }

  // Lantern string swooping from the town toward the lighthouse.
  const p0 = [110, 28];
  const pc = [290, 96];
  const p1 = [470, 40];
  quad(ctx, p0[0], p0[1], pc[0], pc[1], p1[0], p1[1], 'rgba(20,14,34,0.8)', 2);
  const lanternColours = ['#ffcf5c', '#ff6b5e', '#ff9e57', '#ff5e8a', '#ffd166', '#ff7b54'];
  const lanternTs = [0.07, 0.25, 0.42, 0.58, 0.75, 0.9];
  lanternTs.forEach((lt, i) => {
    const mt = 1 - lt;
    const lx = mt * mt * p0[0] + 2 * mt * lt * pc[0] + lt * lt * p1[0];
    const ly = mt * mt * p0[1] + 2 * mt * lt * pc[1] + lt * lt * p1[1];
    const sway = Math.sin(t * 1.3 + i * 1.7) * 2.4;
    seg(ctx, lx, ly, lx + sway, ly + 13, 'rgba(20,14,34,0.8)', 1.6);
    // DIFFERENCE: the second lantern turns from red to teal.
    const colour = i === 1 && R ? '#2ec4b6' : lanternColours[i];
    paperLantern(ctx, lx + sway, ly + 13 + 15, 15, colour);
  });

  // Gulls wheeling over the water.
  gull(ctx, 268, 128 + Math.sin(t * 0.9) * 3, 0.9, '#e8dff2');
  gull(ctx, 412, 104 + Math.cos(t * 0.8) * 3, 0.75, '#d9cdea');
  // DIFFERENCE: the middle gull vanishes.
  if (!R) gull(ctx, 360, 118 + Math.sin(t * 1.1 + 2) * 2.5, 1.05, '#f7f2ff');

  // Sea.
  ctx.fillStyle = vgrad(ctx, 218, H, [
    [0, '#7a4468'],
    [0.18, '#4a3468'],
    [0.55, '#2c2a5e'],
    [1, '#1b1f4a'],
  ]);
  ctx.fillRect(0, 218, W, H - 218);
  // Sunset glitter path under the horizon glow.
  const glitter = rng(55);
  for (let i = 0; i < 46; i++) {
    const gy = 224 + glitter() * 118;
    const spread = 26 + (gy - 218) * 0.85;
    const gx = 300 + (glitter() - 0.5) * 2 * spread;
    const len = 7 + glitter() * 26;
    ctx.save();
    ctx.globalAlpha = 0.14 + glitter() * 0.4;
    seg(ctx, gx - len / 2, gy, gx + len / 2, gy, i % 3 ? '#ffb37a' : '#ffd9a0', 2);
    ctx.restore();
  }
  ripples(ctx, 61, 60, 0, 228, W, 118, t, '#a8b8ff', 0.3);
  // Lantern reflections: short vertical dashes of colour on the water.
  lanternTs.forEach((lt, i) => {
    const mt = 1 - lt;
    const lx = mt * mt * p0[0] + 2 * mt * lt * pc[0] + lt * lt * p1[0];
    const colour = i === 1 && R ? '#2ec4b6' : lanternColours[i];
    const refl = rng(300 + i);
    for (let k = 0; k < 7; k++) {
      const ry = 232 + k * 15 + refl() * 6;
      const wob = Math.sin(t * 1.6 + k + i) * 3;
      ctx.save();
      ctx.globalAlpha = 0.34 - k * 0.04;
      seg(ctx, lx + wob - 8 + refl() * 6, ry, lx + wob + 8 - refl() * 6, ry, colour, 2.6);
      ctx.restore();
    }
  });

  // Rocky point and lighthouse on the right.
  poly(
    ctx,
    [
      [448, 356],
      [470, 268],
      [505, 238],
      [548, 240],
      [582, 276],
      [606, 356],
    ],
    '#33234e',
  );
  poly(
    ctx,
    [
      [486, 300],
      [512, 252],
      [540, 262],
      [556, 306],
      [530, 330],
      [498, 326],
    ],
    '#402c5e',
  );
  ripples(ctx, 71, 16, 430, 300, 180, 46, t, '#cfd6ff', 0.4);
  // Tower: tapered, banded red and cream, gallery and lamp room.
  const towerX = 520;
  poly(ctx, [[towerX - 21, 244], [towerX - 14, 104], [towerX + 14, 104], [towerX + 21, 244]], '#f2e7d5');
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(towerX - 21, 244);
  ctx.lineTo(towerX - 14, 104);
  ctx.lineTo(towerX + 14, 104);
  ctx.lineTo(towerX + 21, 244);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = '#c94f4f';
  ctx.fillRect(towerX - 22, 128, 44, 26);
  ctx.fillRect(towerX - 22, 182, 44, 28);
  ctx.fillStyle = 'rgba(90,40,60,0.22)';
  ctx.fillRect(towerX + 6, 100, 16, 148); // shaded side
  ctx.restore();
  windowPane(ctx, towerX - 6, 162, 12, 15, true, '#5b3a3a');
  rr(ctx, towerX - 9, 216, 18, 28, 7);
  ctx.fillStyle = '#4a2e3e';
  ctx.fill();
  circ(ctx, towerX + 4.5, 231, 2.2, '#ffd166');
  // Gallery railing.
  rr(ctx, towerX - 20, 98, 40, 7, 3);
  ctx.fillStyle = '#33304e';
  ctx.fill();
  for (let i = 0; i < 7; i++) seg(ctx, towerX - 17 + i * 5.6, 98, towerX - 17 + i * 5.6, 90, '#33304e', 2);
  seg(ctx, towerX - 19, 90, towerX + 19, 90, '#33304e', 2.4);
  // DIFFERENCE: the lamp goes out — no beam, dark glass.
  if (!R) {
    const beamGrad = ctx.createLinearGradient(towerX, 80, 190, 150);
    beamGrad.addColorStop(0, 'rgba(255,236,170,0.5)');
    beamGrad.addColorStop(1, 'rgba(255,236,170,0)');
    ctx.fillStyle = beamGrad;
    poly(ctx, [[towerX - 8, 72], [196, 118], [212, 178], [towerX - 8, 90]], null);
    ctx.fill();
    glow(ctx, towerX, 80, 52, '#ffe9a8', 0.65);
  }
  rr(ctx, towerX - 13, 64, 26, 30, 4);
  ctx.fillStyle = R ? '#232038' : '#ffe9a8';
  ctx.fill();
  ctx.strokeStyle = '#33304e';
  ctx.lineWidth = 3;
  ctx.stroke();
  seg(ctx, towerX, 64, towerX, 94, '#33304e', 2.4);
  if (!R) circ(ctx, towerX, 79, 7, '#fff7d6');
  poly(ctx, [[towerX - 17, 66], [towerX, 44], [towerX + 17, 66]], '#a83e4e');
  circ(ctx, towerX, 42, 3.4, '#33304e');

  // Big sailboat, left of centre, bobbing gently.
  const bob = Math.sin(t * 1.1) * 2.2;
  const boatY = 276 + bob;
  ell(ctx, 165, boatY + 26, 84, 7, 'rgba(10,10,36,0.45)');
  seg(ctx, 165, boatY - 122, 165, boatY + 2, '#3a2a20', 4);
  // Main sail with a teal stripe.
  poly(ctx, [[171, boatY - 118], [171, boatY - 6], [232, boatY - 6]], '#f6ecd9');
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(171, boatY - 118);
  ctx.lineTo(171, boatY - 6);
  ctx.lineTo(232, boatY - 6);
  ctx.closePath();
  ctx.clip();
  // DIFFERENCE: the main sail loses its teal stripe.
  if (!R) {
    ctx.fillStyle = '#2a9d8f';
    ctx.fillRect(168, boatY - 62, 70, 15);
  }
  ctx.fillStyle = 'rgba(190,150,110,0.25)';
  ctx.fillRect(196, boatY - 122, 40, 120);
  ctx.restore();
  poly(ctx, [[159, boatY - 104], [159, boatY - 6], [104, boatY - 6]], '#e9dcc4');
  seg(ctx, 165, boatY - 122, 100, boatY - 2, 'rgba(30,22,40,0.7)', 1.6);
  seg(ctx, 165, boatY - 122, 236, boatY - 2, 'rgba(30,22,40,0.7)', 1.6);
  // Hull with painted waterline and a lantern at the stern.
  poly(
    ctx,
    [
      [92, boatY],
      [240, boatY],
      [222, boatY + 24],
      [112, boatY + 24],
    ],
    '#7a3b3b',
  );
  ctx.fillStyle = '#a8543f';
  ctx.fillRect(92, boatY, 148, 7);
  for (let i = 0; i < 5; i++) circ(ctx, 122 + i * 24, boatY + 15, 4.4, '#ffd9a0');
  paperLantern(ctx, 100, boatY - 16, 10, '#ffcf5c');
  seg(ctx, 100, boatY - 28, 100, boatY - 4, '#3a2a20', 2.4);

  // Small fishing boat on the right with a pennant.
  const bob2 = Math.cos(t * 1.3 + 1) * 2;
  const sbY = 292 + bob2;
  ell(ctx, 430, sbY + 20, 62, 6, 'rgba(10,10,36,0.45)');
  seg(ctx, 430, sbY - 78, 430, sbY, '#3a2a20', 3.4);
  poly(ctx, [[435, sbY - 72], [435, sbY - 4], [478, sbY - 4]], '#efe3cc');
  poly(ctx, [[425, sbY - 62], [425, sbY - 4], [392, sbY - 4]], '#e2d2b4');
  // DIFFERENCE: the little red pennant disappears.
  if (!R) {
    const wave = Math.sin(t * 4) * 2;
    poly(ctx, [[430, sbY - 80], [456, sbY - 74 + wave], [430, sbY - 67]], '#e63946');
  }
  poly(
    ctx,
    [
      [376, sbY],
      [486, sbY],
      [470, sbY + 18],
      [392, sbY + 18],
    ],
    '#2e5e6e',
  );
  ctx.fillStyle = '#3d7a8c';
  ctx.fillRect(376, sbY, 110, 6);
  circ(ctx, 404, sbY + 11, 3.6, '#ffe9a8');
  circ(ctx, 430, sbY + 11, 3.6, '#ffe9a8');
  circ(ctx, 456, sbY + 11, 3.6, '#ffe9a8');
  // Fisher silhouette with a rod.
  circ(ctx, 452, sbY - 16, 6, '#241a30');
  poly(ctx, [[446, sbY], [448, sbY - 12], [458, sbY - 12], [460, sbY]], '#241a30');
  quad(ctx, 456, sbY - 12, 486, sbY - 34, 502, sbY - 16, '#241a30', 2.2);
  seg(ctx, 502, sbY - 16, 502, sbY + 14, 'rgba(240,240,255,0.55)', 1);

  // DIFFERENCE: the channel buoy changes from red to green.
  const buoyY = 318 + Math.sin(t * 1.5) * 2;
  ell(ctx, 330, buoyY + 14, 30, 5, 'rgba(10,10,36,0.4)');
  poly(ctx, [[316, buoyY + 12], [322, buoyY - 14], [338, buoyY - 14], [344, buoyY + 12]], R ? '#2e9e5b' : '#d64545');
  ctx.fillStyle = '#f2e7d5';
  ctx.fillRect(319, buoyY - 2, 22, 7);
  seg(ctx, 330, buoyY - 14, 330, buoyY - 26, '#33304e', 3);
  glow(ctx, 330, buoyY - 29, 16, R ? '#7be495' : '#ff9a8a', 0.6);
  circ(ctx, 330, buoyY - 29, 4.4, R ? '#b8ffc9' : '#ffd2c2');
  ripples(ctx, 83, 10, 296, buoyY + 12, 70, 18, t, '#cfd6ff', 0.45);
}

// ---------------------------------------------------------------------------
// Scene 2 — Pinecone Cabin (8 differences, snowy night)
// ---------------------------------------------------------------------------

function drawCabin(ctx, variant, t) {
  const R = variant === 1;
  // Night sky with aurora.
  ctx.fillStyle = vgrad(ctx, 0, 240, [
    [0, '#081831'],
    [0.55, '#14304f'],
    [1, '#2a4a66'],
  ]);
  ctx.fillRect(0, 0, W, 244);
  starField(ctx, 202, 130, 0, 0, W, 170, t);
  // Aurora ribbons: translucent waving bands.
  const ribbons = [
    { y: 34, amp: 16, colour: 'rgba(94,234,190,', w: 30, phase: 0 },
    { y: 62, amp: 20, colour: 'rgba(120,200,255,', w: 24, phase: 2.1 },
    { y: 20, amp: 12, colour: 'rgba(190,140,255,', w: 18, phase: 4.2 },
  ];
  for (const rb of ribbons) {
    ctx.beginPath();
    for (let x = -10; x <= W + 10; x += 14) {
      const y = rb.y + Math.sin(x * 0.011 + rb.phase + t * 0.25) * rb.amp;
      if (x === -10) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    for (let x = W + 10; x >= -10; x -= 14) {
      const y = rb.y + rb.w + Math.sin(x * 0.011 + rb.phase + t * 0.25) * rb.amp;
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    const g = vgrad(ctx, rb.y - 10, rb.y + rb.w + 16, [
      [0, `${rb.colour}0)`],
      [0.45, `${rb.colour}0.34)`],
      [1, `${rb.colour}0)`],
    ]);
    ctx.fillStyle = g;
    ctx.fill();
  }
  glow(ctx, 562, 50, 42, '#e8f2ff', 0.4);
  crescent(ctx, 562, 50, 19, '#f2f7ff', '#0d2242', 1);

  // Snowy mountain ridge.
  poly(
    ctx,
    [
      [0, 214],
      [70, 132],
      [128, 176],
      [196, 112],
      [268, 168],
      [340, 124],
      [420, 178],
      [500, 138],
      [616, 196],
      [616, 244],
      [0, 244],
    ],
    '#33506e',
  );
  // Snow caps following the ridge peaks.
  const caps = [
    [70, 132],
    [196, 112],
    [340, 124],
    [500, 138],
  ];
  for (const [px, py] of caps) {
    poly(ctx, [[px - 30, py + 26], [px, py], [px + 30, py + 26], [px + 12, py + 18], [px, py + 27], [px - 13, py + 17]], '#dcecf7');
  }
  // Distant pine forest.
  const forest = rng(31);
  for (let i = 0; i < 26; i++) {
    const fx = 6 + i * 24 + forest() * 10;
    const fh = 42 + forest() * 40;
    pine(ctx, fx, 248, fh, i % 2 ? '#1d3a42' : '#23454a', 'rgba(220,238,250,0.5)');
  }

  // Snowfield with drifts and sparkle.
  ctx.fillStyle = vgrad(ctx, 238, H, [
    [0, '#cfe2f2'],
    [0.4, '#e8f2fa'],
    [1, '#f7fbff'],
  ]);
  ctx.fillRect(0, 238, W, H - 238);
  ell(ctx, 90, 262, 150, 20, 'rgba(255,255,255,0.75)');
  ell(ctx, 520, 252, 170, 18, 'rgba(255,255,255,0.65)');
  ell(ctx, 300, 344, 260, 26, 'rgba(190,215,240,0.5)');
  const spark = rng(97);
  for (let i = 0; i < 70; i++) {
    const sx = spark() * W;
    const sy = 246 + spark() * 104;
    ctx.save();
    ctx.globalAlpha = 0.25 + 0.55 * Math.abs(Math.sin(t * 1.4 + i * 2.3));
    circ(ctx, sx, sy, 1.3, '#ffffff');
    ctx.restore();
  }
  // Footpath of packed snow from the cabin door.
  poly(ctx, [[292, 286], [322, 286], [356, 356], [252, 356]], 'rgba(178,205,232,0.55)');
  const prints = rng(41);
  for (let i = 0; i < 9; i++) {
    const py = 294 + i * 7.5;
    const px = 304 + (i % 2 ? 9 : -9) + prints() * 4;
    ell(ctx, px, py, 4.6, 2.6, 'rgba(140,175,210,0.55)', 0.4);
  }

  // DIFFERENCE: the deer on the left ridge vanishes.
  if (!R) {
    const dx = 50;
    const dy = 206;
    ctx.save();
    ctx.fillStyle = '#16283c';
    ell(ctx, dx, dy, 21, 11, '#16283c');
    poly(ctx, [[dx + 14, dy - 6], [dx + 24, dy - 26], [dx + 31, dy - 23], [dx + 22, dy - 2]], '#16283c');
    ell(ctx, dx + 29, dy - 26, 8, 5.4, '#16283c', -0.35);
    // Antlers.
    ctx.strokeStyle = '#16283c';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dx + 27 + s * 2, dy - 30);
      ctx.quadraticCurveTo(dx + 24 + s * 5, dy - 44, dx + 18 + s * 7, dy - 50);
      ctx.stroke();
      seg(ctx, dx + 24 + s * 4, dy - 40, dx + 30 + s * 6, dy - 46, '#16283c', 1.8);
      seg(ctx, dx + 21 + s * 6, dy - 46, dx + 15 + s * 8, dy - 50, '#16283c', 1.8);
    }
    for (const lx of [-14, -8, 10, 16]) seg(ctx, dx + lx, dy + 8, dx + lx + (lx < 0 ? -2 : 2), dy + 30, '#16283c', 3.4);
    poly(ctx, [[dx - 20, dy - 6], [dx - 28, dy + 2], [dx - 19, dy + 4]], '#16283c');
    ctx.restore();
  }

  // The cabin: log walls, snowy roof, chimney.
  const cabX = 188;
  const cabY = 178;
  const cabW = 176;
  const cabH = 106;
  ell(ctx, cabX + cabW / 2, cabY + cabH + 8, 118, 12, 'rgba(140,175,210,0.5)');
  // Chimney behind the roof line, with drifting smoke.
  ctx.fillStyle = '#6e4a42';
  ctx.fillRect(320, 104, 24, 52);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  for (let i = 0; i < 4; i++) ctx.fillRect(320, 112 + i * 12, 24, 3);
  rr(ctx, 316, 98, 32, 9, 3);
  ctx.fillStyle = '#eef6fc';
  ctx.fill();
  // DIFFERENCE: the chimney smoke disappears.
  if (!R) {
    for (let i = 0; i < 5; i++) {
      const f = ((t * 0.14 + i / 5) % 1);
      const sx = 332 + f * 34 + Math.sin(t + i * 2) * 3;
      const sy = 94 - f * 44;
      ctx.save();
      ctx.globalAlpha = 0.5 * (1 - f);
      circ(ctx, sx, sy, 6 + f * 13, '#e6eef6');
      ctx.restore();
    }
  }
  // Log wall with horizontal seams and corner joints.
  ctx.fillStyle = vgrad(ctx, cabY, cabY + cabH, [
    [0, '#8a5a38'],
    [1, '#6e4426'],
  ]);
  ctx.fillRect(cabX, cabY, cabW, cabH);
  for (let i = 0; i < 7; i++) {
    const ly = cabY + 12 + i * 14;
    seg(ctx, cabX, ly, cabX + cabW, ly, 'rgba(46,26,12,0.55)', 2.4);
    seg(ctx, cabX, ly + 2.4, cabX + cabW, ly + 2.4, 'rgba(255,205,150,0.22)', 1.6);
  }
  for (const cx of [cabX + 4, cabX + cabW - 4]) {
    for (let i = 0; i < 7; i++) circ(ctx, cx, cabY + 7 + i * 14, 4.6, '#7c4f2c');
  }
  // Gable and roof with a thick snow blanket.
  poly(ctx, [[cabX + 8, cabY], [cabX + cabW / 2, cabY - 52], [cabX + cabW - 8, cabY]], '#7c4f2c');
  poly(
    ctx,
    [
      [cabX - 22, cabY + 6],
      [cabX + cabW / 2, cabY - 62],
      [cabX + cabW + 22, cabY + 6],
      [cabX + cabW + 6, cabY + 14],
      [cabX + cabW / 2, cabY - 46],
      [cabX - 6, cabY + 14],
    ],
    '#5e3a24',
  );
  ctx.save();
  ctx.strokeStyle = '#f2f8fd';
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cabX - 20, cabY + 3);
  ctx.lineTo(cabX + cabW / 2, cabY - 62);
  ctx.lineTo(cabX + cabW + 20, cabY + 3);
  ctx.stroke();
  ctx.restore();
  // Icicles along the eaves.
  const ice = rng(13);
  for (let i = 0; i < 12; i++) {
    const ix = cabX - 8 + i * 16 + ice() * 6;
    const il = 8 + ice() * 13;
    poly(ctx, [[ix - 2.6, cabY + 12], [ix + 2.6, cabY + 12], [ix, cabY + 12 + il]], 'rgba(205,235,252,0.9)');
  }
  // String lights under the eave.
  quad(ctx, cabX - 4, cabY + 14, cabX + cabW / 2, cabY + 30, cabX + cabW + 4, cabY + 14, 'rgba(30,20,14,0.8)', 1.8);
  const bulbColours = ['#ff6b5e', '#ffd166', '#6be4a8', '#6bb8ff', '#ff8ac2'];
  for (let i = 0; i < 9; i++) {
    const f = i / 8;
    const bx = lerpX(cabX - 4, cabX + cabW / 2, cabX + cabW + 4, f);
    const by = lerpY(cabY + 14, cabY + 30, cabY + 14, f);
    // DIFFERENCE: one bulb in the string goes out.
    const out = i === 1 && R;
    if (!out) glow(ctx, bx, by + 7, 13, bulbColours[i % bulbColours.length], 0.55);
    circ(ctx, bx, by + 7, 4.2, out ? '#4a4a55' : bulbColours[i % bulbColours.length]);
    circ(ctx, bx - 1.2, by + 5.4, 1.3, 'rgba(255,255,255,0.85)');
  }
  // DIFFERENCE: the cabin window goes dark.
  windowPane(ctx, 216, 206, 38, 40, !R, '#4a3018');
  if (!R) {
    // A tiny tree silhouette inside the warm window.
    pine(ctx, 235, 244, 30, 'rgba(70,40,20,0.75)');
    circ(ctx, 235, 219, 2.4, '#ffe9a8');
  }
  rr(ctx, 212, 248, 46, 7, 3);
  ctx.fillStyle = '#f2f8fd';
  ctx.fill();
  // Door with wreath and lantern.
  rr(ctx, 296, 208, 42, 76, 5);
  ctx.fillStyle = '#5e3a24';
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,16,8,0.6)';
  ctx.lineWidth = 2;
  ctx.stroke();
  seg(ctx, 317, 210, 317, 282, 'rgba(30,16,8,0.5)', 2);
  circ(ctx, 330, 248, 3.4, '#ffd166');
  ctx.save();
  ctx.strokeStyle = '#2e6e46';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(317, 228, 11, 0, TAU);
  ctx.stroke();
  ctx.restore();
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU;
    circ(ctx, 317 + Math.cos(a) * 11, 228 + Math.sin(a) * 11, 2.4, '#e63946');
  }
  poly(ctx, [[317, 240], [308, 248], [317, 246], [326, 248]], '#e63946');
  paperLantern(ctx, 352, 222, 11, '#ffb84d');
  seg(ctx, 352, 196, 352, 208, '#3a2a1c', 2.4);
  // Wood pile beside the cabin.
  for (let row = 0; row < 3; row++) {
    for (let colI = 0; colI < 4 - (row === 2 ? 1 : 0); colI++) {
      const lx = 158 + colI * 15 + row * 6;
      const ly = 272 - row * 13;
      circ(ctx, lx, ly, 7, '#a9743f');
      circ(ctx, lx, ly, 4.4, '#c98f52');
      circ(ctx, lx, ly, 1.8, '#8a5a30');
    }
  }
  rr(ctx, 148, 232, 62, 8, 4);
  ctx.fillStyle = '#f2f8fd';
  ctx.fill();

  // The decorated pine on the right.
  const treeX = 478;
  ell(ctx, treeX, 318, 92, 12, 'rgba(140,175,210,0.5)');
  pine(ctx, treeX, 318, 252, '#1f5c40', 'rgba(235,246,252,0.85)');
  pine(ctx, treeX, 318, 252, 'rgba(46,125,84,0.35)');
  // Garland spirals.
  for (let band = 0; band < 4; band++) {
    const gy = 128 + band * 46;
    const gw = 34 + band * 20;
    ctx.save();
    ctx.strokeStyle = band % 2 ? '#ffd166' : '#ff8ac2';
    ctx.lineWidth = 2.6;
    ctx.setLineDash([1, 7]);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(treeX - gw, gy);
    ctx.quadraticCurveTo(treeX, gy + 26, treeX + gw, gy);
    ctx.stroke();
    ctx.restore();
  }
  // Ornaments at fixed spots (deterministic, identical on both twins).
  const ornaments = [
    [-14, 118, '#ff6b5e'],
    [18, 140, '#6bb8ff'],
    [-33, 158, '#ffd166'],
    [30, 182, '#ff8ac2'],
    [-48, 206, '#6be4a8'],
    [8, 214, '#ff6b5e'],
    [52, 232, '#ffd166'],
    [-22, 248, '#6bb8ff'],
    [26, 268, '#ff8ac2'],
    [-58, 262, '#ffd166'],
    [0, 292, '#ff6b5e'],
  ];
  ornaments.forEach(([ox, oy, colour], i) => {
    // DIFFERENCE: the gold ornament mid-tree turns pink.
    const isDiff = i === 2;
    const c = isDiff && R ? '#ff5e9c' : colour;
    glow(ctx, treeX + ox, oy, 13, c, 0.4);
    circ(ctx, treeX + ox, oy, 6.4, c);
    circ(ctx, treeX + ox - 2, oy - 2.2, 1.9, 'rgba(255,255,255,0.9)');
  });
  // DIFFERENCE: the tree-top star vanishes.
  if (!R) {
    glow(ctx, treeX, 56, 40, '#ffd166', 0.7);
    starPath(ctx, treeX, 56, 17);
    ctx.fillStyle = '#ffd166';
    ctx.fill();
    ctx.strokeStyle = '#d99a26';
    ctx.lineWidth = 2;
    ctx.stroke();
    sparkle(ctx, treeX + 22, 42, 7, '#fff3c4', t * 0.8);
    sparkle(ctx, treeX - 24, 66, 5.4, '#fff3c4', -t * 0.6);
  }
  // Gifts under the tree.
  const gifts = [
    { x: 424, y: 306, w: 34, h: 24, c: '#c94f6d', ribbon: '#ffd166' },
    { x: 496, y: 300, w: 40, h: 30, c: '#2a7f9e', ribbon: '#ffe9a8' },
    { x: 462, y: 322, w: 28, h: 20, c: '#5e8c4a', ribbon: '#ff8ac2' },
  ];
  gifts.forEach((g, i) => {
    // DIFFERENCE: the teal gift box disappears.
    if (i === 1 && R) return;
    rr(ctx, g.x, g.y, g.w, g.h, 3);
    ctx.fillStyle = g.c;
    ctx.fill();
    ctx.fillStyle = g.ribbon;
    ctx.fillRect(g.x + g.w / 2 - 3, g.y, 6, g.h);
    ctx.fillRect(g.x, g.y + 5, g.w, 4);
    ell(ctx, g.x + g.w / 2 - 6, g.y - 3, 6, 3.6, g.ribbon, -0.5);
    ell(ctx, g.x + g.w / 2 + 6, g.y - 3, 6, 3.6, g.ribbon, 0.5);
  });

  // Snowman in the left foreground.
  const smX = 104;
  ell(ctx, smX, 336, 56, 9, 'rgba(140,175,210,0.55)');
  circ(ctx, smX, 302, 37, '#f4f9fd');
  circ(ctx, smX, 254, 27, '#fbfdfe');
  circ(ctx, smX, 218, 20, '#ffffff');
  ctx.save();
  ctx.strokeStyle = 'rgba(150,185,220,0.7)';
  ctx.lineWidth = 2;
  for (const [cy, cr] of [[302, 37], [254, 27], [218, 20]]) {
    ctx.beginPath();
    ctx.arc(smX, cy, cr - 1, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
  }
  ctx.restore();
  // Twig arms, one waving.
  const waveArm = Math.sin(t * 1.6) * 4;
  seg(ctx, smX - 24, 248, smX - 52, 228, '#6e4a2a', 4);
  seg(ctx, smX - 46, 233, smX - 56, 218, '#6e4a2a', 2.6);
  seg(ctx, smX - 46, 233, smX - 60, 236, '#6e4a2a', 2.6);
  seg(ctx, smX + 24, 248, smX + 50, 224 + waveArm, '#6e4a2a', 4);
  seg(ctx, smX + 44, 230 + waveArm, smX + 54, 214 + waveArm, '#6e4a2a', 2.6);
  seg(ctx, smX + 44, 230 + waveArm, smX + 60, 232 + waveArm, '#6e4a2a', 2.6);
  // Buttons and face.
  circ(ctx, smX, 248, 3.2, '#2c3444');
  circ(ctx, smX, 262, 3.2, '#2c3444');
  circ(ctx, smX, 276, 3.2, '#2c3444');
  circ(ctx, smX - 7, 214, 2.8, '#2c3444');
  circ(ctx, smX + 7, 214, 2.8, '#2c3444');
  poly(ctx, [[smX, 218], [smX + 24, 222], [smX, 225]], '#f08a2e');
  ctx.save();
  ctx.strokeStyle = '#2c3444';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(smX, 224, 8, Math.PI * 0.15, Math.PI * 0.75);
  ctx.stroke();
  ctx.restore();
  ell(ctx, smX - 13, 223, 4.6, 3, 'rgba(255,150,160,0.65)');
  ell(ctx, smX + 13, 223, 4.6, 3, 'rgba(255,150,160,0.65)');
  // DIFFERENCE: the scarf changes from red to blue.
  const scarf = R ? '#2e6fd8' : '#d8404f';
  const scarfDark = R ? '#1f4f9e' : '#a82c3a';
  rr(ctx, smX - 19, 231, 38, 12, 6);
  ctx.fillStyle = scarf;
  ctx.fill();
  ctx.fillStyle = scarfDark;
  for (let i = 0; i < 4; i++) ctx.fillRect(smX - 15 + i * 10, 231, 4, 12);
  poly(ctx, [[smX + 8, 240], [smX + 22, 240], [smX + 20, 272], [smX + 6, 268]], scarf);
  ctx.fillStyle = scarfDark;
  ctx.fillRect(smX + 7, 258, 14, 4);
  for (let i = 0; i < 4; i++) seg(ctx, smX + 8 + i * 4, 270, smX + 8 + i * 4, 277, scarf, 2.2);
  // Bobble hat.
  ctx.save();
  ctx.beginPath();
  ctx.arc(smX, 206, 20, Math.PI, TAU);
  ctx.closePath();
  ctx.fillStyle = '#2a7f9e';
  ctx.fill();
  ctx.restore();
  rr(ctx, smX - 21, 202, 42, 9, 4.5);
  ctx.fillStyle = '#f2f8fd';
  ctx.fill();
  circ(ctx, smX, 184, 7, '#f2f8fd');

  // Falling snow, identical flakes on both twins at any frozen t.
  const snow = rng(1234);
  ctx.save();
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 90; i++) {
    const fx = snow() * W;
    const fy0 = snow() * H;
    const speed = 14 + snow() * 22;
    const fy = (fy0 + t * speed) % (H + 8);
    const drift = Math.sin(t * 0.9 + i * 1.7) * 5;
    ctx.globalAlpha = 0.35 + snow() * 0.6;
    circ(ctx, fx + drift, fy - 4, 1 + snow() * 2.1, '#ffffff');
  }
  ctx.restore();
}

/** Quadratic Bezier point helpers (for strings of bulbs and bunting). */
function lerpX(x0, xc, x1, f) {
  const m = 1 - f;
  return m * m * x0 + 2 * m * f * xc + f * f * x1;
}
function lerpY(y0, yc, y1, f) {
  const m = 1 - f;
  return m * m * y0 + 2 * m * f * yc + f * f * y1;
}

// ---------------------------------------------------------------------------
// Scene 3 — Sunbeam Market (9 differences, golden-hour street)
// ---------------------------------------------------------------------------

function drawMarket(ctx, variant, t) {
  const R = variant === 1;
  // Golden-hour sky.
  ctx.fillStyle = vgrad(ctx, 0, 250, [
    [0, '#f9c784'],
    [0.45, '#f7a56b'],
    [0.8, '#ef8354'],
    [1, '#e76f51'],
  ]);
  ctx.fillRect(0, 0, W, 252);
  glow(ctx, 96, 66, 120, '#ffe3a3', 0.75);
  circ(ctx, 96, 66, 30, '#ffedb8');
  circ(ctx, 96, 66, 24, '#fff7dc');
  // Warm clouds.
  const clouds = rng(17);
  for (let i = 0; i < 6; i++) {
    const cx = clouds() * W;
    const cy = 24 + clouds() * 80;
    const cw = 70 + clouds() * 120;
    ctx.save();
    ctx.globalAlpha = 0.22 + clouds() * 0.18;
    ell(ctx, cx, cy, cw / 2, 8 + clouds() * 5, '#fff1d6');
    ell(ctx, cx + cw * 0.2, cy - 7, cw / 3.2, 7, '#ffe7c4');
    ctx.restore();
  }
  gull(ctx, 300, 44 + Math.sin(t * 0.8) * 2.5, 0.8, 'rgba(120,60,60,0.75)');
  gull(ctx, 356, 60 + Math.cos(t * 0.7) * 2.5, 0.65, 'rgba(120,60,60,0.65)');

  // Rooftop skyline behind the shops.
  poly(
    ctx,
    [
      [0, 150], [0, 108], [52, 108], [74, 84], [108, 108], [168, 108], [196, 78],
      [228, 108], [300, 108], [330, 86], [366, 108], [440, 108], [470, 88],
      [616, 118], [616, 150],
    ],
    'rgba(146,72,72,0.55)',
  );

  // Shopfront row: varied facades, windows, flower boxes.
  const shops = [
    { x: 0, w: 118, c: '#f2cc8f', roof: '#b85c48' },
    { x: 118, w: 118, c: '#e8a87c', roof: '#a44a3f' },
    { x: 236, w: 112, c: '#f4e1c1', roof: '#b85c48' },
    { x: 348, w: 118, c: '#df9a7e', roof: '#9c463c' },
  ];
  shops.forEach((shop, si) => {
    ctx.fillStyle = shop.c;
    ctx.fillRect(shop.x, 118, shop.w, 168);
    ctx.fillStyle = 'rgba(120,50,40,0.16)';
    ctx.fillRect(shop.x + shop.w - 14, 118, 14, 168);
    poly(
      ctx,
      [
        [shop.x - 4, 120],
        [shop.x + shop.w / 2, 92],
        [shop.x + shop.w + 4, 120],
      ],
      shop.roof,
    );
    // Upper windows with shutters and flower boxes.
    for (let wi = 0; wi < 2; wi++) {
      const wx = shop.x + 18 + wi * (shop.w / 2);
      windowPane(ctx, wx, 130, 26, 34, hash01(si * 17 + wi * 5) > 0.45, '#7a4636');
      ctx.fillStyle = '#5e8c6a';
      ctx.fillRect(wx - 9, 128, 7, 38);
      ctx.fillRect(wx + 28, 128, 7, 38);
      rr(ctx, wx - 3, 166, 32, 9, 3);
      ctx.fillStyle = '#8a5a3b';
      ctx.fill();
      const flowers = rng(si * 40 + wi * 9 + 3);
      for (let fi = 0; fi < 7; fi++) {
        const fx = wx + flowers() * 26;
        circ(ctx, fx, 164 - flowers() * 4, 3.4, ['#e63946', '#ff8ac2', '#ffd166'][fi % 3]);
        circ(ctx, fx + 3, 167, 2.6, '#4a7a52');
      }
    }
    // Ground-floor arch doorway.
    const doorX = shop.x + shop.w / 2 - 17;
    rr(ctx, doorX, 222, 34, 64, 15);
    ctx.fillStyle = '#6e4232';
    ctx.fill();
    rr(ctx, doorX + 5, 228, 24, 30, 10);
    ctx.fillStyle = 'rgba(255,214,150,0.85)';
    ctx.fill();
    circ(ctx, doorX + 27, 262, 2.6, '#ffd166');
  });

  // Clock tower on the right.
  const twX = 530;
  ctx.fillStyle = vgrad(ctx, 60, 286, [
    [0, '#e8b48a'],
    [1, '#cf8a63'],
  ]);
  ctx.fillRect(twX - 38, 84, 76, 202);
  ctx.fillStyle = 'rgba(120,50,40,0.2)';
  ctx.fillRect(twX + 22, 84, 16, 202);
  // Stone courses.
  ctx.save();
  ctx.strokeStyle = 'rgba(120,60,44,0.28)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 9; i++) seg(ctx, twX - 38, 112 + i * 20, twX + 38, 112 + i * 20, 'rgba(120,60,44,0.28)', 1.6);
  ctx.restore();
  poly(ctx, [[twX - 46, 88], [twX, 30], [twX + 46, 88]], '#8c4a52');
  poly(ctx, [[twX - 46, 88], [twX, 30], [twX + 10, 88]], '#a85a5e');
  seg(ctx, twX, 30, twX, 14, '#5e3a3a', 3);
  poly(ctx, [[twX, 14], [twX + 20, 19], [twX, 25]], '#e63946');
  // Belfry arch with a bell.
  rr(ctx, twX - 15, 146, 30, 42, 14);
  ctx.fillStyle = '#5e3a34';
  ctx.fill();
  poly(ctx, [[twX - 10, 178], [twX - 6, 158], [twX + 6, 158], [twX + 10, 178]], '#d9a441');
  ell(ctx, twX, 180, 11, 4, '#b9832e');
  circ(ctx, twX, 186, 3.4, '#8a5f1e');
  windowPane(ctx, twX - 11, 212, 22, 32, true, '#7a4636');
  rr(ctx, twX - 16, 252, 32, 34, 12);
  ctx.fillStyle = '#6e4232';
  ctx.fill();
  // DIFFERENCE: the clock hands jump from about 4:05 to 4:35.
  glow(ctx, twX, 116, 44, '#ffe9b8', 0.35);
  circ(ctx, twX, 116, 31, '#fdf3da');
  ctx.save();
  ctx.strokeStyle = '#7a4636';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(twX, 116, 31, 0, TAU);
  ctx.stroke();
  ctx.restore();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    const inner = i % 3 === 0 ? 22 : 25;
    seg(
      ctx,
      twX + Math.sin(a) * inner,
      116 - Math.cos(a) * inner,
      twX + Math.sin(a) * 28,
      116 - Math.cos(a) * 28,
      '#7a4636',
      i % 3 === 0 ? 3.2 : 1.8,
    );
  }
  const hourA = ((4 + (R ? 35 : 5) / 60) / 12) * TAU;
  const minA = ((R ? 35 : 5) / 60) * TAU;
  seg(ctx, twX, 116, twX + Math.sin(hourA) * 16, 116 - Math.cos(hourA) * 16, '#4a2c28', 4.6);
  seg(ctx, twX, 116, twX + Math.sin(minA) * 24, 116 - Math.cos(minA) * 24, '#4a2c28', 3.2);
  circ(ctx, twX, 116, 3.6, '#b85c48');

  // Bunting strung across the street.
  const b0 = [16, 46];
  const bc = [248, 112];
  const b1 = [492, 44];
  quad(ctx, b0[0], b0[1], bc[0], bc[1], b1[0], b1[1], 'rgba(90,44,36,0.85)', 2);
  const flagColours = ['#e63946', '#ffd166', '#2a9d8f', '#ff8ac2', '#4361ee', '#f4845f'];
  for (let i = 0; i < 13; i++) {
    const f = 0.04 + (i / 12) * 0.92;
    const fx = lerpX(b0[0], bc[0], b1[0], f);
    const fy = lerpY(b0[1], bc[1], b1[1], f);
    const sway = Math.sin(t * 2 + i * 1.3) * 2;
    // DIFFERENCE: one bunting flag changes from pink to blue.
    let colour = flagColours[i % flagColours.length];
    if (i === 7) colour = R ? '#4361ee' : '#ff8ac2';
    poly(ctx, [[fx - 10, fy], [fx + 10, fy], [fx + sway, fy + 24]], colour);
    ctx.save();
    ctx.globalAlpha = 0.22;
    poly(ctx, [[fx, fy], [fx + 10, fy], [fx + sway, fy + 24]], '#7a2c2c');
    ctx.restore();
  }
  // Second, higher string for depth.
  quad(ctx, 60, 18, 300, 66, 560, 16, 'rgba(90,44,36,0.6)', 1.8);
  for (let i = 0; i < 11; i++) {
    const f = 0.05 + (i / 10) * 0.9;
    const fx = lerpX(60, 300, 560, f);
    const fy = lerpY(18, 66, 16, f);
    poly(ctx, [[fx - 8, fy], [fx + 8, fy], [fx, fy + 18]], flagColours[(i + 2) % flagColours.length]);
  }

  // Striped awning over the left shop.
  const awnX = 22;
  const awnY = 186;
  const awnW = 196;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(awnX, awnY);
  ctx.lineTo(awnX + awnW, awnY);
  ctx.lineTo(awnX + awnW + 12, awnY + 34);
  ctx.lineTo(awnX - 12, awnY + 34);
  ctx.closePath();
  ctx.clip();
  // DIFFERENCE: the awning stripes turn from red to teal.
  const stripeA = R ? '#1f8a80' : '#d64545';
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = i % 2 ? '#fdf3da' : stripeA;
    const sx = awnX - 14 + i * 24;
    poly(ctx, [[sx, awnY - 2], [sx + 24, awnY - 2], [sx + 18, awnY + 38], [sx - 6, awnY + 38]], ctx.fillStyle);
  }
  ctx.fillStyle = 'rgba(120,50,30,0.18)';
  ctx.fillRect(awnX - 14, awnY + 24, awnW + 28, 14);
  ctx.restore();
  // Scalloped valance.
  for (let i = 0; i < 9; i++) {
    const sx = awnX - 2 + i * 24;
    ctx.beginPath();
    ctx.arc(sx + 11, awnY + 34, 11, 0, Math.PI);
    ctx.fillStyle = i % 2 ? '#fdf3da' : stripeA;
    ctx.fill();
  }
  seg(ctx, awnX + 6, awnY + 34, awnX + 6, 286, '#7a4a32', 4);
  seg(ctx, awnX + awnW - 2, awnY + 34, awnX + awnW - 2, 286, '#7a4a32', 4);

  // Hanging shop sign in the centre.
  seg(ctx, 292, 176, 292, 192, '#5e3a2a', 3);
  seg(ctx, 262, 178, 322, 178, '#5e3a2a', 4);
  // DIFFERENCE: the sign flips from OPEN (green) to CLOSED (red).
  rr(ctx, 258, 192, 68, 34, 7);
  ctx.fillStyle = R ? '#b83a3a' : '#2e7d52';
  ctx.fill();
  ctx.strokeStyle = '#fdf3da';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  text(ctx, R ? 'CLOSED' : 'OPEN', 292, 210, {
    size: R ? 17 : 20,
    weight: 800,
    colour: '#fdf3da',
    align: 'center',
  });
  seg(ctx, 272, 178, 272, 192, '#5e3a2a', 2);
  seg(ctx, 312, 178, 312, 192, '#5e3a2a', 2);

  // Smaller awning over the centre-right shop, plain canvas.
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(356, 196);
  ctx.lineTo(458, 196);
  ctx.lineTo(466, 222);
  ctx.lineTo(348, 222);
  ctx.closePath();
  ctx.clip();
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i % 2 ? '#fdf3da' : '#e9a13b';
    ctx.fillRect(346 + i * 21, 194, 21, 30);
  }
  ctx.restore();

  // Cobblestone street with long evening shadows.
  ctx.fillStyle = vgrad(ctx, 282, H, [
    [0, '#c97e5e'],
    [0.35, '#b06a52'],
    [1, '#8c5044'],
  ]);
  ctx.fillRect(0, 282, W, H - 282);
  ctx.fillStyle = '#d99a72';
  ctx.fillRect(0, 282, W, 8);
  const cobbles = rng(23);
  for (let i = 0; i < 130; i++) {
    const cx = cobbles() * W;
    const cy = 294 + cobbles() * 58;
    const cr = 5 + cobbles() * 9 * ((cy - 282) / 74 + 0.4);
    ell(ctx, cx, cy, cr, cr * 0.42, cobbles() > 0.5 ? 'rgba(255,214,170,0.28)' : 'rgba(90,40,34,0.3)');
  }
  ctx.save();
  ctx.globalAlpha = 0.16;
  poly(ctx, [[120, 356], [210, 282], [262, 282], [210, 356]], '#5e2c34');
  poly(ctx, [[430, 356], [500, 282], [540, 282], [500, 356]], '#5e2c34');
  ctx.restore();

  // Fruit stall under the big awning.
  rr(ctx, 36, 262, 176, 12, 4);
  ctx.fillStyle = '#8a5a3b';
  ctx.fill();
  seg(ctx, 48, 274, 48, 306, '#6e452a', 5);
  seg(ctx, 200, 274, 200, 306, '#6e452a', 5);
  const crates = [
    { x: 42, kind: 'greens' },
    { x: 102, kind: 'citrus' },
    { x: 162, kind: 'berries' },
  ];
  crates.forEach((crate) => {
    rr(ctx, crate.x, 238, 54, 26, 4);
    ctx.fillStyle = '#a9743f';
    ctx.fill();
    ctx.strokeStyle = 'rgba(80,46,20,0.6)';
    ctx.lineWidth = 2;
    ctx.stroke();
    seg(ctx, crate.x, 247, crate.x + 54, 247, 'rgba(80,46,20,0.5)', 2);
    seg(ctx, crate.x, 256, crate.x + 54, 256, 'rgba(80,46,20,0.5)', 2);
    const fruitRand = rng(crate.x);
    for (let i = 0; i < 9; i++) {
      const fx = crate.x + 8 + (i % 3) * 19 + fruitRand() * 4;
      const fy = 240 - Math.floor(i / 3) * 11 + fruitRand() * 3;
      let colour = '#7fb069';
      if (crate.kind === 'berries') colour = i % 2 ? '#c94f6d' : '#e63946';
      // DIFFERENCE: the oranges become lemons.
      if (crate.kind === 'citrus') colour = R ? '#f2d13d' : '#f08a2e';
      circ(ctx, fx, fy, 8.6, colour);
      circ(ctx, fx - 2.6, fy - 2.8, 2.4, 'rgba(255,255,255,0.55)');
      ell(ctx, fx + 3, fy - 8, 4, 2.2, '#4a7a52', -0.6);
    }
  });
  // Sacks and a scale beside the stall.
  ell(ctx, 232, 296, 17, 15, '#c9a876');
  ell(ctx, 232, 284, 11, 7, '#b89468');
  seg(ctx, 262, 306, 262, 268, '#5e4a3a', 4);
  seg(ctx, 240, 272, 284, 272, '#5e4a3a', 3);
  ell(ctx, 240, 282, 13, 5, '#d9a441');
  ell(ctx, 284, 282, 13, 5, '#d9a441');
  circ(ctx, 240, 276, 5.4, '#f08a2e');
  circ(ctx, 248, 278, 5, '#f08a2e');

  // Crates in the centre, with a cat keeping watch.
  const stack = [
    { x: 306, y: 292, w: 62, h: 34 },
    { x: 314, y: 262, w: 54, h: 32 },
  ];
  stack.forEach((box) => {
    rr(ctx, box.x, box.y, box.w, box.h, 4);
    ctx.fillStyle = '#a9743f';
    ctx.fill();
    ctx.strokeStyle = 'rgba(80,46,20,0.65)';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    seg(ctx, box.x, box.y, box.x + box.w, box.y + box.h, 'rgba(80,46,20,0.4)', 2.4);
    seg(ctx, box.x + box.w, box.y, box.x, box.y + box.h, 'rgba(80,46,20,0.4)', 2.4);
  });
  // DIFFERENCE: the ginger cat vanishes from its crate.
  if (!R) {
    const catX = 341;
    const catY = 262;
    const tailSway = Math.sin(t * 1.8) * 4;
    quad(ctx, catX + 16, catY - 4, catX + 34, catY - 10, catX + 30 + tailSway, catY - 30, '#e08a3c', 7);
    ell(ctx, catX, catY - 14, 19, 15, '#e89a4a');
    circ(ctx, catX - 2, catY - 34, 12.5, '#e89a4a');
    poly(ctx, [[catX - 13, catY - 42], [catX - 11, catY - 56], [catX - 3, catY - 46]], '#e89a4a');
    poly(ctx, [[catX + 2, catY - 46], [catX + 9, catY - 56], [catX + 11, catY - 42]], '#e89a4a');
    poly(ctx, [[catX - 11, catY - 44], [catX - 10, catY - 52], [catX - 5, catY - 46]], '#ffb3a0');
    poly(ctx, [[catX + 4, catY - 46], [catX + 8, catY - 52], [catX + 9, catY - 44]], '#ffb3a0');
    ctx.save();
    ctx.strokeStyle = 'rgba(150,80,30,0.7)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (const sx of [-10, -2, 7]) {
      ctx.beginPath();
      ctx.moveTo(catX + sx, catY - 26);
      ctx.lineTo(catX + sx - 2, catY - 8);
      ctx.stroke();
    }
    ctx.restore();
    ell(ctx, catX - 2, catY - 6, 10, 8, '#f7d9ae');
    circ(ctx, catX - 6.5, catY - 35, 1.9, '#33241c');
    circ(ctx, catX + 2.5, catY - 35, 1.9, '#33241c');
    poly(ctx, [[catX - 3.4, catY - 30], [catX - 0.6, catY - 30], [catX - 2, catY - 27.6]], '#d86a7a');
    seg(ctx, catX - 14, catY - 29, catX - 24, catY - 31, 'rgba(60,40,30,0.7)', 1.2);
    seg(ctx, catX + 10, catY - 29, catX + 20, catY - 31, 'rgba(60,40,30,0.7)', 1.2);
    ell(ctx, catX - 10, catY - 1, 7, 3.6, '#f7d9ae');
    ell(ctx, catX + 8, catY - 1, 7, 3.6, '#f7d9ae');
  }

  // Bicycle leaning by the tower, basket of flowers on the front.
  const bikeY = 322;
  ell(ctx, 448, bikeY + 16, 62, 6, 'rgba(90,40,34,0.4)');
  for (const wx of [410, 486]) {
    ctx.save();
    ctx.strokeStyle = '#3c3436';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(wx, bikeY, 25, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(240,230,220,0.65)';
    ctx.lineWidth = 1.4;
    for (let s = 0; s < 6; s++) {
      const a = (s / 6) * TAU + 0.4;
      seg(ctx, wx, bikeY, wx + Math.cos(a) * 23, bikeY + Math.sin(a) * 23, 'rgba(240,230,220,0.55)', 1.4);
    }
    ctx.restore();
    circ(ctx, wx, bikeY, 3.6, '#8a8a92');
  }
  const frame = '#2a7f8c';
  seg(ctx, 410, bikeY, 442, bikeY - 30, frame, 4.4);
  seg(ctx, 442, bikeY - 30, 476, bikeY - 28, frame, 4.4);
  seg(ctx, 476, bikeY - 28, 486, bikeY, frame, 4.4);
  seg(ctx, 442, bikeY - 30, 452, bikeY, frame, 4.4);
  seg(ctx, 452, bikeY, 486, bikeY, frame, 4);
  seg(ctx, 452, bikeY, 410, bikeY, frame, 3.6);
  seg(ctx, 442, bikeY - 30, 438, bikeY - 40, '#3c3436', 3.6);
  ell(ctx, 436, bikeY - 42, 11, 4, '#6e452a');
  seg(ctx, 476, bikeY - 28, 472, bikeY - 42, '#3c3436', 3.6);
  quad(ctx, 462, bikeY - 44, 472, bikeY - 50, 484, bikeY - 44, '#3c3436', 3.4);
  circ(ctx, 452, bikeY, 7, '#5e565a');
  seg(ctx, 452, bikeY, 442, bikeY + 13, '#3c3436', 3.4);
  seg(ctx, 452, bikeY, 462, bikeY - 13, '#3c3436', 3.4);
  // Basket.
  poly(ctx, [[488, bikeY - 40], [518, bikeY - 40], [513, bikeY - 16], [493, bikeY - 16]], '#b07a42');
  ctx.save();
  ctx.strokeStyle = 'rgba(80,46,20,0.55)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) seg(ctx, 490, bikeY - 33 + i * 7, 516, bikeY - 33 + i * 7, 'rgba(80,46,20,0.55)', 2);
  ctx.restore();
  // DIFFERENCE: the flowers in the basket disappear.
  if (!R) {
    const blooms = rng(9);
    for (let i = 0; i < 8; i++) {
      const fx = 492 + blooms() * 22;
      const fy = bikeY - 44 - blooms() * 12;
      circ(ctx, fx, fy, 5.4, ['#e63946', '#ff8ac2', '#ffd166', '#fdf3da'][i % 4]);
      circ(ctx, fx, fy, 2, '#fff3c4');
      ell(ctx, fx + 5, fy + 4, 4.4, 2.4, '#4a7a52', 0.7);
    }
  }

  // Pigeons pecking in the street.
  const pigeon = (px, py, flip, peck) => {
    const headDip = peck ? Math.abs(Math.sin(t * 3.2 + px)) * 5 : 0;
    ell(ctx, px, py, 13, 8.6, '#8d99ae');
    ell(ctx, px - flip * 3, py - 2, 9, 6, '#a8b4c8');
    poly(ctx, [[px - flip * 11, py - 3], [px - flip * 24, py + 3], [px - flip * 10, py + 5]], '#6b7a94');
    circ(ctx, px + flip * 12, py - 8 + headDip, 5.6, '#5e7a8c');
    ell(ctx, px + flip * 10, py - 5 + headDip, 4, 3.4, '#7fb069');
    poly(
      ctx,
      [
        [px + flip * 17, py - 9 + headDip],
        [px + flip * 23, py - 7 + headDip],
        [px + flip * 17, py - 5.6 + headDip],
      ],
      '#e8a13b',
    );
    circ(ctx, px + flip * 13.4, py - 9.4 + headDip, 1.3, '#22222a');
    seg(ctx, px - 3, py + 8, px - 3, py + 14, '#d86a5e', 2);
    seg(ctx, px + 4, py + 8, px + 4, py + 14, '#d86a5e', 2);
  };
  pigeon(64, 330, 1, true);
  pigeon(112, 340, -1, false);
  // DIFFERENCE: the third pigeon is gone.
  if (!R) pigeon(88, 318, 1, false);
  const crumbs = rng(5);
  for (let i = 0; i < 12; i++) circ(ctx, 48 + crumbs() * 84, 336 + crumbs() * 14, 1.7, '#f2d8a8');

  // Street lamp at the far right.
  seg(ctx, 588, 320, 588, 196, '#4a3a3e', 5);
  quad(ctx, 588, 198, 588, 182, 574, 178, '#4a3a3e', 4.4);
  ell(ctx, 588, 322, 13, 5, '#4a3a3e');
  rr(ctx, 580, 252, 16, 26, 4);
  ctx.fillStyle = '#5e4a4e';
  ctx.fill();
  // DIFFERENCE: the street lamp goes out.
  if (!R) glow(ctx, 570, 192, 40, '#ffd98a', 0.65);
  poly(ctx, [[556, 184], [584, 184], [578, 172], [562, 172]], '#4a3a3e');
  rr(ctx, 560, 184, 20, 24, 5);
  ctx.fillStyle = R ? '#6e7a86' : '#ffe9a8';
  ctx.fill();
  ctx.strokeStyle = '#4a3a3e';
  ctx.lineWidth = 2.6;
  ctx.stroke();
  seg(ctx, 570, 184, 570, 208, '#4a3a3e', 2);
  circ(ctx, 570, 166, 3.4, '#4a3a3e');

  // Planter boxes along the kerb.
  for (const px of [252, 386]) {
    rr(ctx, px, 318, 46, 20, 4);
    ctx.fillStyle = '#8a5a3b';
    ctx.fill();
    const blooms = rng(px);
    for (let i = 0; i < 8; i++) {
      const fx = px + 5 + blooms() * 36;
      circ(ctx, fx, 314 - blooms() * 7, 4.6, ['#e63946', '#ffd166', '#ff8ac2'][i % 3]);
      ell(ctx, fx + 4, 317, 4, 2.2, '#4a7a52', 0.6);
    }
  }
}

// ---------------------------------------------------------------------------
// Scene 4 — Sakura Garden (9 differences, the subtlest set)
// ---------------------------------------------------------------------------

function drawGarden(ctx, variant, t) {
  const R = variant === 1;
  // Dawn sky, soft blue melting into peach.
  ctx.fillStyle = vgrad(ctx, 0, 240, [
    [0, '#a8d4f0'],
    [0.5, '#cfe8f2'],
    [0.82, '#fde8d2'],
    [1, '#ffd9c2'],
  ]);
  ctx.fillRect(0, 0, W, 246);
  glow(ctx, 330, 58, 96, '#fff3d0', 0.7);
  circ(ctx, 330, 58, 24, '#fff8e2');
  const clouds = rng(29);
  for (let i = 0; i < 6; i++) {
    const cx = clouds() * W;
    const cy = 22 + clouds() * 74;
    const cw = 64 + clouds() * 110;
    ctx.save();
    ctx.globalAlpha = 0.35 + clouds() * 0.3;
    ell(ctx, cx, cy, cw / 2, 8 + clouds() * 5, '#ffffff');
    ell(ctx, cx + cw * 0.2, cy - 7, cw / 3.4, 6.4, '#fff4ec');
    ctx.restore();
  }
  gull(ctx, 420, 52 + Math.sin(t * 0.9) * 2.5, 0.7, 'rgba(90,110,140,0.8)');

  // The great mountain, left of centre.
  poly(ctx, [[-30, 246], [150, 46], [336, 246]], '#7a93b8');
  poly(ctx, [[150, 46], [336, 246], [190, 246]], '#66809f');
  // Rock shading strokes.
  const rock = rng(37);
  ctx.save();
  ctx.strokeStyle = 'rgba(70,95,130,0.5)';
  ctx.lineCap = 'round';
  for (let i = 0; i < 22; i++) {
    const rx = 30 + rock() * 240;
    const ry = 130 + rock() * 100;
    ctx.lineWidth = 2 + rock() * 2.4;
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx + 12 + rock() * 22, ry + 8 + rock() * 12);
    ctx.stroke();
  }
  ctx.restore();
  // DIFFERENCE: the snowcap shrinks — the subtlest change in the game.
  const capDepth = R ? 34 : 58;
  const capHalf = R ? 34 : 54;
  poly(
    ctx,
    [
      [150 - capHalf, 46 + capDepth],
      [150, 46],
      [150 + capHalf, 46 + capDepth],
      [150 + capHalf * 0.55, 46 + capDepth - 12],
      [150 + capHalf * 0.2, 46 + capDepth + 4],
      [150 - capHalf * 0.18, 46 + capDepth - 10],
      [150 - capHalf * 0.55, 46 + capDepth + 2],
    ],
    '#ffffff',
  );
  poly(ctx, [[150, 46], [150 + capHalf, 46 + capDepth], [150 + capHalf * 0.2, 46 + capDepth + 4]], 'rgba(190,215,240,0.65)');
  // Forested foothills.
  poly(ctx, [[0, 246], [60, 196], [170, 228], [290, 200], [410, 232], [616, 212], [616, 252], [0, 252]], '#5e8c72');
  const hillPines = rng(43);
  for (let i = 0; i < 30; i++) {
    const px = 8 + i * 21 + hillPines() * 9;
    const py = 238 + hillPines() * 12;
    pine(ctx, px, py, 30 + hillPines() * 30, i % 2 ? '#3f6e56' : '#4a7d62');
  }

  // Pagoda on the right bank.
  const pgX = 510;
  ell(ctx, pgX, 272, 84, 11, 'rgba(90,130,110,0.45)');
  const tiers = [
    { y: 196, w: 104, bodyH: 52 },
    { y: 140, w: 88, bodyH: 46 },
    { y: 90, w: 70, bodyH: 42 },
  ];
  tiers.forEach((tier, ti) => {
    // Body.
    ctx.fillStyle = ti % 2 ? '#f2e4ce' : '#f7ecd8';
    ctx.fillRect(pgX - tier.w / 2 + 12, tier.y, tier.w - 24, tier.bodyH);
    ctx.fillStyle = '#b8433f';
    ctx.fillRect(pgX - tier.w / 2 + 12, tier.y, 7, tier.bodyH);
    ctx.fillRect(pgX + tier.w / 2 - 19, tier.y, 7, tier.bodyH);
    // Windows.
    windowPane(ctx, pgX - 24, tier.y + 12, 15, 22, true, '#7a3a34');
    windowPane(ctx, pgX + 9, tier.y + 12, 15, 22, ti !== 1, '#7a3a34');
    // Sweeping tiled roof with upturned eaves.
    ctx.beginPath();
    ctx.moveTo(pgX - tier.w / 2 - 14, tier.y + 4);
    ctx.quadraticCurveTo(pgX - tier.w / 4, tier.y - 16, pgX, tier.y - 20);
    ctx.quadraticCurveTo(pgX + tier.w / 4, tier.y - 16, pgX + tier.w / 2 + 14, tier.y + 4);
    ctx.quadraticCurveTo(pgX + tier.w / 4, tier.y - 4, pgX, tier.y - 5);
    ctx.quadraticCurveTo(pgX - tier.w / 4, tier.y - 4, pgX - tier.w / 2 - 14, tier.y + 4);
    ctx.closePath();
    ctx.fillStyle = '#3e5a6e';
    ctx.fill();
    ctx.save();
    ctx.strokeStyle = 'rgba(200,228,245,0.35)';
    ctx.lineWidth = 1.6;
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.moveTo(pgX + i * (tier.w / 7), tier.y - 17 + Math.abs(i) * 2.4);
      ctx.quadraticCurveTo(pgX + i * (tier.w / 6.4), tier.y - 8, pgX + i * (tier.w / 5.6), tier.y + 1);
      ctx.stroke();
    }
    ctx.restore();
    // Hanging wind bells at the eave tips.
    for (const s of [-1, 1]) {
      const bx = pgX + s * (tier.w / 2 + 10);
      seg(ctx, bx, tier.y + 2, bx, tier.y + 10, '#7a3a34', 1.8);
      poly(ctx, [[bx - 4.4, tier.y + 17], [bx + 4.4, tier.y + 17], [bx + 2.6, tier.y + 10], [bx - 2.6, tier.y + 10]], '#d9a441');
    }
  });
  // DIFFERENCE: the golden finial on the pagoda roof vanishes.
  seg(ctx, pgX, 72, pgX, R ? 62 : 52, '#7a3a34', 3.4);
  if (!R) {
    glow(ctx, pgX, 46, 26, '#ffd166', 0.6);
    circ(ctx, pgX, 50, 5.4, '#d9a441');
    circ(ctx, pgX, 41, 4.2, '#e8b84d');
    poly(ctx, [[pgX - 3.4, 38], [pgX + 3.4, 38], [pgX, 27]], '#d9a441');
    sparkle(ctx, pgX + 13, 34, 6, '#fff3c4', t * 0.9);
  }
  // DIFFERENCE: the pagoda banner changes from red to indigo.
  const banner = R ? '#3f4fa8' : '#c23b3b';
  seg(ctx, pgX - 34, 196, pgX - 34, 238, '#7a3a34', 3);
  poly(ctx, [[pgX - 34, 198], [pgX - 8, 204], [pgX - 34, 216]], banner);
  circ(ctx, pgX - 27, 206, 3.6, '#fdf3da');
  // Pagoda entrance steps.
  rr(ctx, pgX - 20, 224, 40, 30, 5);
  ctx.fillStyle = '#8c4a3f';
  ctx.fill();
  seg(ctx, pgX, 226, pgX, 254, 'rgba(60,26,22,0.6)', 2.4);
  for (let i = 0; i < 3; i++) {
    rr(ctx, pgX - 28 - i * 5, 254 + i * 7, 56 + i * 10, 7, 3);
    ctx.fillStyle = '#9aa5ad';
    ctx.fill();
  }

  // Garden lawn banks.
  ctx.fillStyle = vgrad(ctx, 240, 292, [
    [0, '#7fb069'],
    [1, '#5e9455'],
  ]);
  ctx.fillRect(0, 240, W, 56);
  const grass = rng(53);
  ctx.save();
  ctx.strokeStyle = 'rgba(46,100,54,0.55)';
  ctx.lineCap = 'round';
  for (let i = 0; i < 90; i++) {
    const gx = grass() * W;
    const gy = 246 + grass() * 44;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.quadraticCurveTo(gx + 2, gy - 6, gx + 4 + grass() * 3, gy - 9);
    ctx.stroke();
  }
  ctx.restore();
  // Flower drifts.
  const drift = rng(59);
  for (let i = 0; i < 46; i++) {
    const fx = drift() * W;
    const fy = 250 + drift() * 38;
    circ(ctx, fx, fy, 2.6, ['#ffb7c9', '#ffffff', '#ffd166', '#ff8ac2'][i % 4]);
  }

  // Cherry trees framing the garden.
  const cherry = (tx, baseY, scale, flip) => {
    ctx.save();
    ctx.translate(tx, baseY);
    ctx.scale(flip * scale, scale);
    quad(ctx, 0, 0, 6, -52, 2, -96, '#5e4034', 13);
    quad(ctx, 2, -70, -34, -104, -58, -128, '#5e4034', 7);
    quad(ctx, 4, -84, 38, -112, 62, -124, '#5e4034', 7);
    quad(ctx, 2, -96, 0, -128, -6, -152, '#5e4034', 6);
    const blobs = [
      [-58, -138, 40],
      [0, -158, 48],
      [62, -132, 38],
      [-26, -122, 34],
      [34, -116, 32],
      [2, -134, 40],
    ];
    const blossom = rng(67);
    for (const [bx, by, br] of blobs) {
      circ(ctx, bx, by, br, '#f7c3d4');
      circ(ctx, bx - br * 0.3, by - br * 0.28, br * 0.66, '#fad7e3');
      for (let i = 0; i < 16; i++) {
        const a = blossom() * TAU;
        const d = blossom() * br * 0.92;
        circ(
          ctx,
          bx + Math.cos(a) * d,
          by + Math.sin(a) * d * 0.82,
          2.4 + blossom() * 3,
          ['#ffffff', '#ffb7c9', '#ff9ebb'][i % 3],
        );
      }
    }
    ctx.restore();
  };
  cherry(52, 282, 0.92, 1);
  cherry(586, 276, 0.8, -1);
  // DIFFERENCE: one blossom cluster on the right tree turns white.
  circ(ctx, 560, 128, 18, R ? '#eef3ee' : '#f7c3d4');
  const clusterRand = rng(71);
  for (let i = 0; i < 24; i++) {
    const a = clusterRand() * TAU;
    const d = clusterRand() * 16;
    const colour = R
      ? ['#ffffff', '#f4f7f5', '#ffe3ee'][i % 3]
      : ['#ff9ebb', '#ffb7c9', '#ffffff'][i % 3];
    circ(ctx, 560 + Math.cos(a) * d, 128 + Math.sin(a) * d * 0.85, 2.8 + clusterRand() * 3.2, colour);
  }

  // Koi pond.
  ctx.fillStyle = vgrad(ctx, 288, H, [
    [0, '#5ea8a0'],
    [0.4, '#3f8a8c'],
    [1, '#2a6a74'],
  ]);
  ctx.beginPath();
  ctx.moveTo(0, 300);
  ctx.quadraticCurveTo(150, 282, 308, 292);
  ctx.quadraticCurveTo(470, 302, 616, 290);
  ctx.lineTo(616, H);
  ctx.lineTo(0, H);
  ctx.closePath();
  ctx.fill();
  ripples(ctx, 79, 44, 6, 300, 604, 48, t, '#d8f2ec', 0.4);
  // Reflections of pagoda and bridge, wavering vertical strokes.
  const refl = rng(83);
  for (let i = 0; i < 26; i++) {
    const rx = 462 + refl() * 96;
    const ry = 298 + refl() * 50;
    ctx.save();
    ctx.globalAlpha = 0.16 + refl() * 0.2;
    seg(ctx, rx, ry, rx + 12 + refl() * 20, ry, i % 3 ? '#f2e4ce' : '#b8433f', 2.6);
    ctx.restore();
  }
  for (let i = 0; i < 20; i++) {
    const rx = 210 + refl() * 200;
    const ry = 300 + refl() * 46;
    ctx.save();
    ctx.globalAlpha = 0.14 + refl() * 0.18;
    seg(ctx, rx, ry, rx + 14 + refl() * 22, ry, '#d85a4a', 2.6);
    ctx.restore();
  }
  // Stepping stones across the shallows.
  const stones = [
    [120, 330, 26],
    [176, 342, 30],
    [392, 340, 28],
    [440, 328, 24],
  ];
  for (const [sx, sy, sr] of stones) {
    ell(ctx, sx, sy + 3, sr, sr * 0.34, 'rgba(20,60,66,0.45)');
    ell(ctx, sx, sy, sr, sr * 0.36, '#9aa5ad');
    ell(ctx, sx - sr * 0.24, sy - 2.4, sr * 0.55, sr * 0.2, '#bcc6cd');
  }
  // Lily pads with lotus blooms.
  const lilies = [
    [84, 318, 20],
    [150, 308, 15],
    [352, 322, 18],
    [540, 330, 21],
    [492, 306, 14],
  ];
  lilies.forEach(([lx, ly, lr], i) => {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.arc(lx, ly, lr, 0.5 + i, TAU - 0.4 + i);
    ctx.closePath();
    ctx.fillStyle = '#3f8a5a';
    ctx.fill();
    ctx.strokeStyle = 'rgba(220,250,230,0.5)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
    if (i % 2 === 0) {
      for (const s of [-1, 0, 1]) {
        ell(ctx, lx + s * 6, ly - 7 - (s === 0 ? 3 : 0), 5.4, 8, s === 0 ? '#ffb7c9' : '#ff9ebb', s * 0.5);
      }
      circ(ctx, lx, ly - 6, 3, '#ffd166');
    }
  });

  // Koi gliding under the surface.
  const koi = (kx, ky, angle, body, patch) => {
    ctx.save();
    ctx.translate(kx, ky);
    ctx.rotate(angle);
    const tailWag = Math.sin(t * 3 + kx) * 3;
    poly(ctx, [[-16, 0], [-28, -8 + tailWag], [-28, 8 + tailWag]], body);
    ell(ctx, 0, 0, 19, 8, body);
    ell(ctx, 5, -1.6, 8, 5, patch);
    ell(ctx, -6, 2, 6, 4, patch);
    ell(ctx, 2, -8, 7, 3.4, body, -0.6);
    ell(ctx, 2, 8, 7, 3.4, body, 0.6);
    circ(ctx, 14, -3.4, 1.7, '#263238');
    circ(ctx, 14, 3.4, 1.7, '#263238');
    ctx.restore();
  };
  // DIFFERENCE: the orange koi turns white.
  koi(298, 322, -0.24, R ? '#f7f3ea' : '#f2762e', R ? '#e8e0d0' : '#ffffff');
  koi(238, 316, 0.5, '#ffffff', '#e63946');
  koi(404, 312, 2.8, '#f2b13d', '#ffffff');

  // DIFFERENCE: the frog on its lily pad hops away.
  if (!R) {
    const fx = 150;
    const fy = 306;
    ell(ctx, fx - 10, fy + 2, 8, 4.4, '#4a9e57', 0.5);
    ell(ctx, fx + 10, fy + 2, 8, 4.4, '#4a9e57', -0.5);
    ell(ctx, fx, fy - 4, 12, 9, '#63b96e');
    ell(ctx, fx, fy, 7.6, 5.6, '#d8efc0');
    circ(ctx, fx - 6.4, fy - 12, 4.6, '#63b96e');
    circ(ctx, fx + 6.4, fy - 12, 4.6, '#63b96e');
    circ(ctx, fx - 6.4, fy - 12.6, 2.6, '#ffffff');
    circ(ctx, fx + 6.4, fy - 12.6, 2.6, '#ffffff');
    circ(ctx, fx - 6.4, fy - 12.2, 1.4, '#263238');
    circ(ctx, fx + 6.4, fy - 12.2, 1.4, '#263238');
    ell(ctx, fx - 9, fy - 5, 3.2, 2.2, 'rgba(255,150,160,0.7)');
    ell(ctx, fx + 9, fy - 5, 3.2, 2.2, 'rgba(255,150,160,0.7)');
    ctx.save();
    ctx.strokeStyle = '#2e6e3e';
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(fx, fy - 7, 5, Math.PI * 0.2, Math.PI * 0.8);
    ctx.stroke();
    ctx.restore();
  }

  // Ducks paddling on the right.
  const duck = (dx, dy, flip) => {
    const bobY = Math.sin(t * 1.7 + dx) * 1.6;
    ell(ctx, dx, dy + 9 + bobY, 26, 4.6, 'rgba(220,245,240,0.4)');
    ell(ctx, dx, dy + bobY, 19, 10.6, '#8a6a4a');
    ell(ctx, dx - flip * 4, dy - 2 + bobY, 12, 7.4, '#a8835e');
    poly(ctx, [[dx - flip * 16, dy - 3 + bobY], [dx - flip * 27, dy - 10 + bobY], [dx - flip * 14, dy + 4 + bobY]], '#75573c');
    circ(ctx, dx + flip * 16, dy - 11 + bobY, 8, '#2e7d6b');
    ell(ctx, dx + flip * 25, dy - 10 + bobY, 6.4, 3.2, '#f2b13d');
    circ(ctx, dx + flip * 18, dy - 13 + bobY, 1.6, '#1c2622');
    seg(ctx, dx + flip * 11, dy - 4 + bobY, dx + flip * 13, dy + 1 + bobY, '#ffffff', 3);
  };
  duck(438, 322, 1);
  // DIFFERENCE: the second duck swims away.
  if (!R) duck(486, 334, 1);

  // The red arched bridge.
  const bridgeY = (x) => 286 - Math.sin(((x - 188) / 248) * Math.PI) * 40;
  // Supports.
  for (const px of [232, 312, 392]) {
    ctx.fillStyle = '#7a3a34';
    ctx.fillRect(px - 6, bridgeY(px) + 8, 12, 316 - bridgeY(px));
    ell(ctx, px, 318, 20, 4.6, 'rgba(220,245,240,0.35)');
  }
  // Deck.
  ctx.beginPath();
  for (let x = 188; x <= 436; x += 8) {
    const y = bridgeY(x);
    if (x === 188) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  for (let x = 436; x >= 188; x -= 8) ctx.lineTo(x, bridgeY(x) + 13);
  ctx.closePath();
  ctx.fillStyle = '#c23b3b';
  ctx.fill();
  ctx.save();
  ctx.strokeStyle = 'rgba(110,30,30,0.55)';
  ctx.lineWidth = 2;
  for (let x = 200; x <= 428; x += 16) seg(ctx, x, bridgeY(x) + 1, x, bridgeY(x) + 12, 'rgba(110,30,30,0.55)', 2);
  ctx.restore();
  // Rails: posts and two curved rails.
  for (let x = 196; x <= 432; x += 24) {
    const y = bridgeY(x);
    seg(ctx, x, y, x, y - 26, '#a82f2f', 5);
    circ(ctx, x, y - 28, 4, '#7a3a34');
  }
  for (const lift of [26, 14]) {
    ctx.beginPath();
    for (let x = 192; x <= 436; x += 8) {
      const y = bridgeY(x) - lift;
      if (x === 192) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = lift === 26 ? '#d64545' : '#b83a3a';
    ctx.lineWidth = lift === 26 ? 6 : 4;
    ctx.lineCap = 'round';
    ctx.stroke();
  }
  // End posts with golden caps.
  for (const px of [190, 434]) {
    seg(ctx, px, bridgeY(px) + 4, px, bridgeY(px) - 34, '#a82f2f', 8);
    circ(ctx, px, bridgeY(px) - 38, 6.4, '#d9a441');
  }
  // DIFFERENCE: the lantern hanging at the bridge crown disappears.
  if (!R) {
    seg(ctx, 312, bridgeY(312) - 26, 312, bridgeY(312) - 12, '#5e3a2a', 2.2);
    paperLantern(ctx, 312, bridgeY(312) + 2, 12, '#ffcf5c');
  }

  // Stone lanterns on both banks.
  const stoneLantern = (lx, ly, lit) => {
    ell(ctx, lx, ly + 34, 24, 6, 'rgba(70,110,80,0.5)');
    rr(ctx, lx - 15, ly + 26, 30, 9, 3);
    ctx.fillStyle = '#8d99a4';
    ctx.fill();
    rr(ctx, lx - 5, ly + 6, 10, 22, 3);
    ctx.fillStyle = '#9aa5ad';
    ctx.fill();
    rr(ctx, lx - 14, ly - 2, 28, 9, 3);
    ctx.fillStyle = '#8d99a4';
    ctx.fill();
    rr(ctx, lx - 11, ly - 24, 22, 22, 4);
    ctx.fillStyle = lit ? '#ffe9a8' : '#5e6a72';
    ctx.fill();
    ctx.strokeStyle = '#77828c';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    seg(ctx, lx, ly - 24, lx, ly - 2, '#77828c', 2);
    if (lit) glow(ctx, lx, ly - 13, 34, '#ffd98a', 0.55);
    poly(ctx, [[lx - 19, ly - 24], [lx, ly - 40], [lx + 19, ly - 24]], '#77828c');
    circ(ctx, lx, ly - 43, 4.6, '#8d99a4');
  };
  // DIFFERENCE: the left stone lantern goes out.
  stoneLantern(96, 258, !R);
  stoneLantern(548, 264, true);

  // Drifting cherry petals, identical on both twins at any frozen t.
  const petals = rng(2024);
  ctx.save();
  for (let i = 0; i < 42; i++) {
    const px0 = petals() * W;
    const py0 = petals() * H;
    const fall = 12 + petals() * 16;
    const py = (py0 + t * fall) % (H + 10);
    const px = px0 + Math.sin(t * 1.1 + i * 2.4) * 14;
    ctx.save();
    ctx.translate(px, py - 5);
    ctx.rotate(t * 0.9 + i * 1.7);
    ctx.globalAlpha = 0.55 + petals() * 0.4;
    ell(ctx, 0, 0, 4.6, 2.8, i % 3 ? '#ffb7c9' : '#ffd7e3');
    ctx.restore();
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Scene catalogue: metadata plus the difference data the game logic uses.
// ---------------------------------------------------------------------------

export const SCENES = [
  {
    id: 'harbor',
    name: 'Lantern Harbor',
    sub: 'Dusk over the water',
    accent: '#ffb37a',
    draw: drawHarbor,
    diffs: [
      { x: 58, y: 46, r: 30, label: 'The crescent moon flipped around' },
      { x: 200, y: 82, r: 27, label: 'A paper lantern turned teal' },
      { x: 360, y: 118, r: 27, label: 'A seagull vanished' },
      { x: 74, y: 178, r: 24, label: 'A town window went dark' },
      { x: 520, y: 79, r: 32, label: 'The lighthouse lamp went out' },
      { x: 195, y: 222, r: 32, label: 'The sail lost its teal stripe' },
      { x: 443, y: 218, r: 25, label: 'The little pennant disappeared' },
      { x: 330, y: 310, r: 30, label: 'The buoy changed colour' },
    ],
  },
  {
    id: 'cabin',
    name: 'Pinecone Cabin',
    sub: 'Aurora and fresh snow',
    accent: '#8be8c8',
    draw: drawCabin,
    diffs: [
      { x: 478, y: 56, r: 30, label: 'The tree-top star vanished' },
      { x: 52, y: 196, r: 34, label: 'The deer wandered off' },
      { x: 340, y: 74, r: 32, label: 'The chimney smoke disappeared' },
      { x: 445, y: 158, r: 25, label: 'A gold ornament turned pink' },
      { x: 207, y: 203, r: 23, label: 'A string-light bulb went out' },
      { x: 235, y: 226, r: 30, label: 'The cabin window went dark' },
      { x: 104, y: 237, r: 30, label: 'The snowman swapped his scarf' },
      { x: 516, y: 315, r: 30, label: 'A gift box disappeared' },
    ],
  },
  {
    id: 'market',
    name: 'Sunbeam Market',
    sub: 'Golden hour on the high street',
    accent: '#ffd166',
    draw: drawMarket,
    diffs: [
      { x: 530, y: 116, r: 36, label: 'The clock hands jumped' },
      { x: 288, y: 90, r: 27, label: 'A bunting flag changed colour' },
      { x: 120, y: 198, r: 29, label: 'The awning turned teal' },
      { x: 292, y: 209, r: 32, label: 'The sign flipped to CLOSED' },
      { x: 129, y: 236, r: 27, label: 'The oranges became lemons' },
      { x: 341, y: 238, r: 34, label: 'The ginger cat vanished' },
      { x: 503, y: 276, r: 28, label: 'The basket flowers disappeared' },
      { x: 88, y: 318, r: 27, label: 'A pigeon flew away' },
      { x: 570, y: 196, r: 28, label: 'The street lamp went out' },
    ],
  },
  {
    id: 'garden',
    name: 'Sakura Garden',
    sub: 'Petals over the koi pond',
    accent: '#ffb7c9',
    draw: drawGarden,
    diffs: [
      { x: 150, y: 76, r: 38, label: 'The snowcap shrank' },
      { x: 510, y: 42, r: 27, label: 'The pagoda finial vanished' },
      { x: 560, y: 128, r: 30, label: 'A blossom cluster turned white' },
      { x: 496, y: 206, r: 27, label: 'The pagoda banner changed colour' },
      { x: 312, y: 248, r: 27, label: 'The bridge lantern disappeared' },
      { x: 96, y: 245, r: 30, label: 'A stone lantern went out' },
      { x: 150, y: 302, r: 27, label: 'The frog hopped away' },
      { x: 298, y: 322, r: 30, label: 'The orange koi turned white' },
      { x: 486, y: 330, r: 32, label: 'A duck swam away' },
    ],
  },
];

export const TOTAL_DIFFS = SCENES.reduce((sum, s) => sum + s.diffs.length, 0);
