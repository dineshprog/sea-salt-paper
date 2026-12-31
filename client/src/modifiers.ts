import { BlitzSeconds, GameModifiers, SuddenDeathMode } from './types';

export type BooleanModifierKey =
  | 'turbo20'
  | 'lowCall5'
  | 'doubleSharks'
  | 'mermaidRush3'
  | 'extraStarfish'
  | 'secretBounties'
  | 'tournamentMode';

export interface ModifierMeta {
  key: BooleanModifierKey;
  emoji: string;
  label: string;
  shortLabel: string;
  badge: string;
  description: string;
  activeTrackClass: string;
  pillClass: string;
}

export const SPICY_MODIFIERS: ModifierMeta[] = [
  {
    key: 'secretBounties',
    emoji: '🎭',
    label: 'Secret Bounties',
    shortLabel: 'Bounties +4',
    badge: 'New Mode',
    description: 'Each player gets a secret +4 pt mission every round.',
    activeTrackClass: 'bg-indigo-400',
    pillClass: 'bg-indigo-400/20 text-indigo-100 ring-indigo-300/45',
  },
  {
    key: 'tournamentMode',
    emoji: '🏆',
    label: 'Best-of-3 Party Draft',
    shortLabel: 'Bo3 Draft',
    badge: 'First to 2',
    description: 'Losing player drafts a new chaotic rule after each match!',
    activeTrackClass: 'bg-yellow-400',
    pillClass: 'bg-yellow-400/20 text-yellow-100 ring-yellow-300/45',
  },
  {
    key: 'turbo20',
    emoji: '⚡',
    label: 'Turbo 20',
    shortLabel: 'Turbo 20',
    badge: '20 pts',
    description: 'Fast games — first player to 20 pts wins.',
    activeTrackClass: 'bg-amber-400',
    pillClass: 'bg-amber-400/20 text-amber-200 ring-amber-300/45',
  },
  {
    key: 'lowCall5',
    emoji: '🎯',
    label: 'High-Stakes Call',
    shortLabel: 'Call at 5',
    badge: '5 pts',
    description: 'STOP & LAST CHANCE unlock at 5 pts instead of 7.',
    activeTrackClass: 'bg-rose-500',
    pillClass: 'bg-rose-500/25 text-rose-200 ring-rose-300/45',
  },
  {
    key: 'doubleSharks',
    emoji: '🦈',
    label: 'Double Sharks & Swimmers',
    shortLabel: '2× Sharks',
    badge: '+10 cards',
    description: 'Adds 5 extra Sharks and 5 extra Swimmers for chaos.',
    activeTrackClass: 'bg-cyan-400',
    pillClass: 'bg-cyan-400/20 text-cyan-100 ring-cyan-300/45',
  },
  {
    key: 'mermaidRush3',
    emoji: '🧜',
    label: 'Mermaid Rush',
    shortLabel: '3 Mermaids',
    badge: '3 to win',
    description: 'Collect 3 Mermaids instead of 4 for instant victory.',
    activeTrackClass: 'bg-fuchsia-400',
    pillClass: 'bg-fuchsia-400/20 text-fuchsia-100 ring-fuchsia-300/45',
  },
  {
    key: 'extraStarfish',
    emoji: '⭐',
    label: 'Extra Starfish',
    shortLabel: '+2 Starfish',
    badge: '+2 cards',
    description: 'Mixes 2 bonus Starfish into any deck for +3 pt trios.',
    activeTrackClass: 'bg-emerald-400',
    pillClass: 'bg-emerald-400/20 text-emerald-100 ring-emerald-300/45',
  },
];

export const BLITZ_OPTIONS: { value: BlitzSeconds; label: string }[] = [
  { value: 0, label: 'Off' },
  { value: 15, label: '15s' },
  { value: 25, label: '25s' },
];

export const SUDDEN_DEATH_OPTIONS: { value: SuddenDeathMode; label: string }[] = [
  { value: 'off', label: 'Off' },
  { value: 'tie', label: 'Tied' },
  { value: 'close', label: 'Within 1 pt' },
];

export interface ActiveBadgePill {
  key: string;
  emoji: string;
  shortLabel: string;
  pillClass: string;
}

export function getActiveModifiers(modifiers?: GameModifiers): ActiveBadgePill[] {
  if (!modifiers) return [];
  const pills: ActiveBadgePill[] = SPICY_MODIFIERS.filter((m) => modifiers[m.key]).map((m) => ({
    key: m.key,
    emoji: m.emoji,
    shortLabel: m.shortLabel,
    pillClass: m.pillClass,
  }));
  if (modifiers.blitzSeconds > 0) {
    pills.push({
      key: 'blitz',
      emoji: '⏱️',
      shortLabel: `Blitz ${modifiers.blitzSeconds}s`,
      pillClass: 'bg-orange-400/25 text-orange-100 ring-orange-300/45',
    });
  }
  if (modifiers.suddenDeathMode !== 'off') {
    pills.push({
      key: 'suddenDeath',
      emoji: '💣',
      shortLabel: modifiers.suddenDeathMode === 'close' ? 'OT ±1' : 'OT Tie',
      pillClass: 'bg-red-500/25 text-red-100 ring-red-300/45',
    });
  }
  return pills;
}

export function getExpectedDeckSize(extraSalt: boolean, modifiers?: GameModifiers): number {
  let total = 58;
  if (extraSalt) total += 8;
  if (modifiers?.doubleSharks) total += 10;
  if (modifiers?.extraStarfish) total += 2;
  return total;
}

export function getStreakBadgeClass(tone: 'hot' | 'cold' | 'wild' | 'gold'): string {
  switch (tone) {
    case 'gold':
      return 'bg-amber-400/25 text-amber-100 ring-amber-300/60';
    case 'hot':
      return 'bg-rose-500/25 text-rose-100 ring-rose-300/55';
    case 'cold':
      return 'bg-sky-400/25 text-sky-100 ring-sky-300/50';
    case 'wild':
      return 'bg-violet-500/25 text-violet-100 ring-violet-300/50';
  }
}
