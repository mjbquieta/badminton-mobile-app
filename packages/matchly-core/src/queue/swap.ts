import type { QueueItem, SessionPlayer, SkillTier, SwapDisposition } from '@matchly/types';
import { isLevelInBand } from '../levels/bands';
import { getEffectiveGames } from './fairness';

/** Input payload for atomically swapping or removing a player from a queued item. */
export interface SwapInput {
  queueItems: QueueItem[];
  sessionPlayers: SessionPlayer[];
  sportLevels: Record<string, SkillTier>;
  busyOnCourtIds: ReadonlySet<string>;
  targetQueueItemId: string;
  removedPlayerId: string;
  replacementPlayerId: string | null;
  disposition: SwapDisposition;
  now: number;
}

/** Immutable updated queue items, session players, and optional auto-placement destination. */
export interface SwapResult {
  queueItems: QueueItem[];
  sessionPlayers: SessionPlayer[];
  placedIntoQueueItemId?: string;
}

/** Error thrown when a swap/defer request violates live queue invariants. */
export class SwapValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SwapValidationError';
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

function getSideCapacity(format: QueueItem['format']): number {
  return format === 'doubles' ? 2 : 1;
}

function itemContainsPlayer(item: QueueItem, playerId: string): boolean {
  return (
    item.teamAPlayerIds.includes(playerId) ||
    item.teamBPlayerIds.includes(playerId)
  );
}

function collectQueuedPlayerIds(items: readonly QueueItem[]): Set<string> {
  const ids = new Set<string>();
  for (const item of items) {
    if (item.status !== 'queued') {
      continue;
    }
    for (const id of item.teamAPlayerIds) {
      ids.add(id);
    }
    for (const id of item.teamBPlayerIds) {
      ids.add(id);
    }
  }
  return ids;
}

function replaceOrRemoveInTarget(
  target: QueueItem,
  removedPlayerId: string,
  replacementPlayerId: string | null,
): QueueItem {
  const mapTeam = (team: readonly string[]): string[] => {
    if (replacementPlayerId === null) {
      return team.filter((id) => id !== removedPlayerId);
    }
    return team.map((id) => (id === removedPlayerId ? replacementPlayerId : id));
  };

  return {
    ...target,
    teamAPlayerIds: mapTeam(target.teamAPlayerIds),
    teamBPlayerIds: mapTeam(target.teamBPlayerIds),
  };
}

function insertIntoOpenSlot(item: QueueItem, playerId: string): QueueItem {
  const sideCapacity = getSideCapacity(item.format);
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

function hasOpenSlot(item: QueueItem): boolean {
  const sideCapacity = getSideCapacity(item.format);
  return (
    item.teamAPlayerIds.length < sideCapacity ||
    item.teamBPlayerIds.length < sideCapacity
  );
}

/**
 * Purely apply the mandatory mid-queue Swap Confirmation flow ("Laurie flow").
 * Validates eligibility and mutates no inputs, returning fresh arrays and updated copies.
 */
export function applySwapAndDisposition(input: SwapInput): SwapResult {
  const {
    queueItems,
    sessionPlayers,
    sportLevels,
    busyOnCourtIds,
    targetQueueItemId,
    removedPlayerId,
    replacementPlayerId,
    disposition,
    now,
  } = input;

  const targetItem = queueItems.find((item) => item.id === targetQueueItemId);
  if (!targetItem) {
    throw new SwapValidationError(`Queue item not found: "${targetQueueItemId}"`);
  }
  if (targetItem.status !== 'queued') {
    throw new SwapValidationError(
      `Cannot swap player in queue item "${targetQueueItemId}" with status "${targetItem.status}"`,
    );
  }
  if (!itemContainsPlayer(targetItem, removedPlayerId)) {
    throw new SwapValidationError(
      `Player "${removedPlayerId}" is not in queue item "${targetQueueItemId}"`,
    );
  }

  const removedPlayer = sessionPlayers.find(
    (player) => player.playerId === removedPlayerId,
  );
  if (!removedPlayer) {
    throw new SwapValidationError(
      `Removed player "${removedPlayerId}" is not in the session`,
    );
  }

  if (replacementPlayerId === null) {
    if (targetItem.kind !== 'stack') {
      throw new SwapValidationError(
        `Cannot leave a slot open on a "${targetItem.kind}" item; only "stack" items may have open slots`,
      );
    }
  } else {
    if (replacementPlayerId === removedPlayerId) {
      throw new SwapValidationError(
        `Cannot replace player "${removedPlayerId}" with themselves`,
      );
    }
    const replacementPlayer = sessionPlayers.find(
      (player) => player.playerId === replacementPlayerId,
    );
    if (!replacementPlayer) {
      throw new SwapValidationError(
        `Replacement player "${replacementPlayerId}" is not in the session`,
      );
    }
    if (replacementPlayer.status === 'away') {
      throw new SwapValidationError(
        `Cannot swap in player "${replacementPlayerId}" because they are away`,
      );
    }
    if (busyOnCourtIds.has(replacementPlayerId)) {
      throw new SwapValidationError(
        `Cannot swap in player "${replacementPlayerId}" because they are already on court`,
      );
    }
    const queuedPlayerIds = collectQueuedPlayerIds(queueItems);
    if (queuedPlayerIds.has(replacementPlayerId)) {
      throw new SwapValidationError(
        `Cannot swap in player "${replacementPlayerId}" because they are already in an active queued item`,
      );
    }
  }

  const updatedTarget = replaceOrRemoveInTarget(
    targetItem,
    removedPlayerId,
    replacementPlayerId,
  );

  let nextQueueItems = queueItems.map((item) =>
    item.id === targetItem.id ? updatedTarget : item,
  );
  let placedIntoQueueItemId: string | undefined;

  let updatedRemovedPlayer: SessionPlayer = removedPlayer;

  if (disposition === 'queue_next') {
    const removedLevel = getPlayerLevel(sportLevels, removedPlayerId);
    const compatibleLaterStack = nextQueueItems
      .filter(
        (item) =>
          item.status === 'queued' &&
          item.id !== targetItem.id &&
          item.position > targetItem.position &&
          item.kind === 'stack' &&
          hasOpenSlot(item) &&
          !itemContainsPlayer(item, removedPlayerId) &&
          isLevelInBand(removedLevel, item.skillBandMin, item.skillBandMax),
      )
      .sort((a, b) => a.position - b.position)[0];

    if (compatibleLaterStack) {
      placedIntoQueueItemId = compatibleLaterStack.id;
      nextQueueItems = nextQueueItems.map((item) =>
        item.id === compatibleLaterStack.id
          ? insertIntoOpenSlot(item, removedPlayerId)
          : item,
      );
      updatedRemovedPlayer = {
        ...removedPlayer,
        deferPriority: null,
      };
    } else {
      updatedRemovedPlayer = {
        ...removedPlayer,
        deferPriority: 'next',
      };
    }
  } else if (disposition === 'queue_last') {
    const queuedAfterSwap = collectQueuedPlayerIds(nextQueueItems);
    const activeWaiting = sessionPlayers.filter(
      (player) =>
        player.playerId !== removedPlayerId &&
        player.status === 'active' &&
        !busyOnCourtIds.has(player.playerId) &&
        !queuedAfterSwap.has(player.playerId),
    );
    const sameBandWaiting = activeWaiting.filter((player) =>
      isLevelInBand(
        getPlayerLevel(sportLevels, player.playerId),
        targetItem.skillBandMin,
        targetItem.skillBandMax,
      ),
    );
    const comparisonPool =
      sameBandWaiting.length > 0 ? sameBandWaiting : activeWaiting;

    let nextOffset = removedPlayer.queueGamesOffset;
    if (comparisonPool.length > 0) {
      const maxEffectiveGames = Math.max(
        ...comparisonPool.map((player) => getEffectiveGames(player)),
      );
      const requiredOffset = Math.max(
        0,
        maxEffectiveGames - removedPlayer.gamesPlayed,
      );
      nextOffset = Math.max(removedPlayer.queueGamesOffset, requiredOffset);
    }

    updatedRemovedPlayer = {
      ...removedPlayer,
      queueGamesOffset: nextOffset,
      waitSince: now,
      deferPriority: null,
    };
  } else {
    updatedRemovedPlayer = {
      ...removedPlayer,
      status: 'away',
      deferPriority: null,
    };
  }

  const nextSessionPlayers = sessionPlayers.map((player) => {
    if (player.playerId === removedPlayerId) {
      return updatedRemovedPlayer;
    }
    if (
      replacementPlayerId !== null &&
      player.playerId === replacementPlayerId &&
      player.deferPriority !== null
    ) {
      return {
        ...player,
        deferPriority: null,
      };
    }
    return player;
  });

  if (placedIntoQueueItemId !== undefined) {
    return {
      queueItems: nextQueueItems,
      sessionPlayers: nextSessionPlayers,
      placedIntoQueueItemId,
    };
  }

  return {
    queueItems: nextQueueItems,
    sessionPlayers: nextSessionPlayers,
  };
}
