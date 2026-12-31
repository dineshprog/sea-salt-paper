import { Crown, Sparkles, Trophy } from 'lucide-react';
import { RoundSummary, TournamentState } from '../types';

interface TournamentDraftPanelProps {
  tournament: TournamentState;
  players: RoundSummary['players'];
  isHost: boolean;
  currentPlayerId?: string;
  onDraftRule?: (optionId: string) => void;
}

export function TournamentDraftPanel({
  tournament,
  players,
  isHost,
  currentPlayerId,
  onDraftRule,
}: TournamentDraftPanelProps) {
  if (!tournament.active) return null;

  const isChampionDecided = tournament.championIds.length > 0;
  const champions = players.filter((p) => tournament.championIds.includes(p.playerId));
  const canPick =
    Boolean(onDraftRule) &&
    tournament.draftPending &&
    (isHost || (currentPlayerId && currentPlayerId === tournament.drafterId));

  return (
    <section
      aria-label="Best-of-3 Tournament"
      className={`mt-5 rounded-2xl border p-4 sm:p-5 ${
        isChampionDecided
          ? 'border-amber-300/80 bg-gradient-to-br from-amber-500/25 via-yellow-500/15 to-orange-500/20'
          : 'border-yellow-300/45 bg-slate-950/55'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-display text-lg font-bold text-amber-200">
          {isChampionDecided ? (
            <Crown className="h-5 w-5 text-amber-300" />
          ) : (
            <Trophy className="h-5 w-5 text-amber-300" />
          )}
          <span>
            {isChampionDecided
              ? `Tournament Champion${champions.length > 1 ? 's' : ''}: ${champions.map((c) => `${c.avatar} ${c.name}`).join(' & ')}!`
              : `Best-of-3 Party Draft • Game ${tournament.gameNumber}`}
          </span>
        </div>

        <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-sky-200">
          First to {tournament.targetMatchWins} wins
        </span>
      </div>

      {/* Win Pips */}
      <div className="mt-3 flex flex-wrap gap-2">
        {players.map((p) => {
          const wins = tournament.winsByPlayer[p.playerId] ?? 0;
          return (
            <div
              key={p.playerId}
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-bold text-white"
            >
              <span>{p.avatar}</span>
              <span>{p.name}</span>
              <span className="flex items-center gap-0.5">
                {Array.from({ length: tournament.targetMatchWins }).map((_, idx) => (
                  <span
                    key={idx}
                    aria-hidden="true"
                    className={`h-2.5 w-2.5 rounded-full ${
                      idx < wins ? 'bg-amber-300 shadow-[0_0_8px_rgba(252,211,77,0.8)]' : 'bg-white/20'
                    }`}
                  />
                ))}
              </span>
            </div>
          );
        })}
      </div>

      {tournament.draftedHistory.length > 0 && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11px] text-amber-100/85">
          <span className="font-bold uppercase tracking-wider text-sky-200/75">Active House Rules:</span>
          {tournament.draftedHistory.map((item, idx) => (
            <span key={`${item}-${idx}`} className="rounded-md bg-white/10 px-2 py-0.5 font-semibold">
              {item}
            </span>
          ))}
        </div>
      )}

      {tournament.draftPending && tournament.draftOptions.length > 0 && (
        <div className="mt-4 border-t border-white/15 pt-3.5">
          <p className="flex items-center gap-1.5 text-sm font-bold text-amber-200">
            <Sparkles className="h-4 w-4 shrink-0" />
            {canPick
              ? isHost && currentPlayerId !== tournament.drafterId
                ? `Loser-Picks Draft: Pick Game ${tournament.gameNumber + 1}'s twist for ${tournament.drafterName}!`
                : `Your turn! Pick 1 twist to add for Game ${tournament.gameNumber + 1}:`
              : `Waiting for ${tournament.drafterName} to draft a rule for Game ${tournament.gameNumber + 1}...`}
          </p>

          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {tournament.draftOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                disabled={!canPick}
                onClick={() => onDraftRule?.(opt.id)}
                className="flex flex-col items-start rounded-xl border border-amber-300/35 bg-white/10 p-3 text-left transition hover:border-amber-300 hover:bg-amber-400/20 active:scale-[0.98] disabled:opacity-55 disabled:cursor-default"
              >
                <div className="flex items-center gap-2 font-display text-base font-bold text-white">
                  <span aria-hidden="true">{opt.emoji}</span>
                  <span>{opt.label}</span>
                </div>
                <p className="mt-0.5 text-xs text-sky-100/85">{opt.description}</p>
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
