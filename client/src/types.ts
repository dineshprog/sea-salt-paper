export type CardColor =
  | 'Dark Blue'
  | 'Light Blue'
  | 'Yellow'
  | 'Black'
  | 'Light Grey'
  | 'Light Green'
  | 'Purple'
  | 'Light Orange'
  | 'Light Pink'
  | 'Pink'
  | 'White';

export type CardCategory = 'duo' | 'collector' | 'multiplier' | 'mermaid' | 'special';

export type CardType =
  | 'crab'
  | 'boat'
  | 'fish'
  | 'swimmer'
  | 'shark'
  | 'shell'
  | 'octopus'
  | 'penguin'
  | 'sailor'
  | 'lighthouse'
  | 'fish_shoal'
  | 'penguin_colony'
  | 'captain'
  | 'mermaid'
  | 'jellyfish'
  | 'lobster'
  | 'starfish'
  | 'seahorse'
  | 'crab_cast';

export type DuoKind =
  | 'crab'
  | 'boat'
  | 'fish'
  | 'shark_swimmer'
  | 'jellyfish_swimmer'
  | 'lobster_crab'
  | 'rodeo_swimmer'
  | 'rodeo_shark';
export type PileId = 'A' | 'B';
export type RoomStatus = 'LOBBY' | 'PLAYING' | 'ROUND_END' | 'GAME_END';
export type TurnPhase =
  | 'DRAW'
  | 'KEEP_DRAWN'
  | 'PLAY'
  | 'CRAB_PICK_PILE'
  | 'CRAB_PICK_CARD'
  | 'SHARK_SWIMMER_TARGET'
  | 'SHARK_SWIMMER_PICK_CARD'
  | 'LOBSTER_PICK_CARD'
  | 'ANGELFISH_PICK'
  | 'RODEO_SWIMMER_SWAP'
  | 'RODEO_SHARK_STEAL';

export type EventId =
  | 'hermit_crab'
  | 'sunfish'
  | 'water_rodeo'
  | 'dance_of_shells'
  | 'kraken'
  | 'tornado'
  | 'dance_of_mermaids'
  | 'treasure_chest'
  | 'diodon_fish'
  | 'angelfish'
  | 'dolphins'
  | 'coral_reef';

export interface EventCard {
  id: EventId;
  name: string;
  trophy: '+' | '-';
  emoji: string;
  color: string;
  summary: string;
}

export type SuddenDeathMode = 'off' | 'tie' | 'close';
export type BlitzSeconds = 0 | 15 | 25;

export interface GameModifiers {
  turbo20: boolean;
  lowCall5: boolean;
  doubleSharks: boolean;
  mermaidRush3: boolean;
  extraStarfish: boolean;
  secretBounties: boolean;
  blitzSeconds: BlitzSeconds;
  suddenDeathMode: SuddenDeathMode;
  tournamentMode: boolean;
}

export const DEFAULT_GAME_MODIFIERS: GameModifiers = {
  turbo20: false,
  lowCall5: false,
  doubleSharks: false,
  mermaidRush3: false,
  extraStarfish: false,
  secretBounties: false,
  blitzSeconds: 0,
  suddenDeathMode: 'off',
  tournamentMode: false,
};

export interface SecretBounty {
  id: string;
  emoji: string;
  title: string;
  description: string;
  bonus: number;
  completed?: boolean;
  voided?: boolean;
}

export interface StreakBadge {
  id: string;
  emoji: string;
  title: string;
  description: string;
  tone: 'hot' | 'cold' | 'wild' | 'gold';
}

export interface TournamentDraftOption {
  id: string;
  emoji: string;
  label: string;
  description: string;
  patch: {
    extraSalt?: boolean;
    extraPepper?: boolean;
    modifiers?: Partial<GameModifiers>;
  };
}

export interface TournamentState {
  active: boolean;
  targetMatchWins: number;
  gameNumber: number;
  winsByPlayer: Record<string, number>;
  draftPending: boolean;
  drafterId: string | null;
  drafterName: string | null;
  draftOptions: TournamentDraftOption[];
  draftedHistory: string[];
  championIds: string[];
}

export interface RoomScoreboardEntry {
  playerId: string;
  name: string;
  avatar: string;
  avatarColor: string;
  isBot: boolean;
  gamesPlayed: number;
  gamesWon: number;
  roundsWon: number;
  totalPoints: number;
  stealsMade: number;
  lastChanceWon: number;
  lastChanceLost: number;
  mermaidWins: number;
}

export interface MatchAward {
  id: string;
  emoji: string;
  title: string;
  winnerName: string;
  winnerAvatar: string;
  winnerColor: string;
  statLabel: string;
}

export interface MatchReceiptPlayer {
  playerId: string;
  name: string;
  avatar: string;
  avatarColor: string;
  isBot: boolean;
  finalScore: number;
  rank: number;
  isWinner: boolean;
  roundsWon: number;
  duosPlayed: number;
  stealsMade: number;
  lastChanceWon: number;
  lastChanceLost: number;
  biggestRound: number;
}

export interface MatchReceipt {
  roomCode: string;
  completedAt: number;
  targetScore: number;
  totalRounds: number;
  endReason: RoundEndReason;
  extraSalt: boolean;
  extraPepper: boolean;
  modifiers: GameModifiers;
  players: MatchReceiptPlayer[];
  awards: MatchAward[];
}

export type SoundKind =
  | 'card_draw_deck'
  | 'card_keep'
  | 'card_pick_discard'
  | 'duo_crab'
  | 'duo_boat'
  | 'duo_fish'
  | 'duo_lobster'
  | 'duo_starfish_trio'
  | 'shark_alert'
  | 'steal_success'
  | 'steal_victim'
  | 'jellyfish_zap'
  | 'stop_call'
  | 'last_chance'
  | 'winner'
  | 'trumpet_win'
  | 'loser'
  | 'blitz_tick'
  | 'blitz_buzzer'
  | 'sudden_death'
  | 'streak_unlock'
  | 'tournament_win';

export interface Card {
  id: string;
  type: CardType;
  category: CardCategory;
  color: CardColor;
  hex: string;
  label: string;
  expansion?: 'extra_salt';
}

export interface PlayedDuo {
  id: string;
  cards: Card[];
  kind: DuoKind;
  isTrio?: boolean;
  points?: number;
}

export interface ColorCount {
  color: CardColor;
  hex: string;
  count: number;
}

export interface ScoreBreakdown {
  duos: number;
  duoCount: number;
  shells: number;
  shellCount: number;
  octopuses: number;
  octopusCount: number;
  penguins: number;
  penguinCount: number;
  sailors: number;
  sailorCount: number;
  lighthouse: number;
  fishShoal: number;
  penguinColony: number;
  captain: number;
  crabCast: number;
  seahorse: number;
  seahorseTarget: string | null;
  mermaids: number;
  mermaidCount: number;
  mermaidDetails: { color: CardColor; hex: string; count: number }[];
  colorCounts: ColorCount[];
  cardPoints: number;
  colorBonus: number;
  colorBonusColor: CardColor | null;
}

export interface PlayerRoundSummary {
  playerId: string;
  name: string;
  avatar: string;
  avatarColor: string;
  hand: Card[];
  playedDuos: PlayedDuo[];
  breakdown: ScoreBreakdown;
  roundPointsEarned: number;
  previousTotal: number;
  newTotal: number;
  isCaller: boolean;
  isBot?: boolean;
  callerSucceeded: boolean | null;
  reason: string;
  bounty?: SecretBounty | null;
  bountyBonus?: number;
}

export type RoundEndReason = 'STOP' | 'LAST_CHANCE' | 'DECK_EMPTY' | 'FOUR_MERMAIDS';

export interface RoundSummary {
  roundNumber: number;
  endReason: RoundEndReason;
  callerId: string | null;
  callerName: string | null;
  callerWon: boolean | null;
  winnerIds: string[];
  eventOutcome?: string | null;
  suddenDeathTriggered?: boolean;
  suddenDeathRound?: boolean;
  suddenDeathContenderIds?: string[];
  players: PlayerRoundSummary[];
}

export interface GameNotification {
  id: string;
  message: string;
  kind: 'info' | 'duo' | 'steal' | 'alert' | 'win';
  timestamp: number;
}

export interface BanterMessage {
  id: string;
  playerId: string;
  name: string;
  avatar: string;
  avatarColor: string;
  text: string;
  timestamp: number;
}

export interface PublicPlayer {
  id: string;
  name: string;
  avatar: string;
  avatarColor: string;
  score: number;
  cardCount: number;
  playedDuos: PlayedDuo[];
  connected: boolean;
  isBot: boolean;
  isLocked: boolean;
  lastChanceDone: boolean;
  jellyfishRestricted: boolean;
  personalEvent: EventCard | null;
  hasCoralShield: boolean;
  streaks: StreakBadge[];
}

export interface PublicGameState {
  roomCode: string;
  joinUrl: string;
  status: RoomStatus;
  extraSalt: boolean;
  extraPepper: boolean;
  modifiers: GameModifiers;
  activeRoundEvent: EventCard | null;
  eventDeckCount: number;
  roundNumber: number;
  targetScore: number;
  players: PublicPlayer[];
  deckCount: number;
  discardA: Card | null;
  discardACount: number;
  discardB: Card | null;
  discardBCount: number;
  currentTurnPlayerId: string | null;
  turnPhase: TurnPhase | null;
  turnDeadlineAt: number | null;
  extraTurnPending: boolean;
  suddenDeathActive: boolean;
  suddenDeathContenderIds: string[];
  tournament: TournamentState | null;
  lastChanceCallerId: string | null;
  lastChanceRemainingIds: string[];
  roundSummary: RoundSummary | null;
  matchReceipt: MatchReceipt | null;
  scoreboard: RoomScoreboardEntry[];
  winnerIds: string[];
  notifications: GameNotification[];
}

export interface StealTarget {
  id: string;
  name: string;
  avatar: string;
  avatarColor: string;
  cardCount: number;
  playedDuos?: PlayedDuo[];
}

export interface PendingStealSlot {
  token: string;
  slotNumber: number;
}

export interface PrivatePlayerState {
  playerId: string;
  name: string;
  avatar: string;
  avatarColor: string;
  roomCode: string;
  status: RoomStatus;
  extraSalt: boolean;
  extraPepper: boolean;
  modifiers: GameModifiers;
  activeRoundEvent: EventCard | null;
  personalEvent: EventCard | null;
  hasCoralShield: boolean;
  secretBounty: SecretBounty | null;
  streaks: StreakBadge[];
  turnDeadlineAt: number | null;
  suddenDeathActive: boolean;
  suddenDeathContenderIds: string[];
  tournament: TournamentState | null;
  waterRodeoActive: boolean;
  canActivateCoralReef: boolean;
  minEndScore: number;
  canCallStop: boolean;
  roundNumber: number;
  isMyTurn: boolean;
  turnPhase: TurnPhase | null;
  extraTurnPending: boolean;
  isLocked: boolean;
  jellyfishRestricted: boolean;
  hand: Card[];
  playedDuos: PlayedDuo[];
  totalScore: number;
  targetScore: number;
  pendingDrawChoices?: Card[];
  mustDiscardToPile?: PileId | null;
  pendingCrabPile?: PileId | null;
  pendingDiscardPileChoices?: Card[];
  eligibleStealTargets?: StealTarget[];
  pendingStealTarget?: StealTarget | null;
  pendingStealCardSlots?: PendingStealSlot[];
  pendingLobsterChoices?: Card[];
  currentCalculatedScore: number;
  scoreBreakdown: ScoreBreakdown;
  canEndRound: boolean;
  canPass: boolean;
  discardA: Card | null;
  discardACount: number;
  discardB: Card | null;
  discardBCount: number;
  deckCount: number;
  currentTurnPlayerName: string | null;
  lastChanceCallerId: string | null;
  lastChanceCallerName: string | null;
  roundSummary: RoundSummary | null;
  matchReceipt: MatchReceipt | null;
  scoreboard: RoomScoreboardEntry[];
  winnerIds: string[];
  playersSummary: {
    id: string;
    name: string;
    avatar: string;
    avatarColor: string;
    score: number;
    cardCount: number;
    isLocked: boolean;
    jellyfishRestricted: boolean;
    personalEvent: EventCard | null;
    hasCoralShield: boolean;
    connected: boolean;
    isBot: boolean;
  }[];
  lastActionNotice: string | null;
}

export function canPairAsDuo(a: Card, b: Card, allowWaterRodeo = false): DuoKind | null {
  if (a.id === b.id) return null;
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

export function canPlayAsStarfishTrio(cards: Card[], allowWaterRodeo = false): DuoKind | null {
  if (cards.length !== 3) return null;
  const starIdx = cards.findIndex((c) => c.type === 'starfish');
  if (starIdx === -1) return null;
  const others = cards.filter((_, idx) => idx !== starIdx);
  return canPairAsDuo(others[0], others[1], allowWaterRodeo);
}
