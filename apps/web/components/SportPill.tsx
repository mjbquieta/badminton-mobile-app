import type { SportId } from '@matchly/types';
import React from 'react';

export interface SportPillProps {
  sportId: SportId;
  label?: string;
  tone?: 'light' | 'dark';
  className?: string;
}

export function SportPill({
  sportId,
  label,
  tone = 'light',
  className = '',
}: SportPillProps) {
  const isPickleball = sportId === 'pickleball';
  const displayLabel =
    label ?? (isPickleball ? 'Pickleball' : sportId === 'badminton' ? 'Badminton' : sportId);

  const colorClasses =
    tone === 'dark'
      ? isPickleball
        ? 'border-orange-500/35 bg-orange-500/15 text-orange-200'
        : 'border-emerald-500/35 bg-emerald-500/15 text-emerald-200'
      : isPickleball
        ? 'border-orange-200 bg-orange-50 text-orange-800'
        : 'border-emerald-200 bg-emerald-50 text-emerald-800';

  const dotClass = isPickleball ? 'bg-pickleball' : 'bg-badminton';

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${colorClasses} ${className}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} aria-hidden="true" />
      <span>{displayLabel}</span>
    </span>
  );
}
