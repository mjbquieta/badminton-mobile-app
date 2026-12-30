export * from './schema';
export { db, getDb, getSqlClient } from './client';
export type { MatchlyDatabase } from './client';

export {
  SESSION_UPDATE_CHANNEL,
  notifySessionUpdate,
  subscribeToSessionUpdates,
} from './realtime/notify';
export type { SqlExecutor } from './realtime/notify';

export { clubsRepo } from './repositories/clubs';
export type { CreateClubInput, UpdateClubPatch } from './repositories/clubs';

export { playersRepo } from './repositories/players';
export type {
  BulkImportPlayerRow,
  CreatePlayerInput,
  ListClubPlayersOptions,
  UpdatePlayerPatch,
} from './repositories/players';

export {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  QueueValidationError,
  buildLiveDisplayProjection,
  generateShareCode,
  sessionsRepo,
} from './repositories/sessions';
export type {
  CreateSessionCourtInput,
  CreateSessionInput,
  CreateSessionPlayerInput,
  DbExecutor,
} from './repositories/sessions';

export {
  assertPlayersAvailableForQueue,
  queueActionsRepo,
} from './repositories/queue-actions';
export type {
  AddSessionCourtInput,
  CreateManualQueueItemInput,
  FinishCourtMatchInput,
  PromoteQueueItemInput,
  SuggestNextQueueItemInput,
  SwapQueuePlayerInput,
  UpdateSessionCourtPatch,
  WalkInPlayerInput,
} from './repositories/queue-actions';

export { historyRepo } from './repositories/history';
export type {
  LeaderboardEntry,
  LeaderboardFilters,
  MatchHistoryFilters,
} from './repositories/history';
