
// ============================================================================
// Monopoli Nusantara — Core Game Engine (game.js)
// ============================================================================
// File ini memuat definisi papan, aturan permainan, pemrosesan aksi dari Pad HP,
// serta helper rendering papan & panel pemain untuk Dashboard Laptop.
// ============================================================================

(function (global) {
  "use strict";

  const TILES = [
    { id: 0, name: "START", badgeIcon: "🚩", motif: "Parang", type: "start", group: "START", color: "#10b981", price: 0, rent: 0, desc: "Titik awal perjalanan. Melewati Start mendapat bonus Rp 200.000." },
    { id: 1, name: "Yogyakarta", badgeIcon: "🏛️", motif: "Kawung", type: "property", group: "Jawa", color: "#a855f7", price: 140000, rent: 45000 },
    { id: 2, name: "Bandung", badgeIcon: "🌋", motif: "Mega Mendung", type: "property", group: "Jawa", color: "#a855f7", price: 160000, rent: 55000 },
    { id: 3, name: "Dana Umum", badgeIcon: "📣", motif: "Gotong Royong", type: "chance", group: "EVENT", color: "#38bdf8", price: 0, rent: 0, desc: "Ambil kartu Dana Umum absurd khas Indonesia!" },
    { id: 4, name: "Surabaya", badgeIcon: "🦈", motif: "Suroboyo", type: "property", group: "Jawa", color: "#a855f7", price: 180000, rent: 65000 },
    { id: 5, name: "Stasiun Gambir", badgeIcon: "🚆", motif: "Rel Kota", type: "station", group: "TRANSPORT", color: "#334155", price: 220000, rent: 85000 },
    { id: 6, name: "Medan", badgeIcon: "🕌", motif: "Ulos", type: "property", group: "Sumatera", color: "#ec4899", price: 200000, rent: 75000 },
    { id: 7, name: "Palembang", badgeIcon: "🌉", motif: "Songket", type: "property", group: "Sumatera", color: "#ec4899", price: 200000, rent: 75000 },
    { id: 8, name: "PENJARA / KUNJUNGAN", badgeIcon: "⛓️", motif: "Jeruji", type: "jail", group: "JAIL", color: "#64748b", price: 0, rent: 0, desc: "Petak kunjungan santai atau masa tahanan 1 giliran." },
    { id: 9, name: "Padang", badgeIcon: "🍜", motif: "Minang", type: "property", group: "Sumatera", color: "#ec4899", price: 220000, rent: 85000 },
    { id: 10, name: "Batam", badgeIcon: "⚓", motif: "Melayu", type: "property", group: "Sumatera", color: "#ec4899", price: 240000, rent: 95000 },
    { id: 11, name: "Pajak Kota", badgeIcon: "🧾", motif: "Kas Negara", type: "tax", group: "TAX", color: "#ef4444", price: 0, rent: 100000, desc: "Bayar pajak daerah sebesar Rp 100.000 ke kas." },
    { id: 12, name: "Makassar", badgeIcon: "⛵", motif: "Phinisi", type: "property", group: "Sulawesi", color: "#f97316", price: 260000, rent: 105000 },
    { id: 13, name: "Pelabuhan Bitung", badgeIcon: "🚢", motif: "Samudra", type: "station", group: "TRANSPORT", color: "#334155", price: 240000, rent: 95000 },
    { id: 14, name: "Manado", badgeIcon: "🪸", motif: "Bunaken", type: "property", group: "Sulawesi", color: "#f97316", price: 280000, rent: 115000 },
    { id: 15, name: "PARKIR BEBAS", badgeIcon: "☕", motif: "Warkop", type: "freeparking", group: "FREE", color: "#14b8a6", price: 0, rent: 0, desc: "Zona istirahat aman. Tidak ada tagihan di petak ini." },
    { id: 16, name: "Balikpapan", badgeIcon: "🛢️", motif: "Dayak", type: "property", group: "Kalimantan", color: "#eab308", price: 300000, rent: 125000 },
    { id: 17, name: "Kesempatan", badgeIcon: "🎲", motif: "Plot Twist", type: "chance", group: "EVENT", color: "#38bdf8", price: 0, rent: 0, desc: "Kartu Kesempatan absurd: plot twist warga lokal!" },
    { id: 18, name: "Pontianak", badgeIcon: "🧭", motif: "Khatulistiwa", type: "property", group: "Kalimantan", color: "#eab308", price: 300000, rent: 125000 },
    { id: 19, name: "Banjarmasin", badgeIcon: "🛶", motif: "Sasirangan", type: "property", group: "Kalimantan", color: "#eab308", price: 320000, rent: 135000 },
    { id: 20, name: "Bandara Ngurah Rai", badgeIcon: "✈️", motif: "Gapura", type: "station", group: "TRANSPORT", color: "#334155", price: 280000, rent: 110000 },
    { id: 21, name: "Ubud", badgeIcon: "🌾", motif: "Subak", type: "property", group: "Bali & Nusa", color: "#22c55e", price: 350000, rent: 150000 },
    { id: 22, name: "MASUK PENJARA", badgeIcon: "🚨", motif: "Tilang", type: "gotojail", group: "GOTOJAIL", color: "#dc2626", price: 0, rent: 0, desc: "Langsung menuju Penjara dan lewati giliran berikutnya!" },
    { id: 23, name: "Seminyak", badgeIcon: "🌅", motif: "Poleng", type: "property", group: "Bali & Nusa", color: "#22c55e", price: 370000, rent: 160000 },
    { id: 24, name: "Lombok", badgeIcon: "⛰️", motif: "Tenun", type: "property", group: "Bali & Nusa", color: "#22c55e", price: 390000, rent: 170000 },
    { id: 25, name: "Pajak Mewah", badgeIcon: "💎", motif: "Cukai", type: "tax", group: "TAX", color: "#ef4444", price: 0, rent: 150000, desc: "Bayar pajak properti mewah sebesar Rp 150.000." },
    { id: 26, name: "Labuan Bajo", badgeIcon: "🦎", motif: "Komodo", type: "property", group: "Papua & Timur", color: "#3b82f6", price: 420000, rent: 185000 },
    { id: 27, name: "Raja Ampat", badgeIcon: "🏝️", motif: "Asmat", type: "property", group: "Papua & Timur", color: "#3b82f6", price: 460000, rent: 210000 },
    { id: 28, name: "Jayapura", badgeIcon: "🪶", motif: "Cenderawasih", type: "property", group: "Papua & Timur", color: "#3b82f6", price: 440000, rent: 195000 },
    { id: 29, name: "Dana Umum", badgeIcon: "📣", motif: "Gotong Royong", type: "chance", group: "EVENT", color: "#38bdf8", price: 0, rent: 0, desc: "Ambil kartu Dana Umum absurd khas Indonesia!" },
    { id: 30, name: "Sorong", badgeIcon: "🐚", motif: "Timur", type: "property", group: "Papua & Timur", color: "#3b82f6", price: 480000, rent: 225000 },
    { id: 31, name: "Pelabuhan Merak", badgeIcon: "⛴️", motif: "Selat", type: "station", group: "TRANSPORT", color: "#334155", price: 260000, rent: 105000 },
    { id: 32, name: "Bogor", badgeIcon: "🌧️", motif: "Botani", type: "property", group: "Jawa", color: "#a855f7", price: 170000, rent: 60000 },
    { id: 33, name: "Semarang", badgeIcon: "🏮", motif: "Lawang", type: "property", group: "Jawa", color: "#a855f7", price: 190000, rent: 70000 },
    { id: 34, name: "Kesempatan", badgeIcon: "🎲", motif: "Plot Twist", type: "chance", group: "EVENT", color: "#38bdf8", price: 0, rent: 0, desc: "Kartu Kesempatan absurd: plot twist warga lokal!" },
    { id: 35, name: "Solo", badgeIcon: "🎭", motif: "Sogan", type: "property", group: "Jawa", color: "#a855f7", price: 175000, rent: 62000 },
    { id: 36, name: "Pajak Daerah", badgeIcon: "🏛️", motif: "Retribusi", type: "tax", group: "TAX", color: "#ef4444", price: 0, rent: 120000, desc: "Bayar pajak daerah sebesar Rp 120.000 ke kas." },
    { id: 37, name: "Malang", badgeIcon: "🍎", motif: "Batu", type: "property", group: "Jawa", color: "#a855f7", price: 185000, rent: 68000 },
    { id: 38, name: "Bandara Juanda", badgeIcon: "🛫", motif: "Angkasa", type: "station", group: "TRANSPORT", color: "#334155", price: 270000, rent: 110000 },
    { id: 39, name: "Denpasar", badgeIcon: "🌺", motif: "Tridatu", type: "property", group: "Bali & Nusa", color: "#22c55e", price: 410000, rent: 180000 }
  ];

  const PLAYER_COLORS = [
    { name: "HP 1 (Merah)", hex: "#f43f5e", badge: "HP 1" },
    { name: "HP 2 (Biru)", hex: "#0ea5e9", badge: "HP 2" },
    { name: "HP 3 (Emas)", hex: "#f59e0b", badge: "HP 3" },
    { name: "HP 4 (Hijau)", hex: "#10b981", badge: "HP 4" }
  ];

  const HOUSE_COST = 100000;
  const HOTEL_COST = 200000; // Biaya bangun hotel setelah memiliki 4 rumah
  const START_BONUS = 200000; // Aturan #1: Setiap memutari START dapat 200k
  const HOP_DELAY_MS = 500; // Aturan #2: Kecepatan loncat 0.5 detik
  const ASSET_SELL_RATE = 0.8; // Aturan #5: Jual aset ke bank 80% dari (tanah + rumah + hotel)
  // Aturan #3: Kartu Kesempatan & Dana Umum absurd kehidupan Indonesia
  const CHANCE_DECK = [
    {
      id: "c1",
      title: "KARTU KESEMPATAN",
      badge: "KESEMPATAN",
      accent: "#38bdf8",
      text: "Warkop langganan viral karena masnya hafal semua mantan! Terima endorse Rp 150.000.",
      delta: 150000,
      moveTo: null
    },
    {
      id: "c2",
      title: "KARTU KESEMPATAN",
      badge: "KESEMPATAN",
      accent: "#f59e0b",
      text: "Pak Ogah mendadak buka cabang parkir di depan gang! Bayar Rp 85.000.",
      delta: -85000,
      moveTo: null
    },
    {
      id: "c3",
      title: "KARTU KESEMPATAN",
      badge: "KESEMPATAN",
      accent: "#10b981",
      text: "Google Maps nyuruh belok ke sawah, malah tembus Stasiun Gambir! Jika lewat START: +Rp 200.000.",
      delta: 0,
      moveTo: 5
    },
    {
      id: "c4",
      title: "KARTU KESEMPATAN",
      badge: "KESEMPATAN",
      accent: "#ef4444",
      text: "Ketahuan nyalain sein kiri tapi belok kanan sambil makan bakso! Masuk Penjara.",
      delta: 0,
      moveTo: 8,
      sendToJail: true
    },
    {
      id: "c5",
      title: "KARTU KESEMPATAN",
      badge: "KESEMPATAN",
      accent: "#a855f7",
      text: "Menang lomba panjat pinang pakai sandal jepit swallow di Raja Ampat! Jika lewat START: +Rp 200.000.",
      delta: 0,
      moveTo: 27
    },
    {
      id: "c6",
      title: "KARTU KESEMPATAN",
      badge: "KESEMPATAN",
      accent: "#3b82f6",
      text: "Dapat tiket gratis gegara bule kira kamu maskot Bali! Meluncur ke Denpasar (+Rp 200.000 jika lewat START).",
      delta: 0,
      moveTo: 39
    }
  ];

  const COMMUNITY_DECK = [
    {
      id: "d1",
      title: "KARTU DANA UMUM",
      badge: "DANA UMUM",
      accent: "#10b981",
      text: "Sisa kuah kondangan dibungkus buat sekampung! Hemat kas Rp 120.000.",
      delta: 120000,
      moveTo: null
    },
    {
      id: "d2",
      title: "KARTU DANA UMUM",
      badge: "DANA UMUM",
      accent: "#f43f5e",
      text: "Patungan beli galon aqua karena dispenser RT ngambek! Bayar Rp 70.000.",
      delta: -70000,
      moveTo: null
    },
    {
      id: "d3",
      title: "KARTU DANA UMUM",
      badge: "DANA UMUM",
      accent: "#38bdf8",
      text: "Dipanggil emak buat pulang ke START sebelum magrib! Terima bonus Rp 200.000.",
      delta: START_BONUS,
      moveTo: 0
    },
    {
      id: "d4",
      title: "KARTU DANA UMUM",
      badge: "DANA UMUM",
      accent: "#eab308",
      text: "Uang kembalian permen dua biji akhirnya dibayar tunai! Terima Rp 95.000.",
      delta: 95000,
      moveTo: null
    },
    {
      id: "d5",
      title: "KARTU DANA UMUM",
      badge: "DANA UMUM",
      accent: "#38bdf8",
      text: "Grup WA keluarga tiba-tiba kirim THR salah server dan kamu kebagian! Terima Rp 140.000.",
      delta: 140000,
      moveTo: null
    }
  ];

  function nowTime() {
    return new Date().toTimeString().slice(0, 5);
  }

  function formatRupiah(num) {
    return "Rp " + Number(num || 0).toLocaleString("id-ID");
  }

  // Peta 40 petak mengelilingi grid 11x11 klasik (4 sudut + 9 petak per sisi)
  function getGridPos(tileId) {
    if (tileId >= 0 && tileId <= 10) return { row: 1, col: tileId + 1 };
    if (tileId >= 11 && tileId <= 19) return { row: tileId - 9, col: 11 };
    if (tileId >= 20 && tileId <= 30) return { row: 11, col: 11 - (tileId - 20) };
    if (tileId >= 31 && tileId <= 39) return { row: 10 - (tileId - 31), col: 1 };
    return { row: 1, col: 1 };
  }

  function getTileRent(tile, prop) {
    if (!prop) return 0;
    const base = tile.rent || 0;
    if (prop.hotel) {
      return Math.round((base * 4.5) / 5000) * 5000;
    }
    const mult = 1 + (prop.houses || 0) * 0.65;
    return Math.round((base * mult) / 5000) * 5000;
  }

  // Menghitung nilai jual aset ke bank (80% dari harga tanah + total biaya rumah + hotel)
  function getAssetBankBuybackValue(tile, prop) {
    if (!tile || !prop) return 0;
    const landCost = Number(tile.price || 0);
    const houseCost = Number(prop.houses || 0) * HOUSE_COST;
    const hotelCost = prop.hotel ? HOTEL_COST : 0;
    return Math.round((landCost + houseCost + hotelCost) * ASSET_SELL_RATE);
  }

  function formatBuildingLabel(prop) {
    if (!prop) return "0 Rumah";
    if (prop.hotel) return "1 Hotel (Max)";
    return `${prop.houses || 0} / 4 Rumah`;
  }

  // Menghitung nilai jual aset ke bank (80% dari harga tanah + total biaya rumah)
  function getAssetBankBuybackValue(tile, prop) {
    if (!tile || !prop) return 0;
    const landCost = Number(tile.price || 0);
    const houseCost = Number(prop.houses || 0) * HOUSE_COST;
    return Math.round((landCost + houseCost) * ASSET_SELL_RATE);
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
        bankrupt: false,
        lapsCompleted: 0,
        boughtInLap: -1, // Beli tanah maksimal 1x per putaran
        builtInLap: -1   // Bangun rumah/hotel maksimal 1x per putaran
      });
    }

    return {
      roomCode,
      started: Boolean(started),
      turnNumber: 1,
      currentPlayerIndex: 0,
      dice: [1, 1],
      isRolling: false,
      isMoving: false,
      hoppingPlayerId: null,
      hasRolledThisTurn: false,
      lastCardMessage: started
        ? `Game dimulai! Giliran ${players[0].name}.`
        : "Menunggu Pad HP menekan tombol MULAI GAME.",
      tilePopup: null,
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
      const msg = `${player.name} berhenti tepat di START! Bonus ${formatRupiah(START_BONUS)}.`;
      state.lastCardMessage = msg;
      state.tilePopup = {
        id: Date.now() + Math.random(),
        category: "START",
        accent: "#10b981",
        title: "TITIK START",
        subtitle: player.name,
        description: `Berhenti di petak awal dan menerima bonus kas ${formatRupiah(START_BONUS)}.`,
        amountText: `+${formatRupiah(START_BONUS)}`,
        amountTone: "positive"
      };
      return;
    }

    if (tile.type === "tax") {
      player.money -= tile.rent;
      const msg = `${player.name} terkena denda/pajak ${tile.name} sebesar ${formatRupiah(tile.rent)}.`;
      state.lastCardMessage = msg;
      addLog(state, msg);
      state.tilePopup = {
        id: Date.now() + Math.random(),
        category: "DENDA / PAJAK",
        accent: "#ef4444",
        title: tile.name.toUpperCase(),
        subtitle: `Denda dibebankan kepada ${player.name}`,
        description: tile.desc || "Wajib menyetorkan pajak/denda ke kas permainan.",
        amountText: `-${formatRupiah(tile.rent)}`,
        amountTone: "negative"
      };
      checkElimination(state, player, onToast);
      return;
    }

    if (tile.type === "gotojail") {
      player.position = 8;
      player.inJailTurns = 1;
      const msg = `🚨 ${player.name} masuk Penjara!`;
      state.lastCardMessage = msg;
      addLog(state, msg);
      state.tilePopup = {
        id: Date.now() + Math.random(),
        category: "PENJARA",
        accent: "#dc2626",
        title: "MASUK PENJARA",
        subtitle: player.name,
        description: "Langsung dipindahkan ke Penjara dan melewati 1 giliran berikutnya.",
        amountText: "TAHANAN 1 GILIRAN",
        amountTone: "negative"
      };
      return;
    }

    if (tile.type === "jail" || tile.type === "freeparking") {
      const msg = `${player.name} berada di ${tile.name}.`;
      state.lastCardMessage = msg;
      state.tilePopup = {
        id: Date.now() + Math.random(),
        category: tile.type === "jail" ? "KUNJUNGAN" : "PARKIR BEBAS",
        accent: tile.color,
        title: tile.name.toUpperCase(),
        subtitle: player.name,
        description: tile.desc || "Petak aman, tidak ada tagihan atau denda.",
        amountText: "AMAN (Rp 0)",
        amountTone: "neutral"
      };
      return;
    }

    if (tile.type === "chance") {
      const deck = tile.id === 3 ? COMMUNITY_DECK : CHANCE_DECK;
      const card = deck[Math.floor(Math.random() * deck.length)];
      let extraLog = "";

      if (typeof card.moveTo === "number") {
        const oldPos = player.position;
        if (!card.sendToJail && card.moveTo < oldPos) {
          player.lapsCompleted = (player.lapsCompleted || 0) + 1;
          player.money += START_BONUS;
          extraLog = ` (Melewati START: +${formatRupiah(START_BONUS)})`;
        }
        player.position = card.moveTo;
        if (card.sendToJail) {
          player.inJailTurns = 1;
        }
      }

      if (card.delta) {
        player.money += card.delta;
      }

      const fullText = `${card.text}${extraLog}`;
      state.lastCardMessage = `${card.badge}: ${fullText}`;
      addLog(state, `${player.name} mengambil ${card.badge}: ${fullText}`);
      state.tilePopup = {
        id: Date.now() + Math.random(),
        category: card.badge,
        accent: card.accent,
        title: card.title,
        subtitle: `Diambil oleh ${player.name}`,
        description: fullText,
        amountText: card.delta > 0
          ? `+${formatRupiah(card.delta)}`
          : card.delta < 0
          ? `-${formatRupiah(Math.abs(card.delta))}`
          : typeof card.moveTo === "number"
          ? `PINDAH KE ${TILES[card.moveTo].name.toUpperCase()}`
          : "KARTU AKSI",
        amountTone: card.delta > 0 ? "positive" : card.delta < 0 || card.sendToJail ? "negative" : "neutral"
      };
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
        state.tilePopup = {
          id: Date.now() + Math.random(),
          category: "TAGIHAN SEWA",
          accent: owner.colorHex,
          title: tile.name.toUpperCase(),
          subtitle: `Milik ${owner.name} • ${prop.houses || 0} Rumah`,
          description: `${player.name} berhenti di properti milik ${owner.name} dan wajib membayar biaya sewa.`,
          amountText: `-${formatRupiah(rent)}`,
          amountTone: "negative"
        };
        checkElimination(state, player, onToast);
      }
      return;
    }

    if ((tile.type === "property" || tile.type === "station") && prop && prop.ownerId === player.id) {
      const msg = `${player.name} tiba di properti sendiri: ${tile.name}.`;
      state.lastCardMessage = msg;
      state.tilePopup = {
        id: Date.now() + Math.random(),
        category: "KARTU TEMPAT (MILIK SENDIRI)",
        accent: tile.color,
        title: tile.name.toUpperCase(),
        subtitle: `Kawasan ${tile.group} • ${prop.houses || 0}/4 Rumah`,
        description: `Anda berada di tempat milik sendiri. Sewa saat ini ${formatRupiah(getTileRent(tile, prop))}.`,
        amountText: `SEWA ${formatRupiah(getTileRent(tile, prop))}`,
        amountTone: "positive"
      };
      return;
    }

    const currentLap = Number(player.lapsCompleted || 0);
    const alreadyBoughtThisLap = Number(player.boughtInLap ?? -1) === currentLap;
    const msg = `${player.name} tiba di ${tile.name}.`;
    state.lastCardMessage = msg;
    state.tilePopup = {
      id: Date.now() + Math.random(),
      category: tile.type === "station" ? "KARTU TRANSPORTASI" : "KARTU TEMPAT",
      accent: tile.color,
      title: tile.name.toUpperCase(),
      subtitle: alreadyBoughtThisLap
        ? `Kuota beli putaran #${currentLap + 1} sudah terpakai`
        : `Kawasan ${tile.group} • Belum Ada Pemilik`,
      description: alreadyBoughtThisLap
        ? `Anda sudah membeli tanah di putaran ini. Sewa dasar: ${formatRupiah(tile.rent)}.`
        : `Tempat tersedia untuk dibeli atau dilewati. Sewa dasar: ${formatRupiah(tile.rent)}.`,
      amountText: `HARGA ${formatRupiah(tile.price)}`,
      amountTone: "neutral"
    };
  }

  function stepPlayerHopping(state, player, remainingSteps, passedStart, onRender, onSync, onToast) {
    if (remainingSteps <= 0) {
      state.isMoving = false;
      state.hoppingPlayerId = null;

      let logText = `${player.name} tiba di ${TILES[player.position].name}.`;
      if (passedStart && player.position !== 0) {
        player.money += START_BONUS;
        logText += ` Melewati START: bonus +${formatRupiah(START_BONUS)}!`;
      }
      addLog(state, logText);
      applyTileEffect(state, player, TILES[player.position], onToast);

      if (typeof onRender === "function") onRender();
      if (typeof onSync === "function") {
        onSync({ message: state.lastCardMessage, type: "info" });
      }
      return;
    }

    const nextPos = (player.position + 1) % TILES.length;
    const crossedStartNow = nextPos === 0;
    if (crossedStartNow) {
      player.lapsCompleted = (player.lapsCompleted || 0) + 1;
    }
    player.position = nextPos;
    state.hoppingPlayerId = player.id;

    if (typeof onRender === "function") onRender();
    if (typeof onSync === "function") onSync();

    setTimeout(() => {
      stepPlayerHopping(
        state,
        player,
        remainingSteps - 1,
        passedStart || crossedStartNow,
        onRender,
        onSync,
        onToast
      );
    }, HOP_DELAY_MS);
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
      if (state.currentPlayerIndex !== action.slotIndex || state.isRolling || state.isMoving || state.hasRolledThisTurn) {
        return { changed: false, asyncRolling: false };
      }

      if (player.inJailTurns > 0) {
        player.inJailTurns -= 1;
        state.hasRolledThisTurn = true;
        const msg = `${player.name} menjalani masa tahanan (${player.inJailTurns} giliran tersisa).`;
        state.lastCardMessage = msg;
        state.tilePopup = {
          id: Date.now() + Math.random(),
          category: "STATUS PENJARA",
          accent: "#64748b",
          title: "MASIH DI PENJARA",
          subtitle: player.name,
          description: msg,
          amountText: `SISA ${player.inJailTurns} GILIRAN`,
          amountTone: "negative"
        };
        addLog(state, msg);
        return {
          changed: true,
          asyncRolling: false,
          selectedTileId: player.position,
          toast: { message: msg, type: "warn" }
        };
      }

      state.isRolling = true;
      state.tilePopup = null;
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
          state.isMoving = true;
          state.hasRolledThisTurn = true;

          const total = d1 + d2;
          addLog(state, `${player.name} melempar dadu ${d1} + ${d2} = ${total} langkah.`);
          stepPlayerHopping(state, player, total, false, onRender, onSync, onToast);
        }
      }, 65);

      return { changed: false, asyncRolling: true, selectedTileId: player.position };
    }

    if (action.type === "BUY_TILE") {
      if (state.currentPlayerIndex !== action.slotIndex || state.isMoving) {
        return { changed: false, asyncRolling: false };
      }
      const tile = TILES[player.position];
      if (!tile || (tile.type !== "property" && tile.type !== "station")) {
        return { changed: false, asyncRolling: false };
      }

      // Aturan #4: Beli tanah hanya ketika pemilik berada di tanah tersebut
      if (typeof action.tileId === "number" && Number(action.tileId) !== tile.id) {
        const msg = `Beli tanah hanya bisa dilakukan saat berada di petak ${tile.name}.`;
        return {
          changed: false,
          asyncRolling: false,
          toast: { message: msg, type: "warn" }
        };
      }

      // Aturan #4: Beli tanah cuma satu kesempatan di satu putaran
      const currentLap = Number(player.lapsCompleted || 0);
      if (Number(player.boughtInLap ?? -1) === currentLap) {
        const msg = `${player.name} sudah memakai kesempatan beli tanah di putaran #${currentLap + 1}.`;
        return {
          changed: false,
          asyncRolling: false,
          toast: { message: msg, type: "warn" }
        };
      }

      if (state.ownership[tile.id] || player.money < tile.price) {
        return { changed: false, asyncRolling: false };
      }

      player.money -= tile.price;
      player.boughtInLap = currentLap;
      state.ownership[tile.id] = { ownerId: player.id, houses: 0, hotel: false };
      const msg = `${player.name} membeli ${tile.name} seharga ${formatRupiah(tile.price)} (Putaran #${currentLap + 1}).`;
      state.lastCardMessage = msg;
      state.tilePopup = {
        id: Date.now() + Math.random(),
        category: "KESEPAKATAN PEMBELIAN",
        accent: player.colorHex,
        title: tile.name.toUpperCase(),
        subtitle: `Resmi dimiliki oleh ${player.name}`,
        description: `Kesepakatan tercapai! ${player.name} membeli tempat ini dan berhak menarik sewa.`,
        amountText: `-${formatRupiah(tile.price)}`,
        amountTone: "positive"
      };
      addLog(state, msg);
      return {
        changed: true,
        asyncRolling: false,
        selectedTileId: tile.id,
        toast: { message: msg, type: "success" }
      };
    }

    if (action.type === "BUILD_HOUSE") {
      if (state.isMoving || state.isRolling) return { changed: false, asyncRolling: false };
      const tId = Number(action.tileId);
      const tile = TILES[tId];
      const prop = state.ownership[tId];
      if (!tile || !prop || prop.ownerId !== player.id || tile.type !== "property") {
        return { changed: false, asyncRolling: false };
      }

      // Aturan: harus berada di atas tanah sendiri
      if (player.position !== tId) {
        return {
          changed: false,
          asyncRolling: false,
          toast: { message: `Bangun rumah/hotel hanya bisa di atas tanah sendiri (${tile.name}).`, type: "warn" }
        };
      }

      // Aturan: bangun rumah/hotel hanya 1x setiap 1 putaran
      const currentLap = Number(player.lapsCompleted || 0);
      if (Number(player.builtInLap ?? -1) === currentLap) {
        return {
          changed: false,
          asyncRolling: false,
          toast: { message: `Kuota bangun di putaran #${currentLap + 1} sudah terpakai.`, type: "warn" }
        };
      }

      // Jika sudah ada 4 rumah, bangun HOTEL; jika belum, bangun RUMAH
      if ((prop.houses || 0) < 4) {
        if (player.money < HOUSE_COST) return { changed: false, asyncRolling: false };
        player.money -= HOUSE_COST;
        player.builtInLap = currentLap;
        prop.houses = (prop.houses || 0) + 1;
        const msg = `${player.name} membangun rumah #${prop.houses} di ${tile.name} (Putaran #${currentLap + 1}).`;
        state.lastCardMessage = msg;
        state.tilePopup = {
          id: Date.now() + Math.random(),
          category: "PEMBANGUNAN RUMAH",
          accent: "#10b981",
          title: tile.name.toUpperCase(),
          subtitle: `${player.name} • Rumah ke-${prop.houses} dari 4`,
          description: `Sewa baru di ${tile.name} meningkat menjadi ${formatRupiah(getTileRent(tile, prop))}.`,
          amountText: `-${formatRupiah(HOUSE_COST)}`,
          amountTone: "positive"
        };
        addLog(state, msg);
        return {
          changed: true,
          asyncRolling: false,
          selectedTileId: tId,
          toast: { message: msg, type: "success" }
        };
      }

      if ((prop.houses || 0) >= 4 && !prop.hotel) {
        if (player.money < HOTEL_COST) return { changed: false, asyncRolling: false };
        player.money -= HOTEL_COST;
        player.builtInLap = currentLap;
        prop.hotel = true;
        const msg = `🏨 ${player.name} membangun HOTEL di ${tile.name} (Putaran #${currentLap + 1})!`;
        state.lastCardMessage = msg;
        state.tilePopup = {
          id: Date.now() + Math.random(),
          category: "PEMBANGUNAN HOTEL",
          accent: "#f59e0b",
          title: tile.name.toUpperCase(),
          subtitle: `${player.name} • Hotel Nusantara`,
          description: `4 rumah berhasil di-upgrade menjadi HOTEL! Sewa baru: ${formatRupiah(getTileRent(tile, prop))}.`,
          amountText: `-${formatRupiah(HOTEL_COST)}`,
          amountTone: "positive"
        };
        addLog(state, msg);
        return {
          changed: true,
          asyncRolling: false,
          selectedTileId: tId,
          toast: { message: msg, type: "success" }
        };
      }

      return { changed: false, asyncRolling: false };
    }
      if (prop.houses >= 4 || player.money < HOUSE_COST) {
        return { changed: false, asyncRolling: false };
      }

      player.money -= HOUSE_COST;
      prop.houses += 1;
      const msg = `${player.name} membangun rumah #${prop.houses} di ${tile.name}.`;
      state.lastCardMessage = msg;
      state.tilePopup = {
        id: Date.now() + Math.random(),
        category: "PEMBANGUNAN PROPERTI",
        accent: "#10b981",
        title: tile.name.toUpperCase(),
        subtitle: `${player.name} • Rumah ke-${prop.houses} dari 4`,
        description: `Sewa baru di ${tile.name} meningkat menjadi ${formatRupiah(getTileRent(tile, prop))}.`,
        amountText: `-${formatRupiah(HOUSE_COST)}`,
        amountTone: "positive"
      };
      addLog(state, msg);
      return {
        changed: true,
        asyncRolling: false,
        selectedTileId: tId,
        toast: { message: msg, type: "success" }
      };
    }

    // Aturan #5: Jual aset ke bank dengan nilai 80% dari dana tanah + rumah
    if (action.type === "SELL_ASSET") {
      if (state.isMoving || state.isRolling) return { changed: false, asyncRolling: false };
      const tId = Number(action.tileId);
      const tile = TILES[tId];
      const prop = state.ownership[tId];
      if (!tile || !prop || prop.ownerId !== player.id) {
        return { changed: false, asyncRolling: false };
      }

      const refund = getAssetBankBuybackValue(tile, prop);
      const houseCount = Number(prop.houses || 0);
      const hadHotel = Boolean(prop.hotel);
      delete state.ownership[tId];
      player.money += refund;

      const labelAset = hadHotel ? "Hotel + 4 rumah" : `${houseCount} rumah`;
      const msg = `${player.name} menjual aset ${tile.name} (${labelAset}) ke bank seharga ${formatRupiah(refund)} (80%).`;
      state.lastCardMessage = msg;
      state.tilePopup = {
        id: Date.now() + Math.random(),
        category: "JUAL ASET KE BANK (80%)",
        accent: "#f59e0b",
        title: tile.name.toUpperCase(),
        subtitle: `Dijual oleh ${player.name} • ${labelAset}`,
        description: `Bank membeli kembali tanah beserta ${labelAset} dengan nilai 80% dari total modal.`,
        amountText: `+${formatRupiah(refund)}`,
        amountTone: "positive"
      };
      addLog(state, msg);
      return {
        changed: true,
        asyncRolling: false,
        selectedTileId: tId,
        toast: { message: msg, type: "warn" }
      };
    }

    if (action.type === "END_TURN") {
      if (state.currentPlayerIndex !== action.slotIndex || state.isRolling || state.isMoving) {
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
      state.tilePopup = null;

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
      bar.className = "h-2.5 w-full flex items-center justify-center gap-0.5 px-0.5";
      if (prop && prop.hotel) {
        const hotelTag = document.createElement("span");
        hotelTag.className = "text-[8px] font-black text-amber-200 leading-none tracking-tight";
        hotelTag.textContent = "🏨 HOTEL";
        bar.appendChild(hotelTag);
      } else if (prop && prop.houses > 0) {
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
        <span class="text-[10px] sm:text-xs leading-none mb-0.5">${tile.badgeIcon || "🏛️"}</span>
        <span class="text-[8px] sm:text-[9px] font-extrabold text-slate-900 line-clamp-2">${tile.name}</span>
        <span class="text-[7px] text-amber-800/80 font-semibold mt-0.5 hidden xl:inline">${tile.motif || ""}</span>
        ${tile.price > 0 ? `<span class="text-[8px] font-bold text-emerald-700 mt-0.5">${Math.round(tile.price / 1000)}k</span>` : ""}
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
            const isHopping = state.isMoving && state.hoppingPlayerId === p.id;
            const t = document.createElement("span");
            t.className = `w-4 h-4 sm:w-5 sm:h-5 rounded-full border-2 border-white shadow flex items-center justify-center text-[8px] sm:text-[9px] font-black text-white ${isHopping ? "token-hop" : ""}`;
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
    HOTEL_COST,
    START_BONUS,
    HOP_DELAY_MS,
    ASSET_SELL_RATE,
    formatRupiah,
    getTileRent,
    getAssetBankBuybackValue,
    formatBuildingLabel,
    addLog,
    createGameState,
    handlePadGameAction,
    renderBoardToGrid
  };
})(window);
