import { useEffect, useId, useRef, useState } from 'react';
import { Award, RotateCcw, Trophy, X } from 'lucide-react';
import { RoomScoreboardEntry } from '../types';

interface RoomScoreboardModalProps {
  open: boolean;
  onClose: () => void;
  roomCode: string;
  entries: RoomScoreboardEntry[];
  isHost: boolean;
  onReset?: () => void;
}

export function RoomScoreboardModal({
  open,
  onClose,
  roomCode,
  entries,
  isHost,
  onReset,
}: RoomScoreboardModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const tableCaptionId = useId();
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) {
      setConfirmReset(false);
      dlg.showModal();
    } else if (!open && dlg.open) {
      dlg.close();
    }
  }, [open]);

  const totalMatches = entries.reduce((sum, e) => sum + e.gamesWon, 0);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={() => {
        setConfirmReset(false);
        onClose();
      }}
      className="w-[min(95vw,52rem)]"
    >
      <div className="relative max-h-[88dvh] overflow-y-auto rounded-3xl border border-white/25 bg-[#0A2540] p-5 sm:p-7 text-slate-50 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          autoFocus
          aria-label="Close room scoreboard"
          className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="pr-12">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-3 py-1 text-xs font-bold uppercase tracking-wider text-amber-200">
            <Trophy className="h-3.5 w-3.5" />
            Room {roomCode} Leaderboard
          </div>
          <h1 id={titleId} className="mt-2 font-display text-2xl sm:text-3xl font-bold text-white">
            Room Scoreboard
          </h1>
          <p className="mt-1 text-sm text-sky-200/85">
            Tracks wins, cumulative points, steals, and clutch calls across every match in this room.
          </p>
        </div>

        {entries.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-dashed border-white/20 bg-white/5 p-8 text-center">
            <Award className="mx-auto h-9 w-9 text-sky-300/60" />
            <p className="mt-2 font-display text-lg font-bold text-white">No players seated yet</p>
            <p className="mt-1 text-xs text-sky-200/75">
              Join players or add AI bots to start tracking stats for Room {roomCode}.
            </p>
          </div>
        ) : (
          <div
            tabIndex={0}
            role="region"
            aria-labelledby={tableCaptionId}
            className="scoreboard-wrapper mt-5 rounded-2xl border border-white/15 bg-slate-950/45"
          >
            <table className="scoreboard-table w-full text-left text-sm">
              <caption id={tableCaptionId} className="sr-only">
                Cumulative scoreboard for room {roomCode}
              </caption>
              <thead>
                <tr className="border-b border-white/15 bg-[#0D3154] text-[11px] font-black uppercase tracking-wider text-sky-200">
                  <th scope="col" className="py-3 pl-4 pr-3">Player</th>
                  <th scope="col" className="px-2.5 py-3 text-center">Wins</th>
                  <th scope="col" className="px-2.5 py-3 text-center">Total Pts</th>
                  <th scope="col" className="px-2.5 py-3 text-center">Rounds</th>
                  <th scope="col" className="px-2.5 py-3 text-center">Steals</th>
                  <th scope="col" className="px-2.5 py-3 text-center">LC W/L</th>
                  <th scope="col" className="py-3 pl-2.5 pr-4 text-center">Mermaids</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {entries.map((entry, idx) => {
                  const isLeader =
                    idx === 0 && (entry.gamesWon > 0 || entry.totalPoints > 0);
                  return (
                    <tr
                      key={entry.playerId}
                      className={isLeader ? 'bg-amber-400/10' : 'hover:bg-white/5'}
                    >
                      <th
                        scope="row"
                        className="scoreboard-player-cell py-3 pl-4 pr-3 font-bold text-white whitespace-nowrap"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="w-5 text-center font-display text-xs text-sky-200/80">
                            {isLeader ? '👑' : `#${idx + 1}`}
                          </span>
                          <span
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-base shadow"
                            style={{ backgroundColor: entry.avatarColor }}
                          >
                            {entry.avatar}
                          </span>
                          <span className="truncate max-w-[9rem] sm:max-w-[12rem]">{entry.name}</span>
                          {entry.isBot && (
                            <span className="rounded bg-cyan-400/20 px-1.5 py-0.5 text-[9px] font-black uppercase text-cyan-200">
                              AI
                            </span>
                          )}
                        </div>
                      </th>
                      <td data-label="Wins" className="px-2.5 py-3 text-center font-display text-base font-bold text-amber-300">
                        {entry.gamesWon}
                        <span className="ml-0.5 font-sans text-[11px] font-semibold text-sky-200/65">
                          /{entry.gamesPlayed}
                        </span>
                      </td>
                      <td data-label="Total Pts" className="px-2.5 py-3 text-center font-bold text-emerald-300">
                        {entry.totalPoints}
                      </td>
                      <td data-label="Rounds Won" className="px-2.5 py-3 text-center font-semibold text-white">
                        {entry.roundsWon}
                      </td>
                      <td data-label="Steals" className="px-2.5 py-3 text-center font-semibold text-purple-200">
                        {entry.stealsMade}
                      </td>
                      <td data-label="LC W/L" className="px-2.5 py-3 text-center font-semibold text-sky-100">
                        {entry.lastChanceWon}/{entry.lastChanceLost}
                      </td>
                      <td data-label="Mermaid Wins" className="py-3 pl-2.5 pr-4 text-center font-semibold text-pink-200">
                        {entry.mermaidWins}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-sky-200/75">
          <span>
            {totalMatches > 0
              ? `${totalMatches} match victory record${totalMatches === 1 ? '' : 's'} logged this session.`
              : 'Play rounds to populate the room leaderboard.'}
          </span>

          {isHost && onReset && entries.length > 0 && (
            <div className="flex items-center gap-2">
              {confirmReset ? (
                <>
                  <span className="text-rose-200 font-semibold">Clear all stats?</span>
                  <button
                    type="button"
                    onClick={() => {
                      onReset();
                      setConfirmReset(false);
                    }}
                    className="rounded-xl bg-rose-500 px-3 py-1.5 font-bold text-white hover:bg-rose-400"
                  >
                    Yes, Reset
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="rounded-xl bg-white/10 px-3 py-1.5 font-bold text-slate-100 hover:bg-white/20"
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 font-bold text-sky-100 hover:bg-rose-500/20 hover:border-rose-300/40"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset Board
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
