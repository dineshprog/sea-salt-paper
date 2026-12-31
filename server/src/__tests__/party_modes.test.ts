import assert from 'node:assert/strict';
import { SECRET_BOUNTIES, evaluateSecretBounty } from '../bounties.js';
import { calculateScore } from '../scoring.js';
import {
  STREAK_CATALOG,
  createEmptyStreakState,
  recordDuoForStreaks,
  recordMatchEndForStreaks,
  recordRoundEndForStreaks,
  recordStealForStreaks,
} from '../streaks.js';
import {
  createRoom,
  draftTournamentRule,
  endTurn,
  getPrivatePlayerState,
  getPublicGameState,
  handleTurnTimeout,
  joinOrReconnectPlayer,
  playDuo,
  resolveSharkSwimmer,
  setRoomOptions,
  startGame,
  startNextRound,
} from '../gameEngine.js';
import { Card } from '../types.js';

function card(id: string, type: Card['type'], category: Card['category'], color: Card['color'] = 'Dark Blue', hex = '#1E3A8A'): Card {
  return { id, type, category, color, hex, label: type };
}

// 1. Verify 15 unique streak badges + unlocking logic
{
  const keys = Object.keys(STREAK_CATALOG);
  assert.equal(keys.length, 15, `Expected 15 streak badges, got ${keys.length}`);

  const s = createEmptyStreakState();
  // Steal streaks: shark_hunter, nemesis, target_lock
  recordStealForStreaks(s, 'a', 'b');
  const unlocked = recordStealForStreaks(s, 'a', 'b');
  const unlockedIds = unlocked.map((u) => u.id);
  assert.ok(unlockedIds.includes('shark_hunter'));
  assert.ok(unlockedIds.includes('nemesis'));
  assert.ok(s.persistentBadges['b']?.has('target_lock'));

  // Duo & Boat streaks
  const duoUnlocked = recordDuoForStreaks(s, 'a', 3, 2).map((u) => u.id);
  assert.ok(duoUnlocked.includes('duo_machine'));
  assert.ok(duoUnlocked.includes('boat_captain'));

  // Round-end streaks: hot_streak, on_fire, cold_streak, comeback_kid, high_roller, clutch_king, gambler, bounty_hunter, zen_master
  recordRoundEndForStreaks(s, {
    playerIds: ['a', 'b'],
    roundPoints: { a: 12, b: 0 },
    roundWinnerIds: new Set(['a']),
    endReason: 'LAST_CHANCE',
    callerId: 'a',
    callerWon: true,
    bountyResults: { a: true, b: false },
  });
  const r2 = recordRoundEndForStreaks(s, {
    playerIds: ['a', 'b'],
    roundPoints: { a: 8, b: 0 },
    roundWinnerIds: new Set(['a']),
    endReason: 'LAST_CHANCE',
    callerId: 'a',
    callerWon: true,
    bountyResults: { a: true, b: false },
  });
  const r2Ids = r2.map((x) => `${x.playerId}:${x.badge.id}`);
  assert.ok(r2Ids.includes('a:hot_streak'));
  assert.ok(r2Ids.includes('b:cold_streak'));
  assert.ok(r2Ids.includes('a:clutch_king'));
  assert.ok(r2Ids.includes('a:gambler'));
  assert.ok(r2Ids.includes('a:bounty_hunter'));
  assert.ok(s.roundBadges['a']?.has('high_roller'));

  const r3 = recordRoundEndForStreaks(s, {
    playerIds: ['a', 'b'],
    roundPoints: { a: 2, b: 9 },
    roundWinnerIds: new Set(['b']),
    endReason: 'STOP',
    callerId: 'b',
    callerWon: null,
    bountyResults: {},
  });
  assert.ok(r3.some((x) => x.playerId === 'b' && x.badge.id === 'comeback_kid'));
  recordRoundEndForStreaks(s, {
    playerIds: ['a', 'b'],
    roundPoints: { a: 1, b: 8 },
    roundWinnerIds: new Set(['b']),
    endReason: 'STOP',
    callerId: 'b',
    callerWon: null,
    bountyResults: {},
  });
  assert.ok(s.persistentBadges['b']?.has('zen_master'));

  recordMatchEndForStreaks(s, ['a', 'b'], ['a']);
  const d2 = recordMatchEndForStreaks(s, ['a', 'b'], ['a']);
  assert.ok(d2.some((x) => x.playerId === 'a' && x.badge.id === 'match_dynasty'));
}

// 2. Secret Bounties: privacy + +4 bonus evaluation
{
  assert.ok(SECRET_BOUNTIES.length >= 10);
  const sampleBd = calculateScore([
    card('s1', 'shell', 'collector'),
    card('s2', 'shell', 'collector', 'Yellow', '#FACC15'),
    card('s3', 'shell', 'collector', 'Black', '#1F2937'),
  ], []);
  const res = evaluateSecretBounty({
    playerId: 'p1',
    bounty: { ...SECRET_BOUNTIES.find((b) => b.id === 'three_shells')! },
    breakdown: sampleBd,
    playedDuosCount: 0,
    endReason: 'STOP',
    isCaller: true,
    callerSucceeded: null,
    stealsThisRound: 0,
    stoleFromLeader: false,
    discardGrabsThisRound: 0,
  });
  assert.equal(res.completed, true);
  assert.equal(res.bonus, 4);
}

// 3. Blitz Timer timeout + Secret Bounties privacy + Sudden Death Overtime + Best-of-3 Draft Tournament
{
  const room = createRoom('MODE', 'http://localhost:3001', 'h1');
  const p1r = joinOrReconnectPlayer(room, { playerName: 'Dinesh', socketId: 's1' });
  const p2r = joinOrReconnectPlayer(room, { playerName: 'Priya', socketId: 's2' });
  assert.ok(p1r.ok && p2r.ok);
  const p1 = p1r.player;
  const p2 = p2r.player;

  const opt = setRoomOptions(room, {
    modifiers: {
      turbo20: true,
      secretBounties: true,
      blitzSeconds: 15,
      suddenDeathMode: 'tie',
      tournamentMode: true,
    },
  });
  assert.ok(opt.ok);
  assert.ok(startGame(room).ok);
  assert.ok(room.turnDeadlineAt && room.turnDeadlineAt > Date.now());

  // Bounty is strictly private (not on PublicGameState)
  const pub = getPublicGameState(room);
  assert.equal('secretBounty' in pub, false);
  assert.ok(getPrivatePlayerState(room, p1.id)?.secretBounty);
  assert.ok(getPrivatePlayerState(room, p2.id)?.secretBounty);

  // Blitz timeout in DRAW phase auto-draws 1 card, emits buzzer, advances turn
  const deckBefore = room.deck.length;
  const p1HandBefore = p1.hand.length;
  const tOut = handleTurnTimeout(room);
  assert.ok(tOut.ok);
  assert.equal(p1.hand.length, p1HandBefore + 1);
  assert.equal(room.deck.length, deckBefore - 1);
  assert.equal(room.currentTurnIndex, 1);
  assert.ok(tOut.soundEvents?.some((e) => e.sound === 'blitz_buzzer'));

  // Force a tie at >= 20 pts -> triggers Sudden Death Overtime!
  room.secretBounties = {}; // isolate score math
  p1.score = 13;
  p2.score = 13;
  room.currentTurnIndex = 0;
  room.turnPhase = 'PLAY';
  p1.hand = [
    card('s1', 'shell', 'collector'),
    card('s2', 'shell', 'collector', 'Yellow', '#FACC15'),
    card('s3', 'shell', 'collector', 'Black', '#1F2937'),
    card('s4', 'shell', 'collector', 'Light Blue', '#38BDF8'),
    card('s5', 'shell', 'collector', 'Light Grey', '#CBD5E1'),
  ]; // 5 shells = 8 pts -> 21 total
  p2.hand = [
    card('t1', 'shell', 'collector'),
    card('t2', 'shell', 'collector', 'Yellow', '#FACC15'),
    card('t3', 'shell', 'collector', 'Black', '#1F2937'),
    card('t4', 'shell', 'collector', 'Light Blue', '#38BDF8'),
    card('t5', 'shell', 'collector', 'Light Grey', '#CBD5E1'),
  ]; // 5 shells = 8 pts -> 21 total
  // Force steal check too so steal_leader works cleanly
  p1.hand.push(card('sk1', 'shark', 'duo', 'Purple', '#A855F7'));
  p1.hand.push(card('sw1', 'swimmer', 'duo', 'Yellow', '#FACC15'));
  p2.hand.push(card('x1', 'crab', 'duo', 'Black', '#1F2937'));
  assert.ok(playDuo(room, p1.id, ['sk1', 'sw1']).ok);
  const st = room.pendingStealSlots[0].token;
  assert.ok(resolveSharkSwimmer(room, p1.id, p2.id, st).ok);
  // Wait: remove the stolen crab? No, crab is 0 pts, wait duo is +1 pt -> p1 would have 22 vs 21. Adjust p1 score to 12 first!
  p1.score = 12;

  const stopTie = endTurn(room, p1.id, 'STOP');
  assert.ok(stopTie.ok);
  assert.equal(room.suddenDeathActive, true, 'tied at 21 should trigger Sudden Death');
  assert.equal(room.status, 'ROUND_END');
  assert.ok(stopTie.soundEvents?.some((s) => s.sound === 'sudden_death'));

  // Play Sudden Death round — Priya wins round -> takes Game 1, Draft triggered for Dinesh!
  assert.ok(startNextRound(room).ok);
  assert.equal(room.suddenDeathActive, true);
  room.currentTurnIndex = 1;
  room.turnPhase = 'PLAY';
  p1.hand = [];
  p2.hand = [
    card('p2s1', 'shell', 'collector'),
    card('p2s2', 'shell', 'collector', 'Yellow', '#FACC15'),
    card('p2s3', 'shell', 'collector', 'Black', '#1F2937'),
    card('p2s4', 'shell', 'collector', 'Light Blue', '#38BDF8'),
    card('p2s5', 'shell', 'collector', 'Light Grey', '#CBD5E1'),
  ];
  const sdWin = endTurn(room, p2.id, 'STOP');
  assert.ok(sdWin.ok);
  assert.equal(room.status, 'GAME_END');
  assert.deepEqual(room.winnerIds, [p2.id]);
  assert.equal(room.suddenDeathActive, false);
  assert.equal(room.tournament?.draftPending, true);
  assert.equal(room.tournament?.drafterId, p1.id, 'lowest scorer Dinesh should draft next rule');
  assert.equal(room.tournament?.draftOptions.length, 4);

  // Draft next rule -> launches Game 2
  const chosenOpt = room.tournament!.draftOptions[0];
  const draftRes = draftTournamentRule(room, chosenOpt.id, p1.id);
  assert.ok(draftRes.ok);
  assert.equal(room.status, 'PLAYING');
  assert.equal(room.tournament?.gameNumber, 2);
  assert.equal(room.tournament?.winsByPlayer[p2.id], 1);

  // Priya wins Game 2 -> Tournament Champion!
  p2.score = 15;
  room.currentTurnIndex = 1;
  room.turnPhase = 'PLAY';
  p2.hand = [
    card('g2s1', 'shell', 'collector'),
    card('g2s2', 'shell', 'collector', 'Yellow', '#FACC15'),
    card('g2s3', 'shell', 'collector', 'Black', '#1F2937'),
    card('g2s4', 'shell', 'collector', 'Light Blue', '#38BDF8'),
    card('g2s5', 'shell', 'collector', 'Light Grey', '#CBD5E1'),
  ];
  const g2Win = endTurn(room, p2.id, 'STOP');
  assert.ok(g2Win.ok);
  assert.equal(room.status, 'GAME_END');
  assert.deepEqual(room.tournament?.championIds, [p2.id]);
  assert.equal(room.tournament?.draftPending, false);
  assert.equal(
    g2Win.soundEvents?.find((e) => e.target === 'host')?.sound,
    'tournament_win',
    'host should hear tournament_win when champion is crowned'
  );
}

console.log('✅ All 5 new party mode tests (Bounties, Blitz, Sudden Death, 15 Streaks, Bo3 Draft) passed!');
