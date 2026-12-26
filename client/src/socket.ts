import Peer, { DataConnection } from 'peerjs';
import { runSingleAiStep } from './engine/aiPlayer';
import {
  RoomState,
  activateCoralReef,
  addBotPlayer,
  createRoom,
  disconnectPlayerSocket,
  drawFromDeck,
  drawFromDiscard,
  endTurn,
  generateRoomCode,
  getPrivatePlayerState,
  getPublicGameState,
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
  restartGame,
  returnToLobby,
  selectCrabPile,
  selectStealTarget,
  setRoomOptions,
  startGame,
  startNextRound,
} from './engine/gameEngine';
import { randomId } from './engine/id';
import { ActionResult, BanterMessage, PileId, SoundEvent } from './types';

type Listener = (data: never) => void;
type AckFn = (res: any) => void;

const PEER_PREFIX = 'ssp-game-v1-';
const PEER_CONFIG = {
  config: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
    ],
  },
};

function getJoinBaseUrl(): string {
  const url = new URL(window.location.href);
  const path = url.pathname.replace(/\/+$/, '');
  return `${url.origin}${path}`;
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

interface RpcMessage {
  kind: 'rpc';
  id: string;
  event: string;
  payload?: unknown;
}

interface AckMessage {
  kind: 'ack';
  id: string;
  res: Record<string, unknown>;
}

interface EventMessage {
  kind: 'event';
  event: string;
  data: unknown;
}

type WireMessage = RpcMessage | AckMessage | EventMessage;

/**
 * 100% browser-only transport implementing the same `.on` / `.off` / `.emit` / `.connected`
 * contract as socket.io-client:
 *  - Host tab runs the authoritative game engine in memory + accepts phone connections via PeerJS (WebRTC).
 *  - Player tabs connect directly to the Host tab via PeerJS DataChannel.
 *  - Solo vs AI mode runs entirely in memory with zero network/signaling dependency.
 */
class BrowserGameTransport {
  public connected = true;

  private listeners = new Map<string, Set<Listener>>();
  private hostPeer: Peer | null = null;
  private hostRoom: RoomState | null = null;
  private hostConns = new Map<string, DataConnection>();
  private aiTimer: number | null = null;

  private clientPeer: Peer | null = null;
  private clientConn: DataConnection | null = null;
  private clientRoomCode: string | null = null;
  private pendingAcks = new Map<string, AckFn>();

  private isLocalSolo = false;
  private localPlayerId: string | null = null;

  public on(event: string, listener: (...args: any[]) => void): void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(listener as Listener);
  }

  public off(event: string, listener: (...args: any[]) => void): void {
    this.listeners.get(event)?.delete(listener as Listener);
  }

  private fireLocal(event: string, data?: unknown): void {
    const set = this.listeners.get(event);
    if (!set) return;
    for (const fn of set) {
      fn(data as never);
    }
  }

  private setConnected(val: boolean): void {
    if (this.connected === val) return;
    this.connected = val;
    this.fireLocal(val ? 'connect' : 'disconnect');
  }

  private clearAiTimer(): void {
    if (this.aiTimer !== null) {
      window.clearTimeout(this.aiTimer);
      this.aiTimer = null;
    }
  }

  public teardown(): void {
    this.clearAiTimer();
    this.hostConns.forEach((c) => {
      try {
        c.close();
      } catch {
        // ignore
      }
    });
    this.hostConns.clear();
    if (this.hostPeer) {
      this.hostPeer.destroy();
      this.hostPeer = null;
    }
    if (this.clientConn) {
      this.clientConn.close();
      this.clientConn = null;
    }
    if (this.clientPeer) {
      this.clientPeer.destroy();
      this.clientPeer = null;
    }
    this.hostRoom = null;
    this.clientRoomCode = null;
    this.isLocalSolo = false;
    this.localPlayerId = null;
    this.pendingAcks.clear();
  }

  private sendToConn(conn: DataConnection | undefined, msg: EventMessage | AckMessage): void {
    if (conn && conn.open) {
      try {
        conn.send(msg);
      } catch {
        // ignore send errors on closing channels
      }
    }
  }

  private broadcastRoomEvent(event: string, data: unknown): void {
    this.fireLocal(event, data);
    for (const conn of this.hostConns.values()) {
      this.sendToConn(conn, { kind: 'event', event, data });
    }
  }

  private emitSoundEvents(room: RoomState, soundEvents?: SoundEvent[]): void {
    if (!soundEvents || soundEvents.length === 0) return;
    for (const ev of soundEvents) {
      if (ev.target === 'room') {
        this.broadcastRoomEvent('game:sound', { sound: ev.sound });
      } else if (ev.target === 'host') {
        this.fireLocal('game:sound', { sound: ev.sound });
      } else {
        if (this.isLocalSolo && ev.target === this.localPlayerId) {
          this.fireLocal('game:sound', { sound: ev.sound });
        } else {
          const targetPlayer = room.players.find((p) => p.id === ev.target);
          if (targetPlayer?.socketId) {
            this.sendToConn(this.hostConns.get(targetPlayer.socketId), {
              kind: 'event',
              event: 'game:sound',
              data: { sound: ev.sound },
            });
          }
        }
      }
    }
  }

  private emitBanter(banter?: (BanterMessage | null | undefined)[]): void {
    if (!banter || banter.length === 0) return;
    const clean = banter.filter((b): b is BanterMessage => Boolean(b));
    clean.forEach((msg, idx) => {
      if (idx === 0) {
        this.broadcastRoomEvent('game:banter', msg);
      } else {
        window.setTimeout(() => {
          this.broadcastRoomEvent('game:banter', msg);
        }, idx * 850);
      }
    });
  }

  private scheduleAiIfNeeded(room: RoomState, delayMs?: number): void {
    this.clearAiTimer();
    if (room.status !== 'PLAYING') return;
    const current = room.players[room.currentTurnIndex];
    if (!current || !current.isBot) return;

    const wait = delayMs ?? humanThinkDelayMs(room);
    this.aiTimer = window.setTimeout(() => {
      this.aiTimer = null;
      if (!this.hostRoom || this.hostRoom !== room || room.status !== 'PLAYING') return;
      const active = room.players[room.currentTurnIndex];
      if (!active || !active.isBot) return;

      const result = runSingleAiStep(room);
      if (!result || !result.ok) return;
      const hasDramaticSound = Boolean(result.soundEvents && result.soundEvents.length > 0);
      this.syncHostRoom(
        room,
        result.notification,
        result.soundEvents,
        result.banter,
        humanThinkDelayMs(room, hasDramaticSound)
      );
    }, wait);
  }

  private syncHostRoom(
    room: RoomState,
    notification?: ActionResult['notification'],
    soundEvents?: SoundEvent[],
    banter?: (BanterMessage | null | undefined)[],
    aiDelayMs?: number
  ): void {
    this.fireLocal('host:stateUpdate', getPublicGameState(room));
    for (const player of room.players) {
      const priv = getPrivatePlayerState(room, player.id);
      if (!priv) continue;
      if (this.isLocalSolo && player.id === this.localPlayerId) {
        this.fireLocal('player:privateState', priv);
      } else if (player.socketId) {
        this.sendToConn(this.hostConns.get(player.socketId), {
          kind: 'event',
          event: 'player:privateState',
          data: priv,
        });
      }
    }
    if (notification) {
      this.broadcastRoomEvent('game:notification', notification);
    }
    this.emitSoundEvents(room, soundEvents);
    this.emitBanter(banter);
    this.scheduleAiIfNeeded(room, aiDelayMs);
  }

  private executePlayerRpc(
    room: RoomState,
    playerId: string,
    event: string,
    payload: Record<string, any> | undefined
  ): Record<string, unknown> {
    let result: ActionResult;
    switch (event) {
      case 'player:drawFromDeck':
        result = drawFromDeck(room, playerId);
        break;
      case 'player:keepDrawnCard':
        result = keepDrawnCard(room, playerId, payload?.keepCardId, payload?.discardPile as PileId);
        break;
      case 'player:drawFromDiscard':
        result = drawFromDiscard(room, playerId, payload?.pile as PileId);
        break;
      case 'player:playDuo':
        result = playDuo(room, playerId, payload?.cardIds ?? []);
        break;
      case 'player:selectCrabPile':
        result = selectCrabPile(room, playerId, payload?.pile as PileId);
        break;
      case 'player:resolveCrab':
        result = resolveCrab(room, playerId, payload?.pile as PileId, payload?.chosenCardId);
        break;
      case 'player:selectStealTarget':
        result = selectStealTarget(room, playerId, payload?.targetPlayerId);
        break;
      case 'player:resolveSharkSwimmer':
        result = resolveSharkSwimmer(room, playerId, payload?.targetPlayerId, payload?.stealToken);
        break;
      case 'player:resolveLobster':
        result = resolveLobster(room, playerId, payload?.chosenCardId);
        break;
      case 'player:resolveWaterRodeoSwimmer':
        result = resolveWaterRodeoSwimmer(room, playerId, payload?.giveCardId, payload?.stealToken);
        break;
      case 'player:resolveWaterRodeoShark':
        result = resolveWaterRodeoShark(room, playerId, payload?.targetPlayerId, payload?.duoId);
        break;
      case 'player:activateCoralReef':
        result = activateCoralReef(room, playerId, payload?.shellCardId);
        break;
      case 'player:resolveAngelfish':
        result = resolveAngelfish(room, playerId, payload?.pile ?? null);
        break;
      case 'player:endTurn':
        result = endTurn(room, playerId, payload?.action);
        break;
      default:
        return { ok: false, error: `Unknown action: ${event}` };
    }

    if (!result.ok) {
      return { ok: false, error: result.error };
    }
    this.syncHostRoom(room, result.notification, result.soundEvents, result.banter);
    return { ok: true };
  }

  private setupHostPeer(requestedCode: string | undefined, attempt: number, ack?: AckFn): void {
    const code = requestedCode ?? generateRoomCode(new Set());
    const peerId = `${PEER_PREFIX}${code}`;

    if (this.hostPeer) {
      this.hostPeer.destroy();
      this.hostPeer = null;
    }

    const peer = new Peer(peerId, PEER_CONFIG);
    this.hostPeer = peer;
    let opened = false;

    const createAndPublish = (isPeerReady: boolean) => {
      this.isLocalSolo = false;
      this.localPlayerId = null;
      const room = createRoom(code, getJoinBaseUrl(), 'host-local');
      this.hostRoom = room;
      this.setConnected(isPeerReady);
      const pub = getPublicGameState(room);
      this.fireLocal('host:stateUpdate', pub);
      ack?.({ ok: true, roomCode: code, joinUrl: pub.joinUrl, reconnected: false });
    };

    peer.on('open', () => {
      opened = true;
      createAndPublish(true);
    });

    peer.on('connection', (conn) => {
      const connId = conn.peer;
      this.hostConns.set(connId, conn);

      conn.on('data', (raw) => {
        const msg = raw as WireMessage;
        if (!msg || msg.kind !== 'rpc' || !this.hostRoom) return;
        const room = this.hostRoom;

        if (msg.event === 'player:joinRoom') {
          const p = (msg.payload ?? {}) as {
            roomCode?: string;
            playerName?: string;
            playerId?: string | null;
          };
          const res = joinOrReconnectPlayer(room, {
            playerName: p.playerName ?? '',
            playerId: p.playerId ?? null,
            socketId: connId,
          });
          if (!res.ok) {
            this.sendToConn(conn, { kind: 'ack', id: msg.id, res: { ok: false, error: res.error } });
            return;
          }
          this.sendToConn(conn, {
            kind: 'ack',
            id: msg.id,
            res: {
              ok: true,
              roomCode: room.roomCode,
              playerId: res.player.id,
              playerName: res.player.name,
              reconnected: res.reconnected,
            },
          });
          this.syncHostRoom(room, res.notification);
          return;
        }

        const player = room.players.find((pl) => pl.socketId === connId);
        if (!player) {
          this.sendToConn(conn, {
            kind: 'ack',
            id: msg.id,
            res: { ok: false, error: 'Not joined as a player.' },
          });
          return;
        }
        const ackRes = this.executePlayerRpc(
          room,
          player.id,
          msg.event,
          msg.payload as Record<string, any>
        );
        this.sendToConn(conn, { kind: 'ack', id: msg.id, res: ackRes });
      });

      conn.on('close', () => {
        this.hostConns.delete(connId);
        if (this.hostRoom) {
          const disc = disconnectPlayerSocket(this.hostRoom, connId);
          if (disc) this.syncHostRoom(this.hostRoom);
        }
      });
    });

    peer.on('error', (err: { type?: string }) => {
      if (!opened && err?.type === 'unavailable-id' && attempt < 5) {
        this.setupHostPeer(undefined, attempt + 1, ack);
        return;
      }
      if (!opened) {
        // Still allow hosting locally with AI even if WebRTC signaling is offline!
        createAndPublish(false);
      }
    });

    peer.on('disconnected', () => {
      this.setConnected(false);
      try {
        peer.reconnect();
      } catch {
        // ignore
      }
    });
  }

  public startSoloGame(opts: {
    playerName: string;
    botCount: number;
    extraSalt: boolean;
    extraPepper: boolean;
  }): { ok: boolean; error?: string; playerId?: string } {
    this.teardown();
    this.isLocalSolo = true;
    const room = createRoom('SOLO', getJoinBaseUrl(), 'host-local');
    this.hostRoom = room;
    setRoomOptions(room, { extraSalt: opts.extraSalt, extraPepper: opts.extraPepper });

    const human = joinOrReconnectPlayer(room, {
      playerName: opts.playerName.trim() || 'You',
      socketId: 'solo-human',
    });
    if (!human.ok) return { ok: false, error: human.error };
    this.localPlayerId = human.player.id;

    const count = Math.max(1, Math.min(3, opts.botCount));
    const greetings: BanterMessage[] = [];
    for (let i = 0; i < count; i++) {
      const botRes = addBotPlayer(room);
      if (botRes.ok && botRes.banter) {
        greetings.push(...botRes.banter.filter((b): b is BanterMessage => Boolean(b)));
      }
    }

    const started = startGame(room);
    if (!started.ok) return { ok: false, error: started.error };

    this.setConnected(true);
    this.syncHostRoom(room, started.notification, undefined, greetings.slice(0, 1));
    return { ok: true, playerId: human.player.id };
  }

  private ensureClientConnection(roomCode: string, onReady: (conn: DataConnection) => void, onFail: (msg: string) => void): void {
    const cleanCode = roomCode.trim().toUpperCase();
    if (this.clientConn && this.clientConn.open && this.clientRoomCode === cleanCode) {
      onReady(this.clientConn);
      return;
    }

    if (this.clientConn) {
      this.clientConn.close();
      this.clientConn = null;
    }
    if (this.clientPeer) {
      this.clientPeer.destroy();
      this.clientPeer = null;
    }

    const peer = new Peer(PEER_CONFIG);
    this.clientPeer = peer;
    this.clientRoomCode = cleanCode;
    let settled = false;

    const timeout = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        onFail(`Timed out connecting to room "${cleanCode}". Make sure the Host tab is open.`);
      }
    }, 10000);

    peer.on('open', () => {
      const conn = peer.connect(`${PEER_PREFIX}${cleanCode}`, { reliable: true });
      this.clientConn = conn;

      conn.on('open', () => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timeout);
        }
        this.setConnected(true);
        onReady(conn);
      });

      conn.on('data', (raw) => {
        const msg = raw as WireMessage;
        if (!msg) return;
        if (msg.kind === 'ack') {
          const cb = this.pendingAcks.get(msg.id);
          if (cb) {
            this.pendingAcks.delete(msg.id);
            cb(msg.res);
          }
          return;
        }
        if (msg.kind === 'event') {
          this.fireLocal(msg.event, msg.data);
        }
      });

      conn.on('close', () => {
        this.setConnected(false);
      });

      conn.on('error', () => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timeout);
          onFail(`Could not connect to room "${cleanCode}". Check the room code.`);
        }
      });
    });

    peer.on('error', (err: { type?: string }) => {
      if (!settled) {
        settled = true;
        window.clearTimeout(timeout);
        if (err?.type === 'peer-unavailable') {
          onFail(`Room "${cleanCode}" was not found. Check the code on the Host screen.`);
        } else {
          onFail('Could not reach the peer signaling server. Try again in a moment.');
        }
      }
    });
  }

  public emit(event: string, payloadOrAck?: unknown, maybeAck?: AckFn): void {
    const payload =
      typeof payloadOrAck === 'function' ? undefined : (payloadOrAck as Record<string, any> | undefined);
    const ack = typeof payloadOrAck === 'function' ? (payloadOrAck as AckFn) : maybeAck;

    // HOST EVENTS (always execute locally inside host tab)
    if (event === 'host:createRoom') {
      const requestedCode =
        typeof payload?.roomCode === 'string' && payload.roomCode.length === 4
          ? payload.roomCode.toUpperCase()
          : undefined;
      if (this.hostRoom && !this.isLocalSolo && requestedCode === this.hostRoom.roomCode) {
        const pub = getPublicGameState(this.hostRoom);
        this.fireLocal('host:stateUpdate', pub);
        ack?.({ ok: true, roomCode: this.hostRoom.roomCode, joinUrl: pub.joinUrl, reconnected: true });
        return;
      }
      this.setupHostPeer(requestedCode, 0, ack);
      return;
    }

    if (event.startsWith('host:')) {
      const room = this.hostRoom;
      if (!room) {
        ack?.({ ok: false, error: 'Room not ready.' });
        return;
      }
      if (event === 'host:startGame') {
        const res = startGame(room);
        if (!res.ok) return void ack?.({ ok: false, error: res.error });
        this.syncHostRoom(room, res.notification);
        return void ack?.({ ok: true });
      }
      if (event === 'host:setOptions') {
        const res = setRoomOptions(room, {
          extraSalt: payload?.extraSalt,
          extraPepper: payload?.extraPepper,
        });
        if (!res.ok) return void ack?.({ ok: false, error: res.error });
        this.syncHostRoom(room, res.notification);
        return void ack?.({ ok: true });
      }
      if (event === 'host:addBot') {
        const res = addBotPlayer(room);
        if (!res.ok) return void ack?.({ ok: false, error: res.error });
        this.syncHostRoom(room, res.notification, undefined, res.banter);
        return void ack?.({ ok: true, botId: res.player.id });
      }
      if (event === 'host:removeBot') {
        const res = removeBotPlayer(room, payload?.botId ?? '');
        if (!res.ok) return void ack?.({ ok: false, error: res.error });
        this.syncHostRoom(room, res.notification);
        return void ack?.({ ok: true });
      }
      if (event === 'host:restartGame') {
        this.clearAiTimer();
        const res = payload?.returnToLobby
          ? returnToLobby(room, payload?.extraSalt, payload?.extraPepper)
          : restartGame(room, payload?.extraSalt, payload?.extraPepper);
        if (!res.ok) return void ack?.({ ok: false, error: res.error });
        this.syncHostRoom(room, res.notification);
        return void ack?.({ ok: true });
      }
      if (event === 'host:nextRound') {
        this.clearAiTimer();
        const res = room.status === 'GAME_END' ? restartGame(room) : startNextRound(room);
        if (!res.ok) return void ack?.({ ok: false, error: res.error });
        this.syncHostRoom(room, res.notification);
        return void ack?.({ ok: true });
      }
      return;
    }

    // LOCAL SOLO PLAYER ACTIONS
    if (this.isLocalSolo && this.hostRoom && this.localPlayerId) {
      if (event === 'player:joinRoom') {
        const priv = getPrivatePlayerState(this.hostRoom, this.localPlayerId);
        if (priv) this.fireLocal('player:privateState', priv);
        ack?.({
          ok: true,
          roomCode: 'SOLO',
          playerId: this.localPlayerId,
          playerName: priv?.name ?? 'You',
          reconnected: true,
        });
        return;
      }
      const res = this.executePlayerRpc(this.hostRoom, this.localPlayerId, event, payload);
      ack?.(res);
      return;
    }

    // REMOTE PLAYER JOIN OVER PEERJS WEBRTC
    if (event === 'player:joinRoom') {
      const code = String(payload?.roomCode ?? '').trim().toUpperCase();
      if (!code) {
        ack?.({ ok: false, error: 'Missing room code.' });
        return;
      }
      this.ensureClientConnection(
        code,
        (conn) => {
          const id = randomId();
          if (ack) this.pendingAcks.set(id, ack);
          conn.send({ kind: 'rpc', id, event, payload } satisfies RpcMessage);
        },
        (errorMsg) => {
          ack?.({ ok: false, error: errorMsg });
        }
      );
      return;
    }

    // REMOTE PLAYER ACTIONS OVER PEERJS WEBRTC
    if (!this.clientConn || !this.clientConn.open) {
      ack?.({ ok: false, error: 'Disconnected from host — reconnecting...' });
      return;
    }
    const id = randomId();
    if (ack) this.pendingAcks.set(id, ack);
    this.clientConn.send({ kind: 'rpc', id, event, payload } satisfies RpcMessage);
  }
}

export const socket = new BrowserGameTransport();
