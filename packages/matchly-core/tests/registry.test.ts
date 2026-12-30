import { describe, it, expect } from 'vitest';
import {
  SPORT_REGISTRY,
  UnknownSportError,
  getSportDefinition,
  listSports,
} from '../src/sports/registry';

describe('SPORT_REGISTRY', () => {
  it('registers badminton and pickleball with spec defaults', () => {
    const badminton = getSportDefinition('badminton');
    expect(badminton).toMatchObject({
      id: 'badminton',
      name: 'Badminton',
      accentTheme: 'emerald',
      defaultTargetScore: 21,
      supportedFormats: ['doubles', 'singles'],
      defaultFormat: 'doubles',
      supportedQueueModes: ['skill-band', 'paddle-stack'],
      defaultQueueMode: 'skill-band',
      courtSvgKey: 'badminton',
    });

    const pickleball = getSportDefinition('pickleball');
    expect(pickleball).toMatchObject({
      id: 'pickleball',
      name: 'Pickleball',
      accentTheme: 'clay',
      defaultTargetScore: 11,
      supportedFormats: ['doubles', 'singles'],
      defaultFormat: 'doubles',
      supportedQueueModes: ['paddle-stack', 'skill-band'],
      defaultQueueMode: 'paddle-stack',
      courtSvgKey: 'pickleball',
    });

    expect(listSports().map((s) => s.id)).toEqual(['badminton', 'pickleball']);
    expect(Object.keys(SPORT_REGISTRY)).toEqual(['badminton', 'pickleball']);
  });

  it('throws on unregistered sport IDs', () => {
    expect(() => getSportDefinition('curling')).toThrow(UnknownSportError);
    expect(() => getSportDefinition('curling')).toThrow(/Unknown sport/i);
  });
});
