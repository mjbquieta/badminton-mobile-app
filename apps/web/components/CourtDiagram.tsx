import type { SportId } from '@matchly/types';

export interface CourtDiagramProps {
  sportId: SportId;
  className?: string;
}

/**
 * Top-down court surface illustration matching Split-Contrast Court Studio tokens.
 * Uses authentic emerald badminton geometry and Pro Blue + clay Kitchen pickleball geometry.
 */
export function CourtDiagram({ sportId, className = '' }: CourtDiagramProps) {
  if (sportId === 'pickleball') {
    return (
      <svg
        viewBox="0 0 240 120"
        className={className}
        role="img"
        aria-label="Top-down pickleball court diagram"
        fill="none"
      >
        <rect x="0" y="0" width="240" height="120" rx="8" fill="#1E4E86" />
        <rect x="14" y="14" width="212" height="92" fill="#2563A6" />
        {/* Non-volley zones (Kitchen) */}
        <rect x="82" y="14" width="38" height="92" fill="#C2592B" />
        <rect x="120" y="14" width="38" height="92" fill="#C2592B" />
        {/* Court lines */}
        <rect
          x="14"
          y="14"
          width="212"
          height="92"
          stroke="#FFFFFF"
          strokeOpacity="0.92"
          strokeWidth="2"
        />
        <line x1="82" y1="14" x2="82" y2="106" stroke="#FFFFFF" strokeOpacity="0.92" strokeWidth="2" />
        <line x1="158" y1="14" x2="158" y2="106" stroke="#FFFFFF" strokeOpacity="0.92" strokeWidth="2" />
        <line x1="14" y1="60" x2="82" y2="60" stroke="#FFFFFF" strokeOpacity="0.92" strokeWidth="2" />
        <line x1="158" y1="60" x2="226" y2="60" stroke="#FFFFFF" strokeOpacity="0.92" strokeWidth="2" />
        {/* Net */}
        <line x1="120" y1="7" x2="120" y2="113" stroke="#FFFFFF" strokeWidth="2.5" strokeDasharray="4 3" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 240 120"
      className={className}
      role="img"
      aria-label="Top-down badminton court diagram"
      fill="none"
    >
      <rect x="0" y="0" width="240" height="120" rx="8" fill="#18603C" />
      <rect x="12" y="10" width="216" height="100" fill="#1F7A4C" />
      {/* Outer boundary */}
      <rect
        x="12"
        y="10"
        width="216"
        height="100"
        stroke="#FFFFFF"
        strokeOpacity="0.92"
        strokeWidth="2"
      />
      {/* Doubles side tramlines */}
      <line x1="12" y1="18" x2="228" y2="18" stroke="#FFFFFF" strokeOpacity="0.88" strokeWidth="1.5" />
      <line x1="12" y1="102" x2="228" y2="102" stroke="#FFFFFF" strokeOpacity="0.88" strokeWidth="1.5" />
      {/* Doubles back service lines */}
      <line x1="25" y1="10" x2="25" y2="110" stroke="#FFFFFF" strokeOpacity="0.88" strokeWidth="1.5" />
      <line x1="215" y1="10" x2="215" y2="110" stroke="#FFFFFF" strokeOpacity="0.88" strokeWidth="1.5" />
      {/* Short service lines */}
      <line x1="87" y1="10" x2="87" y2="110" stroke="#FFFFFF" strokeOpacity="0.92" strokeWidth="1.75" />
      <line x1="153" y1="10" x2="153" y2="110" stroke="#FFFFFF" strokeOpacity="0.92" strokeWidth="1.75" />
      {/* Center service lines */}
      <line x1="12" y1="60" x2="87" y2="60" stroke="#FFFFFF" strokeOpacity="0.88" strokeWidth="1.5" />
      <line x1="153" y1="60" x2="228" y2="60" stroke="#FFFFFF" strokeOpacity="0.88" strokeWidth="1.5" />
      {/* Net */}
      <line x1="120" y1="5" x2="120" y2="115" stroke="#FFFFFF" strokeWidth="2.5" strokeDasharray="4 3" />
    </svg>
  );
}
