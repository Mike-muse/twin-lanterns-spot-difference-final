// main.js — Twin Lanterns game logic, rendering and input.
//
// The file is split in two halves:
//   1. A pure logic layer (Session, scoring, star rating) with no DOM
//      access, so it can be unit-tested under Node.
//   2. The browser shell: canvas letterboxing, drawing the header /
//      panels / overlays, pointer + keyboard input, particles, the
//      magnifier lens, and deterministic ?shot= states for screenshots.

import {
  HEADER_H,
  PANEL_H,
  PANEL_LX,
  PANEL_RX,
  PANEL_W,
  PANEL_Y,
  STAGE_H,
  STAGE_W,
  TAU,
  circ,
  clamp,
  easeBack,
  easeOut,
  ell,
  fmtTime,
  glow,
  hash01,
  rng,
  rr,
  seg,
  sparkle,
  starPath,
  text,
} from './util.js';
import { SCENES, TOTAL_DIFFS } from './scenes.js';
import { isMuted, setMuted, sfx } from './audio.js';

// ---------------------------------------------------------------------------
// Pure logic
// ---------------------------------------------------------------------------

/** Points for a find at the given streak length (1-based), capped. */
export function pointsForStreak(streak) {
  return Math.min(150 + 25 * Math.max(0, streak - 1), 250);
}

/** Par times (seconds) per level, used for the time bonus and stars. */
export const PAR_TIMES = [170, 200, 230, 260];

/** Time bonus awarded on level completion, 0..400. */
export function timeBonus(level, elapsed) {
  const par = PAR_TIMES[level] ?? 200;
  return clamp(Math.round((par * 1.6 - elapsed) * 2), 0, 400);
}

/**
 * Star rating for a finished level: start at three, lose one for a slow
 * run, one for sloppy guessing, one for leaning on hints. Never below 1
 * for a completed level.
 */
export function starRating(level, elapsed, mistakes, hintsUsed) {
  const par = PAR_TIMES[level] ?? 200;
  let stars = 3;
  if (elapsed > par) stars -= 1;
  if (mistakes >= 3) stars -= 1;
  if (hintsUsed >= 2) stars -= 1;
  if (elapsed > par * 1.8 || mistakes >= 6) stars -= 1;
  return clamp(stars, 1, 3);
}

/**
 * One play session across all four levels. Score accounting is exact:
 * every point a level earns (finds, penalties, time bonus) is tracked in
 * `levelNet` / `contributions`, so restarting or replaying a level
 * refunds precisely what it earned — no score farming by replaying the
 * easy harbour over and over.
 */
export class Session {
  constructor() {
    this.score = 0;
    this.contributions = SCENES.map(() => 0);
    this.completed = SCENES.map(() => false);
    this.bestStars = SCENES.map(() => 0);
    this.level = 0;
    this.resetLevel(0);
  }

  /** Clear per-level state without touching the banked score. */
  resetLevel(level) {
    this.level = level;
    this.found = new Set();
    this.mistakes = 0;
    this.hintsLeft = 3;
    this.hintsUsed = 0;
    this.streak = 0;
    this.bestStreak = 0;
    this.elapsed = 0;
    this.levelNet = 0;
    this.finished = false;
    this.lastBonus = 0;
    this.lastStars = 0;
  }

  /**
   * Start (or replay) a level. Replaying a completed level first refunds
   * its banked contribution, so the total always reflects one run of
   * each scene.
   */
  startLevel(level) {
    if (this.contributions[level] !== 0) {
      this.score -= this.contributions[level];
      this.contributions[level] = 0;
    }
    this.completed[level] = false;
    this.resetLevel(level);
  }

  /** Restart the current level, refunding everything it earned so far. */
  restartLevel() {
    this.score -= this.levelNet;
    this.resetLevel(this.level);
  }

  get scene() {
    return SCENES[this.level];
  }

  get remaining() {
    return this.scene.diffs.length - this.found.size;
  }

  get allComplete() {
    return this.completed.every(Boolean);
  }

  /**
   * Register a guess at panel coordinates (x, y). Returns a result object
   * describing what happened; the shell turns it into rings, banners and
   * sound. Tapping an already-found difference is never a mistake.
   */
  guess(x, y) {
    if (this.finished) return { type: 'ignored' };
    let best = -1;
    let bestDist = Infinity;
    this.scene.diffs.forEach((diff, i) => {
      const d = Math.hypot(x - diff.x, y - diff.y);
      if (d <= diff.r && d < bestDist) {
        best = i;
        bestDist = d;
      }
    });
    if (best === -1) {
      this.mistakes += 1;
      this.streak = 0;
      this.elapsed += 5; // time penalty
      this.score -= 25;
      this.levelNet -= 25;
      return { type: 'wrong', mistakes: this.mistakes };
    }
    if (this.found.has(best)) {
      return { type: 'already', index: best, diff: this.scene.diffs[best] };
    }
    this.found.add(best);
    this.streak += 1;
    this.bestStreak = Math.max(this.bestStreak, this.streak);
    const points = pointsForStreak(this.streak);
    this.score += points;
    this.levelNet += points;
    const result = {
      type: 'found',
      index: best,
      diff: this.scene.diffs[best],
      points,
      streak: this.streak,
      complete: false,
    };
    if (this.found.size === this.scene.diffs.length) {
      result.complete = true;
      this.finishLevel();
      result.bonus = this.lastBonus;
      result.stars = this.lastStars;
    }
    return result;
  }

  /** Spend a hint: returns the index of a remaining difference, or -1. */
  useHint() {
    if (this.finished || this.hintsLeft <= 0) return -1;
    const remainingIdx = this.scene.diffs
      .map((_, i) => i)
      .filter((i) => !this.found.has(i));
    if (remainingIdx.length === 0) return -1;
    this.hintsLeft -= 1;
    this.hintsUsed += 1;
    // Point at the remaining difference nearest the panel centre-ish
    // spread: deterministic, and tends to be one the eye keeps skipping.
    return remainingIdx[Math.floor(remainingIdx.length / 2)];
  }

  /** Bank the level: time bonus, stars, contribution record. */
  finishLevel() {
    this.finished = true;
    this.lastBonus = timeBonus(this.level, this.elapsed);
    this.score += this.lastBonus;
    this.levelNet += this.lastBonus;
    this.lastStars = starRating(this.level, this.elapsed, this.mistakes, this.hintsUsed);
    this.bestStars[this.level] = Math.max(this.bestStars[this.level], this.lastStars);
    this.contributions[this.level] = this.levelNet;
    this.completed[this.level] = true;
  }
}

// ---------------------------------------------------------------------------
// Browser shell
// ---------------------------------------------------------------------------

const SHOT_PRESETS = {
  harbor: { level: 0, found: [0, 1, 4], streak: 3, elapsed: 47, mistakes: 1, hintsLeft: 2 },
  cabin: { level: 1, found: [3, 5, 6, 0], streak: 4, elapsed: 63, mistakes: 0, hintsLeft: 3 },
  market: { level: 2, found: [0, 3, 5], streak: 3, elapsed: 58, mistakes: 1, hintsLeft: 2 },
  garden: { level: 3, found: [6, 7, 0], streak: 3, elapsed: 74, mistakes: 0, hintsLeft: 2 },
};

function boot() {
  const canvas = document.getElementById('game');
  const statusEl = document.getElementById('status');
  const ctx = canvas.getContext('2d');

  const params = new URLSearchParams(window.location.search);
  const shotName = params.get('shot');
  const shotMode = Boolean(shotName);
  const seed = Number(params.get('seed') ?? 1) || 1;

  const session = new Session();
  let screen = 'title'; // title | playing | complete | final
  let paused = false;
  let banner = null; // { text, tone, until }
  let hintIndex = -1;
  let hintUntil = 0;
  let lensLocked = false;
  let spaceLens = false;
  let pointer = { x: STAGE_W / 2, y: STAGE_H / 2, seen: false };
  let crosshair = { panel: 0, x: PANEL_W / 2, y: PANEL_H / 2, active: false };
  let lastInput = 'pointer';
  let particles = [];
  let floaters = [];
  let confetti = [];
  let ringPops = new Map(); // diff index -> start time, for the pop-in
  let wrongMark = null; // { panel, x, y, until }
  let completeAt = 0;
  let bestScore = 0;
  try {
    bestScore = Number(window.localStorage.getItem('twin-lanterns-best') ?? 0) || 0;
  } catch {
    bestScore = 0;
  }

  // Offscreen panel renders: the magnifier samples these, and they keep
  // the lens pixel-consistent with the pictures underneath.
  const panelCanvases = [document.createElement('canvas'), document.createElement('canvas')];
  panelCanvases.forEach((c) => {
    c.width = PANEL_W;
    c.height = PANEL_H;
  });

  let view = { scale: 1, ox: 0, oy: 0, portrait: false };
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(window.innerWidth * dpr);
    canvas.height = Math.round(window.innerHeight * dpr);
    const scale = Math.min(window.innerWidth / STAGE_W, window.innerHeight / STAGE_H);
    view = {
      scale: scale * dpr,
      ox: ((window.innerWidth - STAGE_W * scale) / 2) * dpr,
      oy: ((window.innerHeight - STAGE_H * scale) / 2) * dpr,
      portrait: window.innerHeight > window.innerWidth,
    };
  }
  window.addEventListener('resize', resize);
  resize();

  function announce(message) {
    if (statusEl) statusEl.textContent = message;
  }

  function setBanner(message, tone = 'good', seconds = 3.2) {
    banner = { text: message, tone, until: shotMode ? Infinity : performance.now() / 1000 + seconds };
    announce(message);
  }

  function saveBest() {
    if (session.score > bestScore) {
      bestScore = session.score;
      try {
        window.localStorage.setItem('twin-lanterns-best', String(bestScore));
      } catch {
        /* storage unavailable: the session score still stands */
      }
    }
  }

  // --- deterministic screenshot states ------------------------------------
  function applyShot(name) {
    if (name === 'title') {
      screen = 'title';
      return;
    }
    if (name === 'complete') {
      session.startLevel(3);
      session.elapsed = 96;
      session.mistakes = 1;
      session.hintsLeft = 3;
      session.hintsUsed = 0;
      session.streak = 5;
      session.bestStreak = 6;
      session.scene.diffs.forEach((_, i) => session.found.add(i));
      session.levelNet = 1525;
      session.score = 1525;
      session.finishLevel();
      session.lastStars = 3;
      session.bestStars[3] = 3;
      screen = 'complete';
      completeAt = -10; // stars already settled in the still frame
      spawnConfetti(140, true);
      setBanner('Sakura Garden complete — every difference found!', 'good');
      return;
    }
    const preset = SHOT_PRESETS[name];
    if (!preset) {
      screen = 'title';
      return;
    }
    session.startLevel(preset.level);
    preset.found.forEach((i) => session.found.add(i));
    session.streak = preset.streak;
    session.bestStreak = preset.streak;
    session.elapsed = preset.elapsed;
    session.mistakes = preset.mistakes;
    session.hintsLeft = preset.hintsLeft;
    session.hintsUsed = 3 - preset.hintsLeft;
    let earned = 0;
    for (let s = 1; s <= preset.found.length; s++) earned += pointsForStreak(s);
    earned -= preset.mistakes * 25;
    session.levelNet = earned;
    session.score = earned;
    screen = 'playing';
    const last = session.scene.diffs[preset.found[preset.found.length - 1]];
    setBanner(`Found: ${last.label} — streak x${preset.streak}!`, 'good');
    // A frozen sparkle burst around the most recent find, both panels.
    spawnSparkles(last.x, last.y, true);
    if (name === 'garden') {
      lensLocked = true;
      pointer = { x: PANEL_RX + 150, y: PANEL_Y + 84, seen: true };
      lastInput = 'pointer';
    }
  }

  // --- effects -------------------------------------------------------------
  function spawnSparkles(panelX, panelY, frozen = false) {
    const rand = rng(seed * 977 + Math.round(panelX * 3 + panelY));
    for (const originX of [PANEL_LX, PANEL_RX]) {
      for (let i = 0; i < 16; i++) {
        const angle = rand() * TAU;
        const speed = 26 + rand() * 74;
        particles.push({
          x: originX + panelX,
          y: PANEL_Y + panelY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 26,
          life: frozen ? 0.55 : 0,
          maxLife: 0.85,
          size: 2.4 + rand() * 4.4,
          colour: ['#ffd166', '#fff3c4', '#ffb7c9', '#8be8c8'][i % 4],
          rot: rand() * TAU,
          frozen,
        });
      }
    }
  }

  function spawnConfetti(count, frozen = false) {
    const rand = rng(seed * 31337 + count);
    const colours = ['#ffd166', '#ff6b5e', '#2ec4b6', '#ff8ac2', '#6bb8ff', '#8be8c8'];
    for (let i = 0; i < count; i++) {
      confetti.push({
        x: rand() * STAGE_W,
        y: frozen ? rand() * STAGE_H * 0.85 : -16 - rand() * 130,
        vx: (rand() - 0.5) * 46,
        vy: 52 + rand() * 84,
        w: 5 + rand() * 6,
        h: 8 + rand() * 8,
        rot: rand() * TAU,
        vr: (rand() - 0.5) * 7,
        colour: colours[i % colours.length],
        frozen,
      });
    }
  }

  function addFloater(panelX, panelY, message, colour = '#ffd166') {
    for (const originX of [PANEL_LX, PANEL_RX]) {
      floaters.push({
        x: originX + panelX,
        y: PANEL_Y + panelY - 34,
        text: message,
        colour,
        life: 0,
        maxLife: 1.25,
      });
    }
  }

  // --- game flow -----------------------------------------------------------
  function startLevel(level) {
    session.startLevel(level);
    screen = 'playing';
    paused = false;
    hintIndex = -1;
    ringPops = new Map();
    particles = [];
    floaters = [];
    confetti = [];
    const scene = session.scene;
    setBanner(
      `${scene.name}: find ${scene.diffs.length} differences. Click either picture!`,
      'info',
      3.6,
    );
    announce(`${scene.name}. Find ${scene.diffs.length} differences.`);
  }

  function onGuess(panel, panelX, panelY) {
    if (screen !== 'playing' || paused) return;
    const result = session.guess(panelX, panelY);
    const now = performance.now() / 1000;
    if (result.type === 'found') {
      ringPops.set(result.index, now);
      if (hintIndex === result.index) hintIndex = -1;
      spawnSparkles(result.diff.x, result.diff.y);
      addFloater(result.diff.x, result.diff.y, `+${result.points}`);
      sfx.find(result.streak);
      setBanner(
        `Found: ${result.diff.label} — streak x${result.streak}! ${session.remaining} to go.`,
        'good',
      );
      if (result.complete) {
        completeAt = now;
        spawnConfetti(session.allComplete ? 190 : 130);
        if (session.allComplete) sfx.finale();
        else sfx.complete(result.stars);
        saveBest();
        // Let the final ring and sparkles breathe before the card rises.
        window.setTimeout(() => {
          screen = session.allComplete ? 'final' : 'complete';
        }, shotMode ? 0 : 950);
        setBanner(
          `${session.scene.name} complete! Time bonus +${result.bonus}.`,
          'good',
          4,
        );
      }
    } else if (result.type === 'already') {
      sfx.already();
      setBanner(`Already found: ${result.diff.label}. No penalty — keep looking!`, 'info', 2.2);
    } else if (result.type === 'wrong') {
      wrongMark = { panel, x: panelX, y: panelY, until: now + 0.65 };
      sfx.wrong();
      setBanner('Not there — −25 pts and +5s. Streak reset.', 'bad', 2.4);
    }
  }

  function onHint() {
    if (screen !== 'playing' || paused) return;
    const idx = session.useHint();
    if (idx === -1) {
      setBanner('No hints left this level — trust your eyes!', 'info', 2.4);
      return;
    }
    hintIndex = idx;
    hintUntil = performance.now() / 1000 + 2.8;
    sfx.hint();
    setBanner(`Hint: look for the golden ring. ${session.hintsLeft} hint(s) left.`, 'info', 2.8);
  }

  function onRestart() {
    if (screen !== 'playing' && screen !== 'complete') return;
    session.restartLevel();
    screen = 'playing';
    paused = false;
    hintIndex = -1;
    ringPops = new Map();
    particles = [];
    floaters = [];
    confetti = [];
    sfx.click();
    setBanner(`${session.scene.name} restarted — score refunded, fresh eyes!`, 'info', 2.8);
  }

  // --- layout: buttons and cards (shared by drawing and hit-testing) ------
  function headerButtons() {
    const labels = [
      { id: 'hint', label: `Hint ${session.hintsLeft}`, key: 'H' },
      { id: 'zoom', label: lensLocked ? 'Zoom on' : 'Zoom', key: 'Z' },
      { id: 'pause', label: paused ? 'Resume' : 'Pause', key: 'P' },
      { id: 'mute', label: isMuted() ? 'Muted' : 'Sound', key: 'M' },
      { id: 'restart', label: 'Restart', key: 'R' },
      { id: 'menu', label: 'Levels', key: 'Esc' },
    ];
    const w = 82;
    const gap = 7;
    const total = labels.length * w + (labels.length - 1) * gap;
    return labels.map((b, i) => ({
      ...b,
      x: STAGE_W - 16 - total + i * (w + gap),
      y: 13,
      w,
      h: 44,
    }));
  }

  function titleCards() {
    const cardW = 298;
    const cardH = 292;
    const gap = 16;
    const total = cardW * 4 + gap * 3;
    const x0 = (STAGE_W - total) / 2;
    return SCENES.map((scene, i) => ({
      scene,
      level: i,
      x: x0 + i * (cardW + gap),
      y: 132,
      w: cardW,
      h: cardH,
    }));
  }

  function overlayButtons() {
    if (screen === 'complete') {
      if (session.level >= SCENES.length - 1) {
        return [
          { id: 'replay', label: 'Replay', x: STAGE_W / 2 - 160, y: 356, w: 152, h: 48, primary: true },
          { id: 'menu', label: 'Levels', x: STAGE_W / 2 + 8, y: 356, w: 152, h: 48 },
        ];
      }
      return [
        { id: 'next', label: 'Next level ▸', x: STAGE_W / 2 - 238, y: 356, w: 148, h: 48, primary: true },
        { id: 'replay', label: 'Replay', x: STAGE_W / 2 - 74, y: 356, w: 148, h: 48 },
        { id: 'menu', label: 'Levels', x: STAGE_W / 2 + 90, y: 356, w: 148, h: 48 },
      ];
    }
    if (screen === 'final') {
      return [
        { id: 'again', label: 'Play again', x: STAGE_W / 2 - 160, y: 356, w: 152, h: 48, primary: true },
        { id: 'menu', label: 'Levels', x: STAGE_W / 2 + 8, y: 356, w: 152, h: 48 },
      ];
    }
    if (paused) {
      return [
        { id: 'pause', label: 'Resume', x: STAGE_W / 2 - 160, y: 272, w: 152, h: 48, primary: true },
        { id: 'menu', label: 'Levels', x: STAGE_W / 2 + 8, y: 272, w: 152, h: 48 },
      ];
    }
    return [];
  }

  // --- drawing -------------------------------------------------------------
  function drawBackdrop(t) {
    ctx.fillStyle = (() => {
      const g = ctx.createLinearGradient(0, 0, 0, STAGE_H);
      g.addColorStop(0, '#1d1836');
      g.addColorStop(0.55, '#2a2148');
      g.addColorStop(1, '#191430');
      return g;
    })();
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    // Faint drifting lantern glows behind everything.
    const rand = rng(4242);
    for (let i = 0; i < 14; i++) {
      const gx = rand() * STAGE_W;
      const gy = rand() * STAGE_H;
      const gr = 26 + rand() * 60;
      const sway = Math.sin(t * 0.4 + i * 1.9) * 7;
      glow(ctx, gx + sway, gy, gr, ['#ffb37a', '#ff8ac2', '#8be8c8'][i % 3], 0.1);
    }
  }

  function drawButton(btn, hovered) {
    const active = (btn.id === 'zoom' && lensLocked) || btn.primary;
    rr(ctx, btn.x, btn.y, btn.w, btn.h, 12);
    ctx.fillStyle = active ? '#e8a13b' : hovered ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.11)';
    ctx.fill();
    ctx.strokeStyle = active ? '#ffd98a' : 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    text(ctx, btn.label, btn.x + btn.w / 2, btn.y + btn.h / 2 - (btn.key ? 6 : 0), {
      size: btn.h > 46 ? 18 : 15.5,
      weight: 700,
      colour: active ? '#33200c' : '#f4efff',
      align: 'center',
    });
    if (btn.key) {
      text(ctx, btn.key, btn.x + btn.w / 2, btn.y + btn.h / 2 + 12, {
        size: 10.5,
        weight: 600,
        colour: active ? 'rgba(51,32,12,0.7)' : 'rgba(230,224,255,0.55)',
        align: 'center',
      });
    }
  }

  function drawHeader(t) {
    const scene = session.scene;
    // Level title and progress.
    text(ctx, `${session.level + 1} · ${scene.name}`, 18, 26, {
      size: 21,
      weight: 800,
      colour: '#ffffff',
    });
    text(
      ctx,
      `Found ${session.found.size} of ${scene.diffs.length} · ${session.remaining} left`,
      18,
      52,
      { size: 14.5, weight: 600, colour: scene.accent },
    );
    // Pips: one per difference, filled as they are found.
    const pipY = 52;
    const pipX0 = 252;
    scene.diffs.forEach((_, i) => {
      const found = session.found.has(i);
      const px = pipX0 + i * 21;
      if (found) glow(ctx, px, pipY, 11, scene.accent, 0.55);
      circ(ctx, px, pipY, 6.4, found ? scene.accent : 'rgba(255,255,255,0.16)');
      if (found) {
        ctx.save();
        ctx.strokeStyle = '#2a2148';
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(px - 3, pipY);
        ctx.lineTo(px - 0.8, pipY + 2.6);
        ctx.lineTo(px + 3.4, pipY - 2.8);
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.save();
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(px, pipY, 6.4, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
    });
    // Stat pills: time, score, streak, mistakes.
    const stats = [
      { label: 'TIME', value: fmtTime(session.elapsed), colour: '#a8d4f0' },
      { label: 'SCORE', value: String(session.score), colour: '#ffd166' },
      {
        label: 'STREAK',
        value: session.streak > 0 ? `x${session.streak}` : '—',
        colour: session.streak >= 3 ? '#ff9e57' : '#e6e0ff',
      },
      { label: 'MISSES', value: String(session.mistakes), colour: '#ff9a9a' },
    ];
    stats.forEach((stat, i) => {
      const px = 258 + i * 104;
      rr(ctx, px, 10, 96, 34, 10);
      ctx.fillStyle = 'rgba(255,255,255,0.09)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      text(ctx, stat.label, px + 12, 27, { size: 10.5, weight: 700, colour: 'rgba(230,224,255,0.6)' });
      text(ctx, stat.value, px + 86, 27, {
        size: 17,
        weight: 800,
        colour: stat.colour,
        align: 'right',
      });
    });
    if (session.streak >= 3) {
      const flicker = 1 + Math.sin(t * 9) * 0.12;
      sparkle(ctx, 258 + 2 * 104 + 84, 12, 7 * flicker, '#ffb37a', t * 2);
    }
    // Buttons.
    for (const btn of headerButtons()) {
      const hovered =
        pointer.seen &&
        pointer.x >= btn.x &&
        pointer.x <= btn.x + btn.w &&
        pointer.y >= btn.y &&
        pointer.y <= btn.y + btn.h;
      drawButton(btn, hovered);
    }
  }

  function renderPanels(t) {
    const scene = session.scene;
    panelCanvases.forEach((c, variant) => {
      const pctx = c.getContext('2d');
      pctx.clearRect(0, 0, PANEL_W, PANEL_H);
      pctx.save();
      rr(pctx, 0, 0, PANEL_W, PANEL_H, 14);
      pctx.clip();
      scene.draw(pctx, variant, t);
      pctx.restore();
    });
  }

  function drawRing(cx, cy, radius, colour, width, alpha = 1) {
    radius = Math.max(0.1, radius); // pop-in animations start near zero
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  function drawPanels(t, now) {
    const scene = session.scene;
    renderPanels(t);
    const origins = [PANEL_LX, PANEL_RX];
    origins.forEach((ox, variant) => {
      // Frame and soft shadow.
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.5)';
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 5;
      rr(ctx, ox, PANEL_Y, PANEL_W, PANEL_H, 14);
      ctx.fillStyle = '#14102a';
      ctx.fill();
      ctx.restore();
      ctx.drawImage(panelCanvases[variant], ox, PANEL_Y);
      rr(ctx, ox, PANEL_Y, PANEL_W, PANEL_H, 14);
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Corner chip naming the panel, bottom-left where no difference
      // ring can cover it.
      const chip = variant === 0 ? 'ORIGINAL' : 'TWIN';
      rr(ctx, ox + 10, PANEL_Y + PANEL_H - 34, 86, 24, 12);
      ctx.fillStyle = 'rgba(20,14,40,0.62)';
      ctx.fill();
      text(ctx, chip, ox + 53, PANEL_Y + PANEL_H - 21.5, {
        size: 12,
        weight: 800,
        colour: '#ffe9c9',
        align: 'center',
      });
    });

    // Found rings on BOTH pictures: thin, weak glow, difference readable.
    for (const idx of session.found) {
      const diff = scene.diffs[idx];
      const popStart = ringPops.get(idx);
      // easeBack dips slightly below zero at the very start; clamp so the
      // ring radius can never go negative (arc() throws on negative radii).
      const pop = popStart === undefined ? 1 : Math.max(0.02, easeBack((now - popStart) / 0.38));
      const radius = Math.max(13, diff.r * 0.88) * (shotMode ? 1 : pop);
      for (const ox of origins) {
        const cx = ox + diff.x;
        const cy = PANEL_Y + diff.y;
        glow(ctx, cx, cy, radius * 1.5, '#ffd166', 0.16);
        drawRing(cx, cy, radius + 2.6, 'rgba(30,20,50,0.55)', 5.4);
        drawRing(cx, cy, radius, '#ffffff', 2.8);
        drawRing(cx, cy, radius - 3.4, scene.accent, 1.8, 0.95);
        // Check badge riding the ring's top-right.
        const bx = cx + radius * 0.72;
        const by = cy - radius * 0.72;
        circ(ctx, bx, by, 9.5, '#3fae6a');
        ctx.save();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(bx - 4.2, by + 0.4);
        ctx.lineTo(bx - 1.2, by + 3.6);
        ctx.lineTo(bx + 4.6, by - 3.8);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Golden pulsing hint ring.
    if (hintIndex >= 0 && now < hintUntil) {
      const diff = scene.diffs[hintIndex];
      const pulse = 1 + Math.sin(now * 6.2) * 0.14;
      for (const ox of origins) {
        const cx = ox + diff.x;
        const cy = PANEL_Y + diff.y;
        glow(ctx, cx, cy, diff.r * 1.9, '#ffd166', 0.4);
        drawRing(cx, cy, diff.r * pulse, '#ffd166', 4);
        drawRing(cx, cy, diff.r * pulse + 7, 'rgba(255,209,102,0.5)', 2.4);
      }
    }

    // Wrong-tap marker: a fading red X where the guess landed.
    if (wrongMark && now < wrongMark.until) {
      const fade = clamp((wrongMark.until - now) / 0.65, 0, 1);
      const cx = origins[wrongMark.panel] + wrongMark.x;
      const cy = PANEL_Y + wrongMark.y;
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.strokeStyle = '#ff5e5e';
      ctx.lineWidth = 4.4;
      ctx.lineCap = 'round';
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(cx - 11 * s, cy - 11);
        ctx.lineTo(cx + 11 * s, cy + 11);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Keyboard crosshair.
    if (crosshair.active && screen === 'playing' && !paused) {
      const cx = origins[crosshair.panel] + crosshair.x;
      const cy = PANEL_Y + crosshair.y;
      ctx.save();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.2;
      ctx.shadowColor = 'rgba(0,0,0,0.7)';
      ctx.shadowBlur = 4;
      ctx.beginPath();
      ctx.arc(cx, cy, 15, 0, TAU);
      ctx.stroke();
      for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
        seg(ctx, cx + dx * 19, cy + dy * 19, cx + dx * 27, cy + dy * 27, '#ffffff', 2.4);
      }
      circ(ctx, cx, cy, 2.2, '#ffd166');
      ctx.restore();
    }
  }

  function lensCentre() {
    if (lastInput === 'keys' && crosshair.active) {
      return {
        x: (crosshair.panel === 0 ? PANEL_LX : PANEL_RX) + crosshair.x,
        y: PANEL_Y + crosshair.y,
        panel: crosshair.panel,
      };
    }
    const panel = pointer.x < STAGE_W / 2 ? 0 : 1;
    return { x: pointer.x, y: pointer.y, panel };
  }

  function drawLens() {
    if (!(lensLocked || spaceLens) || screen !== 'playing' || paused) return;
    const centre = lensCentre();
    const ox = centre.panel === 0 ? PANEL_LX : PANEL_RX;
    const localX = clamp(centre.x - ox, 0, PANEL_W);
    const localY = clamp(centre.y - PANEL_Y, 0, PANEL_H);
    const lensR = 112;
    const zoom = 2.1;
    const cx = ox + localX;
    const cy = PANEL_Y + localY;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 22;
    circ(ctx, cx, cy, lensR, '#14102a');
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, lensR - 4, 0, TAU);
    ctx.clip();
    ctx.drawImage(
      panelCanvases[centre.panel],
      localX - lensR / zoom,
      localY - lensR / zoom,
      (lensR * 2) / zoom,
      (lensR * 2) / zoom,
      cx - lensR,
      cy - lensR,
      lensR * 2,
      lensR * 2,
    );
    // Rings stay visible through the glass, magnified with the picture.
    for (const idx of session.found) {
      const diff = session.scene.diffs[idx];
      drawRing(
        cx + (diff.x - localX) * zoom,
        cy + (diff.y - localY) * zoom,
        Math.max(13, diff.r * 0.88) * zoom,
        'rgba(255,255,255,0.9)',
        3,
      );
    }
    // Glass sheen.
    const sheen = ctx.createLinearGradient(cx - lensR, cy - lensR, cx + lensR, cy + lensR);
    sheen.addColorStop(0, 'rgba(255,255,255,0.2)');
    sheen.addColorStop(0.42, 'rgba(255,255,255,0)');
    sheen.addColorStop(1, 'rgba(255,255,255,0.08)');
    ctx.fillStyle = sheen;
    ctx.fillRect(cx - lensR, cy - lensR, lensR * 2, lensR * 2);
    ctx.restore();
    // Brass rim and handle.
    drawRing(cx, cy, lensR - 2, '#d9a441', 6);
    drawRing(cx, cy, lensR - 7, 'rgba(255,240,200,0.85)', 2);
    const handleAngle = Math.PI * 0.25;
    seg(
      ctx,
      cx + Math.cos(handleAngle) * lensR,
      cy + Math.sin(handleAngle) * lensR,
      cx + Math.cos(handleAngle) * (lensR + 44),
      cy + Math.sin(handleAngle) * (lensR + 44),
      '#8a5a2e',
      15,
    );
    circ(ctx, cx, cy, 3, 'rgba(255,209,102,0.95)');
  }

  function drawBanner(now) {
    if (!banner || now > banner.until) return;
    const tones = {
      good: { bg: 'rgba(38,92,58,0.92)', edge: '#6be4a8', fg: '#eafff2' },
      bad: { bg: 'rgba(110,40,44,0.92)', edge: '#ff9a9a', fg: '#fff0f0' },
      info: { bg: 'rgba(38,44,92,0.92)', edge: '#a8c4ff', fg: '#eef3ff' },
    };
    const tone = tones[banner.tone] ?? tones.info;
    const w = Math.min(980, 44 + banner.text.length * 9.4);
    const x = (STAGE_W - w) / 2;
    const y = STAGE_H - 40;
    rr(ctx, x, y, w, 32, 16);
    ctx.fillStyle = tone.bg;
    ctx.fill();
    ctx.strokeStyle = tone.edge;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    text(ctx, banner.text, STAGE_W / 2, y + 16.5, {
      size: 16.5,
      weight: 700,
      colour: tone.fg,
      align: 'center',
    });
  }

  function drawEffects(dt) {
    // Sparkle bursts.
    particles = particles.filter((p) => p.life < p.maxLife);
    for (const p of particles) {
      if (!p.frozen) {
        p.life += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 130 * dt;
        p.vx *= 0.94;
      }
      const f = 1 - p.life / p.maxLife;
      ctx.save();
      ctx.globalAlpha = clamp(f, 0, 1);
      sparkle(ctx, p.x, p.y, p.size * (0.5 + f * 0.7), p.colour, p.rot + p.life * 3);
      ctx.restore();
    }
    // Floating points, offset above the ring so the find stays readable.
    floaters = floaters.filter((f) => f.life < f.maxLife);
    for (const f of floaters) {
      f.life += dt;
      const rise = easeOut(f.life / f.maxLife) * 34;
      ctx.save();
      ctx.globalAlpha = clamp(1.25 - f.life / f.maxLife, 0, 1);
      text(ctx, f.text, f.x, f.y - rise, {
        size: 21,
        weight: 900,
        colour: f.colour,
        align: 'center',
        shadow: 'rgba(20,12,40,0.85)',
      });
      ctx.restore();
    }
    // Confetti rain.
    confetti = confetti.filter((c) => c.y < STAGE_H + 24);
    for (const c of confetti) {
      if (!c.frozen) {
        c.x += c.vx * dt + Math.sin(c.rot * 2) * 22 * dt;
        c.y += c.vy * dt;
        c.rot += c.vr * dt;
      }
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.fillStyle = c.colour;
      ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h * Math.abs(Math.sin(c.rot * 1.7)) + 1.4);
      ctx.restore();
    }
  }

  function drawTitle(t) {
    // Masthead with twin lanterns.
    text(ctx, 'Twin Lanterns', STAGE_W / 2, 52, {
      size: 54,
      weight: 900,
      colour: '#ffffff',
      align: 'center',
      shadow: 'rgba(0,0,0,0.45)',
    });
    text(ctx, 'SPOT THE DIFFERENCE', STAGE_W / 2, 92, {
      size: 19,
      weight: 800,
      colour: '#ffd166',
      align: 'center',
    });
    text(
      ctx,
      `${TOTAL_DIFFS} differences hide across four hand-drawn scenes. Pick one to play.`,
      STAGE_W / 2,
      116,
      { size: 15.5, weight: 600, colour: 'rgba(235,230,255,0.85)', align: 'center' },
    );
    if (bestScore > 0) {
      text(ctx, `Best score ${bestScore}`, STAGE_W - 20, 30, {
        size: 15,
        weight: 700,
        colour: '#ffd98a',
        align: 'right',
      });
    }
    // Level cards with live miniature renders of each scene.
    for (const card of titleCards()) {
      const hovered =
        pointer.seen &&
        pointer.x >= card.x &&
        pointer.x <= card.x + card.w &&
        pointer.y >= card.y &&
        pointer.y <= card.y + card.h;
      const lift = hovered ? -5 : 0;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.5)';
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 6;
      rr(ctx, card.x, card.y + lift, card.w, card.h, 18);
      ctx.fillStyle = hovered ? '#372c5e' : '#2c2450';
      ctx.fill();
      ctx.restore();
      rr(ctx, card.x, card.y + lift, card.w, card.h, 18);
      ctx.strokeStyle = hovered ? card.scene.accent : 'rgba(255,255,255,0.22)';
      ctx.lineWidth = hovered ? 2.6 : 1.6;
      ctx.stroke();
      // Miniature: the real scene, scaled into the card.
      const imgX = card.x + 14;
      const imgY = card.y + 14 + lift;
      const imgW = card.w - 28;
      const imgH = (imgW * PANEL_H) / PANEL_W;
      ctx.save();
      rr(ctx, imgX, imgY, imgW, imgH, 12);
      ctx.clip();
      ctx.translate(imgX, imgY);
      ctx.scale(imgW / PANEL_W, imgH / PANEL_H);
      card.scene.draw(ctx, 0, t);
      ctx.restore();
      rr(ctx, imgX, imgY, imgW, imgH, 12);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      // Level number badge.
      circ(ctx, card.x + 34, card.y + 34 + lift, 16, card.scene.accent);
      text(ctx, String(card.level + 1), card.x + 34, card.y + 34.5 + lift, {
        size: 17,
        weight: 900,
        colour: '#2a2148',
        align: 'center',
      });
      const textY = imgY + imgH + 30;
      text(ctx, card.scene.name, card.x + card.w / 2, textY, {
        size: 21,
        weight: 800,
        colour: '#ffffff',
        align: 'center',
      });
      text(ctx, card.scene.sub, card.x + card.w / 2, textY + 25, {
        size: 13.5,
        weight: 600,
        colour: 'rgba(235,230,255,0.75)',
        align: 'center',
      });
      // Earned stars, or the difference count as a promise.
      const stars = session.bestStars[card.level];
      if (stars > 0) {
        for (let s = 0; s < 3; s++) {
          starPath(ctx, card.x + card.w / 2 - 26 + s * 26, textY + 54, 11);
          ctx.fillStyle = s < stars ? '#ffd166' : 'rgba(255,255,255,0.18)';
          ctx.fill();
        }
      } else {
        text(ctx, `${card.scene.diffs.length} differences`, card.x + card.w / 2, textY + 54, {
          size: 14.5,
          weight: 700,
          colour: card.scene.accent,
          align: 'center',
        });
      }
    }
    text(
      ctx,
      'Click either picture to guess · Z or hold Space for the magnifier · H hint · P pause · M mute · R restart · Arrow keys + Enter work too',
      STAGE_W / 2,
      456,
      { size: 14, weight: 600, colour: 'rgba(235,230,255,0.7)', align: 'center' },
    );
  }

  function drawStars(cx, cy, earned, now) {
    for (let s = 0; s < 3; s++) {
      const sx = cx - 64 + s * 64;
      const delay = s * 0.28;
      const f = shotMode ? 1 : clamp((now - completeAt - delay) / 0.45, 0, 1);
      const scale = s < earned ? Math.max(0.01, easeBack(f)) : 1;
      const r = (s === 1 ? 34 : 28) * scale;
      const sy = cy - (s === 1 ? 8 : 0);
      if (s < earned && f > 0) glow(ctx, sx, sy, r * 1.9, '#ffd166', 0.5 * f);
      starPath(ctx, sx, sy, r);
      ctx.fillStyle = s < earned ? '#ffd166' : 'rgba(255,255,255,0.16)';
      ctx.fill();
      ctx.strokeStyle = s < earned ? '#d99a26' : 'rgba(255,255,255,0.3)';
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }
  }

  function drawOverlay(now) {
    if (screen === 'playing' && !paused) return;
    if (screen === 'title') return;
    ctx.fillStyle = 'rgba(14,10,32,0.62)';
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    const cardW = 560;
    const cardH = screen === 'final' ? 392 : 368;
    const cardX = (STAGE_W - cardW) / 2;
    const cardY = (STAGE_H - cardH) / 2;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 30;
    ctx.shadowOffsetY = 10;
    rr(ctx, cardX, cardY, cardW, cardH, 24);
    ctx.fillStyle = '#2c2450';
    ctx.fill();
    ctx.restore();
    rr(ctx, cardX, cardY, cardW, cardH, 24);
    ctx.strokeStyle = 'rgba(255,217,138,0.55)';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    if (paused && screen === 'playing') {
      text(ctx, 'Paused', STAGE_W / 2, cardY + 92, {
        size: 40,
        weight: 900,
        colour: '#ffffff',
        align: 'center',
      });
      text(ctx, 'The lanterns will wait for you.', STAGE_W / 2, cardY + 134, {
        size: 16,
        weight: 600,
        colour: 'rgba(235,230,255,0.8)',
        align: 'center',
      });
    } else if (screen === 'complete') {
      const scene = session.scene;
      text(ctx, `${scene.name} complete!`, STAGE_W / 2, cardY + 52, {
        size: 34,
        weight: 900,
        colour: '#ffffff',
        align: 'center',
      });
      drawStars(STAGE_W / 2, cardY + 118, session.lastStars, now);
      const rows = [
        ['Time', fmtTime(session.elapsed)],
        ['Mistakes', String(session.mistakes)],
        ['Hints used', String(session.hintsUsed)],
        ['Best streak', `x${session.bestStreak}`],
        ['Time bonus', `+${session.lastBonus}`],
        ['Total score', String(session.score)],
      ];
      rows.forEach(([label, value], i) => {
        const ry = cardY + 164 + i * 25;
        text(ctx, label, STAGE_W / 2 - 150, ry, {
          size: 16.5,
          weight: 600,
          colour: 'rgba(235,230,255,0.78)',
        });
        text(ctx, value, STAGE_W / 2 + 150, ry, {
          size: 16.5,
          weight: 800,
          colour: i === rows.length - 1 ? '#ffd166' : '#ffffff',
          align: 'right',
        });
      });
    } else if (screen === 'final') {
      text(ctx, 'All four scenes complete!', STAGE_W / 2, cardY + 50, {
        size: 34,
        weight: 900,
        colour: '#ffffff',
        align: 'center',
      });
      const totalStars = session.bestStars.reduce((a, b) => a + b, 0);
      drawStars(STAGE_W / 2, cardY + 112, totalStars >= 10 ? 3 : totalStars >= 7 ? 2 : 1, now);
      text(ctx, `${totalStars} of 12 stars · ${TOTAL_DIFFS} differences found`, STAGE_W / 2, cardY + 162, {
        size: 16.5,
        weight: 700,
        colour: '#ffd98a',
        align: 'center',
      });
      SCENES.forEach((scene, i) => {
        const ry = cardY + 192 + i * 26;
        text(ctx, scene.name, STAGE_W / 2 - 170, ry, {
          size: 16,
          weight: 600,
          colour: 'rgba(235,230,255,0.85)',
        });
        for (let s = 0; s < 3; s++) {
          starPath(ctx, STAGE_W / 2 + 66 + s * 24, ry, 9.5);
          ctx.fillStyle = s < session.bestStars[i] ? '#ffd166' : 'rgba(255,255,255,0.16)';
          ctx.fill();
        }
        text(ctx, String(session.contributions[i]), STAGE_W / 2 + 170, ry, {
          size: 16,
          weight: 800,
          colour: '#ffffff',
          align: 'right',
        });
      });
      text(ctx, `Final score ${session.score} · Best ${bestScore}`, STAGE_W / 2, cardY + 192 + 4 * 26 + 8, {
        size: 19,
        weight: 900,
        colour: '#ffd166',
        align: 'center',
      });
    }
    for (const btn of overlayButtons()) {
      const hovered =
        pointer.seen &&
        pointer.x >= btn.x &&
        pointer.x <= btn.x + btn.w &&
        pointer.y >= btn.y &&
        pointer.y <= btn.y + btn.h;
      drawButton(btn, hovered);
    }
  }

  function drawPortraitHint() {
    if (!view.portrait || shotMode) return;
    ctx.fillStyle = 'rgba(14,10,32,0.72)';
    ctx.fillRect(0, 0, STAGE_W, STAGE_H);
    // A little phone outline rotating toward landscape.
    ctx.save();
    ctx.translate(STAGE_W / 2, STAGE_H / 2 - 44);
    ctx.rotate(-0.5);
    rr(ctx, -34, -62, 68, 124, 12);
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 4;
    ctx.stroke();
    rr(ctx, -26, -48, 52, 88, 6);
    ctx.fillStyle = 'rgba(255,209,102,0.25)';
    ctx.fill();
    circ(ctx, 0, 50, 4.4, '#ffd166');
    ctx.restore();
    text(ctx, 'Rotate your phone sideways', STAGE_W / 2, STAGE_H / 2 + 58, {
      size: 26,
      weight: 800,
      colour: '#ffffff',
      align: 'center',
    });
    text(ctx, 'Twin Lanterns plays best in landscape.', STAGE_W / 2, STAGE_H / 2 + 92, {
      size: 16,
      weight: 600,
      colour: 'rgba(235,230,255,0.85)',
      align: 'center',
    });
  }

  // --- input ---------------------------------------------------------------
  function toStage(event) {
    const rect = canvas.getBoundingClientRect();
    const cssScale = Math.min(rect.width / STAGE_W, rect.height / STAGE_H);
    const ox = (rect.width - STAGE_W * cssScale) / 2;
    const oy = (rect.height - STAGE_H * cssScale) / 2;
    return {
      x: (event.clientX - rect.left - ox) / cssScale,
      y: (event.clientY - rect.top - oy) / cssScale,
    };
  }

  function hitButton(buttons, x, y) {
    return buttons.find((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) ?? null;
  }

  function panelAt(x, y) {
    if (y < PANEL_Y || y > PANEL_Y + PANEL_H) return null;
    if (x >= PANEL_LX && x <= PANEL_LX + PANEL_W) {
      return { panel: 0, x: x - PANEL_LX, y: y - PANEL_Y };
    }
    if (x >= PANEL_RX && x <= PANEL_RX + PANEL_W) {
      return { panel: 1, x: x - PANEL_RX, y: y - PANEL_Y };
    }
    return null;
  }

  function pressButton(id) {
    if (id === 'hint') onHint();
    else if (id === 'zoom') {
      lensLocked = !lensLocked;
      sfx.zoom(lensLocked);
      setBanner(
        lensLocked
          ? 'Magnifier on — drag to inspect, tap to guess. Z turns it off.'
          : 'Magnifier off.',
        'info',
        2.4,
      );
    } else if (id === 'pause') {
      if (screen === 'playing') {
        paused = !paused;
        sfx.click();
      }
    } else if (id === 'mute') {
      setMuted(!isMuted());
      if (!isMuted()) sfx.click();
      setBanner(isMuted() ? 'Sound muted. M brings it back.' : 'Sound on.', 'info', 1.8);
    } else if (id === 'restart') onRestart();
    else if (id === 'menu') {
      screen = 'title';
      paused = false;
      confetti = [];
      sfx.click();
    } else if (id === 'next') {
      sfx.click();
      startLevel(Math.min(session.level + 1, SCENES.length - 1));
    } else if (id === 'replay') {
      sfx.click();
      startLevel(session.level);
    } else if (id === 'again') {
      sfx.click();
      // Fresh run: refund every banked level, then start at the harbour.
      SCENES.forEach((_, i) => {
        session.score -= session.contributions[i];
        session.contributions[i] = 0;
        session.completed[i] = false;
      });
      startLevel(0);
    }
  }

  let touchStart = null;
  canvas.addEventListener('pointermove', (event) => {
    const pos = toStage(event);
    pointer = { ...pos, seen: true };
    lastInput = 'pointer';
  });
  canvas.addEventListener('pointerdown', (event) => {
    const pos = toStage(event);
    pointer = { ...pos, seen: true };
    lastInput = 'pointer';
    canvas.setPointerCapture?.(event.pointerId);
    if (event.pointerType === 'touch') {
      touchStart = { ...pos, time: performance.now() };
      return; // decide tap-vs-drag on release
    }
    handlePress(pos.x, pos.y);
  });
  canvas.addEventListener('pointerup', (event) => {
    const pos = toStage(event);
    pointer = { ...pos, seen: true };
    if (event.pointerType !== 'touch' || !touchStart) return;
    const moved = Math.hypot(pos.x - touchStart.x, pos.y - touchStart.y);
    const quick = performance.now() - touchStart.time < 350;
    touchStart = null;
    // With the lens up, a drag inspects and only a quick tap guesses.
    if (moved < 12 && quick) handlePress(pos.x, pos.y);
  });
  canvas.addEventListener('pointercancel', () => {
    touchStart = null;
  });

  function handlePress(x, y) {
    if (screen === 'title') {
      const card = titleCards().find(
        (c) => x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h,
      );
      if (card) {
        sfx.click();
        startLevel(card.level);
      }
      return;
    }
    const overlayBtn = hitButton(overlayButtons(), x, y);
    if (overlayBtn) {
      pressButton(overlayBtn.id);
      return;
    }
    if (screen !== 'playing' || paused) return;
    const headerBtn = hitButton(headerButtons(), x, y);
    if (headerBtn) {
      pressButton(headerBtn.id);
      return;
    }
    const hit = panelAt(x, y);
    if (hit) {
      crosshair = { panel: hit.panel, x: hit.x, y: hit.y, active: crosshair.active };
      onGuess(hit.panel, hit.x, hit.y);
    }
  }

  window.addEventListener('keydown', (event) => {
    const key = event.key;
    if (key === 'Tab') {
      event.preventDefault();
      if (screen === 'playing') {
        crosshair.active = true;
        crosshair.panel = crosshair.panel === 0 ? 1 : 0;
        lastInput = 'keys';
      }
      return;
    }
    if (key === ' ') {
      event.preventDefault();
      if (!event.repeat) spaceLens = true;
      return;
    }
    const arrows = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    if (arrows[key]) {
      event.preventDefault();
      if (screen !== 'playing') return;
      crosshair.active = true;
      lastInput = 'keys';
      const step = event.shiftKey ? 2 : 11;
      crosshair.x = clamp(crosshair.x + arrows[key][0] * step, 0, PANEL_W);
      crosshair.y = clamp(crosshair.y + arrows[key][1] * step, 0, PANEL_H);
      return;
    }
    if (key === 'Enter') {
      if (screen === 'playing' && crosshair.active) {
        onGuess(crosshair.panel, crosshair.x, crosshair.y);
      } else if (screen === 'title') {
        startLevel(0);
      }
      return;
    }
    switch (key.toLowerCase()) {
      case 'h':
        onHint();
        break;
      case 'z':
        pressButton('zoom');
        break;
      case 'p':
        pressButton('pause');
        break;
      case 'm':
        pressButton('mute');
        break;
      case 'r':
        onRestart();
        break;
      case 'escape':
        if (paused) paused = false;
        else if (screen === 'playing') paused = true;
        else if (screen !== 'title') pressButton('menu');
        break;
      default:
        break;
    }
  });
  window.addEventListener('keyup', (event) => {
    if (event.key === ' ') spaceLens = false;
  });

  // --- main loop -------------------------------------------------------------
  if (shotMode) applyShot(shotName);
  let lastFrame = performance.now() / 1000;
  const FROZEN_T = 2.4;

  function frame() {
    const now = performance.now() / 1000;
    const dt = shotMode ? 0 : Math.min(0.05, now - lastFrame);
    lastFrame = now;
    const t = shotMode ? FROZEN_T : now;
    if (screen === 'playing' && !paused && !session.finished && !shotMode) {
      session.elapsed += dt;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#14102a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.ox, view.oy);
    drawBackdrop(t);
    if (screen === 'title') {
      drawTitle(t);
    } else {
      drawHeader(t);
      drawPanels(t, shotMode ? FROZEN_T : now);
      drawLens();
      drawEffects(shotMode ? 0 : dt);
      drawBanner(shotMode ? 0 : now);
      drawOverlay(shotMode ? FROZEN_T : now);
    }
    drawPortraitHint();
    window.requestAnimationFrame(frame);
  }
  window.requestAnimationFrame(frame);
}

if (typeof document !== 'undefined') {
  boot();
}
