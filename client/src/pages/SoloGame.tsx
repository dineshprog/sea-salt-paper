import { FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import { Flame, Home as HomeIcon, Play, Sparkles, Users } from 'lucide-react';
import { socket } from '../socket';
import { NewGameModal } from '../components/NewGameModal';
import { PlayerHand } from './PlayerHand';

export function SoloGame() {
  const [playerName, setPlayerName] = useState(() => {
    try {
      return localStorage.getItem('ssp_solo_name') ?? '';
    } catch {
      return '';
    }
  });
  const [botCount, setBotCount] = useState(2);
  const [extraSalt, setExtraSalt] = useState(false);
  const [extraPepper, setExtraPepper] = useState(false);
  const [started, setStarted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newGameOpen, setNewGameOpen] = useState(false);

  const launchGame = (opts: { extraSalt: boolean; extraPepper: boolean; bots?: number }) => {
    const clean = playerName.trim() || 'You';
    try {
      localStorage.setItem('ssp_solo_name', clean);
    } catch {
      // ignore storage errors
    }
    const res = socket.startSoloGame({
      playerName: clean,
      botCount: opts.bots ?? botCount,
      extraSalt: opts.extraSalt,
      extraPepper: opts.extraPepper,
    });
    if (!res.ok) {
      setError(res.error ?? 'Could not start game.');
      return;
    }
    setExtraSalt(opts.extraSalt);
    setExtraPepper(opts.extraPepper);
    setError(null);
    setNewGameOpen(false);
    setStarted(true);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    launchGame({ extraSalt, extraPepper });
  };

  if (started) {
    return (
      <>
        <PlayerHand
          soloMode={true}
          onSoloNextRound={() => socket.emit('host:nextRound')}
          onSoloOpenNewGame={() => setNewGameOpen(true)}
          onSoloExit={() => {
            socket.teardown();
            setStarted(false);
          }}
        />
        <NewGameModal
          open={newGameOpen}
          onClose={() => setNewGameOpen(false)}
          currentExtraSalt={extraSalt}
          currentExtraPepper={extraPepper}
          playerCount={botCount + 1}
          error={error}
          onStartNewGame={({ extraSalt: es, extraPepper: ep, returnToLobby }) => {
            if (returnToLobby) {
              socket.teardown();
              setNewGameOpen(false);
              setStarted(false);
              return;
            }
            launchGame({ extraSalt: es, extraPepper: ep });
          }}
        />
      </>
    );
  }

  return (
    <main className="min-h-[100dvh] ocean-felt flex flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-md rounded-3xl border border-white/20 bg-white/10 p-6 backdrop-blur-md shadow-paper">
        <div className="flex items-center justify-between gap-2">
          <span className="rounded-xl bg-emerald-400/20 px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-emerald-200">
            Instant Offline Mode
          </span>
          <Link
            to="/"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-white hover:bg-white/20"
            aria-label="Back to home"
          >
            <HomeIcon className="h-4 w-4" />
          </Link>
        </div>

        <h1 className="mt-4 font-display text-3xl font-bold text-white">Play vs Friends</h1>
        <p className="mt-1 text-sm text-sky-100/80">
          Jump straight into a game against Maya, Sam, or Leo right on this device — no second phone or server needed.
        </p>

        <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-4">
          <div>
            <label htmlFor="solo-name" className="text-xs font-bold uppercase tracking-wider text-sky-200">
              Your Name
            </label>
            <input
              id="solo-name"
              type="text"
              maxLength={18}
              placeholder="e.g. Rasika"
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              className="mt-1.5 min-h-[50px] w-full rounded-2xl border border-white/25 bg-slate-950/45 px-4 text-lg font-bold text-white placeholder:text-slate-400/70 focus:border-emerald-300 focus:outline-none focus:ring-2 focus:ring-emerald-300/40"
            />
          </div>

          <div>
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-200 mb-2">
              <Users className="h-3.5 w-3.5" />
              Table Size
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[
                { count: 1, label: '2P', sub: '1 opponent' },
                { count: 2, label: '3P', sub: '2 opponents' },
                { count: 3, label: '4P', sub: '3 opponents' },
              ].map((opt) => (
                <button
                  key={opt.count}
                  type="button"
                  onClick={() => setBotCount(opt.count)}
                  className={`min-h-[54px] rounded-2xl border px-2 py-2 text-center transition active:scale-95 ${
                    botCount === opt.count
                      ? 'border-emerald-300 bg-emerald-400/25 text-white ring-2 ring-emerald-300/60'
                      : 'border-white/15 bg-white/5 text-sky-100/80 hover:bg-white/10'
                  }`}
                >
                  <div className="font-display text-lg font-bold leading-none">{opt.label}</div>
                  <div className="mt-0.5 text-[10px] font-semibold opacity-80">{opt.sub}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="flex flex-col justify-between gap-2 rounded-2xl border border-white/15 bg-slate-950/35 p-3 cursor-pointer">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1 font-display text-sm font-bold text-white">
                  <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                  Extra Salt
                </span>
                <input
                  type="checkbox"
                  checked={extraSalt}
                  onChange={(e) => setExtraSalt(e.target.checked)}
                  className="h-4 w-4 accent-amber-400"
                />
              </div>
              <span className="text-[10px] text-sky-200/80">+8 cards (66 total)</span>
            </label>

            <label className="flex flex-col justify-between gap-2 rounded-2xl border border-white/15 bg-slate-950/35 p-3 cursor-pointer">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1 font-display text-sm font-bold text-white">
                  <Flame className="h-3.5 w-3.5 text-rose-400" />
                  Extra Pepper
                </span>
                <input
                  type="checkbox"
                  checked={extraPepper}
                  onChange={(e) => setExtraPepper(e.target.checked)}
                  className="h-4 w-4 accent-rose-500"
                />
              </div>
              <span className="text-[10px] text-sky-200/80">12 Event cards</span>
            </label>
          </div>

          {error && (
            <p className="rounded-xl border border-rose-400/40 bg-rose-500/20 px-3 py-2 text-xs text-rose-100">
              {error}
            </p>
          )}

          <button
            type="submit"
            className="mt-1 flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-400 via-teal-300 to-sky-400 px-6 py-3 font-display text-xl font-bold text-slate-950 shadow-xl transition hover:brightness-110 active:scale-[0.98]"
          >
            <Play className="h-5 w-5 fill-slate-950" />
            Start Game
          </button>
        </form>
      </div>
    </main>
  );
}
