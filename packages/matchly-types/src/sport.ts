/**
 * Extensible sport identifier. Known launch sports are 'badminton' and 'pickleball';
 * additional sports can be registered via the sport plugin registry without schema changes.
 */
export type SportId = 'badminton' | 'pickleball' | (string & {});

/** Visual accent theme token associated with a sport on the Live Courts Stage. */
export type AccentTheme = 'emerald' | 'clay';

/** Supported queueing workflows for a live session. */
export type QueueMode = 'skill-band' | 'paddle-stack';

/** Supported match formats for a court or queue item. */
export type MatchFormat = 'doubles' | 'singles';

/** Declarative metadata and defaults for a queueing sport. */
export interface SportDefinition {
  id: SportId;
  name: string;
  accentTheme: AccentTheme;
  defaultTargetScore: number;
  supportedFormats: MatchFormat[];
  defaultFormat: MatchFormat;
  supportedQueueModes: QueueMode[];
  defaultQueueMode: QueueMode;
  courtSvgKey: string;
}
