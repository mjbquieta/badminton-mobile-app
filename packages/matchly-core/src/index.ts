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
