import type { SessionPlayer } from '@matchly/types';

/** Return the fairness-adjusted game count used to order the waiting pool. */
export function getEffectiveGames(
  player: Pick<SessionPlayer, 'gamesPlayed' | 'queueGamesOffset'>,
): number {
  return player.gamesPlayed + player.queueGamesOffset;
}

/**
 * Return eligible active waiting players sorted deterministically:
 * 1. `deferPriority === 'next'` first (oldest `waitSince` first)
 * 2. Lowest `effectiveGames` (`gamesPlayed + queueGamesOffset`) ascending
 * 3. Oldest `waitSince` ascending
 */
export function sortWaitingPool(
  players: SessionPlayer[],
  busyPlayerIds: ReadonlySet<string>,
): SessionPlayer[] {
  return players
    .filter(
      (player) =>
        player.status === 'active' && !busyPlayerIds.has(player.playerId),
    )
    .sort((a, b) => {
      const aNext = a.deferPriority === 'next';
      const bNext = b.deferPriority === 'next';
      if (aNext !== bNext) {
        return aNext ? -1 : 1;
      }
      if (aNext && bNext) {
        return a.waitSince - b.waitSince;
      }
      const gamesDiff = getEffectiveGames(a) - getEffectiveGames(b);
      if (gamesDiff !== 0) {
        return gamesDiff;
      }
      return a.waitSince - b.waitSince;
    });
}

/**
 * Compute the non-negative `queueGamesOffset` for a latecomer or returning player
 * so they enter rotation at the current minimum `gamesPlayed` among active players.
 */
export function computeLatecomerOffset(
  playerGamesPlayed: number,
  activePlayers: SessionPlayer[],
): number {
  const active = activePlayers.filter((player) => player.status === 'active');
  if (active.length === 0) {
    return 0;
  }
  const minActiveGamesPlayed = Math.min(
    ...active.map((player) => player.gamesPlayed),
  );
  return Math.max(0, minActiveGamesPlayed - playerGamesPlayed);
}
