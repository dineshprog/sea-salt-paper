import crypto from 'node:crypto';
import { BOT_PERSONAS, maybeCreateBanter } from './aiBanter.js';
import { dealSecretBounties, evaluateSecretBounty } from './bounties.js';
import { createDeck, shuffleDeck } from './deck.js';
import { createShuffledEventDeck } from './events.js';
import { calculateScore, countMermaids, getTargetScore } from './scoring.js';
import {
  StreakTrackerState,
  clearRoundTempBadges,
  createEmptyStreakState,
  getPlayerStreakBadges,
  recordDuoForStreaks,
  recordMatchEndForStreaks,
  recordRoundEndForStreaks,
  recordStealForStreaks,
} from './streaks.js';
import {
  ActionResult,
  BlitzSeconds,
  Card,
  DEFAULT_GAME_MODIFIERS,
  DuoKind,
  EventCard,
  EventId,
  EventRuleFlags,
  GameModifiers,
  GameNotification,
  MatchAward,
  MatchReceipt,
  MatchReceiptPlayer,
  PileId,
  PlayerRoundSummary,
  PrivatePlayerState,
  PublicGameState,
  RoomScoreboardEntry,
  RoomStatus,
  RoundEndReason,
  RoundSummary,
  SecretBounty,
  SoundEvent,
  StealTarget,
  SuddenDeathMode,
  TournamentDraftOption,
  TournamentState,
  TurnPhase,
} from './types.js';

const AVATARS = [
  { emoji: '🦀', color: '#EF4444' },
  { emoji: '🐙', color: '#A855F7' },
  { emoji: '🐳', color: '#0EA5E9' },
  { emoji: '🐧', color: '#F59E0B' },
];

const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export interface InternalPlayer {
  id: string;
  name: string;
  avatar: string;
  avatarColor: string;
  socketId: string | null;
  connected: boolean;
  isBot: boolean;
  score: number;
  hand: Card[];
  playedDuos: { id: string; cards: Card[]; kind: DuoKind; isTrio?: boolean; points?: number }[];
  isLocked: boolean;
  lastChanceDone: boolean;
  jellyfishRestricted: boolean;
  personalEvent: EventCard | null;
  coralShieldCard: Card | null;
  lastActionNotice: string | null;
}

interface MatchStatsTracker {
  duosByPlayer: Record<string, number>;
  stealsByPlayer: Record<string, number>;
  timesStolenByPlayer: Record<string, number>;
  jellyfishByPlayer: Record<string, number>;
  roundsWonByPlayer: Record<string, number>;
  lastChanceWinsByPlayer: Record<string, number>;
  lastChanceLossesByPlayer: Record<string, number>;
  biggestRoundByPlayer: Record<string, number>;
  biggestRoundOverall: {
    playerId: string;
    name: string;
    avatar: string;
    avatarColor: string;
    points: number;
    roundNumber: number;
  } | null;
}

function createEmptyMatchStats(): MatchStatsTracker {
  return {
    duosByPlayer: {},
    stealsByPlayer: {},
    timesStolenByPlayer: {},
    jellyfishByPlayer: {},
    roundsWonByPlayer: {},
    lastChanceWinsByPlayer: {},
    lastChanceLossesByPlayer: {},
    biggestRoundByPlayer: {},
    biggestRoundOverall: null,
  };
}

function computeTargetScore(room: RoomState, playerCount: number): number {
  return room.modifiers.turbo20 ? 20 : getTargetScore(Math.max(2, playerCount));
}

function ensureScoreboardEntry(room: RoomState, player: InternalPlayer): RoomScoreboardEntry {
  const existing = room.scoreboard[player.id];
  if (existing) {
    existing.name = player.name;
    existing.avatar = player.avatar;
    existing.avatarColor = player.avatarColor;
    existing.isBot = player.isBot;
    return existing;
  }
  const entry: RoomScoreboardEntry = {
    playerId: player.id,
    name: player.name,
    avatar: player.avatar,
    avatarColor: player.avatarColor,
    isBot: player.isBot,
    gamesPlayed: 0,
    gamesWon: 0,
    roundsWon: 0,
    totalPoints: 0,
    stealsMade: 0,
    lastChanceWon: 0,
    lastChanceLost: 0,
    mermaidWins: 0,
  };
  room.scoreboard[player.id] = entry;
  return entry;
}

function getSortedScoreboard(room: RoomState): RoomScoreboardEntry[] {
  return Object.values(room.scoreboard)
    .map((e) => ({ ...e }))
    .sort(
      (a, b) =>
        b.gamesWon - a.gamesWon ||
        b.totalPoints - a.totalPoints ||
        b.roundsWon - a.roundsWon ||
        a.name.localeCompare(b.name)
    );
}

function bumpStat(map: Record<string, number>, playerId: string, delta = 1): void {
  map[playerId] = (map[playerId] ?? 0) + delta;
}

function describeActiveOptions(room: RoomState): string[] {
  const tags: string[] = [];
  if (room.extraSalt) tags.push('🧂 Extra Salt');
  if (room.extraPepper) tags.push('🌶️ Extra Pepper');
  if (room.modifiers.turbo20) tags.push('⚡ Turbo 20 pts');
  if (room.modifiers.lowCall5) tags.push('🎯 Low Call 5 pts');
  if (room.modifiers.doubleSharks) tags.push('🦈 Double Sharks');
  if (room.modifiers.secretBounties) tags.push('🎭 Secret Bounties');
  if (room.modifiers.blitzSeconds > 0) tags.push(`⏱️ Blitz ${room.modifiers.blitzSeconds}s`);
  if (room.modifiers.suddenDeathMode === 'tie') tags.push('💣 Sudden Death (Tie)');
  if (room.modifiers.suddenDeathMode === 'close') tags.push('💣 Sudden Death (±1 pt)');
  if (room.modifiers.tournamentMode) tags.push('🏆 Best-of-3 Draft');
  return tags;
}

function applyModifierPatch(room: RoomState, patch?: Partial<GameModifiers>): void {
  if (!patch) return;
  if (typeof patch.turbo20 === 'boolean') room.modifiers.turbo20 = patch.turbo20;
  if (typeof patch.lowCall5 === 'boolean') room.modifiers.lowCall5 = patch.lowCall5;
  if (typeof patch.doubleSharks === 'boolean') room.modifiers.doubleSharks = patch.doubleSharks;
  if (typeof patch.secretBounties === 'boolean') room.modifiers.secretBounties = patch.secretBounties;
  if (patch.blitzSeconds === 0 || patch.blitzSeconds === 15 || patch.blitzSeconds === 25) {
    room.modifiers.blitzSeconds = patch.blitzSeconds as BlitzSeconds;
  }
  if (
    patch.suddenDeathMode === 'off' ||
    patch.suddenDeathMode === 'tie' ||
    patch.suddenDeathMode === 'close'
  ) {
    room.modifiers.suddenDeathMode = patch.suddenDeathMode as SuddenDeathMode;
  }
  if (typeof patch.tournamentMode === 'boolean') room.modifiers.tournamentMode = patch.tournamentMode;
}

interface RoundActionStats {
  stealsByPlayer: Record<string, number>;
  stoleFromLeaderByPlayer: Record<string, boolean>;
  duosByPlayer: Record<string, number>;
  boatsByPlayer: Record<string, number>;
  discardGrabsByPlayer: Record<string, number>;
}

function createEmptyRoundActionStats(): RoundActionStats {
  return {
    stealsByPlayer: {},
    stoleFromLeaderByPlayer: {},
    duosByPlayer: {},
    boatsByPlayer: {},
    discardGrabsByPlayer: {},
  };
}

function createFreshTournament(): TournamentState {
  return {
    active: true,
    targetMatchWins: 2,
    gameNumber: 1,
    winsByPlayer: {},
    draftPending: false,
    drafterId: null,
    drafterName: null,
    draftOptions: [],
    draftedHistory: [],
    championIds: [],
  };
}

function buildDraftOptions(room: RoomState): TournamentDraftOption[] {
  const candidates: TournamentDraftOption[] = [];
  if (!room.modifiers.doubleSharks) {
    candidates.push({
      id: 'doubleSharks',
      emoji: '🦈',
      label: 'Double Sharks & Swimmers',
      description: 'Add +5 Sharks and +5 Swimmers into the deck!',
      patch: { modifiers: { doubleSharks: true } },
    });
  }
  if (!room.modifiers.lowCall5) {
    candidates.push({
      id: 'lowCall5',
      emoji: '🎯',
      label: 'High-Stakes Call (5 pts)',
      description: 'STOP & LAST CHANCE unlock at 5 pts instead of 7.',
      patch: { modifiers: { lowCall5: true } },
    });
  }
  if (!room.modifiers.turbo20) {
    candidates.push({
      id: 'turbo20',
      emoji: '⚡',
      label: 'Turbo 20',
      description: 'First player to 20 pts takes the next match.',
      patch: { modifiers: { turbo20: true } },
    });
  }
  if (!room.modifiers.secretBounties) {
    candidates.push({
      id: 'secretBounties',
      emoji: '🎭',
      label: 'Secret Bounties',
      description: 'Deal hidden +4 pt side quests every round!',
      patch: { modifiers: { secretBounties: true } },
    });
  }
  if (room.modifiers.blitzSeconds === 0) {
    candidates.push({
      id: 'blitz25',
      emoji: '⏱️',
      label: 'Blitz 25s Shot Clock',
      description: '25-second turn clock with final-5s heartbeat!',
      patch: { modifiers: { blitzSeconds: 25 } },
    });
  } else if (room.modifiers.blitzSeconds === 25) {
    candidates.push({
      id: 'blitz15',
      emoji: '⚡',
      label: 'Blitz 15s Speed Clock',
      description: 'Shrink the shot clock down to 15 chaotic seconds!',
      patch: { modifiers: { blitzSeconds: 15 } },
    });
  }
  if (room.modifiers.suddenDeathMode === 'off') {
    candidates.push({
      id: 'suddenDeath',
      emoji: '💣',
      label: 'Sudden Death Overtime',
      description: 'Tied leaders battle a 1-round Sudden Death finale!',
      patch: { modifiers: { suddenDeathMode: 'tie' } },
    });
  }
  if (!room.extraSalt) {
    candidates.push({
      id: 'extraSalt',
      emoji: '🧂',
      label: 'Extra Salt Expansion',
      description: 'Add Jellyfish, Lobster, Starfish, Seahorse & Crab Cast!',
      patch: { extraSalt: true },
    });
  }
  if (!room.extraPepper) {
    candidates.push({
      id: 'extraPepper',
      emoji: '🌶️',
      label: 'Extra Pepper Events',
      description: 'Flip a wild round-changing event every single round!',
      patch: { extraPepper: true },
    });
  }
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  return candidates.slice(0, 4);
}

function resetTurnDeadline(room: RoomState): void {
  const current = getCurrentPlayer(room);
  if (
    room.status === 'PLAYING' &&
    room.modifiers.blitzSeconds > 0 &&
    current &&
    !current.isBot
  ) {
    room.turnDeadlineAt = Date.now() + room.modifiers.blitzSeconds * 1000;
  } else {
    room.turnDeadlineAt = null;
  }
}

function isPlayerScoreLeader(room: RoomState, playerId: string): boolean {
  const maxScore = Math.max(...room.players.map((p) => p.score));
  const player = room.players.find((p) => p.id === playerId);
  return Boolean(player && player.score === maxScore);
}

function buildMatchReceipt(
  room: RoomState,
  endReason: RoundEndReason,
  winnerIds: string[]
): MatchReceipt {
  const winnerSet = new Set(winnerIds);
  const stats = room.matchStats;

  const sortedRaw = [...room.players].sort((a, b) => {
    const aw = winnerSet.has(a.id) ? 1 : 0;
    const bw = winnerSet.has(b.id) ? 1 : 0;
    if (aw !== bw) return bw - aw;
    return b.score - a.score || a.name.localeCompare(b.name);
  });

  const players: MatchReceiptPlayer[] = [];
  sortedRaw.forEach((p, idx) => {
    const isWinner = winnerSet.has(p.id);
    const prev = players[idx - 1];
    let rank = idx + 1;
    if (prev) {
      if (isWinner && prev.isWinner) {
        rank = 1;
      } else if (!isWinner && !prev.isWinner && p.score === prev.finalScore) {
        rank = prev.rank;
      }
    }
    players.push({
      playerId: p.id,
      name: p.name,
      avatar: p.avatar,
      avatarColor: p.avatarColor,
      isBot: p.isBot,
      finalScore: p.score,
      rank,
      isWinner,
      roundsWon: stats.roundsWonByPlayer[p.id] ?? 0,
      duosPlayed: stats.duosByPlayer[p.id] ?? 0,
      stealsMade: stats.stealsByPlayer[p.id] ?? 0,
      lastChanceWon: stats.lastChanceWinsByPlayer[p.id] ?? 0,
      lastChanceLost: stats.lastChanceLossesByPlayer[p.id] ?? 0,
      biggestRound: stats.biggestRoundByPlayer[p.id] ?? 0,
    });
  });

  const findLeader = (map: Record<string, number>, min = 1) => {
    let best: InternalPlayer | null = null;
    let bestVal = min - 1;
    for (const p of room.players) {
      const val = map[p.id] ?? 0;
      if (val > bestVal) {
        bestVal = val;
        best = p;
      }
    }
    return best && bestVal >= min ? { player: best, value: bestVal } : null;
  };

  const awards: MatchAward[] = [];
  if (endReason === 'FOUR_MERMAIDS' && winnerIds[0]) {
    const mWin = room.players.find((p) => p.id === winnerIds[0]);
    if (mWin) {
      const needed = getPlayerMermaidTarget(room, mWin);
      awards.push({
        id: 'mermaid_snipe',
        emoji: '🧜',
        title: 'Mermaid Snipe',
        winnerName: mWin.name,
        winnerAvatar: mWin.avatar,
        winnerColor: mWin.avatarColor,
        statLabel: `${needed} Mermaids!`,
      });
    }
  }
  const thief = findLeader(stats.stealsByPlayer, 1);
  if (thief) {
    awards.push({
      id: 'biggest_thief',
      emoji: '🦈',
      title: 'Biggest Thief',
      winnerName: thief.player.name,
      winnerAvatar: thief.player.avatar,
      winnerColor: thief.player.avatarColor,
      statLabel: `${thief.value} steal${thief.value === 1 ? '' : 's'}`,
    });
  }
  const clutch = findLeader(stats.lastChanceWinsByPlayer, 1);
  if (clutch) {
    awards.push({
      id: 'clutch_caller',
      emoji: '🎯',
      title: 'Clutch Caller',
      winnerName: clutch.player.name,
      winnerAvatar: clutch.player.avatar,
      winnerColor: clutch.player.avatarColor,
      statLabel: `${clutch.value} LC win${clutch.value === 1 ? '' : 's'}`,
    });
  }
  const duoMaster = findLeader(stats.duosByPlayer, 1);
  if (duoMaster) {
    awards.push({
      id: 'duo_master',
      emoji: '🦀',
      title: 'Duo Master',
      winnerName: duoMaster.player.name,
      winnerAvatar: duoMaster.player.avatar,
      winnerColor: duoMaster.player.avatarColor,
      statLabel: `${duoMaster.value} duo${duoMaster.value === 1 ? '' : 's'}`,
    });
  }
  if (stats.biggestRoundOverall && stats.biggestRoundOverall.points > 0) {
    const br = stats.biggestRoundOverall;
    awards.push({
      id: 'biggest_round',
      emoji: '🌊',
      title: 'Big Wave Round',
      winnerName: br.name,
      winnerAvatar: br.avatar,
      winnerColor: br.avatarColor,
      statLabel: `+${br.points} pts (R${br.roundNumber})`,
    });
  }
  const zapper = findLeader(stats.jellyfishByPlayer, 1);
  if (zapper && awards.length < 5) {
    awards.push({
      id: 'jelly_zapper',
      emoji: '🪼',
      title: 'Jelly Zapper',
      winnerName: zapper.player.name,
      winnerAvatar: zapper.player.avatar,
      winnerColor: zapper.player.avatarColor,
      statLabel: `${zapper.value} sting${zapper.value === 1 ? '' : 's'}`,
    });
  }
  const victim = findLeader(stats.timesStolenByPlayer, 2);
  if (victim && awards.length < 5) {
    awards.push({
      id: 'shark_magnet',
      emoji: '🧲',
      title: 'Shark Magnet',
      winnerName: victim.player.name,
      winnerAvatar: victim.player.avatar,
      winnerColor: victim.player.avatarColor,
      statLabel: `Hit ${victim.value}×`,
    });
  }

  return {
    roomCode: room.roomCode,
    completedAt: Date.now(),
    targetScore: room.targetScore,
    totalRounds: room.roundNumber,
    endReason,
    extraSalt: room.extraSalt,
    extraPepper: room.extraPepper,
    modifiers: { ...room.modifiers },
    players,
    awards: awards.slice(0, 5),
  };
}

export interface RoomState {
  roomCode: string;
  joinBaseUrl: string;
  status: RoomStatus;
  extraSalt: boolean;
  extraPepper: boolean;
  modifiers: GameModifiers;
  eventDeck: EventCard[];
  activeRoundEvent: EventCard | null;
  roundNumber: number;
  targetScore: number;
  players: InternalPlayer[];
  deck: Card[];
  discardA: Card[];
  discardB: Card[];
  currentTurnIndex: number;
  turnPhase: TurnPhase | null;
  turnDeadlineAt: number | null;
  extraTurnPending: boolean;
  pendingDrawChoices: Card[];
  pendingCrabPile: PileId | null;
  pendingStealTargetId: string | null;
  pendingStealSlots: { token: string; cardId: string; slotNumber: number }[];
  pendingLobsterChoices: Card[];
  lastChanceCallerId: string | null;
  lastChanceRemainingIds: string[];
  roundSummary: RoundSummary | null;
  secretBounties: Record<string, SecretBounty>;
  roundActionStats: RoundActionStats;
  suddenDeathActive: boolean;
  suddenDeathContenderIds: string[];
  streaks: StreakTrackerState;
  tournament: TournamentState | null;
  matchStats: MatchStatsTracker;
  matchReceipt: MatchReceipt | null;
  scoreboard: Record<string, RoomScoreboardEntry>;
  winnerIds: string[];
  notifications: GameNotification[];
  hostSocketId: string | null;
  createdAt: number;
  lastActivityAt: number;
}

export function generateRoomCode(existing: Set<string>): string {
  for (let attempt = 0; attempt < 50; attempt++) {
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += ROOM_CODE_CHARS[Math.floor(Math.random() * ROOM_CODE_CHARS.length)];
    }
    if (!existing.has(code)) return code;
  }
  return crypto.randomBytes(2).toString('hex').toUpperCase();
}

export function createRoom(roomCode: string, joinBaseUrl: string, hostSocketId: string | null): RoomState {
  const now = Date.now();
  return {
    roomCode,
    joinBaseUrl,
    status: 'LOBBY',
    extraSalt: false,
    extraPepper: false,
    modifiers: { ...DEFAULT_GAME_MODIFIERS },
    eventDeck: [],
    activeRoundEvent: null,
    roundNumber: 0,
    targetScore: 40,
    players: [],
    deck: [],
    discardA: [],
    discardB: [],
    currentTurnIndex: 0,
    turnPhase: null,
    turnDeadlineAt: null,
    extraTurnPending: false,
    pendingDrawChoices: [],
    pendingCrabPile: null,
    pendingStealTargetId: null,
    pendingStealSlots: [],
    pendingLobsterChoices: [],
    lastChanceCallerId: null,
    lastChanceRemainingIds: [],
    roundSummary: null,
    secretBounties: {},
    roundActionStats: createEmptyRoundActionStats(),
    suddenDeathActive: false,
    suddenDeathContenderIds: [],
    streaks: createEmptyStreakState(),
    tournament: null,
    matchStats: createEmptyMatchStats(),
    matchReceipt: null,
    scoreboard: {},
    winnerIds: [],
    notifications: [],
    hostSocketId,
    createdAt: now,
    lastActivityAt: now,
  };
}

function makeNotification(
  room: RoomState,
  message: string,
  kind: GameNotification['kind'] = 'info'
): GameNotification {
  const note: GameNotification = {
    id: crypto.randomUUID(),
    message,
    kind,
    timestamp: Date.now(),
  };
  room.notifications.push(note);
  if (room.notifications.length > 8) {
    room.notifications = room.notifications.slice(-8);
  }
  return note;
}

function getCurrentPlayer(room: RoomState): InternalPlayer | null {
  if (room.status !== 'PLAYING' || room.players.length === 0) return null;
  return room.players[room.currentTurnIndex] ?? null;
}

function getPile(room: RoomState, pile: PileId): Card[] {
  return pile === 'A' ? room.discardA : room.discardB;
}

function getTopCard(pile: Card[]): Card | null {
  return pile.length > 0 ? pile[pile.length - 1] : null;
}

function getDuoKind(a: Card, b: Card, allowWaterRodeo = false): DuoKind | null {
  if (a.type === 'crab' && b.type === 'crab') return 'crab';
  if (a.type === 'boat' && b.type === 'boat') return 'boat';
  if (a.type === 'fish' && b.type === 'fish') return 'fish';
  if (
    (a.type === 'shark' && b.type === 'swimmer') ||
    (a.type === 'swimmer' && b.type === 'shark')
  ) {
    return 'shark_swimmer';
  }
  if (
    (a.type === 'jellyfish' && b.type === 'swimmer') ||
    (a.type === 'swimmer' && b.type === 'jellyfish')
  ) {
    return 'jellyfish_swimmer';
  }
  if (
    (a.type === 'lobster' && b.type === 'crab') ||
    (a.type === 'crab' && b.type === 'lobster')
  ) {
    return 'lobster_crab';
  }
  if (allowWaterRodeo && a.type === 'swimmer' && b.type === 'swimmer') {
    return 'rodeo_swimmer';
  }
  if (allowWaterRodeo && a.type === 'shark' && b.type === 'shark') {
    return 'rodeo_shark';
  }
  return null;
}

function playerHasEvent(room: RoomState, player: InternalPlayer, id: EventId): boolean {
  if (!room.extraPepper) return false;
  return room.activeRoundEvent?.id === id || player.personalEvent?.id === id;
}

function getPlayerEventFlags(room: RoomState, player: InternalPlayer): EventRuleFlags {
  return {
    danceOfShells: playerHasEvent(room, player, 'dance_of_shells'),
    kraken: playerHasEvent(room, player, 'kraken'),
    tornado: playerHasEvent(room, player, 'tornado'),
  };
}

function getPlayerMinEndScore(room: RoomState, player: InternalPlayer): number {
  const base = room.modifiers.lowCall5 ? 5 : 7;
  return playerHasEvent(room, player, 'treasure_chest') ? base + 3 : base;
}

function canPlayerCallStop(room: RoomState, player: InternalPlayer): boolean {
  return !playerHasEvent(room, player, 'diodon_fish');
}

function getPlayerMermaidTarget(room: RoomState, player: InternalPlayer): number {
  return playerHasEvent(room, player, 'dance_of_mermaids') ? 3 : 4;
}

export function getMustDiscardToPile(room: RoomState): PileId | null {
  if (room.discardA.length === 0 && room.discardB.length > 0) return 'A';
  if (room.discardB.length === 0 && room.discardA.length > 0) return 'B';
  return null;
}

export function getEligibleStealTargets(room: RoomState, actorId: string): StealTarget[] {
  return room.players
    .filter(
      (p) =>
        p.id !== actorId &&
        p.id !== room.lastChanceCallerId &&
        p.coralShieldCard === null &&
        p.hand.length > 0
    )
    .map((p) => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      avatarColor: p.avatarColor,
      cardCount: p.hand.length,
    }));
}

export function getEligibleDuoStealTargets(room: RoomState, actorId: string): StealTarget[] {
  return room.players
    .filter(
      (p) =>
        p.id !== actorId &&
        p.id !== room.lastChanceCallerId &&
        p.coralShieldCard === null &&
        p.playedDuos.length > 0
    )
    .map((p) => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      avatarColor: p.avatarColor,
      cardCount: p.hand.length,
      playedDuos: p.playedDuos,
    }));
}

export function joinOrReconnectPlayer(
  room: RoomState,
  opts: { playerName: string; playerId?: string | null; socketId: string | null }
): { ok: true; player: InternalPlayer; reconnected: boolean; notification: GameNotification } | { ok: false; error: string } {
  room.lastActivityAt = Date.now();
  const cleanName = opts.playerName.trim().slice(0, 18);

  if (opts.playerId) {
    const existing = room.players.find((p) => p.id === opts.playerId);
    if (existing) {
      existing.socketId = opts.socketId;
      existing.connected = true;
      if (room.status === 'LOBBY' && cleanName.length > 0) {
        existing.name = cleanName;
      }
      const notification = makeNotification(room, `${existing.name} reconnected.`, 'info');
      return { ok: true, player: existing, reconnected: true, notification };
    }
  }

  if (room.status !== 'LOBBY') {
    return { ok: false, error: 'Game has already started in this room.' };
  }
  if (room.players.length >= 4) {
    return { ok: false, error: 'This room is full (maximum 4 players).' };
  }
  if (!cleanName) {
    return { ok: false, error: 'Please enter a player name.' };
  }
  const duplicate = room.players.some(
    (p) => p.name.toLowerCase() === cleanName.toLowerCase()
  );
  if (duplicate) {
    return { ok: false, error: `The name "${cleanName}" is already taken.` };
  }

  const usedEmojis = new Set(room.players.map((p) => p.avatar));
  const avatarSlot = AVATARS.find((a) => !usedEmojis.has(a.emoji)) ?? AVATARS[room.players.length % AVATARS.length];

  const player: InternalPlayer = {
    id: crypto.randomUUID(),
    name: cleanName,
    avatar: avatarSlot.emoji,
    avatarColor: avatarSlot.color,
    socketId: opts.socketId,
    connected: true,
    isBot: false,
    score: 0,
    hand: [],
    playedDuos: [],
    isLocked: false,
    lastChanceDone: false,
    jellyfishRestricted: false,
    personalEvent: null,
    coralShieldCard: null,
    lastActionNotice: null,
  };
  room.players.push(player);
  ensureScoreboardEntry(room, player);
  room.targetScore = computeTargetScore(room, room.players.length);

  const notification = makeNotification(room, `${player.avatar} ${player.name} joined the lobby!`, 'info');
  return { ok: true, player, reconnected: false, notification };
}

export function addBotPlayer(
  room: RoomState
): {
  ok: true;
  player: InternalPlayer;
  notification: GameNotification;
  banter?: ReturnType<typeof maybeCreateBanter>[];
} | { ok: false; error: string } {
  room.lastActivityAt = Date.now();
  if (room.status !== 'LOBBY') {
    return { ok: false, error: 'Return to Lobby to add another player.' };
  }
  if (room.players.length >= 4) {
    return { ok: false, error: 'Room is full (maximum 4 players).' };
  }
  const usedNames = new Set(room.players.map((p) => p.name.toLowerCase()));
  const usedEmojis = new Set(room.players.map((p) => p.avatar));
  const persona =
    BOT_PERSONAS.find((p) => !usedNames.has(p.name.toLowerCase()) && !usedEmojis.has(p.emoji)) ??
    BOT_PERSONAS.find((p) => !usedNames.has(p.name.toLowerCase())) ??
    { name: `Alex ${room.players.length + 1}`, emoji: '🐬', color: '#0EA5E9', style: 'chill' as const };

  const bot: InternalPlayer = {
    id: `bot-${crypto.randomUUID()}`,
    name: persona.name,
    avatar: persona.emoji,
    avatarColor: persona.color,
    socketId: null,
    connected: true,
    isBot: true,
    score: 0,
    hand: [],
    playedDuos: [],
    isLocked: false,
    lastChanceDone: false,
    jellyfishRestricted: false,
    personalEvent: null,
    coralShieldCard: null,
    lastActionNotice: null,
  };
  room.players.push(bot);
  ensureScoreboardEntry(room, bot);
  room.targetScore = computeTargetScore(room, Math.max(2, room.players.length));
  const notification = makeNotification(room, `${bot.avatar} ${bot.name} joined the table!`, 'info');
  const greeting = maybeCreateBanter(bot, 'join', true);
  return { ok: true, player: bot, notification, banter: greeting ? [greeting] : undefined };
}

export function removeBotPlayer(
  room: RoomState,
  botId: string
): { ok: true; notification: GameNotification } | { ok: false; error: string } {
  room.lastActivityAt = Date.now();
  if (room.status !== 'LOBBY') {
    return { ok: false, error: 'Return to Lobby to remove players.' };
  }
  const idx = room.players.findIndex((p) => p.id === botId && p.isBot);
  if (idx === -1) {
    return { ok: false, error: 'Player seat not found.' };
  }
  const [removed] = room.players.splice(idx, 1);
  room.targetScore = computeTargetScore(room, Math.max(2, room.players.length));
  const notification = makeNotification(room, `${removed.avatar} ${removed.name} left the table.`, 'info');
  return { ok: true, notification };
}

export function disconnectPlayerSocket(room: RoomState, socketId: string): InternalPlayer | null {
  const player = room.players.find((p) => p.socketId === socketId);
  if (!player) return null;
  player.connected = false;
  player.socketId = null;
  room.lastActivityAt = Date.now();
  return player;
}

export function startGame(room: RoomState): ActionResult {
  room.lastActivityAt = Date.now();
  if (room.status !== 'LOBBY') {
    return { ok: false, error: 'Game has already started.' };
  }
  if (room.players.length < 2 || room.players.length > 4) {
    return { ok: false, error: 'Need 2 to 4 players to start the game.' };
  }
  room.targetScore = computeTargetScore(room, room.players.length);
  room.roundNumber = 0;
  room.winnerIds = [];
  room.matchStats = createEmptyMatchStats();
  room.matchReceipt = null;
  room.suddenDeathActive = false;
  room.suddenDeathContenderIds = [];
  room.tournament = room.modifiers.tournamentMode ? createFreshTournament() : null;
  for (const p of room.players) {
    p.score = 0;
    p.lastActionNotice = null;
    ensureScoreboardEntry(room, p);
  }
  return startNextRound(room);
}

export function setRoomOptions(
  room: RoomState,
  options: { extraSalt?: boolean; extraPepper?: boolean; modifiers?: Partial<GameModifiers> }
): ActionResult {
  room.lastActivityAt = Date.now();
  const hasChange =
    typeof options.extraSalt === 'boolean' ||
    typeof options.extraPepper === 'boolean' ||
    Boolean(options.modifiers && Object.keys(options.modifiers).length > 0);
  if (hasChange) {
    if (room.status !== 'LOBBY') {
      return { ok: false, error: 'Start a New Game or return to Lobby to change rules or expansions.' };
    }
    if (typeof options.extraSalt === 'boolean') room.extraSalt = options.extraSalt;
    if (typeof options.extraPepper === 'boolean') room.extraPepper = options.extraPepper;
    applyModifierPatch(room, options.modifiers);
    room.targetScore = computeTargetScore(room, Math.max(2, room.players.length));
  }
  const tags = describeActiveOptions(room);
  return {
    ok: true,
    notification: makeNotification(
      room,
      tags.length > 0 ? `Rules: ${tags.join(' • ')}` : 'Classic base rules selected (58 cards).',
      'info'
    ),
  };
}

export function resetRoomScoreboard(room: RoomState): ActionResult {
  room.lastActivityAt = Date.now();
  room.scoreboard = {};
  for (const p of room.players) {
    ensureScoreboardEntry(room, p);
  }
  return {
    ok: true,
    notification: makeNotification(room, 'Room scoreboard reset to zero.', 'info'),
  };
}

export function returnToLobby(
  room: RoomState,
  extraSalt?: boolean,
  extraPepper?: boolean,
  modifiers?: Partial<GameModifiers>
): ActionResult {
  room.lastActivityAt = Date.now();
  if (typeof extraSalt === 'boolean') room.extraSalt = extraSalt;
  if (typeof extraPepper === 'boolean') room.extraPepper = extraPepper;
  applyModifierPatch(room, modifiers);
  room.status = 'LOBBY';
  room.roundNumber = 0;
  room.targetScore = computeTargetScore(room, Math.max(2, room.players.length));
  room.deck = [];
  room.discardA = [];
  room.discardB = [];
  room.eventDeck = [];
  room.activeRoundEvent = null;
  room.turnPhase = null;
  room.turnDeadlineAt = null;
  room.extraTurnPending = false;
  room.pendingDrawChoices = [];
  room.pendingCrabPile = null;
  room.pendingStealTargetId = null;
  room.pendingStealSlots = [];
  room.pendingLobsterChoices = [];
  room.lastChanceCallerId = null;
  room.lastChanceRemainingIds = [];
  room.roundSummary = null;
  room.secretBounties = {};
  room.roundActionStats = createEmptyRoundActionStats();
  room.suddenDeathActive = false;
  room.suddenDeathContenderIds = [];
  room.tournament = null;
  room.matchStats = createEmptyMatchStats();
  room.matchReceipt = null;
  room.winnerIds = [];
  for (const p of room.players) {
    p.score = 0;
    p.hand = [];
    p.playedDuos = [];
    p.isLocked = false;
    p.lastChanceDone = false;
    p.jellyfishRestricted = false;
    p.personalEvent = null;
    p.coralShieldCard = null;
    p.lastActionNotice = null;
  }
  const tags = describeActiveOptions(room);
  return {
    ok: true,
    notification: makeNotification(
      room,
      `Returned to lobby • ${tags.length > 0 ? tags.join(' • ') : 'Base Game'}.`,
      'info'
    ),
  };
}

export function restartGame(
  room: RoomState,
  extraSalt?: boolean,
  extraPepper?: boolean,
  modifiers?: Partial<GameModifiers>,
  preserveTournament = false
): ActionResult {
  room.lastActivityAt = Date.now();
  if (room.players.length < 2 || room.players.length > 4) {
    return { ok: false, error: 'Need 2 to 4 players to restart.' };
  }
  if (typeof extraSalt === 'boolean') room.extraSalt = extraSalt;
  if (typeof extraPepper === 'boolean') room.extraPepper = extraPepper;
  applyModifierPatch(room, modifiers);
  room.status = 'LOBBY';
  room.targetScore = computeTargetScore(room, room.players.length);
  room.roundNumber = 0;
  room.eventDeck = [];
  room.activeRoundEvent = null;
  room.winnerIds = [];
  room.roundSummary = null;
  room.suddenDeathActive = false;
  room.suddenDeathContenderIds = [];
  room.secretBounties = {};
  room.roundActionStats = createEmptyRoundActionStats();
  room.matchStats = createEmptyMatchStats();
  room.matchReceipt = null;
  room.pendingStealTargetId = null;
  room.pendingStealSlots = [];
  room.pendingLobsterChoices = [];
  room.turnDeadlineAt = null;
  if (!preserveTournament) {
    room.tournament = room.modifiers.tournamentMode ? createFreshTournament() : null;
  }
  for (const p of room.players) {
    p.score = 0;
    p.jellyfishRestricted = false;
    p.personalEvent = null;
    p.coralShieldCard = null;
    p.lastActionNotice = null;
    ensureScoreboardEntry(room, p);
  }
  return startNextRound(room);
}

export function draftTournamentRule(
  room: RoomState,
  optionId: string,
  actorPlayerId?: string | null
): ActionResult {
  room.lastActivityAt = Date.now();
  const t = room.tournament;
  if (!t || !t.active || !t.draftPending) {
    return { ok: false, error: 'No tournament rule draft is pending right now.' };
  }
  if (actorPlayerId && t.drafterId && actorPlayerId !== t.drafterId) {
    return { ok: false, error: `Waiting for ${t.drafterName ?? 'the drafter'} to pick the next rule.` };
  }
  const chosen = t.draftOptions.find((o) => o.id === optionId);
  if (!chosen) {
    return { ok: false, error: 'Selected draft rule was not found.' };
  }
  t.draftPending = false;
  t.draftOptions = [];
  t.drafterId = null;
  t.drafterName = null;
  t.gameNumber += 1;
  t.draftedHistory.push(`${chosen.emoji} ${chosen.label}`);

  const res = restartGame(
    room,
    chosen.patch.extraSalt,
    chosen.patch.extraPepper,
    chosen.patch.modifiers,
    true
  );
  if (!res.ok) return res;
  return {
    ok: true,
    notification: makeNotification(
      room,
      `🏆 Game ${t.gameNumber} started! Drafted rule: ${chosen.emoji} ${chosen.label}!`,
      'win'
    ),
  };
}

export function startNextRound(room: RoomState, customDeck?: Card[]): ActionResult {
  room.lastActivityAt = Date.now();
  if (room.status === 'GAME_END') {
    return { ok: false, error: 'Game has ended. Start a new game to play again.' };
  }
  if (room.players.length < 2) {
    return { ok: false, error: 'Need at least 2 players.' };
  }

  room.roundNumber += 1;
  room.deck = customDeck
    ? [...customDeck]
    : shuffleDeck(
        createDeck({
          extraSalt: room.extraSalt,
          doubleSharks: room.modifiers.doubleSharks,
        })
      );
  room.discardA = [];
  room.discardB = [];

  if (room.extraPepper) {
    if (room.roundNumber === 1 || room.eventDeck.length === 0) {
      room.eventDeck = createShuffledEventDeck();
    }
    room.activeRoundEvent = room.eventDeck.pop() ?? null;
  } else {
    room.eventDeck = [];
    room.activeRoundEvent = null;
  }

  const cardA = room.deck.pop();
  const cardB = room.deck.pop();
  if (cardA) room.discardA.push(cardA);
  if (cardB) room.discardB.push(cardB);

  for (const p of room.players) {
    p.hand = [];
    p.playedDuos = [];
    p.isLocked = false;
    p.lastChanceDone = false;
    p.jellyfishRestricted = false;
    p.coralShieldCard = null;
    p.lastActionNotice = null;
  }

  room.currentTurnIndex = (room.roundNumber - 1) % room.players.length;
  room.status = 'PLAYING';
  room.turnPhase = 'DRAW';
  room.extraTurnPending = false;
  room.pendingDrawChoices = [];
  room.pendingCrabPile = null;
  room.pendingStealTargetId = null;
  room.pendingStealSlots = [];
  room.pendingLobsterChoices = [];
  room.lastChanceCallerId = null;
  room.lastChanceRemainingIds = [];
  room.roundSummary = null;
  room.roundActionStats = createEmptyRoundActionStats();
  clearRoundTempBadges(room.streaks);
  room.secretBounties = room.modifiers.secretBounties
    ? dealSecretBounties(room.players.map((p) => p.id))
    : {};
  resetTurnDeadline(room);

  const starter = room.players[room.currentTurnIndex];
  const eventNote = room.activeRoundEvent
    ? ` Event: ${room.activeRoundEvent.emoji} ${room.activeRoundEvent.name}!`
    : '';
  const sdNote = room.suddenDeathActive ? ' 💣 SUDDEN DEATH OVERTIME!' : '';
  const bountyNote = room.modifiers.secretBounties ? ' 🎭 Secret Bounties dealt!' : '';
  const notification = makeNotification(
    room,
    `Round ${room.roundNumber} started!${sdNote}${eventNote}${bountyNote} ${starter.avatar} ${starter.name} goes first.`,
    room.suddenDeathActive || room.activeRoundEvent ? 'alert' : 'info'
  );
  return { ok: true, notification };
}

function finalizeRound(
  room: RoomState,
  endReason: RoundEndReason,
  callerId: string | null
): GameNotification {
  const caller = callerId ? room.players.find((p) => p.id === callerId) ?? null : null;
  const breakdowns = new Map(
    room.players.map((p) => [p.id, calculateScore(p.hand, p.playedDuos, getPlayerEventFlags(room, p))])
  );

  let callerWon: boolean | null = null;
  if (endReason === 'LAST_CHANCE' && caller) {
    const callerCardPts = breakdowns.get(caller.id)!.cardPoints;
    const bestOther = Math.max(
      ...room.players
        .filter((p) => p.id !== caller.id)
        .map((p) => breakdowns.get(p.id)!.cardPoints)
    );
    callerWon = callerCardPts >= bestOther;
  }

  const bountyResults: Record<string, boolean | undefined> = {};
  const roundPointsByPlayer: Record<string, number> = {};
  const wasSuddenDeathRound = room.suddenDeathActive;

  const summaries: PlayerRoundSummary[] = room.players.map((p) => {
    const breakdown = breakdowns.get(p.id)!;
    const previousTotal = p.score;
    const isCaller = p.id === callerId;
    let roundPointsEarned = 0;
    let reason = '';
    let callerSucceeded: boolean | null = null;

    if (endReason === 'DECK_EMPTY') {
      roundPointsEarned = 0;
      reason = 'Deck ran out — 0 pts';
    } else if (endReason === 'FOUR_MERMAIDS') {
      if (isCaller) {
        roundPointsEarned = breakdown.cardPoints;
        callerSucceeded = true;
        const needed = getPlayerMermaidTarget(room, p);
        reason = `${needed} MERMAIDS — Instant Win!`;
      } else {
        roundPointsEarned = 0;
        reason = 'Round ended by 4 Mermaids';
      }
    } else if (endReason === 'STOP') {
      roundPointsEarned = breakdown.cardPoints;
      reason = isCaller ? 'Called STOP — Card Points' : 'Card Points';
    } else if (endReason === 'LAST_CHANCE') {
      if (isCaller) {
        callerSucceeded = callerWon;
        if (callerWon) {
          roundPointsEarned = breakdown.cardPoints + breakdown.colorBonus;
          reason = `Won Last Chance! Card (${breakdown.cardPoints}) + Color (${breakdown.colorBonus})`;
        } else {
          roundPointsEarned = breakdown.colorBonus;
          reason = `Beaten on Last Chance — Color Bonus Only (${breakdown.colorBonus})`;
        }
      } else if (callerWon) {
        roundPointsEarned = breakdown.colorBonus;
        reason = `Color Bonus Only (${breakdown.colorBonus})`;
      } else {
        roundPointsEarned = breakdown.cardPoints;
        reason = `Card Points (${breakdown.cardPoints})`;
      }
    }

    let evaluatedBounty: SecretBounty | null = null;
    let bountyBonus = 0;
    const assignedBounty = room.secretBounties[p.id];
    if (room.modifiers.secretBounties && assignedBounty) {
      evaluatedBounty = evaluateSecretBounty({
        playerId: p.id,
        bounty: assignedBounty,
        breakdown,
        playedDuosCount: p.playedDuos.length,
        endReason,
        isCaller,
        callerSucceeded,
        stealsThisRound: room.roundActionStats.stealsByPlayer[p.id] ?? 0,
        stoleFromLeader: Boolean(room.roundActionStats.stoleFromLeaderByPlayer[p.id]),
        discardGrabsThisRound: room.roundActionStats.discardGrabsByPlayer[p.id] ?? 0,
      });
      bountyResults[p.id] = evaluatedBounty.voided ? undefined : evaluatedBounty.completed;
      if (evaluatedBounty.completed && endReason !== 'DECK_EMPTY' && endReason !== 'FOUR_MERMAIDS') {
        bountyBonus = evaluatedBounty.bonus;
        roundPointsEarned += bountyBonus;
        reason += ` • ${evaluatedBounty.emoji} +${bountyBonus} Bounty`;
      }
    }

    p.score += roundPointsEarned;
    roundPointsByPlayer[p.id] = roundPointsEarned;
    p.lastActionNotice = null;

    return {
      playerId: p.id,
      name: p.name,
      avatar: p.avatar,
      avatarColor: p.avatarColor,
      hand: [...p.hand],
      playedDuos: p.playedDuos.map((d) => ({ ...d, cards: [...d.cards] })),
      breakdown,
      roundPointsEarned,
      previousTotal,
      newTotal: p.score,
      isCaller,
      isBot: p.isBot,
      callerSucceeded,
      reason,
      bounty: evaluatedBounty,
      bountyBonus,
    };
  });

  room.turnPhase = null;
  room.turnDeadlineAt = null;
  room.extraTurnPending = false;
  room.pendingDrawChoices = [];
  room.pendingCrabPile = null;
  room.pendingStealTargetId = null;
  room.pendingStealSlots = [];
  room.pendingLobsterChoices = [];

  let winnerIds: string[] = [];
  let suddenDeathTriggered = false;
  if (wasSuddenDeathRound) {
    if (endReason === 'DECK_EMPTY') {
      room.status = 'ROUND_END';
    } else {
      const contenderPool =
        room.suddenDeathContenderIds.length > 0
          ? room.players.filter((p) => room.suddenDeathContenderIds.includes(p.id))
          : room.players;
      if (endReason === 'FOUR_MERMAIDS' && callerId) {
        winnerIds = [callerId];
      } else {
        const topSdRound = Math.max(...contenderPool.map((p) => roundPointsByPlayer[p.id] ?? 0));
        const topRoundPlayers = contenderPool.filter(
          (p) => (roundPointsByPlayer[p.id] ?? 0) === topSdRound
        );
        const topSdTotal = Math.max(...topRoundPlayers.map((p) => p.score));
        winnerIds = topRoundPlayers.filter((p) => p.score === topSdTotal).map((p) => p.id);
      }
      room.suddenDeathActive = false;
      room.suddenDeathContenderIds = [];
      room.status = 'GAME_END';
    }
  } else if (endReason === 'FOUR_MERMAIDS' && callerId) {
    winnerIds = [callerId];
    room.status = 'GAME_END';
  } else {
    const qualifiers = room.players.filter((p) => p.score >= room.targetScore);
    if (qualifiers.length > 0) {
      const topScore = Math.max(...qualifiers.map((p) => p.score));
      const mode = room.modifiers.suddenDeathMode;
      const contenders =
        mode === 'close'
          ? room.players.filter((p) => topScore - p.score <= 1)
          : mode === 'tie'
            ? room.players.filter((p) => p.score === topScore)
            : [];
      if (mode !== 'off' && contenders.length >= 2) {
        room.suddenDeathActive = true;
        room.suddenDeathContenderIds = contenders.map((p) => p.id);
        suddenDeathTriggered = true;
        room.status = 'ROUND_END';
      } else {
        winnerIds = qualifiers.filter((p) => p.score === topScore).map((p) => p.id);
        room.status = 'GAME_END';
      }
    } else {
      room.status = 'ROUND_END';
    }
  }

  // Extra Pepper: update personal Event Cards based on strict highest (+) / lowest (-) total score
  let eventOutcome: string | null = null;
  if (room.extraPepper && room.status !== 'GAME_END') {
    const maxScore = Math.max(...room.players.map((p) => p.score));
    const minScore = Math.min(...room.players.map((p) => p.score));
    const leaders = room.players.filter((p) => p.score === maxScore);
    const trailers = room.players.filter((p) => p.score === minScore);
    const uniqueLeader = leaders.length === 1 ? leaders[0] : null;
    const uniqueTrailer = trailers.length === 1 ? trailers[0] : null;

    const notes: string[] = [];
    for (const p of room.players) {
      if (!p.personalEvent) continue;
      const keeps =
        p.personalEvent.trophy === '+'
          ? uniqueLeader?.id === p.id
          : uniqueTrailer?.id === p.id;
      if (!keeps) {
        notes.push(`${p.name} lost ${p.personalEvent.name}`);
        p.personalEvent = null;
      }
    }

    if (room.activeRoundEvent) {
      const ev = room.activeRoundEvent;
      const winner = ev.trophy === '+' ? uniqueLeader : uniqueTrailer;
      if (winner) {
        winner.personalEvent = ev;
        notes.push(`${winner.avatar} ${winner.name} earned ${ev.emoji} ${ev.name}!`);
      } else {
        notes.push(`${ev.emoji} ${ev.name} discarded (tie).`);
      }
      room.activeRoundEvent = null;
    }

    if (notes.length > 0) {
      eventOutcome = notes.join(' • ');
    }
  }

  room.winnerIds = winnerIds;

  // Update per-match stats & persistent room scoreboard
  const roundTopPts = Math.max(...summaries.map((s) => s.roundPointsEarned), 0);
  const roundWinnerIds = new Set<string>();
  if (endReason === 'FOUR_MERMAIDS' && callerId) {
    roundWinnerIds.add(callerId);
  } else if (endReason === 'LAST_CHANCE' && callerId && callerWon) {
    roundWinnerIds.add(callerId);
  } else if (endReason !== 'DECK_EMPTY' && roundTopPts > 0) {
    for (const s of summaries) {
      if (s.roundPointsEarned === roundTopPts && (endReason !== 'LAST_CHANCE' || s.playerId !== callerId || callerWon)) {
        roundWinnerIds.add(s.playerId);
      }
    }
  }

  for (const s of summaries) {
    const p = room.players.find((pl) => pl.id === s.playerId);
    if (!p) continue;
    const entry = ensureScoreboardEntry(room, p);
    entry.totalPoints += s.roundPointsEarned;

    if (roundWinnerIds.has(p.id)) {
      entry.roundsWon += 1;
      bumpStat(room.matchStats.roundsWonByPlayer, p.id);
    }
    if (s.roundPointsEarned > (room.matchStats.biggestRoundByPlayer[p.id] ?? 0)) {
      room.matchStats.biggestRoundByPlayer[p.id] = s.roundPointsEarned;
    }
    if (
      s.roundPointsEarned > 0 &&
      (!room.matchStats.biggestRoundOverall ||
        s.roundPointsEarned > room.matchStats.biggestRoundOverall.points)
    ) {
      room.matchStats.biggestRoundOverall = {
        playerId: p.id,
        name: p.name,
        avatar: p.avatar,
        avatarColor: p.avatarColor,
        points: s.roundPointsEarned,
        roundNumber: room.roundNumber,
      };
    }
  }

  if (endReason === 'LAST_CHANCE' && caller) {
    const entry = ensureScoreboardEntry(room, caller);
    if (callerWon) {
      entry.lastChanceWon += 1;
      bumpStat(room.matchStats.lastChanceWinsByPlayer, caller.id);
    } else {
      entry.lastChanceLost += 1;
      bumpStat(room.matchStats.lastChanceLossesByPlayer, caller.id);
    }
  }
  if (endReason === 'FOUR_MERMAIDS' && caller) {
    const entry = ensureScoreboardEntry(room, caller);
    entry.mermaidWins += 1;
  }

  const roundStreakUnlocks = recordRoundEndForStreaks(room.streaks, {
    playerIds: room.players.map((p) => p.id),
    roundPoints: roundPointsByPlayer,
    roundWinnerIds,
    endReason,
    callerId,
    callerWon,
    bountyResults,
  });

  if (room.status === 'GAME_END') {
    for (const p of room.players) {
      const entry = ensureScoreboardEntry(room, p);
      entry.gamesPlayed += 1;
      if (winnerIds.includes(p.id)) {
        entry.gamesWon += 1;
      }
    }
    recordMatchEndForStreaks(
      room.streaks,
      room.players.map((p) => p.id),
      winnerIds
    );
    if (room.tournament?.active) {
      const t = room.tournament;
      for (const wid of winnerIds) {
        t.winsByPlayer[wid] = (t.winsByPlayer[wid] ?? 0) + 1;
      }
      const champs = room.players
        .filter((p) => (t.winsByPlayer[p.id] ?? 0) >= t.targetMatchWins)
        .map((p) => p.id);
      if (champs.length > 0) {
        t.championIds = champs;
        t.draftPending = false;
        t.draftOptions = [];
        t.drafterId = null;
        t.drafterName = null;
      } else {
        const draftCandidates = buildDraftOptions(room);
        if (draftCandidates.length > 0) {
          const sortedDrafters = [...room.players].sort(
            (a, b) =>
              a.score - b.score ||
              (t.winsByPlayer[a.id] ?? 0) - (t.winsByPlayer[b.id] ?? 0) ||
              a.name.localeCompare(b.name)
          );
          const drafter = sortedDrafters[0];
          t.draftPending = true;
          t.drafterId = drafter.id;
          t.drafterName = drafter.name;
          t.draftOptions = draftCandidates;
        }
      }
    }
    room.matchReceipt = buildMatchReceipt(room, endReason, winnerIds);
  }

  room.roundSummary = {
    roundNumber: room.roundNumber,
    endReason,
    callerId,
    callerName: caller?.name ?? null,
    callerWon,
    winnerIds,
    eventOutcome,
    suddenDeathTriggered,
    suddenDeathRound: wasSuddenDeathRound,
    suddenDeathContenderIds: [...room.suddenDeathContenderIds],
    players: summaries,
  };

  let msg = '';
  let kind: GameNotification['kind'] = 'alert';
  if (endReason === 'FOUR_MERMAIDS' && caller) {
    const needed = getPlayerMermaidTarget(room, caller);
    msg = `${caller.avatar} ${caller.name} collected ${needed} MERMAIDS — INSTANT WIN!`;
    kind = 'win';
  } else if (endReason === 'DECK_EMPTY') {
    msg = 'The draw deck ran out! Nobody scores any points this round.';
  } else if (endReason === 'STOP' && caller) {
    msg = `${caller.avatar} ${caller.name} called STOP! Round ${room.roundNumber} complete.`;
  } else if (endReason === 'LAST_CHANCE' && caller) {
    msg = callerWon
      ? `${caller.avatar} ${caller.name} WON the Last Chance bet! (+Color Bonus)`
      : `${caller.avatar} ${caller.name} was beaten on Last Chance!`;
  }

  if (suddenDeathTriggered) {
    const names = room.players
      .filter((p) => room.suddenDeathContenderIds.includes(p.id))
      .map((p) => `${p.avatar} ${p.name}`)
      .join(' vs ');
    msg += ` 💣 SUDDEN DEATH OVERTIME: ${names}!`;
    kind = 'alert';
  } else if (room.status === 'GAME_END' && endReason !== 'FOUR_MERMAIDS') {
    const winners = room.players
      .filter((p) => winnerIds.includes(p.id))
      .map((p) => `${p.avatar} ${p.name}`)
      .join(' & ');
    msg += ` ${winners} wins${wasSuddenDeathRound ? ' SUDDEN DEATH' : ' the game'}!`;
    kind = 'win';
  }
  if (roundStreakUnlocks.length > 0 && !suddenDeathTriggered && room.status !== 'GAME_END') {
    const first = roundStreakUnlocks[0];
    const owner = room.players.find((p) => p.id === first.playerId);
    if (owner) {
      msg += ` • ${first.badge.emoji} ${owner.name} unlocked ${first.badge.title}!`;
    }
  }

  return makeNotification(room, msg, kind);
}

function buildOutcomeSoundEvents(room: RoomState, delayMs = 0): SoundEvent[] {
  const events: SoundEvent[] = [];
  const d = delayMs > 0 ? delayMs : undefined;
  const summary = room.roundSummary;
  if (!summary) return events;

  if (summary.endReason === 'DECK_EMPTY' && room.status !== 'GAME_END') {
    events.push({ target: 'room', sound: 'loser', delayMs: d });
    return events;
  }

  let winnerIds: Set<string>;
  if (room.status === 'GAME_END' && room.winnerIds.length > 0) {
    winnerIds = new Set(room.winnerIds);
  } else if (summary.endReason === 'LAST_CHANCE' && summary.callerId && summary.callerWon) {
    winnerIds = new Set([summary.callerId]);
  } else {
    const topRoundPts = Math.max(...summary.players.map((p) => p.roundPointsEarned));
    winnerIds = new Set(
      summary.players
        .filter((p) => p.roundPointsEarned === topRoundPts && (summary.endReason !== 'LAST_CHANCE' || p.playerId !== summary.callerId || summary.callerWon))
        .map((p) => p.playerId)
    );
  }

  if (summary.suddenDeathTriggered) {
    events.push({ target: 'room', sound: 'sudden_death', delayMs: d });
    return events;
  }

  const isGameEnd = room.status === 'GAME_END';
  const isTourneyChamp = Boolean(isGameEnd && room.tournament?.championIds.length);
  const hostGetsWinner =
    isGameEnd ||
    summary.endReason !== 'LAST_CHANCE' ||
    Boolean(summary.callerWon);
  const winSound = isTourneyChamp ? 'tournament_win' : isGameEnd ? 'trumpet_win' : 'winner';
  events.push({ target: 'host', sound: hostGetsWinner ? winSound : 'loser', delayMs: d });

  for (const p of room.players) {
    events.push({
      target: p.id,
      sound: winnerIds.has(p.id) ? winSound : 'loser',
      delayMs: d,
    });
  }
  return events;
}

function checkFourMermaids(room: RoomState, player: InternalPlayer): GameNotification | null {
  const needed = getPlayerMermaidTarget(room, player);
  if (countMermaids(player.hand, player.playedDuos) >= needed) {
    return finalizeRound(room, 'FOUR_MERMAIDS', player.id);
  }
  return null;
}

function requireActivePlayer(
  room: RoomState,
  playerId: string,
  allowedPhases: TurnPhase[]
): { ok: true; player: InternalPlayer } | { ok: false; error: string } {
  room.lastActivityAt = Date.now();
  if (room.status !== 'PLAYING') {
    return { ok: false, error: 'Round is not active.' };
  }
  const current = getCurrentPlayer(room);
  if (!current || current.id !== playerId) {
    return { ok: false, error: 'It is not your turn.' };
  }
  if (!room.turnPhase || !allowedPhases.includes(room.turnPhase)) {
    return { ok: false, error: 'Action not allowed in the current turn phase.' };
  }
  return { ok: true, player: current };
}

export function drawFromDeck(room: RoomState, playerId: string): ActionResult {
  const check = requireActivePlayer(room, playerId, ['DRAW']);
  if (!check.ok) return check;
  const { player } = check;

  if (room.deck.length === 0) {
    return { ok: true, notification: finalizeRound(room, 'DECK_EMPTY', null), soundEvents: buildOutcomeSoundEvents(room) };
  }

  // Extra Salt: Jellyfish restriction — opponent may ONLY draw top card of deck and turn ends immediately
  if (player.jellyfishRestricted) {
    player.jellyfishRestricted = false;
    const drawn = room.deck.pop()!;
    player.hand.push(drawn);
    player.lastActionNotice = `🪼 Jellyfish effect: drew ${drawn.color} ${drawn.label} and your turn ended.`;

    const mermaidWin = checkFourMermaids(room, player);
    if (mermaidWin) return { ok: true, notification: mermaidWin, soundEvents: buildOutcomeSoundEvents(room) };

    if (room.deck.length === 0) {
      return { ok: true, notification: finalizeRound(room, 'DECK_EMPTY', null), soundEvents: buildOutcomeSoundEvents(room) };
    }

    const advance = advanceTurnAfterPass(room, player);
    const stungLine = maybeCreateBanter(player, 'jellyfish_stung', true);
    return {
      ok: true,
      notification:
        advance.endedNotification ??
        makeNotification(
          room,
          `🪼 ${player.avatar} ${player.name} was stung by a Jellyfish — drew 1 card and passed.`,
          'alert'
        ),
      soundEvents: advance.endedNotification
        ? buildOutcomeSoundEvents(room)
        : [{ target: 'room', sound: 'card_draw_deck' }],
      banter: stungLine ? [stungLine] : undefined,
    };
  }

  if (room.deck.length === 1) {
    const lastCard = room.deck.pop()!;
    player.hand.push(lastCard);
    player.lastActionNotice = `You drew the last card: ${lastCard.color} ${lastCard.label}.`;
    const mermaidWin = checkFourMermaids(room, player);
    if (mermaidWin) return { ok: true, notification: mermaidWin, soundEvents: buildOutcomeSoundEvents(room) };
    return { ok: true, notification: finalizeRound(room, 'DECK_EMPTY', null), soundEvents: buildOutcomeSoundEvents(room) };
  }

  const c1 = room.deck.pop()!;
  const c2 = room.deck.pop()!;
  room.pendingDrawChoices = [c1, c2];
  room.turnPhase = 'KEEP_DRAWN';
  player.lastActionNotice = null;

  const drawLine = maybeCreateBanter(player, 'draw_deck');
  return {
    ok: true,
    notification: makeNotification(room, `${player.avatar} ${player.name} is drawing 2 cards from the deck...`, 'info'),
    soundEvents: [{ target: 'room', sound: 'card_draw_deck' }],
    banter: drawLine ? [drawLine] : undefined,
  };
}

export function keepDrawnCard(
  room: RoomState,
  playerId: string,
  keepCardId: string,
  discardPile: PileId
): ActionResult {
  const check = requireActivePlayer(room, playerId, ['KEEP_DRAWN']);
  if (!check.ok) return check;
  const { player } = check;

  if (room.pendingDrawChoices.length !== 2) {
    return { ok: false, error: 'No drawn cards pending.' };
  }

  const keepIdx = room.pendingDrawChoices.findIndex((c) => c.id === keepCardId);
  if (keepIdx === -1) {
    return { ok: false, error: 'Selected card is not in your drawn choices.' };
  }

  const mustPile = getMustDiscardToPile(room);
  if (mustPile && discardPile !== mustPile) {
    return { ok: false, error: `Discard Pile ${mustPile} is empty — you must discard there.` };
  }

  const kept = room.pendingDrawChoices[keepIdx];
  const discarded = room.pendingDrawChoices[keepIdx === 0 ? 1 : 0];
  room.pendingDrawChoices = [];

  player.hand.push(kept);
  getPile(room, discardPile).push(discarded);
  player.lastActionNotice = `Kept ${kept.color} ${kept.label} • Discarded ${discarded.color} ${discarded.label} to Pile ${discardPile}.`;

  // Extra Pepper: The Dolphins — discarding a Collector (or Seahorse) draws 1 card from deck
  let dolphinExtra = '';
  if (
    playerHasEvent(room, player, 'dolphins') &&
    (discarded.category === 'collector' || discarded.type === 'seahorse') &&
    room.deck.length > 0
  ) {
    const bonus = room.deck.pop()!;
    player.hand.push(bonus);
    dolphinExtra = ` • 🐬 Dolphins drew ${bonus.color} ${bonus.label}!`;
    player.lastActionNotice += dolphinExtra;
  }

  const mermaidWin = checkFourMermaids(room, player);
  if (mermaidWin) return { ok: true, notification: mermaidWin, soundEvents: buildOutcomeSoundEvents(room) };

  if (room.deck.length === 0) {
    return { ok: true, notification: finalizeRound(room, 'DECK_EMPTY', null), soundEvents: buildOutcomeSoundEvents(room) };
  }

  room.turnPhase = 'PLAY';
  const keepLine = maybeCreateBanter(player, 'keep_card');
  return {
    ok: true,
    notification: makeNotification(
      room,
      `${player.avatar} ${player.name} drew from the deck and discarded a ${discarded.color} ${discarded.label} to Pile ${discardPile}.${dolphinExtra ? ' (🐬 Dolphins bonus draw!)' : ''}`,
      dolphinExtra ? 'duo' : 'info'
    ),
    soundEvents: [{ target: 'room', sound: 'card_keep' }],
    banter: keepLine ? [keepLine] : undefined,
  };
}

export function drawFromDiscard(room: RoomState, playerId: string, pile: PileId): ActionResult {
  const check = requireActivePlayer(room, playerId, ['DRAW']);
  if (!check.ok) return check;
  const { player } = check;

  if (player.jellyfishRestricted) {
    return { ok: false, error: 'Stung by a Jellyfish! You can only draw the top card of the deck.' };
  }

  const targetPile = getPile(room, pile);
  if (targetPile.length === 0) {
    return { ok: false, error: `Discard Pile ${pile} is empty.` };
  }

  const card = targetPile.pop()!;
  player.hand.push(card);
  bumpStat(room.roundActionStats.discardGrabsByPlayer, player.id);
  player.lastActionNotice = `Took ${card.color} ${card.label} from Discard Pile ${pile}.`;

  const mermaidWin = checkFourMermaids(room, player);
  if (mermaidWin) return { ok: true, notification: mermaidWin, soundEvents: buildOutcomeSoundEvents(room) };

  room.turnPhase = 'PLAY';
  const grabLine = maybeCreateBanter(player, 'draw_discard');
  return {
    ok: true,
    notification: makeNotification(
      room,
      `${player.avatar} ${player.name} took a ${card.color} ${card.label} from Discard Pile ${pile}.`,
      'info'
    ),
    soundEvents: [{ target: 'room', sound: 'card_pick_discard' }],
    banter: grabLine ? [grabLine] : undefined,
  };
}

export function playDuo(
  room: RoomState,
  playerId: string,
  cardIds: string[]
): ActionResult {
  const check = requireActivePlayer(room, playerId, ['PLAY']);
  if (!check.ok) return check;
  const { player } = check;

  if (!Array.isArray(cardIds) || (cardIds.length !== 2 && cardIds.length !== 3)) {
    return { ok: false, error: 'Select 2 cards for a duo (or 3 with a Starfish for a trio).' };
  }
  if (new Set(cardIds).size !== cardIds.length) {
    return { ok: false, error: 'Select distinct cards.' };
  }

  const cards = cardIds.map((id) => player.hand.find((c) => c.id === id));
  if (cards.some((c) => !c)) {
    return { ok: false, error: 'One or more selected cards are not in your hand.' };
  }
  const selected = cards as Card[];

  // Extra Salt: Starfish + valid duo = 3-point trio, cancels duo effect!
  if (selected.length === 3) {
    const starIdx = selected.findIndex((c) => c.type === 'starfish');
    if (starIdx === -1) {
      return { ok: false, error: '3-card plays require a Starfish plus a valid duo pair.' };
    }
    const duoCards = selected.filter((_, idx) => idx !== starIdx);
    const kind = getDuoKind(duoCards[0], duoCards[1], playerHasEvent(room, player, 'water_rodeo'));
    if (!kind) {
      return { ok: false, error: 'The other two cards must form a valid duo pair.' };
    }
    const removeIds = new Set(cardIds);
    player.hand = player.hand.filter((c) => !removeIds.has(c.id));
    player.playedDuos.push({
      id: crypto.randomUUID(),
      cards: selected,
      kind,
      isTrio: true,
      points: 3,
    });
    bumpStat(room.matchStats.duosByPlayer, player.id);
    bumpStat(room.roundActionStats.duosByPlayer, player.id);
    recordDuoForStreaks(
      room.streaks,
      player.id,
      room.roundActionStats.duosByPlayer[player.id],
      room.roundActionStats.boatsByPlayer[player.id] ?? 0
    );
    player.lastActionNotice = '⭐ Starfish Trio played! Worth +3 points (duo effect cancelled).';
    const trioLine = maybeCreateBanter(player, 'starfish_trio');
    return {
      ok: true,
      notification: makeNotification(
        room,
        `⭐ ${player.avatar} ${player.name} played a Starfish Trio (+3 pts, effect cancelled)!`,
        'duo'
      ),
      soundEvents: [{ target: 'room', sound: 'duo_starfish_trio' }],
      banter: trioLine ? [trioLine] : undefined,
    };
  }

  const [c1, c2] = selected;
  const kind = getDuoKind(c1, c2, playerHasEvent(room, player, 'water_rodeo'));
  if (!kind) {
    return { ok: false, error: 'Those two cards do not form a valid duo pair.' };
  }

  player.hand = player.hand.filter((c) => c.id !== c1.id && c.id !== c2.id);
  player.playedDuos.push({
    id: crypto.randomUUID(),
    cards: [c1, c2],
    kind,
    points: 1,
  });
  bumpStat(room.matchStats.duosByPlayer, player.id);
  bumpStat(room.roundActionStats.duosByPlayer, player.id);
  if (kind === 'boat') bumpStat(room.roundActionStats.boatsByPlayer, player.id);
  const duoStreakUnlocks = recordDuoForStreaks(
    room.streaks,
    player.id,
    room.roundActionStats.duosByPlayer[player.id],
    room.roundActionStats.boatsByPlayer[player.id] ?? 0
  );
  if (duoStreakUnlocks.length > 0) {
    player.lastActionNotice = `${duoStreakUnlocks[0].emoji} Streak Unlocked: ${duoStreakUnlocks[0].title}!`;
  }

  // Extra Pepper: Water Rodeo — Swimmer+Swimmer swaps 1 card with opponent
  if (kind === 'rodeo_swimmer') {
    const targets = getEligibleStealTargets(room, player.id);
    if (targets.length === 0 || player.hand.length === 0) {
      const blockedByReef =
        targets.length === 0 &&
        room.players.some((p) => p.id !== player.id && p.coralShieldCard !== null);
      player.lastActionNotice = blockedByReef
        ? '🤠 Swimmer pair played (+1 pt), but opponent is protected by Coral Reef!'
        : '🤠 Swimmer pair played (+1 pt), but no swap available.';
      return {
        ok: true,
        notification: makeNotification(
          room,
          blockedByReef
            ? `🪸 ${player.avatar} ${player.name}'s Water Rodeo swap was blocked by Coral Reef!`
            : `🤠 ${player.avatar} ${player.name} played a Water Rodeo Swimmer pair (no swap available).`,
          'duo'
        ),
      };
    }
    if (targets.length === 1) {
      const sole = room.players.find((p) => p.id === targets[0].id)!;
      prepareStealSlots(room, sole, 'RODEO_SWIMMER_SWAP');
      player.lastActionNotice = `🤠 Swap 1 card with ${sole.name}: pick yours to give & theirs to take!`;
    } else {
      room.pendingStealTargetId = null;
      room.pendingStealSlots = [];
      room.turnPhase = 'RODEO_SWIMMER_SWAP';
      player.lastActionNotice = '🤠 Water Rodeo! Pick an opponent to swap 1 card with.';
    }
    return {
      ok: true,
      notification: makeNotification(
        room,
        `🤠 ${player.avatar} ${player.name} played Water Rodeo Swimmer pair — swapping cards!`,
        'steal'
      ),
      soundEvents: [{ target: 'room', sound: 'shark_alert' }],
    };
  }

  // Extra Pepper: Water Rodeo — Shark+Shark steals 1 played duo pair from opponent
  if (kind === 'rodeo_shark') {
    const duoTargets = getEligibleDuoStealTargets(room, player.id);
    if (duoTargets.length === 0) {
      const blockedByReef = room.players.some(
        (p) => p.id !== player.id && p.coralShieldCard !== null && p.playedDuos.length > 0
      );
      player.lastActionNotice = blockedByReef
        ? '🤠 Shark pair played (+1 pt), but opponent duos are protected by Coral Reef!'
        : '🤠 Shark pair played (+1 pt), but no opponent has a stealable duo.';
      return {
        ok: true,
        notification: makeNotification(
          room,
          blockedByReef
            ? `🪸 ${player.avatar} ${player.name}'s Water Rodeo duo steal was blocked by Coral Reef!`
            : `🤠 ${player.avatar} ${player.name} played a Water Rodeo Shark pair (no duos to steal).`,
          'duo'
        ),
      };
    }
    room.turnPhase = 'RODEO_SHARK_STEAL';
    player.lastActionNotice = '🤠 Water Rodeo Shark pair! Steal 1 face-up duo pair from an opponent.';
    return {
      ok: true,
      notification: makeNotification(
        room,
        `🤠 ${player.avatar} ${player.name} played Water Rodeo Shark pair — eyeing a played duo!`,
        'steal'
      ),
      soundEvents: [{ target: 'room', sound: 'shark_alert' }],
    };
  }

  if (kind === 'jellyfish_swimmer') {
    bumpStat(room.matchStats.jellyfishByPlayer, player.id);
    let affected = 0;
    for (const p of room.players) {
      if (p.id !== player.id && p.id !== room.lastChanceCallerId) {
        p.jellyfishRestricted = true;
        p.lastActionNotice = `🪼 ${player.name} played Jellyfish + Swimmer! On your next turn you can only draw 1 card from the deck.`;
        affected++;
      }
    }
    player.lastActionNotice = `🪼 Jellyfish + Swimmer played! ${affected} opponent${affected === 1 ? '' : 's'} can only draw 1 card next turn.`;
    const jfLine = maybeCreateBanter(player, 'jellyfish_play');
    return {
      ok: true,
      notification: makeNotification(
        room,
        `🪼 ${player.avatar} ${player.name} played Jellyfish + Swimmer! Opponents are stunned next turn!`,
        'steal'
      ),
      soundEvents: [{ target: 'room', sound: 'jellyfish_zap' }],
      banter: jfLine ? [jfLine] : undefined,
    };
  }

  if (kind === 'lobster_crab') {
    if (room.deck.length === 0) {
      return { ok: true, notification: finalizeRound(room, 'DECK_EMPTY', null), soundEvents: buildOutcomeSoundEvents(room) };
    }
    const count = Math.min(5, room.deck.length);
    const choices: Card[] = [];
    for (let i = 0; i < count; i++) {
      choices.push(room.deck.pop()!);
    }
    room.pendingLobsterChoices = choices;
    room.turnPhase = 'LOBSTER_PICK_CARD';
    player.lastActionNotice = `🦞 Lobster + Crab! Pick 1 of the top ${count} cards (the rest shuffle back).`;
    const lobLine = maybeCreateBanter(player, 'lobster');
    return {
      ok: true,
      notification: makeNotification(
        room,
        `🦞 ${player.avatar} ${player.name} played Lobster + Crab and is searching the top ${count} cards!`,
        'duo'
      ),
      soundEvents: [{ target: 'room', sound: 'duo_lobster' }],
      banter: lobLine ? [lobLine] : undefined,
    };
  }

  if (kind === 'boat') {
    room.extraTurnPending = true;
    player.lastActionNotice = 'Boat Pair played! You get an extra turn when you end this turn.';
    const boatLine = maybeCreateBanter(player, 'boat');
    return {
      ok: true,
      notification: makeNotification(
        room,
        `${player.avatar} ${player.name} played a Boat pair (+1 extra turn)!`,
        'duo'
      ),
      soundEvents: [{ target: 'room', sound: 'duo_boat' }],
      banter: boatLine ? [boatLine] : undefined,
    };
  }

  if (kind === 'fish') {
    if (room.deck.length === 0) {
      return { ok: true, notification: finalizeRound(room, 'DECK_EMPTY', null), soundEvents: buildOutcomeSoundEvents(room) };
    }
    const drawCount = playerHasEvent(room, player, 'sunfish') ? Math.min(2, room.deck.length) : 1;
    const drawnCards: Card[] = [];
    for (let i = 0; i < drawCount; i++) {
      const card = room.deck.pop()!;
      player.hand.push(card);
      drawnCards.push(card);
    }
    const names = drawnCards.map((c) => `${c.color} ${c.label}`).join(' & ');
    player.lastActionNotice = `Fish Pair played!${drawCount === 2 ? ' (☀️ Sunfish!)' : ''} You drew ${names}.`;

    const mermaidWin = checkFourMermaids(room, player);
    if (mermaidWin) return { ok: true, notification: mermaidWin, soundEvents: buildOutcomeSoundEvents(room) };

    if (room.deck.length === 0) {
      return { ok: true, notification: finalizeRound(room, 'DECK_EMPTY', null), soundEvents: buildOutcomeSoundEvents(room) };
    }

    const fishLine = maybeCreateBanter(player, 'fish');
    return {
      ok: true,
      notification: makeNotification(
        room,
        `${player.avatar} ${player.name} played a Fish pair and drew ${drawCount} card${drawCount === 1 ? '' : 's'}${drawCount === 2 ? ' (Sunfish!)' : ''}!`,
        'duo'
      ),
      soundEvents: [{ target: 'room', sound: 'duo_fish' }],
      banter: fishLine ? [fishLine] : undefined,
    };
  }

  if (kind === 'crab') {
    const hasA = room.discardA.length > 0;
    const hasB = room.discardB.length > 0;
    if (!hasA && !hasB) {
      player.lastActionNotice = 'Crab Pair played (+1 pt), but both discard piles are empty.';
      return {
        ok: true,
        notification: makeNotification(
          room,
          `${player.avatar} ${player.name} played a Crab pair (both discard piles are empty).`,
          'duo'
        ),
      };
    }

    // Extra Pepper: The Hermit Crab — take the top card of EACH non-empty discard pile
    if (playerHasEvent(room, player, 'hermit_crab')) {
      const taken: Card[] = [];
      if (room.discardA.length > 0) {
        const cA = room.discardA.pop()!;
        player.hand.push(cA);
        taken.push(cA);
      }
      if (room.discardB.length > 0) {
        const cB = room.discardB.pop()!;
        player.hand.push(cB);
        taken.push(cB);
      }
      player.lastActionNotice = `🐚 Hermit Crab! Took ${taken.map((c) => `${c.color} ${c.label}`).join(' & ')}.`;
      const mermaidWin = checkFourMermaids(room, player);
      if (mermaidWin) return { ok: true, notification: mermaidWin, soundEvents: buildOutcomeSoundEvents(room) };
      return {
        ok: true,
        notification: makeNotification(
          room,
          `🐚 ${player.avatar} ${player.name} triggered Hermit Crab and took ${taken.length} top discard card${taken.length === 1 ? '' : 's'}!`,
          'duo'
        ),
        soundEvents: [{ target: 'room', sound: 'duo_crab' }],
      };
    }

    if (hasA && !hasB) {
      room.pendingCrabPile = 'A';
      room.turnPhase = 'CRAB_PICK_CARD';
      player.lastActionNotice = 'Crab Pair played! Pick 1 card from Discard Pile A.';
    } else if (!hasA && hasB) {
      room.pendingCrabPile = 'B';
      room.turnPhase = 'CRAB_PICK_CARD';
      player.lastActionNotice = 'Crab Pair played! Pick 1 card from Discard Pile B.';
    } else {
      room.pendingCrabPile = null;
      room.turnPhase = 'CRAB_PICK_PILE';
      player.lastActionNotice = 'Crab Pair played! Choose Discard Pile A or B to search.';
    }
    const crabLine = maybeCreateBanter(player, 'crab');
    return {
      ok: true,
      notification: makeNotification(
        room,
        `${player.avatar} ${player.name} played a Crab pair and is searching a discard pile!`,
        'duo'
      ),
      soundEvents: [{ target: 'room', sound: 'duo_crab' }],
      banter: crabLine ? [crabLine] : undefined,
    };
  }

  // shark_swimmer
  const targets = getEligibleStealTargets(room, player.id);
  if (targets.length === 0) {
    const blockedByReef = room.players.some(
      (p) => p.id !== player.id && p.coralShieldCard !== null && p.hand.length > 0
    );
    player.lastActionNotice = blockedByReef
      ? '🪸 Shark + Swimmer played (+1 pt), but opponent is protected by Coral Reef!'
      : 'Shark + Swimmer played (+1 pt), but no opponent has a stealable card.';
    return {
      ok: true,
      notification: makeNotification(
        room,
        blockedByReef
          ? `🪸 ${player.avatar} ${player.name}'s Shark + Swimmer steal was blocked by Coral Reef!`
          : `${player.avatar} ${player.name} played Shark + Swimmer (no eligible targets).`,
        'duo'
      ),
    };
  }

  if (targets.length === 1) {
    const soleTarget = room.players.find((p) => p.id === targets[0].id)!;
    prepareStealSlots(room, soleTarget);
    player.lastActionNotice = `Shark + Swimmer played! Pick a secret card from ${soleTarget.name}'s hand.`;
    const sharkLine = maybeCreateBanter(player, 'shark_play');
    return {
      ok: true,
      notification: makeNotification(
        room,
        `🦈 ${player.avatar} ${player.name} played Shark + Swimmer and is picking a card from ${soleTarget.name}!`,
        'steal'
      ),
      soundEvents: [{ target: 'room', sound: 'shark_alert' }],
      banter: sharkLine ? [sharkLine] : undefined,
    };
  }

  room.pendingStealTargetId = null;
  room.pendingStealSlots = [];
  room.turnPhase = 'SHARK_SWIMMER_TARGET';
  player.lastActionNotice = 'Shark + Swimmer played! Pick an opponent to steal a card from.';
  const sharkLine2 = maybeCreateBanter(player, 'shark_play');
  return {
    ok: true,
    notification: makeNotification(
      room,
      `🦈 ${player.avatar} ${player.name} played Shark + Swimmer! Choosing a victim...`,
      'steal'
    ),
    soundEvents: [{ target: 'room', sound: 'shark_alert' }],
    banter: sharkLine2 ? [sharkLine2] : undefined,
  };
}

function prepareStealSlots(
  room: RoomState,
  target: InternalPlayer,
  phase: TurnPhase = 'SHARK_SWIMMER_PICK_CARD'
): void {
  const shuffledCardIds = target.hand.map((c) => c.id);
  for (let i = shuffledCardIds.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffledCardIds[i], shuffledCardIds[j]] = [shuffledCardIds[j], shuffledCardIds[i]];
  }
  room.pendingStealTargetId = target.id;
  room.pendingStealSlots = shuffledCardIds.map((cardId, idx) => ({
    token: crypto.randomUUID(),
    cardId,
    slotNumber: idx + 1,
  }));
  room.turnPhase = phase;
}

export function selectStealTarget(
  room: RoomState,
  playerId: string,
  targetPlayerId: string
): ActionResult {
  const check = requireActivePlayer(room, playerId, ['SHARK_SWIMMER_TARGET', 'RODEO_SWIMMER_SWAP']);
  if (!check.ok) return check;
  const { player } = check;

  const eligible = getEligibleStealTargets(room, player.id);
  if (!eligible.some((t) => t.id === targetPlayerId)) {
    return { ok: false, error: 'Invalid steal target.' };
  }

  const target = room.players.find((p) => p.id === targetPlayerId)!;
  const nextPhase: TurnPhase =
    room.turnPhase === 'RODEO_SWIMMER_SWAP' ? 'RODEO_SWIMMER_SWAP' : 'SHARK_SWIMMER_PICK_CARD';
  prepareStealSlots(room, target, nextPhase);
  player.lastActionNotice =
    nextPhase === 'RODEO_SWIMMER_SWAP'
      ? `🤠 Swap 1 card with ${target.name}!`
      : `Pick 1 secret card from ${target.name}'s hand!`;
  return {
    ok: true,
    notification: makeNotification(
      room,
      nextPhase === 'RODEO_SWIMMER_SWAP'
        ? `🤠 ${player.avatar} ${player.name} is swapping a card with ${target.name}...`
        : `🦈 ${player.avatar} ${player.name} is picking a secret card from ${target.name}'s hand...`,
      'steal'
    ),
  };
}

export function resolveWaterRodeoSwimmer(
  room: RoomState,
  playerId: string,
  giveCardId: string,
  stealToken: string
): ActionResult {
  const check = requireActivePlayer(room, playerId, ['RODEO_SWIMMER_SWAP']);
  if (!check.ok) return check;
  const { player } = check;

  if (!room.pendingStealTargetId) {
    return { ok: false, error: 'Choose an opponent first.' };
  }
  const target = room.players.find((p) => p.id === room.pendingStealTargetId);
  if (!target || target.coralShieldCard !== null) {
    return { ok: false, error: 'Target is no longer valid.' };
  }
  const giveIdx = player.hand.findIndex((c) => c.id === giveCardId);
  if (giveIdx === -1) {
    return { ok: false, error: 'Select one of your own cards to give.' };
  }
  const slot = room.pendingStealSlots.find((s) => s.token === stealToken);
  if (!slot) {
    return { ok: false, error: 'Selected opponent card is no longer available.' };
  }
  const takeIdx = target.hand.findIndex((c) => c.id === slot.cardId);
  if (takeIdx === -1) {
    return { ok: false, error: 'Target card not found.' };
  }

  const [given] = player.hand.splice(giveIdx, 1);
  const [taken] = target.hand.splice(takeIdx, 1);
  player.hand.push(taken);
  target.hand.push(given);
  bumpStat(room.matchStats.stealsByPlayer, player.id);
  bumpStat(room.matchStats.timesStolenByPlayer, target.id);
  bumpStat(room.roundActionStats.stealsByPlayer, player.id);
  if (isPlayerScoreLeader(room, target.id)) room.roundActionStats.stoleFromLeaderByPlayer[player.id] = true;
  ensureScoreboardEntry(room, player).stealsMade += 1;
  const swapStreaks = recordStealForStreaks(room.streaks, player.id, target.id);
  room.pendingStealTargetId = null;
  room.pendingStealSlots = [];

  player.lastActionNotice = `🤠 Swapped your ${given.label} for ${target.name}'s ${taken.color} ${taken.label}!`;
  target.lastActionNotice = `🤠 ${player.name} swapped your ${taken.label} for their ${given.color} ${given.label}!`;

  const soundEvents: SoundEvent[] = [
    { target: 'host', sound: 'steal_success' },
    { target: player.id, sound: 'steal_success' },
    { target: target.id, sound: 'steal_victim' },
    ...(swapStreaks.length > 0 ? [{ target: 'host', sound: 'streak_unlock' as const, delayMs: 280 }] : []),
  ];

  const mermaidWin = checkFourMermaids(room, player) ?? checkFourMermaids(room, target);
  if (mermaidWin) return { ok: true, notification: mermaidWin, soundEvents };

  const swapBanter = [
    maybeCreateBanter(player, 'rodeo_swap'),
    maybeCreateBanter(target, 'got_stolen'),
  ].filter((x): x is NonNullable<typeof x> => Boolean(x));

  room.turnPhase = 'PLAY';
  return {
    ok: true,
    notification: makeNotification(
      room,
      `🤠 ${player.avatar} ${player.name} swapped a card with ${target.name}!`,
      'steal'
    ),
    soundEvents,
    banter: swapBanter.length > 0 ? swapBanter : undefined,
  };
}

export function resolveWaterRodeoShark(
  room: RoomState,
  playerId: string,
  targetPlayerId: string,
  duoId: string
): ActionResult {
  const check = requireActivePlayer(room, playerId, ['RODEO_SHARK_STEAL']);
  if (!check.ok) return check;
  const { player } = check;

  const eligible = getEligibleDuoStealTargets(room, player.id);
  if (!eligible.some((t) => t.id === targetPlayerId)) {
    return { ok: false, error: 'Invalid duo steal target.' };
  }
  const target = room.players.find((p) => p.id === targetPlayerId)!;
  const dIdx = target.playedDuos.findIndex((d) => d.id === duoId);
  if (dIdx === -1) {
    return { ok: false, error: 'Selected duo pair was not found.' };
  }
  const [stolenDuo] = target.playedDuos.splice(dIdx, 1);
  player.playedDuos.push(stolenDuo);
  bumpStat(room.matchStats.stealsByPlayer, player.id);
  bumpStat(room.matchStats.timesStolenByPlayer, target.id);
  bumpStat(room.roundActionStats.stealsByPlayer, player.id);
  if (isPlayerScoreLeader(room, target.id)) room.roundActionStats.stoleFromLeaderByPlayer[player.id] = true;
  ensureScoreboardEntry(room, player).stealsMade += 1;
  const rodeoDuoStreaks = recordStealForStreaks(room.streaks, player.id, target.id);

  player.lastActionNotice = `🤠 Stole ${target.name}'s played ${stolenDuo.isTrio ? 'Trio' : 'Duo'}!`;
  target.lastActionNotice = `🤠 ${player.name} stole your played ${stolenDuo.isTrio ? 'Trio' : 'Duo'}!`;
  room.turnPhase = 'PLAY';

  const duoStealBanter = [
    maybeCreateBanter(player, 'rodeo_duo_steal'),
    maybeCreateBanter(target, 'got_stolen'),
  ].filter((x): x is NonNullable<typeof x> => Boolean(x));

  return {
    ok: true,
    notification: makeNotification(
      room,
      `🤠 ${player.avatar} ${player.name} stole a played ${stolenDuo.isTrio ? 'Trio' : 'Duo'} from ${target.name}!`,
      'steal'
    ),
    soundEvents: [
      { target: 'host', sound: 'steal_success' },
      { target: player.id, sound: 'steal_success' },
      { target: target.id, sound: 'steal_victim' },
      ...(rodeoDuoStreaks.length > 0 ? [{ target: 'host', sound: 'streak_unlock' as const, delayMs: 280 }] : []),
    ],
    banter: duoStealBanter.length > 0 ? duoStealBanter : undefined,
  };
}

export function activateCoralReef(
  room: RoomState,
  playerId: string,
  shellCardId: string
): ActionResult {
  const check = requireActivePlayer(room, playerId, ['DRAW', 'PLAY']);
  if (!check.ok) return check;
  const { player } = check;

  if (!playerHasEvent(room, player, 'coral_reef')) {
    return { ok: false, error: 'Coral Reef is not active for you.' };
  }
  if (player.coralShieldCard) {
    return { ok: false, error: 'Your Coral Reef shield is already active this round.' };
  }
  const idx = player.hand.findIndex((c) => c.id === shellCardId && c.type === 'shell');
  if (idx === -1) {
    return { ok: false, error: 'Choose a Shell card from your hand.' };
  }
  const [shield] = player.hand.splice(idx, 1);
  player.coralShieldCard = shield;
  player.lastActionNotice = `🪸 Coral Reef active! Your ${shield.color} Shell is hidden — immune to steals this round.`;
  const reefLine = maybeCreateBanter(player, 'coral_shield');
  return {
    ok: true,
    notification: makeNotification(
      room,
      `🪸 ${player.avatar} ${player.name} placed a Shell face-down — immune to steals!`,
      'duo'
    ),
    soundEvents: [{ target: 'room', sound: 'card_keep' }],
    banter: reefLine ? [reefLine] : undefined,
  };
}

export function resolveAngelfish(
  room: RoomState,
  playerId: string,
  pile: PileId | null
): ActionResult {
  const check = requireActivePlayer(room, playerId, ['ANGELFISH_PICK']);
  if (!check.ok) return check;
  const { player } = check;

  let takenMsg = '';
  if (pile === 'A' || pile === 'B') {
    const targetPile = getPile(room, pile);
    if (targetPile.length === 0) {
      return { ok: false, error: `Discard Pile ${pile} is empty.` };
    }
    const card = targetPile.pop()!;
    player.hand.push(card);
    takenMsg = ` (🐠 Angelfish took ${card.color} ${card.label} from Pile ${pile})`;
    const mermaidWin = checkFourMermaids(room, player);
    if (mermaidWin) return { ok: true, notification: mermaidWin, soundEvents: buildOutcomeSoundEvents(room) };
  }

  const advance = advanceTurnAfterPass(room, player);
  return {
    ok: true,
    notification:
      advance.endedNotification ??
      makeNotification(
        room,
        `${advance.normalNotification?.message ?? ''}${takenMsg}`,
        takenMsg ? 'duo' : 'info'
      ),
    soundEvents: advance.endedNotification ? buildOutcomeSoundEvents(room) : undefined,
  };
}

export function selectCrabPile(room: RoomState, playerId: string, pile: PileId): ActionResult {
  const check = requireActivePlayer(room, playerId, ['CRAB_PICK_PILE']);
  if (!check.ok) return check;
  const { player } = check;

  const targetPile = getPile(room, pile);
  if (targetPile.length === 0) {
    return { ok: false, error: `Discard Pile ${pile} is empty.` };
  }

  room.pendingCrabPile = pile;
  room.turnPhase = 'CRAB_PICK_CARD';
  player.lastActionNotice = `Viewing Discard Pile ${pile} (${targetPile.length} card${targetPile.length === 1 ? '' : 's'}).`;
  return { ok: true };
}

export function resolveCrab(
  room: RoomState,
  playerId: string,
  pile: PileId,
  chosenCardId: string
): ActionResult {
  const check = requireActivePlayer(room, playerId, ['CRAB_PICK_CARD', 'CRAB_PICK_PILE']);
  if (!check.ok) return check;
  const { player } = check;

  const effectivePile = room.pendingCrabPile ?? pile;
  const targetPile = getPile(room, effectivePile);
  const idx = targetPile.findIndex((c) => c.id === chosenCardId);
  if (idx === -1) {
    return { ok: false, error: 'Chosen card is not in that discard pile.' };
  }

  const [taken] = targetPile.splice(idx, 1);
  player.hand.push(taken);
  room.pendingCrabPile = null;
  player.lastActionNotice = `Took a card from Discard Pile ${effectivePile}: ${taken.color} ${taken.label}!`;

  const mermaidWin = checkFourMermaids(room, player);
  if (mermaidWin) return { ok: true, notification: mermaidWin, soundEvents: buildOutcomeSoundEvents(room) };

  room.turnPhase = 'PLAY';
  return {
    ok: true,
    notification: makeNotification(
      room,
      `${player.avatar} ${player.name} pulled a card from Discard Pile ${effectivePile} with their Crabs!`,
      'duo'
    ),
  };
}

export function resolveSharkSwimmer(
  room: RoomState,
  playerId: string,
  targetPlayerId: string,
  stealToken?: string
): ActionResult {
  const check = requireActivePlayer(room, playerId, [
    'SHARK_SWIMMER_PICK_CARD',
    'SHARK_SWIMMER_TARGET',
  ]);
  if (!check.ok) return check;
  const { player } = check;

  const effectiveTargetId = room.pendingStealTargetId ?? targetPlayerId;
  const eligible = getEligibleStealTargets(room, player.id);
  if (!eligible.some((t) => t.id === effectiveTargetId)) {
    return { ok: false, error: 'Invalid steal target.' };
  }

  const target = room.players.find((p) => p.id === effectiveTargetId)!;
  let stealIdx = -1;

  if (stealToken && room.pendingStealSlots.length > 0) {
    const slot = room.pendingStealSlots.find((s) => s.token === stealToken);
    if (!slot) {
      return { ok: false, error: 'Selected hidden card is no longer available.' };
    }
    stealIdx = target.hand.findIndex((c) => c.id === slot.cardId);
  }

  if (stealIdx === -1) {
    stealIdx = Math.floor(Math.random() * target.hand.length);
  }

  const [stolen] = target.hand.splice(stealIdx, 1);
  player.hand.push(stolen);
  bumpStat(room.matchStats.stealsByPlayer, player.id);
  bumpStat(room.matchStats.timesStolenByPlayer, target.id);
  bumpStat(room.roundActionStats.stealsByPlayer, player.id);
  if (isPlayerScoreLeader(room, target.id)) room.roundActionStats.stoleFromLeaderByPlayer[player.id] = true;
  ensureScoreboardEntry(room, player).stealsMade += 1;
  const stealStreaks = recordStealForStreaks(room.streaks, player.id, target.id);
  room.pendingStealTargetId = null;
  room.pendingStealSlots = [];

  player.lastActionNotice = `Stole ${stolen.color} ${stolen.label} from ${target.name}!`;
  target.lastActionNotice = `${player.avatar} ${player.name} stole your ${stolen.color} ${stolen.label}!`;

  const soundEvents: SoundEvent[] = [
    { target: 'host', sound: 'steal_success' },
    { target: player.id, sound: 'steal_success' },
    { target: target.id, sound: 'steal_victim' },
    ...(stealStreaks.length > 0 ? [{ target: 'host', sound: 'streak_unlock' as const, delayMs: 280 }] : []),
  ];

  const stealBanter = [
    maybeCreateBanter(player, 'steal_done'),
    maybeCreateBanter(target, 'got_stolen'),
  ].filter((x): x is NonNullable<typeof x> => Boolean(x));

  const mermaidWin = checkFourMermaids(room, player);
  if (mermaidWin) {
    const mLine = maybeCreateBanter(player, 'mermaid_win', true);
    return {
      ok: true,
      notification: mermaidWin,
      soundEvents,
      banter: mLine ? [mLine] : stealBanter,
    };
  }

  room.turnPhase = 'PLAY';
  return {
    ok: true,
    notification: makeNotification(
      room,
      `🦈 ${player.avatar} ${player.name} stole a card from ${target.name}!`,
      'steal'
    ),
    playerNotices: {
      [target.id]: target.lastActionNotice,
    },
    soundEvents,
    banter: stealBanter.length > 0 ? stealBanter : undefined,
  };
}

export function resolveLobster(
  room: RoomState,
  playerId: string,
  chosenCardId: string
): ActionResult {
  const check = requireActivePlayer(room, playerId, ['LOBSTER_PICK_CARD']);
  if (!check.ok) return check;
  const { player } = check;

  const idx = room.pendingLobsterChoices.findIndex((c) => c.id === chosenCardId);
  if (idx === -1) {
    return { ok: false, error: 'Chosen card is not in the Lobster draw choices.' };
  }

  const [kept] = room.pendingLobsterChoices.splice(idx, 1);
  player.hand.push(kept);
  const returnedCount = room.pendingLobsterChoices.length;
  room.deck = shuffleDeck([...room.deck, ...room.pendingLobsterChoices]);
  room.pendingLobsterChoices = [];
  player.lastActionNotice = `🦞 Took ${kept.color} ${kept.label}! Returned ${returnedCount} card${returnedCount === 1 ? '' : 's'} & shuffled deck.`;

  const mermaidWin = checkFourMermaids(room, player);
  if (mermaidWin) return { ok: true, notification: mermaidWin, soundEvents: buildOutcomeSoundEvents(room) };

  if (room.deck.length === 0) {
    return { ok: true, notification: finalizeRound(room, 'DECK_EMPTY', null), soundEvents: buildOutcomeSoundEvents(room) };
  }

  room.turnPhase = 'PLAY';
  return {
    ok: true,
    notification: makeNotification(
      room,
      `🦞 ${player.avatar} ${player.name} kept 1 card from Lobster + Crab and shuffled the deck.`,
      'duo'
    ),
  };
}

function advanceTurnAfterPass(
  room: RoomState,
  player: InternalPlayer
): { endedNotification?: GameNotification; normalNotification?: GameNotification } {
  if (room.extraTurnPending) {
    room.extraTurnPending = false;
    room.turnPhase = 'DRAW';
    resetTurnDeadline(room);
    player.lastActionNotice = 'Extra turn from your Boat pair! Draw again.';
    return {
      normalNotification: makeNotification(
        room,
        `${player.avatar} ${player.name} takes their bonus Boat turn!`,
        'duo'
      ),
    };
  }

  if (room.lastChanceCallerId !== null) {
    player.lastChanceDone = true;
    room.lastChanceRemainingIds.shift();
    if (room.lastChanceRemainingIds.length === 0) {
      return { endedNotification: finalizeRound(room, 'LAST_CHANCE', room.lastChanceCallerId) };
    }
    const nextId = room.lastChanceRemainingIds[0];
    room.currentTurnIndex = room.players.findIndex((p) => p.id === nextId);
    room.turnPhase = 'DRAW';
    resetTurnDeadline(room);
    const nextPlayer = room.players[room.currentTurnIndex];
    return {
      normalNotification: makeNotification(
        room,
        `LAST CHANCE: ${nextPlayer.avatar} ${nextPlayer.name}'s final turn!`,
        'alert'
      ),
    };
  }

  room.currentTurnIndex = (room.currentTurnIndex + 1) % room.players.length;
  room.turnPhase = 'DRAW';
  resetTurnDeadline(room);
  const nextPlayer = room.players[room.currentTurnIndex];
  return {
    normalNotification: makeNotification(room, `${nextPlayer.avatar} ${nextPlayer.name}'s turn.`, 'info'),
  };
}

export function handleTurnTimeout(room: RoomState): ActionResult {
  room.lastActivityAt = Date.now();
  if (room.status !== 'PLAYING') {
    return { ok: false, error: 'Round is not active.' };
  }
  const player = getCurrentPlayer(room);
  if (!player) return { ok: false, error: 'No active player.' };
  room.turnDeadlineAt = null;
  room.extraTurnPending = false;

  if (room.turnPhase === 'DRAW') {
    if (room.deck.length === 0) {
      return { ok: true, notification: finalizeRound(room, 'DECK_EMPTY', null), soundEvents: [{ target: 'room', sound: 'blitz_buzzer' }, ...buildOutcomeSoundEvents(room, 400)] };
    }
    player.jellyfishRestricted = false;
    const drawn = room.deck.pop()!;
    player.hand.push(drawn);
    player.lastActionNotice = `⏰ Time's up! Auto-drew ${drawn.color} ${drawn.label} and passed.`;
    const mermaidWin = checkFourMermaids(room, player);
    if (mermaidWin) {
      return { ok: true, notification: mermaidWin, soundEvents: [{ target: 'room', sound: 'blitz_buzzer' }, ...buildOutcomeSoundEvents(room, 400)] };
    }
    if (room.deck.length === 0) {
      return { ok: true, notification: finalizeRound(room, 'DECK_EMPTY', null), soundEvents: [{ target: 'room', sound: 'blitz_buzzer' }, ...buildOutcomeSoundEvents(room, 400)] };
    }
  } else if (room.turnPhase === 'KEEP_DRAWN' && room.pendingDrawChoices.length > 0) {
    const kept = room.pendingDrawChoices.shift()!;
    player.hand.push(kept);
    const mustPile = getMustDiscardToPile(room) ?? 'A';
    if (room.pendingDrawChoices.length > 0) {
      getPile(room, mustPile).push(...room.pendingDrawChoices);
    }
    room.pendingDrawChoices = [];
    player.lastActionNotice = `⏰ Time's up! Auto-kept ${kept.label} and passed.`;
    const mermaidWin = checkFourMermaids(room, player);
    if (mermaidWin) {
      return { ok: true, notification: mermaidWin, soundEvents: [{ target: 'room', sound: 'blitz_buzzer' }, ...buildOutcomeSoundEvents(room, 400)] };
    }
    if (room.deck.length === 0) {
      return { ok: true, notification: finalizeRound(room, 'DECK_EMPTY', null), soundEvents: [{ target: 'room', sound: 'blitz_buzzer' }, ...buildOutcomeSoundEvents(room, 400)] };
    }
  } else if (room.turnPhase === 'LOBSTER_PICK_CARD' && room.pendingLobsterChoices.length > 0) {
    room.deck = shuffleDeck([...room.deck, ...room.pendingLobsterChoices]);
    room.pendingLobsterChoices = [];
    player.lastActionNotice = `⏰ Time's up! Lobster search cancelled and turn passed.`;
  } else {
    room.pendingDrawChoices = [];
    room.pendingCrabPile = null;
    room.pendingStealTargetId = null;
    room.pendingStealSlots = [];
    player.lastActionNotice = `⏰ Time's up! Turn passed automatically.`;
  }

  const advance = advanceTurnAfterPass(room, player);
  return {
    ok: true,
    notification:
      advance.endedNotification ??
      makeNotification(room, `⏰ Shot clock expired for ${player.avatar} ${player.name}! Auto-drew & passed.`, 'alert'),
    soundEvents: [
      { target: 'room', sound: 'blitz_buzzer' },
      ...(advance.endedNotification ? buildOutcomeSoundEvents(room, 450) : []),
    ],
  };
}

export function endTurn(
  room: RoomState,
  playerId: string,
  action: 'PASS' | 'STOP' | 'LAST_CHANCE'
): ActionResult {
  const check = requireActivePlayer(room, playerId, ['PLAY']);
  if (!check.ok) return check;
  const { player } = check;

  const breakdown = calculateScore(player.hand, player.playedDuos, getPlayerEventFlags(room, player));
  const minEndScore = getPlayerMinEndScore(room, player);

  if (action === 'STOP') {
    if (room.lastChanceCallerId !== null) {
      return { ok: false, error: 'Last Chance is already active — finish your turn.' };
    }
    if (!canPlayerCallStop(room, player)) {
      return { ok: false, error: '🐡 Diodon Fish forbids STOP — you must call LAST CHANCE!' };
    }
    if (breakdown.cardPoints < minEndScore) {
      return { ok: false, error: `You need at least ${minEndScore} points to call STOP.` };
    }
    const stopNotif = finalizeRound(room, 'STOP', player.id);
    const stopBanter = [maybeCreateBanter(player, 'stop', true)];
    const topPts = Math.max(...(room.roundSummary?.players.map((p) => p.roundPointsEarned) ?? [0]));
    const roundReactor = room.players.find((p) => p.isBot && p.id !== player.id);
    if (roundReactor && room.roundSummary) {
      const rSum = room.roundSummary.players.find((s) => s.playerId === roundReactor.id);
      if (rSum) {
        stopBanter.push(
          maybeCreateBanter(roundReactor, rSum.roundPointsEarned === topPts ? 'round_win' : 'round_lose')
        );
      }
    }
    return {
      ok: true,
      notification: stopNotif,
      soundEvents: [
        { target: 'room', sound: 'stop_call' },
        ...buildOutcomeSoundEvents(room, 580),
      ],
      banter: stopBanter.filter((x): x is NonNullable<typeof x> => Boolean(x)),
    };
  }

  if (action === 'LAST_CHANCE') {
    if (room.lastChanceCallerId !== null) {
      return { ok: false, error: 'Last Chance is already active.' };
    }
    if (breakdown.cardPoints < minEndScore) {
      return { ok: false, error: `You need at least ${minEndScore} points to call LAST CHANCE.` };
    }

    room.lastChanceCallerId = player.id;
    player.isLocked = true;
    room.extraTurnPending = false;
    player.lastActionNotice = 'You called LAST CHANCE! Your hand is locked until everyone finishes 1 turn.';

    const remaining: string[] = [];
    for (let offset = 1; offset < room.players.length; offset++) {
      const idx = (room.currentTurnIndex + offset) % room.players.length;
      remaining.push(room.players[idx].id);
    }
    room.lastChanceRemainingIds = remaining;

    if (remaining.length === 0) {
      return {
        ok: true,
        notification: finalizeRound(room, 'LAST_CHANCE', player.id),
        soundEvents: [
          { target: 'room', sound: 'last_chance' },
          ...buildOutcomeSoundEvents(room, 850),
        ],
      };
    }

    room.currentTurnIndex = room.players.findIndex((p) => p.id === remaining[0]);
    room.turnPhase = 'DRAW';
    resetTurnDeadline(room);

    const nextPlayer = room.players[room.currentTurnIndex];
    const lcBanter = [maybeCreateBanter(player, 'last_chance', true)];
    const reactor = room.players.find((p) => p.isBot && p.id !== player.id);
    if (reactor) {
      lcBanter.push(maybeCreateBanter(reactor, 'react_last_chance'));
    }
    return {
      ok: true,
      notification: makeNotification(
        room,
        `🚨 ${player.avatar} ${player.name} called LAST CHANCE! Every other player gets 1 final turn. (${nextPlayer.name} is up!)`,
        'alert'
      ),
      soundEvents: [{ target: 'room', sound: 'last_chance' }],
      banter: lcBanter.filter((x): x is NonNullable<typeof x> => Boolean(x)),
    };
  }

  // PASS — Extra Pepper: The Angelfish lets you take 1 discard card if A & B share the same color
  if (!room.extraTurnPending && playerHasEvent(room, player, 'angelfish')) {
    const topA = getTopCard(room.discardA);
    const topB = getTopCard(room.discardB);
    if (topA && topB && topA.color === topB.color) {
      room.turnPhase = 'ANGELFISH_PICK';
      player.lastActionNotice = `🐠 Angelfish! Both piles show ${topA.color} — take 1 or skip.`;
      return {
        ok: true,
        notification: makeNotification(
          room,
          `🐠 ${player.avatar} ${player.name} triggered The Angelfish (${topA.color} match)!`,
          'duo'
        ),
      };
    }
  }

  const advance = advanceTurnAfterPass(room, player);
  return {
    ok: true,
    notification: advance.endedNotification ?? advance.normalNotification,
    soundEvents: advance.endedNotification ? buildOutcomeSoundEvents(room) : undefined,
  };
}

export function getPublicGameState(room: RoomState): PublicGameState {
  const current = getCurrentPlayer(room);
  return {
    roomCode: room.roomCode,
    joinUrl: `${room.joinBaseUrl}/play/${room.roomCode}`,
    status: room.status,
    extraSalt: room.extraSalt,
    extraPepper: room.extraPepper,
    modifiers: { ...room.modifiers },
    activeRoundEvent: room.activeRoundEvent,
    eventDeckCount: room.eventDeck.length,
    roundNumber: room.roundNumber,
    targetScore: room.targetScore,
    players: room.players.map((p) => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      avatarColor: p.avatarColor,
      score: p.score,
      cardCount: p.hand.length,
      playedDuos: p.playedDuos,
      connected: p.connected,
      isBot: p.isBot,
      isLocked: p.isLocked,
      lastChanceDone: p.lastChanceDone,
      jellyfishRestricted: p.jellyfishRestricted,
      personalEvent: p.personalEvent,
      hasCoralShield: p.coralShieldCard !== null,
      streaks: getPlayerStreakBadges(room.streaks, p.id),
    })),
    deckCount: room.deck.length,
    discardA: getTopCard(room.discardA),
    discardACount: room.discardA.length,
    discardB: getTopCard(room.discardB),
    discardBCount: room.discardB.length,
    currentTurnPlayerId: current?.id ?? null,
    turnPhase: room.turnPhase,
    turnDeadlineAt: room.turnDeadlineAt,
    extraTurnPending: room.extraTurnPending,
    suddenDeathActive: room.suddenDeathActive,
    suddenDeathContenderIds: [...room.suddenDeathContenderIds],
    tournament: room.tournament ? { ...room.tournament, winsByPlayer: { ...room.tournament.winsByPlayer }, draftOptions: [...room.tournament.draftOptions], draftedHistory: [...room.tournament.draftedHistory], championIds: [...room.tournament.championIds] } : null,
    lastChanceCallerId: room.lastChanceCallerId,
    lastChanceRemainingIds: [...room.lastChanceRemainingIds],
    roundSummary: room.roundSummary,
    matchReceipt: room.matchReceipt,
    scoreboard: getSortedScoreboard(room),
    winnerIds: [...room.winnerIds],
    notifications: [...room.notifications],
  };
}

export function getPrivatePlayerState(room: RoomState, playerId: string): PrivatePlayerState | null {
  const player = room.players.find((p) => p.id === playerId);
  if (!player) return null;

  const current = getCurrentPlayer(room);
  const isMyTurn = current?.id === player.id && room.status === 'PLAYING';
  const breakdown = calculateScore(player.hand, player.playedDuos, getPlayerEventFlags(room, player));
  const minEndScore = getPlayerMinEndScore(room, player);
  const canCallStop = canPlayerCallStop(room, player);
  const waterRodeoActive = playerHasEvent(room, player, 'water_rodeo');
  const canActivateCoralReef =
    isMyTurn &&
    (room.turnPhase === 'DRAW' || room.turnPhase === 'PLAY') &&
    playerHasEvent(room, player, 'coral_reef') &&
    player.coralShieldCard === null &&
    player.hand.some((c) => c.type === 'shell');
  const lastChanceCaller = room.lastChanceCallerId
    ? room.players.find((p) => p.id === room.lastChanceCallerId) ?? null
    : null;

  const privateState: PrivatePlayerState = {
    playerId: player.id,
    name: player.name,
    avatar: player.avatar,
    avatarColor: player.avatarColor,
    roomCode: room.roomCode,
    status: room.status,
    extraSalt: room.extraSalt,
    extraPepper: room.extraPepper,
    modifiers: { ...room.modifiers },
    activeRoundEvent: room.activeRoundEvent,
    personalEvent: player.personalEvent,
    hasCoralShield: player.coralShieldCard !== null,
    secretBounty: room.modifiers.secretBounties ? room.secretBounties[player.id] ?? null : null,
    streaks: getPlayerStreakBadges(room.streaks, player.id),
    turnDeadlineAt: room.turnDeadlineAt,
    suddenDeathActive: room.suddenDeathActive,
    suddenDeathContenderIds: [...room.suddenDeathContenderIds],
    tournament: room.tournament ? { ...room.tournament, winsByPlayer: { ...room.tournament.winsByPlayer }, draftOptions: [...room.tournament.draftOptions], draftedHistory: [...room.tournament.draftedHistory], championIds: [...room.tournament.championIds] } : null,
    waterRodeoActive,
    canActivateCoralReef,
    minEndScore,
    canCallStop,
    roundNumber: room.roundNumber,
    isMyTurn,
    turnPhase: isMyTurn ? room.turnPhase : null,
    extraTurnPending: isMyTurn ? room.extraTurnPending : false,
    isLocked: player.isLocked,
    jellyfishRestricted: player.jellyfishRestricted,
    hand: [...player.hand],
    playedDuos: player.playedDuos,
    totalScore: player.score,
    targetScore: room.targetScore,
    currentCalculatedScore: breakdown.cardPoints,
    scoreBreakdown: breakdown,
    canEndRound:
      isMyTurn &&
      room.turnPhase === 'PLAY' &&
      room.lastChanceCallerId === null &&
      breakdown.cardPoints >= minEndScore,
    canPass: isMyTurn && room.turnPhase === 'PLAY',
    discardA: getTopCard(room.discardA),
    discardACount: room.discardA.length,
    discardB: getTopCard(room.discardB),
    discardBCount: room.discardB.length,
    deckCount: room.deck.length,
    currentTurnPlayerName: current?.name ?? null,
    lastChanceCallerId: room.lastChanceCallerId,
    lastChanceCallerName: lastChanceCaller?.name ?? null,
    roundSummary: room.roundSummary,
    matchReceipt: room.matchReceipt,
    scoreboard: getSortedScoreboard(room),
    winnerIds: [...room.winnerIds],
    playersSummary: room.players.map((p) => ({
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      avatarColor: p.avatarColor,
      score: p.score,
      cardCount: p.hand.length,
      isLocked: p.isLocked,
      jellyfishRestricted: p.jellyfishRestricted,
      personalEvent: p.personalEvent,
      hasCoralShield: p.coralShieldCard !== null,
      connected: p.connected,
      isBot: p.isBot,
    })),
    lastActionNotice: player.lastActionNotice,
  };

  if (isMyTurn && room.turnPhase === 'KEEP_DRAWN') {
    privateState.pendingDrawChoices = [...room.pendingDrawChoices];
    privateState.mustDiscardToPile = getMustDiscardToPile(room);
  }

  if (isMyTurn && room.turnPhase === 'CRAB_PICK_CARD' && room.pendingCrabPile) {
    privateState.pendingCrabPile = room.pendingCrabPile;
    // Show top card first for intuitive mobile picking
    privateState.pendingDiscardPileChoices = [...getPile(room, room.pendingCrabPile)].reverse();
  }

  if (isMyTurn && room.turnPhase === 'SHARK_SWIMMER_TARGET') {
    privateState.eligibleStealTargets = getEligibleStealTargets(room, player.id);
  }

  if (
    isMyTurn &&
    (room.turnPhase === 'SHARK_SWIMMER_PICK_CARD' || room.turnPhase === 'RODEO_SWIMMER_SWAP')
  ) {
    if (room.pendingStealTargetId) {
      const target = room.players.find((p) => p.id === room.pendingStealTargetId);
      if (target) {
        privateState.pendingStealTarget = {
          id: target.id,
          name: target.name,
          avatar: target.avatar,
          avatarColor: target.avatarColor,
          cardCount: target.hand.length,
        };
        privateState.pendingStealCardSlots = room.pendingStealSlots.map((s) => ({
          token: s.token,
          slotNumber: s.slotNumber,
        }));
      }
    } else if (room.turnPhase === 'RODEO_SWIMMER_SWAP') {
      privateState.eligibleStealTargets = getEligibleStealTargets(room, player.id);
    }
  }

  if (isMyTurn && room.turnPhase === 'RODEO_SHARK_STEAL') {
    privateState.eligibleStealTargets = getEligibleDuoStealTargets(room, player.id);
  }

  if (isMyTurn && room.turnPhase === 'LOBSTER_PICK_CARD') {
    privateState.pendingLobsterChoices = [...room.pendingLobsterChoices];
  }

  return privateState;
}
