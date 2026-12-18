// ============================================================================
// Monopoli Nusantara — Railway WebSocket Relay & Static File Server (server.js)
// ============================================================================

const http = require("http");
const fs = require("fs");
const path = require("path");
const { WebSocketServer } = require("ws");

const PORT = process.env.PORT || 8080;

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

function createLobbyState(roomCode) {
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
    started: false,
    turnNumber: 1,
    currentPlayerIndex: 0,
    dice: [1, 1],
    isRolling: false,
    hasRolledThisTurn: false,
    lastCardMessage: `Room ${roomCode} aktif. Hubungkan Pad HP lalu tekan MULAI GAME.`,
    ownership: {},
    players,
    logs: [{ time: new Date().toTimeString().slice(0, 5), text: `Room ${roomCode} dibuat. Menunggu Pad terhubung & Mulai Game.` }]
  };
}

function getOrCreateRoom(roomCode) {
  const code = String(roomCode || "NUSA88").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10) || "NUSA88";
  if (!rooms.has(code)) {
    rooms.set(code, {
      clients: new Set(),
      connectedSlots: new Set(),
      lastState: createLobbyState(code)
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

const server = http.createServer((req, res) => {
  const reqUrl = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  let pathname = reqUrl.pathname;

  if (pathname === "/") {
    pathname = "/dashboard.html";
  } else if (pathname === "/pad") {
    pathname = "/pad.html";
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
      res.end(JSON.stringify({ status: "ok", message: "Gunakan /dashboard.html atau /pad.html" }));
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
        const oldRoom = rooms.get(ws.meta.roomCode);
        if (oldRoom) {
          oldRoom.clients.delete(ws);
          recomputeConnectedSlots(oldRoom);
        }

        const { code, room } = getOrCreateRoom(payload.roomCode);
        ws.meta.roomCode = code;
        ws.meta.role = payload.role || "client";
        ws.meta.slotIndex = typeof payload.slotIndex === "number" ? payload.slotIndex : null;
        room.clients.add(ws);
        const count = recomputeConnectedSlots(room);
        const connectedSlots = Array.from(room.connectedSlots).sort((a, b) => a - b);
        const dashCount = room.dashboardCount || 0;

        if (room.lastState && ws.readyState === 1) {
          ws.send(JSON.stringify({
            event: "STATE_SYNC",
            roomCode: code,
            state: room.lastState,
            connectedPlayersCount: count,
            connectedSlots,
            dashboardCount: dashCount,
            dashboardConnected: dashCount > 0
          }));
        }

        broadcastToRoom(code, {
          event: "JOIN_ROOM",
          roomCode: code,
          role: ws.meta.role,
          slotIndex: ws.meta.slotIndex,
          state: room.lastState
        }, ws);
        return;
      }

      const { code, room } = getOrCreateRoom(payload.roomCode || ws.meta.roomCode);
      ws.meta.roomCode = code;
      room.clients.add(ws);
      recomputeConnectedSlots(room);

      if (payload.event === "STATE_SYNC" && payload.state) {
        room.lastState = payload.state;
        broadcastToRoom(code, {
          event: "STATE_SYNC",
          roomCode: code,
          state: payload.state,
          toast: payload.toast || null
        }, ws);
        return;
      }

      if (payload.event === "GAME_ACTION" && payload.action) {
        broadcastToRoom(code, {
          event: "GAME_ACTION",
          roomCode: code,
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
      entry.clients.delete(ws);
      recomputeConnectedSlots(entry);
    }
  });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Monopoli Nusantara Server berjalan di port ${PORT}`);
});
