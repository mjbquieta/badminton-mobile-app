import React from 'react';

export interface BadmintonCourtSvgProps {
  /** Renders a calmer dimmed surface when a court is open/idle. */
  dimmed?: boolean;
  className?: string;
}

/**
 * Authentic top-down doubles badminton court SVG matching Split-Contrast Court Studio.
 * Proportions reflect the 13.4m x 6.1m BWF court geometry with doubles alleys,
 * long doubles service lines, short service lines, center service lines, and dashed net.
 */
export function BadmintonCourtSvg({
  dimmed = false,
  className = 'h-full w-full',
}: BadmintonCourtSvgProps) {
  const apronFill = dimmed ? '#12462B' : '#18603C';
  const courtFill = dimmed ? '#185C3A' : '#1F7A4C';
  const lineOpacity = dimmed ? 0.45 : 0.92;
  const alleyLineOpacity = dimmed ? 0.4 : 0.86;
  const netOpacity = dimmed ? 0.52 : 0.96;

  return (
    <svg
      viewBox="0 0 440 220"
      className={className}
      role="img"
      aria-label="Top-down badminton court"
      data-court-svg="badminton"
      fill="none"
    >
      {/* Court surround apron */}
      <rect x="0" y="0" width="440" height="220" rx="10" fill={apronFill} />

      {/* Main emerald playing surface (13.4m x 6.1m proportional) */}
      <rect x="20" y="18" width="400" height="184" fill={courtFill} />

      {/* Outer doubles boundary */}
      <rect
        x="20"
        y="18"
        width="400"
        height="184"
        stroke="#FFFFFF"
        strokeOpacity={lineOpacity}
        strokeWidth="2.2"
      />

      {/* Top and bottom singles sidelines (doubles alleys) */}
      <line
        x1="20"
        y1="32"
        x2="420"
        y2="32"
        stroke="#FFFFFF"
        strokeOpacity={alleyLineOpacity}
        strokeWidth="1.6"
      />
      <line
        x1="20"
        y1="188"
        x2="420"
        y2="188"
        stroke="#FFFFFF"
        strokeOpacity={alleyLineOpacity}
        strokeWidth="1.6"
      />

      {/* Long doubles service lines */}
      <line
        x1="43"
        y1="18"
        x2="43"
        y2="202"
        stroke="#FFFFFF"
        strokeOpacity={alleyLineOpacity}
        strokeWidth="1.6"
      />
      <line
        x1="397"
        y1="18"
        x2="397"
        y2="202"
        stroke="#FFFFFF"
        strokeOpacity={alleyLineOpacity}
        strokeWidth="1.6"
      />

      {/* Short service lines */}
      <line
        x1="161"
        y1="18"
        x2="161"
        y2="202"
        stroke="#FFFFFF"
        strokeOpacity={lineOpacity}
        strokeWidth="2"
      />
      <line
        x1="279"
        y1="18"
        x2="279"
        y2="202"
        stroke="#FFFFFF"
        strokeOpacity={lineOpacity}
        strokeWidth="2"
      />

      {/* Left and right center service lines */}
      <line
        x1="20"
        y1="110"
        x2="161"
        y2="110"
        stroke="#FFFFFF"
        strokeOpacity={alleyLineOpacity}
        strokeWidth="1.75"
      />
      <line
        x1="279"
        y1="110"
        x2="420"
        y2="110"
        stroke="#FFFFFF"
        strokeOpacity={alleyLineOpacity}
        strokeWidth="1.75"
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
