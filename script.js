'use strict';

/* ==========================================================================
   TIC-TAC-3310 // Retro LCD Engine: Classic & Infinite 3-Mark, Blitz, 3-Tier AI
   ========================================================================== */

const WINNING_COMBOS = [
  { cells: [0, 1, 2], line: [20, 50, 280, 50] },
  { cells: [3, 4, 5], line: [20, 150, 280, 150] },
  { cells: [6, 7, 8], line: [20, 250, 280, 250] },
  { cells: [0, 3, 6], line: [50, 20, 50, 280] },
  { cells: [1, 4, 7], line: [150, 20, 150, 280] },
  { cells: [2, 5, 8], line: [250, 20, 250, 280] },
  { cells: [0, 4, 8], line: [24, 24, 276, 276] },
  { cells: [2, 4, 6], line: [276, 24, 24, 276] }
];

const PALETTES = [
  { id: 'lime', label: 'LIME' },
  { id: 'night', label: 'NIGHT' },
  { id: 'amber', label: 'AMBER' },
  { id: 'mono', label: 'MONO' }
];

const BLITZ_DURATION_MS = 5000;
const MAX_INFINITE_DEPTH = 7;

/* --------------------------------------------------------------------------
   Web Audio 8-Bit Chiptune Synthesizer (Zero external assets required)
   -------------------------------------------------------------------------- */
class RetroAudio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  ensureContext() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playTone(freq, duration, delay = 0, type = 'square', gainPeak = 0.08) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  playClick() {
    this.playTone(980, 0.045, 0, 'square', 0.05);
  }

  playBoot() {
    const notes = [659.25, 587.33, 369.99, 415.30, 554.37, 493.88, 293.66, 329.63, 493.88, 440.00];
    notes.forEach((n, idx) => {
      this.playTone(n, idx === notes.length - 1 ? 0.22 : 0.075, idx * 0.065, 'square', 0.055);
    });
  }

  playMove(player) {
    if (player === 'X') {
      this.playTone(620, 0.05, 0, 'square', 0.065);
      this.playTone(880, 0.07, 0.045, 'square', 0.065);
    } else {
      this.playTone(520, 0.05, 0, 'square', 0.065);
      this.playTone(690, 0.07, 0.045, 'square', 0.065);
    }
  }

  playVanish() {
    this.playTone(460, 0.04, 0, 'triangle', 0.06);
    this.playTone(280, 0.05, 0.035, 'triangle', 0.05);
  }

  playTick() {
    this.playTone(1240, 0.035, 0, 'square', 0.045);
  }

  playTimeout() {
    this.playTone(260, 0.08, 0, 'sawtooth', 0.065);
    this.playTone(180, 0.12, 0.07, 'sawtooth', 0.065);
  }

  playWin() {
    const fanfare = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    const times = [0, 0.08, 0.16, 0.24, 0.36, 0.45];
    const durs = [0.07, 0.07, 0.07, 0.1, 0.07, 0.28];
    fanfare.forEach((f, i) => this.playTone(f, durs[i], times[i], 'square', 0.08));
  }

  playLoss() {
    const notes = [440, 392, 349.23, 293.66];
    notes.forEach((f, i) => this.playTone(f, 0.14, i * 0.12, 'sawtooth', 0.055));
  }

  playDraw() {
    this.playTone(440, 0.1, 0, 'square', 0.06);
    this.playTone(440, 0.15, 0.13, 'square', 0.06);
  }

  playError() {
    this.playTone(170, 0.09, 0, 'sawtooth', 0.07);
    this.playTone(140, 0.11, 0.08, 'sawtooth', 0.07);
  }

  playReset() {
    this.playTone(520, 0.05, 0, 'square', 0.05);
    this.playTone(740, 0.07, 0.05, 'square', 0.05);
  }
}

const audio = new RetroAudio();

/* --------------------------------------------------------------------------
   In-Memory Session Scoreboard (Persists Until Page Refresh)
   -------------------------------------------------------------------------- */
function createEmptyBucket() {
  return { p1: 0, p2: 0, draws: 0, rounds: 0 };
}

function createInitialStats() {
  return {
    pvp: createEmptyBucket(),
    ai: {
      easy: createEmptyBucket(),
      medium: createEmptyBucket(),
      hard: createEmptyBucket()
    },
    currentStreak: 0,
    bestStreak: 0,
    totalRounds: 0
  };
}

let sessionStats = createInitialStats();

/* --------------------------------------------------------------------------
   Active Game State
   -------------------------------------------------------------------------- */
const state = {
  screen: 'landing',     // 'landing' | 'game'
  mode: 'pvp',           // 'pvp' | 'ai'
  rule: 'classic',       // 'classic' | 'infinite'
  blitzEnabled: false,
  paletteIndex: 0,
  aiLevel: 'medium',     // 'easy' | 'medium' | 'hard'
  humanSide: 'X',        // 'X' | 'O'
  board: Array(9).fill(''),
  moveQueues: { X: [], O: [] },
  currentPlayer: 'X',
  gameOver: false,
  aiThinking: false,
  roundToken: 0,
  aiTimerId: null,
  blitzTimerId: null,
  blitzLastTickBucket: null
};

/* --------------------------------------------------------------------------
   DOM References
   -------------------------------------------------------------------------- */
const dom = {
  body: document.body,
  landingScreen: document.getElementById('landing-screen'),
  gameScreen: document.getElementById('game-screen'),
  menuBtn: document.getElementById('menu-btn'),
  soundToggle: document.getElementById('sound-toggle'),
  soundState: document.getElementById('sound-state'),
  backlightToggle: document.getElementById('backlight-toggle'),
  backlightState: document.getElementById('backlight-state'),
  mascotSvg: document.getElementById('mascot-svg'),
  pixelMascot: document.getElementById('pixel-mascot'),
  batBars: Array.from(document.querySelectorAll('.bat-bar')),

  ruleBtns: document.querySelectorAll('[data-rule]'),
  blitzToggleBtn: document.getElementById('blitz-toggle-btn'),
  mode1v1Btn: document.getElementById('mode-1v1-btn'),
  modeAiBtn: document.getElementById('mode-ai-btn'),
  aiConfigPanel: document.getElementById('ai-config-panel'),
  levelBtns: document.querySelectorAll('.level-btn'),
  sideBtns: document.querySelectorAll('.side-btn'),
  launchAiBtn: document.getElementById('launch-ai-btn'),
  landingSessionBar: document.getElementById('landing-session-bar'),
  landingSessionSummary: document.getElementById('landing-session-summary'),
  landingResetScores: document.getElementById('landing-reset-scores'),
  skylineBlocks: document.getElementById('skyline-blocks'),

  activeModeBadge: document.getElementById('active-mode-badge'),
  activeRuleBadge: document.getElementById('active-rule-badge'),
  streakBadge: document.getElementById('streak-badge'),
  roundCounter: document.getElementById('round-counter'),
  labelP1: document.getElementById('label-p1'),
  labelP2: document.getElementById('label-p2'),
  boxP1: document.getElementById('box-p1'),
  boxP2: document.getElementById('box-p2'),
  scoreX: document.getElementById('score-x'),
  scoreO: document.getElementById('score-o'),
  scoreDraw: document.getElementById('score-draw'),
  modeRecordDetail: document.getElementById('mode-record-detail'),
  bestStreakLabel: document.getElementById('best-streak-label'),
  statusBanner: document.getElementById('status-banner'),
  statusText: document.getElementById('status-text'),

  blitzBarWrap: document.getElementById('blitz-bar-wrap'),
  blitzSeconds: document.getElementById('blitz-seconds'),
  blitzFill: document.getElementById('blitz-fill'),

  boardFrame: document.getElementById('board-frame'),
  cells: Array.from(document.querySelectorAll('.cell')),
  winLine: document.getElementById('win-line'),
  nextRoundBtn: document.getElementById('next-round-btn'),
  switchModeBtn: document.getElementById('switch-mode-btn'),
  resetScoresBtn: document.getElementById('reset-scores-btn'),
  arenaAiBar: document.getElementById('arena-ai-bar'),
  miniLvlBtns: document.querySelectorAll('.mini-lvl-btn'),
  fxLayer: document.getElementById('pixel-fx-layer')
};

/* --------------------------------------------------------------------------
   Reactive Pixel Mascot, Dynamic Battery & Palettes
   -------------------------------------------------------------------------- */
const MASCOT_EXPRESSIONS = {
  idle: `
    <rect x="3" y="3" width="2" height="2" />
    <rect x="9" y="3" width="2" height="2" />
    <rect x="5" y="6" width="4" height="1" />
  `,
  thinking: `
    <rect x="3" y="4" width="3" height="1" />
    <rect x="8" y="4" width="3" height="1" />
    <rect x="6" y="6" width="3" height="1" />
  `,
  panic: `
    <rect x="3" y="3" width="2" height="2" />
    <rect x="9" y="3" width="2" height="2" />
    <rect x="6" y="5" width="2" height="2" />
  `,
  win: `
    <rect x="2" y="3" width="4" height="2" />
    <rect x="8" y="3" width="4" height="2" />
    <rect x="6" y="3" width="2" height="1" />
    <rect x="4" y="6" width="6" height="1" />
  `,
  loss: `
    <rect x="3" y="3" width="1" height="1" />
    <rect x="4" y="4" width="1" height="1" />
    <rect x="9" y="3" width="1" height="1" />
    <rect x="10" y="4" width="1" height="1" />
    <rect x="5" y="6" width="4" height="1" />
  `,
  draw: `
    <rect x="3" y="4" width="2" height="1" />
    <rect x="9" y="4" width="2" height="1" />
    <rect x="5" y="6" width="4" height="1" />
  `
};

function setMascotMood(mood) {
  const frame = `
    <rect x="0" y="0" width="14" height="2" />
    <rect x="0" y="2" width="2" height="6" />
    <rect x="12" y="2" width="2" height="6" />
    <rect x="0" y="8" width="14" height="2" />
  `;
  dom.mascotSvg.innerHTML = frame + (MASCOT_EXPRESSIONS[mood] || MASCOT_EXPRESSIONS.idle);
  dom.pixelMascot.title = `3310 Mascot: ${mood.toUpperCase()}`;
}

function updateBatteryMeter() {
  const litBars = Math.min(4, 1 + sessionStats.currentStreak);
  dom.batBars.forEach(bar => {
    const level = Number(bar.dataset.bar);
    bar.classList.toggle('dim', level > litBars);
  });
}

function applyPalette(index) {
  state.paletteIndex = index % PALETTES.length;
  const pal = PALETTES[state.paletteIndex];
  PALETTES.forEach(p => dom.body.classList.remove(`palette-${p.id}`));
  dom.body.classList.add(`palette-${pal.id}`);
  dom.backlightState.textContent = pal.label;
}

/* --------------------------------------------------------------------------
   Pixel Art Glyphs & Landing Skyline
   -------------------------------------------------------------------------- */
function createPixelGlyphSVG(mark) {
  if (mark === 'X') {
    return `
      <svg viewBox="0 0 12 12" class="glyph-svg" shape-rendering="crispEdges" aria-hidden="true">
        <rect x="1" y="1" width="2" height="2" />
        <rect x="9" y="1" width="2" height="2" />
        <rect x="3" y="3" width="2" height="2" />
        <rect x="7" y="3" width="2" height="2" />
        <rect x="5" y="5" width="2" height="2" />
        <rect x="3" y="7" width="2" height="2" />
        <rect x="7" y="7" width="2" height="2" />
        <rect x="1" y="9" width="2" height="2" />
        <rect x="9" y="9" width="2" height="2" />
      </svg>
    `;
  }
  return `
    <svg viewBox="0 0 12 12" class="glyph-svg" shape-rendering="crispEdges" aria-hidden="true">
      <rect x="3" y="1" width="6" height="2" />
      <rect x="1" y="3" width="2" height="6" />
      <rect x="9" y="3" width="2" height="6" />
      <rect x="3" y="9" width="6" height="2" />
    </svg>
  `;
}

function buildSkyline() {
  const heights = [36, 18, 28, 12, 42, 22, 16, 30, 14, 26, 38, 18, 24, 34, 14, 28, 20, 40, 16, 26, 14, 32, 22, 36];
  dom.skylineBlocks.innerHTML = heights
    .map(h => `<div class="sky-col" style="height:${h}px"></div>`)
    .join('');
}

function spawnWinParticles() {
  const rect = dom.boardFrame.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;

  for (let i = 0; i < 24; i++) {
    const p = document.createElement('div');
    p.className = i % 5 === 0 ? 'pixel-particle accent' : 'pixel-particle';
    const angle = (Math.PI * 2 * i) / 24 + (Math.random() - 0.5) * 0.3;
    const dist = 90 + Math.random() * 140;
    const dx = Math.round(Math.cos(angle) * dist);
    const dy = Math.round(Math.sin(angle) * dist);
    p.style.left = `${cx}px`;
    p.style.top = `${cy}px`;
    p.style.setProperty('--dx', `${dx}px`);
    p.style.setProperty('--dy', `${dy}px`);
    dom.fxLayer.appendChild(p);
    setTimeout(() => p.remove(), 900);
  }
}

/* --------------------------------------------------------------------------
   Timers (AI Think & Blitz Turn Countdown)
   -------------------------------------------------------------------------- */
function cancelPendingAi() {
  if (state.aiTimerId) {
    clearTimeout(state.aiTimerId);
    state.aiTimerId = null;
  }
  state.aiThinking = false;
}

function stopBlitzTimer() {
  if (state.blitzTimerId) {
    clearInterval(state.blitzTimerId);
    state.blitzTimerId = null;
  }
  state.blitzLastTickBucket = null;
  dom.blitzFill.classList.remove('critical');
}

function renderBlitzPaused(label = 'CPU') {
  if (!state.blitzEnabled) {
    dom.blitzBarWrap.classList.add('hidden');
    return;
  }
  dom.blitzBarWrap.classList.remove('hidden');
  dom.blitzFill.classList.remove('critical');
  dom.blitzFill.style.width = '100%';
  dom.blitzSeconds.textContent = label;
}

function startBlitzTimer() {
  stopBlitzTimer();
  if (!state.blitzEnabled || state.gameOver || state.screen !== 'game') {
    dom.blitzBarWrap.classList.toggle('hidden', !state.blitzEnabled);
    return;
  }

  dom.blitzBarWrap.classList.remove('hidden');
  const deadline = Date.now() + BLITZ_DURATION_MS;
  const token = state.roundToken;

  const tick = () => {
    if (token !== state.roundToken || state.gameOver || state.screen !== 'game') {
      stopBlitzTimer();
      return;
    }

    const remaining = Math.max(0, deadline - Date.now());
    const pct = (remaining / BLITZ_DURATION_MS) * 100;
    dom.blitzFill.style.width = `${pct}%`;
    dom.blitzSeconds.textContent = `${(remaining / 1000).toFixed(1)}S`;

    if (remaining <= 2000 && remaining > 0) {
      dom.blitzFill.classList.add('critical');
      setMascotMood('panic');
      const bucket = Math.ceil(remaining / 500);
      if (bucket !== state.blitzLastTickBucket) {
        state.blitzLastTickBucket = bucket;
        audio.playTick();
      }
    }

    if (remaining <= 0) {
      stopBlitzTimer();
      handleBlitzTimeout();
    }
  };

  tick();
  state.blitzTimerId = setInterval(tick, 75);
}

function handleBlitzTimeout() {
  if (state.gameOver || state.screen !== 'game') return;
  const available = getAvailableMoves(state.board);
  if (available.length === 0) return;

  audio.playTimeout();
  const autoIdx = available[Math.floor(Math.random() * available.length)];
  applyMove(autoIdx, state.currentPlayer, true);
}

/* --------------------------------------------------------------------------
   Navigation & UI Sync
   -------------------------------------------------------------------------- */
function showScreen(target) {
  cancelPendingAi();
  stopBlitzTimer();
  state.roundToken += 1;
  state.screen = target;

  if (target === 'landing') {
    setMascotMood('idle');
    dom.gameScreen.classList.remove('active-screen');
    dom.landingScreen.classList.add('active-screen');
    updateLandingSessionBar();
  } else {
    dom.landingScreen.classList.remove('active-screen');
    dom.gameScreen.classList.add('active-screen');
  }
}

function getActiveBucket() {
  return state.mode === 'pvp' ? sessionStats.pvp : sessionStats.ai[state.aiLevel];
}

function getAiSide() {
  return state.humanSide === 'X' ? 'O' : 'X';
}

function updateLandingSessionBar() {
  if (sessionStats.totalRounds === 0) {
    dom.landingSessionBar.classList.add('hidden');
    return;
  }
  const pvp = sessionStats.pvp;
  const aiTotal = ['easy', 'medium', 'hard'].reduce(
    (acc, lvl) => {
      const b = sessionStats.ai[lvl];
      acc.w += b.p1;
      acc.l += b.p2;
      acc.d += b.draws;
      return acc;
    },
    { w: 0, l: 0, d: 0 }
  );

  const roundLabel = sessionStats.totalRounds === 1 ? 'ROUND' : 'ROUNDS';
  dom.landingSessionBar.classList.remove('hidden');
  dom.landingSessionSummary.textContent =
    `${sessionStats.totalRounds} ${roundLabel} | 1V1 (${pvp.p1}-${pvp.p2}-${pvp.draws}) | AI (${aiTotal.w}-${aiTotal.l}-${aiTotal.d})`;
}

function updateScoreboardUI(bumpedBox = null) {
  const bucket = getActiveBucket();

  if (state.mode === 'pvp') {
    dom.activeModeBadge.textContent = '1V1 LOCAL DUEL';
    dom.labelP1.textContent = 'PLAYER X';
    dom.labelP2.textContent = 'PLAYER O';
    dom.arenaAiBar.classList.add('hidden');
  } else {
    dom.activeModeBadge.textContent = `VS AI • ${state.aiLevel.toUpperCase()}`;
    dom.labelP1.textContent = `YOU (${state.humanSide})`;
    dom.labelP2.textContent = `CPU (${getAiSide()})`;
    dom.arenaAiBar.classList.remove('hidden');
    dom.miniLvlBtns.forEach(btn => {
      btn.classList.toggle('active', btn.dataset.level === state.aiLevel);
    });
  }

  const ruleText = state.rule === 'infinite' ? '∞ 3-MARK' : 'CLASSIC';
  dom.activeRuleBadge.textContent = state.blitzEnabled ? `${ruleText} • 5S` : ruleText;

  dom.scoreX.textContent = bucket.p1;
  dom.scoreO.textContent = bucket.p2;
  dom.scoreDraw.textContent = bucket.draws;
  dom.roundCounter.textContent = bucket.rounds + (state.gameOver ? 0 : 1);

  dom.streakBadge.textContent = `STREAK: ${sessionStats.currentStreak}`;
  dom.streakBadge.classList.toggle('hot-streak', sessionStats.currentStreak >= 2);
  dom.bestStreakLabel.textContent = `BEST STREAK: ${sessionStats.bestStreak}`;
  dom.modeRecordDetail.textContent = `TOTAL SESSION ROUNDS: ${sessionStats.totalRounds} (KEPT UNTIL REFRESH)`;

  updateBatteryMeter();

  if (bumpedBox) {
    bumpedBox.classList.remove('score-bump');
    void bumpedBox.offsetWidth;
    bumpedBox.classList.add('score-bump');
  }

  updateTurnHighlight();
}

function updateTurnHighlight() {
  if (state.gameOver) {
    dom.boxP1.classList.remove('active-turn');
    dom.boxP2.classList.remove('active-turn');
    return;
  }

  if (state.mode === 'pvp') {
    dom.boxP1.classList.toggle('active-turn', state.currentPlayer === 'X');
    dom.boxP2.classList.toggle('active-turn', state.currentPlayer === 'O');
  } else {
    const isHumanTurn = state.currentPlayer === state.humanSide;
    dom.boxP1.classList.toggle('active-turn', isHumanTurn);
    dom.boxP2.classList.toggle('active-turn', !isHumanTurn);
  }
}

function setStatus(text, isWinFlash = false) {
  dom.statusText.textContent = text;
  dom.statusBanner.classList.remove('win-flash');
  if (isWinFlash) {
    void dom.statusBanner.offsetWidth;
    dom.statusBanner.classList.add('win-flash');
  }
}

function refreshExpiringHighlight() {
  dom.cells.forEach(c => c.classList.remove('expiring-mark'));
  if (state.rule !== 'infinite' || state.gameOver) return;

  const queue = state.moveQueues[state.currentPlayer];
  if (queue.length >= 3) {
    dom.cells[queue[0]].classList.add('expiring-mark');
  }
}

function updateTurnStatus(wasTimeout = false) {
  const timeoutPrefix = wasTimeout ? 'TIME OUT! ' : '';

  if (state.mode === 'pvp') {
    setStatus(`${timeoutPrefix}PLAYER ${state.currentPlayer} TURN`);
    setMascotMood('idle');
  } else if (state.currentPlayer === state.humanSide) {
    setStatus(`${timeoutPrefix}YOUR TURN (${state.humanSide})`);
    setMascotMood('idle');
  } else {
    setStatus(`${timeoutPrefix}CPU ${state.aiLevel.toUpperCase()} THINKING...`);
    setMascotMood('thinking');
  }

  dom.cells.forEach(cell => {
    const idx = Number(cell.dataset.index);
    const empty = state.board[idx] === '';
    const canInteract = empty && !state.gameOver && !state.aiThinking;
    cell.dataset.preview = canInteract ? state.currentPlayer : '';
    cell.classList.toggle('locked', !canInteract);
  });

  refreshExpiringHighlight();
  updateTurnHighlight();
}

/* --------------------------------------------------------------------------
   Game Lifecycle & Infinite 3-Mark Simulation
   -------------------------------------------------------------------------- */
function startMatch(mode) {
  state.mode = mode;
  showScreen('game');
  startNewRound(false);
  audio.playBoot();
}

function startNewRound(playSound = true) {
  cancelPendingAi();
  stopBlitzTimer();
  state.roundToken += 1;
  state.board = Array(9).fill('');
  state.moveQueues = { X: [], O: [] };
  state.currentPlayer = 'X';
  state.gameOver = false;

  dom.boardFrame.classList.remove('shake');
  dom.winLine.classList.remove('draw-win');
  dom.winLine.setAttribute('x1', '0');
  dom.winLine.setAttribute('y1', '0');
  dom.winLine.setAttribute('x2', '0');
  dom.winLine.setAttribute('y2', '0');

  dom.cells.forEach(cell => {
    cell.classList.remove('occupied', 'win-cell', 'locked', 'expiring-mark');
    cell.querySelector('.glyph-slot').innerHTML = '';
  });

  setMascotMood('idle');
  updateScoreboardUI();
  updateTurnStatus();

  if (playSound) audio.playReset();

  if (state.mode === 'ai' && state.currentPlayer === getAiSide()) {
    renderBlitzPaused('CPU');
    scheduleAiMove();
  } else {
    startBlitzTimer();
  }
}

function findWinCombo(board, mark) {
  return WINNING_COMBOS.find(combo =>
    combo.cells.every(i => board[i] === mark)
  ) || null;
}

function applyMoveOnData(board, queues, index, mark, rule) {
  let removedIdx = null;
  if (rule === 'infinite' && queues[mark].length >= 3) {
    removedIdx = queues[mark].shift();
    board[removedIdx] = '';
  }
  board[index] = mark;
  if (rule === 'infinite') {
    queues[mark].push(index);
  }
  return removedIdx;
}

function applyMove(index, mark, wasTimeout = false) {
  stopBlitzTimer();

  const removedIdx = applyMoveOnData(state.board, state.moveQueues, index, mark, state.rule);
  if (removedIdx !== null) {
    const oldCell = dom.cells[removedIdx];
    oldCell.classList.remove('occupied', 'expiring-mark', 'locked');
    oldCell.querySelector('.glyph-slot').innerHTML = '';
    audio.playVanish();
  }

  const cell = dom.cells[index];
  cell.classList.add('occupied', 'locked');
  cell.dataset.preview = '';
  cell.querySelector('.glyph-slot').innerHTML = createPixelGlyphSVG(mark);
  audio.playMove(mark);

  const winCombo = findWinCombo(state.board, mark);
  if (winCombo) {
    handleWin(mark, winCombo);
    return;
  }

  if (state.rule === 'classic' && state.board.every(c => c !== '')) {
    handleDraw();
    return;
  }

  state.currentPlayer = mark === 'X' ? 'O' : 'X';
  updateTurnStatus(wasTimeout);

  if (state.mode === 'ai' && state.currentPlayer === getAiSide()) {
    renderBlitzPaused('CPU');
    scheduleAiMove();
  } else {
    startBlitzTimer();
  }
}

function handleWin(winnerMark, winCombo) {
  state.gameOver = true;
  cancelPendingAi();
  stopBlitzTimer();
  renderBlitzPaused('DONE');
  dom.cells.forEach(c => c.classList.remove('expiring-mark'));

  winCombo.cells.forEach(i => dom.cells[i].classList.add('win-cell'));
  const [x1, y1, x2, y2] = winCombo.line;
  dom.winLine.setAttribute('x1', String(x1));
  dom.winLine.setAttribute('y1', String(y1));
  dom.winLine.setAttribute('x2', String(x2));
  dom.winLine.setAttribute('y2', String(y2));
  dom.winLine.classList.remove('draw-win');
  void dom.winLine.offsetWidth;
  dom.winLine.classList.add('draw-win');

  dom.boardFrame.classList.remove('shake');
  void dom.boardFrame.offsetWidth;
  dom.boardFrame.classList.add('shake');

  const bucket = getActiveBucket();
  bucket.rounds += 1;
  sessionStats.totalRounds += 1;

  let bumpedBox = null;

  if (state.mode === 'pvp') {
    if (winnerMark === 'X') {
      bucket.p1 += 1;
      bumpedBox = dom.boxP1;
    } else {
      bucket.p2 += 1;
      bumpedBox = dom.boxP2;
    }
    sessionStats.currentStreak += 1;
    sessionStats.bestStreak = Math.max(sessionStats.bestStreak, sessionStats.currentStreak);
    setMascotMood('win');
    setStatus(`★ PLAYER ${winnerMark} WINS! ★`, true);
    audio.playWin();
    spawnWinParticles();
  } else {
    const humanWon = winnerMark === state.humanSide;
    if (humanWon) {
      bucket.p1 += 1;
      bumpedBox = dom.boxP1;
      sessionStats.currentStreak += 1;
      sessionStats.bestStreak = Math.max(sessionStats.bestStreak, sessionStats.currentStreak);
      setMascotMood('win');
      setStatus('★ YOU DEFEATED 3310! ★', true);
      audio.playWin();
      spawnWinParticles();
    } else {
      bucket.p2 += 1;
      bumpedBox = dom.boxP2;
      sessionStats.currentStreak = 0;
      setMascotMood('loss');
      setStatus(`CPU (${state.aiLevel.toUpperCase()}) WINS!`, true);
      audio.playLoss();
    }
  }

  dom.cells.forEach(c => c.classList.add('locked'));
  updateScoreboardUI(bumpedBox);
}

function handleDraw() {
  state.gameOver = true;
  cancelPendingAi();
  stopBlitzTimer();
  renderBlitzPaused('DRAW');

  const bucket = getActiveBucket();
  bucket.draws += 1;
  bucket.rounds += 1;
  sessionStats.totalRounds += 1;
  sessionStats.currentStreak = 0;

  setMascotMood('draw');
  dom.cells.forEach(c => c.classList.add('locked'));
  setStatus('STALEMATE // DRAW GAME!');
  audio.playDraw();
  updateScoreboardUI(document.querySelector('.score-draw'));
}

function handleHumanCellClick(index) {
  if (state.screen !== 'game') return;
  if (state.gameOver || state.aiThinking || state.board[index] !== '') {
    audio.playError();
    return;
  }
  if (state.mode === 'ai' && state.currentPlayer !== state.humanSide) {
    audio.playError();
    return;
  }
  applyMove(index, state.currentPlayer, false);
}

/* --------------------------------------------------------------------------
   3-Tier AI Engine (Supports Both Classic & Infinite 3-Mark Rules)
   -------------------------------------------------------------------------- */
function scheduleAiMove() {
  state.aiThinking = true;
  updateTurnStatus();
  const token = state.roundToken;

  state.aiTimerId = setTimeout(() => {
    if (token !== state.roundToken || state.gameOver || state.screen !== 'game') return;
    state.aiThinking = false;
    state.aiTimerId = null;

    const move = chooseAiMove();
    if (move !== null) {
      applyMove(move, getAiSide(), false);
    }
  }, 420);
}

function getAvailableMoves(board) {
  const moves = [];
  for (let i = 0; i < board.length; i++) {
    if (board[i] === '') moves.push(i);
  }
  return moves;
}

function cloneQueues(queues) {
  return { X: [...queues.X], O: [...queues.O] };
}

function findImmediateWinningMove(board, queues, mark, rule) {
  for (const idx of getAvailableMoves(board)) {
    const nextBoard = [...board];
    const nextQueues = cloneQueues(queues);
    applyMoveOnData(nextBoard, nextQueues, idx, mark, rule);
    if (findWinCombo(nextBoard, mark)) return idx;
  }
  return null;
}

function evaluateBoardHeuristic(board, aiMark, humanMark) {
  let score = 0;
  for (const combo of WINNING_COMBOS) {
    let aiCount = 0;
    let humanCount = 0;
    for (const i of combo.cells) {
      if (board[i] === aiMark) aiCount++;
      else if (board[i] === humanMark) humanCount++;
    }
    if (aiCount === 2 && humanCount === 0) score += 12;
    else if (humanCount === 2 && aiCount === 0) score -= 12;
    else if (aiCount === 1 && humanCount === 0) score += 2;
    else if (humanCount === 1 && aiCount === 0) score -= 2;
  }
  if (board[4] === aiMark) score += 3;
  else if (board[4] === humanMark) score -= 3;
  return score;
}

function chooseAiMove() {
  const board = [...state.board];
  const queues = cloneQueues(state.moveQueues);
  const aiMark = getAiSide();
  const humanMark = state.humanSide;
  const available = getAvailableMoves(board);
  if (available.length === 0) return null;

  if (state.aiLevel === 'easy') {
    if (Math.random() < 0.25) {
      const winMove = findImmediateWinningMove(board, queues, aiMark, state.rule);
      if (winMove !== null) return winMove;
    }
    return available[Math.floor(Math.random() * available.length)];
  }

  if (state.aiLevel === 'medium') {
    const winMove = findImmediateWinningMove(board, queues, aiMark, state.rule);
    if (winMove !== null) return winMove;

    if (Math.random() < 0.75) {
      const blockMove = findImmediateWinningMove(board, queues, humanMark, state.rule);
      if (blockMove !== null) return blockMove;
    }

    if (board[4] === '' && Math.random() < 0.65) return 4;
    return available[Math.floor(Math.random() * available.length)];
  }

  // HARD: Alpha-Beta Minimax (full depth in Classic, depth-limited heuristic in Infinite)
  let bestScore = -Infinity;
  let bestMoves = [];

  for (const idx of available) {
    const nextBoard = [...board];
    const nextQueues = cloneQueues(queues);
    applyMoveOnData(nextBoard, nextQueues, idx, aiMark, state.rule);
    const score = minimax(
      nextBoard,
      nextQueues,
      0,
      false,
      aiMark,
      humanMark,
      state.rule,
      -Infinity,
      Infinity
    );

    if (score > bestScore) {
      bestScore = score;
      bestMoves = [idx];
    } else if (score === bestScore) {
      bestMoves.push(idx);
    }
  }

  return bestMoves[Math.floor(Math.random() * bestMoves.length)];
}

function minimax(board, queues, depth, isMaximizing, aiMark, humanMark, rule, alpha, beta) {
  if (findWinCombo(board, aiMark)) return 100 - depth;
  if (findWinCombo(board, humanMark)) return depth - 100;

  const available = getAvailableMoves(board);
  if (rule === 'classic' && available.length === 0) return 0;
  if (rule === 'infinite' && depth >= MAX_INFINITE_DEPTH) {
    return evaluateBoardHeuristic(board, aiMark, humanMark);
  }

  if (isMaximizing) {
    let maxEval = -Infinity;
    for (const idx of available) {
      const nextBoard = [...board];
      const nextQueues = cloneQueues(queues);
      applyMoveOnData(nextBoard, nextQueues, idx, aiMark, rule);
      const evalScore = minimax(nextBoard, nextQueues, depth + 1, false, aiMark, humanMark, rule, alpha, beta);
      maxEval = Math.max(maxEval, evalScore);
      alpha = Math.max(alpha, evalScore);
      if (beta <= alpha) break;
    }
    return maxEval;
  } else {
    let minEval = Infinity;
    for (const idx of available) {
      const nextBoard = [...board];
      const nextQueues = cloneQueues(queues);
      applyMoveOnData(nextBoard, nextQueues, idx, humanMark, rule);
      const evalScore = minimax(nextBoard, nextQueues, depth + 1, true, aiMark, humanMark, rule, alpha, beta);
      minEval = Math.min(minEval, evalScore);
      beta = Math.min(beta, evalScore);
      if (beta <= alpha) break;
    }
    return minEval;
  }
}

/* --------------------------------------------------------------------------
   Score Reset & Controls Wiring
   -------------------------------------------------------------------------- */
function resetAllSessionScores() {
  sessionStats = createInitialStats();
  audio.playReset();
  updateLandingSessionBar();
  updateBatteryMeter();
  if (state.screen === 'game') {
    updateScoreboardUI();
    if (state.gameOver) {
      setStatus('SESSION SCORES CLEARED!');
    } else {
      updateTurnStatus();
    }
  }
}

function toggleAiConfigDrawer(forceOpen = null) {
  const isCollapsed = dom.aiConfigPanel.classList.contains('collapsed');
  const shouldOpen = forceOpen !== null ? forceOpen : isCollapsed;

  dom.aiConfigPanel.classList.toggle('collapsed', !shouldOpen);
  dom.aiConfigPanel.setAttribute('aria-hidden', String(!shouldOpen));
  dom.modeAiBtn.classList.toggle('selected-mode', shouldOpen);
  dom.modeAiBtn.setAttribute('aria-expanded', String(shouldOpen));
}

function bindEvents() {
  // Top HUD
  dom.menuBtn.addEventListener('click', () => {
    audio.playClick();
    if (state.screen === 'game') {
      showScreen('landing');
    } else {
      toggleAiConfigDrawer(false);
    }
  });

  dom.soundToggle.addEventListener('click', () => {
    audio.enabled = !audio.enabled;
    dom.soundState.textContent = audio.enabled ? 'ON' : 'OFF';
    dom.soundToggle.setAttribute('aria-pressed', String(audio.enabled));
    if (audio.enabled) audio.playClick();
  });

  dom.backlightToggle.addEventListener('click', () => {
    applyPalette(state.paletteIndex + 1);
    audio.playClick();
  });

  // Landing Modifiers: Rule & Blitz
  dom.ruleBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      audio.playClick();
      state.rule = btn.dataset.rule;
      dom.ruleBtns.forEach(b => b.classList.toggle('active', b === btn));
    });
  });

  dom.blitzToggleBtn.addEventListener('click', () => {
    audio.playClick();
    state.blitzEnabled = !state.blitzEnabled;
    dom.blitzToggleBtn.classList.toggle('active', state.blitzEnabled);
    dom.blitzToggleBtn.textContent = state.blitzEnabled ? '5S ON' : 'OFF';
    dom.blitzToggleBtn.setAttribute('aria-pressed', String(state.blitzEnabled));
  });

  // Landing Mode Cards
  dom.mode1v1Btn.addEventListener('click', () => {
    toggleAiConfigDrawer(false);
    startMatch('pvp');
  });

  dom.modeAiBtn.addEventListener('click', () => {
    audio.playClick();
    toggleAiConfigDrawer();
  });

  dom.levelBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      audio.playClick();
      state.aiLevel = btn.dataset.level;
      dom.levelBtns.forEach(b => b.classList.toggle('selected', b === btn));
    });
  });

  dom.sideBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      audio.playClick();
      state.humanSide = btn.dataset.side;
      dom.sideBtns.forEach(b => b.classList.toggle('active', b === btn));
    });
  });

  dom.launchAiBtn.addEventListener('click', () => {
    toggleAiConfigDrawer(false);
    startMatch('ai');
  });

  dom.landingResetScores.addEventListener('click', resetAllSessionScores);

  // Game Arena Controls
  dom.cells.forEach(cell => {
    cell.addEventListener('click', () => {
      handleHumanCellClick(Number(cell.dataset.index));
    });
  });

  dom.nextRoundBtn.addEventListener('click', () => {
    startNewRound(true);
  });

  dom.switchModeBtn.addEventListener('click', () => {
    audio.playClick();
    showScreen('landing');
  });

  dom.resetScoresBtn.addEventListener('click', resetAllSessionScores);

  dom.miniLvlBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const nextLvl = btn.dataset.level;
      if (nextLvl === state.aiLevel) return;
      state.aiLevel = nextLvl;
      dom.levelBtns.forEach(b => b.classList.toggle('selected', b.dataset.level === nextLvl));
      startNewRound(true);
    });
  });

  // Nokia Keypad Shortcuts (1-9) + R for New Round
  window.addEventListener('keydown', e => {
    if (state.screen !== 'game') return;
    if (e.key >= '1' && e.key <= '9') {
      handleHumanCellClick(Number(e.key) - 1);
    } else if (e.key === 'r' || e.key === 'R') {
      startNewRound(true);
    }
  });
}

/* --------------------------------------------------------------------------
   Boot
   -------------------------------------------------------------------------- */
buildSkyline();
applyPalette(0);
setMascotMood('idle');
updateBatteryMeter();
bindEvents();
updateLandingSessionBar();
