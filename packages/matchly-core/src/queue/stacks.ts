import type { MatchFormat, QueueItem, SessionCourt, SkillTier } from '@matchly/types';

const DOUBLES_PAIRINGS: readonly (readonly [
  readonly [number, number],
  readonly [number, number],
])[] = [
  [
    [0, 1],
    [2, 3],
  ],
  [
    [0, 2],
    [1, 3],
  ],
  [
    [0, 3],
    [1, 2],
  ],
];

/** Error thrown when a paddle stacking transition violates queue invariants. */
export class StackValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StackValidationError';
  }
}

function getPlayerLevel(
  sportLevels: Record<string, SkillTier>,
  playerId: string,
): SkillTier | undefined {
  return Object.prototype.hasOwnProperty.call(sportLevels, playerId)
    ? sportLevels[playerId]
    : undefined;
}

/** Return the exact player count required to fill a match or 4-off/4-on paddle stack. */
export function getRequiredPlayerCount(format: MatchFormat): 2 | 4 {
  return format === 'doubles' ? 4 : 2;
}

/** Return true iff the queue item contains the exact unique player count for its format. */
export function isStackReady(
  item: Pick<QueueItem, 'format' | 'teamAPlayerIds' | 'teamBPlayerIds'>,
): boolean {
  const required = getRequiredPlayerCount(item.format);
  const totalCount = item.teamAPlayerIds.length + item.teamBPlayerIds.length;
  if (totalCount !== required) {
    return false;
  }
  return new Set([...item.teamAPlayerIds, ...item.teamBPlayerIds]).size === required;
}

/**
 * Purely add a player's paddle into an open slot on a queued paddle stack.
 * Rejects non-queued/non-stack items, full stacks, duplicate players, and busy players.
 */
export function addPaddleToStack(
  item: QueueItem,
  playerId: string,
  busyPlayerIds: ReadonlySet<string>,
): QueueItem {
  if (item.status !== 'queued') {
    throw new StackValidationError(
      `Cannot add paddle to queue item "${item.id}" with status "${item.status}"`,
    );
  }
  if (item.kind !== 'stack') {
    throw new StackValidationError(
      `Cannot add paddle to queue item "${item.id}" of kind "${item.kind}"; expected "stack"`,
    );
  }
  const required = getRequiredPlayerCount(item.format);
  const currentCount = item.teamAPlayerIds.length + item.teamBPlayerIds.length;
  if (currentCount >= required) {
    throw new StackValidationError(
      `Cannot add paddle to stack "${item.id}" because it is already full (${currentCount}/${required})`,
    );
  }
  if (
    item.teamAPlayerIds.includes(playerId) ||
    item.teamBPlayerIds.includes(playerId)
  ) {
    throw new StackValidationError(
      `Player "${playerId}" is already in stack "${item.id}"`,
    );
  }
  if (busyPlayerIds.has(playerId)) {
    throw new StackValidationError(
      `Player "${playerId}" is currently busy and cannot join stack "${item.id}"`,
    );
  }

  const sideCapacity = required / 2;
  if (
    item.teamAPlayerIds.length < sideCapacity &&
    item.teamAPlayerIds.length <= item.teamBPlayerIds.length
  ) {
    return {
      ...item,
      teamAPlayerIds: [...item.teamAPlayerIds, playerId],
      teamBPlayerIds: [...item.teamBPlayerIds],
    };
  }
  return {
    ...item,
    teamAPlayerIds: [...item.teamAPlayerIds],
    teamBPlayerIds: [...item.teamBPlayerIds, playerId],
  };
}

/**
 * Split a full stack of 4 (doubles) or 2 (singles) player IDs into balanced teams by sport level.
 * If any stacked player lacks a sport rating, preserves the natural order without fabricating a tier.
 */
export function splitStackIntoTeams(
  playerIds: string[],
  sportLevels: Record<string, SkillTier>,
  format: MatchFormat,
): { teamAPlayerIds: string[]; teamBPlayerIds: string[] } {
  const required = getRequiredPlayerCount(format);
  if (playerIds.length !== required) {
    throw new StackValidationError(
      `Expected ${required} players for ${format} stack split, received ${playerIds.length}`,
    );
  }
  if (new Set(playerIds).size !== required) {
    throw new StackValidationError(
      `Duplicate player IDs found in ${format} stack split`,
    );
  }

  if (format === 'singles') {
    return {
      teamAPlayerIds: [playerIds[0]],
      teamBPlayerIds: [playerIds[1]],
    };
  }

  const levels = playerIds.map((id) => getPlayerLevel(sportLevels, id));
  if (levels.some((level) => level === undefined)) {
    return {
      teamAPlayerIds: [playerIds[0], playerIds[1]],
      teamBPlayerIds: [playerIds[2], playerIds[3]],
    };
  }

  const numericLevels = levels as SkillTier[];
  let bestPairing = DOUBLES_PAIRINGS[0];
  let bestDiff = Infinity;

  for (const pairing of DOUBLES_PAIRINGS) {
    const [teamAIndices, teamBIndices] = pairing;
    const sumA = numericLevels[teamAIndices[0]] + numericLevels[teamAIndices[1]];
    const sumB = numericLevels[teamBIndices[0]] + numericLevels[teamBIndices[1]];
    const diff = Math.abs(sumA - sumB);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestPairing = pairing;
    }
  }

  const [bestA, bestB] = bestPairing;
  return {
    teamAPlayerIds: [playerIds[bestA[0]], playerIds[bestA[1]]],
    teamBPlayerIds: [playerIds[bestB[0]], playerIds[bestB[1]]],
  };
}

/**
 * Find the earliest queued item compatible with a court's format and optional skill-band pin.
 * Skips non-queued items and incomplete stacks without mutating input arrays.
 */
export function findNextCompatibleQueueItem(
  queueItems: QueueItem[],
  court: SessionCourt,
): QueueItem | null {
  const compatible = queueItems
    .filter((item) => {
      if (item.status !== 'queued') {
        return false;
      }
      if (item.format !== court.format) {
        return false;
      }
      if (!isStackReady(item)) {
        return false;
      }
      const minOk =
        court.skillBandMin === null || item.skillBandMin >= court.skillBandMin;
      const maxOk =
        court.skillBandMax === null || item.skillBandMax <= court.skillBandMax;
      return minOk && maxOk;
    })
    .sort((a, b) => a.position - b.position || a.createdAt - b.createdAt);

  return compatible[0] ?? null;
}
