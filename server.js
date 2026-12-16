const http = require("http");
const fs = require("fs");
const path = require("path");
const { WebSocketServer } = require("ws");

const PORT = process.env.PORT || 3000;
const MAX_PLAYERS_PER_ROOM = 4;
const PLAYER_COLORS = ["#ef4444", "#3b82f6", "#22c55e", "#eab308"];

// rooms: roomCode -> { code, dashboardWs: Set<WebSocket>, players: Map<WebSocket, { id, slot, name, color }> }
const rooms = new Map();

function generateRoomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 4; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

function getOrCreateRoom(rawCode) {
  const code = String(rawCode || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 6);
  const finalCode = code || generateRoomCode();
  if (!rooms.has(finalCode)) {
    rooms.set(finalCode, {
      code: finalCode,
      dashboardWs: new Set(),
      players: new Map()
    });
  }
  return rooms.get(finalCode);
}

function getUsedSlots(room) {
  return new Set(Array.from(room.players.values()).map((p) => p.slot));
}

function pickFreeSlot(room) {
  const used = getUsedSlots(room);
  for (let i = 1; i <= MAX_PLAYERS_PER_ROOM; i++) {
    if (!used.has(i)) return i;
  }
  return null;
}

function sendToRoomDashboards(room, payload) {
  const msg = JSON.stringify(payload);
  room.dashboardWs.forEach((client) => {
    if (client.readyState === 1) {
      client.send(msg);
    }
  });
}

function broadcastRoomPlayers(room) {
  const list = Array.from(room.players.values()).sort((a, b) => a.slot - b.slot);
  sendToRoomDashboards(room, {
    type: "players",
    roomCode: room.code,
    players: list,
    maxPlayers: MAX_PLAYERS_PER_ROOM
  });
}

function cleanupRoomIfEmpty(room) {
  if (room.dashboardWs.size === 0 && room.players.size === 0) {
    rooms.delete(room.code);
  }
}

function serveHtml(res, filename) {
  const filePath = path.join(__dirname, filename);
  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Gagal memuat halaman.");
      return;
    }
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(content);
  });
}

const server = http.createServer((req, res) => {
  const parsedUrl = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  if (parsedUrl.pathname === "/health") {
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ ok: true, rooms: rooms.size }));
    return;
  }
  if (parsedUrl.pathname === "/pad") {
    serveHtml(res, "pad.html");
    return;
  }
  serveHtml(res, "dashboard.html");
});

const wss = new WebSocketServer({ server });

wss.on("connection", (ws, req) => {
  const parsedUrl = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  const role = parsedUrl.searchParams.get("role") === "pad" ? "pad" : "dashboard";
  const requestedRoom = parsedUrl.searchParams.get("room");

  if (role === "dashboard") {
    const room = getOrCreateRoom(requestedRoom);
    room.dashboardWs.add(ws);
    ws.send(
      JSON.stringify({
        type: "room_init",
        roomCode: room.code,
        maxPlayers: MAX_PLAYERS_PER_ROOM,
        players: Array.from(room.players.values()).sort((a, b) => a.slot - b.slot)
      })
    );

    ws.on("message", (raw) => {
      try {
        const data = JSON.parse(raw.toString());
        if (data.type === "clear_log") {
          sendToRoomDashboards(room, { type: "clear_log" });
        }
      } catch (_) {}
    });

    ws.on("close", () => {
      room.dashboardWs.delete(ws);
      cleanupRoomIfEmpty(room);
    });
    return;
  }

  // Peran: HP Controller ("pad")
  const cleanRoomCode = String(requestedRoom || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 6);

  if (!cleanRoomCode || !rooms.has(cleanRoomCode)) {
    ws.send(JSON.stringify({ type: "error", code: "ROOM_NOT_FOUND", message: "Kode room tidak ditemukan atau dashboard belum aktif." }));
    ws.close(4004, "Room not found");
    return;
  }

  const room = rooms.get(cleanRoomCode);
  const slot = pickFreeSlot(room);
  if (!slot) {
    ws.send(JSON.stringify({ type: "error", code: "ROOM_FULL", message: `Room penuh (maksimal ${MAX_PLAYERS_PER_ROOM} HP).` }));
    ws.close(4003, "Room full");
    return;
  }

  const customName = String(parsedUrl.searchParams.get("name") || "")
    .trim()
    .replace(/[<>]/g, "")
    .slice(0, 14);

  const player = {
    id: `P${slot}`,
    slot,
    name: customName || `Pemain ${slot}`,
    color: PLAYER_COLORS[(slot - 1) % PLAYER_COLORS.length]
  };

  room.players.set(ws, player);
  ws.send(JSON.stringify({ type: "welcome", roomCode: room.code, player }));
  broadcastRoomPlayers(room);

  ws.on("message", (raw) => {
    try {
      const data = JSON.parse(raw.toString());
      if (data.type === "input" && data.button && (data.state === "down" || data.state === "up")) {
        sendToRoomDashboards(room, {
          type: "input",
          roomCode: room.code,
          playerId: player.id,
          playerName: player.name,
          color: player.color,
          button: String(data.button).slice(0, 16),
          state: data.state
        });
      } else if (data.type === "rename" && data.name) {
        const nextName = String(data.name).trim().replace(/[<>]/g, "").slice(0, 14);
        if (nextName) {
          player.name = nextName;
          broadcastRoomPlayers(room);
        }
      }
    } catch (_) {}
  });

  ws.on("close", () => {
    room.players.delete(ws);
    broadcastRoomPlayers(room);
    cleanupRoomIfEmpty(room);
  });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Server berjalan pada port ${PORT}`);
});
