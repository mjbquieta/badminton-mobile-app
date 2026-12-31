'use client';

import { formatLevelLabel, getVisibleSkillTiers } from '@matchly/core';
import type { LevelScale } from '@matchly/types';

export interface LevelScaleBreakdownProps {
  levelScale: LevelScale;
}

export function LevelScaleBreakdown({ levelScale }: LevelScaleBreakdownProps) {
  const tiers = getVisibleSkillTiers(levelScale);

  return (
    <div className="rounded-xl border border-canvas-border bg-canvas px-4 py-3.5">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
          {levelScale === '7-tier'
            ? '7-Tier Breakdown'
            : '4-Tier Breakdown'}
        </span>
        <span className="text-xs text-ink-muted">
          {tiers.length} levels
        </span>
      </div>
      <ol className="flex flex-wrap gap-2">
        {tiers.map((tier, index) => (
          <li
            key={tier}
            className="inline-flex items-center gap-1.5 rounded-lg border border-canvas-border bg-canvas-panel px-2.5 py-1 text-xs font-medium text-ink shadow-sm"
          >
            <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-stage text-[10px] font-bold text-white">
              {index + 1}
            </span>
            <span>{formatLevelLabel(tier)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
