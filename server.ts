import express from "express";
import { createServer } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { createServer as createViteServer } from "vite";
import path from "path";
import { v4 as uuidv4 } from "uuid";

const app = express();
const server = createServer(app);
const wss = new WebSocketServer({
  server,
  maxPayload: 50 * 1024 * 1024 // 50MB max payload for media
});

const PORT = 3000;

interface Message {
  id: string;
  senderId: string;
  content: string; // Used for text or encrypted base64 media
  mediaType?: 'text' | 'image' | 'video' | 'audio';
  timestamp: number;
  expiresAt: number;
}

interface Room {
  id: string;
  clients: Set<WebSocket>;
  messages: Message[];
}

const rooms = new Map<string, Room>();

// Cleanup expired messages every 10 seconds
setInterval(() => {
  const now = Date.now();
  rooms.forEach((room, roomId) => {
    room.messages = room.messages.filter(msg => msg.expiresAt > now);
    if (room.messages.length === 0 && room.clients.size === 0) {
      rooms.delete(roomId);
    }
  });
}, 10000);

wss.on("connection", (ws) => {
  let currentRoomId: string | null = null;
  const clientId = uuidv4();

  ws.on("message", (data) => {
    try {
      const message = JSON.parse(data.toString());

      switch (message.type) {
        case "join":
          const { roomId } = message;
          currentRoomId = roomId;
          if (!rooms.has(roomId)) {
            rooms.set(roomId, { id: roomId, clients: new Set(), messages: [] });
          }
          const room = rooms.get(roomId)!;
          room.clients.add(ws);

          ws.send(JSON.stringify({
            type: "init",
            messages: room.messages.filter(m => m.expiresAt > Date.now()),
            clientId
          }));
          break;

        case "chat":
          if (currentRoomId && rooms.has(currentRoomId)) {
            const room = rooms.get(currentRoomId)!;
            const newMessage: Message = {
              id: uuidv4(),
              senderId: clientId,
              content: message.content,
              mediaType: message.mediaType || 'text',
              timestamp: Date.now(),
              expiresAt: Date.now() + (message.ttl || 60000), // Default 60s TTL
            };
            room.messages.push(newMessage);

            const payload = JSON.stringify({ type: "message", message: newMessage });
            room.clients.forEach(client => {
              if (client.readyState === WebSocket.OPEN) {
                client.send(payload);
              }
            });
          }
          break;
      }
    } catch (e) {
      console.error("WS Message Error:", e);
    }
  });

  ws.on("close", () => {
    if (currentRoomId && rooms.has(currentRoomId)) {
      rooms.get(currentRoomId)!.clients.delete(ws);
    }
  });
});

async function startServer() {
  // Increase express JSON payload limit for large base64 media over REST if needed later
  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ limit: '50mb', extended: true }));

  app.get("/api/health", (req, res) => {
    res.json({ status: "SecureChat Active", timestamp: Date.now() });
  });

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(process.cwd(), "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(process.cwd(), "dist", "index.html"));
    });
  }

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`SecureChat running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
