import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Calculator,
  Hand,
  Home as HomeIcon,
  Layers,
  Lock,
  OctagonX,
  RotateCcw,
  Sparkles,
  Swords,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import { socket } from '../socket';
import { bindAudioUnlock, isSoundMuted, playSound, setSoundMuted } from '../sound';
import { getActiveModifiers, getStreakBadgeClass } from '../modifiers';
import {
  BanterMessage,
  Card as CardType,
  PileId,
  PrivatePlayerState,
  SoundKind,
  canPairAsDuo,
  canPlayAsStarfishTrio,
} from '../types';
import { BlitzClock } from '../components/BlitzClock';
import { Card, CardBack } from '../components/Card';
import { RoomScoreboardModal } from '../components/RoomScoreboardModal';
import { ScoreModal } from '../components/ScoreModal';

function storageKey(code: string) {
  return `ssp_player_${code.toUpperCase()}`;
}

const AUTO_END_STORAGE_KEY = 'ssp_auto_end';
const AUTO_END_DELAY_MS = 900;

export function PlayerHand() {
  const { roomCode: rawCode = '' } = useParams<{ roomCode: string }>();
  const roomCode = rawCode.toUpperCase();

  const [playerName, setPlayerName] = useState('');
  const [joined, setJoined] = useState(false);
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [connected, setConnected] = useState(socket.connected);
  const [state, setState] = useState<PrivatePlayerState | null>(null);

  const [selectedCardIds, setSelectedCardIds] = useState<string[]>([]);
  const [keepChoiceId, setKeepChoiceId] = useState<string | null>(null);
  const [swapGiveCardId, setSwapGiveCardId] = useState<string | null>(null);
  const [confirmEndAction, setConfirmEndAction] = useState<'STOP' | 'LAST_CHANCE' | null>(null);
  const [showScoreSheet, setShowScoreSheet] = useState(false);
  const [scoreboardOpen, setScoreboardOpen] = useState(false);
  const [latestBanter, setLatestBanter] = useState<BanterMessage | null>(null);
  const [muted, setMuted] = useState(() => isSoundMuted());
  const [autoEnd, setAutoEnd] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(AUTO_END_STORAGE_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [autoEnding, setAutoEnding] = useState(false);

  useEffect(() => {
    bindAudioUnlock();
  }, []);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setSoundMuted(next);
  };

  const toggleAutoEnd = () => {
    setAutoEnd((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(AUTO_END_STORAGE_KEY, String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const scoreDialogRef = useRef<HTMLDialogElement>(null);
  const confirmDialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dlg = scoreDialogRef.current;
    if (!dlg) return;
    if (showScoreSheet && !dlg.open) dlg.showModal();
    else if (!showScoreSheet && dlg.open) dlg.close();
  }, [showScoreSheet]);

  useEffect(() => {
    const dlg = confirmDialogRef.current;
    if (!dlg) return;
    if (confirmEndAction && !dlg.open) dlg.showModal();
    else if (!confirmEndAction && dlg.open) dlg.close();
  }, [confirmEndAction]);

  // Listen to socket updates & auto-reconnect saved session for this room
  useEffect(() => {
    const attemptReconnect = () => {
      try {
        const saved = localStorage.getItem(storageKey(roomCode));
        if (!saved) return;
        const parsed = JSON.parse(saved) as { playerId: string; playerName: string };
        if (!parsed.playerId) return;
        setPlayerName(parsed.playerName ?? '');
        socket.emit(
          'player:joinRoom',
          { roomCode, playerName: parsed.playerName ?? 'Player', playerId: parsed.playerId },
          (res: { ok: boolean; playerId?: string; playerName?: string }) => {
            if (res?.ok && res.playerId) {
              setJoined(true);
              setJoinError(null);
            } else {
              // Room may have expired; clear stale token so player can join fresh
              localStorage.removeItem(storageKey(roomCode));
              setJoined(false);
            }
          }
        );
      } catch {
        // ignore bad JSON
      }
    };

    const onConnect = () => {
      setConnected(true);
      attemptReconnect();
    };
    const onDisconnect = () => setConnected(false);
    const onPrivateState = (priv: PrivatePlayerState) => {
      setState(priv);
      setJoined(true);
      setActionError(null);
    };
    const onSound = (payload: { sound: SoundKind }) => {
      if (payload?.sound) playSound(payload.sound);
    };
    const onBanter = (msg: BanterMessage) => {
      setLatestBanter(msg);
      setTimeout(() => {
        setLatestBanter((cur) => (cur?.id === msg.id ? null : cur));
      }, 4200);
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('player:privateState', onPrivateState);
    socket.on('game:sound', onSound);
    socket.on('game:banter', onBanter);

    if (socket.connected) {
      attemptReconnect();
    }

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('player:privateState', onPrivateState);
      socket.off('game:sound', onSound);
      socket.off('game:banter', onBanter);
    };
  }, [roomCode]);

  // Reset transient selections when hand or phase changes
  useEffect(() => {
    setSelectedCardIds((prev) =>
      prev.filter((id) => state?.hand.some((c) => c.id === id))
    );
  }, [state?.hand]);

  useEffect(() => {
    if (state?.turnPhase === 'KEEP_DRAWN' && state.pendingDrawChoices?.length === 2) {
      setKeepChoiceId((prev) =>
        prev && state.pendingDrawChoices!.some((c) => c.id === prev)
          ? prev
          : state.pendingDrawChoices![0].id
      );
    } else {
      setKeepChoiceId(null);
    }
  }, [state?.turnPhase, state?.pendingDrawChoices]);

  useEffect(() => {
    if (!actionError) return;
    const t = setTimeout(() => setActionError(null), 4000);
    return () => clearTimeout(t);
  }, [actionError]);

  const handleJoin = (e: FormEvent) => {
    e.preventDefault();
    const clean = playerName.trim();
    if (!clean) {
      setJoinError('Please enter your name.');
      return;
    }
    setJoining(true);
    setJoinError(null);
    socket.emit(
      'player:joinRoom',
      { roomCode, playerName: clean },
      (res: { ok: boolean; playerId?: string; playerName?: string; error?: string }) => {
        setJoining(false);
        if (res?.ok && res.playerId) {
          localStorage.setItem(
            storageKey(roomCode),
            JSON.stringify({ playerId: res.playerId, playerName: res.playerName ?? clean })
          );
          setJoined(true);
        } else {
          setJoinError(res?.error ?? 'Could not join room.');
        }
      }
    );
  };

  const emitAction = (event: string, payload?: Record<string, unknown>) => {
    setActionError(null);
    const cb = (res: { ok: boolean; error?: string }) => {
      if (!res?.ok && res?.error) {
        setActionError(res.error);
      }
    };
    if (payload) {
      socket.emit(event, payload, cb);
    } else {
      socket.emit(event, cb);
    }
  };

  // Determine which cards in hand have at least one valid pairable partner
  const allowRodeo = Boolean(state?.waterRodeoActive);
  const pairableIds = useMemo(() => {
    const ids = new Set<string>();
    const hand = state?.hand ?? [];
    let hasValidDuo = false;
    for (let i = 0; i < hand.length; i++) {
      for (let j = i + 1; j < hand.length; j++) {
        if (canPairAsDuo(hand[i], hand[j], allowRodeo)) {
          ids.add(hand[i].id);
          ids.add(hand[j].id);
          hasValidDuo = true;
        }
      }
    }
    if (hasValidDuo) {
      for (const c of hand) {
        if (c.type === 'starfish') ids.add(c.id);
      }
    }
    return ids;
  }, [state?.hand, allowRodeo]);

  const hasStarfishInHand = useMemo(
    () => (state?.hand ?? []).some((c) => c.type === 'starfish'),
    [state?.hand]
  );

  const selectedDuoKind = useMemo(() => {
    if (!state) return null;
    if (selectedCardIds.length === 2) {
      const c1 = state.hand.find((c) => c.id === selectedCardIds[0]);
      const c2 = state.hand.find((c) => c.id === selectedCardIds[1]);
      if (!c1 || !c2) return null;
      return canPairAsDuo(c1, c2, allowRodeo);
    }
    if (selectedCardIds.length === 3) {
      const cards = selectedCardIds
        .map((id) => state.hand.find((c) => c.id === id))
        .filter((c): c is CardType => Boolean(c));
      return canPlayAsStarfishTrio(cards, allowRodeo);
    }
    return null;
  }, [selectedCardIds, state, allowRodeo]);

  const isStarfishTrioSelected = selectedCardIds.length === 3 && Boolean(selectedDuoKind);

  const shouldAutoEnd = Boolean(
    autoEnd &&
      connected &&
      state &&
      state.status === 'PLAYING' &&
      state.isMyTurn &&
      state.turnPhase === 'PLAY' &&
      state.canPass &&
      pairableIds.size === 0 &&
      !state.canActivateCoralReef &&
      !state.canEndRound &&
      !confirmEndAction
  );

  // Auto-end turn after a brief beat when Auto-End is enabled and no playable actions remain
  useEffect(() => {
    if (!shouldAutoEnd) {
      setAutoEnding(false);
      return;
    }
    setAutoEnding(true);
    const timer = window.setTimeout(() => {
      setAutoEnding(false);
      socket.emit('player:endTurn', { action: 'PASS' }, (res: { ok: boolean; error?: string }) => {
        if (!res?.ok && res?.error) {
          setActionError(res.error);
        }
      });
    }, AUTO_END_DELAY_MS);
    return () => {
      window.clearTimeout(timer);
      setAutoEnding(false);
    };
  }, [shouldAutoEnd]);

  const handleTapCardInHand = (card: CardType) => {
    if (!state?.isMyTurn || state.turnPhase !== 'PLAY') return;
    setSelectedCardIds((prev) => {
      if (prev.includes(card.id)) return prev.filter((id) => id !== card.id);
      const maxSelect = hasStarfishInHand ? 3 : 2;
      if (prev.length >= maxSelect) {
        return [...prev.slice(1), card.id];
      }
      return [...prev, card.id];
    });
  };

  const handlePlaySelectedDuo = () => {
    if ((selectedCardIds.length !== 2 && selectedCardIds.length !== 3) || !selectedDuoKind) return;
    emitAction('player:playDuo', { cardIds: [...selectedCardIds] });
    setSelectedCardIds([]);
  };

  const handleKeepAndDiscard = (pile: PileId) => {
    if (!keepChoiceId) return;
    emitAction('player:keepDrawnCard', { keepCardId: keepChoiceId, discardPile: pile });
  };

  // JOIN SCREEN
  if (!joined || !state) {
    return (
      <main className="min-h-[100dvh] ocean-felt flex flex-col items-center justify-center px-5 py-8">
        <div className="w-full max-w-sm rounded-3xl border border-white/20 bg-white/10 p-6 backdrop-blur-md shadow-paper">
          <div className="flex items-center justify-between">
            <span className="rounded-xl bg-amber-400/20 px-3 py-1 font-display text-sm font-bold tracking-[0.2em] text-amber-300">
              ROOM {roomCode}
            </span>
            <Link
              to="/"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 text-white hover:bg-white/20"
              aria-label="Back to home"
            >
              <HomeIcon className="h-4 w-4" />
            </Link>
          </div>

          <h1 className="mt-5 font-display text-3xl font-bold text-white">
            Join Sea Salt &amp; Paper
          </h1>
          <p className="mt-1 text-sm text-sky-100/80">
            Pick your player name to claim a seat at the table.
          </p>

          <form onSubmit={handleJoin} className="mt-5 flex flex-col gap-3">
            <label htmlFor="player-name" className="text-xs font-bold uppercase tracking-wider text-sky-200">
              Your Name
            </label>
            <input
              id="player-name"
              type="text"
              autoFocus
              maxLength={18}
              placeholder="e.g. Marina"
              value={playerName}
              onChange={(e) => setPlayerName(e.target.value)}
              className="min-h-[52px] rounded-2xl border border-white/25 bg-slate-950/45 px-4 text-lg font-bold text-white placeholder:text-slate-400/70 focus:border-sky-300 focus:outline-none focus:ring-2 focus:ring-sky-300/40"
            />

            {joinError && (
              <p className="rounded-xl border border-rose-400/40 bg-rose-500/20 px-3 py-2 text-sm text-rose-100">
                {joinError}
              </p>
            )}

            <button
              type="submit"
              disabled={joining || !playerName.trim()}
              className="mt-1 min-h-[54px] rounded-2xl bg-gradient-to-r from-amber-400 to-orange-400 px-6 py-3 font-display text-xl font-bold text-slate-950 shadow-lg transition hover:brightness-110 active:scale-[0.98] disabled:opacity-45"
            >
              {joining ? 'Joining...' : 'Join Table'}
            </button>
          </form>
        </div>
      </main>
    );
  }

  const lobbyActiveMods = getActiveModifiers(state.modifiers);

  // LOBBY WAITING SCREEN
  if (state.status === 'LOBBY') {
    return (
      <main className="min-h-[100dvh] ocean-felt flex flex-col items-center justify-center px-5 py-8 text-center">
        <div className="w-full max-w-sm rounded-3xl border border-white/20 bg-white/10 p-6 backdrop-blur-md shadow-paper">
          <div
            className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl text-5xl shadow-lg ring-4 ring-white/30"
            style={{ backgroundColor: state.avatarColor }}
          >
            {state.avatar}
          </div>
          <h1 className="mt-4 font-display text-3xl font-bold text-white">{state.name}</h1>
          <p className="mt-1 text-sm font-semibold text-emerald-300">
            Joined Room {state.roomCode} • Target {state.targetScore} pts
          </p>
          <div className="mt-2 flex flex-wrap justify-center gap-1.5">
            {state.extraSalt && (
              <span className="inline-flex rounded-full bg-amber-400/20 px-2.5 py-1 text-[11px] font-black uppercase tracking-wider text-amber-200 ring-1 ring-amber-300/40">
                Extra Salt
              </span>
            )}
            {state.extraPepper && (
              <span className="inline-flex rounded-full bg-rose-500/25 px-2.5 py-1 text-[11px] font-black uppercase tracking-wider text-rose-200 ring-1 ring-rose-300/40">
                Extra Pepper
              </span>
            )}
            {lobbyActiveMods.map((mod) => (
              <span
                key={mod.key}
                className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-black uppercase tracking-wider ring-1 ${mod.pillClass}`}
              >
                {mod.emoji} {mod.shortLabel}
              </span>
            ))}
          </div>

          <div className="mt-5 rounded-2xl border border-white/15 bg-slate-950/35 p-4 text-left">
            <div className="text-xs font-bold uppercase tracking-wider text-sky-200 mb-2">
              Seated Players ({state.playersSummary.length}/4)
            </div>
            <ul className="space-y-2">
              {state.playersSummary.map((p) => (
                <li key={p.id} className="flex items-center gap-2.5 text-sm font-bold text-white">
                  <span
                    className="flex h-8 w-8 items-center justify-center rounded-xl text-base"
                    style={{ backgroundColor: p.avatarColor }}
                  >
                    {p.avatar}
                  </span>
                  <span className="truncate">{p.name}</span>
                  {p.isBot && (
                    <span className="ml-auto rounded-md bg-cyan-400/25 px-2 py-0.5 text-[10px] font-black uppercase text-cyan-200">
                      AI
                    </span>
                  )}
                  {p.id === state.playerId && (
                    <span className="ml-auto rounded-md bg-sky-400/25 px-2 py-0.5 text-[10px] uppercase text-sky-200">
                      You
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>

          <p className="mt-5 text-sm text-sky-100/80">
            Look up at the Host screen — waiting for the host to start the game!
          </p>
          {state.scoreboard.some((e) => e.gamesPlayed > 0 || e.totalPoints > 0) && (
            <button
              type="button"
              onClick={() => setScoreboardOpen(true)}
              className="mt-4 inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-2xl border border-amber-300/35 bg-amber-400/15 px-4 py-2 text-xs font-bold text-amber-200"
            >
              View Room Scoreboard
            </button>
          )}
        </div>
        <RoomScoreboardModal
          open={scoreboardOpen}
          onClose={() => setScoreboardOpen(false)}
          roomCode={state.roomCode}
          entries={state.scoreboard}
          isHost={false}
        />
      </main>
    );
  }

  const b = state.scoreBreakdown;
  const discardCardChoice =
    keepChoiceId && state.pendingDrawChoices
      ? state.pendingDrawChoices.find((c) => c.id !== keepChoiceId) ?? null
      : null;

  const isPlayPhase = state.isMyTurn && state.turnPhase === 'PLAY';
  const isDrawPhase = state.isMyTurn && state.turnPhase === 'DRAW';
  const isKeepPhase = state.isMyTurn && state.turnPhase === 'KEEP_DRAWN';
  const isCrabPickPile = state.isMyTurn && state.turnPhase === 'CRAB_PICK_PILE';
  const isCrabPickCard = state.isMyTurn && state.turnPhase === 'CRAB_PICK_CARD';
  const isStealTarget = state.isMyTurn && state.turnPhase === 'SHARK_SWIMMER_TARGET';
  const isStealPickCard = state.isMyTurn && state.turnPhase === 'SHARK_SWIMMER_PICK_CARD';
  const isLobsterPick = state.isMyTurn && state.turnPhase === 'LOBSTER_PICK_CARD';
  const isAngelfishPick = state.isMyTurn && state.turnPhase === 'ANGELFISH_PICK';
  const isRodeoSwimmer = state.isMyTurn && state.turnPhase === 'RODEO_SWIMMER_SWAP';
  const isRodeoShark = state.isMyTurn && state.turnPhase === 'RODEO_SHARK_STEAL';
  const firstShellInHand = state.hand.find((c) => c.type === 'shell') ?? null;
  const selectedShellInHand =
    state.hand.find((c) => c.type === 'shell' && selectedCardIds.includes(c.id)) ?? null;
  const coralReefShell = selectedShellInHand ?? firstShellInHand;
  const shieldedOpponents = state.playersSummary.filter(
    (p) => p.id !== state.playerId && p.hasCoralShield
  );

  return (
    <div className="min-h-[100dvh] ocean-felt flex flex-col justify-between pb-[132px]">
      {/* Fixed/Sticky Top Status Bar */}
      <header className="sticky top-0 z-30 border-b border-white/15 bg-[#08203A]/95 backdrop-blur-md safe-top px-3.5 pb-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xl shadow"
              style={{ backgroundColor: state.avatarColor }}
            >
              {state.avatar}
            </span>
            <div className="min-w-0">
              <div className="font-display text-base font-bold leading-tight text-white truncate">
                {state.name}
              </div>
              <div className="text-[11px] font-semibold text-sky-200/85">
                Total {state.totalScore}/{state.targetScore} • R{state.roundNumber}
              </div>
              {lobbyActiveMods.length > 0 && (
                <div className="mt-0.5 flex flex-wrap gap-1">
                  {lobbyActiveMods.map((mod) => (
                    <span
                      key={mod.key}
                      className={`rounded px-1 py-0.5 text-[9px] font-black uppercase ring-1 ${mod.pillClass}`}
                    >
                      {mod.emoji} {mod.shortLabel}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {state.suddenDeathActive && (
              <span className="animate-pulse-gentle rounded-lg bg-red-600/90 px-2 py-1 text-[10px] font-black uppercase text-amber-200 ring-1 ring-red-300/60">
                💣 OT
              </span>
            )}
            {state.modifiers.blitzSeconds > 0 && state.turnDeadlineAt && state.isMyTurn && (
              <BlitzClock
                deadlineAt={state.turnDeadlineAt}
                totalSeconds={state.modifiers.blitzSeconds}
                playAudio={true}
                compact={true}
              />
            )}
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
              className="flex min-h-[42px] min-w-[42px] items-center justify-center rounded-2xl border border-white/15 bg-white/10 text-sky-100 active:scale-95"
            >
              {muted ? <VolumeX className="h-4 w-4 text-slate-300" /> : <Volume2 className="h-4 w-4 text-emerald-300" />}
            </button>
            <button
              type="button"
              onClick={() => setShowScoreSheet(true)}
              className="flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-2xl border border-amber-300/45 bg-amber-400/20 px-3 py-1.5 text-amber-200 active:scale-95"
              aria-label="Open live score breakdown"
            >
              <Calculator className="h-4 w-4" />
              <span className="font-display text-lg font-bold leading-none text-white">
                {state.currentCalculatedScore}
              </span>
              <span className="text-[10px] font-bold uppercase text-amber-200">pts</span>
            </button>
          </div>
        </div>

        {/* Turn Banner */}
        <div
          className={`mt-2 flex items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold uppercase tracking-wider ${
            !connected
              ? 'bg-amber-600/90 text-white'
              : state.isLocked
                ? 'bg-rose-600/80 text-white'
                : state.isMyTurn
                  ? state.lastChanceCallerId
                    ? 'bg-rose-500 text-white animate-pulse-gentle'
                    : 'bg-emerald-400 text-slate-950'
                  : 'bg-slate-800/90 text-slate-300'
          }`}
        >
          {!connected ? (
            <>
              <WifiOff className="h-3.5 w-3.5" /> Reconnecting...
            </>
          ) : state.isLocked ? (
            <>
              <Lock className="h-3.5 w-3.5" /> Hand Locked — Last Chance Active
            </>
          ) : state.isMyTurn ? (
            state.lastChanceCallerId ? (
              <>
                <AlertTriangle className="h-3.5 w-3.5" /> Your Final Turn (Last Chance!)
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5" /> Your Turn
                {state.extraTurnPending && ' • +1 Boat Turn Ready!'}
              </>
            )
          ) : (
            <>Waiting for {state.currentTurnPlayerName ?? 'player'}...</>
          )}
        </div>
      </header>

      {/* Middle Contextual Action Area */}
      <main className="flex-1 flex flex-col gap-3 px-3.5 pt-3">
        {/* Live table banter speech bubble */}
        <AnimatePresence>
          {latestBanter && (
            <motion.div
              key={latestBanter.id}
              initial={{ opacity: 0, y: -6, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4, scale: 0.95 }}
              className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-900 shadow-lg"
            >
              <span
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-sm"
                style={{ backgroundColor: latestBanter.avatarColor }}
              >
                {latestBanter.avatar}
              </span>
              <span className="min-w-0">
                <span className="font-black text-slate-600">{latestBanter.name}:</span>{' '}
                &ldquo;{latestBanter.text}&rdquo;
              </span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Error / Feedback notices */}
        <AnimatePresence>
          {actionError && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="rounded-xl border border-rose-300/60 bg-rose-600/85 px-3 py-2 text-xs font-bold text-white"
            >
              {actionError}
            </motion.div>
          )}
          {state.lastActionNotice && !actionError && (
            <motion.div
              key={state.lastActionNotice}
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-xl border border-sky-300/30 bg-sky-500/20 px-3 py-2 text-xs font-semibold text-sky-100"
            >
              {state.lastActionNotice}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Private Secret Bounty Mission (only visible to this player!) */}
        {state.secretBounty && (
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-indigo-300/45 bg-indigo-950/65 px-3 py-2 text-xs text-indigo-100 shadow-lg">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-lg shrink-0" aria-hidden="true">{state.secretBounty.emoji}</span>
              <div className="min-w-0">
                <div className="font-black uppercase tracking-wider text-[9px] text-indigo-300">
                  Secret Bounty • Keep Hidden!
                </div>
                <div className="font-bold text-white leading-tight truncate">
                  {state.secretBounty.title}: <span className="font-normal text-indigo-100">{state.secretBounty.description}</span>
                </div>
              </div>
            </div>
            <span className="shrink-0 rounded-lg bg-amber-400/25 px-2 py-0.5 font-display text-xs font-black text-amber-200">
              +{state.secretBounty.bonus}
            </span>
          </div>
        )}

        {/* Active Streak Badges */}
        {state.streaks?.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {state.streaks.map((badge) => (
              <span
                key={badge.id}
                title={badge.description}
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-black uppercase ring-1 ${getStreakBadgeClass(badge.tone)}`}
              >
                <span aria-hidden="true">{badge.emoji}</span>
                {badge.title}
              </span>
            ))}
          </div>
        )}

        {/* Active Extra Pepper Event Chips */}
        {state.extraPepper && (state.activeRoundEvent || state.personalEvent) && (
          <div className="flex flex-col gap-1.5">
            {state.activeRoundEvent && (
              <div
                className="flex items-center gap-2 rounded-xl border border-white/20 px-3 py-1.5 text-xs text-white shadow"
                style={{ backgroundColor: `${state.activeRoundEvent.color}CC` }}
              >
                <span className="text-base">{state.activeRoundEvent.emoji}</span>
                <span className="font-bold truncate">
                  {state.activeRoundEvent.name}:{' '}
                  <span className="font-medium opacity-95">{state.activeRoundEvent.summary}</span>
                </span>
              </div>
            )}
            {state.personalEvent && (
              <div
                className="flex items-center gap-2 rounded-xl border border-white/20 px-3 py-1.5 text-xs text-white shadow"
                style={{ backgroundColor: `${state.personalEvent.color}AA` }}
              >
                <span className="text-base">{state.personalEvent.emoji}</span>
                <span className="font-bold truncate">
                  Your Event ({state.personalEvent.name}):{' '}
                  <span className="font-medium opacity-95">{state.personalEvent.summary}</span>
                </span>
              </div>
            )}
          </div>
        )}

        {/* Active Coral Reef Shield status on player's own phone */}
        {state.hasCoralShield && (
          <div className="flex items-center gap-2 rounded-2xl border border-rose-300/60 bg-rose-500/25 px-3 py-2 text-xs font-bold text-rose-50 shadow">
            <span aria-hidden="true" className="text-base">🪸</span>
            <span>Coral Reef Shield Active — Steals &amp; swaps are blocked this round!</span>
          </div>
        )}

        {/* CORAL REEF SHIELD ACTION (works in DRAW or PLAY phase!) */}
        {state.canActivateCoralReef && coralReefShell && (
          <button
            type="button"
            onClick={() => {
              emitAction('player:activateCoralReef', { shellCardId: coralReefShell.id });
              setSelectedCardIds((prev) => prev.filter((id) => id !== coralReefShell.id));
            }}
            className="animate-pulse-gentle flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-rose-300/80 bg-gradient-to-r from-rose-500/35 to-pink-500/30 px-4 py-2.5 text-xs font-extrabold text-white shadow-lg active:scale-[0.98]"
          >
            🪸 Coral Reef: Hide {coralReefShell.color} Shell (0 pts) to Block Steals
          </button>
        )}

        {/* PHASE 1: DRAW */}
        {isDrawPhase && state.jellyfishRestricted && (
          <section className="rounded-3xl border border-fuchsia-300/60 bg-fuchsia-950/75 p-5 shadow-2xl text-center">
            <h2 className="font-display text-2xl font-bold text-white">
              🪼 Stung by a Jellyfish!
            </h2>
            <p className="mt-1.5 text-sm text-fuchsia-100/90">
              On this turn you can <strong>only</strong> draw the top card of the deck straight into your hand. No duos or STOP allowed.
            </p>
            <button
              type="button"
              onClick={() => emitAction('player:drawFromDeck')}
              className="mt-4 inline-flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-fuchsia-400 to-pink-400 px-6 py-3 font-display text-lg font-bold text-slate-950 shadow-lg active:scale-95"
            >
              Draw 1 Card &amp; End Turn ({state.deckCount} left)
            </button>
          </section>
        )}

        {isDrawPhase && !state.jellyfishRestricted && (
          <section className="rounded-3xl border border-emerald-300/40 bg-emerald-500/10 p-4 shadow-paper">
            <h2 className="font-display text-lg font-bold text-white text-center">
              Step 1: Draw a Card
            </h2>
            <p className="mt-0.5 text-center text-xs text-emerald-100/85">
              Draw 2 from the deck (keep 1) or take the top card of a discard pile.
            </p>

            <div className="mt-4 grid grid-cols-3 gap-2.5 items-start">
              {/* Discard A */}
              <div className="flex flex-col items-center gap-1.5">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-sky-200">
                  Pile A ({state.discardACount})
                </span>
                {state.discardA ? (
                  <Card
                    card={state.discardA}
                    size="sm"
                    onClick={() => emitAction('player:drawFromDiscard', { pile: 'A' })}
                  />
                ) : (
                  <div className="flex h-[116px] w-[80px] items-center justify-center rounded-xl border-2 border-dashed border-white/25 text-[10px] font-bold uppercase text-white/40">
                    Empty
                  </div>
                )}
              </div>

              {/* Deck */}
              <div className="flex flex-col items-center gap-1.5">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                  Deck (2→1)
                </span>
                <CardBack
                  size="sm"
                  count={state.deckCount}
                  label="DRAW"
                  onClick={() => emitAction('player:drawFromDeck')}
                />
              </div>

              {/* Discard B */}
              <div className="flex flex-col items-center gap-1.5">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-sky-200">
                  Pile B ({state.discardBCount})
                </span>
                {state.discardB ? (
                  <Card
                    card={state.discardB}
                    size="sm"
                    onClick={() => emitAction('player:drawFromDiscard', { pile: 'B' })}
                  />
                ) : (
                  <div className="flex h-[116px] w-[80px] items-center justify-center rounded-xl border-2 border-dashed border-white/25 text-[10px] font-bold uppercase text-white/40">
                    Empty
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* PHASE 1B: KEEP 1 OF 2 DRAWN CARDS */}
        {isKeepPhase && state.pendingDrawChoices && (
          <section className="rounded-3xl border border-amber-300/60 bg-slate-900/90 p-4 shadow-2xl">
            <h2 className="font-display text-xl font-bold text-white text-center">
              Tap the Card to KEEP
            </h2>
            <p className="mt-0.5 text-center text-xs text-sky-200/85">
              The other card will be placed face-up on the discard pile you choose.
            </p>

            <div className="mt-4 flex items-center justify-center gap-4">
              {state.pendingDrawChoices.map((card) => (
                <div key={card.id} className="flex flex-col items-center gap-1.5">
                  <Card
                    card={card}
                    size="md"
                    selected={keepChoiceId === card.id}
                    onClick={() => setKeepChoiceId(card.id)}
                  />
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${
                      keepChoiceId === card.id
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-white/10 text-slate-300'
                    }`}
                  >
                    {keepChoiceId === card.id ? 'Keep' : 'Discard'}
                  </span>
                </div>
              ))}
            </div>

            {discardCardChoice && (
              <div className="mt-4">
                <div className="text-center text-xs font-bold text-sky-100 mb-2">
                  Send <span className="text-amber-300">{discardCardChoice.color} {discardCardChoice.label}</span> to:
                </div>
                {state.mustDiscardToPile && (
                  <p className="mb-2 text-center text-[11px] font-bold text-amber-200">
                    Pile {state.mustDiscardToPile} is empty — you must discard there!
                  </p>
                )}
                <div className="grid grid-cols-2 gap-2.5">
                  {(['A', 'B'] as PileId[]).map((pile) => {
                    const blocked = Boolean(state.mustDiscardToPile && state.mustDiscardToPile !== pile);
                    const top = pile === 'A' ? state.discardA : state.discardB;
                    return (
                      <button
                        key={pile}
                        type="button"
                        disabled={blocked}
                        onClick={() => handleKeepAndDiscard(pile)}
                        className="flex min-h-[52px] flex-col items-center justify-center rounded-2xl border border-sky-300/40 bg-sky-500/20 px-3 py-2 text-sm font-bold text-white transition active:scale-95 disabled:opacity-35 disabled:cursor-not-allowed"
                      >
                        <span>Discard Pile {pile}</span>
                        <span className="text-[10px] font-normal text-sky-200 truncate max-w-full">
                          {top ? `On top: ${top.label}` : 'Currently empty'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        )}

        {/* CRAB SUB-STATE 1: PICK PILE */}
        {isCrabPickPile && (
          <section className="rounded-3xl border border-sky-300/60 bg-slate-900/90 p-4 shadow-2xl">
            <h2 className="font-display text-xl font-bold text-white text-center">
              🦀 Crab Pair — Choose a Pile
            </h2>
            <p className="mt-1 text-center text-xs text-sky-200/85">
              Peek through all cards in one discard pile and take 1 into your hand.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-3">
              {(['A', 'B'] as PileId[]).map((pile) => {
                const count = pile === 'A' ? state.discardACount : state.discardBCount;
                return (
                  <button
                    key={pile}
                    type="button"
                    disabled={count === 0}
                    onClick={() => emitAction('player:selectCrabPile', { pile })}
                    className="flex min-h-[76px] flex-col items-center justify-center gap-1 rounded-2xl border border-sky-300/50 bg-sky-500/25 px-4 py-3 font-display text-xl font-bold text-white active:scale-95 disabled:opacity-35"
                  >
                    <Layers className="h-5 w-5 text-amber-300" />
                    Pile {pile}
                    <span className="font-sans text-xs font-semibold text-sky-200">
                      {count} card{count === 1 ? '' : 's'}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* CRAB SUB-STATE 2: PICK CARD FROM PILE */}
        {isCrabPickCard && state.pendingCrabPile && state.pendingDiscardPileChoices && (
          <section className="rounded-3xl border border-sky-300/60 bg-slate-900/95 p-4 shadow-2xl">
            <h2 className="font-display text-xl font-bold text-white text-center">
              🦀 Take 1 Card from Pile {state.pendingCrabPile}
            </h2>
            <p className="mt-0.5 text-center text-xs text-sky-200/80">
              Showing all {state.pendingDiscardPileChoices.length} cards (top card first).
            </p>
            <div className="hand-scroll mt-4 flex gap-2.5 overflow-x-auto pb-2 pt-2">
              {state.pendingDiscardPileChoices.map((card) => (
                <Card
                  key={card.id}
                  card={card}
                  size="sm"
                  onClick={() =>
                    emitAction('player:resolveCrab', {
                      pile: state.pendingCrabPile!,
                      chosenCardId: card.id,
                    })
                  }
                />
              ))}
            </div>
          </section>
        )}

        {/* SHARK + SWIMMER SUB-STATE 1: PICK VICTIM */}
        {isStealTarget && state.eligibleStealTargets && (
          <section className="rounded-3xl border border-purple-300/60 bg-slate-900/95 p-4 shadow-2xl">
            <h2 className="font-display text-xl font-bold text-white text-center flex items-center justify-center gap-2">
              <Swords className="h-5 w-5 text-purple-300" />
              Choose an Opponent
            </h2>
            <p className="mt-1 text-center text-xs text-purple-100/80">
              Pick a player — then choose a secret card from their hand!
            </p>
            <div className="mt-4 flex flex-col gap-2.5">
              {state.eligibleStealTargets.map((target) => (
                <button
                  key={target.id}
                  type="button"
                  onClick={() =>
                    emitAction('player:selectStealTarget', { targetPlayerId: target.id })
                  }
                  className="flex min-h-[60px] items-center justify-between rounded-2xl border border-purple-300/40 bg-purple-500/20 px-4 py-2.5 text-left transition active:scale-[0.98]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="flex h-10 w-10 items-center justify-center rounded-xl text-2xl"
                      style={{ backgroundColor: target.avatarColor }}
                    >
                      {target.avatar}
                    </span>
                    <span className="font-display text-lg font-bold text-white truncate">
                      {target.name}
                    </span>
                  </div>
                  <span className="rounded-xl bg-white/15 px-3 py-1 text-xs font-bold text-purple-100">
                    {target.cardCount} card{target.cardCount === 1 ? '' : 's'}
                  </span>
                </button>
              ))}
              {shieldedOpponents.map((opp) => (
                <div
                  key={opp.id}
                  className="flex min-h-[48px] items-center justify-between rounded-2xl border border-rose-300/30 bg-rose-500/10 px-4 py-2 text-xs text-rose-100/85 opacity-80"
                >
                  <span className="font-bold">{opp.avatar} {opp.name}</span>
                  <span className="font-black uppercase tracking-wider text-[10px]">
                    🪸 Shielded (Blocked)
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* SHARK + SWIMMER SUB-STATE 2: PICK A HIDDEN CARD FROM TARGET'S HAND */}
        {isStealPickCard && state.pendingStealTarget && state.pendingStealCardSlots && (
          <section className="rounded-3xl border border-purple-300/70 bg-gradient-to-b from-purple-950/95 to-slate-900/95 p-4 shadow-2xl">
            <h2 className="font-display text-xl font-bold text-white text-center flex items-center justify-center gap-2">
              <span aria-hidden="true">🦈</span>
              Steal from {state.pendingStealTarget.avatar} {state.pendingStealTarget.name}
            </h2>
            <p className="mt-1 text-center text-xs text-purple-100/85">
              Tap one face-down card to snatch it into your hand! ({state.pendingStealCardSlots.length} shuffled)
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-3 py-1">
              {state.pendingStealCardSlots.map((slot, idx) => {
                const tilt =
                  state.pendingStealCardSlots!.length > 1
                    ? (idx - (state.pendingStealCardSlots!.length - 1) / 2) * 3
                    : 0;
                return (
                  <motion.div
                    key={slot.token}
                    initial={{ opacity: 0, y: 12, scale: 0.9 }}
                    animate={{ opacity: 1, y: 0, scale: 1, rotate: Math.max(-10, Math.min(10, tilt)) }}
                    transition={{ delay: idx * 0.04, type: 'spring', stiffness: 280, damping: 20 }}
                  >
                    <CardBack
                      size="sm"
                      count={slot.slotNumber}
                      label="PICK"
                      onClick={() =>
                        emitAction('player:resolveSharkSwimmer', {
                          targetPlayerId: state.pendingStealTarget!.id,
                          stealToken: slot.token,
                        })
                      }
                      className="ring-2 ring-purple-300/70 hover:ring-amber-300"
                    />
                  </motion.div>
                );
              })}
            </div>
          </section>
        )}

        {/* LOBSTER + CRAB SUB-STATE: PICK 1 OF TOP 5 CARDS */}
        {isLobsterPick && state.pendingLobsterChoices && (
          <section className="rounded-3xl border border-orange-300/70 bg-slate-900/95 p-4 shadow-2xl">
            <h2 className="font-display text-xl font-bold text-white text-center">
              🦞 Lobster + Crab — Pick 1 Card
            </h2>
            <p className="mt-0.5 text-center text-xs text-orange-100/85">
              Top {state.pendingLobsterChoices.length} cards from the deck. The rest shuffle back!
            </p>
            <div className="hand-scroll mt-4 flex gap-2.5 overflow-x-auto pb-2 pt-2">
              {state.pendingLobsterChoices.map((card) => (
                <Card
                  key={card.id}
                  card={card}
                  size="sm"
                  onClick={() =>
                    emitAction('player:resolveLobster', { chosenCardId: card.id })
                  }
                />
              ))}
            </div>
          </section>
        )}

        {/* WATER RODEO: SWIMMER + SWIMMER SWAP */}
        {isRodeoSwimmer && !state.pendingStealTarget && state.eligibleStealTargets && (
          <section className="rounded-3xl border border-violet-300/70 bg-slate-900/95 p-4 shadow-2xl">
            <h2 className="font-display text-xl font-bold text-white text-center">
              🤠 Water Rodeo Swap — Pick Opponent
            </h2>
            <div className="mt-3 flex flex-col gap-2">
              {state.eligibleStealTargets.map((target) => (
                <button
                  key={target.id}
                  type="button"
                  onClick={() => {
                    setSwapGiveCardId(null);
                    emitAction('player:selectStealTarget', { targetPlayerId: target.id });
                  }}
                  className="flex min-h-[56px] items-center justify-between rounded-2xl border border-violet-300/40 bg-violet-500/20 px-4 py-2 text-left active:scale-[0.98]"
                >
                  <span className="font-display text-lg font-bold text-white">
                    {target.avatar} {target.name}
                  </span>
                  <span className="text-xs font-bold text-violet-100">
                    {target.cardCount} cards
                  </span>
                </button>
              ))}
              {shieldedOpponents.map((opp) => (
                <div
                  key={opp.id}
                  className="flex min-h-[44px] items-center justify-between rounded-2xl border border-rose-300/30 bg-rose-500/10 px-4 py-2 text-xs text-rose-100/85 opacity-80"
                >
                  <span className="font-bold">{opp.avatar} {opp.name}</span>
                  <span className="font-black uppercase tracking-wider text-[10px]">
                    🪸 Shielded (Blocked)
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        {isRodeoSwimmer && state.pendingStealTarget && state.pendingStealCardSlots && (
          <section className="rounded-3xl border border-violet-300/70 bg-slate-900/95 p-4 shadow-2xl">
            <h2 className="font-display text-lg font-bold text-white text-center">
              🤠 Swap with {state.pendingStealTarget.avatar} {state.pendingStealTarget.name}
            </h2>
            <p className="mt-1 text-center text-xs text-violet-100/85">
              1) Select your card to give • 2) Tap their hidden card to take
            </p>
            <div className="hand-scroll mt-3 flex gap-2 overflow-x-auto pb-2 pt-3">
              {state.hand.map((card) => (
                <Card
                  key={card.id}
                  card={card}
                  size="sm"
                  selected={swapGiveCardId === card.id}
                  onClick={() => setSwapGiveCardId(card.id)}
                />
              ))}
            </div>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              {state.pendingStealCardSlots.map((slot) => (
                <CardBack
                  key={slot.token}
                  size="sm"
                  count={slot.slotNumber}
                  label="TAKE"
                  disabled={!swapGiveCardId}
                  onClick={() => {
                    if (!swapGiveCardId) return;
                    emitAction('player:resolveWaterRodeoSwimmer', {
                      giveCardId: swapGiveCardId,
                      stealToken: slot.token,
                    });
                    setSwapGiveCardId(null);
                  }}
                />
              ))}
            </div>
          </section>
        )}

        {/* WATER RODEO: SHARK + SHARK STEAL A PLAYED DUO */}
        {isRodeoShark && state.eligibleStealTargets && (
          <section className="rounded-3xl border border-purple-300/70 bg-slate-900/95 p-4 shadow-2xl">
            <h2 className="font-display text-xl font-bold text-white text-center">
              🤠 Steal a Played Duo Pair!
            </h2>
            <div className="mt-3 space-y-3">
              {state.eligibleStealTargets.map((target) => (
                <div key={target.id} className="rounded-2xl bg-white/5 p-3">
                  <div className="text-sm font-bold text-white mb-2">
                    {target.avatar} {target.name}
                  </div>
                  <div className="hand-scroll flex gap-2 overflow-x-auto pb-1">
                    {(target.playedDuos ?? []).map((duo) => (
                      <button
                        key={duo.id}
                        type="button"
                        onClick={() =>
                          emitAction('player:resolveWaterRodeoShark', {
                            targetPlayerId: target.id,
                            duoId: duo.id,
                          })
                        }
                        className="relative flex items-center -space-x-6 rounded-xl bg-white/10 p-1 ring-2 ring-purple-300/60 active:scale-95 shrink-0"
                      >
                        {duo.cards.map((c) => (
                          <Card key={c.id} card={c} size="xs" />
                        ))}
                        {duo.isTrio && (
                          <span className="absolute -bottom-1 right-0 rounded bg-amber-300 px-1 text-[8px] font-black text-slate-950">
                            +3
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
              {shieldedOpponents.map((opp) => (
                <div
                  key={opp.id}
                  className="flex min-h-[44px] items-center justify-between rounded-2xl border border-rose-300/30 bg-rose-500/10 px-4 py-2 text-xs text-rose-100/85 opacity-80"
                >
                  <span className="font-bold">{opp.avatar} {opp.name}</span>
                  <span className="font-black uppercase tracking-wider text-[10px]">
                    🪸 Shielded (Blocked)
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ANGELFISH SUB-STATE */}
        {isAngelfishPick && (
          <section className="rounded-3xl border border-sky-300/70 bg-slate-900/95 p-4 shadow-2xl text-center">
            <h2 className="font-display text-xl font-bold text-white">
              🐠 Angelfish Match!
            </h2>
            <p className="mt-0.5 text-xs text-sky-200/85">
              Both discard piles match color — take 1 top card or skip.
            </p>
            <div className="mt-4 flex justify-center gap-4">
              {state.discardA && (
                <Card
                  card={state.discardA}
                  size="sm"
                  onClick={() => emitAction('player:resolveAngelfish', { pile: 'A' })}
                />
              )}
              {state.discardB && (
                <Card
                  card={state.discardB}
                  size="sm"
                  onClick={() => emitAction('player:resolveAngelfish', { pile: 'B' })}
                />
              )}
            </div>
            <button
              type="button"
              onClick={() => emitAction('player:resolveAngelfish', { pile: null })}
              className="mt-3 min-h-[40px] rounded-xl bg-white/10 px-5 text-xs font-bold text-sky-100"
            >
              Skip
            </button>
          </section>
        )}

        {/* PLAY PHASE HINT + PLAY DUO ACTION */}
        {isPlayPhase && (
          <section className="rounded-2xl border border-white/15 bg-slate-950/40 px-3.5 py-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-bold text-white flex items-center gap-1.5">
                <Hand className="h-3.5 w-3.5 text-emerald-300 shrink-0" />
                {isStarfishTrioSelected
                  ? 'Starfish Trio ready! (+3 pts, no effect)'
                  : selectedDuoKind
                    ? hasStarfishInHand
                      ? 'Valid duo! Play pair (+1) or add Starfish (+3)'
                      : 'Valid duo pair selected!'
                    : pairableIds.size > 0
                      ? 'Tap glowing cards to play a duo or trio'
                      : autoEnding
                        ? state.extraTurnPending
                          ? 'No playable cards — starting extra turn...'
                          : 'No playable cards — auto-ending turn...'
                        : 'No duo pairs in hand — end your turn'}
              </div>
              <div className="text-[11px] text-sky-200/75 mt-0.5">
                Deck {state.deckCount} • A: {state.discardA?.label ?? 'Empty'} • B:{' '}
                {state.discardB?.label ?? 'Empty'}
              </div>
            </div>

            {selectedDuoKind && (
              <button
                type="button"
                onClick={handlePlaySelectedDuo}
                className={`min-h-[44px] shrink-0 rounded-2xl px-4 py-2 font-display text-sm font-bold text-slate-950 shadow-lg active:scale-95 ${
                  isStarfishTrioSelected
                    ? 'bg-gradient-to-r from-amber-300 to-yellow-400'
                    : 'bg-gradient-to-r from-emerald-400 to-teal-300'
                }`}
              >
                {isStarfishTrioSelected ? 'Play Trio (+3)' : 'Play Pair (+1)'}
              </button>
            )}
          </section>
        )}

        {/* Waiting Opponent Score Strip */}
        {!state.isMyTurn && state.status === 'PLAYING' && (
          <section className="rounded-2xl border border-white/15 bg-slate-950/40 p-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-sky-200 mb-2">
              Table Standings (Target {state.targetScore})
            </div>
            <div className="grid grid-cols-2 gap-2">
              {state.playersSummary.map((p) => (
                <div
                  key={p.id}
                  className={`flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs ${
                    p.id === state.playerId ? 'bg-sky-500/20 ring-1 ring-sky-300/40' : 'bg-white/5'
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-base">{p.avatar}</span>
                    <span className="font-bold text-white truncate">{p.name}</span>
                  </div>
                  <span className="font-display font-bold text-amber-300 ml-1 shrink-0">
                    {p.score} <span className="text-[10px] text-sky-200/70">({p.cardCount}c)</span>
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Player's Played Duos (compact strip) */}
        {state.playedDuos.length > 0 && (
          <section>
            <div className="text-[10px] font-bold uppercase tracking-wider text-sky-200/80 mb-1.5 px-1">
              Your Played Duos ({state.playedDuos.length} pt{state.playedDuos.length === 1 ? '' : 's'})
            </div>
            <div className="hand-scroll flex gap-2 overflow-x-auto pb-1">
              {state.playedDuos.map((duo) => (
                <div
                  key={duo.id}
                  className={`relative flex items-center -space-x-7 rounded-xl p-1 ring-1 shrink-0 ${
                    duo.isTrio
                      ? 'bg-amber-400/20 ring-amber-300/60'
                      : 'bg-white/10 ring-white/20'
                  }`}
                >
                  {duo.cards.map((c) => (
                    <Card key={c.id} card={c} size="xs" />
                  ))}
                  {duo.isTrio && (
                    <span className="absolute -bottom-1 right-0 z-10 rounded bg-amber-300 px-1 text-[8px] font-black text-slate-950">
                      +3
                    </span>
                  )}
                </div>
              ))}
            </div>
          </section>
        )}

        {/* PRIVATE HAND */}
        <section className="mt-auto pt-1">
          <div className="flex items-center justify-between px-1 mb-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-sky-200">
              Your Hand ({state.hand.length})
            </span>
            {selectedCardIds.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedCardIds([])}
                className="text-[11px] font-bold text-amber-300 underline"
              >
                Clear selection
              </button>
            )}
          </div>

          {state.hand.length === 0 ? (
            <div className="flex h-[132px] items-center justify-center rounded-2xl border-2 border-dashed border-white/20 bg-white/5 text-sm font-medium text-white/45">
              No cards in hand yet — draw to begin!
            </div>
          ) : (
            <div className="hand-scroll flex gap-2.5 overflow-x-auto pb-4 pt-7 px-2">
              {state.hand.map((card) => {
                const isSelected = selectedCardIds.includes(card.id);
                const isPairable = isPlayPhase && pairableIds.has(card.id);
                return (
                  <Card
                    key={card.id}
                    card={card}
                    size="md"
                    selected={isSelected}
                    highlightPairable={isPairable && !isSelected}
                    onClick={isPlayPhase ? () => handleTapCardInHand(card) : undefined}
                  />
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* Fixed Bottom Action Bar */}
      <footer className="fixed bottom-0 left-0 right-0 z-30 border-t border-white/15 bg-[#08203A]/95 backdrop-blur-md px-3 pt-2 safe-bottom">
        <div className="mx-auto mb-2 flex max-w-md items-center justify-between gap-2 px-0.5">
          <span
            className={`text-[11px] font-semibold truncate ${
              autoEnding ? 'text-amber-200 animate-pulse-gentle' : 'text-sky-200/75'
            }`}
          >
            {autoEnding
              ? state.extraTurnPending
                ? 'Starting extra turn...'
                : 'Auto-ending turn...'
              : 'Auto-end with no playable cards'}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={autoEnd}
            onClick={toggleAutoEnd}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wider transition active:scale-95 ${
              autoEnd
                ? 'border-emerald-300/60 bg-emerald-400/20 text-emerald-100'
                : 'border-white/20 bg-white/10 text-slate-300'
            }`}
          >
            <span
              aria-hidden="true"
              className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
                autoEnd ? 'bg-emerald-400' : 'bg-slate-600'
              }`}
            >
              <span
                className={`inline-block h-3 w-3 rounded-full bg-white shadow transition-transform ${
                  autoEnd ? 'translate-x-3.5' : 'translate-x-0.5'
                }`}
              />
            </span>
            Auto-End
          </button>
        </div>
        <div className="mx-auto flex max-w-md items-center gap-2">
          <button
            type="button"
            disabled={!state.canPass}
            onClick={() => emitAction('player:endTurn', { action: 'PASS' })}
            className="flex min-h-[48px] flex-1 items-center justify-center gap-1.5 rounded-2xl bg-sky-400 px-3 py-2.5 font-display text-sm font-bold text-slate-950 shadow transition active:scale-95 disabled:opacity-35 disabled:cursor-not-allowed"
          >
            {state.extraTurnPending ? (
              <>
                <RotateCcw className="h-4 w-4" /> Extra Turn
              </>
            ) : state.lastChanceCallerId ? (
              'End Final Turn'
            ) : (
              'End Turn'
            )}
          </button>

          <button
            type="button"
            disabled={!state.canEndRound || !state.canCallStop}
            onClick={() => setConfirmEndAction('STOP')}
            className="flex min-h-[48px] items-center justify-center gap-1 rounded-2xl bg-amber-400 px-3.5 py-2.5 font-display text-sm font-bold text-slate-950 shadow transition active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed"
          >
            <OctagonX className="h-4 w-4" />
            STOP
          </button>

          <button
            type="button"
            disabled={!state.canEndRound}
            onClick={() => setConfirmEndAction('LAST_CHANCE')}
            className="flex min-h-[48px] items-center justify-center gap-1 rounded-2xl bg-rose-500 px-3.5 py-2.5 font-display text-sm font-bold text-white shadow transition active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed"
          >
            <AlertTriangle className="h-4 w-4" />
            LAST
          </button>
        </div>
        {isPlayPhase && !state.lastChanceCallerId && !state.canEndRound && (
          <p className="mt-1 text-center text-[10px] font-semibold text-sky-200/70">
            {state.canCallStop ? 'STOP / LAST CHANCE' : 'LAST CHANCE'} unlock at {state.minEndScore}+ pts (currently {state.currentCalculatedScore})
          </p>
        )}
        {isPlayPhase && !state.lastChanceCallerId && state.canEndRound && !state.canCallStop && (
          <p className="mt-1 text-center text-[10px] font-semibold text-rose-200/90">
            🐡 Diodon Fish forbids STOP — call LAST CHANCE instead!
          </p>
        )}
      </footer>

      {/* Live Score Breakdown Modal */}
      <dialog
        ref={scoreDialogRef}
        aria-labelledby="mobile-score-title"
        onClose={() => setShowScoreSheet(false)}
        className="w-[min(92vw,24rem)]"
      >
        <div className="relative rounded-3xl border border-white/25 bg-[#0C2D4E] p-5 text-slate-50 shadow-2xl">
          <button
            type="button"
            onClick={() => setShowScoreSheet(false)}
            aria-label="Close score breakdown"
            className="absolute right-3.5 top-3.5 flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white"
          >
            <X className="h-4 w-4" />
          </button>
          <h1 id="mobile-score-title" className="font-display text-2xl font-bold text-white pr-8">
            Live Score: {b.cardPoints} pts
          </h1>
          <p className="text-xs text-sky-200/80">
            Color bonus (if Last Chance): +{b.colorBonus}{' '}
            {b.colorBonusColor ? `(${b.colorBonusColor})` : ''}
          </p>

          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-sky-200">Played Duos ({b.duoCount})</dt>
              <dd className="font-bold">{b.duos}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-sky-200">Shells ({b.shellCount})</dt>
              <dd className="font-bold">{b.shells}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-sky-200">Octopuses ({b.octopusCount})</dt>
              <dd className="font-bold">{b.octopuses}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-sky-200">Penguins ({b.penguinCount})</dt>
              <dd className="font-bold">{b.penguins}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-sky-200">Sailors ({b.sailorCount})</dt>
              <dd className="font-bold">{b.sailors}</dd>
            </div>
            {(b.lighthouse > 0 || b.fishShoal > 0 || b.penguinColony > 0 || b.captain > 0 || b.crabCast > 0) && (
              <div className="flex justify-between border-t border-white/10 pt-2">
                <dt className="text-purple-200">Multipliers</dt>
                <dd className="font-bold">
                  +{b.lighthouse + b.fishShoal + b.penguinColony + b.captain + b.crabCast}
                </dd>
              </div>
            )}
            {b.seahorse > 0 && (
              <div className="flex justify-between">
                <dt className="text-emerald-200">Seahorse ({b.seahorseTarget})</dt>
                <dd className="font-bold">+{b.seahorse}</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-amber-200">Mermaids ({b.mermaidCount})</dt>
              <dd className="font-bold">+{b.mermaids}</dd>
            </div>
          </dl>

          {b.colorCounts.length > 0 && (
            <div className="mt-4 border-t border-white/10 pt-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-sky-200 mb-2">
                Your Colors (hand + duos)
              </div>
              <div className="flex flex-wrap gap-1.5">
                {b.colorCounts.map((cc) => (
                  <span
                    key={cc.color}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-2 py-1 text-xs font-semibold"
                  >
                    <span
                      className="h-3 w-3 rounded-full border border-white/70"
                      style={{ backgroundColor: cc.hex }}
                    />
                    {cc.color}: {cc.count}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </dialog>

      {/* Confirmation Dialog for STOP / LAST CHANCE */}
      <dialog
        ref={confirmDialogRef}
        aria-labelledby="confirm-end-title"
        onClose={() => setConfirmEndAction(null)}
        className="w-[min(90vw,22rem)]"
      >
        <div className="rounded-3xl border border-white/25 bg-[#0C2D4E] p-5 text-slate-50 shadow-2xl">
          <h1 id="confirm-end-title" className="font-display text-2xl font-bold text-white">
            Call {confirmEndAction === 'LAST_CHANCE' ? 'LAST CHANCE' : 'STOP'}?
          </h1>
          <p className="mt-2 text-sm text-sky-100/85">
            {confirmEndAction === 'LAST_CHANCE'
              ? `Your hand locks at ${b.cardPoints} pts. Others get 1 final turn. If you win or tie highest, you gain +${b.colorBonus} Color Bonus! If beaten, you only get ${b.colorBonus} pts.`
              : `The round ends immediately and everyone scores their hand + played duos. Your current score is ${b.cardPoints} pts.`}
          </p>
          <div className="mt-5 flex gap-2.5">
            <button
              type="button"
              autoFocus
              onClick={() => setConfirmEndAction(null)}
              className="flex-1 min-h-[46px] rounded-2xl bg-white/15 font-bold text-white"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                if (confirmEndAction) {
                  emitAction('player:endTurn', { action: confirmEndAction });
                }
                setConfirmEndAction(null);
              }}
              className={`flex-1 min-h-[46px] rounded-2xl font-display font-bold ${
                confirmEndAction === 'LAST_CHANCE'
                  ? 'bg-rose-500 text-white'
                  : 'bg-amber-400 text-slate-950'
              }`}
            >
              Confirm
            </button>
          </div>
        </div>
      </dialog>

      {/* Round / Game Summary */}
      <ScoreModal
        open={(state.status === 'ROUND_END' || state.status === 'GAME_END') && !scoreboardOpen}
        isGameEnd={state.status === 'GAME_END'}
        summary={state.roundSummary}
        matchReceipt={state.matchReceipt}
        tournament={state.tournament}
        currentPlayerId={state.playerId}
        targetScore={state.targetScore}
        extraSalt={state.extraSalt}
        extraPepper={state.extraPepper}
        modifiers={state.modifiers}
        isHost={false}
        onOpenScoreboard={() => setScoreboardOpen(true)}
        onDraftRule={(optionId) => emitAction('player:draftRule', { optionId })}
      />

      {/* Room Leaderboard Modal */}
      <RoomScoreboardModal
        open={scoreboardOpen}
        onClose={() => setScoreboardOpen(false)}
        roomCode={state.roomCode}
        entries={state.scoreboard}
        isHost={false}
      />
    </div>
  );
}
