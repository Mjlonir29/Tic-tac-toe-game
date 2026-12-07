'use strict';

/* ==========================================================================
   TIC-TAC-3310 // Retro LCD Game Engine, 3-Tier AI, 8-Bit Synth & Scoreboard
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
  screen: 'landing', // 'landing' | 'game'
  mode: 'pvp',       // 'pvp' | 'ai'
  aiLevel: 'medium', // 'easy' | 'medium' | 'hard'
  humanSide: 'X',    // 'X' | 'O' (used in AI mode)
  board: Array(9).fill(''),
  currentPlayer: 'X',
  gameOver: false,
  aiThinking: false,
  roundToken: 0,
  aiTimerId: null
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
   Navigation & UI Sync
   -------------------------------------------------------------------------- */
function cancelPendingAi() {
  if (state.aiTimerId) {
    clearTimeout(state.aiTimerId);
    state.aiTimerId = null;
  }
  state.aiThinking = false;
}

function showScreen(target) {
  cancelPendingAi();
  state.roundToken += 1;
  state.screen = target;

  if (target === 'landing') {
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

  dom.scoreX.textContent = bucket.p1;
  dom.scoreO.textContent = bucket.p2;
  dom.scoreDraw.textContent = bucket.draws;
  dom.roundCounter.textContent = bucket.rounds + (state.gameOver ? 0 : 1);

  dom.streakBadge.textContent = `STREAK: ${sessionStats.currentStreak}`;
  dom.streakBadge.classList.toggle('hot-streak', sessionStats.currentStreak >= 2);
  dom.bestStreakLabel.textContent = `BEST STREAK: ${sessionStats.bestStreak}`;
  dom.modeRecordDetail.textContent = `TOTAL SESSION ROUNDS: ${sessionStats.totalRounds} (KEPT UNTIL REFRESH)`;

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

function updateTurnStatus() {
  if (state.mode === 'pvp') {
    setStatus(`PLAYER ${state.currentPlayer} TURN`);
  } else if (state.currentPlayer === state.humanSide) {
    setStatus(`YOUR TURN (${state.humanSide})`);
  } else {
    setStatus(`CPU ${state.aiLevel.toUpperCase()} THINKING...`);
  }

  dom.cells.forEach(cell => {
    const idx = Number(cell.dataset.index);
    const empty = state.board[idx] === '';
    const canInteract = empty && !state.gameOver && !state.aiThinking;
    cell.dataset.preview = canInteract ? state.currentPlayer : '';
    cell.classList.toggle('locked', !canInteract);
  });

  updateTurnHighlight();
}

/* --------------------------------------------------------------------------
   Game Lifecycle & Board Rendering
   -------------------------------------------------------------------------- */
function startMatch(mode) {
  state.mode = mode;
  showScreen('game');
  startNewRound(false);
  audio.playBoot();
}

function startNewRound(playSound = true) {
  cancelPendingAi();
  state.roundToken += 1;
  state.board = Array(9).fill('');
  state.currentPlayer = 'X';
  state.gameOver = false;

  dom.boardFrame.classList.remove('shake');
  dom.winLine.classList.remove('draw-win');
  dom.winLine.setAttribute('x1', '0');
  dom.winLine.setAttribute('y1', '0');
  dom.winLine.setAttribute('x2', '0');
  dom.winLine.setAttribute('y2', '0');

  dom.cells.forEach(cell => {
    cell.classList.remove('occupied', 'win-cell', 'locked');
    cell.querySelector('.glyph-slot').innerHTML = '';
  });

  updateScoreboardUI();
  updateTurnStatus();

  if (playSound) audio.playReset();

  if (state.mode === 'ai' && state.currentPlayer === getAiSide()) {
    scheduleAiMove();
  }
}

function findWinCombo(board, mark) {
  return WINNING_COMBOS.find(combo =>
    combo.cells.every(i => board[i] === mark)
  ) || null;
}

function applyMove(index, mark) {
  state.board[index] = mark;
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

  if (state.board.every(c => c !== '')) {
    handleDraw();
    return;
  }

  state.currentPlayer = mark === 'X' ? 'O' : 'X';
  updateTurnStatus();

  if (state.mode === 'ai' && state.currentPlayer === getAiSide()) {
    scheduleAiMove();
  }
}

function handleWin(winnerMark, winCombo) {
  state.gameOver = true;
  cancelPendingAi();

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
      setStatus('★ YOU DEFEATED 3310! ★', true);
      audio.playWin();
      spawnWinParticles();
    } else {
      bucket.p2 += 1;
      bumpedBox = dom.boxP2;
      sessionStats.currentStreak = 0;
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

  const bucket = getActiveBucket();
  bucket.draws += 1;
  bucket.rounds += 1;
  sessionStats.totalRounds += 1;
  sessionStats.currentStreak = 0;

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
  applyMove(index, state.currentPlayer);
}

/* --------------------------------------------------------------------------
   3-Tier AI Engine (Easy / Medium / Unbeatable Minimax Hard)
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
      applyMove(move, getAiSide());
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

function findImmediateWinningMove(board, mark) {
  for (const idx of getAvailableMoves(board)) {
    board[idx] = mark;
    const wins = Boolean(findWinCombo(board, mark));
    board[idx] = '';
    if (wins) return idx;
  }
  return null;
}

function chooseAiMove() {
  const board = [...state.board];
  const aiMark = getAiSide();
  const humanMark = state.humanSide;
  const available = getAvailableMoves(board);
  if (available.length === 0) return null;

  if (state.aiLevel === 'easy') {
    // Mostly playful random moves; 25% chance to spot an instant win
    if (Math.random() < 0.25) {
      const winMove = findImmediateWinningMove(board, aiMark);
      if (winMove !== null) return winMove;
    }
    return available[Math.floor(Math.random() * available.length)];
  }

  if (state.aiLevel === 'medium') {
    // Always takes an immediate win; blocks threats 75% of the time; likes center
    const winMove = findImmediateWinningMove(board, aiMark);
    if (winMove !== null) return winMove;

    if (Math.random() < 0.75) {
      const blockMove = findImmediateWinningMove(board, humanMark);
      if (blockMove !== null) return blockMove;
    }

    if (board[4] === '' && Math.random() < 0.65) return 4;
    return available[Math.floor(Math.random() * available.length)];
  }

  // HARD: Unbeatable depth-weighted Minimax with randomized optimal tie-breaking
  let bestScore = -Infinity;
  let bestMoves = [];

  for (const idx of available) {
    board[idx] = aiMark;
    const score = minimax(board, 0, false, aiMark, humanMark, -Infinity, Infinity);
    board[idx] = '';

    if (score > bestScore) {
      bestScore = score;
      bestMoves = [idx];
    } else if (score === bestScore) {
      bestMoves.push(idx);
    }
  }

  return bestMoves[Math.floor(Math.random() * bestMoves.length)];
}

function minimax(board, depth, isMaximizing, aiMark, humanMark, alpha, beta) {
  if (findWinCombo(board, aiMark)) return 10 - depth;
  if (findWinCombo(board, humanMark)) return depth - 10;

  const available = getAvailableMoves(board);
  if (available.length === 0) return 0;

  if (isMaximizing) {
    let maxEval = -Infinity;
    for (const idx of available) {
      board[idx] = aiMark;
      const evalScore = minimax(board, depth + 1, false, aiMark, humanMark, alpha, beta);
      board[idx] = '';
      maxEval = Math.max(maxEval, evalScore);
      alpha = Math.max(alpha, evalScore);
      if (beta <= alpha) break;
    }
    return maxEval;
  } else {
    let minEval = Infinity;
    for (const idx of available) {
      board[idx] = humanMark;
      const evalScore = minimax(board, depth + 1, true, aiMark, humanMark, alpha, beta);
      board[idx] = '';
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
    const isNight = dom.body.classList.toggle('lcd-night');
    dom.body.classList.toggle('lcd-day', !isNight);
    dom.backlightState.textContent = isNight ? 'NIGHT' : 'DAY';
    dom.backlightToggle.setAttribute('aria-pressed', String(isNight));
    audio.playClick();
  });

  // Landing Page Controls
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
bindEvents();
updateLandingSessionBar();
