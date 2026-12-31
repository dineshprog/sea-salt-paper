import crypto from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import { reshuffleCardArtworks } from './splendor/cards-data.js';
import {
  GAME_MODES,
  createGameState,
  executeChooseDraftPower,
  executeChooseNoble,
  executeDiscardTokens,
  executePassTurn,
  executePurchaseCard,
  executeReserveCard,
  executeTakeDistinctTokens,
  executeTakePairTokens,
} from './splendor/engine.js';
import {
  computeAiDiscard,
  computeAiDraftChoice,
  computeAiMove,
  computeAiNobleChoice,
} from './splendor/ai.js';

type AckFn = (res: Record<string, unknown>) => void;

interface SplendorOnlineSeat {
  playerId: string; // 'p_1' .. 'p_4' matching engine.js
  playerToken: string; // secret token persisted in browser localStorage for reconnects
  name: string;
  socketId: string | null;
  connected: boolean;
  isHost: boolean;
}

interface SplendorOnlineRoom {
  roomId: string;
  joinBaseUrl: string;
  playerCount: number;
  timerSec: number;
  targetPoints: number;
  gameMode: string;
  powersRule: 'none' | 'feats' | 'draft_every_4_rounds';
  players: SplendorOnlineSeat[];
  state: any | null;
  lastActivityAt: number;
}

const MODES_MAP = GAME_MODES as Record<string, any>;

function normalizePowersRule(raw: unknown, gameMode: string): 'none' | 'feats' | 'draft_every_4_rounds' {
  if (raw === 'nobles' || raw === 'feats') return 'feats';
  if (raw === 'draft_every_4_rounds') return 'draft_every_4_rounds';
  if (raw === 'none') {
    return gameMode === 'super_powers' ? 'draft_every_4_rounds' : 'none';
  }
  return gameMode === 'super_powers' ? 'draft_every_4_rounds' : 'none';
}

function summarizePlayers(room: SplendorOnlineRoom) {
  return room.players.map((p) => ({
    id: p.playerId,
    name: p.name,
    isHost: p.isHost,
    connected: p.connected,
  }));
}

function getActingPlayerIndex(state: any): number {
  if (!state || state.status === 'completed') return -1;
  if (state.pendingPowerDraft) return state.pendingPowerDraft.choosingPlayerIndex;
  if (state.pendingDiscard) {
    return state.players.findIndex((p: any) => p.id === state.pendingDiscard.playerId);
  }
  if (state.pendingNobleChoice) {
    return state.players.findIndex((p: any) => p.id === state.pendingNobleChoice.playerId);
  }
  return state.activePlayerIndex;
}

function startMatch(room: SplendorOnlineRoom) {
  reshuffleCardArtworks();
  room.state = createGameState({
    playerNames: room.players.map((p) => p.name),
    aiConfigs: room.players.map(() => null),
    timeLimitSeconds: room.timerSec,
    targetPoints: room.targetPoints,
    gameMode: room.gameMode,
    powersRule: room.powersRule,
    enableSuperPowers: room.powersRule !== 'none',
  });
  room.lastActivityAt = Date.now();
}

export function attachSplendorSocket(
  io: Server,
  getJoinBaseUrl?: (socket?: Socket) => string
) {
  const nsp = io.of('/splendor');
  const rooms = new Map<string, SplendorOnlineRoom>();
  const socketMeta = new Map<string, { roomId: string; playerToken: string }>();

  // Cleanup idle rooms after 6 hours
  setInterval(() => {
    const cutoff = Date.now() - 6 * 60 * 60 * 1000;
    for (const [id, room] of rooms.entries()) {
      if (room.lastActivityAt < cutoff) rooms.delete(id);
    }
  }, 15 * 60 * 1000);

  function leaveSeat(socket: Socket, removeInLobby: boolean) {
    const meta = socketMeta.get(socket.id);
    socketMeta.delete(socket.id);
    if (!meta) return;
    const room = rooms.get(meta.roomId);
    if (!room) return;
    const idx = room.players.findIndex((p) => p.playerToken === meta.playerToken);
    if (idx === -1) return;
    const seat = room.players[idx];
    if (seat.socketId !== socket.id) return;

    socket.leave(`splendor:${room.roomId}`);
    seat.socketId = null;
    seat.connected = false;
    room.lastActivityAt = Date.now();

    if (removeInLobby && !room.state) {
      room.players.splice(idx, 1);
      if (seat.isHost && room.players.length > 0) {
        room.players[0].isHost = true;
      }
      if (room.players.length === 0) {
        rooms.delete(room.roomId);
        return;
      }
    }

    nsp.to(`splendor:${room.roomId}`).emit('player_left', {
      playerId: seat.playerId,
      name: seat.name,
      players: summarizePlayers(room),
      removed: Boolean(removeInLobby && !room.state),
    });

    if (!room.state && room.players.every((p) => !p.connected)) {
      rooms.delete(room.roomId);
    }
  }

  nsp.on('connection', (socket) => {
    console.log(
      `[splendor] connected id=${socket.id} ip=${socket.handshake.address} transport=${socket.conn.transport.name}`
    );

    socket.on(
      'splendor:joinRoom',
      (
        payload: {
          roomId: string;
          playerName?: string;
          playerToken?: string | null;
          playerCount?: number;
          timerSec?: number;
          targetPoints?: number;
          gameMode?: string;
          powersRule?: string;
        },
        ack?: AckFn
      ) => {
        const roomId = String(payload?.roomId ?? '')
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9_-]/g, '')
          .slice(0, 12);
        if (!roomId) {
          ack?.({ ok: false, error: 'Please enter a valid room code.' });
          return;
        }
        const playerName = String(payload?.playerName ?? '').trim().slice(0, 20) || 'Merchant';
        const gameMode =
          typeof payload?.gameMode === 'string' && MODES_MAP[payload.gameMode]
            ? payload.gameMode
            : 'classic';

        let room = rooms.get(roomId);
        if (!room) {
          const playerCount = Math.max(2, Math.min(4, Number(payload?.playerCount) || 2));
          const timerSec = Math.max(0, Math.min(300, Number(payload?.timerSec ?? 60) || 0));
          const targetPoints = Math.max(10, Math.min(35, Number(payload?.targetPoints) || 15));
          const powersRule = normalizePowersRule(payload?.powersRule, gameMode);
          room = {
            roomId,
            joinBaseUrl: getJoinBaseUrl?.(socket) ?? '',
            playerCount,
            timerSec,
            targetPoints,
            gameMode,
            powersRule,
            players: [],
            state: null,
            lastActivityAt: Date.now(),
          };
          rooms.set(roomId, room);
        }

        // Reconnect by saved token
        let seat: SplendorOnlineSeat | undefined;
        let reconnected = false;
        if (payload?.playerToken) {
          seat = room.players.find((p) => p.playerToken === payload.playerToken);
          if (seat) {
            reconnected = true;
            seat.socketId = socket.id;
            seat.connected = true;
            if (!room.state && playerName) {
              seat.name = playerName;
            }
          }
        }

        if (!seat) {
          if (room.state) {
            ack?.({ ok: false, error: `Room #${roomId} has already started.` });
            return;
          }
          const usedIds = new Set(room.players.map((p) => p.playerId));
          let assignedId: string | null = null;
          for (let i = 1; i <= room.playerCount; i++) {
            const candidate = `p_${i}`;
            if (!usedIds.has(candidate)) {
              assignedId = candidate;
              break;
            }
          }
          if (!assignedId) {
            ack?.({
              ok: false,
              error: `Room #${roomId} is already full (${room.playerCount}/${room.playerCount}).`,
            });
            return;
          }
          seat = {
            playerId: assignedId,
            playerToken: crypto.randomUUID(),
            name: playerName,
            socketId: socket.id,
            connected: true,
            isHost: room.players.length === 0 || assignedId === 'p_1',
          };
          room.players.push(seat);
        }

        room.players.sort((a, b) => a.playerId.localeCompare(b.playerId));
        room.lastActivityAt = Date.now();

        socket.join(`splendor:${roomId}`);
        socketMeta.set(socket.id, { roomId, playerToken: seat.playerToken });

        const playersSummary = summarizePlayers(room);
        const baseUrl = room.joinBaseUrl || getJoinBaseUrl?.(socket) || '';
        const joinUrl = baseUrl
          ? `${baseUrl}/splendor/?room=${encodeURIComponent(roomId)}`
          : '';
        const joinedPayload = {
          roomId,
          joinUrl,
          playerId: seat.playerId,
          playerToken: seat.playerToken,
          isHost: seat.isHost,
          playerCount: room.playerCount,
          timerSec: room.timerSec,
          targetPoints: room.targetPoints,
          gameMode: room.gameMode,
          powersRule: room.powersRule,
          players: playersSummary,
          state: room.state,
          reconnected,
        };

        socket.emit('room_joined', joinedPayload);
        socket.to(`splendor:${roomId}`).emit('player_joined', {
          roomId,
          playerCount: room.playerCount,
          targetPoints: room.targetPoints,
          gameMode: room.gameMode,
          powersRule: room.powersRule,
          players: playersSummary,
          newPlayer: { id: seat.playerId, name: seat.name },
          reconnected,
        });

        ack?.({ ok: true, ...joinedPayload });

        // Auto-start when room fills to configured player count
        if (!room.state && room.players.length >= room.playerCount) {
          startMatch(room);
          nsp.to(`splendor:${roomId}`).emit('game_start', { state: room.state });
        }
      }
    );

    socket.on('splendor:startGame', (ack?: AckFn) => {
      const meta = socketMeta.get(socket.id);
      const room = meta ? rooms.get(meta.roomId) : undefined;
      const seat = room?.players.find((p) => p.playerToken === meta?.playerToken);
      if (!room || !seat) {
        ack?.({ ok: false, error: 'Not in a room.' });
        return;
      }
      if (!seat.isHost) {
        ack?.({ ok: false, error: 'Only the room host can start early.' });
        return;
      }
      if (room.state) {
        ack?.({ ok: false, error: 'Game already started.' });
        return;
      }
      if (room.players.length < 2) {
        ack?.({ ok: false, error: 'Need at least 2 players to start.' });
        return;
      }
      startMatch(room);
      nsp.to(`splendor:${room.roomId}`).emit('game_start', { state: room.state });
      ack?.({ ok: true });
    });

    socket.on('splendor:action', (payload: Record<string, any>, ack?: AckFn) => {
      const meta = socketMeta.get(socket.id);
      const room = meta ? rooms.get(meta.roomId) : undefined;
      const seat = room?.players.find((p) => p.playerToken === meta?.playerToken);
      if (!room || !seat || !room.state) {
        ack?.({ ok: false, error: 'No active game found.' });
        return;
      }
      const state = room.state;
      const pIdx = state.players.findIndex((p: any) => p.id === seat.playerId);
      if (pIdx === -1) {
        ack?.({ ok: false, error: 'Player seat not found.' });
        return;
      }

      const type = String(payload?.type ?? '');
      try {
        if (type === 'rename') {
          const newName = String(payload?.newName ?? '').trim().slice(0, 20);
          if (!newName) throw new Error('Name cannot be empty.');
          const oldName = state.players[pIdx].name;
          seat.name = newName;
          state.players[pIdx].name = newName;
          state.moveLog?.push({
            turn: (state.turnIndex ?? 0) + 1,
            round: state.roundIndex,
            playerId: seat.playerId,
            playerName: newName,
            actionType: 'rename',
            description: `Merchant '${oldName}' is now known as '${newName}'.`,
            timestamp: Date.now(),
          });
          room.lastActivityAt = Date.now();
          const action = { type: 'rename', playerIndex: pIdx, summary: `${oldName} renamed to ${newName}` };
          nsp.to(`splendor:${room.roomId}`).emit('state_sync', { state, action });
          ack?.({ ok: true, state });
          return;
        }

        const actingIdx = getActingPlayerIndex(state);
        if (actingIdx !== pIdx) {
          throw new Error('It is not your turn right now.');
        }

        let summary = `${seat.name} played`;
        let actionMeta: Record<string, unknown> = { type, playerIndex: pIdx };

        switch (type) {
          case 'take_distinct': {
            const colors = Array.isArray(payload?.colors) ? payload.colors : [];
            executeTakeDistinctTokens(state, pIdx, colors);
            summary = `${seat.name} took ${colors.length} gems`;
            actionMeta = { type, playerIndex: pIdx, colors, summary };
            break;
          }
          case 'take_pair': {
            const color = String(payload?.color ?? '');
            executeTakePairTokens(state, pIdx, color);
            summary = `${seat.name} took 2 ${color} gems`;
            actionMeta = { type, playerIndex: pIdx, color, summary };
            break;
          }
          case 'reserve': {
            const opts = payload?.opts ?? {};
            executeReserveCard(state, pIdx, opts);
            summary = `${seat.name} reserved a card`;
            actionMeta = { type, playerIndex: pIdx, opts, summary };
            break;
          }
          case 'purchase': {
            const cardId = String(payload?.cardId ?? '');
            executePurchaseCard(state, pIdx, cardId);
            summary = `${seat.name} purchased a card`;
            actionMeta = { type, playerIndex: pIdx, cardId, summary };
            break;
          }
          case 'discard': {
            executeDiscardTokens(state, pIdx, payload?.discardMap ?? {});
            summary = `${seat.name} discarded excess tokens`;
            actionMeta = { type, playerIndex: pIdx, summary };
            break;
          }
          case 'noble': {
            const nobleId = String(payload?.nobleId ?? '');
            executeChooseNoble(state, pIdx, nobleId);
            summary = `Noble visited ${seat.name} (+3 PTS)`;
            actionMeta = { type, playerIndex: pIdx, nobleId, summary };
            break;
          }
          case 'draft_power': {
            const powerId = String(payload?.chosenPowerId ?? '');
            executeChooseDraftPower(state, pIdx, powerId);
            summary = `${seat.name} drafted an arcane power`;
            actionMeta = { type, playerIndex: pIdx, chosenPowerId: powerId, summary };
            break;
          }
          case 'pass': {
            executePassTurn(state, pIdx);
            summary = `${seat.name} passed the turn`;
            actionMeta = { type, playerIndex: pIdx, summary };
            break;
          }
          default:
            throw new Error(`Unknown action type: ${type}`);
        }

        room.lastActivityAt = Date.now();
        nsp.to(`splendor:${room.roomId}`).emit('state_sync', { state, action: actionMeta });
        ack?.({ ok: true, state, action: actionMeta });
      } catch (err) {
        ack?.({ ok: false, error: err instanceof Error ? err.message : 'Invalid move.' });
      }
    });

    socket.on('splendor:timeout', (ack?: AckFn) => {
      const meta = socketMeta.get(socket.id);
      const room = meta ? rooms.get(meta.roomId) : undefined;
      if (!room || !room.state || room.state.status === 'completed') {
        ack?.({ ok: false });
        return;
      }
      const state = room.state;
      if (state.turnDeadline && Date.now() + 1500 < state.turnDeadline) {
        ack?.({ ok: false, error: 'Turn timer has not expired.' });
        return;
      }
      const pIdx = getActingPlayerIndex(state);
      if (pIdx < 0) {
        ack?.({ ok: false });
        return;
      }
      const activeName = state.players[pIdx]?.name ?? 'Player';
      try {
        if (state.pendingPowerDraft) {
          const pick =
            computeAiDraftChoice(state, pIdx, state.pendingPowerDraft.cards) ??
            state.pendingPowerDraft.cards[0];
          executeChooseDraftPower(state, pIdx, pick);
        } else if (state.pendingDiscard) {
          const discardMap = computeAiDiscard(state, pIdx, state.pendingDiscard.excessCount);
          executeDiscardTokens(state, pIdx, discardMap);
        } else if (state.pendingNobleChoice) {
          const nobleId = computeAiNobleChoice(state, pIdx, state.pendingNobleChoice.nobleIds);
          executeChooseNoble(state, pIdx, nobleId);
        } else {
          const move: any = computeAiMove(state, pIdx);
          if (move?.type === 'take_distinct') executeTakeDistinctTokens(state, pIdx, move.colors);
          else if (move?.type === 'take_pair') executeTakePairTokens(state, pIdx, move.color);
          else if (move?.type === 'purchase') executePurchaseCard(state, pIdx, move.cardId, move);
          else if (move?.type === 'reserve') executeReserveCard(state, pIdx, move);
          else executePassTurn(state, pIdx);
        }
        room.lastActivityAt = Date.now();
        nsp.to(`splendor:${room.roomId}`).emit('state_sync', {
          state,
          action: { type: 'timeout', playerIndex: pIdx, summary: `${activeName}'s turn timed out` },
        });
        ack?.({ ok: true });
      } catch {
        ack?.({ ok: false });
      }
    });

    socket.on('splendor:sendEmote', (payload: { text?: string }, ack?: AckFn) => {
      const meta = socketMeta.get(socket.id);
      const room = meta ? rooms.get(meta.roomId) : undefined;
      const seat = room?.players.find((p) => p.playerToken === meta?.playerToken);
      const text = String(payload?.text ?? '').trim().slice(0, 60);
      if (!room || !seat || !text) {
        ack?.({ ok: false });
        return;
      }
      nsp.to(`splendor:${room.roomId}`).emit('remote_emote', {
        senderName: seat.name,
        text,
      });
      ack?.({ ok: true });
    });

    socket.on('splendor:leaveRoom', (ack?: AckFn) => {
      leaveSeat(socket, true);
      ack?.({ ok: true });
    });

    socket.on('disconnect', (reason) => {
      const meta = socketMeta.get(socket.id);
      console.log(
        `[splendor] disconnected id=${socket.id} room=${meta?.roomId ?? '-'} reason=${reason}`
      );
      leaveSeat(socket, false);
    });
  });

  return nsp;
}
