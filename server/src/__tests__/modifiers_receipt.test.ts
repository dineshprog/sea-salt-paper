import assert from 'node:assert/strict';
import { createDeck, EXPECTED_DECK_SIZE, EXPECTED_EXTRA_SALT_SIZE } from '../deck.js';
import {
  createRoom,
  drawFromDeck,
  endTurn,
  getPrivatePlayerState,
  getPublicGameState,
  joinOrReconnectPlayer,
  keepDrawnCard,
  playDuo,
  resetRoomScoreboard,
  resolveSharkSwimmer,
  restartGame,
  returnToLobby,
  setRoomOptions,
  startGame,
  startNextRound,
} from '../gameEngine.js';
import { Card } from '../types.js';

function makeCard(id: string, type: Card['type'], category: Card['category'], color: Card['color'] = 'Dark Blue', hex = '#1E3A8A', label?: string): Card {
  return { id, type, category, color, hex, label: label ?? type };
}

// 1. Deck modifiers & unique IDs
{
  const base = createDeck();
  assert.equal(base.length, EXPECTED_DECK_SIZE);

  const ds = createDeck({ doubleSharks: true });
  assert.equal(ds.length, EXPECTED_DECK_SIZE + 10);
  assert.equal(new Set(ds.map((c) => c.id)).size, ds.length, 'doubleSharks IDs must be unique');
  assert.equal(ds.filter((c) => c.type === 'shark').length, 10);
  assert.equal(ds.filter((c) => c.type === 'swimmer').length, 10);

  const es = createDeck({ extraStarfish: true });
  assert.equal(es.length, EXPECTED_DECK_SIZE + 2);
  assert.equal(new Set(es.map((c) => c.id)).size, es.length, 'extraStarfish IDs must be unique');
  assert.equal(es.filter((c) => c.type === 'starfish').length, 2);

  const full = createDeck({ extraSalt: true, doubleSharks: true, extraStarfish: true });
  assert.equal(full.length, EXPECTED_EXTRA_SALT_SIZE + 12);
  assert.equal(new Set(full.map((c) => c.id)).size, full.length, 'combined deck IDs must be unique');
}

// 2. Turbo 20, Low Call 5, Mermaid Rush 3, Trumpet sound, Match Receipt & Persistent Scoreboard
{
  const room = createRoom('TEST', 'http://localhost:3001', 'host-1');
  const p1Res = joinOrReconnectPlayer(room, { playerName: 'Marina', socketId: 's1' });
  const p2Res = joinOrReconnectPlayer(room, { playerName: 'Coral', socketId: 's2' });
  assert.ok(p1Res.ok && p2Res.ok);
  const p1 = p1Res.player;
  const p2 = p2Res.player;

  // Toggle modifiers + Extra Salt in lobby
  const optRes = setRoomOptions(room, {
    extraSalt: true,
    modifiers: { turbo20: true, lowCall5: true, doubleSharks: true, mermaidRush3: true, extraStarfish: true },
  });
  assert.ok(optRes.ok);
  assert.equal(room.targetScore, 20);

  const startRes = startGame(room);
  assert.ok(startRes.ok);
  assert.equal(room.targetScore, 20);
  // 58 base + 8 Extra Salt + 10 Double Sharks/Swimmers + 2 Extra Starfish = 78, minus 2 initial discards = 76
  assert.equal(room.deck.length, 76);

  // Mid-game option change must fail
  const blockedOpt = setRoomOptions(room, { modifiers: { turbo20: false } });
  assert.equal(blockedOpt.ok, false);

  // Check Low Call 5 threshold
  room.turnPhase = 'PLAY';
  room.currentTurnIndex = 0;
  // 4 pts (2 shells = 2, wait: shells score 0,2,4,6,8,10 -> 3 shells = 4 pts)
  p1.hand = [
    makeCard('sh1', 'shell', 'collector', 'Yellow', '#FACC15', 'Shell'),
    makeCard('sh2', 'shell', 'collector', 'Black', '#1F2937', 'Shell'),
    makeCard('sh3', 'shell', 'collector', 'Dark Blue', '#1E3A8A', 'Shell'),
  ];
  assert.equal(getPrivatePlayerState(room, p1.id)?.minEndScore, 5);
  assert.equal(endTurn(room, p1.id, 'STOP').ok, false, '4 pts should not allow STOP under lowCall5');

  // Add 1 duo (5 pts total) -> STOP allowed! Also test Shark+Swimmer steal stat
  p1.hand.push(makeCard('sk1', 'shark', 'duo', 'Purple', '#A855F7', 'Shark'));
  p1.hand.push(makeCard('sw1', 'swimmer', 'duo', 'Yellow', '#FACC15', 'Swimmer'));
  p2.hand = [makeCard('oc1', 'octopus', 'collector', 'Purple', '#A855F7', 'Octopus')];
  const duoRes = playDuo(room, p1.id, ['sk1', 'sw1']);
  assert.ok(duoRes.ok);
  assert.equal(room.turnPhase, 'SHARK_SWIMMER_PICK_CARD');
  const stealToken = room.pendingStealSlots[0].token;
  const stealRes = resolveSharkSwimmer(room, p1.id, p2.id, stealToken);
  assert.ok(stealRes.ok);
  assert.equal(p1.hand.length, 4);

  // 3 shells (4 pts) + 1 duo (1 pt) = 5 pts -> STOP succeeds!
  const stopRes = endTurn(room, p1.id, 'STOP');
  assert.ok(stopRes.ok);
  assert.equal(room.status, 'ROUND_END');
  assert.equal(p1.score, 5);
  assert.equal(stopRes.soundEvents?.some((s) => s.sound === 'trumpet_win'), false, 'round end should not trigger trumpet_win');

  // Round 2: Mermaid Rush 3 instant win -> GAME_END + trumpet_win + matchReceipt
  const r2 = startNextRound(room, [
    makeCard('m1', 'mermaid', 'mermaid', 'White', '#F8FAFC', 'Mermaid'),
    makeCard('m2', 'mermaid', 'mermaid', 'White', '#F8FAFC', 'Mermaid'),
    makeCard('c1', 'crab', 'duo', 'Yellow', '#FACC15', 'Crab'),
    makeCard('c2', 'crab', 'duo', 'Black', '#1F2937', 'Crab'),
    makeCard('c3', 'crab', 'duo', 'Light Blue', '#38BDF8', 'Crab'),
    makeCard('c4', 'crab', 'duo', 'Dark Blue', '#1E3A8A', 'Crab'),
  ]);
  assert.ok(r2.ok);
  room.currentTurnIndex = 0;
  p1.hand = [
    makeCard('hm1', 'mermaid', 'mermaid', 'White', '#F8FAFC', 'Mermaid'),
    makeCard('hm2', 'mermaid', 'mermaid', 'White', '#F8FAFC', 'Mermaid'),
  ];
  room.deck.push(makeCard('hm3', 'mermaid', 'mermaid', 'White', '#F8FAFC', 'Mermaid'));
  room.deck.push(makeCard('dummy', 'crab', 'duo', 'Dark Blue', '#1E3A8A', 'Crab'));
  const drawRes = drawFromDeck(room, p1.id);
  assert.ok(drawRes.ok);
  const keepRes = keepDrawnCard(room, p1.id, 'hm3', 'A');
  assert.ok(keepRes.ok);
  assert.equal(room.status, 'GAME_END');
  assert.deepEqual(room.winnerIds, [p1.id]);

  // Verify trumpet_win emitted to host + winner, loser to p2
  assert.equal(
    keepRes.soundEvents?.find((e) => e.target === 'host')?.sound,
    'trumpet_win',
    'host must hear trumpet_win on GAME_END'
  );
  assert.equal(
    keepRes.soundEvents?.find((e) => e.target === p1.id)?.sound,
    'trumpet_win',
    'winner must hear trumpet_win on GAME_END'
  );
  assert.equal(
    keepRes.soundEvents?.find((e) => e.target === p2.id)?.sound,
    'loser',
    'loser must hear loser on GAME_END'
  );

  // Verify match receipt
  const pub = getPublicGameState(room);
  assert.ok(pub.matchReceipt, 'matchReceipt should exist on GAME_END');
  assert.equal(pub.matchReceipt.roomCode, 'TEST');
  assert.equal(pub.matchReceipt.totalRounds, 2);
  assert.equal(pub.matchReceipt.endReason, 'FOUR_MERMAIDS');
  assert.equal(pub.matchReceipt.players[0].playerId, p1.id);
  assert.equal(pub.matchReceipt.players[0].rank, 1);
  assert.ok(pub.matchReceipt.awards.some((a) => a.id === 'mermaid_snipe'));
  assert.ok(pub.matchReceipt.awards.some((a) => a.id === 'biggest_thief'));
  assert.ok(pub.matchReceipt.awards.some((a) => a.id === 'duo_master'));

  // Verify scoreboard persists across restartGame & returnToLobby
  const p1BoardBefore = pub.scoreboard.find((e) => e.playerId === p1.id)!;
  assert.equal(p1BoardBefore.gamesPlayed, 1);
  assert.equal(p1BoardBefore.gamesWon, 1);
  assert.equal(p1BoardBefore.roundsWon, 2);
  assert.equal(p1BoardBefore.stealsMade, 1);
  assert.equal(p1BoardBefore.mermaidWins, 1);
  assert.ok(p1BoardBefore.totalPoints >= 5);

  const restartRes = restartGame(room, false, false, { turbo20: false });
  assert.ok(restartRes.ok);
  assert.equal(room.targetScore, 40, 'turbo20 disabled should restore 40 target score for 2p');
  assert.equal(room.matchReceipt, null, 'matchReceipt should clear on restart');
  const pubAfterRestart = getPublicGameState(room);
  assert.equal(pubAfterRestart.scoreboard.find((e) => e.playerId === p1.id)?.gamesWon, 1, 'scoreboard must persist across restart');

  const lobbyRes = returnToLobby(room);
  assert.ok(lobbyRes.ok);
  assert.equal(getPublicGameState(room).scoreboard.find((e) => e.playerId === p1.id)?.stealsMade, 1, 'scoreboard must persist across returnToLobby');

  resetRoomScoreboard(room);
  assert.equal(getPublicGameState(room).scoreboard.find((e) => e.playerId === p1.id)?.gamesWon, 0, 'resetRoomScoreboard clears stats');
}

console.log('✅ All modifiers, room scoreboard, match receipt, and trumpet_win tests passed!');
