import type {
  MatchFormat,
  MatchRecord,
  SessionPlayer,
  SkillTier,
} from '@matchly/types';
import { isLevelInBand } from '../levels/bands';
import { getEffectiveGames, sortWaitingPool } from './fairness';
import { getRequiredPlayerCount } from './stacks';

/** Input parameters for suggesting the next balanced match in a skill band. */
export interface SuggestMatchParams {
  sessionPlayers: SessionPlayer[];
  sportLevels: Record<string, SkillTier>;
  busyPlayerIds: ReadonlySet<string>;
  recentMatches: MatchRecord[];
  format: MatchFormat;
  bandMin: SkillTier;
  bandMax: SkillTier;
}

/** Balanced team split returned by `suggestMatch`. */
export interface SuggestedMatch {
  teamAPlayerIds: string[];
  teamBPlayerIds: string[];
  balanceDiff: number;
}

interface PairingHistoryCounts {
  teammates: Map<string, number>;
  opponents: Map<string, number>;
}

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

function getPlayerLevel(
  sportLevels: Record<string, SkillTier>,
  playerId: string,
): SkillTier | undefined {
  return Object.prototype.hasOwnProperty.call(sportLevels, playerId)
    ? sportLevels[playerId]
    : undefined;
}

function makePairKey(idA: string, idB: string): string {
  return idA < idB ? `${idA}\0${idB}` : `${idB}\0${idA}`;
}

function incrementCount(map: Map<string, number>, key: string): void {
  map.set(key, (map.get(key) ?? 0) + 1);
}

function buildHistoryCounts(
  recentMatches: readonly MatchRecord[],
): PairingHistoryCounts {
  const teammates = new Map<string, number>();
  const opponents = new Map<string, number>();

  for (const match of recentMatches) {
    if (match.status === 'cancelled') {
      continue;
    }
    const teamAIds = match.teamA.map((player) => player.id);
    const teamBIds = match.teamB.map((player) => player.id);

    for (let i = 0; i < teamAIds.length; i += 1) {
      for (let j = i + 1; j < teamAIds.length; j += 1) {
        incrementCount(teammates, makePairKey(teamAIds[i], teamAIds[j]));
      }
    }
    for (let i = 0; i < teamBIds.length; i += 1) {
      for (let j = i + 1; j < teamBIds.length; j += 1) {
        incrementCount(teammates, makePairKey(teamBIds[i], teamBIds[j]));
      }
    }
    for (const aId of teamAIds) {
      for (const bId of teamBIds) {
        incrementCount(opponents, makePairKey(aId, bId));
      }
    }
  }

  return { teammates, opponents };
}

function countRepeatTeammates(
  teamIds: readonly string[],
  teammates: ReadonlyMap<string, number>,
): number {
  let count = 0;
  for (let i = 0; i < teamIds.length; i += 1) {
    for (let j = i + 1; j < teamIds.length; j += 1) {
      count += teammates.get(makePairKey(teamIds[i], teamIds[j])) ?? 0;
    }
  }
  return count;
}

function countRepeatOpponents(
  teamAIds: readonly string[],
  teamBIds: readonly string[],
  opponents: ReadonlyMap<string, number>,
): number {
  let count = 0;
  for (const aId of teamAIds) {
    for (const bId of teamBIds) {
      count += opponents.get(makePairKey(aId, bId)) ?? 0;
    }
  }
  return count;
}

function generateCombinations<T>(items: readonly T[], size: number): T[][] {
  if (size === 0) {
    return [[]];
  }
  const results: T[][] = [];
  const current: T[] = [];

  function backtrack(startIndex: number): void {
    if (current.length === size) {
      results.push([...current]);
      return;
    }
    const remainingNeeded = size - current.length;
    const maxStart = items.length - remainingNeeded;
    for (let i = startIndex; i <= maxStart; i += 1) {
      current.push(items[i]);
      backtrack(i + 1);
      current.pop();
    }
  }

  backtrack(0);
  return results;
}

function evaluateGroupPairings(
  group: readonly SessionPlayer[],
  levelByPlayerId: ReadonlyMap<string, SkillTier>,
  history: PairingHistoryCounts,
  format: MatchFormat,
): { suggestion: SuggestedMatch; score: number } {
  if (format === 'singles') {
    const aId = group[0].playerId;
    const bId = group[1].playerId;
    const balanceDiff = Math.abs(
      levelByPlayerId.get(aId)! - levelByPlayerId.get(bId)!,
    );
    const repeatOpponentCount = countRepeatOpponents(
      [aId],
      [bId],
      history.opponents,
    );
    return {
      suggestion: {
        teamAPlayerIds: [aId],
        teamBPlayerIds: [bId],
        balanceDiff,
      },
      score: balanceDiff * 10 + repeatOpponentCount,
    };
  }

  let bestSuggestion: SuggestedMatch | null = null;
  let bestScore = Infinity;

  for (const [teamAIndices, teamBIndices] of DOUBLES_PAIRINGS) {
    const teamAIds = [
      group[teamAIndices[0]].playerId,
      group[teamAIndices[1]].playerId,
    ];
    const teamBIds = [
      group[teamBIndices[0]].playerId,
      group[teamBIndices[1]].playerId,
    ];
    const sumA =
      levelByPlayerId.get(teamAIds[0])! + levelByPlayerId.get(teamAIds[1])!;
    const sumB =
      levelByPlayerId.get(teamBIds[0])! + levelByPlayerId.get(teamBIds[1])!;
    const balanceDiff = Math.abs(sumA - sumB);
    const repeatTeammateCount =
      countRepeatTeammates(teamAIds, history.teammates) +
      countRepeatTeammates(teamBIds, history.teammates);
    const repeatOpponentCount = countRepeatOpponents(
      teamAIds,
      teamBIds,
      history.opponents,
    );
    const score =
      balanceDiff * 10 + repeatTeammateCount * 3 + repeatOpponentCount;

    if (score < bestScore) {
      bestScore = score;
      bestSuggestion = {
        teamAPlayerIds: teamAIds,
        teamBPlayerIds: teamBIds,
        balanceDiff,
      };
    }
  }

  return {
    suggestion: bestSuggestion!,
    score: bestScore,
  };
}

/**
 * Suggest the fairest and best-balanced upcoming match within `[bandMin, bandMax]`.
 * Players missing a sport rating (`undefined`) or outside the band are excluded safely.
 * Returns `null` when fewer than 4 (doubles) or 2 (singles) eligible players are waiting.
 */
export function suggestMatch(
  params: SuggestMatchParams,
): SuggestedMatch | null {
  const {
    sessionPlayers,
    sportLevels,
    busyPlayerIds,
    recentMatches,
    format,
    bandMin,
    bandMax,
  } = params;

  const requiredCount = getRequiredPlayerCount(format);
  const waitingPool = sortWaitingPool(sessionPlayers, busyPlayerIds);

  const levelByPlayerId = new Map<string, SkillTier>();
  const eligible: SessionPlayer[] = [];
  for (const player of waitingPool) {
    if (levelByPlayerId.has(player.playerId)) {
      continue;
    }
    const level = getPlayerLevel(sportLevels, player.playerId);
    if (isLevelInBand(level, bandMin, bandMax) && level !== undefined) {
      levelByPlayerId.set(player.playerId, level);
      eligible.push(player);
    }
  }

  if (eligible.length < requiredCount) {
    return null;
  }

  // Always prioritize `deferPriority === 'next'` players in FIFO waitSince order.
  const nextPlayers = eligible.filter(
    (player) => player.deferPriority === 'next',
  );
  const lockedNext = nextPlayers.slice(0, requiredCount);
  const lockedIds = new Set(lockedNext.map((player) => player.playerId));

  const windowSize = Math.min(eligible.length, requiredCount + 2);
  const flexibleCandidates =
    lockedNext.length === requiredCount
      ? []
      : eligible.filter(
          (player, index) =>
            index < windowSize && !lockedIds.has(player.playerId),
        );

  const slotsRemaining = requiredCount - lockedNext.length;
  const candidateCombinations = generateCombinations(
    flexibleCandidates,
    slotsRemaining,
  );
  const history = buildHistoryCounts(recentMatches);

  let bestSuggestion: SuggestedMatch | null = null;
  let bestTotalEffectiveGames = Infinity;
  let bestScore = Infinity;
  let bestTotalWaitSince = Infinity;

  for (const extraPlayers of candidateCombinations) {
    const group = [...lockedNext, ...extraPlayers];
    const totalEffectiveGames = group.reduce(
      (sum, player) => sum + getEffectiveGames(player),
      0,
    );
    if (totalEffectiveGames > bestTotalEffectiveGames) {
      continue;
    }

    const { suggestion, score } = evaluateGroupPairings(
      group,
      levelByPlayerId,
      history,
      format,
    );
    const totalWaitSince = group.reduce(
      (sum, player) => sum + player.waitSince,
      0,
    );

    const isBetter =
      totalEffectiveGames < bestTotalEffectiveGames ||
      (totalEffectiveGames === bestTotalEffectiveGames && score < bestScore) ||
      (totalEffectiveGames === bestTotalEffectiveGames &&
        score === bestScore &&
        totalWaitSince < bestTotalWaitSince);

    if (isBetter) {
      bestTotalEffectiveGames = totalEffectiveGames;
      bestScore = score;
      bestTotalWaitSince = totalWaitSince;
      bestSuggestion = suggestion;
    }
  }

  return bestSuggestion;
}
