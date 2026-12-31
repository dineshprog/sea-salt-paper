import assert from 'node:assert/strict';
import { runSingleAiStep } from '../aiPlayer.js';
import { SECRET_BOUNTIES, evaluateSecretBounty } from '../bounties.js';
import { createDeck } from '../deck.js';
import { EXTRA_PEPPER_EVENTS, getEventById } from '../events.js';
import {
  activateCoralReef,
  addBotPlayer,
  createRoom,
  draftTournamentRule,
  drawFromDeck,
  drawFromDiscard,
  endTurn,
  getEligibleDuoStealTargets,
  getEligibleStealTargets,
  getPrivatePlayerState,
  getPublicGameState,
  handleTurnTimeout,
  joinOrReconnectPlayer,
  keepDrawnCard,
  playDuo,
  resolveAngelfish,
  resolveCrab,
  resolveLobster,
  resolveSharkSwimmer,
  restartGame,
  selectStealTarget,
  setRoomOptions,
  startGame,
  startNextRound,
} from '../gameEngine.js';
import { calculateScore } from '../scoring.js';
import { Card } from '../types.js';

function c(
  id: string,
  type: Card['type'],
  category: Card['category'],
  color: Card['color'] = 'Dark Blue',
  hex = '#1E3A8A'
): Card {
  return { id, type, category, color, hex, label: type };
}

function totalCardsInPlay(room: ReturnType<typeof createRoom>): number {
  const handCount = room.players.reduce((s, p) => s + p.hand.length, 0);
  const duoCount = room.players.reduce(
    (s, p) => s + p.playedDuos.reduce((ds, d) => ds + d.cards.length, 0),
    0
  );
  const shieldCount = room.players.filter((p) => p.coralShieldCard !== null).length;
  return (
    room.deck.length +
    room.discardA.length +
    room.discardB.length +
    room.pendingDrawChoices.length +
    room.pendingLobsterChoices.length +
    handCount +
    duoCount +
    shieldCount
  );
}

// =========================================================================
// 1. CORAL REEF SHELL SHIELD — FULL END-TO-END VERIFICATION
// =========================================================================
{
  const room = createRoom('REEF', 'http://localhost:3001', 'h1');
  const p1 = joinOrReconnectPlayer(room, { playerName: 'A', socketId: 's1' });
  const p2 = joinOrReconnectPlayer(room, { playerName: 'B', socketId: 's2' });
  const p3 = joinOrReconnectPlayer(room, { playerName: 'C', socketId: 's3' });
  assert.ok(p1.ok && p2.ok && p3.ok);
  assert.ok(setRoomOptions(room, { extraPepper: true, extraSalt: true }).ok);
  assert.ok(startGame(room).ok);

  // Active round event Coral Reef in DRAW phase -> works immediately!
  room.activeRoundEvent = getEventById('coral_reef');
  room.currentTurnIndex = 0;
  room.turnPhase = 'DRAW';
  const shellYellow = c('sh-y', 'shell', 'collector', 'Yellow', '#FACC15');
  const shellBlue = c('sh-b', 'shell', 'collector', 'Light Blue', '#38BDF8');
  p1.player.hand = [shellYellow, shellBlue];
  assert.equal(getPrivatePlayerState(room, p1.player.id)?.canActivateCoralReef, true);
  // Choose specific shell (second one: Light Blue)
  const actRes = activateCoralReef(room, p1.player.id, shellBlue.id);
  assert.ok(actRes.ok, 'Coral Reef should activate during DRAW phase');
  assert.equal(p1.player.coralShieldCard?.id, shellBlue.id);
  assert.equal(p1.player.hand.length, 1);
  assert.equal(p1.player.hand[0].id, shellYellow.id, 'must keep the unchosen shell');
  assert.equal(getPrivatePlayerState(room, p1.player.id)?.hasCoralShield, true);
  assert.equal(getPrivatePlayerState(room, p1.player.id)?.canActivateCoralReef, false);
  assert.equal(getPublicGameState(room).players[0].hasCoralShield, true);
  assert.ok(actRes.soundEvents?.some((e) => e.sound === 'card_keep'));

  // Cannot activate twice in the same round
  assert.equal(activateCoralReef(room, p1.player.id, shellYellow.id).ok, false);

  // Shielded player MUST be excluded from Shark+Swimmer & cannot be force-targeted
  room.currentTurnIndex = 1;
  room.turnPhase = 'PLAY';
  p2.player.hand = [c('sk', 'shark', 'duo'), c('sw', 'swimmer', 'duo')];
  p3.player.hand = [c('oc', 'octopus', 'collector')];
  assert.deepEqual(
    getEligibleStealTargets(room, p2.player.id).map((t) => t.id),
    [p3.player.id]
  );
  assert.ok(playDuo(room, p2.player.id, ['sk', 'sw']).ok);
  assert.equal(room.turnPhase, 'SHARK_SWIMMER_PICK_CARD', 'sole non-shielded target auto-selected');
  assert.equal(selectStealTarget(room, p2.player.id, p1.player.id).ok, false);

  // Test Water Rodeo Swimmer swap & Shark duo steal blocked when sole opponent shielded
  room.players[2].coralShieldCard = c('sh-p3', 'shell', 'collector');
  room.activeRoundEvent = getEventById('water_rodeo');
  room.turnPhase = 'PLAY';
  p1.player.playedDuos = [{ id: 'd1', kind: 'boat', cards: [c('b1', 'boat', 'duo'), c('b2', 'boat', 'duo')], points: 1 }];
  p2.player.hand = [c('sw1', 'swimmer', 'duo'), c('sw2', 'swimmer', 'duo'), c('cr1', 'crab', 'duo')];
  const rSwap = playDuo(room, p2.player.id, ['sw1', 'sw2']);
  assert.ok(rSwap.ok);
  assert.match(rSwap.notification!.message, /Coral Reef/i);

  p2.player.hand.push(c('sk1', 'shark', 'duo'), c('sk2', 'shark', 'duo'));
  assert.equal(getEligibleDuoStealTargets(room, p2.player.id).length, 0);
  const rDuo = playDuo(room, p2.player.id, ['sk1', 'sk2']);
  assert.ok(rDuo.ok);
  assert.match(rDuo.notification!.message, /Coral Reef/i);

  // Sole shielded opponent Shark+Swimmer notification mentions Coral Reef
  p2.player.hand.push(c('sk3', 'shark', 'duo'), c('sw3', 'swimmer', 'duo'));
  const rShark = playDuo(room, p2.player.id, ['sk3', 'sw3']);
  assert.ok(rShark.ok);
  assert.match(rShark.notification!.message, /Coral Reef/i);

  // Personal event Coral Reef survives into next round while shield resets cleanly
  p1.player.personalEvent = getEventById('coral_reef');
  assert.ok(startNextRound(room).ok);
  assert.equal(p1.player.coralShieldCard, null);
  p1.player.hand = [c('s-next', 'shell', 'collector')];
  room.currentTurnIndex = 0;
  room.turnPhase = 'PLAY';
  assert.ok(activateCoralReef(room, p1.player.id, 's-next').ok, 'personal Coral Reef should work next round');
}

// =========================================================================
// 2. ALL 12 SECRET BOUNTIES (positive, negative, voided)
// =========================================================================
{
  const baseBd = calculateScore([c('x', 'crab', 'duo')], []);
  for (const b of SECRET_BOUNTIES) {
    assert.equal(
      evaluateSecretBounty({
        playerId: 'p1',
        bounty: { ...b },
        breakdown: baseBd,
        playedDuosCount: 0,
        endReason: 'DECK_EMPTY',
        isCaller: false,
        callerSucceeded: null,
        stealsThisRound: 0,
        stoleFromLeader: false,
        discardGrabsThisRound: 0,
      }).voided,
      true,
      `${b.id} must be voided on DECK_EMPTY`
    );
    assert.equal(
      evaluateSecretBounty({
        playerId: 'p1',
        bounty: { ...b },
        breakdown: baseBd,
        playedDuosCount: 0,
        endReason: 'FOUR_MERMAIDS',
        isCaller: true,
        callerSucceeded: true,
        stealsThisRound: 5,
        stoleFromLeader: true,
        discardGrabsThisRound: 5,
      }).voided,
      true,
      `${b.id} must be voided on FOUR_MERMAIDS`
    );
  }

  const tests: { id: string; bd: ReturnType<typeof calculateScore>; ctx?: Partial<Parameters<typeof evaluateSecretBounty>[0]> }[] = [
    { id: 'no_duos', bd: calculateScore([c('s1', 'sailor', 'collector'), c('s2', 'sailor', 'collector')], []) },
    { id: 'three_shells', bd: calculateScore([c('sh1', 'shell', 'collector'), c('sh2', 'shell', 'collector'), c('sh3', 'shell', 'collector')], []) },
    { id: 'steal_once', bd: baseBd, ctx: { stealsThisRound: 1 } },
    { id: 'steal_leader', bd: baseBd, ctx: { stoleFromLeader: true } },
    { id: 'two_duos', bd: baseBd, ctx: { playedDuosCount: 2 } },
    { id: 'color_wave', bd: calculateScore([c('1', 'crab', 'duo', 'Yellow', '#FACC15'), c('2', 'fish', 'duo', 'Yellow', '#FACC15'), c('3', 'boat', 'duo', 'Yellow', '#FACC15'), c('4', 'shell', 'collector', 'Yellow', '#FACC15')], []) },
    { id: 'call_stop', bd: baseBd, ctx: { endReason: 'STOP', isCaller: true } },
    { id: 'last_chance_win', bd: baseBd, ctx: { endReason: 'LAST_CHANCE', isCaller: true, callerSucceeded: true } },
    { id: 'no_collectors', bd: calculateScore([c('m1', 'mermaid', 'mermaid', 'White', '#F8FAFC'), c('c1', 'crab', 'duo', 'Yellow', '#FACC15'), c('c2', 'crab', 'duo', 'Yellow', '#FACC15'), c('c3', 'crab', 'duo', 'Yellow', '#FACC15')], []) },
    { id: 'pair_collectors', bd: calculateScore([c('o1', 'octopus', 'collector'), c('o2', 'octopus', 'collector')], []) },
    { id: 'mermaid_keeper', bd: calculateScore([c('m1', 'mermaid', 'mermaid')], []) },
    { id: 'discard_grab', bd: baseBd, ctx: { discardGrabsThisRound: 2 } },
  ];
  for (const t of tests) {
    const def = SECRET_BOUNTIES.find((b) => b.id === t.id)!;
    const out = evaluateSecretBounty({
      playerId: 'p1',
      bounty: { ...def },
      breakdown: t.bd,
      playedDuosCount: 0,
      endReason: 'STOP',
      isCaller: false,
      callerSucceeded: null,
      stealsThisRound: 0,
      stoleFromLeader: false,
      discardGrabsThisRound: 0,
      ...t.ctx,
    });
    assert.equal(out.completed, true, `Expected bounty ${t.id} to succeed`);
    assert.equal(out.bonus, 4);
  }
}

// =========================================================================
// 3. BLITZ TIMEOUT EDGE CASES (jellyfish, keep_drawn empty deck, lobster, boat forfeit)
// =========================================================================
{
  const room = createRoom('BLTZ', 'http://localhost:3001', 'h1');
  const p1 = joinOrReconnectPlayer(room, { playerName: 'A', socketId: 's1' });
  const p2 = joinOrReconnectPlayer(room, { playerName: 'B', socketId: 's2' });
  assert.ok(p1.ok && p2.ok);
  assert.ok(setRoomOptions(room, { modifiers: { blitzSeconds: 15 } }).ok);
  assert.ok(startGame(room).ok);

  // Jellyfish restriction must clear on DRAW timeout
  p1.player.jellyfishRestricted = true;
  assert.ok(handleTurnTimeout(room).ok);
  assert.equal(p1.player.jellyfishRestricted, false, 'jellyfishRestricted must clear on timeout');
  assert.equal(room.currentTurnIndex, 1);

  // KEEP_DRAWN timeout with 0 cards left in deck ends round DECK_EMPTY
  room.turnPhase = 'KEEP_DRAWN';
  room.pendingDrawChoices = [c('k1', 'crab', 'duo'), c('k2', 'fish', 'duo')];
  room.deck = [];
  const kdRes = handleTurnTimeout(room);
  assert.ok(kdRes.ok);
  assert.equal(room.status, 'ROUND_END');
  assert.equal(room.roundSummary?.endReason, 'DECK_EMPTY');

  // Boat extraTurnPending forfeited on PLAY timeout + Lobster cards returned
  assert.ok(startNextRound(room).ok);
  room.currentTurnIndex = 0;
  room.turnPhase = 'LOBSTER_PICK_CARD';
  room.extraTurnPending = true;
  const deckBeforeLob = room.deck.length;
  room.pendingLobsterChoices = [c('l1', 'crab', 'duo'), c('l2', 'fish', 'duo'), c('l3', 'boat', 'duo')];
  const lobOut = handleTurnTimeout(room);
  assert.ok(lobOut.ok);
  assert.equal(room.deck.length, deckBeforeLob + 3);
  assert.equal(room.pendingLobsterChoices.length, 0);
  assert.equal(room.extraTurnPending, false);
  assert.equal(room.currentTurnIndex, 1, 'timeout should forfeit Boat extra turn');
}

// =========================================================================
// 4. SUDDEN DEATH CLOSE (±1 pt) + DECK_EMPTY CONTINUES OVERTIME
// =========================================================================
{
  const room = createRoom('SDOT', 'http://localhost:3001', 'h1');
  const p1 = joinOrReconnectPlayer(room, { playerName: 'A', socketId: 's1' });
  const p2 = joinOrReconnectPlayer(room, { playerName: 'B', socketId: 's2' });
  assert.ok(p1.ok && p2.ok);
  assert.ok(setRoomOptions(room, { modifiers: { turbo20: true, suddenDeathMode: 'close' } }).ok);
  assert.ok(startGame(room).ok);

  p1.player.score = 13;
  p2.player.score = 12;
  room.currentTurnIndex = 0;
  room.turnPhase = 'PLAY';
  p1.player.hand = [c('s1', 'shell', 'collector'), c('s2', 'shell', 'collector'), c('s3', 'shell', 'collector'), c('s4', 'shell', 'collector'), c('s5', 'shell', 'collector')]; // +8 -> 21
  p2.player.hand = [c('t1', 'shell', 'collector'), c('t2', 'shell', 'collector'), c('t3', 'shell', 'collector'), c('t4', 'shell', 'collector'), c('t5', 'shell', 'collector')]; // +8 -> 20
  const trig = endTurn(room, p1.player.id, 'STOP');
  assert.ok(trig.ok);
  assert.equal(room.suddenDeathActive, true, '21 vs 20 should trigger close Sudden Death');
  assert.equal(room.status, 'ROUND_END');
  assert.ok(trig.soundEvents?.some((s) => s.sound === 'sudden_death'));

  // DECK_EMPTY during Sudden Death keeps Sudden Death alive
  assert.ok(startNextRound(room).ok);
  room.deck = [];
  const de = drawFromDeck(room, room.players[room.currentTurnIndex].id);
  assert.ok(de.ok);
  assert.equal(room.status, 'ROUND_END');
  assert.equal(room.suddenDeathActive, true, 'DECK_EMPTY must keep Sudden Death active');
  assert.ok(de.soundEvents && de.soundEvents.length > 0);
}

// =========================================================================
// 5. FOUR MERMAIDS SOUND EVENTS FROM CRAB / LOBSTER / ANGELFISH / HERMIT CRAB
// =========================================================================
{
  const room = createRoom('MRMS', 'http://localhost:3001', 'h1');
  const p1 = joinOrReconnectPlayer(room, { playerName: 'A', socketId: 's1' });
  const p2 = joinOrReconnectPlayer(room, { playerName: 'B', socketId: 's2' });
  assert.ok(p1.ok && p2.ok);
  assert.ok(setRoomOptions(room, { extraPepper: true, extraSalt: true }).ok);
  assert.ok(startGame(room).ok);

  // Crab pick 4th mermaid -> trumpet_win emitted
  room.currentTurnIndex = 0;
  room.turnPhase = 'CRAB_PICK_CARD';
  room.pendingCrabPile = 'A';
  room.discardA = [c('m4', 'mermaid', 'mermaid', 'White', '#F8FAFC')];
  p1.player.hand = [c('m1', 'mermaid', 'mermaid'), c('m2', 'mermaid', 'mermaid'), c('m3', 'mermaid', 'mermaid')];
  const crabWin = resolveCrab(room, p1.player.id, 'A', 'm4');
  assert.ok(crabWin.ok);
  assert.equal(room.status, 'GAME_END');
  assert.equal(crabWin.soundEvents?.find((e) => e.target === 'host')?.sound, 'trumpet_win');

  // Lobster pick 4th mermaid -> trumpet_win emitted
  assert.ok(restartGame(room).ok);
  room.currentTurnIndex = 0;
  room.turnPhase = 'LOBSTER_PICK_CARD';
  room.pendingLobsterChoices = [c('lm4', 'mermaid', 'mermaid'), c('lc1', 'crab', 'duo')];
  p1.player.hand = [c('lm1', 'mermaid', 'mermaid'), c('lm2', 'mermaid', 'mermaid'), c('lm3', 'mermaid', 'mermaid')];
  const lobWin = resolveLobster(room, p1.player.id, 'lm4');
  assert.ok(lobWin.ok);
  assert.equal(lobWin.soundEvents?.find((e) => e.target === 'host')?.sound, 'trumpet_win');

  // Angelfish pick 4th mermaid -> trumpet_win emitted
  assert.ok(restartGame(room).ok);
  room.currentTurnIndex = 0;
  room.turnPhase = 'ANGELFISH_PICK';
  room.discardA = [c('am4', 'mermaid', 'mermaid')];
  p1.player.hand = [c('am1', 'mermaid', 'mermaid'), c('am2', 'mermaid', 'mermaid'), c('am3', 'mermaid', 'mermaid')];
  const angWin = resolveAngelfish(room, p1.player.id, 'A');
  assert.ok(angWin.ok);
  assert.equal(angWin.soundEvents?.find((e) => e.target === 'host')?.sound, 'trumpet_win');

  // Hermit crab 4th mermaid -> trumpet_win emitted
  assert.ok(restartGame(room).ok);
  room.currentTurnIndex = 0;
  room.turnPhase = 'PLAY';
  room.activeRoundEvent = getEventById('hermit_crab');
  room.discardA = [c('hm4', 'mermaid', 'mermaid')];
  p1.player.hand = [
    c('hm1', 'mermaid', 'mermaid'),
    c('hm2', 'mermaid', 'mermaid'),
    c('hm3', 'mermaid', 'mermaid'),
    c('hc1', 'crab', 'duo'),
    c('hc2', 'crab', 'duo'),
  ];
  const hcWin = playDuo(room, p1.player.id, ['hc1', 'hc2']);
  assert.ok(hcWin.ok);
  assert.equal(hcWin.soundEvents?.find((e) => e.target === 'host')?.sound, 'trumpet_win');

  // Verify lowCall5 + treasure_chest = 8 pts
  assert.ok(restartGame(room, true, true, { lowCall5: true }).ok);
  room.activeRoundEvent = getEventById('treasure_chest');
  assert.equal(getPrivatePlayerState(room, p1.player.id)?.minEndScore, 8);
}

// =========================================================================
// 6. FULL AI FUZZ SIMULATION ACROSS ALL MODE COMBINATIONS (CARD CONSERVATION!)
// =========================================================================
const modeMatrix = [
  { name: 'Base 2p', players: 2, extraSalt: false, extraPepper: false, modifiers: {} },
  { name: 'Extra Salt 3p', players: 3, extraSalt: true, extraPepper: false, modifiers: {} },
  { name: 'Extra Pepper 4p', players: 4, extraSalt: false, extraPepper: true, modifiers: {} },
  {
    name: 'All Party Modes 4p',
    players: 4,
    extraSalt: true,
    extraPepper: true,
    modifiers: {
      turbo20: true,
      lowCall5: true,
      doubleSharks: true,
      secretBounties: true,
      blitzSeconds: 15 as const,
      suddenDeathMode: 'close' as const,
      tournamentMode: true,
    },
  },
];

let totalSteps = 0;
for (const cfg of modeMatrix) {
  const room = createRoom('FUZZ', 'http://localhost:3001', 'host');
  for (let i = 0; i < cfg.players; i++) {
    assert.ok(addBotPlayer(room).ok);
  }
  assert.ok(setRoomOptions(room, { extraSalt: cfg.extraSalt, extraPepper: cfg.extraPepper, modifiers: cfg.modifiers }).ok);
  assert.ok(startGame(room).ok);
  const expectedTotal = createDeck({
    extraSalt: cfg.extraSalt,
    doubleSharks: Boolean((cfg.modifiers as { doubleSharks?: boolean }).doubleSharks),
  }).length;
  assert.equal(EXTRA_PEPPER_EVENTS.length, 12);

  let gamesFinished = 0;
  let guard = 0;
  while (gamesFinished < 2 && guard < 1200) {
    guard++;
    assert.equal(totalCardsInPlay(room), expectedTotal, `Card conservation failed in ${cfg.name} step ${guard}`);
    if (room.status === 'ROUND_END') {
      assert.ok(startNextRound(room).ok);
      continue;
    }
    if (room.status === 'GAME_END') {
      gamesFinished++;
      assert.ok(getPublicGameState(room).matchReceipt, `Missing matchReceipt in ${cfg.name}`);
      if (room.tournament?.draftPending && room.tournament.draftOptions.length > 0) {
        assert.ok(draftTournamentRule(room, room.tournament.draftOptions[0].id, null).ok);
      } else if (gamesFinished < 2) {
        assert.ok(restartGame(room).ok);
      }
      continue;
    }
    const step = runSingleAiStep(room);
    assert.ok(step && step.ok, `AI step failed in ${cfg.name}: ${JSON.stringify(step)}`);
    totalSteps++;
  }
  assert.ok(gamesFinished >= 1, `${cfg.name} failed to finish a game within guard limit`);
  // Touch unused imports cleanly
  void drawFromDiscard;
  void keepDrawnCard;
}

console.log(`✅ All-modes audit passed (${totalSteps} AI steps across ${modeMatrix.length} full mode configurations)!`);
