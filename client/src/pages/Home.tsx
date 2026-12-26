import { FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Monitor, Smartphone, ArrowRight, BookOpen, ChevronDown, Sparkles } from 'lucide-react';
import { motion } from 'framer-motion';
import { Card } from '../components/Card';
import { Card as CardType } from '../types';

const SHOWCASE_CARDS: CardType[] = [
  { id: 's1', type: 'crab', category: 'duo', color: 'Dark Blue', hex: '#1E3A8A', label: 'Crab' },
  { id: 's2', type: 'mermaid', category: 'mermaid', color: 'White', hex: '#F8FAFC', label: 'Mermaid' },
  { id: 's3', type: 'boat', category: 'duo', color: 'Yellow', hex: '#FACC15', label: 'Boat' },
  { id: 's4', type: 'octopus', category: 'collector', color: 'Purple', hex: '#A855F7', label: 'Octopus' },
  { id: 's5', type: 'shark', category: 'duo', color: 'Light Green', hex: '#4ADE80', label: 'Shark' },
];

export function Home() {
  const navigate = useNavigate();
  const [roomCode, setRoomCode] = useState('');
  const [showRules, setShowRules] = useState(false);

  const handleJoinSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = roomCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (clean.length < 4) return;
    navigate(`/play/${clean}`);
  };

  return (
    <main className="min-h-[100dvh] ocean-felt flex flex-col items-center justify-center px-4 py-8 sm:py-12">
      <div className="w-full max-w-5xl">
        {/* Hero Origami Title */}
        <header className="text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-sky-300/30 bg-sky-400/15 px-4 py-1.5 text-xs font-bold uppercase tracking-[0.2em] text-sky-200">
            2–4 Players • Local Multiplayer
          </div>
          <h1 className="mt-4 font-display text-5xl sm:text-7xl font-bold tracking-tight text-white drop-shadow-[0_6px_18px_rgba(0,0,0,0.35)]">
            Sea Salt <span className="text-amber-300">&amp;</span>{' '}
            <span className="text-sky-300">Paper</span>
          </h1>
          <p className="mx-auto mt-3 max-w-xl text-base sm:text-lg text-sky-100/85">
            Host the ocean board on your TV or laptop, then join on your phone for a private origami hand.
          </p>
        </header>

        {/* Decorative Fanned Origami Cards */}
        <div
          aria-hidden="true"
          className="mt-7 mb-8 flex items-center justify-center -space-x-6 sm:-space-x-4"
        >
          {SHOWCASE_CARDS.map((card, i) => {
            const rot = (i - 2) * 9;
            const y = Math.abs(i - 2) * 8;
            return (
              <motion.div
                key={card.id}
                initial={{ opacity: 0, y: 24, rotate: 0 }}
                animate={{ opacity: 1, y, rotate: rot }}
                transition={{ delay: i * 0.06, type: 'spring', stiffness: 220, damping: 20 }}
                className="animate-float-slow"
                style={{ animationDelay: `${i * 0.4}s` }}
              >
                <Card card={card} size="sm" className="sm:w-[104px] sm:h-[150px]" />
              </motion.div>
            );
          })}
        </div>

        {/* Action Cards */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {/* Instant Solo Play CTA */}
          <article className="flex flex-col justify-between rounded-3xl border border-emerald-300/35 bg-emerald-500/15 p-6 backdrop-blur-md shadow-paper">
            <div>
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-400/25 text-emerald-200">
                <Sparkles className="h-6 w-6" />
              </div>
              <h2 className="mt-4 font-display text-2xl font-bold text-white">Play Right Here</h2>
              <p className="mt-1.5 text-sm text-sky-100/80">
                Instant game against 1–3 smart tablemates on this device — works offline with Extra Salt &amp; Extra Pepper.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/solo')}
              className="mt-6 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-400 to-teal-300 px-6 py-3 font-display text-lg font-bold text-slate-950 shadow-lg transition hover:brightness-110 active:scale-[0.98]"
            >
              Play vs Tablemates
              <ArrowRight className="h-5 w-5" />
            </button>
          </article>

          {/* Host CTA */}
          <article className="flex flex-col justify-between rounded-3xl border border-white/20 bg-white/10 p-6 backdrop-blur-md shadow-paper">
            <div>
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-400/25 text-sky-200">
                <Monitor className="h-6 w-6" />
              </div>
              <h2 className="mt-4 font-display text-2xl font-bold text-white">Host a Game</h2>
              <p className="mt-1.5 text-sm text-sky-100/80">
                Open the shared table board on a laptop or TV. Phones scan the QR code to connect directly over WebRTC.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/host')}
              className="mt-6 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-sky-400 to-cyan-300 px-6 py-3 font-display text-lg font-bold text-slate-950 shadow-lg transition hover:brightness-110 active:scale-[0.98]"
            >
              Start Host Table
              <ArrowRight className="h-5 w-5" />
            </button>
          </article>

          {/* Join CTA */}
          <article className="flex flex-col justify-between rounded-3xl border border-white/20 bg-white/10 p-6 backdrop-blur-md shadow-paper">
            <div>
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-400/25 text-amber-200">
                <Smartphone className="h-6 w-6" />
              </div>
              <h2 className="mt-4 font-display text-2xl font-bold text-white">Join with Code</h2>
              <p className="mt-1.5 text-sm text-sky-100/80">
                Enter the 4-character room code shown on the host screen to pull up your phone controller.
              </p>
            </div>

            <form onSubmit={handleJoinSubmit} className="mt-6 flex flex-col gap-2.5">
              <label htmlFor="join-code-input" className="sr-only">
                4-character room code
              </label>
              <input
                id="join-code-input"
                type="text"
                inputMode="text"
                autoCapitalize="characters"
                autoComplete="off"
                maxLength={4}
                placeholder="ABCD"
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                className="min-h-[52px] w-full rounded-2xl border border-white/25 bg-slate-950/45 px-4 text-center font-display text-2xl font-bold uppercase tracking-[0.25em] text-amber-300 placeholder:text-slate-400/60 focus:border-amber-300 focus:outline-none focus:ring-2 focus:ring-amber-300/40"
              />
              <button
                type="submit"
                disabled={roomCode.trim().length < 4}
                className="min-h-[52px] w-full rounded-2xl bg-gradient-to-r from-amber-400 to-orange-400 px-6 py-3 font-display text-lg font-bold text-slate-950 shadow-lg transition hover:brightness-110 active:scale-[0.98] disabled:opacity-45 disabled:cursor-not-allowed"
              >
                Join
              </button>
            </form>
          </article>
        </div>

        {/* Collapsible Quick Rules */}
        <section className="mt-6 rounded-2xl border border-white/15 bg-slate-950/35 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowRules((s) => !s)}
            aria-expanded={showRules}
            className="flex w-full min-h-[48px] items-center justify-between px-5 py-3 text-left text-sm font-bold text-sky-100 hover:bg-white/5"
          >
            <span className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-amber-300" />
              Quick Rules &amp; Scoring Reference
            </span>
            <ChevronDown
              className={`h-4 w-4 transition-transform ${showRules ? 'rotate-180' : ''}`}
            />
          </button>
          {showRules && (
            <div className="border-t border-white/10 px-5 py-4 text-xs sm:text-sm text-sky-100/85 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <h3 className="font-bold text-amber-300">Each Turn</h3>
                <ul className="mt-1.5 space-y-1 list-disc list-inside">
                  <li>Draw 2 from deck (keep 1, discard 1) <em>or</em> take top card of Discard A or B.</li>
                  <li>Optionally play any valid duo pairs for effects +1 pt each.</li>
                  <li>At <strong>7+ points</strong>, call <strong>STOP</strong> or <strong>LAST CHANCE</strong>.</li>
                </ul>
              </div>
              <div>
                <h3 className="font-bold text-sky-300">Duo Pairs (1 pt each)</h3>
                <ul className="mt-1.5 space-y-1 list-disc list-inside">
                  <li><strong>Crab + Crab:</strong> Peek a discard pile &amp; take 1 card.</li>
                  <li><strong>Boat + Boat:</strong> Take an extra turn.</li>
                  <li><strong>Fish + Fish:</strong> Draw top card of deck.</li>
                  <li><strong>Shark + Swimmer:</strong> Steal 1 random card.</li>
                </ul>
              </div>
              <div>
                <h3 className="font-bold text-emerald-300">Win Targets &amp; Mermaids</h3>
                <ul className="mt-1.5 space-y-1 list-disc list-inside">
                  <li>2P: <strong>40 pts</strong> • 3P: <strong>35 pts</strong> • 4P: <strong>30 pts</strong></li>
                  <li>Each Mermaid scores your 1st, 2nd, 3rd most frequent color (white counts!).</li>
                  <li><strong>4 Mermaids = Instant Game Win!</strong></li>
                </ul>
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
