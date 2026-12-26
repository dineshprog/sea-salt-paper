import { CardType } from '../types';

interface OrigamiArtProps {
  type: CardType;
  className?: string;
}

/**
 * Faceted geometric origami illustrations for all 14 Sea Salt & Paper card types.
 * Uses pure SVG polygons with translucent light/shadow paper folds so every icon
 * adapts harmoniously to any card background color.
 */
export function OrigamiArt({ type, className = 'w-full h-full' }: OrigamiArtProps) {
  switch (type) {
    case 'crab':
      return (
        <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
          {/* Left claw */}
          <polygon points="10,22 30,28 24,44 12,40" fill="#FFFFFF" fillOpacity="0.95" />
          <polygon points="10,22 24,18 30,28" fill="#E2E8F0" fillOpacity="0.9" />
          <polygon points="12,40 24,44 33,52 22,56" fill="#CBD5E1" fillOpacity="0.95" />
          {/* Right claw */}
          <polygon points="90,22 70,28 76,44 88,40" fill="#FFFFFF" fillOpacity="0.95" />
          <polygon points="90,22 76,18 70,28" fill="#E2E8F0" fillOpacity="0.9" />
          <polygon points="88,40 76,44 67,52 78,56" fill="#CBD5E1" fillOpacity="0.95" />
          {/* Legs */}
          <polygon points="26,56 14,68 20,72 34,62" fill="#F1F5F9" fillOpacity="0.85" />
          <polygon points="30,66 18,80 26,82 38,70" fill="#CBD5E1" fillOpacity="0.85" />
          <polygon points="74,56 86,68 80,72 66,62" fill="#F1F5F9" fillOpacity="0.85" />
          <polygon points="70,66 82,80 74,82 62,70" fill="#CBD5E1" fillOpacity="0.85" />
          {/* Shell body */}
          <polygon points="50,36 74,50 64,74 36,74 26,50" fill="#FFFFFF" fillOpacity="0.96" />
          <polygon points="50,36 74,50 50,58" fill="#E2E8F0" fillOpacity="0.9" />
          <polygon points="50,36 26,50 50,58" fill="#FFFFFF" fillOpacity="1" />
          <polygon points="50,58 74,50 64,74" fill="#CBD5E1" fillOpacity="0.9" />
          <polygon points="50,58 26,50 36,74" fill="#E2E8F0" fillOpacity="0.95" />
          {/* Eyes */}
          <circle cx="41" cy="48" r="3" fill="#0F172A" />
          <circle cx="59" cy="48" r="3" fill="#0F172A" />
          <line x1="41" y1="36" x2="39" y2="28" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />
          <line x1="59" y1="36" x2="61" y2="28" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />
          <circle cx="39" cy="28" r="2.6" fill="#0F172A" />
          <circle cx="61" cy="28" r="2.6" fill="#0F172A" />
        </svg>
      );

    case 'boat':
      return (
        <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
          {/* Paper sail boat */}
          <polygon points="50,14 50,60 22,60" fill="#FFFFFF" fillOpacity="1" />
          <polygon points="50,14 78,60 50,60" fill="#E2E8F0" fillOpacity="0.92" />
          <polygon points="50,24 64,50 50,52" fill="#CBD5E1" fillOpacity="0.45" />
          {/* Hull */}
          <polygon points="10,60 50,60 36,80 22,80" fill="#F1F5F9" fillOpacity="0.96" />
          <polygon points="50,60 90,60 78,80 64,80" fill="#CBD5E1" fillOpacity="0.95" />
          <polygon points="50,60 64,80 36,80" fill="#E2E8F0" fillOpacity="0.98" />
          {/* Center origami crease */}
          <polygon points="50,36 56,60 44,60" fill="#94A3B8" fillOpacity="0.3" />
          {/* Water wave facet */}
          <polygon points="14,85 32,80 50,86 68,80 86,85 50,91" fill="#FFFFFF" fillOpacity="0.45" />
        </svg>
      );

    case 'fish':
      return (
        <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
          {/* Tail */}
          <polygon points="68,50 92,28 86,50 92,72" fill="#E2E8F0" fillOpacity="0.92" />
          <polygon points="68,50 86,50 92,72" fill="#CBD5E1" fillOpacity="0.95" />
          {/* Fins */}
          <polygon points="36,34 52,18 58,36" fill="#E2E8F0" fillOpacity="0.88" />
          <polygon points="38,66 52,80 58,64" fill="#CBD5E1" fillOpacity="0.88" />
          {/* Body facets */}
          <polygon points="10,50 42,26 70,50 42,74" fill="#FFFFFF" fillOpacity="0.98" />
          <polygon points="10,50 42,26 42,50" fill="#FFFFFF" fillOpacity="1" />
          <polygon points="42,26 70,50 42,50" fill="#E2E8F0" fillOpacity="0.9" />
          <polygon points="10,50 42,50 42,74" fill="#F1F5F9" fillOpacity="0.95" />
          <polygon points="42,50 70,50 42,74" fill="#CBD5E1" fillOpacity="0.95" />
          {/* Eye */}
          <circle cx="28" cy="46" r="3.4" fill="#0F172A" />
          <circle cx="29" cy="45" r="1.1" fill="#FFFFFF" />
        </svg>
      );

    case 'shark':
      return (
        <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
          {/* Dorsal fin */}
          <polygon points="38,44 52,14 60,46" fill="#E2E8F0" fillOpacity="0.96" />
          {/* Tail fin */}
          <polygon points="74,52 94,30 84,54 92,74" fill="#CBD5E1" fillOpacity="0.95" />
          {/* Upper body */}
          <polygon points="8,54 38,38 78,52 44,58" fill="#FFFFFF" fillOpacity="0.98" />
          {/* Snout / jaw */}
          <polygon points="8,54 44,58 32,70 16,62" fill="#E2E8F0" fillOpacity="0.95" />
          <polygon points="44,58 78,52 60,68" fill="#CBD5E1" fillOpacity="0.95" />
          {/* Pectoral fin */}
          <polygon points="34,60 44,82 54,62" fill="#F1F5F9" fillOpacity="0.95" />
          {/* Teeth */}
          <polygon points="16,61 20,66 24,62 28,67 32,63" fill="#0F172A" fillOpacity="0.85" />
          {/* Eye */}
          <polygon points="24,49 30,48 28,53" fill="#0F172A" />
        </svg>
      );

    case 'swimmer':
      return (
        <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
          {/* Waves behind */}
          <polygon points="8,76 28,66 48,76 68,66 92,76 92,88 8,88" fill="#FFFFFF" fillOpacity="0.38" />
          <polygon points="8,82 34,74 58,84 82,74 92,82 92,90 8,90" fill="#E2E8F0" fillOpacity="0.45" />
          {/* Raised arm reaching */}
          <polygon points="46,44 68,20 74,26 54,50" fill="#FFFFFF" fillOpacity="0.98" />
          {/* Trailing arm */}
          <polygon points="20,44 46,44 36,58 14,52" fill="#E2E8F0" fillOpacity="0.92" />
          {/* Torso */}
          <polygon points="34,54 62,48 56,74 26,74" fill="#FFFFFF" fillOpacity="0.96" />
          <polygon points="46,50 62,48 56,74" fill="#CBD5E1" fillOpacity="0.88" />
          {/* Head */}
          <polygon points="62,40 72,30 82,40 72,50" fill="#FFFFFF" fillOpacity="1" />
          <polygon points="72,30 82,40 72,50" fill="#E2E8F0" fillOpacity="0.92" />
          {/* Splash diamond */}
          <polygon points="18,64 24,58 30,64 24,70" fill="#FFFFFF" fillOpacity="0.9" />
          <polygon points="78,56 84,50 90,56 84,62" fill="#FFFFFF" fillOpacity="0.8" />
        </svg>
      );

    case 'shell':
      return (
        <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
          {/* Fan shell facets */}
          <polygon points="50,82 12,48 26,28" fill="#E2E8F0" fillOpacity="0.94" />
          <polygon points="50,82 26,28 42,18" fill="#FFFFFF" fillOpacity="0.98" />
          <polygon points="50,82 42,18 58,18" fill="#F1F5F9" fillOpacity="1" />
          <polygon points="50,82 58,18 74,28" fill="#FFFFFF" fillOpacity="0.94" />
          <polygon points="50,82 74,28 88,48" fill="#CBD5E1" fillOpacity="0.95" />
          {/* Bottom hinge */}
          <polygon points="36,80 50,88 64,80 50,72" fill="#CBD5E1" fillOpacity="0.98" />
          {/* Subtle inner ridge */}
          <polygon points="50,72 34,36 50,28" fill="#94A3B8" fillOpacity="0.2" />
          <polygon points="50,72 66,36 50,28" fill="#94A3B8" fillOpacity="0.3" />
        </svg>
      );

    case 'octopus':
      return (
        <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
          {/* Dome head */}
          <polygon points="50,12 72,30 66,54 34,54 28,30" fill="#FFFFFF" fillOpacity="0.98" />
          <polygon points="50,12 72,30 50,40" fill="#E2E8F0" fillOpacity="0.92" />
          <polygon points="50,40 72,30 66,54" fill="#CBD5E1" fillOpacity="0.9" />
          {/* Tentacles */}
          <polygon points="34,54 14,68 20,78 40,60" fill="#F1F5F9" fillOpacity="0.95" />
          <polygon points="40,54 26,86 36,88 46,60" fill="#E2E8F0" fillOpacity="0.95" />
          <polygon points="54,54 64,88 74,86 60,54" fill="#CBD5E1" fillOpacity="0.95" />
          <polygon points="66,54 86,68 80,78 60,60" fill="#E2E8F0" fillOpacity="0.92" />
          <polygon points="46,54 50,84 54,54" fill="#FFFFFF" fillOpacity="0.96" />
          {/* Eyes */}
          <circle cx="41" cy="40" r="3.4" fill="#0F172A" />
          <circle cx="59" cy="40" r="3.4" fill="#0F172A" />
        </svg>
      );

    case 'penguin':
      return (
        <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
          {/* Body silhouette */}
          <polygon points="50,12 68,28 74,78 26,78 32,28" fill="#1E293B" fillOpacity="0.92" />
          {/* Belly */}
          <polygon points="50,34 64,46 62,78 38,78 36,46" fill="#FFFFFF" fillOpacity="0.98" />
          <polygon points="50,34 64,46 50,78" fill="#E2E8F0" fillOpacity="0.9" />
          {/* Flippers */}
          <polygon points="30,36 16,64 28,64" fill="#0F172A" fillOpacity="0.92" />
          <polygon points="70,36 84,64 72,64" fill="#334155" fillOpacity="0.92" />
          {/* Beak */}
          <polygon points="46,24 58,28 46,32" fill="#F59E0B" />
          {/* Feet */}
          <polygon points="32,78 46,78 42,88 26,86" fill="#F59E0B" />
          <polygon points="54,78 68,78 74,86 58,88" fill="#EA580C" />
          {/* Eye */}
          <circle cx="44" cy="23" r="2.4" fill="#FFFFFF" />
          <circle cx="44" cy="23" r="1.2" fill="#0F172A" />
        </svg>
      );

    case 'sailor':
      return (
        <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
          {/* Sailor hat */}
          <polygon points="50,12 76,26 68,36 32,36 24,26" fill="#FFFFFF" fillOpacity="1" />
          <polygon points="50,12 76,26 50,28" fill="#E2E8F0" fillOpacity="0.92" />
          <rect x="31" y="32" width="38" height="6" rx="1" fill="#0F172A" fillOpacity="0.88" />
          {/* Face */}
          <polygon points="34,38 66,38 62,60 50,66 38,60" fill="#FDE68A" fillOpacity="0.96" />
          <polygon points="50,38 66,38 62,60 50,66" fill="#FCD34D" fillOpacity="0.85" />
          {/* Collar / Uniform */}
          <polygon points="22,88 32,64 50,74 68,64 78,88" fill="#FFFFFF" fillOpacity="0.98" />
          <polygon points="50,74 68,64 78,88 50,88" fill="#E2E8F0" fillOpacity="0.92" />
          {/* Scarf knot */}
          <polygon points="50,64 58,74 50,84 42,74" fill="#DC2626" />
          {/* Eyes */}
          <circle cx="43" cy="49" r="2.4" fill="#0F172A" />
          <circle cx="57" cy="49" r="2.4" fill="#0F172A" />
        </svg>
      );

    case 'lighthouse':
      return (
        <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
          {/* Light beams */}
          <polygon points="50,24 10,12 10,36" fill="#FEF08A" fillOpacity="0.58" />
          <polygon points="50,24 90,12 90,36" fill="#FEF08A" fillOpacity="0.45" />
          {/* Cap */}
          <polygon points="50,8 62,20 38,20" fill="#DC2626" />
          {/* Lantern room */}
          <rect x="40" y="20" width="20" height="12" fill="#FEF9C3" />
          {/* Tower stripes */}
          <polygon points="40,32 60,32 63,48 37,48" fill="#FFFFFF" />
          <polygon points="37,48 63,48 66,64 34,64" fill="#EF4444" />
          <polygon points="34,64 66,64 70,82 30,82" fill="#FFFFFF" />
          {/* Right-side shadow */}
          <polygon points="50,32 60,32 70,82 50,82" fill="#0F172A" fillOpacity="0.14" />
          {/* Rock base */}
          <polygon points="18,88 32,78 68,78 82,88" fill="#475569" />
          <polygon points="50,78 68,78 82,88 50,88" fill="#334155" />
        </svg>
      );

    case 'fish_shoal':
      return (
        <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
          {/* School of 4 geometric fish */}
          <g transform="translate(8, 12) scale(0.5)">
            <polygon points="10,40 42,18 68,40 42,62" fill="#0F172A" fillOpacity="0.72" />
            <polygon points="66,40 88,20 84,40 88,60" fill="#334155" fillOpacity="0.72" />
          </g>
          <g transform="translate(46, 18) scale(0.45)">
            <polygon points="10,40 42,18 68,40 42,62" fill="#FFFFFF" fillOpacity="0.98" />
            <polygon points="66,40 88,20 84,40 88,60" fill="#CBD5E1" fillOpacity="0.92" />
          </g>
          <g transform="translate(18, 44) scale(0.58)">
            <polygon points="10,40 42,18 68,40 42,62" fill="#FFFFFF" fillOpacity="1" />
            <polygon points="42,18 68,40 42,62" fill="#94A3B8" fillOpacity="0.65" />
            <polygon points="66,40 88,20 84,40 88,60" fill="#CBD5E1" fillOpacity="0.95" />
          </g>
          <g transform="translate(52, 56) scale(0.42)">
            <polygon points="10,40 42,18 68,40 42,62" fill="#1E293B" fillOpacity="0.82" />
            <polygon points="66,40 88,20 84,40 88,60" fill="#475569" fillOpacity="0.82" />
          </g>
        </svg>
      );

    case 'penguin_colony':
      return (
        <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
          {/* Iceberg floe */}
          <polygon points="8,82 28,74 72,74 92,82 78,90 22,90" fill="#FFFFFF" fillOpacity="0.9" />
          {/* Left penguin */}
          <g transform="translate(10, 26) scale(0.54)">
            <polygon points="50,10 68,28 74,80 26,80 32,28" fill="#1E293B" />
            <polygon points="50,34 62,48 60,80 40,80 38,48" fill="#FFFFFF" />
            <polygon points="46,24 58,28 46,32" fill="#F59E0B" />
          </g>
          {/* Right penguin */}
          <g transform="translate(42, 32) scale(0.5)">
            <polygon points="50,10 68,28 74,80 26,80 32,28" fill="#0F172A" />
            <polygon points="50,34 62,48 60,80 40,80 38,48" fill="#FFFFFF" />
            <polygon points="46,24 58,28 46,32" fill="#F59E0B" />
          </g>
          {/* Center tall penguin */}
          <g transform="translate(22, 10) scale(0.62)">
            <polygon points="50,10 68,28 74,80 26,80 32,28" fill="#0F172A" />
            <polygon points="50,32 64,46 62,80 38,80 36,46" fill="#FFFFFF" />
            <polygon points="46,22 60,26 46,30" fill="#F59E0B" />
          </g>
        </svg>
      );

    case 'captain':
      return (
        <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
          {/* Captain peaked cap */}
          <polygon points="50,10 80,24 70,36 30,36 20,24" fill="#0F172A" />
          <polygon points="50,10 80,24 50,26" fill="#334155" />
          <polygon points="50,18 54,23 50,28 46,23" fill="#FACC15" />
          <rect x="28" y="33" width="44" height="6" rx="1" fill="#FACC15" />
          {/* Face */}
          <polygon points="34,39 66,39 62,60 50,66 38,60" fill="#FEF3C7" />
          {/* Beard */}
          <polygon points="32,54 50,62 68,54 62,74 50,82 38,74" fill="#FFFFFF" />
          <polygon points="50,62 68,54 62,74 50,82" fill="#E2E8F0" />
          {/* Shoulders + Gold epaulets */}
          <polygon points="18,90 28,68 50,78 72,68 82,90" fill="#0F172A" />
          <polygon points="22,69 36,65 38,73 24,75" fill="#FACC15" />
          <polygon points="78,69 64,65 62,73 76,75" fill="#FACC15" />
          {/* Eyes */}
          <circle cx="43" cy="48" r="2.4" fill="#0F172A" />
          <circle cx="57" cy="48" r="2.4" fill="#0F172A" />
        </svg>
      );

    case 'mermaid':
      return (
        <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
          {/* Radiant shell halo */}
          <polygon points="50,6 66,22 50,38 34,22" fill="#FDE68A" fillOpacity="0.65" />
          {/* Hair facets */}
          <polygon points="50,16 68,28 72,56 54,48 50,24" fill="#A855F7" fillOpacity="0.82" />
          <polygon points="50,16 32,28 28,56 46,48 50,24" fill="#EC4899" fillOpacity="0.82" />
          {/* Crown */}
          <polygon points="38,24 44,14 50,22 56,14 62,24" fill="#FACC15" />
          {/* Head */}
          <polygon points="50,24 60,34 50,46 40,34" fill="#FEF3C7" />
          {/* Torso */}
          <polygon points="40,46 60,46 56,64 44,64" fill="#38BDF8" />
          <polygon points="50,46 60,46 56,64 50,64" fill="#0EA5E9" />
          {/* Tail */}
          <polygon points="44,64 56,64 68,78 50,82 32,78" fill="#14B8A6" />
          <polygon points="50,64 56,64 68,78 50,82" fill="#0D9488" />
          {/* Tail fins */}
          <polygon points="50,82 72,94 60,78" fill="#06B6D4" />
          <polygon points="50,82 28,94 40,78" fill="#22D3EE" />
          {/* Sparkle */}
          <polygon points="22,22 25,16 28,22 25,28" fill="#FACC15" />
          <polygon points="78,30 81,25 84,30 81,35" fill="#F472B6" />
        </svg>
      );

    case 'jellyfish':
      return (
        <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
          {/* Translucent bell dome */}
          <polygon points="50,12 80,36 74,52 26,52 20,36" fill="#FFFFFF" fillOpacity="0.96" />
          <polygon points="50,12 80,36 50,42" fill="#E2E8F0" fillOpacity="0.9" />
          <polygon points="50,42 80,36 74,52" fill="#CBD5E1" fillOpacity="0.88" />
          <polygon points="26,52 50,42 74,52" fill="#F8FAFC" fillOpacity="0.95" />
          {/* Frilly oral arms & tentacles */}
          <polygon points="30,52 22,74 30,90 36,68" fill="#FFFFFF" fillOpacity="0.9" />
          <polygon points="44,52 38,76 46,92 50,68" fill="#E2E8F0" fillOpacity="0.9" />
          <polygon points="56,52 52,72 60,92 64,74" fill="#CBD5E1" fillOpacity="0.9" />
          <polygon points="70,52 64,70 76,88 78,70" fill="#F1F5F9" fillOpacity="0.9" />
          {/* Electric zap sparks */}
          <polygon points="14,62 19,58 17,66 22,64 15,74" fill="#FACC15" />
          <polygon points="84,56 89,52 87,60 92,58 85,68" fill="#FACC15" />
          {/* Eyes */}
          <circle cx="40" cy="36" r="2.8" fill="#0F172A" />
          <circle cx="60" cy="36" r="2.8" fill="#0F172A" />
        </svg>
      );

    case 'lobster':
      return (
        <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
          {/* Large asymmetrical claws */}
          <polygon points="14,14 34,12 36,36 18,40 12,26" fill="#FFFFFF" fillOpacity="0.98" />
          <polygon points="14,14 34,12 24,28" fill="#E2E8F0" fillOpacity="0.92" />
          <polygon points="18,40 36,36 42,46 30,50" fill="#CBD5E1" fillOpacity="0.95" />
          <polygon points="86,14 66,12 64,36 82,40 88,26" fill="#F1F5F9" fillOpacity="0.96" />
          <polygon points="86,14 66,12 76,28" fill="#CBD5E1" fillOpacity="0.92" />
          <polygon points="82,40 64,36 58,46 70,50" fill="#E2E8F0" fillOpacity="0.95" />
          {/* Segmented body */}
          <polygon points="50,30 64,46 60,72 40,72 36,46" fill="#FFFFFF" fillOpacity="0.98" />
          <polygon points="50,30 64,46 50,56" fill="#E2E8F0" fillOpacity="0.9" />
          <polygon points="50,56 64,46 60,72" fill="#CBD5E1" fillOpacity="0.92" />
          {/* Tail fan */}
          <polygon points="40,72 60,72 72,88 50,92 28,88" fill="#F8FAFC" fillOpacity="0.95" />
          <polygon points="50,72 60,72 72,88 50,92" fill="#CBD5E1" fillOpacity="0.9" />
          {/* Antennae */}
          <line x1="46" y1="30" x2="36" y2="8" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />
          <line x1="54" y1="30" x2="64" y2="8" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />
          {/* Eyes */}
          <circle cx="44" cy="40" r="2.6" fill="#0F172A" />
          <circle cx="56" cy="40" r="2.6" fill="#0F172A" />
        </svg>
      );

    case 'starfish':
      return (
        <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
          {/* 5-point faceted origami star */}
          <polygon points="50,8 61,36 50,52" fill="#FFFFFF" fillOpacity="1" />
          <polygon points="50,8 39,36 50,52" fill="#E2E8F0" fillOpacity="0.94" />
          <polygon points="92,38 61,36 50,52" fill="#F1F5F9" fillOpacity="0.98" />
          <polygon points="92,38 68,58 50,52" fill="#CBD5E1" fillOpacity="0.95" />
          <polygon points="76,88 68,58 50,52" fill="#FFFFFF" fillOpacity="0.96" />
          <polygon points="76,88 50,70 50,52" fill="#CBD5E1" fillOpacity="0.95" />
          <polygon points="24,88 50,70 50,52" fill="#E2E8F0" fillOpacity="0.95" />
          <polygon points="24,88 32,58 50,52" fill="#F8FAFC" fillOpacity="0.98" />
          <polygon points="8,38 32,58 50,52" fill="#CBD5E1" fillOpacity="0.92" />
          <polygon points="8,38 39,36 50,52" fill="#FFFFFF" fillOpacity="1" />
          {/* Center gem */}
          <polygon points="50,42 56,52 50,60 44,52" fill="#F59E0B" fillOpacity="0.85" />
        </svg>
      );

    case 'seahorse':
      return (
        <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
          {/* Crown ridge */}
          <polygon points="44,12 58,10 62,22 48,22" fill="#E2E8F0" fillOpacity="0.95" />
          {/* Snout */}
          <polygon points="62,22 86,28 84,34 62,32" fill="#FFFFFF" fillOpacity="0.96" />
          {/* Head */}
          <polygon points="42,20 66,22 64,38 40,36" fill="#FFFFFF" fillOpacity="1" />
          <polygon points="42,20 64,38 40,36" fill="#CBD5E1" fillOpacity="0.88" />
          {/* Dorsal fin */}
          <polygon points="34,42 18,48 22,62 36,56" fill="#E2E8F0" fillOpacity="0.9" />
          {/* Curved belly body */}
          <polygon points="42,36 62,38 72,56 58,72 34,64 32,46" fill="#FFFFFF" fillOpacity="0.98" />
          <polygon points="52,44 72,56 58,72 44,62" fill="#CBD5E1" fillOpacity="0.92" />
          {/* Curled tail */}
          <polygon points="36,64 56,72 48,88 30,86 28,74" fill="#F1F5F9" fillOpacity="0.96" />
          <polygon points="48,88 30,86 38,76 46,80" fill="#94A3B8" fillOpacity="0.45" />
          {/* Eye */}
          <circle cx="56" cy="27" r="2.8" fill="#0F172A" />
        </svg>
      );

    case 'crab_cast':
      return (
        <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
          {/* Cluster of 3 mini geometric crabs */}
          <g transform="translate(8, 12) scale(0.48)">
            <polygon points="10,22 30,28 24,44 12,40" fill="#1E293B" />
            <polygon points="90,22 70,28 76,44 88,40" fill="#1E293B" />
            <polygon points="50,36 74,50 64,74 36,74 26,50" fill="#0F172A" />
          </g>
          <g transform="translate(46, 18) scale(0.48)">
            <polygon points="10,22 30,28 24,44 12,40" fill="#FFFFFF" />
            <polygon points="90,22 70,28 76,44 88,40" fill="#E2E8F0" />
            <polygon points="50,36 74,50 64,74 36,74 26,50" fill="#FFFFFF" />
          </g>
          <g transform="translate(20, 44) scale(0.6)">
            <polygon points="10,22 30,28 24,44 12,40" fill="#FFFFFF" />
            <polygon points="90,22 70,28 76,44 88,40" fill="#E2E8F0" />
            <polygon points="50,36 74,50 64,74 36,74 26,50" fill="#0F172A" fillOpacity="0.88" />
            <polygon points="50,36 74,50 50,58" fill="#334155" />
            <circle cx="41" cy="48" r="3" fill="#FFFFFF" />
            <circle cx="59" cy="48" r="3" fill="#FFFFFF" />
          </g>
        </svg>
      );
  }
}
