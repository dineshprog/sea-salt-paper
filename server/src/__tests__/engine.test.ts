import assert from 'node:assert/strict';
import { runSingleAiStep } from '../aiPlayer.js';
import { EXPECTED_DECK_SIZE, EXPECTED_EXTRA_SALT_SIZE, createDeck, shuffleDeck } from '../deck.js';
import { EXPECTED_EXTRA_PEPPER_SIZE, EXTRA_PEPPER_EVENTS, getEventById } from '../events.js';
import {
  activateCoralReef,
  addBotPlayer,
  createRoom,
  drawFromDeck,
  drawFromDiscard,
  endTurn,
  getPrivatePlayerState,
  getPublicGameState,
  joinOrReconnectPlayer,
  keepDrawnCard,
  playDuo,
  removeBotPlayer,
  resolveAngelfish,
  resolveCrab,
  resolveLobster,
  resolveSharkSwimmer,
  resolveWaterRodeoShark,
  resolveWaterRodeoSwimmer,
  restartGame,
  returnToLobby,
  selectCrabPile,
  selectStealTarget,
  setRoomOptions,
  startGame,
  startNextRound,
} from '../gameEngine.js';
import { calculateScore, getTargetScore } from '../scoring.js';
import { Card } from '../types.js';

function findCard(deck: Card[], type: Card['type'], index = 0): Card {
  const matches = deck.filter((c) => c.type === type);
  assert.ok(matches[index], `Expected card ${type}[${index}]`);
  return matches[index];
}

// 1. Deck integrity tests
const deck = createDeck();
assert.equal(deck.length, EXPECTED_DECK_SIZE, 'Deck must have exactly 58 cards');
assert.equal(new Set(deck.map((c) => c.id)).size, 58, 'All card IDs must be unique');

const expectedCounts: Record<string, number> = {
  crab: 9,
  boat: 8,
  fish: 7,
  swimmer: 5,
  shark: 5,
  shell: 6,
  octopus: 5,
  penguin: 3,
  sailor: 2,
  lighthouse: 1,
  fish_shoal: 1,
  penguin_colony: 1,
  captain: 1,
  mermaid: 4,
};
for (const [type, expected] of Object.entries(expectedCounts)) {
  assert.equal(
    deck.filter((c) => c.type === type).length,
    expected,
    `Expected ${expected} ${type} cards`
  );
}
const shuffled = shuffleDeck(deck);
assert.equal(shuffled.length, 58);

// 2. Target score tests
assert.equal(getTargetScore(2), 40);
assert.equal(getTargetScore(3), 35);
assert.equal(getTargetScore(4), 30);

// 3. Scoring engine tests
const shells = deck.filter((c) => c.type === 'shell');
assert.equal(calculateScore(shells.slice(0, 1), []).shells, 0);
assert.equal(calculateScore(shells.slice(0, 2), []).shells, 2);
assert.equal(calculateScore(shells.slice(0, 6), []).shells, 10);

const octos = deck.filter((c) => c.type === 'octopus');
assert.equal(calculateScore(octos.slice(0, 1), []).octopuses, 0);
assert.equal(calculateScore(octos.slice(0, 2), []).octopuses, 3);
assert.equal(calculateScore(octos.slice(0, 5), []).octopuses, 12);

const penguins = deck.filter((c) => c.type === 'penguin');
assert.equal(calculateScore(penguins.slice(0, 1), []).penguins, 1);
assert.equal(calculateScore(penguins.slice(0, 2), []).penguins, 3);
assert.equal(calculateScore(penguins.slice(0, 3), []).penguins, 5);

const sailors = deck.filter((c) => c.type === 'sailor');
assert.equal(calculateScore(sailors.slice(0, 1), []).sailors, 0);
assert.equal(calculateScore(sailors.slice(0, 2), []).sailors, 5);

// Multipliers count both hand + played duos
const boats = deck.filter((c) => c.type === 'boat');
const fishes = deck.filter((c) => c.type === 'fish');
const lighthouse = findCard(deck, 'lighthouse');
const fishShoal = findCard(deck, 'fish_shoal');
const penguinColony = findCard(deck, 'penguin_colony');
const captain = findCard(deck, 'captain');
const multScore = calculateScore(
  [lighthouse, fishShoal, penguinColony, captain, boats[2], ...penguins, ...sailors],
  [
    { id: 'd1', kind: 'boat', cards: [boats[0], boats[1]] },
    { id: 'd2', kind: 'fish', cards: [fishes[0], fishes[1]] },
  ]
);
assert.equal(multScore.duos, 2);
assert.equal(multScore.lighthouse, 3); // 2 played + 1 in hand
assert.equal(multScore.fishShoal, 2);
assert.equal(multScore.penguinColony, 6); // 3 * 2
assert.equal(multScore.captain, 6); // 2 * 3

// Mermaids scoring: white counts as a color; each mermaid takes next distinct most frequent color
const mermaids = deck.filter((c) => c.type === 'mermaid');
const darkBlues = deck.filter((c) => c.color === 'Dark Blue');
const mermaidScore = calculateScore(
  [mermaids[0], mermaids[1], darkBlues[0], darkBlues[1], darkBlues[2]],
  []
);
// Color counts: Dark Blue=3, White=2 => 1st mermaid=3, 2nd mermaid=2 => 5
assert.equal(mermaidScore.mermaids, 5);
assert.equal(mermaidScore.colorBonus, 3);

// 4. Full gameEngine flow: Draw, Keep/Discard, Crab, Boat extra turn, Shark+Swimmer, Security, Reconnect
const room = createRoom('TEST', 'http://192.168.1.5:5173', 'host-1');
const j1 = joinOrReconnectPlayer(room, { playerName: 'Alice', socketId: 's1' });
const j2 = joinOrReconnectPlayer(room, { playerName: 'Bob', socketId: 's2' });
assert.ok(j1.ok && j2.ok);
const aliceId = j1.player.id;
const bobId = j2.player.id;

assert.ok(startGame(room).ok);
assert.equal(room.deck.length, 56);
assert.equal(room.discardA.length, 1);
assert.equal(room.discardB.length, 1);

// Host public state must NEVER expose hands
const pubBefore = getPublicGameState(room);
assert.equal('hand' in pubBefore.players[0], false);

// Draw 2 cards from deck, keep 1, discard 1 to Pile A
assert.ok(drawFromDeck(room, aliceId).ok);
const alicePriv = getPrivatePlayerState(room, aliceId)!;
assert.equal(alicePriv.pendingDrawChoices?.length, 2);
// Bob must not see Alice's pendingDrawChoices
const bobPriv = getPrivatePlayerState(room, bobId)!;
assert.equal(bobPriv.pendingDrawChoices, undefined);

const keepId = alicePriv.pendingDrawChoices![0].id;
assert.ok(keepDrawnCard(room, aliceId, keepId, 'A').ok);
assert.equal(room.players[0].hand.length, 1);
assert.equal(room.discardA.length, 2);

// Empty pile enforcement: Alice passes, Bob takes the only card from Pile B, then draws from deck later
assert.ok(endTurn(room, aliceId, 'PASS').ok);
assert.ok(drawFromDiscard(room, bobId, 'B').ok);
assert.equal(room.discardB.length, 0);
assert.ok(endTurn(room, bobId, 'PASS').ok);

assert.ok(drawFromDeck(room, aliceId).ok);
const aliceDraw2 = getPrivatePlayerState(room, aliceId)!.pendingDrawChoices!;
const badDiscard = keepDrawnCard(room, aliceId, aliceDraw2[0].id, 'A');
assert.equal(badDiscard.ok, false, 'Must discard onto empty Pile B');
assert.ok(keepDrawnCard(room, aliceId, aliceDraw2[0].id, 'B').ok);
assert.equal(room.discardB.length, 1);

// Deterministic Crab + Boat + Shark/Swimmer + Last Chance test
const r2 = createRoom('FLOW', 'http://localhost:5173', 'host-2');
const p1 = joinOrReconnectPlayer(r2, { playerName: 'P1', socketId: 'p1s' });
const p2 = joinOrReconnectPlayer(r2, { playerName: 'P2', socketId: 'p2s' });
assert.ok(p1.ok && p2.ok);
r2.players[0].score = 0;
r2.players[1].score = 0;
r2.targetScore = 40;
r2.status = 'ROUND_END';
const custom = shuffleDeck(createDeck());
assert.ok(startNextRound(r2, custom).ok);

// Give P1 a Boat pair and a Crab pair, P2 a card to steal, test Boat extra turn & Crab
const dRef = createDeck();
r2.discardA = [findCard(dRef, 'shell', 0), findCard(dRef, 'octopus', 0)];
r2.discardB = [findCard(dRef, 'shell', 1)];
r2.players[0].hand = [
  findCard(dRef, 'boat', 0),
  findCard(dRef, 'boat', 1),
  findCard(dRef, 'crab', 0),
  findCard(dRef, 'crab', 1),
  findCard(dRef, 'shark', 0),
  findCard(dRef, 'swimmer', 0),
  findCard(dRef, 'sailor', 0),
  findCard(dRef, 'sailor', 1),
];
r2.players[1].hand = [findCard(dRef, 'penguin', 0)];
r2.turnPhase = 'PLAY';

assert.ok(playDuo(r2, p1.player.id, [findCard(dRef, 'boat', 0).id, findCard(dRef, 'boat', 1).id]).ok);
assert.equal(r2.extraTurnPending, true);

assert.ok(playDuo(r2, p1.player.id, [findCard(dRef, 'crab', 0).id, findCard(dRef, 'crab', 1).id]).ok);
assert.equal(r2.turnPhase, 'CRAB_PICK_PILE');
assert.ok(selectCrabPile(r2, p1.player.id, 'A').ok);
assert.equal(getPrivatePlayerState(r2, p1.player.id)!.pendingDiscardPileChoices?.length, 2);
assert.ok(resolveCrab(r2, p1.player.id, 'A', findCard(dRef, 'octopus', 0).id).ok);
assert.equal(r2.discardA.length, 1);

const sharkRes = playDuo(r2, p1.player.id, [findCard(dRef, 'shark', 0).id, findCard(dRef, 'swimmer', 0).id]);
assert.ok(sharkRes.ok);
assert.equal(r2.turnPhase, 'SHARK_SWIMMER_PICK_CARD'); // 2P skips target picker straight to hidden cards
assert.equal(sharkRes.soundEvents?.[0]?.sound, 'shark_alert');
const p1StealState = getPrivatePlayerState(r2, p1.player.id)!;
assert.equal(p1StealState.pendingStealCardSlots?.length, 1);
assert.equal('cardId' in p1StealState.pendingStealCardSlots![0], false, 'Slot must not leak cardId');
const stealRes = resolveSharkSwimmer(
  r2,
  p1.player.id,
  p2.player.id,
  p1StealState.pendingStealCardSlots![0].token
);
assert.ok(stealRes.ok);
assert.ok(stealRes.soundEvents?.some((e) => e.target === 'host' && e.sound === 'steal_success'));
assert.ok(stealRes.soundEvents?.some((e) => e.target === p1.player.id && e.sound === 'steal_success'));
assert.ok(stealRes.soundEvents?.some((e) => e.target === p2.player.id && e.sound === 'steal_victim'));
assert.equal(r2.players[1].hand.length, 0);

// Pass with Boat extraTurnPending -> stays P1's turn!
assert.ok(endTurn(r2, p1.player.id, 'PASS').ok);
assert.equal(r2.currentTurnIndex, 0);
assert.equal(r2.turnPhase, 'DRAW');
assert.equal(r2.extraTurnPending, false);

// Last Chance winning test: P1 has 3 duos (3) + 2 sailors (5) + 1 penguin (1) = 9 pts
assert.ok(drawFromDiscard(r2, p1.player.id, 'B').ok);
assert.ok(endTurn(r2, p1.player.id, 'LAST_CHANCE').ok);
assert.equal(r2.lastChanceCallerId, p1.player.id);
assert.equal(r2.currentTurnIndex, 1);

// P2 cannot steal from locked P1 or call STOP during Last Chance
assert.ok(drawFromDiscard(r2, p2.player.id, 'A').ok);
const badStop = endTurn(r2, p2.player.id, 'STOP');
assert.equal(badStop.ok, false);
assert.ok(endTurn(r2, p2.player.id, 'PASS').ok);
assert.equal(r2.status, 'ROUND_END');
assert.equal(r2.roundSummary?.callerWon, true);
const p1Sum = r2.roundSummary!.players.find((x) => x.playerId === p1.player.id)!;
assert.equal(p1Sum.roundPointsEarned, p1Sum.breakdown.cardPoints + p1Sum.breakdown.colorBonus);
const p2Sum = r2.roundSummary!.players.find((x) => x.playerId === p2.player.id)!;
assert.equal(p2Sum.roundPointsEarned, p2Sum.breakdown.colorBonus);

// 4-Mermaid Instant Win test
const r3 = createRoom('MERM', 'http://localhost:5173', 'host-3');
const m1 = joinOrReconnectPlayer(r3, { playerName: 'Marina', socketId: 'm1s' });
const m2 = joinOrReconnectPlayer(r3, { playerName: 'Coral', socketId: 'm2s' });
assert.ok(m1.ok && m2.ok);
assert.ok(startGame(r3).ok);
r3.players[0].hand = [mermaids[0], mermaids[1], mermaids[2]];
r3.discardA = [mermaids[3]];
assert.ok(drawFromDiscard(r3, m1.player.id, 'A').ok);
assert.equal(r3.status, 'GAME_END');
assert.deepEqual(r3.winnerIds, [m1.player.id]);
assert.equal(r3.roundSummary?.endReason, 'FOUR_MERMAIDS');

// Deck empty -> 0 points test
const r4 = createRoom('EMPT', 'http://localhost:5173', 'host-4');
const e1 = joinOrReconnectPlayer(r4, { playerName: 'E1', socketId: 'e1s' });
const e2 = joinOrReconnectPlayer(r4, { playerName: 'E2', socketId: 'e2s' });
assert.ok(e1.ok && e2.ok);
assert.ok(startGame(r4).ok);
r4.deck = [findCard(dRef, 'shell', 0)];
assert.ok(drawFromDeck(r4, e1.player.id).ok);
assert.equal(r4.status, 'ROUND_END');
assert.equal(r4.roundSummary?.endReason, 'DECK_EMPTY');
assert.equal(r4.players[0].score, 0);
assert.equal(r4.players[1].score, 0);

// Play Again (restartGame) after GAME_END must reset cleanly
assert.ok(restartGame(r3).ok);
assert.equal(r3.status, 'PLAYING');
assert.equal(r3.roundNumber, 1);
assert.equal(r3.deck.length, 56);
assert.equal(r3.players[0].score, 0);
assert.equal(r3.players[1].score, 0);
assert.equal(r3.winnerIds.length, 0);
assert.equal(r3.roundSummary, null);

// 3P Shark + Swimmer: pick target -> pick hidden card slot -> transfer exact chosen card
const r5 = createRoom('STEAL', 'http://localhost:5173', 'host-5');
const s1 = joinOrReconnectPlayer(r5, { playerName: 'S1', socketId: 's1a' });
const s2 = joinOrReconnectPlayer(r5, { playerName: 'S2', socketId: 's2a' });
const s3 = joinOrReconnectPlayer(r5, { playerName: 'S3', socketId: 's3a' });
assert.ok(s1.ok && s2.ok && s3.ok);
assert.ok(startGame(r5).ok);
r5.players[0].hand = [findCard(dRef, 'shark', 0), findCard(dRef, 'swimmer', 0)];
r5.players[1].hand = [findCard(dRef, 'shell', 0), findCard(dRef, 'octopus', 0)];
r5.players[2].hand = [findCard(dRef, 'penguin', 0)];
r5.turnPhase = 'PLAY';
assert.ok(playDuo(r5, s1.player.id, [findCard(dRef, 'shark', 0).id, findCard(dRef, 'swimmer', 0).id]).ok);
assert.equal(r5.turnPhase, 'SHARK_SWIMMER_TARGET');
assert.ok(selectStealTarget(r5, s1.player.id, s2.player.id).ok);
assert.equal(r5.turnPhase, 'SHARK_SWIMMER_PICK_CARD');
const s1Slots = getPrivatePlayerState(r5, s1.player.id)!.pendingStealCardSlots!;
assert.equal(s1Slots.length, 2);
assert.ok(resolveSharkSwimmer(r5, s1.player.id, s2.player.id, s1Slots[1].token).ok);
assert.equal(r5.players[1].hand.length, 1);
assert.equal(r5.players[0].hand.length, 1);

// Extra Salt expansion tests
const esDeck = createDeck({ extraSalt: true });
assert.equal(esDeck.length, EXPECTED_EXTRA_SALT_SIZE, 'Extra Salt deck must have exactly 66 cards');
assert.equal(new Set(esDeck.map((c) => c.id)).size, 66, 'All Extra Salt card IDs must be unique');
assert.equal(esDeck.filter((c) => c.type === 'jellyfish').length, 2);
assert.equal(esDeck.filter((c) => c.type === 'lobster').length, 1);
assert.equal(esDeck.filter((c) => c.type === 'starfish').length, 3);
assert.equal(esDeck.filter((c) => c.type === 'seahorse').length, 1);
assert.equal(esDeck.filter((c) => c.type === 'crab_cast').length, 1);

// Seahorse wildcard & Cast of Crabs scoring
const seahorse = findCard(esDeck, 'seahorse');
const crabCast = findCard(esDeck, 'crab_cast');
// Only Seahorse (no real collector) -> +0
assert.equal(calculateScore([seahorse], []).seahorse, 0);
// 1 Sailor + Seahorse -> best gain is +5 (0->5)
const shScore = calculateScore([seahorse, findCard(esDeck, 'sailor', 0)], []);
assert.equal(shScore.seahorse, 5);
assert.equal(shScore.seahorseTarget, 'Sailor');
// Cast of Crabs counts crabs in hand + played duos, not itself
const ccScore = calculateScore(
  [crabCast, findCard(esDeck, 'crab', 2)],
  [{ id: 'd9', kind: 'crab', cards: [findCard(esDeck, 'crab', 0), findCard(esDeck, 'crab', 1)] }]
);
assert.equal(ccScore.crabCast, 3);

// Mid-game restartGame(extraSalt: true) & returnToLobby(extraSalt: false)
const r6 = createRoom('SALT', 'http://localhost:5173', 'host-6');
const x1 = joinOrReconnectPlayer(r6, { playerName: 'X1', socketId: 'x1s' });
const x2 = joinOrReconnectPlayer(r6, { playerName: 'X2', socketId: 'x2s' });
assert.ok(x1.ok && x2.ok);
assert.ok(setRoomOptions(r6, { extraSalt: false }).ok);
assert.ok(startGame(r6).ok);
assert.equal(r6.deck.length, 56);
// Restart in middle WITH Extra Salt enabled!
assert.ok(restartGame(r6, true).ok);
assert.equal(r6.extraSalt, true);
assert.equal(r6.status, 'PLAYING');
assert.equal(r6.roundNumber, 1);
assert.equal(r6.deck.length, 64); // 66 - 2 discards

// Starfish Trio = 3 pts total, cancels duo effect (boat does NOT grant extraTurnPending)
r6.players[0].hand = [
  findCard(esDeck, 'boat', 0),
  findCard(esDeck, 'boat', 1),
  findCard(esDeck, 'starfish', 0),
  findCard(esDeck, 'jellyfish', 0),
  findCard(esDeck, 'swimmer', 0),
  findCard(esDeck, 'lobster', 0),
  findCard(esDeck, 'crab', 0),
];
r6.turnPhase = 'PLAY';
assert.ok(
  playDuo(r6, x1.player.id, [
    findCard(esDeck, 'boat', 0).id,
    findCard(esDeck, 'boat', 1).id,
    findCard(esDeck, 'starfish', 0).id,
  ]).ok
);
assert.equal(r6.extraTurnPending, false, 'Starfish must cancel Boat extra turn effect');
assert.equal(calculateScore(r6.players[0].hand, r6.players[0].playedDuos).duos, 3);

// Lobster + Crab: top 5 cards -> pick 1, return 4 and shuffle
const beforeDeckLen = r6.deck.length;
assert.ok(
  playDuo(r6, x1.player.id, [findCard(esDeck, 'lobster', 0).id, findCard(esDeck, 'crab', 0).id]).ok
);
assert.equal(r6.turnPhase, 'LOBSTER_PICK_CARD');
const lobChoices = getPrivatePlayerState(r6, x1.player.id)!.pendingLobsterChoices!;
assert.equal(lobChoices.length, 5);
assert.ok(resolveLobster(r6, x1.player.id, lobChoices[2].id).ok);
assert.equal(r6.deck.length, beforeDeckLen - 1);
assert.equal(r6.turnPhase, 'PLAY');

// Jellyfish + Swimmer: stuns opponent so on next turn they can only draw 1 from deck
const jfRes = playDuo(r6, x1.player.id, [
  findCard(esDeck, 'jellyfish', 0).id,
  findCard(esDeck, 'swimmer', 0).id,
]);
assert.ok(jfRes.ok);
assert.equal(jfRes.soundEvents?.[0]?.sound, 'jellyfish_zap');
assert.equal(r6.players[1].jellyfishRestricted, true);
assert.ok(endTurn(r6, x1.player.id, 'PASS').ok);
// X2 cannot take from discard while stunned
assert.equal(drawFromDiscard(r6, x2.player.id, 'A').ok, false);
const x2HandBefore = r6.players[1].hand.length;
assert.ok(drawFromDeck(r6, x2.player.id).ok);
assert.equal(r6.players[1].hand.length, x2HandBefore + 1);
assert.equal(r6.players[1].jellyfishRestricted, false);
assert.equal(r6.currentTurnIndex, 0, 'Jellyfish turn must automatically end after drawing 1 card');

// Return to lobby keeps players & roomCode, disables Extra Salt
assert.ok(returnToLobby(r6, false).ok);
assert.equal(r6.status, 'LOBBY');
assert.equal(r6.extraSalt, false);
assert.equal(r6.players.length, 2);
assert.equal(r6.players[0].hand.length, 0);

// Extra Pepper (12 Event Cards) tests
assert.equal(EXTRA_PEPPER_EVENTS.length, EXPECTED_EXTRA_PEPPER_SIZE);
assert.equal(new Set(EXTRA_PEPPER_EVENTS.map((e) => e.id)).size, 12);

// Scoring modifiers: Dance of Shells, Kraken, Tornado
assert.equal(calculateScore(shells.slice(0, 3), [], { danceOfShells: true }).shells, 6);
assert.equal(calculateScore(octos.slice(0, 4), [], { kraken: true }).octopuses, 4);
assert.equal(
  calculateScore([mermaids[0], mermaids[1], darkBlues[0], darkBlues[1]], [], { tornado: true })
    .mermaids,
  0
);

const r7 = createRoom('PEPP', 'http://localhost:5173', 'host-7');
const ep1 = joinOrReconnectPlayer(r7, { playerName: 'Pepper1', socketId: 'ep1' });
const ep2 = joinOrReconnectPlayer(r7, { playerName: 'Pepper2', socketId: 'ep2' });
assert.ok(ep1.ok && ep2.ok);
assert.ok(setRoomOptions(r7, { extraSalt: true, extraPepper: true }).ok);
assert.ok(startGame(r7).ok);
assert.equal(r7.extraPepper, true);
assert.ok(r7.activeRoundEvent, 'Active round event must be drawn on Round 1');
assert.equal(r7.eventDeck.length, 11);

// Hermit Crab: crab pair takes top card from EACH discard pile
r7.activeRoundEvent = getEventById('hermit_crab');
r7.discardA = [findCard(esDeck, 'shell', 0)];
r7.discardB = [findCard(esDeck, 'octopus', 0)];
r7.players[0].hand = [findCard(esDeck, 'crab', 0), findCard(esDeck, 'crab', 1)];
r7.turnPhase = 'PLAY';
assert.ok(playDuo(r7, ep1.player.id, [findCard(esDeck, 'crab', 0).id, findCard(esDeck, 'crab', 1).id]).ok);
assert.equal(r7.players[0].hand.length, 2);
assert.equal(r7.discardA.length, 0);
assert.equal(r7.discardB.length, 0);

// Sunfish: fish pair draws 2 cards from deck
r7.activeRoundEvent = getEventById('sunfish');
r7.players[0].hand = [findCard(esDeck, 'fish', 0), findCard(esDeck, 'fish', 1)];
const preFishDeck = r7.deck.length;
assert.ok(playDuo(r7, ep1.player.id, [findCard(esDeck, 'fish', 0).id, findCard(esDeck, 'fish', 1).id]).ok);
assert.equal(r7.deck.length, preFishDeck - 2);
assert.equal(r7.players[0].hand.length, 2);

// Coral Reef shield blocks steals
r7.activeRoundEvent = getEventById('coral_reef');
r7.players[0].hand = [findCard(esDeck, 'shell', 0)];
assert.ok(activateCoralReef(r7, ep1.player.id, findCard(esDeck, 'shell', 0).id).ok);
assert.ok(r7.players[0].coralShieldCard);
assert.equal(r7.players[0].hand.length, 0);

// Treasure Chest (10 pts) & Diodon Fish (forbids STOP)
r7.activeRoundEvent = getEventById('treasure_chest');
r7.players[0].hand = [findCard(esDeck, 'sailor', 0), findCard(esDeck, 'sailor', 1)]; // 5 + 2 duos = 7 pts
assert.equal(endTurn(r7, ep1.player.id, 'STOP').ok, false, 'Treasure Chest requires 10 pts');
r7.activeRoundEvent = getEventById('diodon_fish');
r7.players[0].hand = [findCard(esDeck, 'sailor', 0), findCard(esDeck, 'sailor', 1), ...octos.slice(0, 3)]; // 5+6+2 = 13
assert.equal(endTurn(r7, ep1.player.id, 'STOP').ok, false, 'Diodon Fish forbids STOP');

// Water Rodeo: Swimmer+Swimmer swap & Shark+Shark steal played duo
r7.activeRoundEvent = getEventById('water_rodeo');
r7.players[0].coralShieldCard = null;
r7.players[1].coralShieldCard = null;
r7.players[0].hand = [findCard(esDeck, 'swimmer', 0), findCard(esDeck, 'swimmer', 1), findCard(esDeck, 'penguin', 0)];
r7.players[1].hand = [findCard(esDeck, 'shell', 1), findCard(esDeck, 'shell', 2)];
r7.players[1].playedDuos = [{ id: 'opp-duo', kind: 'boat', cards: [boats[0], boats[1]], points: 1 }];
r7.turnPhase = 'PLAY';
assert.ok(playDuo(r7, ep1.player.id, [findCard(esDeck, 'swimmer', 0).id, findCard(esDeck, 'swimmer', 1).id]).ok);
assert.equal(r7.turnPhase, 'RODEO_SWIMMER_SWAP');
const swapSlots = getPrivatePlayerState(r7, ep1.player.id)!.pendingStealCardSlots!;
assert.ok(resolveWaterRodeoSwimmer(r7, ep1.player.id, findCard(esDeck, 'penguin', 0).id, swapSlots[0].token).ok);
assert.equal(r7.players[1].hand.some((c) => c.type === 'penguin'), true);

r7.players[0].hand.push(findCard(esDeck, 'shark', 0), findCard(esDeck, 'shark', 1));
assert.ok(playDuo(r7, ep1.player.id, [findCard(esDeck, 'shark', 0).id, findCard(esDeck, 'shark', 1).id]).ok);
assert.equal(r7.turnPhase, 'RODEO_SHARK_STEAL');
assert.ok(resolveWaterRodeoShark(r7, ep1.player.id, ep2.player.id, 'opp-duo').ok);
assert.equal(r7.players[1].playedDuos.length, 0);
assert.equal(r7.players[0].playedDuos.some((d) => d.id === 'opp-duo'), true);

// Angelfish: matching top discard colors triggers ANGELFISH_PICK on PASS
r7.activeRoundEvent = getEventById('angelfish');
r7.extraTurnPending = false;
r7.discardA = [findCard(esDeck, 'shell', 0)]; // Dark Blue
r7.discardB = [findCard(esDeck, 'boat', 0)];  // Dark Blue
assert.ok(endTurn(r7, ep1.player.id, 'PASS').ok);
assert.equal(r7.turnPhase, 'ANGELFISH_PICK');
assert.ok(resolveAngelfish(r7, ep1.player.id, 'B').ok);
assert.equal(r7.currentTurnIndex, 1);

// Dance of the Mermaids: 3 mermaids win instantly!
r7.activeRoundEvent = getEventById('dance_of_mermaids');
r7.players[1].hand = [mermaids[0], mermaids[1]];
r7.discardA = [mermaids[2]];
assert.ok(drawFromDiscard(r7, ep2.player.id, 'A').ok);
assert.equal(r7.status, 'GAME_END');
assert.deepEqual(r7.winnerIds, [ep2.player.id]);

// AI Player lobby seats (2 humans + 2 AI, remove/re-add updates targetScore) & full game simulation
const r8 = createRoom('BOTS', 'http://localhost:5173', 'host-8');
const h1 = joinOrReconnectPlayer(r8, { playerName: 'Alice', socketId: 'h1s' });
const h2 = joinOrReconnectPlayer(r8, { playerName: 'Bob', socketId: 'h2s' });
assert.ok(h1.ok && h2.ok);
assert.equal(r8.targetScore, 40);
const b1 = addBotPlayer(r8);
assert.ok(b1.ok);
assert.equal(r8.targetScore, 35); // 2 humans + 1 AI = 3P
const b2 = addBotPlayer(r8);
assert.ok(b2.ok);
assert.equal(r8.targetScore, 30); // 2 humans + 2 AI = 4P
assert.equal(addBotPlayer(r8).ok, false, 'Cannot exceed 4 players');
assert.ok(removeBotPlayer(r8, b2.player.id).ok);
assert.equal(r8.targetScore, 35);

// Full automated AI simulation (4 AI bots with Extra Salt + Extra Pepper!)
const rSim = createRoom('ASIM', 'http://localhost:5173', 'host-sim');
for (let i = 0; i < 4; i++) assert.ok(addBotPlayer(rSim).ok);
assert.ok(setRoomOptions(rSim, { extraSalt: true, extraPepper: true }).ok);
assert.ok(startGame(rSim).ok);
let steps = 0;
let roundsCompleted = 0;
while (rSim.status !== 'GAME_END' && steps < 1500) {
  if (rSim.status === 'ROUND_END') {
    roundsCompleted++;
    assert.ok(startNextRound(rSim).ok);
    continue;
  }
  const res = runSingleAiStep(rSim);
  assert.ok(res && res.ok, `AI step failed at step ${steps} phase=${rSim.turnPhase}: ${res?.error}`);
  steps++;
}
assert.equal(rSim.status, 'GAME_END', `Expected AI simulation to finish within 1500 steps (stuck at ${rSim.status}, phase=${rSim.turnPhase})`);
assert.ok(roundsCompleted >= 0 && rSim.winnerIds.length >= 1);

console.log(`✅ All base, Extra Salt, Extra Pepper, and AI simulation tests passed (${steps} AI steps, ${rSim.roundNumber} rounds)!`);
