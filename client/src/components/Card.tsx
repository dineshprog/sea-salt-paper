import { Card as CardData, CardColor, CardType } from '../types';
import { OrigamiArt } from './OrigamiArt';

const RULE_BADGE: Record<CardType, string> = {
  crab: 'DUO: PEEK PILE',
  boat: 'DUO: +1 TURN',
  fish: 'DUO: DRAW 1',
  swimmer: 'WITH SHARK: STEAL',
  shark: 'WITH SWIM: STEAL',
  shell: '0/2/4/6/8/10',
  octopus: '0/3/6/9/12',
  penguin: '1/3/5',
  sailor: '0 / 5 PTS',
  lighthouse: '+1 / BOAT',
  fish_shoal: '+1 / FISH',
  penguin_colony: '+2 / PENGUIN',
  captain: '+3 / SAILOR',
  mermaid: '4 = INSTANT WIN',
  jellyfish: 'WITH SWIM: STUN',
  lobster: 'WITH CRAB: TOP 5',
  starfish: 'DUO→TRIO (+3 PTS)',
  seahorse: 'WILD COLLECTOR',
  crab_cast: '+1 / CRAB',
};

const CATEGORY_TAG: Record<CardData['category'], string> = {
  duo: 'DUO',
  collector: 'SET',
  multiplier: 'MULT',
  mermaid: 'WILD',
  special: 'SPEC',
};

// High-contrast ink color per card color for crisp WCAG readability
const LIGHT_BG_COLORS = new Set<CardColor>([
  'Light Blue',
  'Yellow',
  'Light Grey',
  'Light Green',
  'Light Orange',
  'Light Pink',
  'White',
]);

export type CardSize = 'xs' | 'sm' | 'md' | 'lg';

const SIZE_CLASSES: Record<
  CardSize,
  { wrapper: string; icon: string; art: string; title: string; badge: string; topText: string; pad: string }
> = {
  xs: {
    wrapper: 'w-[56px] h-[80px] rounded-lg',
    icon: 'w-4 h-4',
    art: 'w-9 h-9',
    title: 'text-[7px] leading-none',
    badge: 'hidden',
    topText: 'hidden',
    pad: 'p-1',
  },
  sm: {
    wrapper: 'w-[80px] h-[116px] rounded-xl',
    icon: 'w-5 h-5',
    art: 'w-12 h-12',
    title: 'text-[9px] leading-tight',
    badge: 'text-[7px] leading-tight px-1 py-0.5',
    topText: 'text-[7px]',
    pad: 'p-1.5',
  },
  md: {
    wrapper: 'w-[104px] h-[150px] rounded-2xl',
    icon: 'w-6 h-6',
    art: 'w-[66px] h-[66px]',
    title: 'text-[11px] leading-tight',
    badge: 'text-[8px] leading-tight px-1.5 py-0.5',
    topText: 'text-[8px]',
    pad: 'p-2',
  },
  lg: {
    wrapper: 'w-[136px] h-[196px] rounded-2xl',
    icon: 'w-7 h-7',
    art: 'w-[90px] h-[90px]',
    title: 'text-[13px] leading-tight',
    badge: 'text-[9.5px] leading-tight px-2 py-0.5',
    topText: 'text-[9px]',
    pad: 'p-2.5',
  },
};

interface CardProps {
  card: CardData;
  size?: CardSize;
  selected?: boolean;
  highlightPairable?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  className?: string;
}

export function Card({
  card,
  size = 'md',
  selected = false,
  highlightPairable = false,
  disabled = false,
  onClick,
  className = '',
}: CardProps) {
  const isLight = LIGHT_BG_COLORS.has(card.color);
  const isMermaid = card.type === 'mermaid';
  const sz = SIZE_CLASSES[size];

  const textClass = isLight ? 'text-slate-900' : 'text-white';
  const subPillClass = isMermaid
    ? 'bg-amber-100/95 text-amber-950 border border-amber-400/70'
    : isLight
      ? 'bg-white/80 text-slate-900 border border-slate-900/10'
      : 'bg-slate-950/40 text-white border border-white/20';

  const frameClass = isMermaid
    ? 'mermaid-frame border-[3px] border-amber-300'
    : 'border-[3px] border-white/95 shadow-card';

  const interactiveClass = onClick
    ? 'cursor-pointer transition-transform duration-150 ease-out active:scale-95 focus-visible:outline focus-visible:outline-4 focus-visible:outline-sky-300 focus-visible:outline-offset-2'
    : '';

  const selectedClass = selected
    ? 'ring-4 ring-amber-300 ring-offset-2 ring-offset-[#0B2545] -translate-y-3 z-20'
    : highlightPairable
      ? 'ring-2 ring-emerald-300/90'
      : '';

  const inner = (
    <>
      <div
        className={`relative flex h-full w-full flex-col justify-between overflow-hidden rounded-[inherit] paper-grain ${sz.pad} ${textClass}`}
        style={
          isMermaid
            ? {
                background:
                  'linear-gradient(145deg, #FFFFFF 0%, #F0F9FF 35%, #FDF2F8 70%, #FEFCE8 100%)',
              }
            : { backgroundColor: card.hex }
        }
      >
        {/* Geometric folded corner triangle */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-4 -top-4 h-12 w-12 rotate-45 bg-white/20"
        />

        {/* Top row: mini icon + color dot + category tag */}
        <div className="relative z-10 flex items-start justify-between gap-1">
          <div className="flex items-center gap-1 min-w-0">
            <div className={`${sz.icon} shrink-0 drop-shadow-sm`}>
              <OrigamiArt type={card.type} />
            </div>
            <span
              className={`${sz.topText} font-bold uppercase tracking-wide truncate opacity-85`}
            >
              {card.color === 'Light Blue'
                ? 'L.Blue'
                : card.color === 'Dark Blue'
                  ? 'D.Blue'
                  : card.color === 'Light Green'
                    ? 'L.Green'
                    : card.color === 'Light Grey'
                      ? 'L.Grey'
                      : card.color === 'Light Orange'
                        ? 'L.Orange'
                        : card.color === 'Light Pink'
                          ? 'L.Pink'
                          : card.color}
            </span>
          </div>
          <span
            className={`${sz.topText} shrink-0 rounded-md px-1 py-0.5 font-extrabold uppercase tracking-wider ${
              isMermaid
                ? 'bg-amber-400/35 text-amber-950'
                : isLight
                  ? 'bg-slate-900/15 text-slate-900'
                  : 'bg-white/20 text-white'
            }`}
          >
            {CATEGORY_TAG[card.category]}
          </span>
        </div>

        {/* Center large origami illustration */}
        <div className="relative z-10 flex flex-1 items-center justify-center">
          <div className={`${sz.art} drop-shadow-[0_4px_6px_rgba(15,23,42,0.28)]`}>
            <OrigamiArt type={card.type} />
          </div>
        </div>

        {/* Bottom label + scoring rule badge */}
        <div className="relative z-10 flex flex-col items-center gap-0.5 text-center">
          <div className={`${sz.title} font-display font-bold tracking-tight line-clamp-1`}>
            {card.label}
          </div>
          <div
            className={`${sz.badge} w-full rounded-md font-extrabold tracking-wide whitespace-nowrap overflow-hidden text-ellipsis ${subPillClass}`}
          >
            {RULE_BADGE[card.type]}
          </div>
        </div>
      </div>

      {card.expansion === 'extra_salt' && (
        <span
          aria-label="Extra Salt expansion card"
          title="Extra Salt Expansion"
          className="pointer-events-none absolute -left-1.5 -top-1.5 z-20 flex h-4 items-center rounded-full bg-amber-300 px-1 text-[7px] font-black uppercase leading-none text-slate-950 shadow ring-1 ring-white"
        >
          ES
        </span>
      )}

      {selected && (
        <span
          aria-hidden="true"
          className="absolute -right-2 -top-2 z-30 flex h-6 w-6 items-center justify-center rounded-full bg-amber-400 text-xs font-black text-slate-950 shadow-md ring-2 ring-white"
        >
          ✓
        </span>
      )}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-pressed={selected}
        aria-label={`${card.color} ${card.label} (${RULE_BADGE[card.type]})`}
        className={`relative shrink-0 text-left ${sz.wrapper} ${frameClass} ${interactiveClass} ${selectedClass} ${
          disabled ? 'opacity-55 cursor-not-allowed active:scale-100' : 'hover:-translate-y-1'
        } ${className}`}
      >
        {inner}
      </button>
    );
  }

  return (
    <article
      aria-label={`${card.color} ${card.label} (${RULE_BADGE[card.type]})`}
      className={`relative shrink-0 ${sz.wrapper} ${frameClass} ${selectedClass} ${className}`}
    >
      {inner}
    </article>
  );
}

interface CardBackProps {
  size?: CardSize;
  count?: number;
  label?: string;
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
}

export function CardBack({
  size = 'md',
  count,
  label,
  onClick,
  disabled = false,
  className = '',
}: CardBackProps) {
  const sz = SIZE_CLASSES[size];
  const content = (
    <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden rounded-[inherit] bg-[#0F2C59] p-1.5">
      {/* Geometric origami diamond weave */}
      <svg viewBox="0 0 80 120" className="absolute inset-0 h-full w-full opacity-35" aria-hidden="true">
        <polygon points="40,6 74,60 40,114 6,60" fill="none" stroke="#38BDF8" strokeWidth="2" />
        <polygon points="40,20 62,60 40,100 18,60" fill="#1D4ED8" fillOpacity="0.45" stroke="#FACC15" strokeWidth="1.2" />
        <polygon points="40,36 52,60 40,84 28,60" fill="#0EA5E9" fillOpacity="0.55" />
      </svg>
      <div className="relative z-10 flex flex-col items-center justify-center gap-0.5 text-center">
        {typeof count === 'number' ? (
          <>
            <span className="font-display text-xl sm:text-2xl font-bold leading-none text-white drop-shadow">
              {count}
            </span>
            <span className="text-[8px] font-bold uppercase tracking-widest text-sky-200">
              {label ?? 'LEFT'}
            </span>
          </>
        ) : (
          <div className="h-5 w-5 rounded-sm border border-amber-300/70 bg-sky-400/30 rotate-45" />
        )}
      </div>
    </div>
  );

  const frame = `${sz.wrapper} border-[3px] border-white/95 shadow-card`;

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={label ? `${label}: ${count ?? ''} cards` : 'Draw deck'}
        className={`relative shrink-0 ${frame} transition-transform duration-150 ${
          disabled
            ? 'opacity-50 cursor-not-allowed'
            : 'cursor-pointer hover:-translate-y-1 active:scale-95 focus-visible:outline focus-visible:outline-4 focus-visible:outline-sky-300'
        } ${className}`}
      >
        {content}
      </button>
    );
  }

  return <div className={`relative shrink-0 ${frame} ${className}`}>{content}</div>;
}
