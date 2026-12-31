import { useEffect, useRef, useState } from 'react';
import { Flame, RotateCcw, Sparkles, Timer, Users, X, Zap } from 'lucide-react';
import {
  BLITZ_OPTIONS,
  getExpectedDeckSize,
  SPICY_MODIFIERS,
  SUDDEN_DEATH_OPTIONS,
} from '../modifiers';
import { DEFAULT_GAME_MODIFIERS, GameModifiers } from '../types';

interface NewGameModalProps {
  open: boolean;
  onClose: () => void;
  currentExtraSalt: boolean;
  currentExtraPepper: boolean;
  currentModifiers: GameModifiers;
  playerCount: number;
  error?: string | null;
  onStartNewGame: (opts: {
    extraSalt: boolean;
    extraPepper: boolean;
    modifiers: GameModifiers;
    returnToLobby: boolean;
  }) => void;
}

export function NewGameModal({
  open,
  onClose,
  currentExtraSalt,
  currentExtraPepper,
  currentModifiers,
  playerCount,
  error,
  onStartNewGame,
}: NewGameModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [extraSalt, setExtraSalt] = useState(currentExtraSalt);
  const [extraPepper, setExtraPepper] = useState(currentExtraPepper);
  const [modifiers, setModifiers] = useState<GameModifiers>({
    ...DEFAULT_GAME_MODIFIERS,
    ...currentModifiers,
  });

  useEffect(() => {
    setExtraSalt(currentExtraSalt);
    setExtraPepper(currentExtraPepper);
    setModifiers({ ...DEFAULT_GAME_MODIFIERS, ...currentModifiers });
  }, [currentExtraSalt, currentExtraPepper, currentModifiers, open]);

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
      className="w-[min(94vw,36rem)]"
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
          Choose expansions &amp; spicy modifiers ({getExpectedDeckSize(extraSalt, modifiers)}-card deck) and restart or return to the lobby.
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
                  role="switch"
                  checked={extraPepper}
                  onChange={(e) => setExtraPepper(e.target.checked)}
                  className="peer sr-only"
                />
                <span className="h-7 w-12 rounded-full bg-slate-700 transition-colors peer-checked:bg-rose-500 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-sky-300" />
                <span className="pointer-events-none absolute left-1 top-2 h-5 w-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" />
              </span>
            </label>
          </div>

          {/* Spicy Modifiers */}
          <div className="rounded-2xl border border-amber-300/25 bg-slate-950/45 p-3.5">
            <div className="mb-2.5 flex items-center gap-1.5 font-display text-sm font-bold uppercase tracking-wider text-amber-200">
              <Zap className="h-4 w-4" />
              Spicy Modifiers
            </div>
            <div className="grid grid-cols-1 gap-2">
              {SPICY_MODIFIERS.map((mod) => (
                <label
                  key={mod.key}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 cursor-pointer hover:bg-white/10"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-sm font-bold text-white flex-wrap">
                      <span aria-hidden="true">{mod.emoji}</span>
                      <span>{mod.label}</span>
                      <span className={`rounded px-1.5 py-0.5 text-[9px] font-black uppercase ring-1 ${mod.pillClass}`}>
                        {mod.badge}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-sky-200/75">{mod.description}</p>
                  </div>
                  <span className="relative inline-flex shrink-0 items-center">
                    <input
                      type="checkbox"
                      role="switch"
                      checked={modifiers[mod.key]}
                      onChange={(e) =>
                        setModifiers((prev) => ({ ...prev, [mod.key]: e.target.checked }))
                      }
                      className="peer sr-only"
                    />
                    <span
                      className={`h-6 w-11 rounded-full bg-slate-700 transition-colors peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-sky-300 ${
                        modifiers[mod.key] ? mod.activeTrackClass : ''
                      }`}
                    />
                    <span className="pointer-events-none absolute left-1 top-1 h-4 w-4 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" />
                  </span>
                </label>
              ))}
            </div>

            {/* Blitz Turn Timer & Sudden Death selectors */}
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5 border-t border-white/10 pt-3">
              <div className="rounded-xl border border-white/10 bg-white/5 p-2.5">
                <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-amber-200">
                  <Timer className="h-3.5 w-3.5" />
                  Blitz Shot Clock
                </div>
                <div className="flex gap-1">
                  {BLITZ_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() =>
                        setModifiers((prev) => ({ ...prev, blitzSeconds: opt.value }))
                      }
                      className={`flex-1 rounded-lg px-2 py-1.5 text-xs font-bold transition ${
                        modifiers.blitzSeconds === opt.value
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-slate-900/60 text-sky-100 hover:bg-white/10'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-white/5 p-2.5">
                <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-rose-200">
                  <Flame className="h-3.5 w-3.5" />
                  Sudden Death OT
                </div>
                <div className="flex gap-1">
                  {SUDDEN_DEATH_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() =>
                        setModifiers((prev) => ({ ...prev, suddenDeathMode: opt.value }))
                      }
                      className={`flex-1 rounded-lg px-1.5 py-1.5 text-xs font-bold transition ${
                        modifiers.suddenDeathMode === opt.value
                          ? 'bg-rose-500 text-white'
                          : 'bg-slate-900/60 text-sky-100 hover:bg-white/10'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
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
            onClick={() => onStartNewGame({ extraSalt, extraPepper, modifiers, returnToLobby: false })}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-400 px-5 py-3 font-display text-lg font-bold text-slate-950 shadow-lg transition hover:brightness-110 active:scale-[0.98] disabled:opacity-40"
          >
            <RotateCcw className="h-5 w-5" />
            Restart Round 1 ({playerCount} Players)
          </button>

          <button
            type="button"
            onClick={() => onStartNewGame({ extraSalt, extraPepper, modifiers, returnToLobby: true })}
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
