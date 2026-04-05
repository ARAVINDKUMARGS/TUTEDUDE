const express = require("express");
const http = require("http");
const cors = require("cors");
const crypto = require("crypto");
const { Server } = require("socket.io");
const { distance } = require("./utils/distance");
const { randomColor, randomName } = require("./utils/random");
const {
  initStore,
  getOrCreateProfile,
  updateProfile,
  saveRoomMessage,
  getRoomMessages
} = require("./db/store");

const PORT = process.env.PORT || 3001;
const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || "http://localhost:5173";
const PROXIMITY_RADIUS = 100;
const WORLD_WIDTH = 1200;
const WORLD_HEIGHT = 800;

const app = express();
app.use(cors({ origin: FRONTEND_ORIGIN }));

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: FRONTEND_ORIGIN,
    methods: ["GET", "POST"]
  }
});

// users: socketId -> user state
const users = new Map();
// Tracks nearby socket pairs to identify join/leave transitions.
let activeNearPairs = new Set();

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function getPairKey(a, b) {
  return [a, b].sort().join(":");
}

function getRoomIdByClient(clientA, clientB) {
  const key = getPairKey(clientA, clientB);
  return `room:${key}`;
}

function sanitizeName(name) {
  const trimmed = String(name || "").trim();
  if (!trimmed) {
    return null;
  }
  return trimmed.slice(0, 24);
}

function sanitizeColor(color) {
  const value = String(color || "").trim();
  return /^#([0-9A-Fa-f]{6})$/.test(value) ? value : null;
}

function sanitizeClientId(clientId) {
  const value = String(clientId || "").trim();
  if (!value) {
    return crypto.randomUUID();
  }
  return value.slice(0, 100);
}

function serializeUsers() {
  return Array.from(users.values()).map((user) => ({
    socketId: user.socketId,
    clientId: user.clientId,
    name: user.name,
    color: user.color,
    x: user.x,
    y: user.y,
    nearbyUsers: Array.from(user.nearby)
  }));
}

function broadcastUsers() {
  io.emit("update", {
    users: serializeUsers(),
    radius: PROXIMITY_RADIUS
  });
}

function joinPairRoom(aId, bId) {
  const aSocket = io.sockets.sockets.get(aId);
  const bSocket = io.sockets.sockets.get(bId);
  const aUser = users.get(aId);
  const bUser = users.get(bId);

  if (!aSocket || !bSocket || !aUser || !bUser) {
    return;
  }

  const roomId = getRoomIdByClient(aUser.clientId, bUser.clientId);

  aSocket.join(roomId);
  bSocket.join(roomId);

  const history = getRoomMessages(roomId, 50);

  aSocket.emit("joinRoom", {
    roomId,
    withUser: bId,
    withName: bUser.name,
    withColor: bUser.color,
    history
  });
  bSocket.emit("joinRoom", {
    roomId,
    withUser: aId,
    withName: aUser.name,
    withColor: aUser.color,
    history
  });
}

function leavePairRoom(aId, bId) {
  const aUser = users.get(aId);
  const bUser = users.get(bId);
  if (!aUser || !bUser) {
    return;
  }

  const roomId = getRoomIdByClient(aUser.clientId, bUser.clientId);

  const aSocket = io.sockets.sockets.get(aId);
  const bSocket = io.sockets.sockets.get(bId);

  aSocket?.leave(roomId);
  bSocket?.leave(roomId);

  aSocket?.emit("leaveRoom", { roomId, withUser: bId });
  bSocket?.emit("leaveRoom", { roomId, withUser: aId });
}

function buildSpatialIndex(userList, cellSize) {
  const grid = new Map();

  for (const user of userList) {
    const cellX = Math.floor(user.x / cellSize);
    const cellY = Math.floor(user.y / cellSize);
    const key = `${cellX},${cellY}`;

    if (!grid.has(key)) {
      grid.set(key, []);
    }

    grid.get(key).push(user.socketId);
  }

  return grid;
}

function recalculateProximity() {
  const userList = Array.from(users.values());
  const grid = buildSpatialIndex(userList, PROXIMITY_RADIUS);
  const nextNearPairs = new Set();

  for (const user of userList) {
    user.nearby.clear();
  }

  for (const a of userList) {
    const cellX = Math.floor(a.x / PROXIMITY_RADIUS);
    const cellY = Math.floor(a.y / PROXIMITY_RADIUS);

    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dy = -1; dy <= 1; dy += 1) {
        const key = `${cellX + dx},${cellY + dy}`;
        const candidates = grid.get(key) || [];

        for (const bId of candidates) {
          if (a.socketId >= bId) {
            continue;
          }

          const b = users.get(bId);
          if (!b) {
            continue;
          }

          if (distance(a.x, a.y, b.x, b.y) < PROXIMITY_RADIUS) {
            const pairKey = getPairKey(a.socketId, b.socketId);
            nextNearPairs.add(pairKey);
            a.nearby.add(b.socketId);
            b.nearby.add(a.socketId);
          }
        }
      }
    }
  }

  for (const pairKey of nextNearPairs) {
    if (!activeNearPairs.has(pairKey)) {
      const [aId, bId] = pairKey.split(":");
      joinPairRoom(aId, bId);
    }
  }

  for (const pairKey of activeNearPairs) {
    if (!nextNearPairs.has(pairKey)) {
      const [aId, bId] = pairKey.split(":");
      leavePairRoom(aId, bId);
    }
  }

  activeNearPairs = nextNearPairs;
}

function removeUserFromAllNearby(userId) {
  const nextPairs = new Set();
  for (const pair of activeNearPairs) {
    const [aId, bId] = pair.split(":");
    if (aId === userId || bId === userId) {
      leavePairRoom(aId, bId);
      continue;
    }
    nextPairs.add(pair);
  }
  activeNearPairs = nextPairs;
}

io.on("connection", async (socket) => {
  const clientId = sanitizeClientId(socket.handshake.auth?.clientId);
  const profile = await getOrCreateProfile(clientId, randomName(), randomColor());

  users.set(socket.id, {
    socketId: socket.id,
    clientId,
    name: profile.name,
    color: profile.color,
    x: Math.floor(Math.random() * WORLD_WIDTH),
    y: Math.floor(Math.random() * WORLD_HEIGHT),
    nearby: new Set()
  });

  socket.emit("profile", {
    clientId,
    name: profile.name,
    color: profile.color
  });

  recalculateProximity();
  broadcastUsers();

  socket.on("move", (payload = {}) => {
    const user = users.get(socket.id);
    if (!user) {
      return;
    }

    const nextX = Number(payload.x);
    const nextY = Number(payload.y);

    if (Number.isNaN(nextX) || Number.isNaN(nextY)) {
      return;
    }

    user.x = clamp(nextX, 0, WORLD_WIDTH);
    user.y = clamp(nextY, 0, WORLD_HEIGHT);

    recalculateProximity();
    broadcastUsers();
  });

  socket.on("profile:update", async ({ name, color } = {}) => {
    const user = users.get(socket.id);
    if (!user) {
      return;
    }

    const safeName = sanitizeName(name);
    const safeColor = sanitizeColor(color);
    if (!safeName && !safeColor) {
      return;
    }

    const nextProfile = await updateProfile(user.clientId, {
      ...(safeName ? { name: safeName } : {}),
      ...(safeColor ? { color: safeColor } : {})
    });

    user.name = nextProfile.name;
    user.color = nextProfile.color;

    socket.emit("profile", {
      clientId: user.clientId,
      name: user.name,
      color: user.color
    });

    broadcastUsers();
  });

  // Optional explicit join support (proximity still controls default behavior).
  socket.on("joinRoom", ({ roomId } = {}) => {
    if (typeof roomId === "string" && roomId.length > 0) {
      socket.join(roomId);
    }
  });

  // Optional explicit leave support (proximity updates will re-add if still near).
  socket.on("leaveRoom", ({ roomId } = {}) => {
    if (typeof roomId === "string" && roomId.length > 0) {
      socket.leave(roomId);
    }
  });

  socket.on("message", ({ roomId, text } = {}) => {
    const user = users.get(socket.id);
    if (!user) {
      return;
    }

    const messageText = String(text || "").trim();
    if (!roomId || messageText.length === 0) {
      return;
    }

    // Security check: only allow messages to rooms the sender is currently in.
    if (!socket.rooms.has(roomId)) {
      return;
    }

    const payload = {
      roomId,
      senderId: socket.id,
      senderClientId: user.clientId,
      senderName: user.name,
      senderColor: user.color,
      text: messageText,
      createdAt: Date.now()
    };

    io.to(roomId).emit("message", payload);
    saveRoomMessage(roomId, payload).catch((error) => {
      console.error("Failed to persist room message", error);
    });
  });

  socket.on("disconnect", () => {
    removeUserFromAllNearby(socket.id);
    users.delete(socket.id);
    recalculateProximity();
    broadcastUsers();
  });
});

initStore()
  .then(() => {
    server.listen(PORT, () => {
      console.log(`Virtual Cosmos backend running at http://localhost:${PORT}`);
    });
  })
  .catch((error) => {
    console.error("Failed to initialize backend store", error);
    process.exit(1);
  });
