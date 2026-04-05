import { useState } from "react";

function formatTime(timestamp) {
  return new Date(timestamp).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit"
  });
}

export default function ChatPanel({
  isVisible,
  rooms,
  activeRoom,
  setActiveRoom,
  messages,
  onSend,
  myId,
  myName
}) {
  const [draft, setDraft] = useState("");

  const submitMessage = (event) => {
    event.preventDefault();

    const text = draft.trim();
    if (!text) {
      return;
    }

    onSend(text);
    setDraft("");
  };

  if (!isVisible) {
    return (
      <div className="panel rounded-2xl p-4 shadow-glow">
        <h2 className="text-lg font-semibold text-cosmos-300">Proximity Chat</h2>
        <p className="mt-2 text-sm text-cosmos-300/80">
          Move your avatar close to another player to automatically join a chat room.
        </p>
      </div>
    );
  }

  return (
    <div className="panel rounded-2xl p-4 shadow-glow">
      <h2 className="text-lg font-semibold text-cosmos-300">Proximity Chat</h2>

      <div className="mt-3 flex gap-2 overflow-x-auto pb-2">
        {rooms.map((room) => (
          <button
            key={room.roomId}
            type="button"
            onClick={() => setActiveRoom(room.roomId)}
            className={`rounded-full px-3 py-1 text-xs transition ${
              activeRoom === room.roomId
                ? "bg-cosmos-accent text-cosmos-900"
                : "bg-cosmos-700 text-cosmos-300"
            }`}
          >
            {room.withName || room.withUser.slice(0, 4)}
          </button>
        ))}
      </div>

      <div className="mt-3 h-52 overflow-y-auto rounded-lg border border-cosmos-300/20 bg-cosmos-900/70 p-3">
        {messages.length === 0 ? (
          <p className="text-sm text-cosmos-300/70">No messages yet.</p>
        ) : (
          <div className="space-y-2">
            {messages.map((message, idx) => (
              <div
                key={`${message.createdAt}-${idx}`}
                className={`rounded-md px-2 py-1 text-sm ${
                  message.senderId === myId
                    ? "bg-cosmos-accent/30 text-white"
                    : "bg-cosmos-700/70 text-cosmos-300"
                }`}
              >
                <div className="flex items-center gap-2 font-medium">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: message.senderColor || "#9ad1d4" }}
                  />
                  <span>
                    {message.senderId === myId
                      ? myName || "You"
                      : message.senderName || message.senderId.slice(0, 4)}
                  </span>
                </div>
                <div>{message.text}</div>
                <div className="text-[11px] opacity-70">
                  {formatTime(message.createdAt)}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <form onSubmit={submitMessage} className="mt-3 flex gap-2">
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Type a message"
          className="w-full rounded-lg border border-cosmos-300/20 bg-cosmos-800 px-3 py-2 text-sm outline-none ring-cosmos-accent/50 focus:ring"
        />
        <button
          type="submit"
          className="rounded-lg bg-cosmos-accent px-3 py-2 text-sm font-semibold text-cosmos-900"
        >
          Send
        </button>
      </form>
    </div>
  );
}
