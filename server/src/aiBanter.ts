import crypto from 'node:crypto';
import { BanterMessage } from './types.js';

export type BanterEvent =
  | 'join'
  | 'draw_deck'
  | 'draw_discard'
  | 'keep_card'
  | 'crab'
  | 'boat'
  | 'fish'
  | 'shark_play'
  | 'steal_done'
  | 'got_stolen'
  | 'jellyfish_play'
  | 'jellyfish_stung'
  | 'lobster'
  | 'starfish_trio'
  | 'coral_shield'
  | 'rodeo_swap'
  | 'rodeo_duo_steal'
  | 'angelfish'
  | 'stop'
  | 'last_chance'
  | 'react_last_chance'
  | 'round_win'
  | 'round_lose'
  | 'last_chance_fail'
  | 'mermaid_win';

export interface PersonaProfile {
  name: string;
  emoji: string;
  color: string;
  style: 'cheeky' | 'chill' | 'hype' | 'witty';
}

export const BOT_PERSONAS: PersonaProfile[] = [
  { name: 'Maya', emoji: '🦊', color: '#EA580C', style: 'cheeky' },
  { name: 'Sam', emoji: '🐢', color: '#0EA5E9', style: 'chill' },
  { name: 'Leo', emoji: '🐻', color: '#D97706', style: 'hype' },
  { name: 'Zoe', emoji: '🐱', color: '#EC4899', style: 'witty' },
  { name: 'Ben', emoji: '🐼', color: '#10B981', style: 'chill' },
  { name: 'Tara', emoji: '🦉', color: '#6366F1', style: 'witty' },
];

const LINES: Record<BanterEvent, { lines: string[]; chance: number }> = {
  join: {
    chance: 1.0,
    lines: [
      'Hey! Deal me in 👋',
      'Ooh are we playing? I\'m ready!',
      'Let\'s gooo, I\'m feeling lucky',
      'Save me a seat!',
    ],
  },
  draw_deck: {
    chance: 0.25,
    lines: [
      'Hmm, let\'s see what\'s in the deck...',
      'Going blind here 🤞',
      'Come on, give me something good...',
      'Rolling the dice on the deck',
    ],
  },
  draw_discard: {
    chance: 0.55,
    lines: [
      'Ooh, I\'ll take that!',
      'Don\'t mind if I grab this 👀',
      'Wait, you left that on top?!',
      'Thanks, I actually needed that one',
      'Snagging that real quick',
    ],
  },
  keep_card: {
    chance: 0.22,
    lines: [
      'Okay yeah, definitely keeping this one',
      'Oof tough choice...',
      'You guys can have the other one',
      'Hmm, I think that helps me',
    ],
  },
  crab: {
    chance: 0.85,
    lines: [
      'Let me peek through the pile real quick...',
      'Crab time! What\'d you guys throw away?',
      'Ooh let me dig around in here',
      'There\'s gotta be something good in this pile',
    ],
  },
  boat: {
    chance: 0.85,
    lines: [
      'Ooh, another turn! Nice!',
      'Boat pair! Back to me already 😎',
      'Wait it\'s still my turn, love that',
      'Keeping the momentum going!',
    ],
  },
  fish: {
    chance: 0.65,
    lines: [
      'Little fish bonus card, yum',
      'Free card! Yes please',
      'Let\'s see what the fish bring me',
      'Ooh I\'ll take an extra draw',
    ],
  },
  shark_play: {
    chance: 1.0,
    lines: [
      'Uh oh... shark incoming 😈',
      'Dun dun... dun dun... 👀',
      'Okay who\'s got the good cards?',
      'Sorry in advance! Time to steal one',
      'Ooh I\'ve been waiting to play this pair',
    ],
  },
  steal_done: {
    chance: 0.95,
    lines: [
      'Yoink! Thanks for that 😜',
      'No peeking, just vibes — oh nice!',
      'Ooh I like this one!',
      'Nothing personal, blame the shark!',
      'Hehe, appreciate the donation',
    ],
  },
  got_stolen: {
    chance: 0.95,
    lines: [
      'HEY! Give that back 😭',
      'Seriously?! Out of ALL my cards?!',
      'Rude!! I was literally saving that!',
      'Oh it is SO on now',
      'Nooo my heart just sank',
      'Okay wow, I see how it is 😂',
    ],
  },
  jellyfish_play: {
    chance: 1.0,
    lines: [
      'Bzzt! Enjoy one card next turn 😜',
      'Sorry not sorry, jellyfish time!',
      'Just slowing everyone down a little...',
      'Watch out for the tentacles!',
    ],
  },
  jellyfish_stung: {
    chance: 0.95,
    lines: [
      'Ugh, stung again... 🙄',
      'Welp, guess I\'m just chilling this turn',
      'Ouch! Just one card, okay okay',
      'Whoever played that jellyfish owes me',
    ],
  },
  lobster: {
    chance: 0.85,
    lines: [
      'Ooh, top five cards! Fancy',
      'Lobster time — let me browse the menu',
      'Shh let me read all five real quick',
      'Hope there\'s a mermaid hiding in here...',
    ],
  },
  starfish_trio: {
    chance: 0.9,
    lines: [
      'Easy +3 points, I\'ll take it!',
      'Skipping the effect for pure points ✨',
      'Starfish trio! Feels good',
      'Ooh shiny three points right there',
    ],
  },
  coral_shield: {
    chance: 0.9,
    lines: [
      'Hands off! My cards are safe now',
      'Putting up a little shield just in case',
      'No sharks allowed over here 🛡️',
      'Better safe than sorry!',
    ],
  },
  rodeo_swap: {
    chance: 0.95,
    lines: [
      'Wanna trade? You don\'t get a choice 😉',
      'Swapping time! Crossing my fingers',
      'Here, you take this one instead',
    ],
  },
  rodeo_duo_steal: {
    chance: 1.0,
    lines: [
      'Whoa, nice played pair... mine now!',
      'I\'m borrowing those points forever 😈',
      'Rodeo sharks hit hard!',
    ],
  },
  angelfish: {
    chance: 0.85,
    lines: [
      'Ooh matching colors! Free pickup',
      'Angelfish luck! I\'ll grab that',
    ],
  },
  stop: {
    chance: 1.0,
    lines: [
      'Alright, I\'m calling STOP!',
      'Let\'s see what everyone\'s holding!',
      'Okay yeah, happy with my hand — STOP!',
      'Playing it safe here, STOP!',
    ],
  },
  last_chance: {
    chance: 1.0,
    lines: [
      'Ooh I\'m feeling brave... LAST CHANCE!',
      'Go big or go home! Last chance, everyone!',
      'Y\'all got ONE turn to beat me 😏',
      'Risky move... LAST CHANCE!',
    ],
  },
  react_last_chance: {
    chance: 0.85,
    lines: [
      'Wait already?! Okay hold on!',
      'Bold move! Let\'s see if I can beat it',
      'Ooh the pressure is on now 😬',
      'Wait I need like one more card!',
    ],
  },
  round_win: {
    chance: 0.95,
    lines: [
      'WOO! That went way better than expected!',
      'Haha yes!! Good round y\'all',
      'I\'ll take those points, thank you very much',
      'Let\'s gooo! That color bonus hit nice',
    ],
  },
  round_lose: {
    chance: 0.65,
    lines: [
      'Oof, nice hand!',
      'Man I was SO close',
      'Next round is mine, just wait',
      'Haha well played!',
    ],
  },
  last_chance_fail: {
    chance: 1.0,
    lines: [
      'Oof... shouldn\'t have risked that 😅',
      'NOOO you actually beat me?!',
      'Well that backfired spectacularly',
      'Haha worth a try! Fair play',
    ],
  },
  mermaid_win: {
    chance: 1.0,
    lines: [
      'WAIT I GOT THE MERMAIDS?! OH MY GOD 🎉',
      'Mermaid sweep!! GG everyone!',
      'No way that actually worked!!',
    ],
  },
};

const lastLineByPlayer = new Map<string, string>();

export function maybeCreateBanter(
  player: { id: string; name: string; avatar: string; avatarColor: string; isBot: boolean },
  event: BanterEvent,
  force = false
): BanterMessage | null {
  if (!player.isBot) return null;
  const spec = LINES[event];
  if (!spec) return null;
  if (!force && Math.random() > spec.chance) return null;

  const prev = lastLineByPlayer.get(player.id);
  const candidates =
    spec.lines.length > 1 ? spec.lines.filter((l) => l !== prev) : spec.lines;
  const text = candidates[Math.floor(Math.random() * candidates.length)];
  lastLineByPlayer.set(player.id, text);

  return {
    id: crypto.randomUUID(),
    playerId: player.id,
    name: player.name,
    avatar: player.avatar,
    avatarColor: player.avatarColor,
    text,
    timestamp: Date.now(),
  };
}
