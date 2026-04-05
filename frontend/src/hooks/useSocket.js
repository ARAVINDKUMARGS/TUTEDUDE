import { useEffect, useMemo, useState } from "react";
import { io } from "socket.io-client";

const STORAGE_KEY = "virtual-cosmos-client-id";

function getOrCreateClientId() {
  const existing = window.localStorage.getItem(STORAGE_KEY);
  if (existing) {
    return existing;
  }

  const next =
    window.crypto?.randomUUID?.() ||
    `client-${Math.random().toString(36).slice(2)}-${Date.now()}`;

  window.localStorage.setItem(STORAGE_KEY, next);
  return next;
}

export function useSocket() {
  const socketUrl = useMemo(
    () => import.meta.env.VITE_SOCKET_URL || "http://localhost:3001",
    []
  );
  const clientId = useMemo(() => getOrCreateClientId(), []);

  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [socketId, setSocketId] = useState("");
  const [status, setStatus] = useState("connecting");

  useEffect(() => {
    const client = io(socketUrl, {
      transports: ["websocket"],
      withCredentials: false,
      auth: { clientId }
    });

    setSocket(client);

    client.on("connect", () => {
      setConnected(true);
      setStatus("connected");
      setSocketId(client.id);
    });

    client.on("disconnect", (reason) => {
      setConnected(false);
      setSocketId("");
      setStatus(reason === "io client disconnect" ? "disconnected" : "reconnecting");
    });

    client.on("connect_error", () => {
      setStatus("reconnecting");
    });

    client.io.on("reconnect_attempt", () => {
      setStatus("reconnecting");
    });

    client.io.on("reconnect", () => {
      setStatus("connected");
    });

    client.io.on("reconnect_error", () => {
      setStatus("reconnecting");
    });

    return () => {
      client.disconnect();
    };
  }, [clientId, socketUrl]);

  return { socket, connected, socketId, clientId, status };
}
