export {
  SPORT_REGISTRY,
  UnknownSportError,
  getSportDefinition,
  listSports,
} from './sports/registry';

export {
  getVisibleSkillTiers,
  getSkillBandPresets,
  isLevelInBand,
  formatLevelLabel,
  normalizeLevelForScale,
} from './levels/bands';

export {
  getEffectiveGames,
  sortWaitingPool,
  computeLatecomerOffset,
} from './queue/fairness';

export {
  SwapValidationError,
  applySwapAndDisposition,
  type SwapInput,
  type SwapResult,
} from './queue/swap';

export {
  suggestMatch,
  type SuggestMatchParams,
  type SuggestedMatch,
} from './queue/suggest';

export {
  StackValidationError,
  getRequiredPlayerCount,
  isStackReady,
  addPaddleToStack,
  splitStackIntoTeams,
  findNextCompatibleQueueItem,
} from './queue/stacks';
