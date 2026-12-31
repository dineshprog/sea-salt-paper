import { Link } from 'react-router-dom';
import { ArrowRight, Gem, Waves } from 'lucide-react';
import { motion } from 'framer-motion';

export function GameHub() {
  return (
    <main className="min-h-[100dvh] ocean-felt flex flex-col items-center justify-center px-5 py-10">
      <div className="w-full max-w-4xl">
        <header className="text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-1.5 text-xs font-bold uppercase tracking-[0.22em] text-sky-100">
            Online &amp; Local Board Game Arcade
          </div>
          <h1 className="mt-4 font-display text-5xl sm:text-6xl font-bold tracking-tight text-white drop-shadow-[0_6px_18px_rgba(0,0,0,0.4)]">
            Game <span className="text-amber-300">Night</span>
          </h1>
          <p className="mx-auto mt-3 max-w-xl text-base text-sky-100/85">
            Pick a game below to play with friends locally or online.
          </p>
        </header>

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2">
          {/* Sea Salt & Paper */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
          >
            <Link
              to="/sea-salt-paper"
              className="group flex h-full flex-col justify-between rounded-3xl border border-sky-300/35 bg-gradient-to-br from-sky-900/65 to-cyan-950/75 p-7 backdrop-blur-md shadow-paper transition hover:-translate-y-1 hover:border-sky-300/70"
            >
              <div>
                <div className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-400/25 text-sky-200 ring-1 ring-sky-300/40">
                  <Waves className="h-7 w-7" />
                </div>
                <div className="mt-4 text-[11px] font-black uppercase tracking-[0.2em] text-sky-300">
                  2–4 Players • Extra Salt &amp; Pepper
                </div>
                <h2 className="mt-1.5 font-display text-3xl font-bold text-white">
                  Sea Salt <span className="text-amber-300">&amp;</span> Paper
                </h2>
                <p className="mt-2 text-sm text-sky-100/80">
                  Collect origami sea sets, trigger duo combos, steal cards, and decide when to call STOP or LAST CHANCE.
                </p>
              </div>
              <div className="mt-7 inline-flex items-center gap-2 font-display text-lg font-bold text-sky-200 group-hover:text-white">
                Play Sea Salt &amp; Paper
                <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
              </div>
            </Link>
          </motion.div>

          {/* Splendor */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.08 }}
          >
            <a
              href="/splendor/"
              className="group flex h-full flex-col justify-between rounded-3xl border border-amber-300/40 bg-gradient-to-br from-[#231942]/80 to-[#140E1F]/90 p-7 backdrop-blur-md shadow-paper transition hover:-translate-y-1 hover:border-amber-300/80"
            >
              <div>
                <div className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-400/20 text-amber-200 ring-1 ring-amber-300/45">
                  <Gem className="h-7 w-7" />
                </div>
                <div className="mt-4 text-[11px] font-black uppercase tracking-[0.2em] text-amber-300">
                  2–4 Players • 7 Modes + Arcane Powers
                </div>
                <h2 className="mt-1.5 font-display text-3xl font-bold text-white">
                  Splendor
                </h2>
                <p className="mt-2 text-sm text-amber-50/80">
                  Full unified 3D Renaissance board on every player&apos;s screen — join online across computers with a room code or invite link, or play Solo / Pass &amp; Play.
                </p>
              </div>
              <div className="mt-7 inline-flex items-center gap-2 font-display text-lg font-bold text-amber-300 group-hover:text-amber-100">
                Play Splendor
                <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
              </div>
            </a>
          </motion.div>
        </div>
      </div>
    </main>
  );
}
