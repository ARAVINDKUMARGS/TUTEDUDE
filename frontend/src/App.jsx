import { useEffect, useMemo, useRef, useState } from "react";
import PixiWorld from "./components/PixiWorld";
import ChatPanel from "./components/ChatPanel";
import { useSocket } from "./hooks/useSocket";
import { distance } from "./utils/distance";

const WORLD_WIDTH = 1200;
const WORLD_HEIGHT = 800;
const MOVE_SPEED = 3.5;
const RADIUS_FALLBACK = 100;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function normalizeKey(key) {
  const lower = key.toLowerCase();
  if (lower === "w" || lower === "arrowup") return "up";
  if (lower === "a" || lower === "arrowleft") return "left";
  if (lower === "s" || lower === "arrowdown") return "down";
  if (lower === "d" || lower === "arrowright") return "right";
  return "";
}

export default function App() {
  const { socket, connected, socketId, clientId, status } = useSocket();
  const [users, setUsers] = useState([]);
  const [radius, setRadius] = useState(RADIUS_FALLBACK);
  const [rooms, setRooms] = useState([]);
  const [activeRoom, setActiveRoom] = useState("");
  const [messagesByRoom, setMessagesByRoom] = useState({});
  const [debugMode, setDebugMode] = useState(false);
  const [profile, setProfile] = useState({
    name: "",
    color: "#2a9d8f"
  });

  const keysRef = useRef(new Set());
  const myUserRef = useRef(null);
  const lastMoveEmitRef = useRef(0);
  const lastMovePositionRef = useRef({ x: 0, y: 0 });

  const myUser = useMemo(
    () => users.find((user) => user.socketId === socketId) || null,
    [users, socketId]
  );

  const nearbyUsers = useMemo(() => {
    if (!myUser) {
      return [];
    }

    const nearbySet = new Set(myUser.nearbyUsers);
    return users.filter((user) => nearbySet.has(user.socketId));
  }, [myUser, users]);

  const nearestDistance = useMemo(() => {
    if (!myUser || nearbyUsers.length === 0) {
      return null;
    }

    return Math.min(
      ...nearbyUsers.map((other) =>
        distance(myUser.x, myUser.y, other.x, other.y)
      )
    );
  }, [myUser, nearbyUsers]);

  const activeMessages = messagesByRoom[activeRoom] || [];

  useEffect(() => {
    myUserRef.current = myUser;
    if (myUser) {
      lastMovePositionRef.current = { x: myUser.x, y: myUser.y };
    }
  }, [myUser]);

  useEffect(() => {
    if (!socket) {
      return;
    }

    const onUpdate = ({ users: nextUsers = [], radius: nextRadius }) => {
      setUsers(nextUsers);
      if (typeof nextRadius === "number") {
        setRadius(nextRadius);
      }
    };

    const onJoinRoom = ({ roomId, withUser, withName, withColor, history = [] }) => {
      if (!roomId || !withUser) {
        return;
      }

      setRooms((prev) => {
        const existing = prev.find((room) => room.roomId === roomId);
        if (existing) {
          return prev.map((room) =>
            room.roomId === roomId
              ? {
                  ...room,
                  withName: withName || room.withName,
                  withColor: withColor || room.withColor
                }
              : room
          );
        }

        return [...prev, { roomId, withUser, withName, withColor }];
      });

      if (Array.isArray(history) && history.length > 0) {
        setMessagesByRoom((prev) => {
          const current = prev[roomId] || [];
          if (current.length > 0) {
            return prev;
          }

          return {
            ...prev,
            [roomId]: history.slice(-150)
          };
        });
      }

      setActiveRoom((prev) => prev || roomId);
    };

    const onLeaveRoom = ({ roomId }) => {
      if (!roomId) {
        return;
      }

      setRooms((prev) => prev.filter((room) => room.roomId !== roomId));

      setActiveRoom((prev) => (prev === roomId ? "" : prev));
    };

    const onMessage = (payload) => {
      const { roomId } = payload;
      if (!roomId) {
        return;
      }

      setMessagesByRoom((prev) => {
        const next = { ...prev };
        const roomMessages = next[roomId] || [];
        next[roomId] = [...roomMessages, payload].slice(-150);
        return next;
      });
    };

    const onProfile = ({ name, color }) => {
      setProfile((prev) => ({
        ...prev,
        ...(name ? { name } : {}),
        ...(color ? { color } : {})
      }));
    };

    const onKeyToggleDebug = (event) => {
      if (event.code === "F2") {
        event.preventDefault();
        setDebugMode((prev) => !prev);
      }
    };

    socket.on("update", onUpdate);
    socket.on("joinRoom", onJoinRoom);
    socket.on("leaveRoom", onLeaveRoom);
    socket.on("message", onMessage);
    socket.on("profile", onProfile);
    window.addEventListener("keydown", onKeyToggleDebug);

    return () => {
      socket.off("update", onUpdate);
      socket.off("joinRoom", onJoinRoom);
      socket.off("leaveRoom", onLeaveRoom);
      socket.off("message", onMessage);
      socket.off("profile", onProfile);
      window.removeEventListener("keydown", onKeyToggleDebug);
    };
  }, [socket]);

  useEffect(() => {
    const onKeyDown = (event) => {
      const normalized = normalizeKey(event.key);
      if (!normalized) {
        return;
      }
      event.preventDefault();
      keysRef.current.add(normalized);
    };

    const onKeyUp = (event) => {
      const normalized = normalizeKey(event.key);
      if (!normalized) {
        return;
      }
      keysRef.current.delete(normalized);
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, []);

  useEffect(() => {
    if (!socket || !connected) {
      return undefined;
    }

    let frameId = 0;
    const emitIntervalMs = 1000 / 30;

    const tick = () => {
      const self = myUserRef.current;
      if (self) {
        let dx = 0;
        let dy = 0;

        if (keysRef.current.has("up")) dy -= 1;
        if (keysRef.current.has("down")) dy += 1;
        if (keysRef.current.has("left")) dx -= 1;
        if (keysRef.current.has("right")) dx += 1;

        if (dx !== 0 || dy !== 0) {
          const magnitude = Math.hypot(dx, dy);
          const nx = dx / magnitude;
          const ny = dy / magnitude;

          const x = clamp(self.x + nx * MOVE_SPEED, 0, WORLD_WIDTH);
          const y = clamp(self.y + ny * MOVE_SPEED, 0, WORLD_HEIGHT);

          const now = performance.now();
          const last = lastMovePositionRef.current;
          const movedEnough = x !== last.x || y !== last.y;

          if (movedEnough && now - lastMoveEmitRef.current >= emitIntervalMs) {
            lastMoveEmitRef.current = now;
            lastMovePositionRef.current = { x, y };
            socket.emit("move", { x, y });
          }

          myUserRef.current = {
            ...self,
            x,
            y
          };
        }
      }

      frameId = window.requestAnimationFrame(tick);
    };

    frameId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(frameId);
    };
  }, [connected, socket]);

  useEffect(() => {
    if (rooms.length === 0) {
      setActiveRoom("");
      return;
    }

    if (!rooms.some((room) => room.roomId === activeRoom)) {
      setActiveRoom(rooms[0].roomId);
    }
  }, [activeRoom, rooms]);

  const sendMessage = (text) => {
    if (!socket || !activeRoom) {
      return;
    }

    socket.emit("message", { roomId: activeRoom, text });
  };

  const updateProfile = (event) => {
    const { name, value } = event.target;
    setProfile((prev) => ({ ...prev, [name]: value }));
  };

  const submitProfile = (event) => {
    event.preventDefault();
    if (!socket) {
      return;
    }

    socket.emit("profile:update", {
      name: profile.name,
      color: profile.color
    });
  };

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-[1600px] flex-col gap-4 p-4 md:p-6">
      <header className="panel rounded-2xl px-4 py-3 shadow-glow">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-cosmos-300">
              Virtual Cosmos
            </h1>
            <p className="text-sm text-cosmos-300/80">
              Move with WASD or Arrow keys and chat when inside the proximity ring.
            </p>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <span
              className={`rounded-full px-3 py-1 ${
                status === "connected"
                  ? "bg-emerald-400/20 text-emerald-300"
                  : status === "reconnecting"
                    ? "bg-amber-400/20 text-amber-300"
                    : "bg-red-400/20 text-red-300"
              }`}
            >
              {status === "connected"
                ? "Connected"
                : status === "reconnecting"
                  ? "Reconnecting..."
                  : "Disconnected"}
            </span>
            <span className="rounded-full bg-cosmos-700 px-3 py-1 text-cosmos-300">
              You: {socketId ? socketId.slice(0, 4) : "----"}
            </span>
            <span className="rounded-full bg-cosmos-700 px-3 py-1 text-cosmos-300">
              Profile: {clientId.slice(0, 6)}
            </span>
            <span className="rounded-full bg-cosmos-700 px-3 py-1 text-cosmos-300">
              Debug: {debugMode ? "On" : "Off"}
            </span>
          </div>
        </div>
      </header>

      <main className="grid flex-1 grid-cols-1 gap-4 xl:grid-cols-[1fr_340px]">
        <section className="panel h-[62vh] min-h-[420px] rounded-2xl p-3 shadow-glow md:h-[72vh]">
          <PixiWorld
            users={users}
            myId={socketId}
            width={WORLD_WIDTH}
            height={WORLD_HEIGHT}
            radius={radius}
            debugMode={debugMode}
          />
        </section>

        <aside className="space-y-4">
          <div className="panel rounded-2xl p-4 shadow-glow">
            <h2 className="text-lg font-semibold text-cosmos-300">Your Profile</h2>
            <form onSubmit={submitProfile} className="mt-3 space-y-3">
              <div className="grid grid-cols-[1fr_70px] gap-2">
                <input
                  name="name"
                  value={profile.name}
                  onChange={updateProfile}
                  maxLength={24}
                  placeholder="Display name"
                  className="rounded-lg border border-cosmos-300/20 bg-cosmos-800 px-3 py-2 text-sm outline-none ring-cosmos-accent/50 focus:ring"
                />
                <input
                  type="color"
                  name="color"
                  value={profile.color}
                  onChange={updateProfile}
                  className="h-10 w-full cursor-pointer rounded-lg border border-cosmos-300/20 bg-cosmos-800 p-1"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-lg bg-cosmos-500 px-3 py-2 text-sm font-semibold text-cosmos-900"
              >
                Save Profile
              </button>
            </form>
          </div>

          <div className="panel rounded-2xl p-4 shadow-glow">
            <h2 className="text-lg font-semibold text-cosmos-300">Nearby Users</h2>
            <p className="mt-1 text-sm text-cosmos-300/80">
              Proximity radius: {radius} units
            </p>
            {nearestDistance !== null && (
              <p className="mt-1 text-sm text-cosmos-300/80">
                Closest user: {nearestDistance.toFixed(1)} units
              </p>
            )}

            <div className="mt-3 space-y-2">
              {nearbyUsers.length === 0 ? (
                <p className="text-sm text-cosmos-300/70">No users in range.</p>
              ) : (
                nearbyUsers.map((user) => (
                  <div
                    key={user.socketId}
                    className="flex items-center justify-between rounded-lg border border-cosmos-300/20 bg-cosmos-800/70 px-3 py-2 text-sm text-cosmos-300"
                  >
                    <span>{user.name || `User ${user.socketId.slice(0, 4)}`}</span>
                    <span
                      className="h-3 w-3 rounded-full"
                      style={{ backgroundColor: user.color || "#9ad1d4" }}
                    />
                  </div>
                ))
              )}
            </div>
          </div>

          {debugMode && myUser && (
            <div className="panel rounded-2xl p-4 shadow-glow">
              <h2 className="text-lg font-semibold text-cosmos-300">Debug Info</h2>
              <p className="mt-1 text-sm text-cosmos-300/80">
                Your coordinates: ({myUser.x.toFixed(0)}, {myUser.y.toFixed(0)})
              </p>
              <div className="mt-3 space-y-2 text-sm text-cosmos-300/80">
                {nearbyUsers.length === 0 ? (
                  <p>No nearby users to measure.</p>
                ) : (
                  nearbyUsers.map((user) => (
                    <div
                      key={user.socketId}
                      className="rounded-lg border border-cosmos-300/20 bg-cosmos-800/70 px-3 py-2"
                    >
                      <div className="font-medium text-cosmos-300">
                        {user.name || user.socketId.slice(0, 4)}
                      </div>
                      <div>
                        Position: ({user.x.toFixed(0)}, {user.y.toFixed(0)})
                      </div>
                      <div>
                        Distance: {distance(myUser.x, myUser.y, user.x, user.y).toFixed(1)}
                      </div>
                    </div>
                  ))
                )}
              </div>
              <p className="mt-3 text-xs text-cosmos-300/60">
                Press F2 to toggle debug mode.
              </p>
            </div>
          )}

          <ChatPanel
            isVisible={rooms.length > 0}
            rooms={rooms}
            activeRoom={activeRoom}
            setActiveRoom={setActiveRoom}
            messages={activeMessages}
            onSend={sendMessage}
            myId={socketId}
            myName={profile.name}
          />
        </aside>
      </main>
    </div>
  );
}
