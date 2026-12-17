// ============================================================================
// Monopoli Nusantara — Railway WebSocket Relay & Static File Server (server.js)
// ============================================================================
// Cara menjalankan lokal:
//   npm init -y && npm install ws
//   node server.js
//
// Di Railway:
//   Railway otomatis menyediakan process.env.PORT dan menjalankan `node server.js`.
//   - Dashboard Desktop: https://<domain-railway>.up.railway.app/dashboard.html
//   - Pad HP (1-4):     https://<domain-railway>.up.railway.app/pad.html?room=NUSA88&slot=0
// ============================================================================

const http = require("http");
const fs = require("fs");
const path = require("path");
const { WebSocketServer } = require("ws");

const PORT = process.env.PORT || 8080;

// Pemetaan file statis yang dilayani server
const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon"
};

// Penyimpanan room di memori: roomCode -> { clients: Set<WebSocket>, lastState: object | null }
const rooms = new Map();

function getOrCreateRoom(roomCode) {
  const code = String(roomCode || "NUSA88").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10) || "NUSA88";
  if (!rooms.has(code)) {
    rooms.set(code, {
      clients: new Set(),
      lastState: null
    });
  }
  return { code, room: rooms.get(code) };
}

function broadcastToRoom(roomCode, dataObj, excludeSocket = null) {
  const entry = rooms.get(roomCode);
  if (!entry) return;

  const serialized = JSON.stringify(dataObj);
  for (const client of entry.clients) {
    if (client !== excludeSocket && client.readyState === 1) {
      try {
        client.send(serialized);
      } catch (err) {
        console.error("Gagal mengirim pesan ke client:", err.message);
      }
    }
  }
}

// HTTP Server untuk melayani dashboard.html, pad.html, dan health check Railway
const server = http.createServer((req, res) => {
  const reqUrl = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  let pathname = reqUrl.pathname;

  if (pathname === "/") {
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

// WebSocket Server terikat ke HTTP Server yang sama (wajib untuk Railway)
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
        // Keluarkan dari room lama jika ada
        const oldRoom = rooms.get(ws.meta.roomCode);
        if (oldRoom) oldRoom.clients.delete(ws);

        const { code, room } = getOrCreateRoom(payload.roomCode);
        ws.meta.roomCode = code;
        ws.meta.role = payload.role || "client";
        ws.meta.slotIndex = typeof payload.slotIndex === "number" ? payload.slotIndex : null;
        room.clients.add(ws);

        // Kirim state terakhir ke client yang baru masuk
        if (room.lastState && ws.readyState === 1) {
          ws.send(JSON.stringify({
            event: "STATE_SYNC",
            roomCode: code,
            state: room.lastState
          }));
        }
        return;
      }

      const { code, room } = getOrCreateRoom(payload.roomCode || ws.meta.roomCode);
      ws.meta.roomCode = code;
      room.clients.add(ws);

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
        // Teruskan aksi dari Pad HP ke Dashboard & client lain di room yang sama
        broadcastToRoom(code, {
          event: "GAME_ACTION",
          roomCode: code,
          action: payload.action
        }, ws);
      }
    } catch (err) {
      console.error("Error memproses pesan WS:", err.message);
    }
  });

  ws.on("close", () => {
    const entry = rooms.get(ws.meta.roomCode);
    if (entry) {
      entry.clients.delete(ws);
    }
  });
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Monopoli Nusantara Server berjalan di port ${PORT}`);
});
