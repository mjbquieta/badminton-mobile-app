import { formatLevelLabel, normalizeLevelForScale } from '@matchly/core';
import type { Gender, LevelScale, SkillTier } from '@matchly/types';

export interface ParsedBulkPlayerRow {
  name: string;
  gender: Gender;
  level: SkillTier;
}

export interface BulkParseError {
  lineNumber: number;
  raw: string;
  message: string;
}

export interface BulkParseResult {
  rows: ParsedBulkPlayerRow[];
  errors: BulkParseError[];
}

const LEVEL_LOOKUP = new Map<string, SkillTier>();
for (const tier of [1, 2, 3, 4, 5, 6, 7] as SkillTier[]) {
  LEVEL_LOOKUP.set(String(tier), tier);
  LEVEL_LOOKUP.set(formatLevelLabel(tier, false).toLowerCase(), tier);
  LEVEL_LOOKUP.set(formatLevelLabel(tier, true).toLowerCase(), tier);
}
LEVEL_LOOKUP.set('beg', 1);
LEVEL_LOOKUP.set('hbeg', 2);
LEVEL_LOOKUP.set('high beg', 2);
LEVEL_LOOKUP.set('int', 3);
LEVEL_LOOKUP.set('hint', 4);
LEVEL_LOOKUP.set('high int', 4);
LEVEL_LOOKUP.set('adv', 5);
LEVEL_LOOKUP.set('hadv', 6);
LEVEL_LOOKUP.set('high adv', 6);

function parseGender(raw: string): Gender | null {
  const token = raw.trim().toLowerCase();
  if (token === 'm' || token === 'male') return 'MALE';
  if (token === 'f' || token === 'female') return 'FEMALE';
  return null;
}

function parseLevel(raw: string, scale: LevelScale): SkillTier | null {
  const token = raw.trim().toLowerCase().replace(/^l(?:evel|vl)?\s*/i, '');
  const matched = LEVEL_LOOKUP.get(token);
  if (!matched) return null;
  return scale === '4-tier' ? normalizeLevelForScale(matched, '4-tier') : matched;
}

function isHeaderLine(parts: string[]): boolean {
  if (parts.length < 3) return false;
  return (
    parts[0].trim().toLowerCase() === 'name' &&
    parts[1].trim().toLowerCase().includes('gender') &&
    parts[2].trim().toLowerCase().includes('level')
  );
}

/**
 * Parse pasted bulk roster rows formatted as `Name, M/F, Level`.
 * Accepts comma, semicolon, or tab delimiters and skips blank lines / header row.
 */
export function parseBulkRosterText(
  text: string,
  levelScale: LevelScale,
): BulkParseResult {
  const rows: ParsedBulkPlayerRow[] = [];
  const errors: BulkParseError[] = [];

  const lines = text.split(/\r?\n/);
  lines.forEach((rawLine, index) => {
    const trimmed = rawLine.trim();
    if (!trimmed) return;

    const delimiter = trimmed.includes('\t')
      ? '\t'
      : trimmed.includes(';')
        ? ';'
        : ',';
    const parts = trimmed.split(delimiter).map((part) => part.trim());

    if (isHeaderLine(parts)) return;

    if (parts.length < 3) {
      errors.push({
        lineNumber: index + 1,
        raw: trimmed,
        message: 'Expected "Name, M/F, Level".',
      });
      return;
    }

    const [name, rawGender, rawLevel] = parts;
    if (!name) {
      errors.push({
        lineNumber: index + 1,
        raw: trimmed,
        message: 'Player name is missing.',
      });
      return;
    }

    const gender = parseGender(rawGender);
    if (!gender) {
      errors.push({
        lineNumber: index + 1,
        raw: trimmed,
        message: `Invalid gender "${rawGender}". Use M or F.`,
      });
      return;
    }

    const level = parseLevel(rawLevel, levelScale);
    if (!level) {
      errors.push({
        lineNumber: index + 1,
        raw: trimmed,
        message: `Invalid level "${rawLevel}". Use 1–7 or a tier label.`,
      });
      return;
    }

    rows.push({ name, gender, level });
  });

  return { rows, errors };
}
