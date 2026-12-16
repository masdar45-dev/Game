const http = require("http");
const fs = require("fs");
const path = require("path");
const { WebSocketServer } = require("ws");

const PORT = process.env.PORT || 8080;

const DASHBOARD_HTML = fs.readFileSync(path.join(__dirname, "dashboard.html"), "utf8");
const PAD_HTML = fs.readFileSync(path.join(__dirname, "pad.html"), "utf8");
const GAME_JS = fs.readFileSync(path.join(__dirname, "game.js"), "utf8");

const COLORS = ["#38bdf8", "#4ade80", "#facc15", "#f472b6"];
const rooms = new Map();

function generateRoomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 4; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

function createRoom(code) {
  const room = {
    code,
    dashboards: new Set(),
    players: new Map()
  };
  rooms.set(code, room);
  return room;
}

function getPublicPlayers(room) {
  return Array.from(room.players.values())
    .sort((a, b) => a.slot - b.slot)
    .map((p) => ({
      id: p.id,
      slot: p.slot,
      name: p.name,
      color: p.color
    }));
}

function broadcastToDashboards(room, payload) {
  const raw = JSON.stringify(payload);
  for (const ws of room.dashboards) {
    if (ws.readyState === 1) {
      ws.send(raw);
    }
  }
}

function nextFreeSlot(room) {
  const used = new Set(Array.from(room.players.values()).map((p) => p.slot));
  for (let s = 1; s <= 4; s++) {
    if (!used.has(s)) return s;
  }
  return null;
}

const server = http.createServer((req, res) => {
  const reqUrl = new URL(req.url, `http://${req.headers.host || "localhost"}`);

  if (reqUrl.pathname === "/health") {
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ ok: true, rooms: rooms.size }));
    return;
  }

  if (reqUrl.pathname === "/pad") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(PAD_HTML);
    return;
  }

  if (reqUrl.pathname === "/game.js") {
    res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8" });
    res.end(GAME_JS);
    return;
  }

  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  res.end(DASHBOARD_HTML);
});

const wss = new WebSocketServer({ server });

wss.on("connection", (ws, req) => {
  const reqUrl = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  const role = reqUrl.searchParams.get("role");

  if (role === "dashboard") {
    let code = (reqUrl.searchParams.get("room") || "").trim().toUpperCase();
    let room = code && rooms.get(code);
    if (!room) {
      code = generateRoomCode();
      room = createRoom(code);
    }

    room.dashboards.add(ws);
    ws.send(
      JSON.stringify({
        type: "room_init",
        roomCode: room.code,
        players: getPublicPlayers(room)
      })
    );

    ws.on("close", () => {
      room.dashboards.delete(ws);
      if (room.dashboards.size === 0 && room.players.size === 0) {
        rooms.delete(room.code);
      }
    });
    return;
  }

  if (role === "pad") {
    const code = (reqUrl.searchParams.get("room") || "").trim().toUpperCase();
    const rawName = (reqUrl.searchParams.get("name") || "").trim();
    const room = rooms.get(code);

    if (!room) {
      ws.send(JSON.stringify({ type: "error", message: `Room ${code || "-"} tidak ditemukan.` }));
      ws.close(4004, "Room not found");
      return;
    }

    const slot = nextFreeSlot(room);
    if (!slot) {
      ws.send(JSON.stringify({ type: "error", message: "Room sudah penuh (maks. 4 pemain)." }));
      ws.close(4003, "Room full");
      return;
    }

    const player = {
      id: `P${slot}`,
      slot,
      name: rawName || `Player ${slot}`,
      color: COLORS[slot - 1],
      ws
    };

    room.players.set(player.id, player);

    ws.send(
      JSON.stringify({
        type: "welcome",
        roomCode: room.code,
        player: {
          id: player.id,
          slot: player.slot,
          name: player.name,
          color: player.color
        }
      })
    );

    broadcastToDashboards(room, {
      type: "players",
      players: getPublicPlayers(room)
    });

    ws.on("message", (data) => {
      try {
        const msg = JSON.parse(String(data));
        if (msg.type === "input" && msg.button && (msg.state === "down" || msg.state === "up")) {
          broadcastToDashboards(room, {
            type: "input",
            playerId: player.id,
            slot: player.slot,
            name: player.name,
            color: player.color,
            button: String(msg.button).toUpperCase(),
            state: msg.state
          });
        }
      } catch (_) {}
    });

    ws.on("close", () => {
      room.players.delete(player.id);
      broadcastToDashboards(room, {
        type: "players",
        players: getPublicPlayers(room)
      });
      if (room.dashboards.size === 0 && room.players.size === 0) {
        rooms.delete(room.code);
      }
    });
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Stickman Arcade Server running on port ${PORT}`);
});
