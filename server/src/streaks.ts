import { StreakBadge } from './types.js';

export const STREAK_CATALOG: Record<string, StreakBadge> = {
  hot_streak: {
    id: 'hot_streak',
    emoji: '🔥',
    title: 'Hot Streak',
    description: 'Won 2 rounds in a row',
    tone: 'hot',
  },
  on_fire: {
    id: 'on_fire',
    emoji: '🌋',
    title: 'On Fire',
    description: 'Won 3+ rounds in a row',
    tone: 'gold',
  },
  cold_streak: {
    id: 'cold_streak',
    emoji: '🧊',
    title: 'Ice Cold',
    description: 'Finished last (or 0 pts) 2 rounds in a row',
    tone: 'cold',
  },
  shark_hunter: {
    id: 'shark_hunter',
    emoji: '🦈',
    title: 'Shark Hunter',
    description: 'Stole 2+ cards in a row',
    tone: 'wild',
  },
  nemesis: {
    id: 'nemesis',
    emoji: '😈',
    title: 'Nemesis',
    description: 'Targeted the same rival 2+ steals in a row',
    tone: 'hot',
  },
  target_lock: {
    id: 'target_lock',
    emoji: '🧲',
    title: 'Shark Magnet',
    description: 'Got stolen from 2+ times without retaliating',
    tone: 'cold',
  },
  duo_machine: {
    id: 'duo_machine',
    emoji: '🦀',
    title: 'Duo Machine',
    description: 'Played 3+ duos/trios in one round',
    tone: 'wild',
  },
  boat_captain: {
    id: 'boat_captain',
    emoji: '⛵',
    title: 'Boat Captain',
    description: 'Chained 2+ Boat pairs in one round',
    tone: 'wild',
  },
  clutch_king: {
    id: 'clutch_king',
    emoji: '🎯',
    title: 'Clutch Legend',
    description: 'Won 2+ Last Chance bets in a row',
    tone: 'gold',
  },
  gambler: {
    id: 'gambler',
    emoji: '🎲',
    title: 'Daredevil',
    description: 'Called Last Chance 2 rounds in a row',
    tone: 'hot',
  },
  bounty_hunter: {
    id: 'bounty_hunter',
    emoji: '🎭',
    title: 'Bounty Hunter',
    description: 'Completed 2+ Secret Bounties in a row',
    tone: 'gold',
  },
  high_roller: {
    id: 'high_roller',
    emoji: '🌊',
    title: 'Big Wave',
    description: 'Scored 12+ points in a single round',
    tone: 'hot',
  },
  comeback_kid: {
    id: 'comeback_kid',
    emoji: '🚀',
    title: 'Comeback Kid',
    description: 'Won a round right after finishing last',
    tone: 'gold',
  },
  zen_master: {
    id: 'zen_master',
    emoji: '🛡️',
    title: 'Zero-Risk Pro',
    description: 'Called STOP & won 2 rounds in a row',
    tone: 'wild',
  },
  match_dynasty: {
    id: 'match_dynasty',
    emoji: '👑',
    title: 'Dynasty',
    description: 'Won 2+ full matches in a row',
    tone: 'gold',
  },
};

export interface StreakTrackerState {
  roundWinStreak: Record<string, number>;
  coldStreak: Record<string, number>;
  wasLastPlace: Record<string, boolean>;
  lastStealTarget: Record<string, string | null>;
  sameTargetStealStreak: Record<string, number>;
  stealStreak: Record<string, number>;
  stolenUnanswered: Record<string, number>;
  lastChanceWinStreak: Record<string, number>;
  lastChanceCallStreak: Record<string, number>;
  stopWinStreak: Record<string, number>;
  bountyWinStreak: Record<string, number>;
  matchWinStreak: Record<string, number>;
  roundBadges: Record<string, Set<string>>;
  persistentBadges: Record<string, Set<string>>;
}

export function createEmptyStreakState(): StreakTrackerState {
  return {
    roundWinStreak: {},
    coldStreak: {},
    wasLastPlace: {},
    lastStealTarget: {},
    sameTargetStealStreak: {},
    stealStreak: {},
    stolenUnanswered: {},
    lastChanceWinStreak: {},
    lastChanceCallStreak: {},
    stopWinStreak: {},
    bountyWinStreak: {},
    matchWinStreak: {},
    roundBadges: {},
    persistentBadges: {},
  };
}

function addBadge(
  map: Record<string, Set<string>>,
  playerId: string,
  badgeId: string
): boolean {
  if (!STREAK_CATALOG[badgeId]) return false;
  if (!map[playerId]) map[playerId] = new Set();
  const isNew = !map[playerId].has(badgeId);
  map[playerId].add(badgeId);
  return isNew;
}

export function getPlayerStreakBadges(
  state: StreakTrackerState,
  playerId: string
): StreakBadge[] {
  const ids = new Set<string>();
  state.persistentBadges[playerId]?.forEach((id) => ids.add(id));
  state.roundBadges[playerId]?.forEach((id) => ids.add(id));
  return [...ids]
    .map((id) => STREAK_CATALOG[id])
    .filter((b): b is StreakBadge => Boolean(b))
    .slice(0, 5);
}

export function clearRoundTempBadges(state: StreakTrackerState): void {
  state.roundBadges = {};
}

export function recordStealForStreaks(
  state: StreakTrackerState,
  actorId: string,
  targetId: string
): StreakBadge[] {
  const unlocked: StreakBadge[] = [];

  state.stealStreak[actorId] = (state.stealStreak[actorId] ?? 0) + 1;
  state.stolenUnanswered[actorId] = 0;
  if (state.stealStreak[actorId] >= 2) {
    if (addBadge(state.persistentBadges, actorId, 'shark_hunter')) {
      unlocked.push(STREAK_CATALOG.shark_hunter);
    }
  }

  if (state.lastStealTarget[actorId] === targetId) {
    state.sameTargetStealStreak[actorId] = (state.sameTargetStealStreak[actorId] ?? 1) + 1;
  } else {
    state.lastStealTarget[actorId] = targetId;
    state.sameTargetStealStreak[actorId] = 1;
  }
  if (state.sameTargetStealStreak[actorId] >= 2) {
    if (addBadge(state.persistentBadges, actorId, 'nemesis')) {
      unlocked.push(STREAK_CATALOG.nemesis);
    }
  }

  state.stolenUnanswered[targetId] = (state.stolenUnanswered[targetId] ?? 0) + 1;
  state.stealStreak[targetId] = 0;
  if (state.stolenUnanswered[targetId] >= 2) {
    if (addBadge(state.persistentBadges, targetId, 'target_lock')) {
      unlocked.push(STREAK_CATALOG.target_lock);
    }
  }

  return unlocked;
}

export function recordDuoForStreaks(
  state: StreakTrackerState,
  playerId: string,
  duosThisRound: number,
  boatsThisRound: number
): StreakBadge[] {
  const unlocked: StreakBadge[] = [];
  if (duosThisRound >= 3 && addBadge(state.roundBadges, playerId, 'duo_machine')) {
    unlocked.push(STREAK_CATALOG.duo_machine);
  }
  if (boatsThisRound >= 2 && addBadge(state.roundBadges, playerId, 'boat_captain')) {
    unlocked.push(STREAK_CATALOG.boat_captain);
  }
  return unlocked;
}

export function recordRoundEndForStreaks(
  state: StreakTrackerState,
  opts: {
    playerIds: string[];
    roundPoints: Record<string, number>;
    roundWinnerIds: Set<string>;
    endReason: 'STOP' | 'LAST_CHANCE' | 'DECK_EMPTY' | 'FOUR_MERMAIDS';
    callerId: string | null;
    callerWon: boolean | null;
    bountyResults: Record<string, boolean | undefined>;
  }
): { playerId: string; badge: StreakBadge }[] {
  const unlocked: { playerId: string; badge: StreakBadge }[] = [];
  const minPts = Math.min(...opts.playerIds.map((id) => opts.roundPoints[id] ?? 0));
  const maxPts = Math.max(...opts.playerIds.map((id) => opts.roundPoints[id] ?? 0));

  for (const id of opts.playerIds) {
    const pts = opts.roundPoints[id] ?? 0;
    const won = opts.roundWinnerIds.has(id);
    const isLast = pts === minPts && (pts === 0 || opts.playerIds.length > 1 && minPts < maxPts);

    if (pts >= 12 && addBadge(state.roundBadges, id, 'high_roller')) {
      unlocked.push({ playerId: id, badge: STREAK_CATALOG.high_roller });
    }

    if (won) {
      if (state.wasLastPlace[id] && addBadge(state.roundBadges, id, 'comeback_kid')) {
        unlocked.push({ playerId: id, badge: STREAK_CATALOG.comeback_kid });
      }
      state.roundWinStreak[id] = (state.roundWinStreak[id] ?? 0) + 1;
      state.coldStreak[id] = 0;
      if (state.roundWinStreak[id] >= 2 && addBadge(state.persistentBadges, id, 'hot_streak')) {
        unlocked.push({ playerId: id, badge: STREAK_CATALOG.hot_streak });
      }
      if (state.roundWinStreak[id] >= 3 && addBadge(state.persistentBadges, id, 'on_fire')) {
        unlocked.push({ playerId: id, badge: STREAK_CATALOG.on_fire });
      }
    } else {
      state.roundWinStreak[id] = 0;
      state.persistentBadges[id]?.delete('hot_streak');
      state.persistentBadges[id]?.delete('on_fire');
    }

    if (isLast && !won) {
      state.coldStreak[id] = (state.coldStreak[id] ?? 0) + 1;
      if (state.coldStreak[id] >= 2 && addBadge(state.persistentBadges, id, 'cold_streak')) {
        unlocked.push({ playerId: id, badge: STREAK_CATALOG.cold_streak });
      }
    } else {
      state.coldStreak[id] = 0;
      state.persistentBadges[id]?.delete('cold_streak');
    }
    state.wasLastPlace[id] = isLast && !won;

    // Last Chance streaks
    if (opts.endReason === 'LAST_CHANCE' && opts.callerId === id) {
      state.lastChanceCallStreak[id] = (state.lastChanceCallStreak[id] ?? 0) + 1;
      if (state.lastChanceCallStreak[id] >= 2 && addBadge(state.persistentBadges, id, 'gambler')) {
        unlocked.push({ playerId: id, badge: STREAK_CATALOG.gambler });
      }
      if (opts.callerWon) {
        state.lastChanceWinStreak[id] = (state.lastChanceWinStreak[id] ?? 0) + 1;
        if (state.lastChanceWinStreak[id] >= 2 && addBadge(state.persistentBadges, id, 'clutch_king')) {
          unlocked.push({ playerId: id, badge: STREAK_CATALOG.clutch_king });
        }
      } else {
        state.lastChanceWinStreak[id] = 0;
      }
    } else {
      state.lastChanceCallStreak[id] = 0;
    }

    // STOP win streak
    if (opts.endReason === 'STOP' && opts.callerId === id && won) {
      state.stopWinStreak[id] = (state.stopWinStreak[id] ?? 0) + 1;
      if (state.stopWinStreak[id] >= 2 && addBadge(state.persistentBadges, id, 'zen_master')) {
        unlocked.push({ playerId: id, badge: STREAK_CATALOG.zen_master });
      }
    } else if (opts.endReason === 'STOP' && opts.callerId === id) {
      state.stopWinStreak[id] = 0;
    }

    // Secret Bounty streak
    const bRes = opts.bountyResults[id];
    if (bRes === true) {
      state.bountyWinStreak[id] = (state.bountyWinStreak[id] ?? 0) + 1;
      if (state.bountyWinStreak[id] >= 2 && addBadge(state.persistentBadges, id, 'bounty_hunter')) {
        unlocked.push({ playerId: id, badge: STREAK_CATALOG.bounty_hunter });
      }
    } else if (bRes === false) {
      state.bountyWinStreak[id] = 0;
    }
  }

  return unlocked;
}

export function recordMatchEndForStreaks(
  state: StreakTrackerState,
  playerIds: string[],
  winnerIds: string[]
): { playerId: string; badge: StreakBadge }[] {
  const unlocked: { playerId: string; badge: StreakBadge }[] = [];
  const winSet = new Set(winnerIds);
  for (const id of playerIds) {
    if (winSet.has(id)) {
      state.matchWinStreak[id] = (state.matchWinStreak[id] ?? 0) + 1;
      if (state.matchWinStreak[id] >= 2 && addBadge(state.persistentBadges, id, 'match_dynasty')) {
        unlocked.push({ playerId: id, badge: STREAK_CATALOG.match_dynasty });
      }
    } else {
      state.matchWinStreak[id] = 0;
      state.persistentBadges[id]?.delete('match_dynasty');
    }
  }
  return unlocked;
}
