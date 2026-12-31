import { GameModifiers } from './types';

export interface ModifierMeta {
  key: keyof GameModifiers;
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

export function getActiveModifiers(modifiers?: GameModifiers): ModifierMeta[] {
  if (!modifiers) return [];
  return SPICY_MODIFIERS.filter((m) => modifiers[m.key]);
}

export function getExpectedDeckSize(extraSalt: boolean, modifiers?: GameModifiers): number {
  let total = 58;
  if (extraSalt) total += 8;
  if (modifiers?.doubleSharks) total += 10;
  if (modifiers?.extraStarfish) total += 2;
  return total;
}
