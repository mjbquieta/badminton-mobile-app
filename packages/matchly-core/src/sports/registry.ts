import type { SportDefinition, SportId } from '@matchly/types';

/** Error thrown when looking up a sport ID that is not registered in SPORT_REGISTRY. */
export class UnknownSportError extends Error {
  readonly sportId: string;

  constructor(sportId: string) {
    super(`Unknown sport: "${sportId}"`);
    this.name = 'UnknownSportError';
    this.sportId = sportId;
  }
}

/** Central declarative registry of supported queueing sports and their defaults. */
export const SPORT_REGISTRY: Readonly<Record<string, SportDefinition>> = Object.freeze({
  badminton: {
    id: 'badminton',
    name: 'Badminton',
    accentTheme: 'emerald',
    defaultTargetScore: 21,
    supportedFormats: ['doubles', 'singles'],
    defaultFormat: 'doubles',
    supportedQueueModes: ['skill-band', 'paddle-stack'],
    defaultQueueMode: 'skill-band',
    courtSvgKey: 'badminton',
  },
  pickleball: {
    id: 'pickleball',
    name: 'Pickleball',
    accentTheme: 'clay',
    defaultTargetScore: 11,
    supportedFormats: ['doubles', 'singles'],
    defaultFormat: 'doubles',
    supportedQueueModes: ['paddle-stack', 'skill-band'],
    defaultQueueMode: 'paddle-stack',
    courtSvgKey: 'pickleball',
  },
});

/** Look up a sport definition by ID, throwing UnknownSportError if unregistered. */
export function getSportDefinition(sportId: SportId): SportDefinition {
  if (!Object.prototype.hasOwnProperty.call(SPORT_REGISTRY, sportId)) {
    throw new UnknownSportError(sportId);
  }
  return SPORT_REGISTRY[sportId];
}

/** Return all registered sport definitions in registration order. */
export function listSports(): SportDefinition[] {
  return Object.values(SPORT_REGISTRY);
}
