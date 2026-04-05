# Virtual Cosmos

Virtual Cosmos is a real-time 2D multiplayer environment where players move around a shared PixiJS world and automatically enter chat rooms when they are nearby.

## Tech Stack

- Frontend: React (Vite), PixiJS, Tailwind CSS, Socket.IO Client
- Backend: Node.js, Express, Socket.IO

## Project Structure

- `frontend/` - React + PixiJS + Tailwind app
- `backend/` - Express + Socket.IO server

## Features

- 2D canvas world rendered with PixiJS
- WASD and Arrow-key movement
- Real-time multiplayer position sync
- Editable profile (username + avatar color)
- Dynamic proximity detection with:
  - `distance = sqrt((x2 - x1)^2 + (y2 - y1)^2)`
- Spatial grid partitioning for scalable proximity checks
- Auto join/leave chat rooms based on distance
- Conditional chat UI (only appears when connected to a nearby room)
- Persisted profiles and room message history using LowDB (JSON database)

## Setup

Open two terminals at project root.

### One-command Workspace Setup

From project root:

```bash
npm install
npm run install:all
npm run dev
```

This starts both backend and frontend together.

### 1) Backend

```bash
cd backend
npm install
npm run dev
```

Backend runs on `http://localhost:3001`.

### 2) Frontend

```bash
cd frontend
npm install
npm run dev
```

Frontend runs on `http://localhost:5173`.

## Optional Environment Variables

Backend supports:

- `PORT` (default: `3001`)
- `FRONTEND_ORIGIN` (default: `http://localhost:5173`)

Frontend supports:

- `VITE_SOCKET_URL` (default: `http://localhost:3001`)

## Persistence

- Database file path: `backend/data/db.json`
- Stores user profiles keyed by stable `clientId`
- Stores recent messages per room (last 200)

## Socket Events

- `move` -> client sends movement updates
- `update` -> server broadcasts all users and radius
- `joinRoom` / `leaveRoom` -> proximity room lifecycle notifications
- `message` -> real-time room messaging

# TUTEDUDE

