// ============================================================================
// Monopoli Nusantara — Core Game Engine (game.js)
// ============================================================================
// File ini memuat definisi papan, aturan permainan, pemrosesan aksi dari Pad HP,
// serta helper rendering papan & panel pemain untuk Dashboard Laptop.
// ============================================================================

(function (global) {
  "use strict";

  const TILES = [
    { id: 0, name: "START", type: "start", group: "START", color: "#10b981", price: 0, rent: 0, desc: "Titik awal perjalanan. Melewati Start mendapat bonus Rp 200.000." },
    { id: 1, name: "Yogyakarta", type: "property", group: "Jawa", color: "#a855f7", price: 140000, rent: 45000 },
    { id: 2, name: "Bandung", type: "property", group: "Jawa", color: "#a855f7", price: 160000, rent: 55000 },
    { id: 3, name: "Dana Umum", type: "chance", group: "EVENT", color: "#38bdf8", price: 0, rent: 0, desc: "Ambil kartu Dana Umum atau rezeki tak terduga!" },
    { id: 4, name: "Surabaya", type: "property", group: "Jawa", color: "#a855f7", price: 180000, rent: 65000 },
    { id: 5, name: "Stasiun Gambir", type: "station", group: "TRANSPORT", color: "#334155", price: 220000, rent: 85000 },
    { id: 6, name: "Medan", type: "property", group: "Sumatera", color: "#ec4899", price: 200000, rent: 75000 },
    { id: 7, name: "Palembang", type: "property", group: "Sumatera", color: "#ec4899", price: 200000, rent: 75000 },
    { id: 8, name: "PENJARA / KUNJUNGAN", type: "jail", group: "JAIL", color: "#64748b", price: 0, rent: 0, desc: "Petak kunjungan santai atau masa tahanan 1 giliran." },
    { id: 9, name: "Padang", type: "property", group: "Sumatera", color: "#ec4899", price: 220000, rent: 85000 },
    { id: 10, name: "Batam", type: "property", group: "Sumatera", color: "#ec4899", price: 240000, rent: 95000 },
    { id: 11, name: "Pajak Kota", type: "tax", group: "TAX", color: "#ef4444", price: 0, rent: 100000, desc: "Bayar pajak daerah sebesar Rp 100.000 ke kas." },
    { id: 12, name: "Makassar", type: "property", group: "Sulawesi", color: "#f97316", price: 260000, rent: 105000 },
    { id: 13, name: "Pelabuhan Bitung", type: "station", group: "TRANSPORT", color: "#334155", price: 240000, rent: 95000 },
    { id: 14, name: "Manado", type: "property", group: "Sulawesi", color: "#f97316", price: 280000, rent: 115000 },
    { id: 15, name: "PARKIR BEBAS", type: "freeparking", group: "FREE", color: "#14b8a6", price: 0, rent: 0, desc: "Zona istirahat aman. Tidak ada tagihan di petak ini." },
    { id: 16, name: "Balikpapan", type: "property", group: "Kalimantan", color: "#eab308", price: 300000, rent: 125000 },
    { id: 17, name: "Kesempatan", type: "chance", group: "EVENT", color: "#38bdf8", price: 0, rent: 0, desc: "Kartu Kesempatan: bonus uang, pajak, atau maju ke depan!" },
    { id: 18, name: "Pontianak", type: "property", group: "Kalimantan", color: "#eab308", price: 300000, rent: 125000 },
    { id: 19, name: "Banjarmasin", type: "property", group: "Kalimantan", color: "#eab308", price: 320000, rent: 135000 },
    { id: 20, name: "Bandara Ngurah Rai", type: "station", group: "TRANSPORT", color: "#334155", price: 280000, rent: 110000 },
    { id: 21, name: "Ubud", type: "property", group: "Bali & Nusa", color: "#22c55e", price: 350000, rent: 150000 },
    { id: 22, name: "MASUK PENJARA", type: "gotojail", group: "GOTOJAIL", color: "#dc2626", price: 0, rent: 0, desc: "Langsung menuju Penjara dan lewati giliran berikutnya!" },
    { id: 23, name: "Seminyak", type: "property", group: "Bali & Nusa", color: "#22c55e", price: 370000, rent: 160000 },
    { id: 24, name: "Lombok", type: "property", group: "Bali & Nusa", color: "#22c55e", price: 390000, rent: 170000 },
    { id: 25, name: "Pajak Mewah", type: "tax", group: "TAX", color: "#ef4444", price: 0, rent: 150000, desc: "Bayar pajak properti mewah sebesar Rp 150.000." },
    { id: 26, name: "Labuan Bajo", type: "property", group: "Papua & Timur", color: "#3b82f6", price: 420000, rent: 185000 },
    { id: 27, name: "Raja Ampat", type: "property", group: "Papua & Timur", color: "#3b82f6", price: 460000, rent: 210000 }
  ];

  const PLAYER_COLORS = [
    { name: "HP 1 (Merah)", hex: "#f43f5e", badge: "HP 1" },
    { name: "HP 2 (Biru)", hex: "#0ea5e9", badge: "HP 2" },
    { name: "HP 3 (Emas)", hex: "#f59e0b", badge: "HP 3" },
    { name: "HP 4 (Hijau)", hex: "#10b981", badge: "HP 4" }
  ];

  const HOUSE_COST = 100000;
  const START_BONUS = 200000;

  function nowTime() {
    return new Date().toTimeString().slice(0, 5);
  }

  function formatRupiah(num) {
    return "Rp " + Number(num || 0).toLocaleString("id-ID");
  }

  function getGridPos(tileId) {
    if (tileId >= 0 && tileId <= 8) return { row: 1, col: tileId + 1 };
    if (tileId >= 9 && tileId <= 14) return { row: tileId - 7, col: 9 };
    if (tileId >= 15 && tileId <= 22) return { row: 9, col: 9 - (tileId - 15) };
    if (tileId >= 23 && tileId <= 27) return { row: 8 - (tileId - 23), col: 1 };
    return { row: 1, col: 1 };
  }

  function getTileRent(tile, prop) {
    if (!prop) return 0;
    const base = tile.rent || 0;
    const mult = 1 + (prop.houses || 0) * 0.65;
    return Math.round((base * mult) / 5000) * 5000;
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
        money: 1500000,
        position: 0,
        inJailTurns: 0,
        bankrupt: false
      });
    }

    return {
      roomCode,
      started: Boolean(started),
      turnNumber: 1,
      currentPlayerIndex: 0,
      dice: [1, 1],
      isRolling: false,
      hasRolledThisTurn: false,
      lastCardMessage: started
        ? `Game dimulai! Giliran ${players[0].name}.`
        : "Menunggu Pad HP menekan tombol MULAI GAME.",
      ownership: {},
      players,
      logs: [
        {
          time: nowTime(),
          text: started
            ? `Game dibuka & dimulai dengan ${count} pemain. Giliran ${players[0].name}.`
            : `Lobby room ${roomCode} siap (${count} pemain).`
        }
      ]
    };
  }

  function checkElimination(state, player, onToast) {
    if (player.money < 0) {
      player.bankrupt = true;
      player.money = 0;
      Object.keys(state.ownership).forEach((k) => {
        if (state.ownership[k].ownerId === player.id) {
          delete state.ownership[k];
        }
      });
      const msg = `💥 ${player.name} bangkrut dan keluar dari permainan!`;
      addLog(state, msg);
      if (typeof onToast === "function") onToast(msg, "danger");

      const alive = state.players.filter((p) => !p.bankrupt);
      if (alive.length === 1) {
        const winMsg = `🏆 Pemenang Monopoli Nusantara: ${alive[0].name}!`;
        state.lastCardMessage = winMsg;
        addLog(state, winMsg);
        if (typeof onToast === "function") onToast(winMsg, "success");
      }
    }
  }

  function applyTileEffect(state, player, tile, onToast) {
    const prop = state.ownership[tile.id];

    if (tile.id === 0) {
      player.money += START_BONUS;
      state.lastCardMessage = `${player.name} berhenti di START! Bonus ${formatRupiah(START_BONUS)}.`;
      return;
    }

    if (tile.type === "tax") {
      player.money -= tile.rent;
      const msg = `${player.name} membayar ${tile.name} sebesar ${formatRupiah(tile.rent)}.`;
      state.lastCardMessage = msg;
      addLog(state, msg);
      checkElimination(state, player, onToast);
      return;
    }

    if (tile.type === "gotojail") {
      player.position = 8;
      player.inJailTurns = 1;
      const msg = `🚨 ${player.name} masuk Penjara!`;
      state.lastCardMessage = msg;
      addLog(state, msg);
      return;
    }

    if (tile.type === "chance") {
      const cards = [
        { text: "Bonus usaha nusantara! +Rp 150.000", delta: 150000 },
        { text: "Biaya retribusi daerah! -Rp 80.000", delta: -80000 },
        { text: "Hadiah festival kota! +Rp 120.000", delta: 120000 },
        { text: "Pajak administrasi! -Rp 70.000", delta: -70000 }
      ];
      const picked = cards[Math.floor(Math.random() * cards.length)];
      player.money += picked.delta;
      state.lastCardMessage = `${tile.name}: ${picked.text}`;
      addLog(state, `${player.name} (${tile.name}): ${picked.text}`);
      checkElimination(state, player, onToast);
      return;
    }

    if ((tile.type === "property" || tile.type === "station") && prop && prop.ownerId !== player.id) {
      const owner = state.players[prop.ownerId];
      if (owner && !owner.bankrupt) {
        const rent = getTileRent(tile, prop);
        player.money -= rent;
        owner.money += rent;
        const msg = `${player.name} membayar sewa ${formatRupiah(rent)} di ${tile.name} ke ${owner.name}.`;
        state.lastCardMessage = msg;
        addLog(state, msg);
        checkElimination(state, player, onToast);
      }
      return;
    }

    state.lastCardMessage = `${player.name} tiba di ${tile.name}.`;
  }

  // Memproses aksi permainan yang dikirim dari Pad HP
  // Mengembalikan { changed: boolean, asyncRolling: boolean, toast: object|null, selectedTileId: number|null }
  function handlePadGameAction(state, action, hooks = {}) {
    const { onRender, onSync, onToast } = hooks;
    if (!state || !state.started || !action) {
      return { changed: false, asyncRolling: false };
    }

    const player = state.players[action.slotIndex];
    if (!player || player.bankrupt) {
      return { changed: false, asyncRolling: false };
    }

    if (action.type === "ROLL_DICE") {
      if (state.currentPlayerIndex !== action.slotIndex || state.isRolling || state.hasRolledThisTurn) {
        return { changed: false, asyncRolling: false };
      }

      if (player.inJailTurns > 0) {
        player.inJailTurns -= 1;
        state.hasRolledThisTurn = true;
        const msg = `${player.name} menjalani masa tahanan (${player.inJailTurns} giliran tersisa).`;
        state.lastCardMessage = msg;
        addLog(state, msg);
        return {
          changed: true,
          asyncRolling: false,
          selectedTileId: player.position,
          toast: { message: msg, type: "warn" }
        };
      }

      state.isRolling = true;
      if (typeof onRender === "function") onRender();
      if (typeof onSync === "function") onSync();

      let step = 0;
      const timer = setInterval(() => {
        state.dice = [Math.floor(Math.random() * 6) + 1, Math.floor(Math.random() * 6) + 1];
        if (typeof onRender === "function") onRender();
        step++;

        if (step >= 7) {
          clearInterval(timer);
          const d1 = Math.floor(Math.random() * 6) + 1;
          const d2 = Math.floor(Math.random() * 6) + 1;
          state.dice = [d1, d2];
          state.isRolling = false;
          state.hasRolledThisTurn = true;

          const total = d1 + d2;
          const oldPos = player.position;
          const newPos = (oldPos + total) % TILES.length;
          const passedStart = oldPos + total >= TILES.length;

          player.position = newPos;

          let logText = `${player.name} melempar ${d1}+${d2} (${total}) ke ${TILES[newPos].name}.`;
          if (passedStart && newPos !== 0) {
            player.money += START_BONUS;
            logText += ` Bonus lewat START +${formatRupiah(START_BONUS)}!`;
          }
          addLog(state, logText);
          applyTileEffect(state, player, TILES[newPos], onToast);

          if (typeof onRender === "function") onRender();
          if (typeof onSync === "function") {
            onSync({ message: state.lastCardMessage, type: "info" });
          }
        }
      }, 65);

      return { changed: false, asyncRolling: true, selectedTileId: player.position };
    }

    if (action.type === "BUY_TILE") {
      if (state.currentPlayerIndex !== action.slotIndex) {
        return { changed: false, asyncRolling: false };
      }
      const tile = TILES[player.position];
      if (!tile || (tile.type !== "property" && tile.type !== "station")) {
        return { changed: false, asyncRolling: false };
      }
      if (state.ownership[tile.id] || player.money < tile.price) {
        return { changed: false, asyncRolling: false };
      }

      player.money -= tile.price;
      state.ownership[tile.id] = { ownerId: player.id, houses: 0 };
      const msg = `${player.name} membeli ${tile.name} seharga ${formatRupiah(tile.price)}.`;
      state.lastCardMessage = msg;
      addLog(state, msg);
      return {
        changed: true,
        asyncRolling: false,
        selectedTileId: tile.id,
        toast: { message: msg, type: "success" }
      };
    }

    if (action.type === "BUILD_HOUSE") {
      const tId = Number(action.tileId);
      const tile = TILES[tId];
      const prop = state.ownership[tId];
      if (!tile || !prop || prop.ownerId !== player.id || tile.type !== "property") {
        return { changed: false, asyncRolling: false };
      }
      if (prop.houses >= 4 || player.money < HOUSE_COST) {
        return { changed: false, asyncRolling: false };
      }

      player.money -= HOUSE_COST;
      prop.houses += 1;
      const msg = `${player.name} membangun rumah #${prop.houses} di ${tile.name}.`;
      state.lastCardMessage = msg;
      addLog(state, msg);
      return {
        changed: true,
        asyncRolling: false,
        selectedTileId: tId,
        toast: { message: msg, type: "success" }
      };
    }

    if (action.type === "END_TURN") {
      if (state.currentPlayerIndex !== action.slotIndex || state.isRolling) {
        return { changed: false, asyncRolling: false };
      }
      const active = state.players.filter((p) => !p.bankrupt);
      if (active.length <= 1) {
        return { changed: false, asyncRolling: false };
      }

      let next = (state.currentPlayerIndex + 1) % state.players.length;
      let guard = 0;
      while (state.players[next].bankrupt && guard < state.players.length) {
        next = (next + 1) % state.players.length;
        guard++;
      }
      if (next <= state.currentPlayerIndex) state.turnNumber += 1;
      state.currentPlayerIndex = next;
      state.hasRolledThisTurn = false;

      const msg = `Giliran sekarang milik ${state.players[next].name}.`;
      state.lastCardMessage = msg;
      addLog(state, msg);
      return {
        changed: true,
        asyncRolling: false,
        selectedTileId: state.players[next].position,
        toast: { message: msg, type: "info" }
      };
    }

    return { changed: false, asyncRolling: false };
  }

  function renderBoardToGrid(grid, state, selectedTileId, onSelectTile) {
    if (!grid || !state) return;
    grid.innerHTML = "";

    state.players.forEach(() => {});
    TILES.forEach((tile) => {
      const pos = getGridPos(tile.id);
      const prop = state.ownership[tile.id];
      const owner = prop ? state.players[prop.ownerId] : null;

      const cell = document.createElement("div");
      cell.className = `tile-cell ${tile.id === selectedTileId ? "selected" : ""}`;
      cell.style.gridRow = pos.row;
      cell.style.gridColumn = pos.col;
      cell.onclick = () => {
        if (typeof onSelectTile === "function") onSelectTile(tile.id);
      };

      const bar = document.createElement("div");
      bar.style.backgroundColor = tile.color;
      bar.className = "h-2.5 w-full flex items-center justify-center gap-0.5";
      if (prop && prop.houses > 0) {
        for (let h = 0; h < prop.houses; h++) {
          const dot = document.createElement("span");
          dot.className = "w-1.5 h-1.5 rounded-full bg-white";
          bar.appendChild(dot);
        }
      }
      cell.appendChild(bar);

      const body = document.createElement("div");
      body.className = "px-1 flex-1 flex flex-col items-center justify-center text-center leading-tight";
      body.innerHTML = `
        <span class="text-[9px] sm:text-[10px] font-bold text-slate-800 line-clamp-2">${tile.name}</span>
        ${tile.price > 0 ? `<span class="text-[8px] sm:text-[9px] font-semibold text-slate-500 mt-0.5">${Math.round(tile.price / 1000)}k</span>` : ""}
      `;
      cell.appendChild(body);

      const foot = document.createElement("div");
      foot.className = "h-1.5 w-full";
      foot.style.backgroundColor = owner ? owner.colorHex : "transparent";
      cell.appendChild(foot);

      if (state.started) {
        const tokens = state.players.filter((p) => !p.bankrupt && p.position === tile.id);
        if (tokens.length > 0) {
          const wrap = document.createElement("div");
          wrap.className = "absolute inset-0 pointer-events-none flex flex-wrap items-center justify-center gap-0.5 p-0.5";
          tokens.forEach((p) => {
            const t = document.createElement("span");
            t.className = "w-4 h-4 sm:w-5 sm:h-5 rounded-full border-2 border-white shadow flex items-center justify-center text-[8px] sm:text-[9px] font-black text-white";
            t.style.backgroundColor = p.colorHex;
            t.textContent = p.id + 1;
            wrap.appendChild(t);
          });
          cell.appendChild(wrap);
        }
      }

      grid.appendChild(cell);
    });

    const cur = state.players[state.currentPlayerIndex];
    const [d1, d2] = state.dice;
    const anim = state.isRolling ? "dice-anim" : "";

    const center = document.createElement("div");
    center.className = "board-center rounded-2xl text-slate-900";
    center.innerHTML = `
      <div class="flex items-center justify-between text-[11px] font-bold text-slate-600">
        <span>RONDE #${state.turnNumber}</span>
        <span class="px-2 py-0.5 rounded-full bg-slate-900 text-white text-[10px]">
          ${state.started ? `GILIRAN: ${cur ? cur.name.toUpperCase() : "-"}` : "STANDBY LOBBY"}
        </span>
      </div>

      <div class="my-auto flex flex-col items-center justify-center text-center px-2">
        <div class="text-xs sm:text-sm font-black uppercase tracking-widest text-emerald-800 mb-2">
          Monopoli Nusantara
        </div>
        <div class="flex items-center gap-3">
          <div class="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-white border-2 border-slate-800 shadow-lg flex items-center justify-center text-2xl sm:text-3xl font-black text-slate-900 ${anim}">${d1}</div>
          <div class="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-white border-2 border-slate-800 shadow-lg flex items-center justify-center text-2xl sm:text-3xl font-black text-slate-900 ${anim}">${d2}</div>
        </div>
        <p class="mt-2.5 text-xs font-semibold text-slate-700 bg-white/85 border border-slate-200 rounded-xl px-3 py-1.5 max-w-xs line-clamp-2">
          ${state.lastCardMessage}
        </p>
      </div>

      <div class="text-center text-[10px] font-semibold text-slate-500">
        ${state.started ? "Kontrol aktif dari Pad HP pemain (1–4)" : "Hubungkan Pad HP lalu tekan MULAI GAME dari Pad"}
      </div>
    `;
    grid.appendChild(center);
  }

  global.MonopolyGame = {
    TILES,
    PLAYER_COLORS,
    HOUSE_COST,
    START_BONUS,
    formatRupiah,
    getTileRent,
    addLog,
    createGameState,
    handlePadGameAction,
    renderBoardToGrid
  };
})(window);
