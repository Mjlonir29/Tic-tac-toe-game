'use strict';

/* ==========================================================================
   TIC-TAC-3310 // Online P2P, 3-Mark Infinite, Blitz 5S, Share Card, AI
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
  { id: 'lime', label: 'LIME', bg: '#94c11f', bgDim: '#83ad19', ink: '#1b2408', red: '#c9342b' },
  { id: 'night', label: 'NIGHT', bg: '#0f2417', bgDim: '#0a1910', ink: '#7cff6b', red: '#ff5449' },
  { id: 'amber', label: 'AMBER', bg: '#241504', bgDim: '#190e02', ink: '#ffb32c', red: '#ff5733' },
  { id: 'mono', label: 'MONO', bg: '#cfd6c4', bgDim: '#b9c2ae', ink: '#1e231a', red: '#c9342b' }
];

const BLITZ_DURATION_MS = 5000;
const MAX_INFINITE_DEPTH = 7;
const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const AI_QUIPS = {
  move: [
    '► CPU: CALCULATING OPTIMAL GRID...',
    '► CPU: 3310 NEVER BLINKS.',
    '► CPU: WATCH THAT DIAGONAL.',
    '► CPU: YOUR MOVE, HUMAN.'
  ],
  win: [
    '► CPU: 3310 BATTERY STILL AT 100%.',
    '► CPU: UNBREAKABLE HARDWARE!',
    '► CPU: REMATCH WHEN READY.'
  ],
  loss: [
    '► CPU: SYSTEM GLITCH?! WELL PLAYED!',
    '► CPU: IMPRESSIVE TACTICS, HUMAN.',
    '► CPU: YOU CRACKED THE 3310!'
  ],
  draw: [
    '► CPU: EVENLY MATCHED. TRY ∞ 3-MARK!',
    '► CPU: STALEMATE DETECTED.'
  ]
};

const INFO_CONTENT = {
  howto: `
    <h3>MODES</h3>
    <p>• <strong>1V1 LOCAL:</strong> Pass &amp; play on the same screen.</p>
    <p>• <strong>VS AI CPU:</strong> Easy (Rookie), Medium (Tactical), or Hard (Minimax Engine).</p>
    <p>• <strong>ONLINE 1V1:</strong> Create an invite link or enter a friend's 6-char room code to play live peer-to-peer.</p>
    <h3>SPECIAL RULES</h3>
    <p>• <strong>∞ 3-MARK MODE:</strong> Max 3 marks per player. Placing a 4th vanishes your oldest mark (marked NEXT OUT) — zero draws!</p>
    <p>• <strong>BLITZ 5S:</strong> 5-second shot clock per turn. Timeouts trigger an automatic random move.</p>
    <h3>SHORTCUTS</h3>
    <p>• Keys <strong>1–9</strong> or <strong>Arrow Keys + Enter</strong> place marks; <strong>R</strong> starts a new round; <strong>M</strong> or browser <strong>Back</strong> returns to Menu.</p>
  `,
  about: `
    <h3>ABOUT TIC-TAC-3310</h3>
    <p>TIC-TAC-3310 is a free retro browser tribute to classic monochrome dot-matrix Nokia 3310 screens.</p>
    <p>Built with pure HTML, CSS, JavaScript, synthesized 8-bit Web Audio sound effects, and peer-to-peer WebRTC rooms so you can challenge friends anywhere with zero downloads.</p>
    <p>Session scores stay loaded across rounds and menu switches until you refresh the page or press CLR.</p>
  `,
  privacy: `
    <h3>PRIVACY POLICY</h3>
    <p>• <strong>No Accounts or Tracking:</strong> This game requires no sign-up and stores no personal data on any server.</p>
    <p>• <strong>Session Scoreboard:</strong> Scores live strictly in your browser tab's memory and reset on refresh.</p>
    <p>• <strong>Online 1V1 Rooms:</strong> Uses PeerJS / WebRTC peer-to-peer data channels solely to relay board moves and quick reactions during your active match.</p>
    <p>• <strong>Audio &amp; Share Cards:</strong> Sound effects and PNG result cards are generated 100% locally in your browser.</p>
  `
};

/* --------------------------------------------------------------------------
   Web Audio 8-Bit Chiptune Synthesizer
   -------------------------------------------------------------------------- */
const SOUND_MODES = [
  { id: '3310', label: '3310' },
  { id: 'chips', label: 'CHIPS' },
  { id: 'off', label: 'OFF' }
];

class RetroAudio {
  constructor() {
    this.ctx = null;
    this.modeIndex = 0; // 0: 3310, 1: chips, 2: off
  }

  get enabled() {
    return SOUND_MODES[this.modeIndex].id !== 'off';
  }

  get modeId() {
    return SOUND_MODES[this.modeIndex].id;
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

    osc.type = this.modeId === 'chips' && type === 'square' ? 'triangle' : type;
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);

    if (this.modeId === 'chips' && duration >= 0.07) {
      const harm = ctx.createOscillator();
      const harmGain = ctx.createGain();
      harm.type = 'square';
      harm.frequency.setValueAtTime(freq * 1.5, start);
      harmGain.gain.setValueAtTime(0.0001, start);
      harmGain.gain.exponentialRampToValueAtTime(gainPeak * 0.35, start + 0.01);
      harmGain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      harm.connect(harmGain);
      harmGain.connect(ctx.destination);
      harm.start(start);
      harm.stop(start + duration + 0.02);
    }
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
    online: createEmptyBucket(),
    ai: {
      easy: createEmptyBucket(),
      medium: createEmptyBucket(),
      hard: createEmptyBucket()
    },
    currentStreak: 0,
    bestStreak: 0,
    totalRounds: 0,
    history: []
  };
}

let sessionStats = createInitialStats();

/* --------------------------------------------------------------------------
   Active Game & Online P2P State
   -------------------------------------------------------------------------- */
const state = {
  screen: 'landing',     // 'landing' | 'game'
  mode: 'pvp',           // 'pvp' | 'ai' | 'online'
  rule: 'classic',       // 'classic' | 'infinite'
  blitzEnabled: false,
  paletteIndex: 0,
  aiLevel: 'medium',     // 'easy' | 'medium' | 'hard'
  humanSide: 'X',        // 'X' | 'O'
  roundStarter: 'X',     // Alternates X / O across rounds for fairness
  board: Array(9).fill(''),
  moveQueues: { X: [], O: [] },
  currentMoves: [],
  lastRoundMoves: [],
  lastRoundResult: null,
  replaying: false,
  replayTimers: [],
  currentPlayer: 'X',
  gameOver: false,
  lastWinCombo: null,
  lastResultHeadline: '',
  aiThinking: false,
  roundToken: 0,
  aiTimerId: null,
  blitzTimerId: null,
  blitzLastTickBucket: null
};

const online = {
  role: null,            // 'host' | 'guest'
  mySide: 'X',
  roomCode: '',
  connected: false,
  peer: null,
  conn: null,
  bc: null,
  clientId: Math.random().toString(36).slice(2, 10),
  msgSeq: 0,
  seenMsgIds: new Set()
};

/* --------------------------------------------------------------------------
   DOM References
   -------------------------------------------------------------------------- */
const dom = {
  body: document.body,
  bootSplash: document.getElementById('boot-splash'),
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
  modeOnlineBtn: document.getElementById('mode-online-btn'),
  aiConfigPanel: document.getElementById('ai-config-panel'),
  onlineConfigPanel: document.getElementById('online-config-panel'),
  levelBtns: document.querySelectorAll('.level-btn'),
  sideBtns: document.querySelectorAll('.side-btn'),
  launchAiBtn: document.getElementById('launch-ai-btn'),

  onlineStatusBadge: document.getElementById('online-status-badge'),
  createRoomBtn: document.getElementById('create-room-btn'),
  roomShareBox: document.getElementById('room-share-box'),
  roomCodeDisplay: document.getElementById('room-code-display'),
  inviteLinkInput: document.getElementById('invite-link-input'),
  copyInviteBtn: document.getElementById('copy-invite-btn'),
  nativeShareInviteBtn: document.getElementById('native-share-invite-btn'),
  hostWaitMsg: document.getElementById('host-wait-msg'),
  joinCodeInput: document.getElementById('join-code-input'),
  joinRoomBtn: document.getElementById('join-room-btn'),
  joinStatusMsg: document.getElementById('join-status-msg'),

  landingSessionBar: document.getElementById('landing-session-bar'),
  landingSessionSummary: document.getElementById('landing-session-summary'),
  landingLogBtn: document.getElementById('landing-log-btn'),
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
  arenaQuip: document.getElementById('arena-quip'),

  blitzBarWrap: document.getElementById('blitz-bar-wrap'),
  blitzSeconds: document.getElementById('blitz-seconds'),
  blitzFill: document.getElementById('blitz-fill'),

  boardFrame: document.getElementById('board-frame'),
  cells: Array.from(document.querySelectorAll('.cell')),
  winLine: document.getElementById('win-line'),
  nextRoundBtn: document.getElementById('next-round-btn'),
  replayRoundBtn: document.getElementById('replay-round-btn'),
  shareCardBtn: document.getElementById('share-card-btn'),
  arenaLogBtn: document.getElementById('arena-log-btn'),
  switchModeBtn: document.getElementById('switch-mode-btn'),
  resetScoresBtn: document.getElementById('reset-scores-btn'),
  arenaAiBar: document.getElementById('arena-ai-bar'),
  onlineReactBar: document.getElementById('online-react-bar'),
  reactBtns: document.querySelectorAll('.react-btn'),
  miniLvlBtns: document.querySelectorAll('.mini-lvl-btn'),
  fxLayer: document.getElementById('pixel-fx-layer'),

  shareModal: document.getElementById('share-modal'),
  closeShareModal: document.getElementById('close-share-modal'),
  shareCanvas: document.getElementById('share-canvas'),
  shareCaptionPreview: document.getElementById('share-caption-preview'),
  downloadCardBtn: document.getElementById('download-card-btn'),
  copyCardTextBtn: document.getElementById('copy-card-text-btn'),

  infoModal: document.getElementById('info-modal'),
  closeInfoModal: document.getElementById('close-info-modal'),
  okInfoModal: document.getElementById('ok-info-modal'),
  infoModalTitle: document.getElementById('info-modal-title'),
  infoModalBody: document.getElementById('info-modal-body'),
  footerLinkBtns: document.querySelectorAll('.footer-link-btn')
};

/* --------------------------------------------------------------------------
   Boot Splash
   -------------------------------------------------------------------------- */
function dismissBootSplash() {
  if (!dom.bootSplash || dom.bootSplash.classList.contains('hidden')) return;
  dom.bootSplash.classList.add('fade-out');
  setTimeout(() => dom.bootSplash.classList.add('hidden'), 210);
}

function initBootSplash(skipImmediate) {
  if (skipImmediate) {
    dom.bootSplash.classList.add('hidden');
    return;
  }
  const timer = setTimeout(dismissBootSplash, 1050);
  const skipNow = () => {
    clearTimeout(timer);
    dismissBootSplash();
  };
  dom.bootSplash.addEventListener('click', skipNow, { once: true });
  window.addEventListener('keydown', skipNow, { once: true });
}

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

function savePrefs() {
  try {
    localStorage.setItem(
      'tt3310_prefs',
      JSON.stringify({ paletteIndex: state.paletteIndex, soundModeIndex: audio.modeIndex })
    );
  } catch (_) {}
}

function loadPrefs() {
  try {
    const raw = localStorage.getItem('tt3310_prefs');
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (typeof parsed.paletteIndex === 'number') {
      state.paletteIndex = Math.abs(parsed.paletteIndex) % PALETTES.length;
    }
    if (typeof parsed.soundModeIndex === 'number') {
      audio.modeIndex = Math.abs(parsed.soundModeIndex) % SOUND_MODES.length;
    }
  } catch (_) {}
}

function syncSoundButton() {
  const mode = SOUND_MODES[audio.modeIndex];
  dom.soundState.textContent = mode.label;
  dom.soundToggle.setAttribute('aria-pressed', String(audio.enabled));
}

function applyPalette(index) {
  state.paletteIndex = index % PALETTES.length;
  const pal = PALETTES[state.paletteIndex];
  PALETTES.forEach(p => dom.body.classList.remove(`palette-${p.id}`));
  dom.body.classList.add(`palette-${pal.id}`);
  dom.backlightState.textContent = pal.label;
  savePrefs();
}

function setQuip(text) {
  dom.arenaQuip.textContent = text;
}

function pickQuip(list) {
  return list[Math.floor(Math.random() * list.length)];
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
   Online 1V1 P2P Room Engine (PeerJS + Same-Browser BroadcastChannel Fallback)
   -------------------------------------------------------------------------- */
function generateRoomCode() {
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += ROOM_CHARS[Math.floor(Math.random() * ROOM_CHARS.length)];
  }
  return code;
}

function buildInviteUrl(code) {
  const url = new URL(window.location.href);
  url.search = `?room=${code}`;
  url.hash = '';
  return url.toString();
}

function teardownOnline(notifyPeer = false) {
  if (notifyPeer && online.connected) {
    sendOnlinePayload({ type: 'bye' });
  }
  online.connected = false;
  online.role = null;
  online.roomCode = '';
  online.seenMsgIds.clear();

  if (online.conn) {
    try { online.conn.close(); } catch (_) {}
    online.conn = null;
  }
  if (online.peer) {
    try { online.peer.destroy(); } catch (_) {}
    online.peer = null;
  }
  if (online.bc) {
    try { online.bc.close(); } catch (_) {}
    online.bc = null;
  }

  dom.onlineStatusBadge.textContent = 'READY TO LINK';
  dom.roomShareBox.classList.add('hidden');
  dom.hostWaitMsg.textContent = 'WAITING FOR FRIEND TO JOIN...';
  dom.joinStatusMsg.textContent = 'ENTER 6-CHAR CODE OR OPEN INVITE URL';
}

function sendOnlinePayload(payload) {
  const envelope = {
    ...payload,
    sender: online.clientId,
    id: `${online.clientId}-${++online.msgSeq}`
  };
  if (online.conn && online.conn.open) {
    online.conn.send(envelope);
  }
  if (online.bc) {
    try { online.bc.postMessage(envelope); } catch (_) {}
  }
}

function handleOnlineData(msg) {
  if (!msg || msg.sender === online.clientId) return;
  if (msg.id) {
    if (online.seenMsgIds.has(msg.id)) return;
    online.seenMsgIds.add(msg.id);
    if (online.seenMsgIds.size > 200) {
      const oldest = online.seenMsgIds.values().next().value;
      online.seenMsgIds.delete(oldest);
    }
  }

  if (msg.type === 'hello' && online.role === 'host') {
    if (online.connected) return;
    online.connected = true;
    dom.onlineStatusBadge.textContent = 'FRIEND LINKED!';
    dom.hostWaitMsg.textContent = 'CONNECTED! LAUNCHING ARENA...';
    sendOnlinePayload({
      type: 'welcome',
      rule: state.rule,
      blitzEnabled: state.blitzEnabled
    });
    launchOnlineArena();
    return;
  }

  if (msg.type === 'welcome' && online.role === 'guest') {
    if (online.connected) return;
    online.connected = true;
    state.rule = msg.rule || 'classic';
    state.blitzEnabled = Boolean(msg.blitzEnabled);
    syncModifierButtons();
    dom.onlineStatusBadge.textContent = 'CONNECTED!';
    dom.joinStatusMsg.textContent = 'JOINED ROOM! LAUNCHING...';
    launchOnlineArena();
    return;
  }

  if (state.mode !== 'online' || state.screen !== 'game') return;

  if (msg.type === 'move') {
    if (!state.gameOver && state.board[msg.index] === '' && state.currentPlayer === msg.mark) {
      applyMove(msg.index, msg.mark, Boolean(msg.wasTimeout), true);
    }
  } else if (msg.type === 'new_round') {
    startNewRound(true, true);
  } else if (msg.type === 'react') {
    audio.playClick();
    setQuip(`► FRIEND SAYS: "${msg.text}"`);
  } else if (msg.type === 'bye') {
    online.connected = false;
    stopBlitzTimer();
    setStatus('OPPONENT DISCONNECTED!');
    setQuip('► FRIEND LEFT THE ROOM. RETURN TO MENU TO RE-HOST.');
    dom.cells.forEach(c => c.classList.add('locked'));
    audio.playError();
  }
}

function launchOnlineArena() {
  toggleDrawers(null);
  state.mode = 'online';
  showScreen('game');
  startNewRound(false, true);
  audio.playBoot();
  setQuip(`► ROOM ${online.roomCode} CONNECTED! YOU ARE ${online.mySide}.`);
}

function setupBroadcastBridge(code) {
  if (typeof BroadcastChannel === 'undefined') return;
  online.bc = new BroadcastChannel(`tt3310-room-${code}`);
  online.bc.onmessage = evt => handleOnlineData(evt.data);
}

function hostOnlineRoom() {
  teardownOnline(false);
  const code = generateRoomCode();
  online.role = 'host';
  online.mySide = 'X';
  online.roomCode = code;

  dom.roomCodeDisplay.textContent = code;
  dom.inviteLinkInput.value = buildInviteUrl(code);
  dom.roomShareBox.classList.remove('hidden');
  dom.onlineStatusBadge.textContent = `ROOM ${code} LIVE`;
  dom.hostWaitMsg.textContent = 'WAITING FOR FRIEND TO JOIN...';

  setupBroadcastBridge(code);

  if (typeof window.Peer !== 'undefined') {
    try {
      const peer = new window.Peer(`tt3310-${code}`);
      online.peer = peer;

      peer.on('open', () => {
        dom.hostWaitMsg.textContent = 'SHARE LINK ABOVE — WAITING FOR FRIEND...';
      });

      peer.on('connection', conn => {
        online.conn = conn;
        conn.on('data', handleOnlineData);
        conn.on('open', () => {
          if (!online.connected) {
            online.connected = true;
            sendOnlinePayload({
              type: 'welcome',
              rule: state.rule,
              blitzEnabled: state.blitzEnabled
            });
            launchOnlineArena();
          }
        });
        conn.on('close', () => handleOnlineData({ type: 'bye', sender: 'peer' }));
      });

      peer.on('error', () => {
        dom.hostWaitMsg.textContent = 'LOCAL TAB SYNC READY (CLOUD P2P UNAVAILABLE)';
      });
    } catch (_) {
      dom.hostWaitMsg.textContent = 'LOCAL TAB SYNC READY';
    }
  }
}

function joinOnlineRoom(rawCode) {
  const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length < 4) {
    audio.playError();
    dom.joinStatusMsg.textContent = 'INVALID CODE — CHECK INVITE LINK';
    return;
  }

  teardownOnline(false);
  online.role = 'guest';
  online.mySide = 'O';
  online.roomCode = code;
  dom.joinCodeInput.value = code;
  dom.onlineStatusBadge.textContent = `JOINING ${code}...`;
  dom.joinStatusMsg.textContent = `CONNECTING TO ROOM ${code}...`;

  setupBroadcastBridge(code);
  sendOnlinePayload({ type: 'hello' });

  if (typeof window.Peer !== 'undefined') {
    try {
      const peer = new window.Peer();
      online.peer = peer;

      peer.on('open', () => {
        const conn = peer.connect(`tt3310-${code}`, { reliable: true });
        online.conn = conn;
        conn.on('open', () => {
          sendOnlinePayload({ type: 'hello' });
        });
        conn.on('data', handleOnlineData);
        conn.on('close', () => handleOnlineData({ type: 'bye', sender: 'peer' }));
        conn.on('error', () => {
          if (!online.connected) {
            dom.joinStatusMsg.textContent = 'COULD NOT REACH HOST — CHECK CODE';
          }
        });
      });

      peer.on('error', () => {
        if (!online.connected) {
          dom.joinStatusMsg.textContent = 'CLOUD P2P ERROR — TRYING LOCAL SYNC';
        }
      });
    } catch (_) {
      dom.joinStatusMsg.textContent = 'TRYING LOCAL TAB SYNC...';
    }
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

function renderBlitzPaused(label = 'WAIT') {
  if (!state.blitzEnabled) {
    dom.blitzBarWrap.classList.add('hidden');
    return;
  }
  dom.blitzBarWrap.classList.remove('hidden');
  dom.blitzFill.classList.remove('critical');
  dom.blitzFill.style.width = '100%';
  dom.blitzSeconds.textContent = label;
}

function isLocalHumanTurn() {
  if (state.gameOver || state.aiThinking) return false;
  if (state.mode === 'pvp') return true;
  if (state.mode === 'ai') return state.currentPlayer === state.humanSide;
  if (state.mode === 'online') return online.connected && state.currentPlayer === online.mySide;
  return false;
}

function startBlitzTimer() {
  stopBlitzTimer();
  if (!state.blitzEnabled || state.gameOver || state.screen !== 'game') {
    dom.blitzBarWrap.classList.toggle('hidden', !state.blitzEnabled);
    return;
  }
  if (!isLocalHumanTurn()) {
    renderBlitzPaused(state.mode === 'online' ? 'FRIEND' : 'CPU');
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
  if (state.gameOver || state.screen !== 'game' || !isLocalHumanTurn()) return;
  const available = getAvailableMoves(state.board);
  if (available.length === 0) return;

  audio.playTimeout();
  const autoIdx = available[Math.floor(Math.random() * available.length)];
  applyMove(autoIdx, state.currentPlayer, true, false);
}

/* --------------------------------------------------------------------------
   Navigation & UI Sync
   -------------------------------------------------------------------------- */
function cancelReplay() {
  state.replaying = false;
  state.replayTimers.forEach(id => clearTimeout(id));
  state.replayTimers = [];
}

function showScreen(target, { fromPopState = false } = {}) {
  cancelPendingAi();
  cancelReplay();
  stopBlitzTimer();

  if (target === 'landing' && !fromPopState && window.history.state && window.history.state.screen === 'game') {
    window.history.back();
    return;
  }

  state.roundToken += 1;
  state.screen = target;

  if (target === 'landing') {
    if (state.mode === 'online') {
      teardownOnline(true);
    }
    if (window.location.search.includes('room=')) {
      window.history.replaceState({ screen: 'landing', modal: null }, '', window.location.pathname);
    }
    setMascotMood('idle');
    dom.gameScreen.classList.remove('active-screen');
    dom.landingScreen.classList.add('active-screen');
    updateLandingSessionBar();
  } else {
    if (!fromPopState) {
      window.history.pushState({ screen: 'game', modal: null }, '', window.location.pathname + window.location.search);
    }
    dom.landingScreen.classList.remove('active-screen');
    dom.gameScreen.classList.add('active-screen');
  }
}

function getActiveBucket() {
  if (state.mode === 'pvp') return sessionStats.pvp;
  if (state.mode === 'online') return sessionStats.online;
  return sessionStats.ai[state.aiLevel];
}

function getAiSide() {
  return state.humanSide === 'X' ? 'O' : 'X';
}

function syncModifierButtons() {
  dom.ruleBtns.forEach(b => b.classList.toggle('active', b.dataset.rule === state.rule));
  dom.blitzToggleBtn.classList.toggle('active', state.blitzEnabled);
  dom.blitzToggleBtn.textContent = state.blitzEnabled ? '5S ON' : 'OFF';
  dom.blitzToggleBtn.setAttribute('aria-pressed', String(state.blitzEnabled));
}

function updateLandingSessionBar() {
  if (sessionStats.totalRounds === 0) {
    dom.landingSessionBar.classList.add('hidden');
    return;
  }
  const pvp = sessionStats.pvp;
  const onl = sessionStats.online;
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
    `${sessionStats.totalRounds} ${roundLabel} | 1V1 (${pvp.p1}-${pvp.p2}-${pvp.draws}) | AI (${aiTotal.w}-${aiTotal.l}-${aiTotal.d}) | ONL (${onl.p1}-${onl.p2}-${onl.draws})`;
  dom.landingLogBtn.textContent = `LOG (${sessionStats.history.length})`;
  dom.arenaLogBtn.textContent = `LOG (${sessionStats.history.length})`;
}

function updateScoreboardUI(bumpedBox = null) {
  const bucket = getActiveBucket();

  dom.arenaAiBar.classList.add('hidden');
  dom.onlineReactBar.classList.add('hidden');

  if (state.mode === 'pvp') {
    dom.activeModeBadge.textContent = '1V1 LOCAL DUEL';
    dom.labelP1.textContent = 'PLAYER X';
    dom.labelP2.textContent = 'PLAYER O';
  } else if (state.mode === 'online') {
    dom.activeModeBadge.textContent = `ONLINE • ${online.roomCode}`;
    dom.labelP1.textContent = `YOU (${online.mySide})`;
    dom.labelP2.textContent = `FRIEND (${online.mySide === 'X' ? 'O' : 'X'})`;
    dom.onlineReactBar.classList.remove('hidden');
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

  if (state.mode === 'online' && online.mySide === 'O') {
    dom.scoreX.textContent = bucket.p2;
    dom.scoreO.textContent = bucket.p1;
  } else {
    dom.scoreX.textContent = bucket.p1;
    dom.scoreO.textContent = bucket.p2;
  }
  dom.scoreDraw.textContent = bucket.draws;
  dom.roundCounter.textContent = bucket.rounds + (state.gameOver ? 0 : 1);

  dom.streakBadge.textContent = `STREAK: ${sessionStats.currentStreak}`;
  dom.streakBadge.classList.toggle('hot-streak', sessionStats.currentStreak >= 2);
  dom.bestStreakLabel.textContent = `BEST STREAK: ${sessionStats.bestStreak}`;
  dom.modeRecordDetail.textContent = `TOTAL SESSION ROUNDS: ${sessionStats.totalRounds} (KEPT UNTIL REFRESH)`;
  dom.arenaLogBtn.textContent = `LOG (${sessionStats.history.length})`;
  dom.landingLogBtn.textContent = `LOG (${sessionStats.history.length})`;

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
  } else if (state.mode === 'online') {
    const isMyTurn = state.currentPlayer === online.mySide;
    dom.boxP1.classList.toggle('active-turn', isMyTurn);
    dom.boxP2.classList.toggle('active-turn', !isMyTurn);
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
  } else if (state.mode === 'online') {
    if (state.currentPlayer === online.mySide) {
      setStatus(`${timeoutPrefix}YOUR TURN (${online.mySide})`);
      setMascotMood('idle');
    } else {
      setStatus(`${timeoutPrefix}WAITING FOR FRIEND...`);
      setMascotMood('thinking');
    }
  } else if (state.currentPlayer === state.humanSide) {
    setStatus(`${timeoutPrefix}YOUR TURN (${state.humanSide})`);
    setMascotMood('idle');
  } else {
    setStatus(`${timeoutPrefix}CPU ${state.aiLevel.toUpperCase()} THINKING...`);
    setMascotMood('thinking');
    setQuip(pickQuip(AI_QUIPS.move));
  }

  dom.cells.forEach(cell => {
    const idx = Number(cell.dataset.index);
    const empty = state.board[idx] === '';
    const canInteract = empty && isLocalHumanTurn();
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
  state.roundStarter = 'X';
  state.lastRoundMoves = [];
  state.lastRoundResult = null;
  dom.replayRoundBtn.classList.add('hidden');
  showScreen('game');
  startNewRound(false, true);
  audio.playBoot();
  setQuip(
    mode === 'ai'
      ? `► BATTLE START: ${state.aiLevel.toUpperCase()} CPU`
      : '► KEYS 1-9 OR ARROWS • R = NEW ROUND'
  );
}

function startNewRound(playSound = true, fromNetwork = false) {
  const bucket = getActiveBucket();
  if (playSound) {
    state.roundStarter = state.roundStarter === 'X' ? 'O' : 'X';
  } else if (bucket.rounds === 0) {
    state.roundStarter = 'X';
  }

  if (state.mode === 'online' && !fromNetwork) {
    sendOnlinePayload({ type: 'new_round' });
  }

  cancelPendingAi();
  cancelReplay();
  stopBlitzTimer();
  state.roundToken += 1;
  state.board = Array(9).fill('');
  state.moveQueues = { X: [], O: [] };
  state.currentMoves = [];
  state.currentPlayer = state.roundStarter;
  state.gameOver = false;
  state.lastWinCombo = null;
  state.lastResultHeadline = '';
  dom.replayRoundBtn.classList.toggle('hidden', state.lastRoundMoves.length === 0);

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
  if (playSound && state.roundStarter === 'O') {
    setQuip('► FAIR SWAP: O OPENS THIS ROUND!');
  }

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

function applyMove(index, mark, wasTimeout = false, fromNetwork = false) {
  stopBlitzTimer();

  if (state.mode === 'online' && !fromNetwork) {
    sendOnlinePayload({ type: 'move', index, mark, wasTimeout });
  }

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
  state.currentMoves.push({ index, mark });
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
  state.lastWinCombo = winCombo;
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
    state.lastResultHeadline = `PLAYER ${winnerMark} WINS!`;
    setStatus(`★ ${state.lastResultHeadline} ★`, true);
    setQuip('► HIT "★ SHARE CARD" TO FLEX THIS WIN!');
    audio.playWin();
    spawnWinParticles();
  } else if (state.mode === 'online') {
    const iWon = winnerMark === online.mySide;
    if (winnerMark === 'X') bucket.p1 += 1;
    else bucket.p2 += 1;
    bumpedBox = iWon ? dom.boxP1 : dom.boxP2;

    if (iWon) {
      sessionStats.currentStreak += 1;
      sessionStats.bestStreak = Math.max(sessionStats.bestStreak, sessionStats.currentStreak);
      setMascotMood('win');
      state.lastResultHeadline = 'YOU WON ONLINE 1V1!';
      setStatus(`★ ${state.lastResultHeadline} ★`, true);
      audio.playWin();
      spawnWinParticles();
    } else {
      sessionStats.currentStreak = 0;
      setMascotMood('loss');
      state.lastResultHeadline = 'FRIEND WON THIS ROUND!';
      setStatus(state.lastResultHeadline, true);
      audio.playLoss();
    }
  } else {
    const humanWon = winnerMark === state.humanSide;
    if (humanWon) {
      bucket.p1 += 1;
      bumpedBox = dom.boxP1;
      sessionStats.currentStreak += 1;
      sessionStats.bestStreak = Math.max(sessionStats.bestStreak, sessionStats.currentStreak);
      setMascotMood('win');
      state.lastResultHeadline = `YOU BEAT ${state.aiLevel.toUpperCase()} CPU!`;
      setStatus(`★ ${state.lastResultHeadline} ★`, true);
      setQuip(pickQuip(AI_QUIPS.loss));
      audio.playWin();
      spawnWinParticles();
    } else {
      bucket.p2 += 1;
      bumpedBox = dom.boxP2;
      sessionStats.currentStreak = 0;
      setMascotMood('loss');
      state.lastResultHeadline = `CPU (${state.aiLevel.toUpperCase()}) WINS!`;
      setStatus(state.lastResultHeadline, true);
      setQuip(pickQuip(AI_QUIPS.win));
      audio.playLoss();
    }
  }

  dom.cells.forEach(c => c.classList.add('locked'));
  state.lastRoundMoves = [...state.currentMoves];
  state.lastRoundResult = { headline: state.lastResultHeadline, winCombo };
  dom.replayRoundBtn.classList.remove('hidden');
  recordMatchHistory(state.lastResultHeadline, state.currentMoves.length);
  updateScoreboardUI(bumpedBox);
}

function handleDraw() {
  state.gameOver = true;
  state.lastWinCombo = null;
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
  state.lastResultHeadline = 'STALEMATE // DRAW GAME!';
  setStatus(state.lastResultHeadline);
  if (state.mode === 'ai') setQuip(pickQuip(AI_QUIPS.draw));
  audio.playDraw();
  state.lastRoundMoves = [...state.currentMoves];
  state.lastRoundResult = { headline: state.lastResultHeadline, winCombo: null };
  dom.replayRoundBtn.classList.remove('hidden');
  recordMatchHistory('DRAW GAME', state.currentMoves.length);
  updateScoreboardUI(document.querySelector('.score-draw'));
}

function recordMatchHistory(outcome, moveCount) {
  const modeTag =
    state.mode === 'ai'
      ? `VS AI ${state.aiLevel.toUpperCase()}`
      : state.mode === 'online'
        ? `ONLINE (${online.roomCode})`
        : '1V1 LOCAL';
  const ruleTag = state.rule === 'infinite' ? '∞ 3-MARK' : 'CLASSIC';
  sessionStats.history.unshift({
    round: sessionStats.totalRounds,
    mode: modeTag,
    rule: state.blitzEnabled ? `${ruleTag} • 5S` : ruleTag,
    outcome,
    moves: moveCount
  });
  if (sessionStats.history.length > 30) {
    sessionStats.history.length = 30;
  }
}

function replayLastRound() {
  if (!state.gameOver || state.replaying || state.lastRoundMoves.length === 0) return;
  cancelReplay();
  state.replaying = true;
  const token = state.roundToken;

  const simBoard = Array(9).fill('');
  const simQueues = { X: [], O: [] };

  dom.winLine.classList.remove('draw-win');
  dom.cells.forEach(cell => {
    cell.classList.remove('occupied', 'win-cell', 'expiring-mark');
    cell.querySelector('.glyph-slot').innerHTML = '';
  });
  setStatus('▶ REPLAYING ROUND...');
  setQuip('► WATCHING INSTANT REPLAY...');

  state.lastRoundMoves.forEach((step, idx) => {
    const tid = setTimeout(() => {
      if (token !== state.roundToken || !state.replaying) return;
      const removed = applyMoveOnData(simBoard, simQueues, step.index, step.mark, state.rule);
      if (removed !== null) {
        dom.cells[removed].classList.remove('occupied');
        dom.cells[removed].querySelector('.glyph-slot').innerHTML = '';
        audio.playVanish();
      }
      dom.cells[step.index].classList.add('occupied');
      dom.cells[step.index].querySelector('.glyph-slot').innerHTML = createPixelGlyphSVG(step.mark);
      audio.playMove(step.mark);

      if (idx === state.lastRoundMoves.length - 1) {
        const endTid = setTimeout(() => {
          if (token !== state.roundToken || !state.replaying) return;
          state.replaying = false;
          if (state.lastRoundResult?.winCombo) {
            const wc = state.lastRoundResult.winCombo;
            wc.cells.forEach(i => dom.cells[i].classList.add('win-cell'));
            const [x1, y1, x2, y2] = wc.line;
            dom.winLine.setAttribute('x1', String(x1));
            dom.winLine.setAttribute('y1', String(y1));
            dom.winLine.setAttribute('x2', String(x2));
            dom.winLine.setAttribute('y2', String(y2));
            dom.winLine.classList.add('draw-win');
          }
          setStatus(state.lastRoundResult?.headline || 'REPLAY COMPLETE');
          setQuip('► REPLAY COMPLETE!');
        }, 280);
        state.replayTimers.push(endTid);
      }
    }, idx * 360);
    state.replayTimers.push(tid);
  });
}

function handleHumanCellClick(index) {
  if (state.screen !== 'game') return;
  if (!isLocalHumanTurn() || state.board[index] !== '') {
    audio.playError();
    return;
  }
  applyMove(index, state.currentPlayer, false, false);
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
      applyMove(move, getAiSide(), false, false);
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
   Shareable Result / Streak Card Generator (PNG + Copyable Caption)
   -------------------------------------------------------------------------- */
function buildShareCaption() {
  const bucket = getActiveBucket();
  const modeLabel =
    state.mode === 'ai'
      ? `VS AI ${state.aiLevel.toUpperCase()}`
      : state.mode === 'online'
        ? 'ONLINE 1V1'
        : '1V1 DUEL';
  const ruleLabel = state.rule === 'infinite' ? '∞ 3-Mark' : 'Classic';
  const blitzLabel = state.blitzEnabled ? ' + 5s Blitz' : '';
  const headline = state.lastResultHeadline || 'Playing TIC-TAC-3310!';
  const cleanUrl = window.location.origin + window.location.pathname;
  return `${headline} [${modeLabel} | ${ruleLabel}${blitzLabel}] Score ${bucket.p1}-${bucket.draws}-${bucket.p2} | Streak: ${sessionStats.currentStreak} (Best: ${sessionStats.bestStreak}) — Play free: ${cleanUrl}`;
}

function renderShareCard() {
  const canvas = dom.shareCanvas;
  const ctx = canvas.getContext('2d');
  const pal = PALETTES[state.paletteIndex];
  const W = canvas.width;
  const H = canvas.height;

  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle LCD grid lines
  ctx.strokeStyle = pal.bgDim;
  ctx.lineWidth = 1;
  for (let x = 0; x < W; x += 8) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  for (let y = 0; y < H; y += 8) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  // Outer frame
  ctx.strokeStyle = pal.ink;
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, W - 20, H - 20);

  // Top banner
  ctx.fillStyle = pal.ink;
  ctx.fillRect(10, 10, W - 20, 44);
  ctx.fillStyle = pal.bg;
  ctx.font = 'bold 16px "Press Start 2P", monospace';
  ctx.fillText('TIC-TAC-3310 // RESULT CARD', 26, 39);

  // Left mini board (220x220)
  const bx = 30;
  const by = 78;
  const bs = 228;
  ctx.fillStyle = pal.ink;
  ctx.fillRect(bx, by, bs, bs);
  const cell = (bs - 24) / 3;

  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const idx = r * 3 + c;
      const cx = bx + 6 + c * (cell + 6);
      const cy = by + 6 + r * (cell + 6);
      const isWinCell = state.lastWinCombo && state.lastWinCombo.cells.includes(idx);

      ctx.fillStyle = isWinCell ? pal.ink : pal.bg;
      ctx.fillRect(cx, cy, cell, cell);

      const mark = state.board[idx];
      if (mark === 'X') {
        ctx.strokeStyle = isWinCell ? pal.bg : pal.ink;
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(cx + 14, cy + 14);
        ctx.lineTo(cx + cell - 14, cy + cell - 14);
        ctx.moveTo(cx + cell - 14, cy + 14);
        ctx.lineTo(cx + 14, cy + cell - 14);
        ctx.stroke();
      } else if (mark === 'O') {
        ctx.strokeStyle = isWinCell ? pal.bg : pal.ink;
        ctx.lineWidth = 7;
        ctx.strokeRect(cx + 15, cy + 15, cell - 30, cell - 30);
      }
    }
  }

  // Winning strike line
  if (state.lastWinCombo) {
    const [x1, y1, x2, y2] = state.lastWinCombo.line;
    const scale = bs / 300;
    ctx.strokeStyle = pal.red;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(bx + x1 * scale, by + y1 * scale);
    ctx.lineTo(bx + x2 * scale, by + y2 * scale);
    ctx.stroke();
  }

  // Right stats column
  const rx = 284;
  ctx.fillStyle = pal.ink;
  ctx.font = 'bold 15px "Press Start 2P", monospace';
  const headline = (state.lastResultHeadline || 'LIVE MATCH SNAPSHOT').slice(0, 22);
  ctx.fillText(headline, rx, 102);

  ctx.fillRect(rx, 118, 326, 4);

  const bucket = getActiveBucket();
  const modeStr =
    state.mode === 'ai'
      ? `MODE: VS AI (${state.aiLevel.toUpperCase()})`
      : state.mode === 'online'
        ? `MODE: ONLINE 1V1 (${online.roomCode})`
        : 'MODE: 1V1 LOCAL';
  const ruleStr = `RULE: ${state.rule === 'infinite' ? 'INFINITE 3-MARK' : 'CLASSIC'}${state.blitzEnabled ? ' + 5S' : ''}`;

  ctx.font = '12px "Press Start 2P", monospace';
  ctx.fillText(modeStr, rx, 148);
  ctx.fillText(ruleStr, rx, 174);

  const isOnlineGuest = state.mode === 'online' && online.mySide === 'O';
  const myScore = isOnlineGuest ? bucket.p2 : bucket.p1;
  const oppScore = isOnlineGuest ? bucket.p1 : bucket.p2;

  ctx.fillRect(rx, 192, 326, 38);
  ctx.fillStyle = pal.bg;
  ctx.fillText(`SCORE ${myScore}W - ${bucket.draws}D - ${oppScore}L`, rx + 12, 217);

  ctx.fillStyle = pal.ink;
  ctx.fillText(`STREAK: ${sessionStats.currentStreak}   BEST: ${sessionStats.bestStreak}`, rx, 260);
  ctx.fillText(`SESSION ROUNDS: ${sessionStats.totalRounds}`, rx, 286);

  // Footer strip
  ctx.fillStyle = pal.ink;
  ctx.fillRect(10, H - 46, W - 20, 36);
  ctx.fillStyle = pal.bg;
  ctx.font = '10px "Press Start 2P", monospace';
  ctx.fillText('PLAY FREE: MJLONIR29.GITHUB.IO/TIC-TAC-TOE-GAME', 26, H - 23);

  dom.shareCaptionPreview.textContent = buildShareCaption();
}

function closeModals({ fromPopState = false } = {}) {
  if (!fromPopState && window.history.state && window.history.state.modal) {
    window.history.back();
    return;
  }
  dom.shareModal.classList.add('hidden');
  dom.infoModal.classList.add('hidden');
}

function openShareModal() {
  audio.playClick();
  renderShareCard();
  dom.shareModal.classList.remove('hidden');
  window.history.pushState({ screen: state.screen, modal: 'share' }, '', window.location.href);
}

function openInfoModal(key) {
  audio.playClick();
  const titles = { howto: 'HOW TO PLAY', about: 'ABOUT TIC-TAC-3310', privacy: 'PRIVACY POLICY' };
  dom.infoModalTitle.textContent = titles[key] || 'INFO';
  dom.infoModalBody.innerHTML = INFO_CONTENT[key] || '';
  dom.infoModal.classList.remove('hidden');
  window.history.pushState({ screen: state.screen, modal: 'info' }, '', window.location.href);
}

function openLogModal() {
  audio.playClick();
  dom.infoModalTitle.textContent = `SESSION LOG (${sessionStats.history.length})`;
  if (sessionStats.history.length === 0) {
    dom.infoModalBody.innerHTML = '<p>NO ROUNDS COMPLETED YET IN THIS SESSION.</p>';
  } else {
    const rows = sessionStats.history
      .map(
        item => `
          <div class="log-item">
            <span>#R${item.round} • ${item.mode} • ${item.rule}</span>
            <strong>${item.outcome} (${item.moves}M)</strong>
          </div>
        `
      )
      .join('');
    dom.infoModalBody.innerHTML = `<div class="log-list">${rows}</div>`;
  }
  dom.infoModal.classList.remove('hidden');
  window.history.pushState({ screen: state.screen, modal: 'log' }, '', window.location.href);
}

/* --------------------------------------------------------------------------
   Score Reset, Drawers & Events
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

function toggleDrawers(openWhich) {
  const openAi = openWhich === 'ai';
  const openOnline = openWhich === 'online';

  dom.aiConfigPanel.classList.toggle('collapsed', !openAi);
  dom.aiConfigPanel.setAttribute('aria-hidden', String(!openAi));
  dom.modeAiBtn.classList.toggle('selected-mode', openAi);
  dom.modeAiBtn.setAttribute('aria-expanded', String(openAi));

  dom.onlineConfigPanel.classList.toggle('collapsed', !openOnline);
  dom.onlineConfigPanel.setAttribute('aria-hidden', String(!openOnline));
  dom.modeOnlineBtn.classList.toggle('selected-mode', openOnline);
  dom.modeOnlineBtn.setAttribute('aria-expanded', String(openOnline));
}

function bindEvents() {
  // Top HUD
  dom.menuBtn.addEventListener('click', () => {
    audio.playClick();
    if (state.screen === 'game') {
      showScreen('landing');
    } else {
      toggleDrawers(null);
    }
  });

  dom.soundToggle.addEventListener('click', () => {
    audio.modeIndex = (audio.modeIndex + 1) % SOUND_MODES.length;
    syncSoundButton();
    savePrefs();
    if (audio.enabled) audio.playClick();
  });

  dom.backlightToggle.addEventListener('click', () => {
    applyPalette(state.paletteIndex + 1);
    audio.playClick();
  });

  // Landing Modifiers
  dom.ruleBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      audio.playClick();
      state.rule = btn.dataset.rule;
      syncModifierButtons();
    });
  });

  dom.blitzToggleBtn.addEventListener('click', () => {
    audio.playClick();
    state.blitzEnabled = !state.blitzEnabled;
    syncModifierButtons();
  });

  // Mode Cards
  dom.mode1v1Btn.addEventListener('click', () => {
    toggleDrawers(null);
    startMatch('pvp');
  });

  dom.modeAiBtn.addEventListener('click', () => {
    audio.playClick();
    const isCollapsed = dom.aiConfigPanel.classList.contains('collapsed');
    toggleDrawers(isCollapsed ? 'ai' : null);
  });

  dom.modeOnlineBtn.addEventListener('click', () => {
    audio.playClick();
    const isCollapsed = dom.onlineConfigPanel.classList.contains('collapsed');
    toggleDrawers(isCollapsed ? 'online' : null);
  });

  // AI Drawer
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
    toggleDrawers(null);
    startMatch('ai');
  });

  // Online Lobby
  dom.createRoomBtn.addEventListener('click', () => {
    audio.playClick();
    hostOnlineRoom();
  });

  dom.copyInviteBtn.addEventListener('click', () => {
    audio.playClick();
    navigator.clipboard?.writeText(dom.inviteLinkInput.value).catch(() => {});
    dom.copyInviteBtn.textContent = 'COPIED!';
    setTimeout(() => { dom.copyInviteBtn.textContent = 'COPY LINK'; }, 1500);
  });

  dom.nativeShareInviteBtn.addEventListener('click', () => {
    audio.playClick();
    if (navigator.share) {
      navigator.share({
        title: 'Challenge me on TIC-TAC-3310!',
        text: `Join my Nokia 3310 Tic-Tac-Toe room (${online.roomCode}):`,
        url: dom.inviteLinkInput.value
      }).catch(() => {});
    } else {
      navigator.clipboard?.writeText(dom.inviteLinkInput.value).catch(() => {});
      dom.nativeShareInviteBtn.textContent = 'COPIED!';
      setTimeout(() => { dom.nativeShareInviteBtn.textContent = 'SHARE'; }, 1500);
    }
  });

  dom.joinRoomBtn.addEventListener('click', () => {
    audio.playClick();
    joinOnlineRoom(dom.joinCodeInput.value);
  });

  dom.joinCodeInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') joinOnlineRoom(dom.joinCodeInput.value);
  });

  dom.landingLogBtn.addEventListener('click', openLogModal);
  dom.landingResetScores.addEventListener('click', resetAllSessionScores);

  // Arena Controls
  dom.cells.forEach(cell => {
    cell.addEventListener('click', () => {
      handleHumanCellClick(Number(cell.dataset.index));
    });
  });

  dom.nextRoundBtn.addEventListener('click', () => {
    startNewRound(true, false);
  });

  dom.replayRoundBtn.addEventListener('click', () => {
    audio.playClick();
    replayLastRound();
  });

  dom.shareCardBtn.addEventListener('click', openShareModal);
  dom.arenaLogBtn.addEventListener('click', openLogModal);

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

  dom.reactBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      audio.playClick();
      const text = btn.dataset.react;
      sendOnlinePayload({ type: 'react', text });
      setQuip(`► YOU SENT: "${text}"`);
    });
  });

  // Share Card Modal
  dom.closeShareModal.addEventListener('click', () => {
    audio.playClick();
    closeModals();
  });

  dom.downloadCardBtn.addEventListener('click', () => {
    audio.playClick();
    const link = document.createElement('a');
    link.download = 'tic-tac-3310-card.png';
    link.href = dom.shareCanvas.toDataURL('image/png');
    link.click();
  });

  dom.copyCardTextBtn.addEventListener('click', () => {
    audio.playClick();
    navigator.clipboard?.writeText(buildShareCaption()).catch(() => {});
    dom.copyCardTextBtn.textContent = 'COPIED!';
    setTimeout(() => { dom.copyCardTextBtn.textContent = 'COPY TEXT + LINK'; }, 1500);
  });

  // Info Modal & Footer
  dom.footerLinkBtns.forEach(btn => {
    btn.addEventListener('click', () => openInfoModal(btn.dataset.modal));
  });

  const closeInfo = () => {
    audio.playClick();
    closeModals();
  };
  dom.closeInfoModal.addEventListener('click', closeInfo);
  dom.okInfoModal.addEventListener('click', closeInfo);

  // Backdrop click closes modals
  [dom.shareModal, dom.infoModal].forEach(modal => {
    modal.addEventListener('click', e => {
      if (e.target === modal) {
        audio.playClick();
        closeModals();
      }
    });
  });

  // Browser Back / Forward Navigation (Chrome Back returns to Landing instead of leaving!)
  window.addEventListener('popstate', e => {
    const nextState = e.state || { screen: 'landing', modal: null };

    if (!nextState.modal) {
      closeModals({ fromPopState: true });
    }

    if (nextState.screen === 'landing' && state.screen === 'game') {
      showScreen('landing', { fromPopState: true });
    } else if (nextState.screen === 'game' && state.screen === 'landing') {
      if (state.mode === 'online') {
        window.history.replaceState({ screen: 'landing', modal: null }, '', window.location.pathname);
        return;
      }
      showScreen('game', { fromPopState: true });
    }
  });

  // Keyboard Shortcuts (1-9, Arrows, R = New Round, M = Menu, Esc = Close)
  window.addEventListener('keydown', e => {
    if (document.activeElement && document.activeElement.tagName === 'INPUT') {
      return;
    }
    if (e.key === 'Escape') {
      if (!dom.shareModal.classList.contains('hidden') || !dom.infoModal.classList.contains('hidden')) {
        closeModals();
      } else if (state.screen === 'landing') {
        toggleDrawers(null);
      }
      return;
    }
    if (state.screen !== 'game') return;
    if (e.key >= '1' && e.key <= '9') {
      handleHumanCellClick(Number(e.key) - 1);
    } else if (e.key === 'r' || e.key === 'R') {
      startNewRound(true, false);
    } else if (e.key === 'm' || e.key === 'M') {
      audio.playClick();
      showScreen('landing');
    } else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      const focused = document.activeElement;
      const currentIdx = focused && focused.classList.contains('cell') ? Number(focused.dataset.index) : 4;
      let nextIdx = currentIdx;
      if (e.key === 'ArrowRight') nextIdx = (currentIdx + 1) % 9;
      else if (e.key === 'ArrowLeft') nextIdx = (currentIdx + 8) % 9;
      else if (e.key === 'ArrowDown') nextIdx = (currentIdx + 3) % 9;
      else if (e.key === 'ArrowUp') nextIdx = (currentIdx + 6) % 9;
      e.preventDefault();
      dom.cells[nextIdx].focus();
    }
  });
}

/* --------------------------------------------------------------------------
   Boot
   -------------------------------------------------------------------------- */
const urlRoom = new URLSearchParams(window.location.search).get('room');
window.history.replaceState({ screen: 'landing', modal: null }, '', window.location.href);
loadPrefs();
initBootSplash(Boolean(urlRoom));
buildSkyline();
applyPalette(state.paletteIndex);
syncSoundButton();
setMascotMood('idle');
updateBatteryMeter();
syncModifierButtons();
bindEvents();
updateLandingSessionBar();

if (urlRoom) {
  toggleDrawers('online');
  joinOnlineRoom(urlRoom);
}
