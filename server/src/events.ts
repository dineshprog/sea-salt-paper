import { EventCard, EventId } from './types.js';

export const EXTRA_PEPPER_EVENTS: EventCard[] = [
  {
    id: 'hermit_crab',
    name: 'The Hermit Crab',
    trophy: '-',
    emoji: '🐚',
    color: '#0EA5E9',
    summary: 'Crab pair takes the top card from EACH discard pile.',
  },
  {
    id: 'sunfish',
    name: 'The Sunfish',
    trophy: '-',
    emoji: '🐟',
    color: '#F59E0B',
    summary: 'Fish pair draws 2 cards from the deck instead of 1.',
  },
  {
    id: 'water_rodeo',
    name: 'The Water Rodeo',
    trophy: '-',
    emoji: '🤠',
    color: '#8B5CF6',
    summary: 'Swimmer pair swaps 1 card; Shark pair steals a played duo!',
  },
  {
    id: 'dance_of_shells',
    name: 'Dance of the Shells',
    trophy: '+',
    emoji: '💃',
    color: '#10B981',
    summary: 'Each Shell card is worth 2 points.',
  },
  {
    id: 'kraken',
    name: 'The Kraken',
    trophy: '+',
    emoji: '🦑',
    color: '#EC4899',
    summary: 'Each Octopus card is worth 1 point.',
  },
  {
    id: 'tornado',
    name: 'The Tornado',
    trophy: '+',
    emoji: '🌪️',
    color: '#64748B',
    summary: 'Mermaids score 0 pts (4 Mermaids still wins instantly!).',
  },
  {
    id: 'dance_of_mermaids',
    name: 'Dance of the Mermaids',
    trophy: '+',
    emoji: '🧜',
    color: '#06B6D4',
    summary: 'Collect 3 Mermaids (instead of 4) for an instant win!',
  },
  {
    id: 'treasure_chest',
    name: 'The Treasure Chest',
    trophy: '+',
    emoji: '💎',
    color: '#D97706',
    summary: 'Need 10 points (instead of 7) to call STOP or LAST CHANCE.',
  },
  {
    id: 'diodon_fish',
    name: 'The Diodon Fish',
    trophy: '+',
    emoji: '🐡',
    color: '#EF4444',
    summary: 'Cannot call STOP — must call LAST CHANCE to end the round.',
  },
  {
    id: 'angelfish',
    name: 'The Angelfish',
    trophy: '-',
    emoji: '🐠',
    color: '#38BDF8',
    summary: 'At turn end, if Discard A & B match color, take 1 of them.',
  },
  {
    id: 'dolphins',
    name: 'The Dolphins',
    trophy: '-',
    emoji: '🐬',
    color: '#2563EB',
    summary: 'When discarding a Collector (or Seahorse), draw 1 from deck.',
  },
  {
    id: 'coral_reef',
    name: 'The Coral Reef',
    trophy: '-',
    emoji: '🪸',
    color: '#FB7185',
    summary: 'Place 1 Shell face-down (0 pts) to block all steals this round.',
  },
];

export const EXPECTED_EXTRA_PEPPER_SIZE = 12;

export function createShuffledEventDeck(): EventCard[] {
  const copy = [...EXTRA_PEPPER_EVENTS];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function getEventById(id: EventId): EventCard {
  return EXTRA_PEPPER_EVENTS.find((e) => e.id === id)!;
}
