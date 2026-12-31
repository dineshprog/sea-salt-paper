import {
  InternalPlayer,
  RoomState,
  activateCoralReef,
  drawFromDeck,
  drawFromDiscard,
  endTurn,
  getEligibleDuoStealTargets,
  getEligibleStealTargets,
  getMustDiscardToPile,
  getPrivatePlayerState,
  keepDrawnCard,
  playDuo,
  resolveAngelfish,
  resolveCrab,
  resolveLobster,
  resolveSharkSwimmer,
  resolveWaterRodeoShark,
  resolveWaterRodeoSwimmer,
  selectCrabPile,
  selectStealTarget,
} from './gameEngine.js';
import { calculateScore } from './scoring.js';
import { ActionResult, Card, EventRuleFlags, PileId } from './types.js';

function getFlags(room: RoomState, player: InternalPlayer): EventRuleFlags {
  if (!room.extraPepper) return {};
  const has = (id: string) =>
    room.activeRoundEvent?.id === id || player.personalEvent?.id === id;
  return {
    danceOfShells: has('dance_of_shells'),
    kraken: has('kraken'),
    tornado: has('tornado'),
  };
}

function hasEvent(room: RoomState, player: InternalPlayer, id: string): boolean {
  if (!room.extraPepper) return false;
  return room.activeRoundEvent?.id === id || player.personalEvent?.id === id;
}

function isDuoPair(a: Card, b: Card, allowWaterRodeo: boolean): boolean {
  if (a.id === b.id) return false;
  if (a.type === 'crab' && b.type === 'crab') return true;
  if (a.type === 'boat' && b.type === 'boat') return true;
  if (a.type === 'fish' && b.type === 'fish') return true;
  if (
    (a.type === 'shark' && b.type === 'swimmer') ||
    (a.type === 'swimmer' && b.type === 'shark')
  ) {
    return true;
  }
  if (
    (a.type === 'jellyfish' && b.type === 'swimmer') ||
    (a.type === 'swimmer' && b.type === 'jellyfish')
  ) {
    return true;
  }
  if (
    (a.type === 'lobster' && b.type === 'crab') ||
    (a.type === 'crab' && b.type === 'lobster')
  ) {
    return true;
  }
  if (allowWaterRodeo && a.type === 'swimmer' && b.type === 'swimmer') return true;
  if (allowWaterRodeo && a.type === 'shark' && b.type === 'shark') return true;
  return false;
}

/**
 * Heuristic value of adding `candidate` to `hand` (fair: only uses bot's own cards & played duos).
 */
function evaluateCardGain(
  room: RoomState,
  player: InternalPlayer,
  baseHand: Card[],
  candidate: Card
): number {
  const flags = getFlags(room, player);
  const before = calculateScore(baseHand, player.playedDuos, flags);
  const after = calculateScore([...baseHand, candidate], player.playedDuos, flags);

  let value = (after.cardPoints - before.cardPoints) * 3.0;
  value += (after.colorBonus - before.colorBonus) * 0.6;

  // Mermaids are hugely valuable (and enable instant win!)
  if (candidate.type === 'mermaid') {
    const needed = room.modifiers.mermaidRush3 || hasEvent(room, player, 'dance_of_mermaids') ? 3 : 4;
    const owned = baseHand.filter((c) => c.type === 'mermaid').length;
    value += owned + 1 >= needed ? 100 : 4.5;
  }

  // Completing a valid duo pair in hand is strong
  const rodeo = hasEvent(room, player, 'water_rodeo');
  const completesPair = baseHand.some((c) => isDuoPair(c, candidate, rodeo));
  if (completesPair) {
    value += 3.2;
    if (
      (candidate.type === 'shark' && baseHand.some((c) => c.type === 'swimmer')) ||
      (candidate.type === 'swimmer' && baseHand.some((c) => c.type === 'shark')) ||
      (candidate.type === 'jellyfish' && baseHand.some((c) => c.type === 'swimmer')) ||
      (candidate.type === 'swimmer' && baseHand.some((c) => c.type === 'jellyfish')) ||
      (candidate.type === 'lobster' && baseHand.some((c) => c.type === 'crab')) ||
      (candidate.type === 'crab' && baseHand.some((c) => c.type === 'lobster'))
    ) {
      value += 1.5;
    }
  }

  // Starfish synergizes nicely when holding at least one duo pair
  if (candidate.type === 'starfish') {
    value += 2.2;
  }

  // Seahorse synergizes when holding collectors
  if (candidate.type === 'seahorse') {
    const hasCollector = baseHand.some((c) => c.category === 'collector');
    value += hasCollector ? 2.5 : 1.0;
  }

  // Collector momentum
  if (candidate.category === 'collector') {
    const sameType = baseHand.filter((c) => c.type === candidate.type).length;
    value += sameType >= 1 ? 1.8 : 0.7;
  }

  // Multiplier potential
  if (candidate.category === 'multiplier') {
    value += 1.5;
  }

  return value;
}

function pickBestTarget(room: RoomState, actorId: string) {
  const targets = getEligibleStealTargets(room, actorId);
  if (targets.length === 0) return null;
  const playersById = new Map(room.players.map((p) => [p.id, p]));
  targets.sort((a, b) => {
    const sb = playersById.get(b.id)?.score ?? 0;
    const sa = playersById.get(a.id)?.score ?? 0;
    if (sb !== sa) return sb - sa;
    return b.cardCount - a.cardCount;
  });
  return targets[0];
}

/**
 * Executes exactly ONE fair decision step for the currently active AI player.
 * Returns null if it is not an AI player's turn.
 */
export function runSingleAiStep(room: RoomState): ActionResult | null {
  if (room.status !== 'PLAYING') return null;
  const bot = room.players[room.currentTurnIndex];
  if (!bot || !bot.isBot) return null;

  const priv = getPrivatePlayerState(room, bot.id);
  if (!priv || !priv.isMyTurn) return null;

  const allowRodeo = hasEvent(room, bot, 'water_rodeo');

  // 1. DRAW phase
  if (priv.turnPhase === 'DRAW') {
    if (priv.jellyfishRestricted) {
      return drawFromDeck(room, bot.id);
    }

    const candidates: { pile: PileId; score: number }[] = [];
    if (priv.discardA) {
      candidates.push({
        pile: 'A',
        score: evaluateCardGain(room, bot, bot.hand, priv.discardA),
      });
    }
    if (priv.discardB) {
      candidates.push({
        pile: 'B',
        score: evaluateCardGain(room, bot, bot.hand, priv.discardB),
      });
    }
    candidates.sort((a, b) => b.score - a.score);

    // Take discard pile top if clearly valuable; otherwise draw 2 from deck (more flexible!)
    if (candidates[0] && (candidates[0].score >= 3.0 || room.deck.length === 0)) {
      return drawFromDiscard(room, bot.id, candidates[0].pile);
    }
    return drawFromDeck(room, bot.id);
  }

  // 2. KEEP_DRAWN phase
  if (priv.turnPhase === 'KEEP_DRAWN' && priv.pendingDrawChoices?.length === 2) {
    const [c0, c1] = priv.pendingDrawChoices;
    let s0 = evaluateCardGain(room, bot, bot.hand, c0);
    let s1 = evaluateCardGain(room, bot, bot.hand, c1);

    // Extra Pepper: Dolphins rewards discarding a collector or seahorse
    if (hasEvent(room, bot, 'dolphins')) {
      if (c1.category === 'collector' || c1.type === 'seahorse') s0 += 1.5;
      if (c0.category === 'collector' || c0.type === 'seahorse') s1 += 1.5;
    }

    const keepCard = s0 >= s1 ? c0 : c1;
    const mustPile = getMustDiscardToPile(room);
    const discardPile: PileId =
      mustPile ?? (room.discardA.length <= room.discardB.length ? 'A' : 'B');
    return keepDrawnCard(room, bot.id, keepCard.id, discardPile);
  }

  // 3. CRAB_PICK_PILE phase (fair: decides using only visible top card + pile size)
  if (priv.turnPhase === 'CRAB_PICK_PILE') {
    const scoreA =
      (priv.discardA ? evaluateCardGain(room, bot, bot.hand, priv.discardA) : -1) +
      priv.discardACount * 0.25;
    const scoreB =
      (priv.discardB ? evaluateCardGain(room, bot, bot.hand, priv.discardB) : -1) +
      priv.discardBCount * 0.25;
    const chosen: PileId =
      priv.discardACount === 0 ? 'B' : priv.discardBCount === 0 ? 'A' : scoreA >= scoreB ? 'A' : 'B';
    return selectCrabPile(room, bot.id, chosen);
  }

  // 4. CRAB_PICK_CARD phase
  if (
    priv.turnPhase === 'CRAB_PICK_CARD' &&
    priv.pendingCrabPile &&
    priv.pendingDiscardPileChoices?.length
  ) {
    const best = [...priv.pendingDiscardPileChoices].sort(
      (a, b) =>
        evaluateCardGain(room, bot, bot.hand, b) - evaluateCardGain(room, bot, bot.hand, a)
    )[0];
    return resolveCrab(room, bot.id, priv.pendingCrabPile, best.id);
  }

  // 5. SHARK_SWIMMER_TARGET phase
  if (priv.turnPhase === 'SHARK_SWIMMER_TARGET') {
    const target = pickBestTarget(room, bot.id);
    if (target) return selectStealTarget(room, bot.id, target.id);
  }

  // 6. SHARK_SWIMMER_PICK_CARD phase (fair: picks a blind shuffled slot!)
  if (
    priv.turnPhase === 'SHARK_SWIMMER_PICK_CARD' &&
    priv.pendingStealTarget &&
    priv.pendingStealCardSlots?.length
  ) {
    const pick =
      priv.pendingStealCardSlots[Math.floor(Math.random() * priv.pendingStealCardSlots.length)];
    return resolveSharkSwimmer(room, bot.id, priv.pendingStealTarget.id, pick.token);
  }

  // 7. LOBSTER_PICK_CARD phase
  if (priv.turnPhase === 'LOBSTER_PICK_CARD' && priv.pendingLobsterChoices?.length) {
    const best = [...priv.pendingLobsterChoices].sort(
      (a, b) =>
        evaluateCardGain(room, bot, bot.hand, b) - evaluateCardGain(room, bot, bot.hand, a)
    )[0];
    return resolveLobster(room, bot.id, best.id);
  }

  // 8. WATER RODEO SWIMMER SWAP
  if (priv.turnPhase === 'RODEO_SWIMMER_SWAP') {
    if (!priv.pendingStealTarget) {
      const target = pickBestTarget(room, bot.id);
      if (target) return selectStealTarget(room, bot.id, target.id);
    } else if (priv.pendingStealCardSlots?.length && bot.hand.length > 0) {
      // Give away lowest-value card, take blind shuffled slot from target
      const give = [...bot.hand].sort((a, b) => {
        const restA = bot.hand.filter((c) => c.id !== a.id);
        const restB = bot.hand.filter((c) => c.id !== b.id);
        return evaluateCardGain(room, bot, restA, a) - evaluateCardGain(room, bot, restB, b);
      })[0];
      const pick =
        priv.pendingStealCardSlots[Math.floor(Math.random() * priv.pendingStealCardSlots.length)];
      return resolveWaterRodeoSwimmer(room, bot.id, give.id, pick.token);
    }
  }

  // 9. WATER RODEO SHARK DUO STEAL
  if (priv.turnPhase === 'RODEO_SHARK_STEAL') {
    const targets = getEligibleDuoStealTargets(room, bot.id);
    if (targets.length > 0) {
      // Prefer stealing a 3-pt Starfish Trio if available!
      let best: { targetId: string; duoId: string; pts: number } | null = null;
      for (const t of targets) {
        for (const d of t.playedDuos ?? []) {
          const pts = d.points ?? (d.isTrio ? 3 : 1);
          if (!best || pts > best.pts) {
            best = { targetId: t.id, duoId: d.id, pts };
          }
        }
      }
      if (best) return resolveWaterRodeoShark(room, bot.id, best.targetId, best.duoId);
    }
  }

  // 10. ANGELFISH_PICK phase
  if (priv.turnPhase === 'ANGELFISH_PICK') {
    const opts: { pile: PileId; score: number }[] = [];
    if (priv.discardA) {
      opts.push({ pile: 'A', score: evaluateCardGain(room, bot, bot.hand, priv.discardA) });
    }
    if (priv.discardB) {
      opts.push({ pile: 'B', score: evaluateCardGain(room, bot, bot.hand, priv.discardB) });
    }
    opts.sort((a, b) => b.score - a.score);
    return resolveAngelfish(room, bot.id, opts[0] ? opts[0].pile : null);
  }

  // 11. PLAY phase
  if (priv.turnPhase === 'PLAY') {
    // Activate Coral Reef shield if holding a Shell & ahead/at risk
    if (priv.canActivateCoralReef && !hasEvent(room, bot, 'dance_of_shells')) {
      const shell = bot.hand.find((c) => c.type === 'shell');
      const shellCount = bot.hand.filter((c) => c.type === 'shell').length;
      const hasMermaid = bot.hand.some((c) => c.type === 'mermaid');
      const oppHasCards = room.players.some((p) => p.id !== bot.id && p.hand.length >= 2);
      if (shell && oppHasCards && (hasMermaid || shellCount === 1)) {
        return activateCoralReef(room, bot.id, shell.id);
      }
    }

    // Look for valid duo pairs (and optional Starfish Trio!)
    const starfish = bot.hand.find((c) => c.type === 'starfish') ?? null;
    for (let i = 0; i < bot.hand.length; i++) {
      for (let j = i + 1; j < bot.hand.length; j++) {
        const a = bot.hand[i];
        const b = bot.hand[j];
        if (!isDuoPair(a, b, allowRodeo)) continue;

        // Don't waste a Water Rodeo swimmer swap if we have no spare card
        const isRodeoSwap = allowRodeo && a.type === 'swimmer' && b.type === 'swimmer';
        if (isRodeoSwap && bot.hand.length <= 2) continue;

        const isRodeoDuoSteal = allowRodeo && a.type === 'shark' && b.type === 'shark';
        if (isRodeoDuoSteal && getEligibleDuoStealTargets(room, bot.id).length === 0) continue;

        // Prefer Starfish Trio when we want pure guaranteed +3 points (especially near end of round!)
        if (
          starfish &&
          (priv.currentCalculatedScore >= priv.minEndScore - 3 ||
            (a.type === 'crab' && b.type === 'crab' && room.discardA.length === 0 && room.discardB.length === 0) ||
            (a.type === 'shark' && getEligibleStealTargets(room, bot.id).length === 0) ||
            isRodeoSwap)
        ) {
          return playDuo(room, bot.id, [a.id, b.id, starfish.id]);
        }

        // Skip zero-effect plays if we're holding a starfish (handled above) or want to wait
        if (
          a.type === 'crab' &&
          b.type === 'crab' &&
          room.discardA.length === 0 &&
          room.discardB.length === 0
        ) {
          // Still worth +1 pt!
        }

        return playDuo(room, bot.id, [a.id, b.id]);
      }
    }

    // Check STOP / LAST CHANCE
    if (priv.canEndRound) {
      const score = priv.currentCalculatedScore;
      const colorBonus = priv.scoreBreakdown.colorBonus;
      const shouldLastChance =
        !priv.canCallStop ||
        score >= priv.minEndScore + 4 ||
        (score >= priv.minEndScore + 2 && colorBonus >= 4);

      if (shouldLastChance) {
        return endTurn(room, bot.id, 'LAST_CHANCE');
      }
      if (priv.canCallStop) {
        return endTurn(room, bot.id, 'STOP');
      }
    }

    return endTurn(room, bot.id, 'PASS');
  }

  return null;
}
