import { getSportDefinition, UnknownSportError } from '@matchly/core';
import type { SportId } from '@matchly/types';
import React from 'react';
import { BadmintonCourtSvg } from './BadmintonCourtSvg';
import { PickleballCourtSvg } from './PickleballCourtSvg';

export interface SportCourtSvgProps {
  sportId: SportId;
  /** Renders a calmer dimmed surface when the court is open/idle. */
  dimmed?: boolean;
  className?: string;
}

function NeutralFallbackCourtSvg({
  dimmed = false,
  className = 'h-full w-full',
}: {
  dimmed?: boolean;
  className?: string;
}) {
  const apronFill = dimmed ? '#27272A' : '#323238';
  const courtFill = dimmed ? '#35353B' : '#43434C';
  const lineOpacity = dimmed ? 0.4 : 0.88;

  return (
    <svg
      viewBox="0 0 440 220"
      className={className}
      role="img"
      aria-label="Top-down court diagram"
      data-court-svg="fallback"
      fill="none"
    >
      <rect x="0" y="0" width="440" height="220" rx="10" fill={apronFill} />
      <rect x="20" y="18" width="400" height="184" fill={courtFill} />
      <rect
        x="20"
        y="18"
        width="400"
        height="184"
        stroke="#FFFFFF"
        strokeOpacity={lineOpacity}
        strokeWidth="2.2"
      />
      <line
        x1="20"
        y1="110"
        x2="420"
        y2="110"
        stroke="#FFFFFF"
        strokeOpacity={lineOpacity * 0.75}
        strokeWidth="1.6"
      />
      <line
        x1="220"
        y1="9"
        x2="220"
        y2="211"
        stroke="#FFFFFF"
        strokeOpacity={lineOpacity}
        strokeWidth="3"
        strokeDasharray="6 4"
      />
      <circle cx="220" cy="9" r="3" fill="#FFFFFF" fillOpacity={lineOpacity} />
      <circle cx="220" cy="211" r="3" fill="#FFFFFF" fillOpacity={lineOpacity} />
    </svg>
  );
}

/**
 * Registry-mapped top-down court SVG renderer.
 * Resolves `getSportDefinition(sportId).courtSvgKey` and falls back gracefully
 * to a neutral court diagram for any future registered or unknown sport key.
 */
export function SportCourtSvg({
  sportId,
  dimmed = false,
  className = 'h-full w-full',
}: SportCourtSvgProps) {
  let courtSvgKey: string | null = null;
  try {
    courtSvgKey = getSportDefinition(sportId).courtSvgKey;
  } catch (error) {
    if (error instanceof UnknownSportError) {
      courtSvgKey = null;
    } else {
      throw error;
    }
  }

  switch (courtSvgKey) {
    case 'badminton':
      return <BadmintonCourtSvg dimmed={dimmed} className={className} />;
    case 'pickleball':
      return <PickleballCourtSvg dimmed={dimmed} className={className} />;
    default:
      return <NeutralFallbackCourtSvg dimmed={dimmed} className={className} />;
  }
}
