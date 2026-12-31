import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertTriangle,
  Bot,
  Check,
  Copy,
  Flame,
  Home as HomeIcon,
  Lock,
  Play,
  QrCode,
  RotateCcw,
  Sparkles,
  Timer,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
  Zap,
} from 'lucide-react';
import { socket } from '../socket';
import { bindAudioUnlock, isSoundMuted, playSound, setSoundMuted } from '../sound';
import {
  BLITZ_OPTIONS,
  getActiveModifiers,
  getExpectedDeckSize,
  getStreakBadgeClass,
  SPICY_MODIFIERS,
  SUDDEN_DEATH_OPTIONS,
} from '../modifiers';
import {
  BanterMessage,
  GameModifiers,
  GameNotification,
  PublicGameState,
  PublicPlayer,
  SoundKind,
} from '../types';
import { BlitzClock } from '../components/BlitzClock';
import { Card, CardBack } from '../components/Card';
import { NewGameModal } from '../components/NewGameModal';
import { QRJoinModal } from '../components/QRJoinModal';
import { RoomScoreboardModal } from '../components/RoomScoreboardModal';
import { ScoreModal } from '../components/ScoreModal';

function PlayerZone({
  player,
  isCurrentTurn,
  targetScore,
  isLastChanceCaller,
  turnPhaseLabel,
  banterText,
  tournamentWins,
  isSuddenDeathContender,
}: {
  player: PublicPlayer;
  isCurrentTurn: boolean;
  targetScore: number;
  isLastChanceCaller: boolean;
  turnPhaseLabel: string | null;
  banterText?: string | null;
  tournamentWins?: number;
  isSuddenDeathContender?: boolean;
}) {
  const progress = Math.min(100, Math.round((player.score / targetScore) * 100));
  const backCount = Math.min(player.cardCount, 9);

  return (
    <article
      className={`relative rounded-3xl border p-4 transition-all duration-300 backdrop-blur-md ${
        isCurrentTurn
          ? 'border-emerald-300 bg-emerald-500/20 shadow-[0_0_32px_rgba(52,211,153,0.35)] ring-2 ring-emerald-300/60'
          : isLastChanceCaller
            ? 'border-rose-400/80 bg-rose-500/15 shadow-[0_0_24px_rgba(251,113,133,0.28)]'
            : 'border-white/20 bg-slate-950/40 shadow-paper'
      }`}
    >
      {/* Floating speech bubble */}
      <AnimatePresence>
        {banterText && (
          <motion.div
            key={banterText}
            initial={{ opacity: 0, y: 8, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.92 }}
            transition={{ type: 'spring', stiffness: 320, damping: 24 }}
            className="pointer-events-none absolute -top-4 right-5 z-30 max-w-[260px] rounded-2xl rounded-br-sm border border-slate-200 bg-white px-3.5 py-1.5 text-xs sm:text-sm font-bold text-slate-900 shadow-xl"
          >
            {banterText}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top row: avatar, name, score */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-2xl shadow-md ring-2 ring-white/40"
            style={{ backgroundColor: player.avatarColor }}
          >
            {player.avatar}
            <span
              aria-label={player.connected ? 'Connected' : 'Disconnected'}
              className={`absolute -bottom-1 -right-1 h-3.5 w-3.5 rounded-full border-2 border-[#0B2545] ${
                player.connected ? 'bg-emerald-400' : 'bg-slate-400'
              }`}
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h2 className="font-display text-xl font-bold text-white truncate">
                {player.name}
              </h2>
              {player.isLocked && (
                <span className="inline-flex items-center gap-0.5 rounded-md bg-rose-500/30 px-1.5 py-0.5 text-[10px] font-black uppercase text-rose-100">
                  <Lock className="h-2.5 w-2.5" /> Locked
                </span>
              )}
              {player.jellyfishRestricted && (
                <span className="inline-flex items-center gap-0.5 rounded-md bg-fuchsia-500/35 px-1.5 py-0.5 text-[10px] font-black uppercase text-fuchsia-100">
                  🪼 Stung
                </span>
              )}
              {player.hasCoralShield && (
                <span className="inline-flex items-center gap-0.5 rounded-md bg-rose-400/30 px-1.5 py-0.5 text-[10px] font-black uppercase text-rose-100">
                  🪸 Shield
                </span>
              )}
              {player.personalEvent && (
                <span
                  title={player.personalEvent.summary}
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-black text-white shadow"
                  style={{ backgroundColor: player.personalEvent.color }}
                >
                  {player.personalEvent.emoji} {player.personalEvent.name} ({player.personalEvent.trophy})
                </span>
              )}
              {isCurrentTurn && (
                <span className="rounded-md bg-emerald-400 px-1.5 py-0.5 text-[10px] font-black uppercase text-slate-950">
                  {turnPhaseLabel ?? 'TURN'}
                </span>
              )}
              {isSuddenDeathContender && (
                <span className="rounded-md bg-red-500 px-1.5 py-0.5 text-[10px] font-black uppercase text-white shadow">
                  💣 OT
                </span>
              )}
              {typeof tournamentWins === 'number' && tournamentWins > 0 && (
                <span className="rounded-md bg-yellow-400/25 px-1.5 py-0.5 text-[10px] font-black text-yellow-200 ring-1 ring-yellow-300/45">
                  🏆×{tournamentWins}
                </span>
              )}
            </div>
            {player.streaks?.length > 0 && (
              <div className="mt-1 flex flex-wrap gap-1">
                {player.streaks.map((badge) => (
                  <span
                    key={badge.id}
                    title={badge.description}
                    className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wide ring-1 ${getStreakBadgeClass(badge.tone)}`}
                  >
                    <span aria-hidden="true">{badge.emoji}</span>
                    {badge.title}
                  </span>
                ))}
              </div>
            )}
            <div className="mt-0.5 flex items-center gap-2 text-xs font-semibold text-sky-200/85">
              <span>{player.cardCount} card{player.cardCount === 1 ? '' : 's'} in hand</span>
              <span>•</span>
              <span>{player.playedDuos.length} duo{player.playedDuos.length === 1 ? '' : 's'}</span>
            </div>
          </div>
        </div>

        <div className="text-right shrink-0">
          <div className="font-display text-3xl font-bold leading-none text-amber-300">
            {player.score}
          </div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-sky-200/75">
            / {targetScore} pts
          </div>
        </div>
      </div>

      {/* Progress bar toward target score */}
      <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-950/50">
        <div
          className="h-full rounded-full bg-gradient-to-r from-sky-400 via-emerald-300 to-amber-300 transition-all duration-500"
          style={{ width: `${progress}%` }}
        />
      </div>

      {/* Hand fan (card backs only — never expose private cards) + played duos */}
      <div className="mt-3 flex items-end justify-between gap-3 min-h-[84px]">
        {/* Private hand card backs */}
        <div className="flex items-center shrink-0">
          {player.cardCount === 0 ? (
            <div className="flex h-[76px] w-[62px] items-center justify-center rounded-lg border border-dashed border-white/25 text-[10px] font-bold uppercase text-white/40">
              Empty
            </div>
          ) : (
            <div className="flex items-center -space-x-10 pr-1">
              {Array.from({ length: backCount }).map((_, idx) => (
                <div
                  key={idx}
                  style={{
                    transform: `rotate(${(idx - (backCount - 1) / 2) * 4}deg)`,
                  }}
                >
                  <CardBack size="xs" />
                </div>
              ))}
              {player.cardCount > backCount && (
                <span className="ml-12 rounded-full bg-slate-900/90 px-1.5 py-0.5 text-[10px] font-bold text-sky-200 ring-1 ring-white/25">
                  +{player.cardCount - backCount}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Face-up Played Duo Pairs */}
        <div className="flex flex-1 flex-wrap justify-end gap-2 min-w-0">
          {player.playedDuos.length === 0 ? (
            <span className="self-center text-[11px] font-medium text-white/35">
              No duo pairs played yet
            </span>
          ) : (
            player.playedDuos.map((duo) => (
              <motion.div
                key={duo.id}
                initial={{ opacity: 0, scale: 0.7, y: -12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ type: 'spring', stiffness: 280, damping: 22 }}
                className={`relative flex items-center -space-x-7 rounded-xl p-1 ring-1 ${
                  duo.isTrio
                    ? 'bg-amber-400/20 ring-amber-300/70'
                    : 'bg-white/10 ring-white/25'
                }`}
              >
                {duo.cards.map((c) => (
                  <Card key={c.id} card={c} size="xs" />
                ))}
                {duo.isTrio && (
                  <span className="absolute -bottom-1 right-0 z-10 rounded bg-amber-300 px-1 text-[8px] font-black text-slate-950 shadow">
                    +3
                  </span>
                )}
              </motion.div>
            ))
          )}
        </div>
      </div>
    </article>
  );
}

const PHASE_BADGE: Record<string, string> = {
  DRAW: 'DRAWING',
  KEEP_DRAWN: 'CHOOSING CARD',
  PLAY: 'PLAYING DUOS',
  CRAB_PICK_PILE: 'CRAB PEEK',
  CRAB_PICK_CARD: 'CRAB PEEK',
  SHARK_SWIMMER_TARGET: 'STEALING!',
  SHARK_SWIMMER_PICK_CARD: 'PICKING CARD!',
  LOBSTER_PICK_CARD: 'LOBSTER SEARCH',
  ANGELFISH_PICK: 'ANGELFISH!',
  RODEO_SWIMMER_SWAP: 'SWAPPING CARD!',
  RODEO_SHARK_STEAL: 'STEALING DUO!',
};

export function HostBoard() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [state, setState] = useState<PublicGameState | null>(null);
  const [connected, setConnected] = useState(socket.connected);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [newGameOpen, setNewGameOpen] = useState(false);
  const [scoreboardOpen, setScoreboardOpen] = useState(false);
  const [activeToast, setActiveToast] = useState<GameNotification | null>(null);
  const [banterByPlayer, setBanterByPlayer] = useState<Record<string, BanterMessage>>({});
  const [muted, setMuted] = useState(() => isSoundMuted());

  useEffect(() => {
    bindAudioUnlock();
  }, []);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setSoundMuted(next);
  };

  useEffect(() => {
    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);
    const onState = (pub: PublicGameState) => {
      setState(pub);
      setError(null);
    };
    const onNotice = (note: GameNotification) => {
      setActiveToast(note);
    };
    const onSound = (payload: { sound: SoundKind }) => {
      if (payload?.sound) playSound(payload.sound);
    };
    const onBanter = (msg: BanterMessage) => {
      setBanterByPlayer((prev) => ({ ...prev, [msg.playerId]: msg }));
      setTimeout(() => {
        setBanterByPlayer((prev) => {
          if (prev[msg.playerId]?.id !== msg.id) return prev;
          const next = { ...prev };
          delete next[msg.playerId];
          return next;
        });
      }, 4200);
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('host:stateUpdate', onState);
    socket.on('game:notification', onNotice);
    socket.on('game:sound', onSound);
    socket.on('game:banter', onBanter);

    const existingRoom =
      searchParams.get('room') ?? sessionStorage.getItem('ssp_host_room') ?? undefined;

    socket.emit(
      'host:createRoom',
      { roomCode: existingRoom },
      (res: { ok: boolean; roomCode?: string; error?: string }) => {
        if (res?.ok && res.roomCode) {
          sessionStorage.setItem('ssp_host_room', res.roomCode);
          setSearchParams({ room: res.roomCode }, { replace: true });
        } else {
          setError(res?.error ?? 'Could not create room.');
        }
      }
    );

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('host:stateUpdate', onState);
      socket.off('game:notification', onNotice);
      socket.off('game:sound', onSound);
      socket.off('game:banter', onBanter);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!activeToast) return;
    const t = setTimeout(() => setActiveToast(null), 5500);
    return () => clearTimeout(t);
  }, [activeToast]);

  const handleCopyLink = async () => {
    if (!state) return;
    try {
      await navigator.clipboard.writeText(state.joinUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore on insecure HTTP LAN origins
    }
  };

  const handleStartGame = () => {
    socket.emit('host:startGame', (res: { ok: boolean; error?: string }) => {
      if (!res?.ok) setError(res?.error ?? 'Failed to start game.');
    });
  };

  const handleNextRound = () => {
    socket.emit('host:nextRound', (res: { ok: boolean; error?: string }) => {
      if (!res?.ok) setError(res?.error ?? 'Failed to start next round.');
    });
  };

  const handleToggleOptions = (patch: {
    extraSalt?: boolean;
    extraPepper?: boolean;
    modifiers?: Partial<GameModifiers>;
  }) => {
    socket.emit('host:setOptions', patch, (res: { ok: boolean; error?: string }) => {
      if (!res?.ok) setError(res?.error ?? 'Failed to update room option.');
    });
  };

  const handleResetScoreboard = () => {
    socket.emit('host:resetScoreboard', (res: { ok: boolean; error?: string }) => {
      if (!res?.ok) setError(res?.error ?? 'Failed to reset scoreboard.');
    });
  };

  const handleDraftRule = (optionId: string) => {
    socket.emit('host:draftRule', { optionId }, (res: { ok: boolean; error?: string }) => {
      if (!res?.ok) setError(res?.error ?? 'Failed to apply drafted rule.');
    });
  };

  const handleAddBot = () => {
    socket.emit('host:addBot', (res: { ok: boolean; error?: string }) => {
      if (!res?.ok) setError(res?.error ?? 'Failed to add AI player.');
    });
  };

  const handleRemoveBot = (botId: string) => {
    socket.emit('host:removeBot', { botId }, (res: { ok: boolean; error?: string }) => {
      if (!res?.ok) setError(res?.error ?? 'Failed to remove AI player.');
    });
  };

  const handleStartNewGame = (opts: {
    extraSalt: boolean;
    extraPepper: boolean;
    modifiers: GameModifiers;
    returnToLobby: boolean;
  }) => {
    socket.emit('host:restartGame', opts, (res: { ok: boolean; error?: string }) => {
      if (res?.ok) {
        setNewGameOpen(false);
        setError(null);
      } else {
        setError(res?.error ?? 'Failed to start new game.');
      }
    });
  };

  if (!state) {
    return (
      <main className="min-h-[100dvh] ocean-felt flex flex-col items-center justify-center p-6 text-center">
        <div className="h-12 w-12 rounded-full border-4 border-sky-300/30 border-t-sky-300 animate-spin" />
        <p className="mt-4 font-display text-xl text-sky-100">Setting up your ocean table...</p>
        {error && <p className="mt-2 text-sm text-rose-300">{error}</p>}
      </main>
    );
  }

  const currentPlayer = state.players.find((p) => p.id === state.currentTurnPlayerId) ?? null;
  const lastChanceCaller = state.players.find((p) => p.id === state.lastChanceCallerId) ?? null;
  const activeMods = getActiveModifiers(state.modifiers);
  const expectedDeckSize = getExpectedDeckSize(state.extraSalt, state.modifiers);
  const loggedWins = state.scoreboard.reduce((sum, e) => sum + e.gamesWon, 0);

  // LOBBY VIEW
  if (state.status === 'LOBBY') {
    const canStart = state.players.length >= 2 && state.players.length <= 4;
    return (
      <main className="min-h-[100dvh] ocean-felt flex flex-col px-5 py-6 sm:px-10 sm:py-8">
        <header className="flex items-center justify-between gap-4">
          <Link
            to="/"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl border border-white/15 bg-white/10 px-4 py-2 text-sm font-bold text-white hover:bg-white/15"
          >
            <HomeIcon className="h-4 w-4" />
            Home
          </Link>
          <div className="font-display text-2xl sm:text-3xl font-bold text-white">
            Sea Salt <span className="text-amber-300">&amp;</span>{' '}
            <span className="text-sky-300">Paper</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setScoreboardOpen(true)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-amber-300/35 bg-amber-400/15 px-3.5 py-2 text-xs sm:text-sm font-bold text-amber-200 hover:bg-amber-400/25"
            >
              <Trophy className="h-4 w-4" />
              <span className="hidden sm:inline">Scoreboard</span>
              {loggedWins > 0 && (
                <span className="rounded-md bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-slate-950">
                  {loggedWins}
                </span>
              )}
            </button>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-slate-950/40 px-3 py-1.5 text-xs font-bold">
              {connected ? (
                <>
                  <Wifi className="h-3.5 w-3.5 text-emerald-400" />
                  <span className="text-emerald-200">Live</span>
                </>
              ) : (
                <>
                  <WifiOff className="h-3.5 w-3.5 text-rose-400" />
                  <span className="text-rose-200">Reconnecting</span>
                </>
              )}
            </div>
          </div>
        </header>

        <div className="mx-auto my-auto grid w-full max-w-5xl grid-cols-1 gap-8 py-6 lg:grid-cols-12 items-center">
          {/* Left: QR + Room Code */}
          <section className="lg:col-span-5 flex flex-col items-center rounded-3xl border border-white/20 bg-white/10 p-7 text-center backdrop-blur-md shadow-paper">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-3 py-1 text-xs font-bold uppercase tracking-wider text-amber-200">
              Scan with Phone Camera
            </div>

            <div className="mt-5 rounded-3xl bg-white p-5 shadow-paper">
              <QRCodeSVG value={state.joinUrl} size={236} level="M" includeMargin={false} />
            </div>

            <div className="mt-5">
              <div className="text-xs font-bold uppercase tracking-[0.28em] text-sky-300">
                Room Code
              </div>
              <div className="font-display text-6xl font-bold tracking-[0.22em] text-amber-300 drop-shadow">
                {state.roomCode}
              </div>
              <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2 border-t border-white/10 pt-2.5">
                <div className="rounded-xl border border-white/10 bg-slate-950/35 p-2">
                  <div className="mb-1 flex items-center gap-1 text-[11px] font-bold text-amber-200">
                    <Timer className="h-3.5 w-3.5" /> Blitz Shot Clock
                  </div>
                  <div className="flex gap-1">
                    {BLITZ_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => handleToggleOptions({ modifiers: { blitzSeconds: opt.value } })}
                        className={`flex-1 rounded-lg px-2 py-1 text-[11px] font-bold transition ${
                          state.modifiers.blitzSeconds === opt.value
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-white/5 text-sky-100 hover:bg-white/10'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-slate-950/35 p-2">
                  <div className="mb-1 flex items-center gap-1 text-[11px] font-bold text-rose-200">
                    <Flame className="h-3.5 w-3.5" /> Sudden Death OT
                  </div>
                  <div className="flex gap-1">
                    {SUDDEN_DEATH_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => handleToggleOptions({ modifiers: { suddenDeathMode: opt.value } })}
                        className={`flex-1 rounded-lg px-1.5 py-1 text-[11px] font-bold transition ${
                          state.modifiers.suddenDeathMode === opt.value
                            ? 'bg-rose-500 text-white'
                            : 'bg-white/5 text-sky-100 hover:bg-white/10'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-4 flex w-full items-center gap-2 rounded-xl border border-white/15 bg-slate-950/45 px-3 py-2">
              <code className="flex-1 truncate text-xs text-sky-100">{state.joinUrl}</code>
              <button
                type="button"
                onClick={handleCopyLink}
                aria-label="Copy join link"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-500/25 text-sky-200 hover:bg-sky-500/40"
              >
                {copied ? <Check className="h-4 w-4 text-emerald-300" /> : <Copy className="h-4 w-4" />}
              </button>
            </div>
            <p className="mt-2 text-xs text-sky-200/75">
              Make sure all phones are on the same Wi-Fi network.
            </p>
          </section>

          {/* Right: Player Roster + Start Button */}
          <section className="lg:col-span-7 flex flex-col gap-5 rounded-3xl border border-white/20 bg-slate-950/40 p-7 backdrop-blur-md shadow-paper">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="font-display text-3xl sm:text-4xl font-bold text-white flex items-center gap-2.5">
                  <Users className="h-8 w-8 text-sky-300" />
                  Players ({state.players.length}/4)
                </h1>
                <p className="mt-1 text-sm text-sky-200/80">
                  {state.players.length < 2
                    ? 'Join on phones or add AI bots (need at least 2 players).'
                    : `Target winning score: ${state.targetScore} points • Mix humans & AI!`}
                </p>
              </div>
              {state.players.length < 4 && (
                <button
                  type="button"
                  onClick={handleAddBot}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-cyan-300/50 bg-cyan-500/20 px-4 py-2 font-display text-sm font-bold text-cyan-100 hover:bg-cyan-500/30 active:scale-95"
                >
                  <Bot className="h-4 w-4 text-cyan-300" />
                  + Add AI Bot
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {[0, 1, 2, 3].map((slotIdx) => {
                const p = state.players[slotIdx];
                if (!p) {
                  return (
                    <button
                      key={slotIdx}
                      type="button"
                      onClick={handleAddBot}
                      className="flex min-h-[84px] flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-white/20 bg-white/5 text-sm font-semibold text-white/45 transition hover:border-cyan-300/50 hover:bg-cyan-500/10 hover:text-cyan-100"
                    >
                      <span>Open Seat {slotIdx + 1}</span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-cyan-300/85">
                        <Bot className="h-3 w-3" /> Click to add AI
                      </span>
                    </button>
                  );
                }
                return (
                  <motion.div
                    key={p.id}
                    initial={{ opacity: 0, scale: 0.9, y: 8 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    className="flex min-h-[84px] items-center justify-between gap-2 rounded-2xl border border-white/25 bg-white/10 p-3.5 shadow"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span
                        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-2xl shadow"
                        style={{ backgroundColor: p.avatarColor }}
                      >
                        {p.avatar}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-display text-xl font-bold text-white truncate">
                            {p.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                          <span className="h-2 w-2 rounded-full bg-emerald-400" />
                          {banterByPlayer[p.id] ? (
                            <span className="text-amber-200 truncate">
                              &ldquo;{banterByPlayer[p.id].text}&rdquo;
                            </span>
                          ) : p.connected ? (
                            'Ready'
                          ) : (
                            'Disconnected'
                          )}
                        </div>
                      </div>
                    </div>
                    {p.isBot && (
                      <button
                        type="button"
                        onClick={() => handleRemoveBot(p.id)}
                        aria-label={`Remove ${p.name}`}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 text-slate-200 hover:bg-rose-500/35 hover:text-white"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </motion.div>
                );
              })}
            </div>

            {/* Expansion Toggles */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-2xl border border-white/15 bg-white/5 p-3.5">
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-display text-base font-bold text-white">
                      <Sparkles className="h-4 w-4 text-amber-300 shrink-0" />
                      Extra Salt
                      <span className="rounded bg-amber-400/20 px-1 py-0.5 font-sans text-[9px] font-black uppercase text-amber-200">
                        +8
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-sky-200/80">
                      {expectedDeckSize}-card deck • {state.extraSalt ? 'Expansion ON' : 'Base cards'}
                    </p>
                  </div>
                  <span className="relative inline-flex shrink-0 items-center">
                    <input
                      type="checkbox"
                      role="switch"
                      checked={state.extraSalt}
                      onChange={(e) => handleToggleOptions({ extraSalt: e.target.checked })}
                      className="peer sr-only"
                    />
                    <span className="h-6 w-11 rounded-full bg-slate-700 transition-colors peer-checked:bg-amber-400 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-sky-300" />
                    <span className="pointer-events-none absolute left-1 top-1 h-4 w-4 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" />
                  </span>
                </label>
              </div>

              <div className="rounded-2xl border border-white/15 bg-white/5 p-3.5">
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-display text-base font-bold text-white">
                      <Flame className="h-4 w-4 text-rose-400 shrink-0" />
                      Extra Pepper
                      <span className="rounded bg-rose-500/25 px-1 py-0.5 font-sans text-[9px] font-black uppercase text-rose-200">
                        12
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-sky-200/80">
                      {state.extraPepper ? 'Event deck ON' : 'No events'} • Round rule twists
                    </p>
                  </div>
                  <span className="relative inline-flex shrink-0 items-center">
                    <input
                      type="checkbox"
                      role="switch"
                      checked={state.extraPepper}
                      onChange={(e) => handleToggleOptions({ extraPepper: e.target.checked })}
                      className="peer sr-only"
                    />
                    <span className="h-6 w-11 rounded-full bg-slate-700 transition-colors peer-checked:bg-rose-500 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-sky-300" />
                    <span className="pointer-events-none absolute left-1 top-1 h-4 w-4 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" />
                  </span>
                </label>
              </div>
              <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2 border-t border-white/10 pt-2.5">
                <div className="rounded-xl border border-white/10 bg-slate-950/35 p-2">
                  <div className="mb-1 flex items-center gap-1 text-[11px] font-bold text-amber-200">
                    <Timer className="h-3.5 w-3.5" /> Blitz Shot Clock
                  </div>
                  <div className="flex gap-1">
                    {BLITZ_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => handleToggleOptions({ modifiers: { blitzSeconds: opt.value } })}
                        className={`flex-1 rounded-lg px-2 py-1 text-[11px] font-bold transition ${
                          state.modifiers.blitzSeconds === opt.value
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-white/5 text-sky-100 hover:bg-white/10'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-slate-950/35 p-2">
                  <div className="mb-1 flex items-center gap-1 text-[11px] font-bold text-rose-200">
                    <Flame className="h-3.5 w-3.5" /> Sudden Death OT
                  </div>
                  <div className="flex gap-1">
                    {SUDDEN_DEATH_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => handleToggleOptions({ modifiers: { suddenDeathMode: opt.value } })}
                        className={`flex-1 rounded-lg px-1.5 py-1 text-[11px] font-bold transition ${
                          state.modifiers.suddenDeathMode === opt.value
                            ? 'bg-rose-500 text-white'
                            : 'bg-white/5 text-sky-100 hover:bg-white/10'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Spicy Modifiers */}
            <div className="rounded-2xl border border-amber-300/25 bg-white/5 p-3.5">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-display text-sm font-bold uppercase tracking-wider text-amber-200">
                  <Zap className="h-4 w-4" />
                  Spicy Modifiers
                </div>
                <span className="text-[11px] font-semibold text-sky-200/75">
                  {expectedDeckSize} cards • First to {state.targetScore}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {SPICY_MODIFIERS.map((mod) => {
                  const enabled = state.modifiers[mod.key];
                  return (
                    <label
                      key={mod.key}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 cursor-pointer transition ${
                        enabled
                          ? 'border-white/30 bg-white/10'
                          : 'border-white/10 bg-slate-950/30 hover:bg-white/5'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-white flex-wrap">
                          <span aria-hidden="true">{mod.emoji}</span>
                          <span>{mod.label}</span>
                        </div>
                        <p className="mt-0.5 text-[10px] leading-snug text-sky-200/75">
                          {mod.description}
                        </p>
                      </div>
                      <span className="relative inline-flex shrink-0 items-center">
                        <input
                          type="checkbox"
                          role="switch"
                          checked={enabled}
                          onChange={(e) =>
                            handleToggleOptions({ modifiers: { [mod.key]: e.target.checked } })
                          }
                          className="peer sr-only"
                        />
                        <span
                          className={`h-5 w-9 rounded-full bg-slate-700 transition-colors peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-sky-300 ${
                            enabled ? mod.activeTrackClass : ''
                          }`}
                        />
                        <span className="pointer-events-none absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform peer-checked:translate-x-4" />
                      </span>
                    </label>
                  );
                })}
              </div>
              <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 gap-2 border-t border-white/10 pt-2.5">
                <div className="rounded-xl border border-white/10 bg-slate-950/35 p-2">
                  <div className="mb-1 flex items-center gap-1 text-[11px] font-bold text-amber-200">
                    <Timer className="h-3.5 w-3.5" /> Blitz Shot Clock
                  </div>
                  <div className="flex gap-1">
                    {BLITZ_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => handleToggleOptions({ modifiers: { blitzSeconds: opt.value } })}
                        className={`flex-1 rounded-lg px-2 py-1 text-[11px] font-bold transition ${
                          state.modifiers.blitzSeconds === opt.value
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-white/5 text-sky-100 hover:bg-white/10'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-slate-950/35 p-2">
                  <div className="mb-1 flex items-center gap-1 text-[11px] font-bold text-rose-200">
                    <Flame className="h-3.5 w-3.5" /> Sudden Death OT
                  </div>
                  <div className="flex gap-1">
                    {SUDDEN_DEATH_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => handleToggleOptions({ modifiers: { suddenDeathMode: opt.value } })}
                        className={`flex-1 rounded-lg px-1.5 py-1 text-[11px] font-bold transition ${
                          state.modifiers.suddenDeathMode === opt.value
                            ? 'bg-rose-500 text-white'
                            : 'bg-white/5 text-sky-100 hover:bg-white/10'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {error && (
              <p className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-4 py-2 text-sm text-rose-200">
                {error}
              </p>
            )}

            <button
              type="button"
              onClick={handleStartGame}
              disabled={!canStart}
              className="mt-2 flex min-h-[60px] w-full items-center justify-center gap-3 rounded-2xl bg-gradient-to-r from-emerald-400 via-teal-300 to-sky-400 px-8 py-4 font-display text-2xl font-bold text-slate-950 shadow-xl transition hover:brightness-110 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Play className="h-7 w-7 fill-slate-950" />
              {canStart ? 'Start Game' : `Need ${2 - state.players.length} More Player${2 - state.players.length === 1 ? '' : 's'}`}
            </button>
          </section>
        </div>

        <RoomScoreboardModal
          open={scoreboardOpen}
          onClose={() => setScoreboardOpen(false)}
          roomCode={state.roomCode}
          entries={state.scoreboard}
          isHost={true}
          onReset={handleResetScoreboard}
        />
      </main>
    );
  }

  // ACTIVE TABLE VIEW
  const topPlayers = state.players.slice(0, 2);
  const bottomPlayers = state.players.slice(2, 4);
  const phaseLabel = state.turnPhase ? PHASE_BADGE[state.turnPhase] ?? state.turnPhase : null;

  return (
    <main
      className={`min-h-[100dvh] flex flex-col justify-between gap-4 px-4 py-4 sm:px-7 sm:py-5 transition-colors duration-700 ${
        state.suddenDeathActive ? 'sudden-death-felt' : 'ocean-felt'
      }`}
    >
      {/* Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="font-display text-xl sm:text-2xl font-bold text-white">
            Sea Salt <span className="text-amber-300">&amp;</span>{' '}
            <span className="text-sky-300">Paper</span>
          </div>
          <span className="rounded-xl bg-white/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-sky-200">
            {state.tournament?.active ? `G${state.tournament.gameNumber} • ` : ''}Round {state.roundNumber} • First to {state.targetScore}
          </span>
          {state.suddenDeathActive && (
            <span className="animate-pulse-gentle rounded-xl bg-red-600/90 px-2.5 py-1 text-xs font-black uppercase tracking-wider text-amber-200 ring-1 ring-red-300/70 shadow-lg">
              💣 Sudden Death OT
            </span>
          )}
          {state.extraSalt && (
            <span className="rounded-xl bg-amber-400/20 px-2.5 py-1 text-xs font-black uppercase tracking-wider text-amber-200 ring-1 ring-amber-300/40">
              Extra Salt
            </span>
          )}
          {state.extraPepper && (
            <span className="rounded-xl bg-rose-500/25 px-2.5 py-1 text-xs font-black uppercase tracking-wider text-rose-200 ring-1 ring-rose-300/40">
              Extra Pepper
            </span>
          )}
          {activeMods.map((mod) => (
            <span
              key={mod.key}
              className={`rounded-xl px-2.5 py-1 text-xs font-black uppercase tracking-wider ring-1 ${mod.pillClass}`}
            >
              {mod.emoji} {mod.shortLabel}
            </span>
          ))}
        </div>

        {/* Active Turn Banner */}
        <div className="order-3 w-full sm:order-2 sm:w-auto flex flex-wrap items-center justify-center gap-2">
          {state.lastChanceCallerId ? (
            <div className="animate-pulse-gentle inline-flex items-center gap-2 rounded-2xl border border-rose-300/70 bg-rose-600/85 px-5 py-2 font-display text-lg font-bold text-white shadow-lg">
              <AlertTriangle className="h-5 w-5 text-amber-200" />
              LAST CHANCE by {lastChanceCaller?.name}!
              {currentPlayer && (
                <span className="ml-1 rounded-lg bg-white/20 px-2 py-0.5 text-sm">
                  {currentPlayer.avatar} {currentPlayer.name}&apos;s final turn
                </span>
              )}
            </div>
          ) : currentPlayer ? (
            <div className="inline-flex items-center gap-2.5 rounded-2xl border border-emerald-300/60 bg-emerald-500/20 px-5 py-2 font-display text-lg font-bold text-white shadow-lg">
              <span className="text-xl">{currentPlayer.avatar}</span>
              <span>{currentPlayer.name}&apos;s Turn</span>
              {state.extraTurnPending && (
                <span className="rounded-lg bg-amber-400 px-2 py-0.5 text-xs font-black uppercase text-slate-950">
                  +1 Boat Turn
                </span>
              )}
            </div>
          ) : null}
          {state.modifiers.blitzSeconds > 0 && state.turnDeadlineAt && (
            <BlitzClock
              deadlineAt={state.turnDeadlineAt}
              totalSeconds={state.modifiers.blitzSeconds}
              playAudio={true}
            />
          )}
        </div>

        {/* Room Code / QR / Scoreboard / Sound / New Game buttons */}
        <div className="order-2 sm:order-3 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setScoreboardOpen(true)}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl border border-sky-300/35 bg-sky-500/15 px-3 py-2 text-xs font-bold text-sky-100 hover:bg-sky-500/25"
            aria-label="Open room scoreboard"
          >
            <Trophy className="h-4 w-4 text-amber-300" />
            <span className="hidden sm:inline">Board</span>
          </button>
          <button
            type="button"
            onClick={() => setNewGameOpen(true)}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl border border-amber-300/40 bg-amber-400/15 px-3 py-2 text-xs font-bold text-amber-200 hover:bg-amber-400/25"
            aria-label="New game or restart"
          >
            <RotateCcw className="h-4 w-4" />
            <span className="hidden sm:inline">New Game</span>
          </button>
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
            className="inline-flex min-h-[42px] min-w-[42px] items-center justify-center rounded-2xl border border-white/20 bg-white/10 px-2.5 py-2 text-sky-100 hover:bg-white/20"
          >
            {muted ? <VolumeX className="h-4 w-4 text-slate-300" /> : <Volume2 className="h-4 w-4 text-emerald-300" />}
          </button>
          <button
            type="button"
            onClick={() => setQrOpen(true)}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-2xl border border-white/20 bg-white/10 px-3.5 py-2 text-sm font-bold text-amber-300 hover:bg-white/20"
            aria-label="Show join QR code"
          >
            <QrCode className="h-4 w-4 text-sky-200" />
            <span className="font-display tracking-widest">{state.roomCode}</span>
          </button>
        </div>
      </header>

      {/* Top Row of Players */}
      <section
        aria-label="Players"
        className={`grid gap-4 ${
          topPlayers.length === 1 ? 'grid-cols-1 max-w-xl mx-auto w-full' : 'grid-cols-1 lg:grid-cols-2'
        }`}
      >
        {topPlayers.map((p) => (
          <PlayerZone
            key={p.id}
            player={p}
            isCurrentTurn={p.id === state.currentTurnPlayerId && state.status === 'PLAYING'}
            targetScore={state.targetScore}
            isLastChanceCaller={p.id === state.lastChanceCallerId}
            turnPhaseLabel={phaseLabel}
            banterText={banterByPlayer[p.id]?.text ?? null}
            tournamentWins={state.tournament?.active ? state.tournament.winsByPlayer[p.id] ?? 0 : undefined}
            isSuddenDeathContender={state.suddenDeathActive && state.suddenDeathContenderIds.includes(p.id)}
          />
        ))}
      </section>

      {/* Active Extra Pepper Event Banner */}
      {state.extraPepper && state.activeRoundEvent && (
        <div
          className="mx-auto flex max-w-3xl items-center gap-3 rounded-2xl border border-white/25 px-4 py-2 text-white shadow-lg"
          style={{ backgroundColor: `${state.activeRoundEvent.color}CC` }}
        >
          <span className="text-2xl shrink-0">{state.activeRoundEvent.emoji}</span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-display text-base font-bold leading-tight">
                {state.activeRoundEvent.name}
              </span>
              <span className="rounded-md bg-slate-950/35 px-1.5 py-0.5 text-[10px] font-black uppercase">
                Trophy {state.activeRoundEvent.trophy === '+' ? '+ Most' : '− Fewest'}
              </span>
            </div>
            <p className="text-xs font-semibold text-white/95">{state.activeRoundEvent.summary}</p>
          </div>
          <span className="hidden sm:inline rounded-lg bg-slate-950/30 px-2 py-1 text-[10px] font-bold">
            {state.eventDeckCount} left
          </span>
        </div>
      )}

      {/* Center Shared Table: Discard A | Draw Deck | Discard B */}
      <section
        aria-label="Center Deck and Discard Piles"
        className="relative flex flex-col items-center justify-center gap-4 py-2"
      >
        <div className="flex flex-wrap items-center justify-center gap-6 sm:gap-12 rounded-[2.5rem] border border-white/15 bg-slate-950/30 px-6 py-6 sm:px-12 sm:py-7 shadow-paper backdrop-blur-sm">
          {/* Discard Pile A */}
          <div className="flex flex-col items-center gap-2">
            <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[0.2em] text-sky-200">
              Pile A
              <span className="rounded-md bg-white/15 px-1.5 py-0.5 text-[10px] text-white">
                {state.discardACount}
              </span>
            </div>
            <div className="relative h-[196px] w-[136px]">
              <AnimatePresence mode="popLayout">
                {state.discardA ? (
                  <motion.div
                    key={state.discardA.id}
                    initial={{ opacity: 0, scale: 0.8, rotate: -6, y: -24 }}
                    animate={{ opacity: 1, scale: 1, rotate: -2, y: 0 }}
                    exit={{ opacity: 0, scale: 0.85, y: 12 }}
                    transition={{ type: 'spring', stiffness: 300, damping: 24 }}
                    className="absolute inset-0"
                  >
                    <Card card={state.discardA} size="lg" />
                  </motion.div>
                ) : (
                  <div className="flex h-full w-full items-center justify-center rounded-2xl border-2 border-dashed border-white/25 bg-white/5 text-center text-xs font-bold uppercase tracking-wider text-white/40 px-2">
                    Empty Pile A
                  </div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Draw Deck */}
          <div className="flex flex-col items-center gap-2">
            <div className="text-xs font-extrabold uppercase tracking-[0.2em] text-amber-300">
              Draw Deck
            </div>
            <div className="relative h-[196px] w-[136px]">
              {state.deckCount > 2 && (
                <div
                  aria-hidden="true"
                  className="absolute inset-0 translate-x-2 translate-y-2 rounded-2xl border-2 border-white/40 bg-[#0A2142]"
                />
              )}
              {state.deckCount > 1 && (
                <div
                  aria-hidden="true"
                  className="absolute inset-0 translate-x-1 translate-y-1 rounded-2xl border-2 border-white/60 bg-[#0C264A]"
                />
              )}
              <CardBack
                size="lg"
                count={state.deckCount}
                label="CARDS LEFT"
                className="relative z-10"
              />
            </div>
          </div>

          {/* Discard Pile B */}
          <div className="flex flex-col items-center gap-2">
            <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-[0.2em] text-sky-200">
              Pile B
              <span className="rounded-md bg-white/15 px-1.5 py-0.5 text-[10px] text-white">
                {state.discardBCount}
              </span>
            </div>
            <div className="relative h-[196px] w-[136px]">
              <AnimatePresence mode="popLayout">
                {state.discardB ? (
                  <motion.div
                    key={state.discardB.id}
                    initial={{ opacity: 0, scale: 0.8, rotate: 6, y: -24 }}
                    animate={{ opacity: 1, scale: 1, rotate: 2, y: 0 }}
                    exit={{ opacity: 0, scale: 0.85, y: 12 }}
                    transition={{ type: 'spring', stiffness: 300, damping: 24 }}
                    className="absolute inset-0"
                  >
                    <Card card={state.discardB} size="lg" />
                  </motion.div>
                ) : (
                  <div className="flex h-full w-full items-center justify-center rounded-2xl border-2 border-dashed border-white/25 bg-white/5 text-center text-xs font-bold uppercase tracking-wider text-white/40 px-2">
                    Empty Pile B
                  </div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>

        {/* Live Action Notification Toast */}
        <div className="min-h-[42px] flex items-center justify-center">
          <AnimatePresence mode="wait">
            {activeToast && (
              <motion.div
                key={activeToast.id}
                initial={{ opacity: 0, y: 10, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.96 }}
                className={`inline-flex items-center gap-2 rounded-full border px-5 py-2 text-sm font-bold shadow-xl backdrop-blur-md ${
                  activeToast.kind === 'steal'
                    ? 'border-purple-300/60 bg-purple-900/90 text-purple-100'
                    : activeToast.kind === 'alert'
                      ? 'border-rose-300/70 bg-rose-900/95 text-rose-50'
                      : activeToast.kind === 'win'
                        ? 'border-amber-300/80 bg-amber-500/90 text-slate-950'
                        : activeToast.kind === 'duo'
                          ? 'border-sky-300/70 bg-sky-900/90 text-sky-50'
                          : 'border-white/20 bg-slate-900/85 text-slate-100'
                }`}
              >
                <Sparkles className="h-4 w-4 shrink-0" />
                {activeToast.message}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>

      {/* Bottom Row of Players (3-4 player games) */}
      {bottomPlayers.length > 0 && (
        <section
          aria-label="More Players"
          className={`grid gap-4 ${
            bottomPlayers.length === 1
              ? 'grid-cols-1 max-w-xl mx-auto w-full'
              : 'grid-cols-1 lg:grid-cols-2'
          }`}
        >
          {bottomPlayers.map((p) => (
            <PlayerZone
              key={p.id}
              player={p}
              isCurrentTurn={p.id === state.currentTurnPlayerId && state.status === 'PLAYING'}
              targetScore={state.targetScore}
              isLastChanceCaller={p.id === state.lastChanceCallerId}
              turnPhaseLabel={phaseLabel}
              banterText={banterByPlayer[p.id]?.text ?? null}
              tournamentWins={state.tournament?.active ? state.tournament.winsByPlayer[p.id] ?? 0 : undefined}
              isSuddenDeathContender={state.suddenDeathActive && state.suddenDeathContenderIds.includes(p.id)}
            />
          ))}
        </section>
      )}

      {/* QR Modal */}
      <QRJoinModal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        roomCode={state.roomCode}
        joinUrl={state.joinUrl}
      />

      {/* Round / Game Score Breakdown Modal */}
      <ScoreModal
        open={(state.status === 'ROUND_END' || state.status === 'GAME_END') && !newGameOpen && !scoreboardOpen}
        isGameEnd={state.status === 'GAME_END'}
        summary={state.roundSummary}
        matchReceipt={state.matchReceipt}
        tournament={state.tournament}
        targetScore={state.targetScore}
        extraSalt={state.extraSalt}
        extraPepper={state.extraPepper}
        modifiers={state.modifiers}
        isHost={true}
        error={error}
        onNextRound={handleNextRound}
        onOpenNewGame={() => setNewGameOpen(true)}
        onOpenScoreboard={() => setScoreboardOpen(true)}
        onDraftRule={handleDraftRule}
      />

      {/* Mid-game Restart / New Game + Expansion Modal */}
      <NewGameModal
        open={newGameOpen}
        onClose={() => setNewGameOpen(false)}
        currentExtraSalt={state.extraSalt}
        currentExtraPepper={state.extraPepper}
        currentModifiers={state.modifiers}
        playerCount={state.players.length}
        error={error}
        onStartNewGame={handleStartNewGame}
      />

      {/* Room Leaderboard Modal */}
      <RoomScoreboardModal
        open={scoreboardOpen}
        onClose={() => setScoreboardOpen(false)}
        roomCode={state.roomCode}
        entries={state.scoreboard}
        isHost={true}
        onReset={handleResetScoreboard}
      />
    </main>
  );
}
