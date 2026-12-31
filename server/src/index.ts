import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import QRCode from 'qrcode';
import { Server, Socket } from 'socket.io';
import { runSingleAiStep } from './aiPlayer.js';
import {
  RoomState,
  activateCoralReef,
  addBotPlayer,
  createRoom,
  disconnectPlayerSocket,
  draftTournamentRule,
  drawFromDeck,
  drawFromDiscard,
  endTurn,
  generateRoomCode,
  getPrivatePlayerState,
  getPublicGameState,
  handleTurnTimeout,
  joinOrReconnectPlayer,
  keepDrawnCard,
  playDuo,
  removeBotPlayer,
  resolveAngelfish,
  resolveCrab,
  resolveLobster,
  resolveSharkSwimmer,
  resolveWaterRodeoShark,
  resolveWaterRodeoSwimmer,
  resetRoomScoreboard,
  restartGame,
  returnToLobby,
  selectCrabPile,
  selectStealTarget,
  setRoomOptions,
  startGame,
  startNextRound,
} from './gameEngine.js';
import { attachSplendorSocket } from './splendorSocket.js';
import { BanterMessage, GameModifiers, PileId, SoundEvent } from './types.js';

const DRAMATIC_SOUNDS = new Set([
  'shark_alert',
  'steal_success',
  'steal_victim',
  'jellyfish_zap',
  'last_chance',
  'stop_call',
  'winner',
  'trumpet_win',
  'tournament_win',
  'sudden_death',
  'blitz_buzzer',
  'streak_unlock',
  'loser',
]);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT ?? 3001);
const CLIENT_PORT = Number(process.env.CLIENT_PORT ?? 5173);

function getLocalIPv4(): string {
  const interfaces = os.networkInterfaces();
  const candidates: { name: string; address: string; priority: number }[] = [];

  for (const [name, addrs] of Object.entries(interfaces)) {
    if (!addrs) continue;
    for (const addr of addrs) {
      if (addr.family !== 'IPv4' || addr.internal) continue;
      if (addr.address.startsWith('169.254.')) continue;

      let priority = 0;
      if (addr.address.startsWith('192.168.')) priority += 30;
      else if (addr.address.startsWith('10.')) priority += 20;
      else if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(addr.address)) priority += 10;
      if (/^(en0|en1|wlan0|eth0)$/i.test(name)) priority += 15;
      candidates.push({ name, address: addr.address, priority });
    }
  }

  candidates.sort((a, b) => b.priority - a.priority);
  return candidates[0]?.address ?? 'localhost';
}

const LOCAL_IP = getLocalIPv4();
const clientDistPath = path.resolve(__dirname, '../../client/dist');
const isProdStatic = process.env.NODE_ENV !== 'development' && fs.existsSync(clientDistPath);

function firstHeaderValue(value: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw?.split(',')[0]?.trim() || undefined;
}

function normalizeJoinOrigin(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    const port = parsed.port ? `:${parsed.port}` : '';
    const host =
      parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'
        ? LOCAL_IP
        : parsed.hostname;
    return `${parsed.protocol}//${host}${port}`;
  } catch {
    return null;
  }
}

function getJoinBaseUrl(socket?: Socket): string {
  if (process.env.PUBLIC_URL) {
    return process.env.PUBLIC_URL.replace(/\/+$/, '');
  }
  if (process.env.RENDER_EXTERNAL_URL) {
    return process.env.RENDER_EXTERNAL_URL.replace(/\/+$/, '');
  }
  const headers = socket?.handshake.headers;
  // Browsers omit Origin on same-origin GET polling requests, so fall back to Referer and proxy Host headers.
  const origin = firstHeaderValue(headers?.origin);
  if (origin) {
    const normalized = normalizeJoinOrigin(origin);
    if (normalized) return normalized;
  }
  const referer = firstHeaderValue(headers?.referer);
  if (referer) {
    const normalized = normalizeJoinOrigin(referer);
    if (normalized) return normalized;
  }
  const forwardedHost =
    firstHeaderValue(headers?.['x-forwarded-host']) ?? firstHeaderValue(headers?.host);
  if (forwardedHost) {
    const proto = firstHeaderValue(headers?.['x-forwarded-proto']) ?? 'http';
    const normalized = normalizeJoinOrigin(`${proto}://${forwardedHost}`);
    if (normalized) return normalized;
  }
  const port = isProdStatic ? PORT : CLIENT_PORT;
  return `http://${LOCAL_IP}:${port}`;
}

const app = express();
app.use(cors());
app.use(express.json());

app.get('/api/network', (_req, res) => {
  res.json({
    localIp: LOCAL_IP,
    serverPort: PORT,
    clientPort: isProdStatic ? PORT : CLIENT_PORT,
    hostUrl: `http://${LOCAL_IP}:${isProdStatic ? PORT : CLIENT_PORT}/host`,
  });
});

app.get('/api/qr.svg', async (req, res) => {
  const data = typeof req.query.data === 'string' ? req.query.data.trim() : '';
  if (!data || data.length > 512) {
    res.status(400).send('Invalid QR data.');
    return;
  }
  try {
    const svg = await QRCode.toString(data, {
      type: 'svg',
      margin: 2,
      width: 220,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    });
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.send(svg);
  } catch {
    res.status(500).send('Could not generate QR code.');
  }
});

app.get('/api/rooms/:code', (req, res) => {
  const code = req.params.code.toUpperCase();
  const room = rooms.get(code);
  if (!room) {
    res.status(404).json({ exists: false, error: 'Room not found.' });
    return;
  }
  res.json({
    exists: true,
    roomCode: room.roomCode,
    status: room.status,
    playerCount: room.players.length,
    players: room.players.map((p) => ({ name: p.name, avatar: p.avatar, connected: p.connected })),
  });
});

const splendorRootPath = path.resolve(__dirname, '../../games/splendor');
if (fs.existsSync(splendorRootPath)) {
  app.use('/splendor/local', (_req, res) => {
    res.redirect(302, '/splendor/');
  });
  app.use('/splendor', (req, res, next) => {
    const qIdx = req.originalUrl.indexOf('?');
    const pathname = qIdx === -1 ? req.originalUrl : req.originalUrl.slice(0, qIdx);
    if (pathname === '/splendor') {
      const qs = qIdx === -1 ? '' : req.originalUrl.slice(qIdx);
      res.redirect(302, `/splendor/${qs}`);
      return;
    }
    next();
  });
  app.use('/splendor', express.static(splendorRootPath));
}

if (isProdStatic) {
  app.use(express.static(clientDistPath));
  app.get('*', (req, res, next) => {
    if (
      req.path.startsWith('/api') ||
      req.path.startsWith('/socket.io') ||
      req.path.startsWith('/splendor')
    ) {
      next();
      return;
    }
    res.sendFile(path.join(clientDistPath, 'index.html'));
  });
}

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: true,
    methods: ['GET', 'POST'],
    credentials: true,
  },
  // Tolerate mobile Wi-Fi power-save and brief backgrounding without dropping seats.
  pingInterval: 25000,
  pingTimeout: 60000,
});

attachSplendorSocket(io, getJoinBaseUrl);

const rooms = new Map<string, RoomState>();
const socketMeta = new Map<string, { roomCode: string; role: 'host' | 'player'; playerId?: string }>();
const aiTimers = new Map<string, NodeJS.Timeout>();
const blitzTimers = new Map<string, NodeJS.Timeout>();

function clearBlitzTimer(roomCode: string) {
  const timer = blitzTimers.get(roomCode);
  if (timer) {
    clearTimeout(timer);
    blitzTimers.delete(roomCode);
  }
}

function scheduleBlitzIfNeeded(room: RoomState) {
  clearBlitzTimer(room.roomCode);
  if (room.status !== 'PLAYING' || !room.turnDeadlineAt) return;
  const delay = Math.max(50, room.turnDeadlineAt - Date.now());
  const expectedDeadline = room.turnDeadlineAt;
  const timer = setTimeout(() => {
    blitzTimers.delete(room.roomCode);
    const liveRoom = rooms.get(room.roomCode);
    if (!liveRoom || liveRoom.status !== 'PLAYING') return;
    if (liveRoom.turnDeadlineAt !== expectedDeadline) return;
    const result = handleTurnTimeout(liveRoom);
    if (!result.ok) return;
    emitRoomSync(liveRoom, result.notification, result.soundEvents);
  }, delay);
  blitzTimers.set(room.roomCode, timer);
}

function clearAiTimer(roomCode: string) {
  const timer = aiTimers.get(roomCode);
  if (timer) {
    clearTimeout(timer);
    aiTimers.delete(roomCode);
  }
}

function humanThinkDelayMs(room: RoomState, hasDramaticSound = false): number {
  if (hasDramaticSound) {
    return 1750 + Math.floor(Math.random() * 650);
  }
  switch (room.turnPhase) {
    case 'KEEP_DRAWN':
    case 'CRAB_PICK_CARD':
    case 'LOBSTER_PICK_CARD':
      return 1550 + Math.floor(Math.random() * 850);
    case 'SHARK_SWIMMER_PICK_CARD':
    case 'RODEO_SWIMMER_SWAP':
      return 1650 + Math.floor(Math.random() * 850);
    case 'PLAY':
      return 1250 + Math.floor(Math.random() * 750);
    default:
      return 1100 + Math.floor(Math.random() * 650);
  }
}

function scheduleAiIfNeeded(room: RoomState, delayMs?: number) {
  clearAiTimer(room.roomCode);
  if (room.status !== 'PLAYING') return;
  const current = room.players[room.currentTurnIndex];
  if (!current || !current.isBot) return;

  const wait = delayMs ?? humanThinkDelayMs(room);
  const timer = setTimeout(() => {
    aiTimers.delete(room.roomCode);
    const liveRoom = rooms.get(room.roomCode);
    if (!liveRoom || liveRoom.status !== 'PLAYING') return;
    const active = liveRoom.players[liveRoom.currentTurnIndex];
    if (!active || !active.isBot) return;

    const result = runSingleAiStep(liveRoom);
    if (!result || !result.ok) return;
    const hasDramaticSound = Boolean(
      result.soundEvents?.some((ev) => DRAMATIC_SOUNDS.has(ev.sound))
    );
    emitRoomSync(
      liveRoom,
      result.notification,
      result.soundEvents,
      result.banter,
      humanThinkDelayMs(liveRoom, hasDramaticSound)
    );
  }, wait);

  aiTimers.set(room.roomCode, timer);
}

function emitBanter(roomCode: string, banter?: (BanterMessage | null | undefined)[]) {
  if (!banter || banter.length === 0) return;
  const clean = banter.filter((b): b is BanterMessage => Boolean(b));
  clean.forEach((msg, idx) => {
    if (idx === 0) {
      io.to(`room:${roomCode}`).emit('game:banter', msg);
    } else {
      // Natural conversational beat so reply comes right after the first line
      setTimeout(() => {
        io.to(`room:${roomCode}`).emit('game:banter', msg);
      }, idx * 850);
    }
  });
}

function emitSoundEvents(room: RoomState, soundEvents?: SoundEvent[]) {
  if (!soundEvents || soundEvents.length === 0) return;
  for (const ev of soundEvents) {
    const dispatch = () => {
      if (ev.target === 'room') {
        io.to(`room:${room.roomCode}`).emit('game:sound', { sound: ev.sound });
      } else if (ev.target === 'host') {
        io.to(`host:${room.roomCode}`).emit('game:sound', { sound: ev.sound });
      } else {
        const targetPlayer = room.players.find((p) => p.id === ev.target);
        if (targetPlayer?.socketId) {
          io.to(targetPlayer.socketId).emit('game:sound', { sound: ev.sound });
        }
      }
    };
    if (ev.delayMs && ev.delayMs > 0) {
      setTimeout(dispatch, ev.delayMs);
    } else {
      dispatch();
    }
  }
}

function emitRoomSync(
  room: RoomState,
  notification?: { id: string; message: string; kind: string; timestamp: number },
  soundEvents?: SoundEvent[],
  banter?: (BanterMessage | null | undefined)[],
  aiDelayMs?: number
) {
  io.to(`host:${room.roomCode}`).emit('host:stateUpdate', getPublicGameState(room));
  for (const player of room.players) {
    if (player.socketId) {
      const priv = getPrivatePlayerState(room, player.id);
      if (priv) {
        io.to(player.socketId).emit('player:privateState', priv);
      }
    }
  }
  if (notification) {
    io.to(`room:${room.roomCode}`).emit('game:notification', notification);
  }
  emitSoundEvents(room, soundEvents);
  emitBanter(room.roomCode, banter);
  scheduleAiIfNeeded(room, aiDelayMs);
  scheduleBlitzIfNeeded(room);
}

// Cleanup idle rooms after 6 hours
setInterval(() => {
  const cutoff = Date.now() - 6 * 60 * 60 * 1000;
  for (const [code, room] of rooms.entries()) {
    if (room.lastActivityAt < cutoff) {
      clearAiTimer(code);
      clearBlitzTimer(code);
      rooms.delete(code);
    }
  }
}, 15 * 60 * 1000);

type AckFn = (res: Record<string, unknown>) => void;

io.on('connection', (socket) => {
  console.log(
    `[socket] connected id=${socket.id} ip=${socket.handshake.address} transport=${socket.conn.transport.name}`
  );
  socket.conn.on('upgrade', (transport) => {
    console.log(`[socket] upgraded id=${socket.id} transport=${transport.name}`);
  });
  socket.on('host:createRoom', (payload: { roomCode?: string } | AckFn | undefined, maybeAck?: AckFn) => {
    const ack = typeof payload === 'function' ? payload : maybeAck;
    const requestedCode =
      typeof payload === 'object' && payload?.roomCode
        ? payload.roomCode.toUpperCase()
        : undefined;

    // Reconnect host to an existing room on refresh
    if (requestedCode && rooms.has(requestedCode)) {
      const existingRoom = rooms.get(requestedCode)!;
      existingRoom.hostSocketId = socket.id;
      existingRoom.lastActivityAt = Date.now();
      socket.join(`room:${requestedCode}`);
      socket.join(`host:${requestedCode}`);
      socketMeta.set(socket.id, { roomCode: requestedCode, role: 'host' });
      const pub = getPublicGameState(existingRoom);
      socket.emit('host:stateUpdate', pub);
      ack?.({ ok: true, roomCode: existingRoom.roomCode, joinUrl: pub.joinUrl, reconnected: true });
      return;
    }

    const code = generateRoomCode(new Set(rooms.keys()));
    const room = createRoom(code, getJoinBaseUrl(socket), socket.id);
    rooms.set(code, room);

    socket.join(`room:${code}`);
    socket.join(`host:${code}`);
    socketMeta.set(socket.id, { roomCode: code, role: 'host' });

    const pub = getPublicGameState(room);
    socket.emit('host:stateUpdate', pub);
    ack?.({ ok: true, roomCode: code, joinUrl: pub.joinUrl, reconnected: false });
  });

  socket.on('host:startGame', (ack?: AckFn) => {
    const meta = socketMeta.get(socket.id);
    if (!meta || meta.role !== 'host') {
      ack?.({ ok: false, error: 'Not a host socket.' });
      return;
    }
    const room = rooms.get(meta.roomCode);
    if (!room) {
      ack?.({ ok: false, error: 'Room not found.' });
      return;
    }
    const result = startGame(room);
    if (!result.ok) {
      ack?.({ ok: false, error: result.error });
      return;
    }
    emitRoomSync(room, result.notification, result.soundEvents, result.banter);
    ack?.({ ok: true });
  });

  socket.on(
    'host:setOptions',
    (
      payload: { extraSalt?: boolean; extraPepper?: boolean; modifiers?: Partial<GameModifiers> },
      ack?: AckFn
    ) => {
      const meta = socketMeta.get(socket.id);
      if (!meta || meta.role !== 'host') {
        ack?.({ ok: false, error: 'Not a host socket.' });
        return;
      }
      const room = rooms.get(meta.roomCode);
      if (!room) {
        ack?.({ ok: false, error: 'Room not found.' });
        return;
      }
      const result = setRoomOptions(room, {
        extraSalt: payload?.extraSalt,
        extraPepper: payload?.extraPepper,
        modifiers: payload?.modifiers,
      });
      if (!result.ok) {
        ack?.({ ok: false, error: result.error });
        return;
      }
      emitRoomSync(room, result.notification);
      ack?.({ ok: true });
    }
  );

  socket.on('host:draftRule', (payload: { optionId: string }, ack?: AckFn) => {
    const meta = socketMeta.get(socket.id);
    if (!meta || meta.role !== 'host') {
      ack?.({ ok: false, error: 'Not a host socket.' });
      return;
    }
    const room = rooms.get(meta.roomCode);
    if (!room) {
      ack?.({ ok: false, error: 'Room not found.' });
      return;
    }
    clearAiTimer(room.roomCode);
    clearBlitzTimer(room.roomCode);
    const result = draftTournamentRule(room, payload?.optionId ?? '', null);
    if (!result.ok) {
      ack?.({ ok: false, error: result.error });
      return;
    }
    emitRoomSync(room, result.notification);
    ack?.({ ok: true });
  });

  socket.on('player:draftRule', (payload: { optionId: string }, ack?: AckFn) => {
    const meta = socketMeta.get(socket.id);
    if (!meta || meta.role !== 'player' || !meta.playerId) {
      ack?.({ ok: false, error: 'Not joined as a player.' });
      return;
    }
    const room = rooms.get(meta.roomCode);
    if (!room) {
      ack?.({ ok: false, error: 'Room not found.' });
      return;
    }
    clearAiTimer(room.roomCode);
    clearBlitzTimer(room.roomCode);
    const result = draftTournamentRule(room, payload?.optionId ?? '', meta.playerId);
    if (!result.ok) {
      ack?.({ ok: false, error: result.error });
      return;
    }
    emitRoomSync(room, result.notification);
    ack?.({ ok: true });
  });

  socket.on('host:resetScoreboard', (ack?: AckFn) => {
    const meta = socketMeta.get(socket.id);
    if (!meta || meta.role !== 'host') {
      ack?.({ ok: false, error: 'Not a host socket.' });
      return;
    }
    const room = rooms.get(meta.roomCode);
    if (!room) {
      ack?.({ ok: false, error: 'Room not found.' });
      return;
    }
    const result = resetRoomScoreboard(room);
    emitRoomSync(room, result.notification);
    ack?.({ ok: true });
  });

  socket.on('host:addBot', (ack?: AckFn) => {
    const meta = socketMeta.get(socket.id);
    if (!meta || meta.role !== 'host') {
      ack?.({ ok: false, error: 'Not a host socket.' });
      return;
    }
    const room = rooms.get(meta.roomCode);
    if (!room) {
      ack?.({ ok: false, error: 'Room not found.' });
      return;
    }
    const result = addBotPlayer(room);
    if (!result.ok) {
      ack?.({ ok: false, error: result.error });
      return;
    }
    emitRoomSync(room, result.notification, undefined, result.banter);
    ack?.({ ok: true, botId: result.player.id });
  });

  socket.on('host:removeBot', (payload: { botId: string }, ack?: AckFn) => {
    const meta = socketMeta.get(socket.id);
    if (!meta || meta.role !== 'host') {
      ack?.({ ok: false, error: 'Not a host socket.' });
      return;
    }
    const room = rooms.get(meta.roomCode);
    if (!room) {
      ack?.({ ok: false, error: 'Room not found.' });
      return;
    }
    const result = removeBotPlayer(room, payload?.botId ?? '');
    if (!result.ok) {
      ack?.({ ok: false, error: result.error });
      return;
    }
    emitRoomSync(room, result.notification);
    ack?.({ ok: true });
  });

  socket.on(
    'host:restartGame',
    (
      payload:
        | {
            extraSalt?: boolean;
            extraPepper?: boolean;
            modifiers?: Partial<GameModifiers>;
            returnToLobby?: boolean;
          }
        | undefined,
      ack?: AckFn
    ) => {
      const meta = socketMeta.get(socket.id);
      if (!meta || meta.role !== 'host') {
        ack?.({ ok: false, error: 'Not a host socket.' });
        return;
      }
      const room = rooms.get(meta.roomCode);
      if (!room) {
        ack?.({ ok: false, error: 'Room not found.' });
        return;
      }
      clearAiTimer(room.roomCode);
      clearBlitzTimer(room.roomCode);
      const result = payload?.returnToLobby
        ? returnToLobby(room, payload?.extraSalt, payload?.extraPepper, payload?.modifiers)
        : restartGame(room, payload?.extraSalt, payload?.extraPepper, payload?.modifiers);
      if (!result.ok) {
        ack?.({ ok: false, error: result.error });
        return;
      }
      emitRoomSync(room, result.notification);
      ack?.({ ok: true });
    }
  );

  socket.on('host:nextRound', (ack?: AckFn) => {
    const meta = socketMeta.get(socket.id);
    if (!meta || meta.role !== 'host') {
      ack?.({ ok: false, error: 'Not a host socket.' });
      return;
    }
    const room = rooms.get(meta.roomCode);
    if (!room) {
      ack?.({ ok: false, error: 'Room not found.' });
      return;
    }
    clearAiTimer(room.roomCode);
    clearBlitzTimer(room.roomCode);
    if (room.status === 'GAME_END' && room.tournament?.active && !room.tournament.championIds.length) {
      if (room.tournament.draftPending) {
        ack?.({ ok: false, error: 'Pick a drafted rule for the next game first.' });
        return;
      }
      room.tournament.gameNumber += 1;
      const result = restartGame(room, undefined, undefined, undefined, true);
      if (!result.ok) {
        ack?.({ ok: false, error: result.error });
        return;
      }
      emitRoomSync(room, result.notification, result.soundEvents, result.banter);
      ack?.({ ok: true });
      return;
    }
    const result = room.status === 'GAME_END' ? restartGame(room) : startNextRound(room);
    if (!result.ok) {
      ack?.({ ok: false, error: result.error });
      return;
    }
    emitRoomSync(room, result.notification, result.soundEvents, result.banter);
    ack?.({ ok: true });
  });

  socket.on(
    'player:joinRoom',
    (
      payload: { roomCode: string; playerName: string; playerId?: string | null },
      ack?: AckFn
    ) => {
      const code = (payload?.roomCode ?? '').trim().toUpperCase();
      const room = rooms.get(code);
      if (!room) {
        ack?.({ ok: false, error: `Room "${code}" was not found.` });
        return;
      }

      const res = joinOrReconnectPlayer(room, {
        playerName: payload.playerName ?? '',
        playerId: payload.playerId ?? null,
        socketId: socket.id,
      });

      if (!res.ok) {
        ack?.({ ok: false, error: res.error });
        return;
      }

      // If previous socket was attached to this player, clean its old room meta
      socket.join(`room:${code}`);
      socketMeta.set(socket.id, { roomCode: code, role: 'player', playerId: res.player.id });

      emitRoomSync(room, res.notification);
      ack?.({
        ok: true,
        roomCode: code,
        playerId: res.player.id,
        playerName: res.player.name,
        reconnected: res.reconnected,
      });
    }
  );

  function withPlayer(ack: AckFn | undefined, fn: (room: RoomState, playerId: string) => ReturnType<typeof drawFromDeck>) {
    const meta = socketMeta.get(socket.id);
    if (!meta || meta.role !== 'player' || !meta.playerId) {
      ack?.({ ok: false, error: 'Not joined as a player.' });
      return;
    }
    const room = rooms.get(meta.roomCode);
    if (!room) {
      ack?.({ ok: false, error: 'Room not found.' });
      return;
    }
    const result = fn(room, meta.playerId);
    if (!result.ok) {
      ack?.({ ok: false, error: result.error });
      return;
    }
    emitRoomSync(room, result.notification, result.soundEvents, result.banter);
    ack?.({ ok: true });
  }

  socket.on('player:drawFromDeck', (ack?: AckFn) => {
    withPlayer(ack, (room, playerId) => drawFromDeck(room, playerId));
  });

  socket.on(
    'player:keepDrawnCard',
    (payload: { keepCardId: string; discardPile: PileId }, ack?: AckFn) => {
      withPlayer(ack, (room, playerId) =>
        keepDrawnCard(room, playerId, payload.keepCardId, payload.discardPile)
      );
    }
  );

  socket.on('player:drawFromDiscard', (payload: { pile: PileId }, ack?: AckFn) => {
    withPlayer(ack, (room, playerId) => drawFromDiscard(room, playerId, payload.pile));
  });

  socket.on('player:playDuo', (payload: { cardIds: string[] }, ack?: AckFn) => {
    withPlayer(ack, (room, playerId) => playDuo(room, playerId, payload.cardIds));
  });

  socket.on('player:resolveLobster', (payload: { chosenCardId: string }, ack?: AckFn) => {
    withPlayer(ack, (room, playerId) => resolveLobster(room, playerId, payload.chosenCardId));
  });

  socket.on('player:selectCrabPile', (payload: { pile: PileId }, ack?: AckFn) => {
    withPlayer(ack, (room, playerId) => selectCrabPile(room, playerId, payload.pile));
  });

  socket.on(
    'player:resolveCrab',
    (payload: { pile: PileId; chosenCardId: string }, ack?: AckFn) => {
      withPlayer(ack, (room, playerId) =>
        resolveCrab(room, playerId, payload.pile, payload.chosenCardId)
      );
    }
  );

  socket.on('player:selectStealTarget', (payload: { targetPlayerId: string }, ack?: AckFn) => {
    withPlayer(ack, (room, playerId) =>
      selectStealTarget(room, playerId, payload.targetPlayerId)
    );
  });

  socket.on(
    'player:resolveSharkSwimmer',
    (payload: { targetPlayerId: string; stealToken?: string }, ack?: AckFn) => {
      withPlayer(ack, (room, playerId) =>
        resolveSharkSwimmer(room, playerId, payload.targetPlayerId, payload.stealToken)
      );
    }
  );

  socket.on(
    'player:resolveWaterRodeoSwimmer',
    (payload: { giveCardId: string; stealToken: string }, ack?: AckFn) => {
      withPlayer(ack, (room, playerId) =>
        resolveWaterRodeoSwimmer(room, playerId, payload.giveCardId, payload.stealToken)
      );
    }
  );

  socket.on(
    'player:resolveWaterRodeoShark',
    (payload: { targetPlayerId: string; duoId: string }, ack?: AckFn) => {
      withPlayer(ack, (room, playerId) =>
        resolveWaterRodeoShark(room, playerId, payload.targetPlayerId, payload.duoId)
      );
    }
  );

  socket.on('player:activateCoralReef', (payload: { shellCardId: string }, ack?: AckFn) => {
    withPlayer(ack, (room, playerId) =>
      activateCoralReef(room, playerId, payload.shellCardId)
    );
  });

  socket.on('player:resolveAngelfish', (payload: { pile: PileId | null }, ack?: AckFn) => {
    withPlayer(ack, (room, playerId) => resolveAngelfish(room, playerId, payload.pile));
  });

  socket.on(
    'player:endTurn',
    (payload: { action: 'PASS' | 'STOP' | 'LAST_CHANCE' }, ack?: AckFn) => {
      withPlayer(ack, (room, playerId) => endTurn(room, playerId, payload.action));
    }
  );

  socket.on('disconnect', (reason) => {
    const meta = socketMeta.get(socket.id);
    console.log(
      `[socket] disconnected id=${socket.id} role=${meta?.role ?? 'unknown'} reason=${reason}`
    );
    socketMeta.delete(socket.id);
    if (!meta) return;
    const room = rooms.get(meta.roomCode);
    if (!room) return;
    if (meta.role === 'host') {
      if (room.hostSocketId === socket.id) {
        room.hostSocketId = null;
      }
      return;
    }
    const disconnected = disconnectPlayerSocket(room, socket.id);
    if (disconnected) {
      emitRoomSync(room);
    }
  });
});

server.listen(PORT, '0.0.0.0', () => {
  const displayPort = isProdStatic ? PORT : CLIENT_PORT;
  console.log('\n🌊 Sea Salt & Paper Server Ready!');
  console.log(`   API / Socket : http://localhost:${PORT}`);
  console.log(`   Host (Local) : http://localhost:${displayPort}/host`);
  console.log(`   Host (LAN)   : http://${LOCAL_IP}:${displayPort}/host\n`);
});
