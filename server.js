
// ============================================================================
// Monopoli Nusantara — Railway WebSocket Relay & Static File Server (server.js)
// ============================================================================

const http = require("http");
const fs = require("fs");
const path = require("path");
const { WebSocketServer } = require("ws");

const PORT = process.env.PORT || 8080;
const VOICE_MAX_DURATION_MS = 5000;
const VOICE_LOCK_SAFETY_MS = 8500;
const SUPPORTED_GAMES = new Set(["monopoli", "ludo"]);

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon"
};

const rooms = new Map();

function normalizeGameType(gameType) {
  const key = String(gameType || "monopoli").toLowerCase().trim();
  return SUPPORTED_GAMES.has(key) ? key : "monopoli";
}

function createLobbyState(roomCode, gameType = "monopoli") {
  const activeGame = normalizeGameType(gameType);
  const colors = [
    { name: "HP 1 (Merah)", badge: "HP 1", colorHex: "#f43f5e" },
    { name: "HP 2 (Biru)", badge: "HP 2", colorHex: "#0ea5e9" },
    { name: "HP 3 (Emas)", badge: "HP 3", colorHex: "#f59e0b" },
    { name: "HP 4 (Hijau)", badge: "HP 4", colorHex: "#10b981" }
  ];

  const players = colors.map((c, idx) => ({
    id: idx,
    name: c.name,
    badge: c.badge,
    colorHex: c.colorHex,
    money: 1500000,
    position: 0,
    inJailTurns: 0,
    bankrupt: false,
    lapsCompleted: 0,
    boughtInLap: -1,
    builtInLap: -1
  }));

  return {
    roomCode,
    gameType: activeGame,
    started: false,
    turnNumber: 1,
    currentPlayerIndex: 0,
    dice: [1, 1],
    isRolling: false,
    hasRolledThisTurn: false,
    lastCardMessage: `Room ${roomCode} (${activeGame.toUpperCase()}) aktif. Hubungkan Pad HP lalu tekan MULAI GAME.`,
    ownership: {},
    players,
    logs: [{ time: new Date().toTimeString().slice(0, 5), text: `Room ${roomCode} siap untuk ${activeGame.toUpperCase()}.` }]
  };
}

function getOrCreateRoom(roomCode, gameType = "monopoli") {
  const code = String(roomCode || "NUSA88").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10) || "NUSA88";
  if (!rooms.has(code)) {
    const initialGame = normalizeGameType(gameType);
    rooms.set(code, {
      clients: new Set(),
      connectedSlots: new Set(),
      dashboardCount: 0,
      gameType: initialGame,
      lastState: createLobbyState(code, initialGame),
      voiceLock: null,
      cleanupTimer: null
    });
  }
  const room = rooms.get(code);
  if (room.cleanupTimer) {
    clearTimeout(room.cleanupTimer);
    room.cleanupTimer = null;
  }
  return { code, room };
}

function scheduleRoomCleanupIfEmpty(roomCode) {
  const entry = rooms.get(roomCode);
  if (!entry) return;
  if (entry.clients.size > 0) return;

  if (entry.cleanupTimer) clearTimeout(entry.cleanupTimer);
  entry.cleanupTimer = setTimeout(() => {
    const latest = rooms.get(roomCode);
    if (latest && latest.clients.size === 0) {
      if (latest.voiceLock && latest.voiceLock.timer) clearTimeout(latest.voiceLock.timer);
      rooms.delete(roomCode);
    }
  }, 15 * 60 * 1000);
}

function getOrCreateRoom(roomCode) {
  const code = String(roomCode || "NUSA88").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10) || "NUSA88";
  if (!rooms.has(code)) {
    rooms.set(code, {
      clients: new Set(),
      connectedSlots: new Set(),
      dashboardCount: 0,
      lastState: createLobbyState(code),
      voiceLock: null
    });
  }
  return { code, room: rooms.get(code) };
}

function recomputeConnectedSlots(room) {
  const slots = new Set();
  let dashCount = 0;
  for (const client of room.clients) {
    if (client.readyState === 1 && client.meta) {
      if (client.meta.role === "dashboard") {
        dashCount += 1;
      }
      if (client.meta.role === "pad" && typeof client.meta.slotIndex === "number") {
        slots.add(client.meta.slotIndex);
      }
    }
  }
  room.connectedSlots = slots;
  room.dashboardCount = dashCount;
  return slots.size;
}

function broadcastToRoom(roomCode, dataObj, excludeSocket = null) {
  const entry = rooms.get(roomCode);
  if (!entry) return;
  const count = recomputeConnectedSlots(entry);
  const connectedSlots = Array.from(entry.connectedSlots).sort((a, b) => a - b);
  const dashCount = entry.dashboardCount || 0;

  for (const client of entry.clients) {
    if (client !== excludeSocket && client.readyState === 1) {
      try {
        client.send(JSON.stringify({
          ...dataObj,
          connectedPlayersCount: count,
          connectedSlots,
          dashboardCount: dashCount,
          dashboardConnected: dashCount > 0
        }));
      } catch (err) {
        console.error("Gagal mengirim pesan ke client:", err.message);
      }
    }
  }
}

function clearVoiceLock(roomCode, reason = "released") {
  const entry = rooms.get(roomCode);
  if (!entry || !entry.voiceLock) return;
  if (entry.voiceLock.timer) {
    clearTimeout(entry.voiceLock.timer);
  }
  const prev = entry.voiceLock;
  entry.voiceLock = null;
  broadcastToRoom(roomCode, {
    event: "VOICE_UNLOCKED",
    roomCode,
    speakerSlot: prev.slotIndex,
    speakerName: prev.speakerName,
    reason,
    voiceLock: null
  });
}

function releaseVoiceLockIfOwner(roomCode, ws, reason = "disconnect") {
  const entry = rooms.get(roomCode);
  if (!entry || !entry.voiceLock) return;
  if (entry.voiceLock.socket === ws) {
    clearVoiceLock(roomCode, reason);
  }
}

const server = http.createServer((req, res) => {
  const reqUrl = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  let pathname = reqUrl.pathname;

  if (pathname === "/") {
    pathname = "/dashboard.html";
  } else if (pathname === "/pad") {
    pathname = "/pads/monopoli.html";
  } else if (pathname === "/pad/monopoli") {
    pathname = "/pads/monopoli.html";
  } else if (pathname === "/pad/ludo") {
    pathname = "/pads/ludo.html";
  } else if (pathname === "/dashboard") {
    pathname = "/dashboard.html";
  }

  const safePath = path.normalize(pathname).replace(/^(\.\.[\/\\])+/, "");
  const filePath = path.join(__dirname, safePath);

  fs.stat(filePath, (statErr, stats) => {
    if (!statErr && stats.isFile()) {
      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || "application/octet-stream";
      res.writeHead(200, { "Content-Type": contentType });
      fs.createReadStream(filePath).pipe(res);
    } else {
      res.writeHead(404, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ status: "ok", message: "Gunakan /dashboard.html, /pads/monopoli.html, atau /pads/ludo.html" }));
    }
  });
});

const wss = new WebSocketServer({ server });

wss.on("connection", (ws) => {
  ws.meta = {
    roomCode: "NUSA88",
    role: "unknown",
    slotIndex: null
  };

  ws.on("message", (rawMessage) => {
    try {
      const payload = JSON.parse(rawMessage.toString());
      if (!payload || !payload.event) return;

      if (payload.event === "JOIN_ROOM") {
        const oldRoomCode = ws.meta.roomCode;
        const oldRoom = rooms.get(oldRoomCode);
        if (oldRoom) {
          releaseVoiceLockIfOwner(oldRoomCode, ws, "switch_room");
          oldRoom.clients.delete(ws);
          recomputeConnectedSlots(oldRoom);
          scheduleRoomCleanupIfEmpty(oldRoomCode);
        }

        const { code, room } = getOrCreateRoom(payload.roomCode, payload.gameType);
        ws.meta.roomCode = code;
        ws.meta.role = payload.role || "client";
        ws.meta.slotIndex = typeof payload.slotIndex === "number" ? payload.slotIndex : null;
        room.clients.add(ws);
        const count = recomputeConnectedSlots(room);
        const connectedSlots = Array.from(room.connectedSlots).sort((a, b) => a - b);
        const dashCount = room.dashboardCount || 0;

        const lockInfo = room.voiceLock
          ? {
              locked: true,
              slotIndex: room.voiceLock.slotIndex,
              speakerName: room.voiceLock.speakerName,
              expiresAt: room.voiceLock.expiresAt
            }
          : null;

        if (ws.readyState === 1) {
          ws.send(JSON.stringify({
            event: "STATE_SYNC",
            roomCode: code,
            gameType: room.gameType,
            state: room.lastState,
            voiceLock: lockInfo,
            connectedPlayersCount: count,
            connectedSlots,
            dashboardCount: dashCount,
            dashboardConnected: dashCount > 0
          }));
        }

        broadcastToRoom(code, {
          event: "JOIN_ROOM",
          roomCode: code,
          gameType: room.gameType,
          role: ws.meta.role,
          slotIndex: ws.meta.slotIndex,
          state: room.lastState,
          voiceLock: lockInfo
        }, ws);
        return;
      }

      const { code, room } = getOrCreateRoom(payload.roomCode || ws.meta.roomCode, payload.gameType);
      ws.meta.roomCode = code;
      room.clients.add(ws);
      recomputeConnectedSlots(room);

      // Ganti game aktif per room dari Dashboard (memisahkan state antar game)
      if (payload.event === "SET_GAME") {
        const nextGame = normalizeGameType(payload.gameType);
        room.gameType = nextGame;
        room.lastState = payload.state || createLobbyState(code, nextGame);
        clearVoiceLock(code, "game_changed");
        broadcastToRoom(code, {
          event: "GAME_CHANGED",
          roomCode: code,
          gameType: nextGame,
          state: room.lastState,
          toast: { message: `Game room diubah ke ${nextGame.toUpperCase()}.`, type: "info" }
        });
        return;
      }

      // Floor Control: Release Mic tanpa mengirim clip (mis. batal/error)
      if (payload.event === "VOICE_RELEASE") {
        releaseVoiceLockIfOwner(code, ws, "cancelled");
        return;
      }

      // Broadcast klip suara (maksimal 5 detik) ke semua Pad & Dashboard
      if (payload.event === "VOICE_CLIP") {
        const slotIndex = typeof payload.slotIndex === "number" ? payload.slotIndex : (ws.meta.slotIndex ?? 0);
        const speakerName = String(payload.speakerName || `HP ${slotIndex + 1}`).slice(0, 24);
        const durationMs = Math.max(200, Math.min(VOICE_MAX_DURATION_MS, Number(payload.durationMs) || 3000));
        const audioData = typeof payload.audioData === "string" ? payload.audioData : "";
        const mimeType = typeof payload.mimeType === "string" ? payload.mimeType : "audio/webm";

        if (!audioData || audioData.length > 1600000) {
          releaseVoiceLockIfOwner(code, ws, "invalid_clip");
          return;
        }

        broadcastToRoom(code, {
          event: "VOICE_CLIP",
          roomCode: code,
          speakerSlot: slotIndex,
          speakerName,
          durationMs,
          mimeType,
          audioData
        }, ws);

        releaseVoiceLockIfOwner(code, ws, "clip_sent");
        return;
      }

      if (payload.event === "STATE_SYNC" && payload.state) {
        if (payload.state.gameType) {
          room.gameType = normalizeGameType(payload.state.gameType);
        }
        room.lastState = payload.state;
        broadcastToRoom(code, {
          event: "STATE_SYNC",
          roomCode: code,
          gameType: room.gameType,
          state: payload.state,
          toast: payload.toast || null
        }, ws);
        return;
      }

      if (payload.event === "GAME_ACTION" && payload.action) {
        broadcastToRoom(code, {
          event: "GAME_ACTION",
          roomCode: code,
          gameType: room.gameType,
          action: payload.action,
          state: room.lastState
        }, null);
      }
    } catch (err) {
      console.error("Error memproses pesan WS:", err.message);
    }
  });

  ws.on("close", () => {
    const entry = rooms.get(ws.meta.roomCode);
    if (entry) {
      releaseVoiceLockIfOwner(ws.meta.roomCode, ws, "disconnect");
      entry.clients.delete(ws);
      recomputeConnectedSlots(entry);
      scheduleRoomCleanupIfEmpty(ws.meta.roomCode);
    }
  });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Monopoli Nusantara Server berjalan di port ${PORT}`);
});
