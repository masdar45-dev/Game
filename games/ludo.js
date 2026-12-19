
// ============================================================================
// Ludo Nusantara — Core Game Engine (games/ludo.js)
// ============================================================================
// Mendukung 2-4 pemain dengan 4 pion per pemain, jalur utama 52 petak,
// safe zones, jalur rumah (home stretch), lempar dadu 6 untuk keluar base,
// dan sinkronisasi penuh ke Dashboard & Pad HP.
// ============================================================================

(function (global) {
  "use strict";

  const PLAYER_COLORS = [
    { name: "HP 1 (Merah)", hex: "#f43f5e", badge: "HP 1", startOffset: 0, homeCol: "red" },
    { name: "HP 2 (Biru)", hex: "#0ea5e9", badge: "HP 2", startOffset: 13, homeCol: "blue" },
    { name: "HP 3 (Emas)", hex: "#f59e0b", badge: "HP 3", startOffset: 26, homeCol: "yellow" },
    { name: "HP 4 (Hijau)", hex: "#10b981", badge: "HP 4", startOffset: 39, homeCol: "green" }
  ];

  // 52 koordinat jalur searah jarum jam pada grid 15x15 (0-indexed)
  const MAIN_TRACK = [
    [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
    [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
    [0, 7], [0, 8],
    [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
    [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
    [7, 14], [8, 14],
    [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
    [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
    [14, 7], [14, 6],
    [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
    [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
    [7, 0], [6, 0]
  ];

  const SAFE_INDICES = new Set([0, 8, 13, 21, 26, 34, 39, 47]);

  const HOME_STRETCH = {
    0: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5], [7, 6]],
    1: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7], [6, 7]],
    2: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9], [7, 8]],
    3: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7], [8, 7]]
  };

  const BASE_SLOTS = {
    0: [[1, 1], [1, 4], [4, 1], [4, 4]],
    1: [[1, 10], [1, 13], [4, 10], [4, 13]],
    2: [[10, 10], [10, 13], [13, 10], [13, 13]],
    3: [[10, 1], [10, 4], [13, 1], [13, 4]]
  };

  function nowTime() {
    return new Date().toTimeString().slice(0, 5);
  }

  function addLog(state, text) {
    if (!state || !Array.isArray(state.logs)) return;
    state.logs.unshift({ time: nowTime(), text });
    if (state.logs.length > 60) state.logs.pop();
  }

  function createGameState(playerCount, names, roomCode = "NUSA88", started = false) {
    const count = Math.max(2, Math.min(4, Number(playerCount) || 2));
    const players = [];
    for (let i = 0; i < count; i++) {
      const pal = PLAYER_COLORS[i];
      players.push({
        id: i,
        name: (names && names[i]) ? names[i] : pal.name,
        badge: pal.badge,
        colorHex: pal.hex,
        startOffset: pal.startOffset,
        // progress: -1 = di base, 0..50 = jalur utama, 51..56 = home stretch, 57 = finish
        tokens: [-1, -1, -1, -1],
        finished: false
      });
    }

    return {
      roomCode,
      gameType: "ludo",
      started: Boolean(started),
      turnNumber: 1,
      currentPlayerIndex: 0,
      dice: [1, 1],
      diceValue: 1,
      isRolling: false,
      hasRolledThisTurn: false,
      winnerId: null,
      lastCardMessage: started ? `Ludo dimulai! Giliran ${players[0].name}.` : "Menunggu Pad HP menekan MULAI GAME.",
      players,
      logs: [{ time: nowTime(), text: started ? `Ludo dimulai (${count} pemain).` : `Lobby Ludo ${roomCode} siap.` }]
    };
  }

  function getTokenCoord(player, tokenIdx) {
    const progress = player.tokens[tokenIdx];
    if (progress === -1) return BASE_SLOTS[player.id][tokenIdx];
    if (progress >= 0 && progress <= 50) {
      const trackIdx = (player.startOffset + progress) % MAIN_TRACK.length;
      return MAIN_TRACK[trackIdx];
    }
    if (progress >= 51 && progress <= 56) {
      return HOME_STRETCH[player.id][progress - 51];
    }
    return [7, 7];
  }

  function canTokenMove(player, tokenIdx, diceValue) {
    const progress = player.tokens[tokenIdx];
    if (progress === 57) return false;
    if (progress === -1) return diceValue === 6;
    return progress + diceValue <= 57;
  }

  function advanceTurn(state, extraTurn = false) {
    if (extraTurn) {
      state.hasRolledThisTurn = false;
      return;
    }
    const active = state.players.filter((p) => !p.finished);
    if (active.length <= 1) return;
    let next = (state.currentPlayerIndex + 1) % state.players.length;
    let guard = 0;
    while (state.players[next].finished && guard < state.players.length) {
      next = (next + 1) % state.players.length;
      guard++;
    }
    if (next <= state.currentPlayerIndex) state.turnNumber += 1;
    state.currentPlayerIndex = next;
    state.hasRolledThisTurn = false;
  }

  function handlePadGameAction(state, action, hooks = {}) {
    const { onRender, onSync, onToast } = hooks;
    if (!state || !state.started || !action || state.winnerId !== null) {
      return { changed: false, asyncRolling: false };
    }

    const player = state.players[action.slotIndex];
    if (!player || player.finished) return { changed: false, asyncRolling: false };

    if (action.type === "ROLL_DICE") {
      if (state.currentPlayerIndex !== action.slotIndex || state.isRolling || state.hasRolledThisTurn) {
        return { changed: false, asyncRolling: false };
      }
      state.isRolling = true;
      if (typeof onRender === "function") onRender();
      if (typeof onSync === "function") onSync();

      let step = 0;
      const timer = setInterval(() => {
        const v = Math.floor(Math.random() * 6) + 1;
        state.dice = [v, v];
        state.diceValue = v;
        if (typeof onRender === "function") onRender();
        step++;
        if (step >= 7) {
          clearInterval(timer);
          const finalDice = Math.floor(Math.random() * 6) + 1;
          state.dice = [finalDice, finalDice];
          state.diceValue = finalDice;
          state.isRolling = false;
          state.hasRolledThisTurn = true;

          const movable = [0, 1, 2, 3].filter((idx) => canTokenMove(player, idx, finalDice));
          if (movable.length === 0) {
            const msg = `${player.name} dapat dadu ${finalDice} (tidak ada pion bisa jalan).`;
            state.lastCardMessage = msg;
            addLog(state, msg);
            advanceTurn(state, false);
            if (typeof onRender === "function") onRender();
            if (typeof onSync === "function") onSync({ message: msg, type: "warn" });
            if (typeof onToast === "function") onToast(msg, "warn");
          } else {
            const msg = `${player.name} dapat dadu ${finalDice}. Pilih pion untuk digerakkan!`;
            state.lastCardMessage = msg;
            addLog(state, msg);
            if (typeof onRender === "function") onRender();
            if (typeof onSync === "function") onSync({ message: msg, type: "info" });
          }
        }
      }, 65);

      return { changed: false, asyncRolling: true };
    }

    if (action.type === "MOVE_TOKEN") {
      if (state.currentPlayerIndex !== action.slotIndex || state.isRolling || !state.hasRolledThisTurn) {
        return { changed: false, asyncRolling: false };
      }
      const tokenIdx = Number(action.tokenIndex);
      const diceValue = Number(state.diceValue || 1);
      if (!Number.isInteger(tokenIdx) || tokenIdx < 0 || tokenIdx > 3) return { changed: false, asyncRolling: false };
      if (!canTokenMove(player, tokenIdx, diceValue)) {
        return { changed: false, asyncRolling: false, toast: { message: "Pion tidak bisa bergerak dengan dadu ini.", type: "warn" } };
      }

      if (player.tokens[tokenIdx] === -1 && diceValue === 6) {
        player.tokens[tokenIdx] = 0;
      } else {
        player.tokens[tokenIdx] += diceValue;
      }

      let capturedText = "";
      const newProg = player.tokens[tokenIdx];
      if (newProg >= 0 && newProg <= 50) {
        const myTrackIdx = (player.startOffset + newProg) % MAIN_TRACK.length;
        if (!SAFE_INDICES.has(myTrackIdx)) {
          state.players.forEach((other) => {
            if (other.id === player.id) return;
            other.tokens.forEach((otherProg, oIdx) => {
              if (otherProg >= 0 && otherProg <= 50) {
                const oTrackIdx = (other.startOffset + otherProg) % MAIN_TRACK.length;
                if (oTrackIdx === myTrackIdx) {
                  other.tokens[oIdx] = -1;
                  capturedText = ` • Memakan pion ${other.name}!`;
                }
              }
            });
          });
        }
      }

      if (player.tokens.every((t) => t === 57)) {
        player.finished = true;
        if (state.winnerId === null) state.winnerId = player.id;
      }

      const msg = `${player.name} menggerakkan pion #${tokenIdx + 1}${capturedText}.`;
      state.lastCardMessage = state.winnerId !== null ? `🏆 Pemenang Ludo: ${player.name}!` : msg;
      addLog(state, state.lastCardMessage);

      const grantExtraTurn = diceValue === 6 && state.winnerId === null;
      advanceTurn(state, grantExtraTurn);

      return {
        changed: true,
        asyncRolling: false,
        toast: { message: state.lastCardMessage, type: capturedText || state.winnerId !== null ? "success" : "info" }
      };
    }

    if (action.type === "END_TURN") {
      if (state.currentPlayerIndex !== action.slotIndex || state.isRolling) return { changed: false, asyncRolling: false };
      advanceTurn(state, false);
      const cur = state.players[state.currentPlayerIndex];
      const msg = `Giliran Ludo sekarang milik ${cur ? cur.name : "-"}.`;
      state.lastCardMessage = msg;
      addLog(state, msg);
      return { changed: true, asyncRolling: false, toast: { message: msg, type: "info" } };
    }

    return { changed: false, asyncRolling: false };
  }

  function renderBoardToGrid(grid, state, selectedSlot = 0, onSelectToken = null) {
    if (!grid || !state) return;
    grid.innerHTML = "";
    grid.style.display = "grid";
    grid.style.gridTemplateColumns = "repeat(15, minmax(0, 1fr))";
    grid.style.gridTemplateRows = "repeat(15, minmax(0, 1fr))";

    const cells = Array.from({ length: 15 }, () => Array.from({ length: 15 }, () => null));

    for (let r = 0; r < 15; r++) {
      for (let c = 0; c < 15; c++) {
        const el = document.createElement("div");
        el.className = "ludo-cell relative flex flex-wrap items-center justify-center border border-slate-300/70 bg-white";
        el.style.gridRow = r + 1;
        el.style.gridColumn = c + 1;

        if (r < 6 && c < 6) el.style.backgroundColor = "rgba(244, 63, 94, 0.16)";
        else if (r < 6 && c > 8) el.style.backgroundColor = "rgba(14, 165, 233, 0.16)";
        else if (r > 8 && c > 8) el.style.backgroundColor = "rgba(245, 158, 11, 0.16)";
        else if (r > 8 && c < 6) el.style.backgroundColor = "rgba(16, 185, 129, 0.16)";
        else if (r >= 6 && r <= 8 && c >= 6 && c <= 8) el.style.backgroundColor = "#fef3c7";

        grid.appendChild(el);
        cells[r][c] = el;
      }
    }

    MAIN_TRACK.forEach(([r, c], idx) => {
      if (SAFE_INDICES.has(idx)) {
        cells[r][c].style.backgroundColor = "#e2e8f0";
        cells[r][c].title = "Safe Zone";
      }
    });

    HOME_STRETCH[0].forEach(([r, c]) => { cells[r][c].style.backgroundColor = "rgba(244, 63, 94, 0.45)"; });
    HOME_STRETCH[1].forEach(([r, c]) => { cells[r][c].style.backgroundColor = "rgba(14, 165, 233, 0.45)"; });
    HOME_STRETCH[2].forEach(([r, c]) => { cells[r][c].style.backgroundColor = "rgba(245, 158, 11, 0.45)"; });
    HOME_STRETCH[3].forEach(([r, c]) => { cells[r][c].style.backgroundColor = "rgba(16, 185, 129, 0.45)"; });

    if (state.started) {
      state.players.forEach((p) => {
        p.tokens.forEach((prog, tIdx) => {
          const [r, c] = getTokenCoord(p, tIdx);
          const targetCell = cells[r] && cells[r][c];
          if (!targetCell) return;

          const isMovable = state.currentPlayerIndex === p.id && state.hasRolledThisTurn && !state.isRolling && canTokenMove(p, tIdx, state.diceValue || 1);
          const token = document.createElement("button");
          token.type = "button";
          token.className = `ludo-token rounded-full border border-white text-white font-black flex items-center justify-center shadow ${isMovable ? "ring-2 ring-amber-300 scale-110 z-20" : ""}`;
          token.style.backgroundColor = p.colorHex;
          token.textContent = `${p.id + 1}`;
          token.onclick = (ev) => {
            ev.stopPropagation();
            if (typeof onSelectToken === "function") onSelectToken(p.id, tIdx);
          };
          targetCell.appendChild(token);
        });
      });
    }
  }

  global.LudoGame = {
    PLAYER_COLORS,
    addLog,
    createGameState,
    canTokenMove,
    handlePadGameAction,
    renderBoardToGrid
  };
})(window);
