# Tic-Tac-Toe 3310 Edition

A retro Nokia 3310 dot-matrix LCD inspired Tic-Tac-Toe web game built with vanilla HTML, CSS, JavaScript, and PeerJS WebRTC.

## Features
- **Nokia 3310 Pixel LCD Aesthetic & Clickable Handset Shell (`3310: ON / OFF`)**: Dot-matrix pixel grid, skippable boot splash, reactive pixel mascot, streak-driven battery meter, 4 LCD palettes (**Lime**, **Night**, **Amber**, **Mono**), and a toggleable **Nokia 3310 phone body** with clickable **`1–9`**, **`*`**, **`0`**, **`#`**, **`C`**, **`NAVI`**, and **`MENU`** keys playing authentic dual-tone DTMF keypad tones.
- **Three Game Modes**:
  - **1V1 Local Duel**: Pass-and-play two-player mode.
  - **VS AI (CPU)**: Single-player against the 3310 CPU with **Easy**, **Medium**, and **Hard (Minimax)** difficulty levels, X/O side selection, and retro CPU quips.
  - **Online 1V1 (Invite Link / Room Code)**: Peer-to-peer WebRTC rooms via PeerJS (plus same-browser BroadcastChannel sync) with shareable `?room=` links and in-game quick reactions (`GG!`, `NICE!`, `OOF!`, `REMATCH!`).
- **Classic & Infinite 3-Mark Rules**: In **∞ 3-Mark** mode, each player can hold at most 3 marks on the board — placing a 4th vanishes the oldest mark (`NEXT OUT`), eliminating draws.
- **Blitz 5-Second Turn Timer**: Optional 5-second shot clock with warning ticks and automatic fallback moves on timeout.
- **Tournament Cups, 3-Letter Arcade Initials & Session Badges**: Play **BO3** (first to 2) or **BO5** (first to 3) championship cups with live progress pips, customize 3-letter arcade tags (`P1` / `P2`) synced across scoreboard, Online 1V1, and PNG cards, and unlock 6 session badges (`FIRST BLOOD`, `STREAK X3`, `BOSS SLAYER`, `3-MARK PRO`, `BLITZ ACE`, `CUP CHAMP`).
- **Shareable Result / Streak Card**: Generates a downloadable 640×360 pixel-art PNG snapshot of your board, score, and streak in the active LCD palette.
- **Browser Back Button & Keyboard Support**: Native `history.pushState`/`popstate` navigation so browser Back returns from modals or the game arena to the landing page instead of leaving the site, plus `1–9`, Arrow keys + `Enter`, `R` (new round), and `M` (menu).
- **Instant Replay, Fair Alternating Starters & Match Log**: Rewatch any finished round move-by-move with `▶ REPLAY`, alternate opening turns (`X` / `O`) across rounds, and inspect every round in the in-session `LOG` modal.

ENJOY..
- **3-Mode 8-Bit Web Audio SFX**: Cycle `SFX: 3310` (Nokia square wave), `SFX: CHIPS` (dual-oscillator chiptune), and `SFX: OFF` (saved along with your preferred LCD palette).
- **SEO & AdSense Ready**: Includes Open Graph & Twitter card meta tags, `og-preview.png`, `favicon.svg`, `manifest.webmanifest`, `robots.txt`, `sitemap.xml`, `VideoGame` JSON-LD schema, and in-app **How To Play**, **About**, and **Privacy** modals.

## Running Locally & Deploying
Open `index.html` via any static HTTP server (or enable **GitHub Pages** on `main` in repository **Settings → Pages**).
