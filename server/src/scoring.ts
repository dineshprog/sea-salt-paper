import { COLOR_HEX } from './deck.js';
import { Card, CardColor, ColorCount, EventRuleFlags, PlayedDuo, ScoreBreakdown } from './types.js';

const SHELL_POINTS = [0, 0, 2, 4, 6, 8, 10];
const OCTOPUS_POINTS = [0, 0, 3, 6, 9, 12];
const PENGUIN_POINTS = [0, 1, 3, 5];
const SAILOR_POINTS = [0, 0, 5];

export function countColors(allCards: Card[]): ColorCount[] {
  const map = new Map<CardColor, number>();
  for (const card of allCards) {
    map.set(card.color, (map.get(card.color) ?? 0) + 1);
  }
  const counts: ColorCount[] = [];
  for (const [color, count] of map.entries()) {
    counts.push({ color, hex: COLOR_HEX[color], count });
  }
  counts.sort((a, b) => {
    if (b.count !== a.count) return b.count - a.count;
    return a.color.localeCompare(b.color);
  });
  return counts;
}

export function countMermaids(hand: Card[], playedDuos: PlayedDuo[]): number {
  let total = 0;
  for (const card of hand) {
    if (card.type === 'mermaid') total++;
  }
  for (const duo of playedDuos) {
    for (const card of duo.cards) {
      if (card.type === 'mermaid') total++;
    }
  }
  return total;
}

export function calculateScore(
  hand: Card[],
  playedDuos: PlayedDuo[],
  eventFlags?: EventRuleFlags
): ScoreBreakdown {
  const playedCards = playedDuos.flatMap((d) => d.cards);
  const allCards = [...hand, ...playedCards];

  const typeCounts: Record<string, number> = {};
  for (const card of allCards) {
    typeCounts[card.type] = (typeCounts[card.type] ?? 0) + 1;
  }

  const duoCount = playedDuos.length;
  const duos = playedDuos.reduce((sum, d) => {
    if (typeof d.points === 'number') return sum + d.points;
    return sum + (d.isTrio || d.cards.length === 3 ? 3 : 1);
  }, 0);

  const shellCount = typeCounts.shell ?? 0;
  const shells = eventFlags?.danceOfShells
    ? shellCount * 2
    : SHELL_POINTS[Math.min(shellCount, SHELL_POINTS.length - 1)] ?? 0;

  const octopusCount = typeCounts.octopus ?? 0;
  const octopuses = eventFlags?.kraken
    ? octopusCount * 1
    : OCTOPUS_POINTS[Math.min(octopusCount, OCTOPUS_POINTS.length - 1)] ?? 0;

  const penguinCount = typeCounts.penguin ?? 0;
  const penguins = PENGUIN_POINTS[Math.min(penguinCount, PENGUIN_POINTS.length - 1)] ?? 0;

  const sailorCount = typeCounts.sailor ?? 0;
  const sailors = SAILOR_POINTS[Math.min(sailorCount, SAILOR_POINTS.length - 1)] ?? 0;

  // Extra Salt: Seahorse acts as a wildcard for 1 missing Collector card in a set you already own (>=1)
  let seahorse = 0;
  let seahorseTarget: string | null = null;
  if (hand.some((c) => c.type === 'seahorse')) {
    const candidates: { label: string; gain: number }[] = [];
    if (shellCount >= 1 && shellCount < SHELL_POINTS.length - 1) {
      const gain = eventFlags?.danceOfShells
        ? 2
        : SHELL_POINTS[shellCount + 1] - SHELL_POINTS[shellCount];
      candidates.push({ label: 'Shell', gain });
    }
    if (octopusCount >= 1 && octopusCount < OCTOPUS_POINTS.length - 1) {
      const gain = eventFlags?.kraken
        ? 1
        : OCTOPUS_POINTS[octopusCount + 1] - OCTOPUS_POINTS[octopusCount];
      candidates.push({ label: 'Octopus', gain });
    }
    if (penguinCount >= 1 && penguinCount < PENGUIN_POINTS.length - 1) {
      candidates.push({
        label: 'Penguin',
        gain: PENGUIN_POINTS[penguinCount + 1] - PENGUIN_POINTS[penguinCount],
      });
    }
    if (sailorCount >= 1 && sailorCount < SAILOR_POINTS.length - 1) {
      candidates.push({
        label: 'Sailor',
        gain: SAILOR_POINTS[sailorCount + 1] - SAILOR_POINTS[sailorCount],
      });
    }
    candidates.sort((a, b) => b.gain - a.gain);
    if (candidates[0] && candidates[0].gain > 0) {
      seahorse = candidates[0].gain;
      seahorseTarget = candidates[0].label;
    }
  }

  const hasLighthouse = hand.some((c) => c.type === 'lighthouse');
  const hasFishShoal = hand.some((c) => c.type === 'fish_shoal');
  const hasPenguinColony = hand.some((c) => c.type === 'penguin_colony');
  const hasCaptain = hand.some((c) => c.type === 'captain');
  const hasCrabCast = hand.some((c) => c.type === 'crab_cast');

  const lighthouse = hasLighthouse ? (typeCounts.boat ?? 0) * 1 : 0;
  const fishShoal = hasFishShoal ? (typeCounts.fish ?? 0) * 1 : 0;
  const penguinColony = hasPenguinColony ? penguinCount * 2 : 0;
  const captain = hasCaptain ? sailorCount * 3 : 0;
  const crabCast = hasCrabCast ? (typeCounts.crab ?? 0) * 1 : 0;

  const colorCounts = countColors(allCards);
  const mermaidCount = typeCounts.mermaid ?? 0;

  let mermaids = 0;
  const mermaidDetails: { color: CardColor; hex: string; count: number }[] = [];
  if (!eventFlags?.tornado) {
    for (let i = 0; i < mermaidCount && i < colorCounts.length; i++) {
      const entry = colorCounts[i];
      mermaids += entry.count;
      mermaidDetails.push({
        color: entry.color,
        hex: entry.hex,
        count: entry.count,
      });
    }
  }

  const cardPoints =
    duos +
    shells +
    octopuses +
    penguins +
    sailors +
    lighthouse +
    fishShoal +
    penguinColony +
    captain +
    crabCast +
    seahorse +
    mermaids;

  const topColor = colorCounts[0] ?? null;

  return {
    duos,
    duoCount,
    shells,
    shellCount,
    octopuses,
    octopusCount,
    penguins,
    penguinCount,
    sailors,
    sailorCount,
    lighthouse,
    fishShoal,
    penguinColony,
    captain,
    crabCast,
    seahorse,
    seahorseTarget,
    mermaids,
    mermaidCount,
    mermaidDetails,
    colorCounts,
    cardPoints,
    colorBonus: topColor ? topColor.count : 0,
    colorBonusColor: topColor ? topColor.color : null,
  };
}

export function getTargetScore(playerCount: number): number {
  if (playerCount <= 2) return 40;
  if (playerCount === 3) return 35;
  return 30;
}
