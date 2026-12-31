import { ScoreBreakdown, SecretBounty } from './types.js';

export interface BountyDefinition {
  id: string;
  emoji: string;
  title: string;
  description: string;
  bonus: number;
}

export const SECRET_BOUNTIES: BountyDefinition[] = [
  {
    id: 'no_duos',
    emoji: '🧘',
    title: 'Solo Sail',
    description: 'End with 5+ card pts and 0 played duos.',
    bonus: 4,
  },
  {
    id: 'three_shells',
    emoji: '🐚',
    title: 'Shell Hoarder',
    description: 'Hold 3 or more Shells when the round ends.',
    bonus: 4,
  },
  {
    id: 'steal_once',
    emoji: '🦈',
    title: 'Ocean Bandit',
    description: 'Steal or swap a card with an opponent this round.',
    bonus: 4,
  },
  {
    id: 'steal_leader',
    emoji: '👑',
    title: 'Crown Snatcher',
    description: 'Steal or swap from the score leader this round.',
    bonus: 4,
  },
  {
    id: 'two_duos',
    emoji: '🦀',
    title: 'Pair Crafter',
    description: 'Play 2 or more duo pairs/trios this round.',
    bonus: 4,
  },
  {
    id: 'color_wave',
    emoji: '🎨',
    title: 'Color Tide',
    description: 'Finish with 4+ cards of the same color.',
    bonus: 4,
  },
  {
    id: 'call_stop',
    emoji: '🛑',
    title: 'Whistle Blower',
    description: 'Be the player who calls STOP this round.',
    bonus: 4,
  },
  {
    id: 'last_chance_win',
    emoji: '🎲',
    title: 'High Roller',
    description: 'Call LAST CHANCE and win the bet.',
    bonus: 4,
  },
  {
    id: 'no_collectors',
    emoji: '🫧',
    title: 'Pure Action',
    description: 'Score 3+ pts with 0 Shells, Octopuses, Penguins & Sailors.',
    bonus: 4,
  },
  {
    id: 'pair_collectors',
    emoji: '🐙',
    title: 'Twin Treasures',
    description: 'Finish with 2+ Octopuses, 2+ Penguins, or 2+ Sailors.',
    bonus: 4,
  },
  {
    id: 'mermaid_keeper',
    emoji: '🧜',
    title: 'Siren Song',
    description: 'Hold at least 1 Mermaid at round end.',
    bonus: 4,
  },
  {
    id: 'discard_grab',
    emoji: '♻️',
    title: 'Dumpster Diver',
    description: 'Take 2+ cards from discard piles this round.',
    bonus: 4,
  },
];

export function dealSecretBounties(playerIds: string[]): Record<string, SecretBounty> {
  const pool = [...SECRET_BOUNTIES];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const assigned: Record<string, SecretBounty> = {};
  playerIds.forEach((id, idx) => {
    const def = pool[idx % pool.length];
    assigned[id] = { ...def };
  });
  return assigned;
}

export interface BountyEvalContext {
  playerId: string;
  bounty: SecretBounty;
  breakdown: ScoreBreakdown;
  playedDuosCount: number;
  endReason: 'STOP' | 'LAST_CHANCE' | 'DECK_EMPTY' | 'FOUR_MERMAIDS';
  isCaller: boolean;
  callerSucceeded: boolean | null;
  stealsThisRound: number;
  stoleFromLeader: boolean;
  discardGrabsThisRound: number;
}

export function evaluateSecretBounty(ctx: BountyEvalContext): SecretBounty {
  if (ctx.endReason === 'DECK_EMPTY' || ctx.endReason === 'FOUR_MERMAIDS') {
    return { ...ctx.bounty, completed: false, voided: true };
  }

  const b = ctx.breakdown;
  const maxColor = b.colorCounts.reduce((max, c) => Math.max(max, c.count), 0);
  const collectorTotal = b.shellCount + b.octopusCount + b.penguinCount + b.sailorCount;

  let completed = false;
  switch (ctx.bounty.id) {
    case 'no_duos':
      completed = ctx.playedDuosCount === 0 && b.cardPoints >= 5;
      break;
    case 'three_shells':
      completed = b.shellCount >= 3;
      break;
    case 'steal_once':
      completed = ctx.stealsThisRound >= 1;
      break;
    case 'steal_leader':
      completed = ctx.stoleFromLeader;
      break;
    case 'two_duos':
      completed = ctx.playedDuosCount >= 2;
      break;
    case 'color_wave':
      completed = maxColor >= 4;
      break;
    case 'call_stop':
      completed = ctx.endReason === 'STOP' && ctx.isCaller;
      break;
    case 'last_chance_win':
      completed = ctx.endReason === 'LAST_CHANCE' && ctx.isCaller && Boolean(ctx.callerSucceeded);
      break;
    case 'no_collectors':
      completed = collectorTotal === 0 && b.cardPoints >= 3;
      break;
    case 'pair_collectors':
      completed = b.octopusCount >= 2 || b.penguinCount >= 2 || b.sailorCount >= 2;
      break;
    case 'mermaid_keeper':
      completed = b.mermaidCount >= 1;
      break;
    case 'discard_grab':
      completed = ctx.discardGrabsThisRound >= 2;
      break;
    default:
      completed = false;
  }

  return { ...ctx.bounty, completed, voided: false };
}
