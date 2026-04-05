const path = require("path");
const fs = require("fs/promises");
const { JSONFilePreset } = require("lowdb/node");

const DB_PATH = path.join(__dirname, "../../data/db.json");

const defaults = {
  profiles: {},
  messagesByRoom: {}
};

let db;

async function initStore() {
  const dir = path.dirname(DB_PATH);
  await fs.mkdir(dir, { recursive: true });
  db = await JSONFilePreset(DB_PATH, defaults);
  return db;
}

function assertDb() {
  if (!db) {
    throw new Error("Store not initialized. Call initStore() before using DB helpers.");
  }
}

async function getOrCreateProfile(clientId, fallbackName, fallbackColor) {
  assertDb();

  const existing = db.data.profiles[clientId];
  if (existing) {
    return existing;
  }

  const profile = {
    clientId,
    name: fallbackName,
    color: fallbackColor,
    updatedAt: Date.now()
  };

  db.data.profiles[clientId] = profile;
  await db.write();
  return profile;
}

async function updateProfile(clientId, partial) {
  assertDb();

  const current = db.data.profiles[clientId] || {
    clientId,
    name: "Traveler",
    color: "#2a9d8f"
  };

  const next = {
    ...current,
    ...partial,
    updatedAt: Date.now()
  };

  db.data.profiles[clientId] = next;
  await db.write();
  return next;
}

async function saveRoomMessage(roomId, message) {
  assertDb();

  if (!db.data.messagesByRoom[roomId]) {
    db.data.messagesByRoom[roomId] = [];
  }

  db.data.messagesByRoom[roomId].push(message);
  db.data.messagesByRoom[roomId] = db.data.messagesByRoom[roomId].slice(-200);
  await db.write();
}

function getRoomMessages(roomId, limit = 50) {
  assertDb();

  const room = db.data.messagesByRoom[roomId] || [];
  return room.slice(-limit);
}

module.exports = {
  initStore,
  getOrCreateProfile,
  updateProfile,
  saveRoomMessage,
  getRoomMessages
};
