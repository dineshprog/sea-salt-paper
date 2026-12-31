import { Card, CardCategory, CardColor, CardType } from './types.js';

export const COLOR_HEX: Record<CardColor, string> = {
  'Dark Blue': '#1E3A8A',
  'Light Blue': '#38BDF8',
  Yellow: '#FACC15',
  Black: '#1F2937',
  'Light Grey': '#CBD5E1',
  'Light Green': '#4ADE80',
  Purple: '#A855F7',
  'Light Orange': '#FB923C',
  'Light Pink': '#F9A8D4',
  Pink: '#F472B6',
  White: '#F8FAFC',
};

interface DeckEntry {
  type: CardType;
  category: CardCategory;
  label: string;
  colors: CardColor[];
  expansion?: 'extra_salt';
}

const DECK_SPEC: DeckEntry[] = [
  // Duo cards (34 total)
  {
    type: 'crab',
    category: 'duo',
    label: 'Crab',
    colors: [
      'Dark Blue',
      'Dark Blue',
      'Light Blue',
      'Light Blue',
      'Yellow',
      'Yellow',
      'Black',
      'Light Grey',
      'Light Green',
    ],
  },
  {
    type: 'boat',
    category: 'duo',
    label: 'Boat',
    colors: [
      'Dark Blue',
      'Dark Blue',
      'Light Blue',
      'Light Blue',
      'Yellow',
      'Yellow',
      'Black',
      'Black',
    ],
  },
  {
    type: 'fish',
    category: 'duo',
    label: 'Fish',
    colors: [
      'Dark Blue',
      'Dark Blue',
      'Light Blue',
      'Yellow',
      'Black',
      'Black',
      'Light Green',
    ],
  },
  {
    type: 'swimmer',
    category: 'duo',
    label: 'Swimmer',
    colors: ['Dark Blue', 'Light Blue', 'Yellow', 'Black', 'Light Orange'],
  },
  {
    type: 'shark',
    category: 'duo',
    label: 'Shark',
    colors: ['Dark Blue', 'Light Blue', 'Black', 'Light Green', 'Purple'],
  },

  // Collector cards (16 total)
  {
    type: 'shell',
    category: 'collector',
    label: 'Shell',
    colors: ['Dark Blue', 'Light Blue', 'Yellow', 'Black', 'Light Grey', 'Light Green'],
  },
  {
    type: 'octopus',
    category: 'collector',
    label: 'Octopus',
    colors: ['Light Blue', 'Yellow', 'Light Grey', 'Light Green', 'Purple'],
  },
  {
    type: 'penguin',
    category: 'collector',
    label: 'Penguin',
    colors: ['Light Pink', 'Light Orange', 'Purple'],
  },
  {
    type: 'sailor',
    category: 'collector',
    label: 'Sailor',
    colors: ['Pink', 'Light Orange'],
  },

  // Multiplier cards (4 total)
  {
    type: 'lighthouse',
    category: 'multiplier',
    label: 'Lighthouse',
    colors: ['Purple'],
  },
  {
    type: 'fish_shoal',
    category: 'multiplier',
    label: 'Fish Shoal',
    colors: ['Light Grey'],
  },
  {
    type: 'penguin_colony',
    category: 'multiplier',
    label: 'Penguin Colony',
    colors: ['Light Green'],
  },
  {
    type: 'captain',
    category: 'multiplier',
    label: 'Captain',
    colors: ['Light Orange'],
  },

  // Mermaid cards (4 total)
  {
    type: 'mermaid',
    category: 'mermaid',
    label: 'Mermaid',
    colors: ['White', 'White', 'White', 'White'],
  },
];

const EXTRA_SALT_SPEC: DeckEntry[] = [
  // Jellyfish (2) — pair with Swimmer
  {
    type: 'jellyfish',
    category: 'duo',
    label: 'Jellyfish',
    colors: ['Pink', 'Light Blue'],
    expansion: 'extra_salt',
  },
  // Lobster (1) — pair with Crab
  {
    type: 'lobster',
    category: 'duo',
    label: 'Lobster',
    colors: ['Light Orange'],
    expansion: 'extra_salt',
  },
  // Starfish (3) — combine with any duo to make a 3-pt trio (cancels effect)
  {
    type: 'starfish',
    category: 'special',
    label: 'Starfish',
    colors: ['Yellow', 'Light Pink', 'Light Orange'],
    expansion: 'extra_salt',
  },
  // Seahorse (1) — wild collector (+1 to a collector set you already have)
  {
    type: 'seahorse',
    category: 'special',
    label: 'Seahorse',
    colors: ['Light Green'],
    expansion: 'extra_salt',
  },
  // Cast of Crabs (1) — +1 pt per Crab
  {
    type: 'crab_cast',
    category: 'multiplier',
    label: 'Cast of Crabs',
    colors: ['Light Grey'],
    expansion: 'extra_salt',
  },
];

const DOUBLE_SHARKS_SPEC: DeckEntry[] = [
  {
    type: 'swimmer',
    category: 'duo',
    label: 'Swimmer',
    colors: ['Dark Blue', 'Light Blue', 'Yellow', 'Black', 'Light Orange'],
  },
  {
    type: 'shark',
    category: 'duo',
    label: 'Shark',
    colors: ['Dark Blue', 'Light Blue', 'Black', 'Light Green', 'Purple'],
  },
];

const EXTRA_STARFISH_SPEC: DeckEntry[] = [
  {
    type: 'starfish',
    category: 'special',
    label: 'Starfish',
    colors: ['Yellow', 'Light Blue'],
    expansion: 'extra_salt',
  },
];

export interface CreateDeckOptions {
  extraSalt?: boolean;
  doubleSharks?: boolean;
  extraStarfish?: boolean;
}

export function createDeck(options?: CreateDeckOptions): Card[] {
  const cards: Card[] = [];
  const pushEntries = (entries: DeckEntry[], idSuffix = '') => {
    for (const entry of entries) {
      entry.colors.forEach((color, idx) => {
        const slug = color.toLowerCase().replace(/\s+/g, '_');
        cards.push({
          id: `${entry.type}-${slug}${idSuffix}-${idx + 1}`,
          type: entry.type,
          category: entry.category,
          color,
          hex: COLOR_HEX[color],
          label: entry.label,
          ...(entry.expansion ? { expansion: entry.expansion } : {}),
        });
      });
    }
  };

  pushEntries(DECK_SPEC);
  if (options?.extraSalt) pushEntries(EXTRA_SALT_SPEC);
  if (options?.doubleSharks) pushEntries(DOUBLE_SHARKS_SPEC, '-bonus');
  if (options?.extraStarfish) pushEntries(EXTRA_STARFISH_SPEC, '-bonus');
  return cards;
}

export function shuffleDeck(cards: Card[]): Card[] {
  const copy = [...cards];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export const EXPECTED_DECK_SIZE = 58;
export const EXPECTED_EXTRA_SALT_SIZE = 66;
