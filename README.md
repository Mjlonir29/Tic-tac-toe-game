# Tic-Tac-Toe 3310 Edition

A retro Nokia 3310 dot-matrix LCD inspired Tic-Tac-Toe web game built with vanilla HTML, CSS, and JavaScript.

## Features
- **Nokia 3310 Pixel LCD Aesthetic**: Dot-matrix pixel grid, chunky pixel typography, reactive pixel mascot, streak-driven battery meter, giant pixel-block skyline landing page, and a 4-way palette cycler (**Lime**, **Night**, **Amber**, **Mono**).
- **Two Game Modes & Two Rule Sets**:
  - **1V1 Local Duel**: Pass-and-play two-player mode.
  - **VS AI (CPU)**: Single-player against the 3310 CPU with **Easy**, **Medium**, and **Hard (Minimax)** difficulty levels, plus X/O side selection.
  - **Classic vs. Infinite 3-Mark Rule**: In **∞ 3-Mark** mode, each player can hold at most 3 marks on the board — placing a 4th vanishes the oldest mark (highlighted with a blinking `NEXT OUT` indicator), eliminating draws!
- **Blitz 5-Second Turn Timer**: Optional 5-second countdown bar with warning ticks and automatic fallback moves on timeout.
- **8-Bit Web Audio Sound Effects**: Synthesized retro square/triangle/sawtooth chiptunes for startup, clicks, moves, mark vanish, blitz ticks, timeouts, victory fanfare, loss, and draws (with mute toggle).
- **Session Scoreboard**: Tracks wins, draws, streaks, and total rounds in memory across rounds and menu navigation until the page is refreshed.

## Running Locally
Open `index.html` directly in any modern browser or serve the folder with any static HTTP server.
