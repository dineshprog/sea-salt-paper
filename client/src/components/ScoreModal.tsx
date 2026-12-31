import { useEffect, useRef } from 'react';
import { Trophy, Sparkles, Waves, Play, RotateCcw, ListOrdered } from 'lucide-react';
import { getActiveModifiers } from '../modifiers';
import {
  GameModifiers,
  MatchReceipt as MatchReceiptData,
  RoundSummary,
  TournamentState,
} from '../types';
import { Card } from './Card';
import { MatchReceipt } from './MatchReceipt';
import { TournamentDraftPanel } from './TournamentDraftPanel';

interface ScoreModalProps {
  open: boolean;
  isGameEnd: boolean;
  summary: RoundSummary | null;
  matchReceipt?: MatchReceiptData | null;
  tournament?: TournamentState | null;
  currentPlayerId?: string;
  targetScore: number;
  extraSalt?: boolean;
  extraPepper?: boolean;
  modifiers?: GameModifiers;
  isHost: boolean;
  error?: string | null;
  onNextRound?: () => void;
  onOpenNewGame?: () => void;
  onOpenScoreboard?: () => void;
  onDraftRule?: (optionId: string) => void;
  onClose?: () => void;
}

const END_REASON_LABEL: Record<RoundSummary['endReason'], string> = {
  STOP: 'STOP Called — Everyone Scores Cards',
  LAST_CHANCE: 'LAST CHANCE Bet Resolved',
  DECK_EMPTY: 'Deck Empty — Nobody Scores!',
  FOUR_MERMAIDS: 'ALL 4 MERMAIDS — Instant Win!',
};

export function ScoreModal({
  open,
  isGameEnd,
  summary,
  matchReceipt,
  tournament,
  currentPlayerId,
  targetScore,
  extraSalt = false,
  extraPepper = false,
  modifiers,
  isHost,
  error,
  onNextRound,
  onOpenNewGame,
  onOpenScoreboard,
  onDraftRule,
  onClose,
}: ScoreModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && summary && !dlg.open) {
      dlg.showModal();
    } else if ((!open || !summary) && dlg.open) {
      dlg.close();
    }
  }, [open, summary]);

  if (!summary) return null;

  const sortedPlayers = [...summary.players].sort((a, b) => b.newTotal - a.newTotal);
  const winners = sortedPlayers.filter((p) => summary.winnerIds.includes(p.playerId));
  const activeMods = getActiveModifiers(modifiers);
  const endReasonLabel =
    summary.endReason === 'FOUR_MERMAIDS' && modifiers?.mermaidRush3
      ? '3 MERMAIDS — Instant Win!'
      : END_REASON_LABEL[summary.endReason];

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="score-modal-title"
      onCancel={(e) => {
        if (isHost) {
          // Keep host summary visible until they press Next Round / New Game
          e.preventDefault();
        }
      }}
      onClose={() => onClose?.()}
      className="w-[min(95vw,66rem)]"
    >
      <div className="max-h-[90dvh] overflow-y-auto rounded-3xl border border-white/25 bg-[#0A2540] p-5 sm:p-7 text-slate-50 shadow-2xl">
        {/* Header */}
        <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-white/15 pb-4">
          <div>
            <div className="inline-flex flex-wrap items-center gap-1.5 rounded-full bg-sky-500/20 px-3 py-1 text-xs font-bold uppercase tracking-wider text-sky-200">
              {isGameEnd ? <Trophy className="h-3.5 w-3.5 text-amber-300" /> : <Waves className="h-3.5 w-3.5" />}
              Round {summary.roundNumber} • Target {targetScore} pts
              {extraSalt && (
                <span className="ml-1 rounded-md bg-amber-400/25 px-1.5 py-0.5 text-[10px] font-black text-amber-200">
                  Extra Salt
                </span>
              )}
              {extraPepper && (
                <span className="ml-1 rounded-md bg-rose-500/30 px-1.5 py-0.5 text-[10px] font-black text-rose-200">
                  Extra Pepper
                </span>
              )}
              {activeMods.map((mod) => (
                <span
                  key={mod.key}
                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-black ring-1 ${mod.pillClass}`}
                >
                  {mod.emoji} {mod.shortLabel}
                </span>
              ))}
            </div>
            <h1 id="score-modal-title" className="mt-2 font-display text-3xl sm:text-4xl font-bold text-white">
              {isGameEnd
                ? winners.length > 0
                  ? `${winners.map((w) => `${w.avatar} ${w.name}`).join(' & ')} ${winners.length > 1 ? 'Win!' : 'Wins!'}`
                  : 'Game Over!'
                : `Round ${summary.roundNumber} Results`}
            </h1>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-sm sm:text-base font-medium text-amber-200">
              <Sparkles className="h-4 w-4 shrink-0" />
              {endReasonLabel}
              {summary.callerName && summary.endReason === 'LAST_CHANCE' && (
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                    summary.callerWon
                      ? 'bg-emerald-500/25 text-emerald-200'
                      : 'bg-rose-500/25 text-rose-200'
                  }`}
                >
                  {summary.callerName} {summary.callerWon ? 'WON the bet!' : 'was beaten'}
                </span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {onOpenScoreboard && (
              <button
                type="button"
                onClick={onOpenScoreboard}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-sky-300/35 bg-sky-500/15 px-4 py-3 font-display text-base font-bold text-sky-100 transition hover:bg-sky-500/25 active:scale-95"
              >
                <ListOrdered className="h-4 w-4 text-amber-300" />
                Scoreboard
              </button>
            )}
            {isHost && onOpenNewGame && (
              <button
                type="button"
                onClick={onOpenNewGame}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-white/25 bg-white/10 px-4 py-3 font-display text-base font-bold text-white transition hover:bg-white/20 active:scale-95"
              >
                <Sparkles className="h-4 w-4 text-amber-300" />
                New Game
              </button>
            )}
            {isHost && onNextRound && !(isGameEnd && tournament?.draftPending) && (
              <button
                type="button"
                onClick={onNextRound}
                autoFocus
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-400 px-6 py-3 font-display text-lg font-bold text-slate-950 shadow-lg transition hover:brightness-110 active:scale-95"
              >
                {isGameEnd ? (
                  <>
                    <RotateCcw className="h-5 w-5" />
                    {tournament?.championIds.length ? 'New Tournament' : 'Play Again'}
                  </>
                ) : summary.suddenDeathTriggered ? (
                  <>
                    <Play className="h-5 w-5" />
                    Start Sudden Death!
                  </>
                ) : (
                  <>
                    <Play className="h-5 w-5" />
                    Start Round {summary.roundNumber + 1}
                  </>
                )}
              </button>
            )}
          </div>
        </header>

        {summary.suddenDeathTriggered && (
          <div className="mt-4 rounded-2xl border border-red-400/70 bg-gradient-to-r from-red-900/80 via-rose-800/80 to-amber-900/70 px-4 py-3 text-center font-display text-lg font-bold text-amber-200 shadow-lg">
            💣 SUDDEN DEATH OVERTIME TRIGGERED! Next round winner takes the crown!
          </div>
        )}

        {summary.eventOutcome && (
          <div className="mt-4 rounded-xl border border-rose-300/40 bg-rose-500/15 px-4 py-2.5 text-sm font-semibold text-rose-100">
            🌶️ {summary.eventOutcome}
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-xl border border-rose-400/50 bg-rose-500/20 px-4 py-2.5 text-sm font-semibold text-rose-100">
            {error}
          </div>
        )}

        {isGameEnd && tournament?.active && (
          <TournamentDraftPanel
            tournament={tournament}
            players={summary.players}
            isHost={isHost}
            currentPlayerId={currentPlayerId}
            onDraftRule={onDraftRule}
          />
        )}

        {isGameEnd && matchReceipt && <MatchReceipt receipt={matchReceipt} />}

        {/* Player Breakdowns */}
        {isGameEnd && (
          <h2 className="mt-6 font-display text-lg font-bold text-sky-200">
            Final Round Breakdown (Round {summary.roundNumber})
          </h2>
        )}
        <div className={`${isGameEnd ? 'mt-3' : 'mt-5'} grid grid-cols-1 gap-4 lg:grid-cols-2`}>
          {sortedPlayers.map((p) => {
            const isWinner = summary.winnerIds.includes(p.playerId);
            const b = p.breakdown;
            return (
              <article
                key={p.playerId}
                className={`rounded-2xl border p-4 ${
                  isWinner
                    ? 'border-amber-300/80 bg-amber-400/15 shadow-[0_0_24px_rgba(251,191,36,0.2)]'
                    : 'border-white/15 bg-white/5'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-2xl shadow"
                      style={{ backgroundColor: p.avatarColor }}
                    >
                      {p.avatar}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="font-display text-xl font-bold text-white truncate">
                          {p.name}
                        </h2>
                        {p.isCaller && (
                          <span className="rounded-md bg-sky-400/25 px-1.5 py-0.5 text-[10px] font-bold uppercase text-sky-200">
                            Caller
                          </span>
                        )}
                        {isWinner && (
                          <span className="rounded-md bg-amber-400 px-1.5 py-0.5 text-[10px] font-black uppercase text-slate-950">
                            Winner
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-sky-200/90">{p.reason}</p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="font-display text-2xl font-bold text-emerald-300">
                      +{p.roundPointsEarned}
                    </div>
                    <div className="text-xs font-semibold text-slate-300">
                      {p.previousTotal} → <span className="text-white font-bold">{p.newTotal}</span> / {targetScore}
                    </div>
                  </div>
                </div>

                {/* Point line items */}
                <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] font-semibold">
                  {b.duos > 0 && (
                    <span className="rounded-lg bg-white/10 px-2 py-1 text-white">
                      Duos: {b.duos} ({b.duoCount} pairs)
                    </span>
                  )}
                  {b.shells > 0 && (
                    <span className="rounded-lg bg-white/10 px-2 py-1 text-white">
                      Shells ×{b.shellCount}: {b.shells}
                    </span>
                  )}
                  {b.octopuses > 0 && (
                    <span className="rounded-lg bg-white/10 px-2 py-1 text-white">
                      Octopus ×{b.octopusCount}: {b.octopuses}
                    </span>
                  )}
                  {b.penguins > 0 && (
                    <span className="rounded-lg bg-white/10 px-2 py-1 text-white">
                      Penguins ×{b.penguinCount}: {b.penguins}
                    </span>
                  )}
                  {b.sailors > 0 && (
                    <span className="rounded-lg bg-white/10 px-2 py-1 text-white">
                      Sailors ×{b.sailorCount}: {b.sailors}
                    </span>
                  )}
                  {b.lighthouse > 0 && (
                    <span className="rounded-lg bg-purple-400/25 px-2 py-1 text-purple-100">
                      Lighthouse: +{b.lighthouse}
                    </span>
                  )}
                  {b.fishShoal > 0 && (
                    <span className="rounded-lg bg-slate-300/25 px-2 py-1 text-slate-100">
                      Fish Shoal: +{b.fishShoal}
                    </span>
                  )}
                  {b.penguinColony > 0 && (
                    <span className="rounded-lg bg-emerald-400/25 px-2 py-1 text-emerald-100">
                      Colony: +{b.penguinColony}
                    </span>
                  )}
                  {b.captain > 0 && (
                    <span className="rounded-lg bg-orange-400/25 px-2 py-1 text-orange-100">
                      Captain: +{b.captain}
                    </span>
                  )}
                  {b.crabCast > 0 && (
                    <span className="rounded-lg bg-slate-200/25 px-2 py-1 text-slate-100">
                      Cast of Crabs: +{b.crabCast}
                    </span>
                  )}
                  {b.seahorse > 0 && (
                    <span className="rounded-lg bg-emerald-400/25 px-2 py-1 text-emerald-100">
                      Seahorse ({b.seahorseTarget}): +{b.seahorse}
                    </span>
                  )}
                  {b.mermaids > 0 && (
                    <span className="rounded-lg bg-amber-300/30 px-2 py-1 text-amber-100">
                      Mermaids ×{b.mermaidCount}: +{b.mermaids}
                    </span>
                  )}
                  {b.colorBonus > 0 && (
                    <span className="rounded-lg bg-sky-400/20 px-2 py-1 text-sky-100">
                      Top Color ({b.colorBonusColor}): {b.colorBonus}
                    </span>
                  )}
                </div>

                {p.bounty && (
                  <div
                    className={`mt-2.5 flex items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
                      p.bounty.completed
                        ? 'border-emerald-300/60 bg-emerald-500/20 text-emerald-100'
                        : 'border-white/10 bg-slate-950/35 text-slate-300'
                    }`}
                  >
                    <span className="min-w-0 truncate">
                      {p.bounty.emoji} <strong>{p.bounty.title}:</strong> {p.bounty.description}
                    </span>
                    <span className="shrink-0 font-black uppercase text-[10px]">
                      {p.bounty.voided
                        ? 'Void'
                        : p.bounty.completed
                          ? p.bountyBonus && p.bountyBonus > 0
                            ? `+${p.bountyBonus} ✓`
                            : 'Done ✓'
                          : 'Missed'}
                    </span>
                  </div>
                )}

                {/* Revealed cards */}
                {(p.hand.length > 0 || p.playedDuos.length > 0) && (
                  <div className="mt-3">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                      Hand ({p.hand.length}) &amp; Played Duos ({p.playedDuos.length})
                    </div>
                    <div className="hand-scroll flex gap-1.5 overflow-x-auto pb-1">
                      {p.hand.map((card) => (
                        <Card key={card.id} card={card} size="xs" />
                      ))}
                      {p.playedDuos.map((duo) => (
                        <div
                          key={duo.id}
                          className={`relative flex items-center -space-x-6 rounded-lg p-1 ring-1 shrink-0 ${
                            duo.isTrio
                              ? 'bg-amber-400/20 ring-amber-300/60'
                              : 'bg-white/10 ring-white/20'
                          }`}
                        >
                          {duo.cards.map((c) => (
                            <Card key={c.id} card={c} size="xs" />
                          ))}
                          {duo.isTrio && (
                            <span className="absolute -bottom-1 right-0 rounded bg-amber-300 px-1 text-[8px] font-black text-slate-950">
                              +3
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>

        {!isHost && (
          <p className="mt-5 text-center text-sm font-medium text-sky-200/80">
            Waiting for the host to start the next round on the main screen...
          </p>
        )}
      </div>
    </dialog>
  );
}
