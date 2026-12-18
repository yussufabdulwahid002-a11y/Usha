import dotenv from 'dotenv';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = 3000;

interface RoomPlayer {
  id: string;
  name: string;
  side: 'home' | 'away';
  teamId: string;
  formation: string;
  ready: boolean;
  ws: WebSocket;
}

interface RoomSettings {
  durationMinutes: number;
  weather: string;
  stadium: string;
  difficulty: string;
}

interface MatchRoom {
  code: string;
  isPublic: boolean;
  status: 'waiting' | 'playing';
  settings: RoomSettings;
  home: RoomPlayer | null;
  away: RoomPlayer | null;
  createdAt: number;
}

const rooms = new Map<string, MatchRoom>();
const clientMeta = new Map<WebSocket, { playerId: string; roomCode: string | null }>();

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

function serializeRoom(room: MatchRoom) {
  return {
    code: room.code,
    isPublic: room.isPublic,
    status: room.status,
    settings: room.settings,
    home: room.home
      ? {
          id: room.home.id,
          name: room.home.name,
          side: room.home.side,
          teamId: room.home.teamId,
          formation: room.home.formation,
          ready: room.home.ready,
        }
      : null,
    away: room.away
      ? {
          id: room.away.id,
          name: room.away.name,
          side: room.away.side,
          teamId: room.away.teamId,
          formation: room.away.formation,
          ready: room.away.ready,
        }
      : null,
  };
}

function sendJson(ws: WebSocket | null | undefined, payload: unknown) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastRoomState(room: MatchRoom) {
  const payload = { type: 'room_state', room: serializeRoom(room) };
  sendJson(room.home?.ws, payload);
  sendJson(room.away?.ws, payload);
}

function removePlayerFromRoom(ws: WebSocket) {
  const meta = clientMeta.get(ws);
  if (!meta || !meta.roomCode) return;

  const room = rooms.get(meta.roomCode);
  meta.roomCode = null;
  if (!room) return;

  const wasHome = room.home?.ws === ws;
  const wasAway = room.away?.ws === ws;

  if (wasHome) room.home = null;
  if (wasAway) room.away = null;

  if (!room.home && !room.away) {
    rooms.delete(room.code);
    return;
  }

  // Promote away to home if home left while waiting
  if (!room.home && room.away && room.status === 'waiting') {
    room.away.side = 'home';
    room.home = room.away;
    room.away = null;
    sendJson(room.home.ws, {
      type: 'side_assigned',
      side: 'home',
    });
    sendJson(room.home.ws, {
      type: 'opponent_left',
      message: 'Opponent left the lobby. You are now the match host.',
    });
    broadcastRoomState(room);
    return;
  }

  room.status = 'waiting';
  const remaining = room.home?.ws ?? room.away?.ws;
  sendJson(remaining, {
    type: 'opponent_left',
    message: 'Opponent disconnected from the match.',
  });
  broadcastRoomState(room);
}

async function bootstrap() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      rooms: rooms.size,
      onlinePlayers: clientMeta.size,
    });
  });

  app.get('/api/rooms/public', (_req, res) => {
    const publicRooms = Array.from(rooms.values())
      .filter((r) => r.isPublic && r.status === 'waiting' && r.home && !r.away)
      .map((r) => ({
        code: r.code,
        hostName: r.home?.name ?? 'Manager',
        teamId: r.home?.teamId ?? 'usha-united',
        durationMinutes: r.settings.durationMinutes,
        weather: r.settings.weather,
      }));
    res.json({ rooms: publicRooms });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const playerId = `p_${Math.random().toString(36).slice(2, 10)}`;
    clientMeta.set(ws, { playerId, roomCode: null });
    sendJson(ws, { type: 'connected', playerId });

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      } catch {
        return;
      }

      const meta = clientMeta.get(ws);
      if (!meta) return;

      const type = String(msg.type || '');

      if (type === 'ping') {
        sendJson(ws, { type: 'pong', ts: Date.now() });
        return;
      }

      if (type === 'create_room') {
        removePlayerFromRoom(ws);
        const code = generateRoomCode();
        const settingsInput = (msg.settings as Partial<RoomSettings> | undefined) ?? {};
        const room: MatchRoom = {
          code,
          isPublic: Boolean(msg.isPublic),
          status: 'waiting',
          settings: {
            durationMinutes: Number(settingsInput.durationMinutes) || 4,
            weather: String(settingsInput.weather || 'clear-night'),
            stadium: String(settingsInput.stadium || 'usha-arena'),
            difficulty: String(settingsInput.difficulty || 'professional'),
          },
          home: {
            id: meta.playerId,
            name: String(msg.playerName || 'Host').slice(0, 18),
            side: 'home',
            teamId: String(msg.teamId || 'usha-united'),
            formation: String(msg.formation || '4-3-3'),
            ready: false,
            ws,
          },
          away: null,
          createdAt: Date.now(),
        };
        rooms.set(code, room);
        meta.roomCode = code;
        sendJson(ws, { type: 'room_joined', side: 'home', room: serializeRoom(room) });
        return;
      }

      if (type === 'join_room') {
        const code = String(msg.code || '').trim().toUpperCase();
        const room = rooms.get(code);
        if (!room) {
          sendJson(ws, { type: 'room_error', message: `Room ${code} was not found.` });
          return;
        }
        if (room.away && room.home) {
          sendJson(ws, { type: 'room_error', message: `Room ${code} is already full.` });
          return;
        }
        removePlayerFromRoom(ws);
        meta.roomCode = code;
        const player: RoomPlayer = {
          id: meta.playerId,
          name: String(msg.playerName || 'Challenger').slice(0, 18),
          side: room.home ? 'away' : 'home',
          teamId: String(msg.teamId || 'madrid-royal'),
          formation: String(msg.formation || '4-3-3'),
          ready: false,
          ws,
        };
        if (!room.home) {
          room.home = player;
        } else {
          room.away = player;
        }
        sendJson(ws, { type: 'room_joined', side: player.side, room: serializeRoom(room) });
        broadcastRoomState(room);
        return;
      }

      if (type === 'quick_match') {
        removePlayerFromRoom(ws);
        const openRoom = Array.from(rooms.values()).find(
          (r) => r.isPublic && r.status === 'waiting' && r.home && !r.away,
        );
        if (openRoom) {
          meta.roomCode = openRoom.code;
          openRoom.away = {
            id: meta.playerId,
            name: String(msg.playerName || 'Challenger').slice(0, 18),
            side: 'away',
            teamId: String(msg.teamId || 'madrid-royal'),
            formation: String(msg.formation || '4-3-3'),
            ready: false,
            ws,
          };
          sendJson(ws, { type: 'room_joined', side: 'away', room: serializeRoom(openRoom) });
          broadcastRoomState(openRoom);
          return;
        }

        const code = generateRoomCode();
        const settingsInput = (msg.settings as Partial<RoomSettings> | undefined) ?? {};
        const room: MatchRoom = {
          code,
          isPublic: true,
          status: 'waiting',
          settings: {
            durationMinutes: Number(settingsInput.durationMinutes) || 4,
            weather: String(settingsInput.weather || 'clear-night'),
            stadium: String(settingsInput.stadium || 'usha-arena'),
            difficulty: String(settingsInput.difficulty || 'professional'),
          },
          home: {
            id: meta.playerId,
            name: String(msg.playerName || 'Host').slice(0, 18),
            side: 'home',
            teamId: String(msg.teamId || 'usha-united'),
            formation: String(msg.formation || '4-3-3'),
            ready: false,
            ws,
          },
          away: null,
          createdAt: Date.now(),
        };
        rooms.set(code, room);
        meta.roomCode = code;
        sendJson(ws, { type: 'room_joined', side: 'home', room: serializeRoom(room) });
        return;
      }

      if (type === 'leave_room') {
        removePlayerFromRoom(ws);
        return;
      }

      if (!meta.roomCode) return;
      const room = rooms.get(meta.roomCode);
      if (!room) return;

      const currentPlayer = room.home?.ws === ws ? room.home : room.away?.ws === ws ? room.away : null;
      const opponent = room.home?.ws === ws ? room.away : room.home;
      if (!currentPlayer) return;

      if (type === 'update_lobby') {
        if (typeof msg.teamId === 'string') currentPlayer.teamId = msg.teamId;
        if (typeof msg.formation === 'string') currentPlayer.formation = msg.formation;
        if (typeof msg.ready === 'boolean') currentPlayer.ready = msg.ready;
        if (typeof msg.playerName === 'string') currentPlayer.name = msg.playerName.slice(0, 18);
        if (currentPlayer.side === 'home' && msg.settings && typeof msg.settings === 'object') {
          const s = msg.settings as Partial<RoomSettings>;
          room.settings = {
            durationMinutes: Number(s.durationMinutes) || room.settings.durationMinutes,
            weather: String(s.weather || room.settings.weather),
            stadium: String(s.stadium || room.settings.stadium),
            difficulty: String(s.difficulty || room.settings.difficulty),
          };
        }
        broadcastRoomState(room);
        return;
      }

      if (type === 'start_match') {
        if (currentPlayer.side === 'home' && room.home && room.away) {
          room.status = 'playing';
          const payload = { type: 'match_started', room: serializeRoom(room) };
          sendJson(room.home.ws, payload);
          sendJson(room.away.ws, payload);
        }
        return;
      }

      if (type === 'match_input') {
        sendJson(opponent?.ws, { type: 'remote_input', input: msg.input });
        return;
      }

      if (type === 'match_snapshot') {
        if (currentPlayer.side === 'home') {
          sendJson(room.away?.ws, { type: 'remote_snapshot', snapshot: msg.snapshot });
        }
        return;
      }

      if (type === 'match_rematch') {
        room.status = 'waiting';
        if (room.home) room.home.ready = false;
        if (room.away) room.away.ready = false;
        broadcastRoomState(room);
      }
    });

    ws.on('close', () => {
      removePlayerFromRoom(ws);
      clientMeta.delete(ws);
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`USHA Football server listening on http://0.0.0.0:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start USHA Football server:', err);
  process.exit(1);
});
