import { useEffect, useRef, useState } from 'react';
import { Flame, RotateCcw, Sparkles, Users, X } from 'lucide-react';

interface NewGameModalProps {
  open: boolean;
  onClose: () => void;
  currentExtraSalt: boolean;
  currentExtraPepper: boolean;
  playerCount: number;
  error?: string | null;
  onStartNewGame: (opts: {
    extraSalt: boolean;
    extraPepper: boolean;
    returnToLobby: boolean;
  }) => void;
}

export function NewGameModal({
  open,
  onClose,
  currentExtraSalt,
  currentExtraPepper,
  playerCount,
  error,
  onStartNewGame,
}: NewGameModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [extraSalt, setExtraSalt] = useState(currentExtraSalt);
  const [extraPepper, setExtraPepper] = useState(currentExtraPepper);

  useEffect(() => {
    setExtraSalt(currentExtraSalt);
    setExtraPepper(currentExtraPepper);
  }, [currentExtraSalt, currentExtraPepper, open]);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="new-game-modal-title"
      onClose={() => onClose()}
      className="w-[min(92vw,31rem)]"
    >
      <div className="relative max-h-[90dvh] overflow-y-auto rounded-3xl border border-white/25 bg-[#0C2D4E] p-6 text-slate-50 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close new game dialog"
          className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
        >
          <X className="h-5 w-5" />
        </button>

        <h1 id="new-game-modal-title" className="font-display text-2xl sm:text-3xl font-bold text-white pr-10">
          New Game
        </h1>
        <p className="mt-1 text-sm text-sky-200/85">
          Choose expansions and restart with the current table or return to the lobby.
        </p>

        <div className="mt-4 flex flex-col gap-3">
          {/* Extra Salt Expansion Switch */}
          <div className="rounded-2xl border border-white/15 bg-slate-950/40 p-4">
            <label className="flex items-start justify-between gap-3 cursor-pointer">
              <div className="min-w-0">
                <div className="flex items-center gap-2 font-display text-lg font-bold text-white flex-wrap">
                  <Sparkles className="h-4 w-4 text-amber-300 shrink-0" />
                  Extra Salt
                  <span className="rounded-md bg-amber-400/20 px-1.5 py-0.5 font-sans text-[10px] font-black uppercase text-amber-200">
                    +8 Cards
                  </span>
                </div>
                <p className="mt-1 text-xs text-sky-200/80">
                  {extraSalt ? '66-card deck' : 'Base 58-card deck'} • Jellyfish, Lobster, Starfish, Seahorse &amp; Cast of Crabs.
                </p>
              </div>
              <span className="relative inline-flex shrink-0 items-center pt-1">
                <input
                  type="checkbox"
                  checked={extraSalt}
                  onChange={(e) => setExtraSalt(e.target.checked)}
                  className="peer sr-only"
                />
                <span className="h-7 w-12 rounded-full bg-slate-700 transition-colors peer-checked:bg-amber-400 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-sky-300" />
                <span className="pointer-events-none absolute left-1 top-2 h-5 w-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" />
              </span>
            </label>
          </div>

          {/* Extra Pepper Expansion Switch */}
          <div className="rounded-2xl border border-white/15 bg-slate-950/40 p-4">
            <label className="flex items-start justify-between gap-3 cursor-pointer">
              <div className="min-w-0">
                <div className="flex items-center gap-2 font-display text-lg font-bold text-white flex-wrap">
                  <Flame className="h-4 w-4 text-rose-400 shrink-0" />
                  Extra Pepper
                  <span className="rounded-md bg-rose-500/25 px-1.5 py-0.5 font-sans text-[10px] font-black uppercase text-rose-200">
                    12 Events
                  </span>
                </div>
                <p className="mt-1 text-xs text-sky-200/80">
                  Reveals a round-changing rule each round (Hermit Crab, Sunfish, Water Rodeo, Kraken, Diodon Fish &amp; more!).
                </p>
              </div>
              <span className="relative inline-flex shrink-0 items-center pt-1">
                <input
                  type="checkbox"
                  checked={extraPepper}
                  onChange={(e) => setExtraPepper(e.target.checked)}
                  className="peer sr-only"
                />
                <span className="h-7 w-12 rounded-full bg-slate-700 transition-colors peer-checked:bg-rose-500 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-sky-300" />
                <span className="pointer-events-none absolute left-1 top-2 h-5 w-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" />
              </span>
            </label>
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-rose-400/50 bg-rose-500/20 px-4 py-2 text-sm font-semibold text-rose-100">
            {error}
          </div>
        )}

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            disabled={playerCount < 2}
            onClick={() => onStartNewGame({ extraSalt, extraPepper, returnToLobby: false })}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-400 px-5 py-3 font-display text-lg font-bold text-slate-950 shadow-lg transition hover:brightness-110 active:scale-[0.98] disabled:opacity-40"
          >
            <RotateCcw className="h-5 w-5" />
            Restart Round 1 ({playerCount} Players)
          </button>

          <button
            type="button"
            onClick={() => onStartNewGame({ extraSalt, extraPepper, returnToLobby: true })}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-white/25 bg-white/10 px-5 py-2.5 font-display text-base font-bold text-white transition hover:bg-white/20 active:scale-[0.98]"
          >
            <Users className="h-4 w-4 text-sky-300" />
            Return to Lobby (Keep QR Code)
          </button>

          <button
            type="button"
            autoFocus
            onClick={onClose}
            className="min-h-[44px] w-full rounded-2xl text-sm font-bold text-sky-200/80 hover:bg-white/5 hover:text-white"
          >
            Cancel
          </button>
        </div>
      </div>
    </dialog>
  );
}
