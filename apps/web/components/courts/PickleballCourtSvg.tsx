import React from 'react';

export interface PickleballCourtSvgProps {
  /** Renders a calmer dimmed surface when a court is open/idle. */
  dimmed?: boolean;
  className?: string;
}

/**
 * Authentic top-down pickleball court SVG matching Split-Contrast Court Studio.
 * Proportions reflect the 44ft x 20ft USAPA court with Pro Blue surface,
 * Clay-Orange Non-Volley Zone (Kitchen), center service lines, and dashed net.
 */
export function PickleballCourtSvg({
  dimmed = false,
  className = 'h-full w-full',
}: PickleballCourtSvgProps) {
  const apronFill = dimmed ? '#163A5B' : '#1E4E79';
  const courtFill = dimmed ? '#1D4E80' : '#2563A6';
  const kitchenFill = dimmed ? '#9A4522' : '#C2592B';
  const lineOpacity = dimmed ? 0.45 : 0.94;
  const netOpacity = dimmed ? 0.52 : 0.96;

  return (
    <svg
      viewBox="0 0 440 220"
      className={className}
      role="img"
      aria-label="Top-down pickleball court"
      data-court-svg="pickleball"
      fill="none"
    >
      {/* Court surround apron */}
      <rect x="0" y="0" width="440" height="220" rx="10" fill={apronFill} />

      {/* Main Pro Blue playing surface (44ft x 20ft proportional) */}
      <rect x="20" y="18" width="400" height="184" fill={courtFill} />

      {/* Contrasting Clay-Orange Non-Volley Zone / Kitchen (7ft each side of net) */}
      <rect x="156" y="18" width="64" height="184" fill={kitchenFill} />
      <rect x="220" y="18" width="64" height="184" fill={kitchenFill} />

      {/* Outer court boundary */}
      <rect
        x="20"
        y="18"
        width="400"
        height="184"
        stroke="#FFFFFF"
        strokeOpacity={lineOpacity}
        strokeWidth="2.2"
      />

      {/* Non-Volley Zone (Kitchen) lines */}
      <line
        x1="156"
        y1="18"
        x2="156"
        y2="202"
        stroke="#FFFFFF"
        strokeOpacity={lineOpacity}
        strokeWidth="2.1"
      />
      <line
        x1="284"
        y1="18"
        x2="284"
        y2="202"
        stroke="#FFFFFF"
        strokeOpacity={lineOpacity}
        strokeWidth="2.1"
      />

      {/* Left and right center service lines */}
      <line
        x1="20"
        y1="110"
        x2="156"
        y2="110"
        stroke="#FFFFFF"
        strokeOpacity={lineOpacity}
        strokeWidth="2"
      />
      <line
        x1="284"
        y1="110"
        x2="420"
        y2="110"
        stroke="#FFFFFF"
        strokeOpacity={lineOpacity}
        strokeWidth="2"
      />

      {/* Dashed center net and post markers */}
      <line
        x1="220"
        y1="9"
        x2="220"
        y2="211"
        stroke="#FFFFFF"
        strokeOpacity={netOpacity}
        strokeWidth="3"
        strokeDasharray="6 4"
      />
      <circle cx="220" cy="9" r="3" fill="#FFFFFF" fillOpacity={netOpacity} />
      <circle cx="220" cy="211" r="3" fill="#FFFFFF" fillOpacity={netOpacity} />
    </svg>
  );
}
