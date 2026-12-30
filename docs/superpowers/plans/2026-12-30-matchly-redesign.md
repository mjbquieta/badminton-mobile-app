# Matchly Multi-Sport Live Queueing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild `apps/web` as **Matchly**, a web-first, multi-club live queueing app for Badminton and Pickleball (extensible to future queueing sports) with authentic top-down court SVG cards, skill-band queueing, pickleball 4-off/4-on paddle stacking, mandatory mid-queue swap confirmation, a zero-login read-only Live TV display, and a hardened self-hosted Docker PostgreSQL backend.

**Architecture:** Introduce three clean shared packages (`@matchly/types`, `@matchly/core`, `@matchly/db`) inside the existing Turborepo monorepo while leaving legacy `apps/mobile` and `@badminton/*` packages untouched. Replace Firebase and Redux in `apps/web` with Next.js 15 App Router API routes, Drizzle ORM on PostgreSQL 16, self-contained Better Auth (email + password, no external email service in v1), and real-time Server-Sent Events backed by Postgres `LISTEN/NOTIFY`.

**Tech Stack:** TypeScript, Next.js 15 (App Router), React 19, Tailwind CSS, Turborepo, PostgreSQL 16 (Docker), Drizzle ORM (`drizzle-orm` + `postgres`), Better Auth, Vitest, Zod, `lucide-react`, `qrcode.react`.

**Spec:** `docs/superpowers/specs/2026-12-30-matchly-redesign-design.md`

---

## Global Constraints

- Brand name is **Matchly** everywhere in UI copy, metadata, and Docker configs (zero leftover "patatas" or badminton-only copy in `apps/web`).
- Web-first scope: `apps/mobile` and legacy `packages/{types,core,store,firebase,ui-shared}` remain untouched and unbroken.
- Zero Firebase and zero Redux dependencies remain in `apps/web`.
- Launch sports are **Badminton** (`badminton`) and **Pickleball** (`pickleball`), single sport per session, wired through a declarative Sport Plugin Registry so future sports require no schema migrations.
- Player model tracks `name`, `gender` (`MALE` | `FEMALE`, display badge on QM board only, hidden on public Live TV display, not used in matchmaking constraints in v1), `defaultActive` (defaults `true`), and independent per-sport skill levels (`1..7` canonical tiers, with club toggle between `7-tier` default and `4-tier` view).
- Pickleball paddle stacking rotation in v1 is `4-off / 4-on` only (doubles = 4 slots, singles = 2 slots).
- Visual direction is **Option C — Split-Contrast Court Studio**: dark charcoal Live Courts Stage (`#18181B` / `#232327`) on top with authentic top-down sport Court SVGs (Badminton emerald `#1F7A4C`; Pickleball Pro Blue `#2563A6` + Clay Kitchen `#C2592B`), paired with a crisp light Queue & Waiting Pool workspace (`#FAF9F5` / `#FFFFFF`) below.
- Self-hosted Docker PostgreSQL on EC2: internal Docker bridge network (`matchly_internal`), no public `0.0.0.0:5432` host exposure, `scram-sha-256`, persistent volume, self-contained v1 auth (no outbound SMTP/email verification).
- Removed legacy web modules: static batch Drafts, RSVP/Confirmations (`/confirm`), Tournaments, Recurring Schedules, Standalone Analytics, Admin/Impersonation.

## Review Focus

1. **Duplicate / busy player placement:** Attempting to auto-suggest, drop into a stack, swap in, or promote to court a player who is already `on_court`, already in another active `Up Next` queue item, or marked `away` must be rejected cleanly with no partial state corruption. *(Pinned in Task 3, Task 4, Task 6)*
2. **`Queue last` starvation & latecomer runaway:** Moving a swapped-out player to *"Queue last"* must place them behind everyone *currently* waiting in their level band without starving them permanently as future players finish courts; walk-ins and returning `away` players must enter at the session's current minimum active games baseline while preserving true `gamesPlayed` for stats. *(Pinned in Task 3)*
3. **Public Live Display privacy boundary:** `/api/live/[shareCode]` and `/api/live/[shareCode]/stream` must never return user emails, gender, club-level roster players not in the session, or private club settings; invalid share codes return `404` and completed sessions clearly render a read-only "Session Ended" state. *(Pinned in Task 6, Task 12)*
4. **Cross-club tenant isolation:** Authenticated requests from Club B targeting Club A's `sessionId`, `playerId`, `courtId`, or `queueItemId` must be rejected (`403`/`404`) across every API route with zero mutation. *(Pinned in Task 9, Task 11)*
5. **Missing sport rating & 4-tier / 7-tier club switching:** A club player who has a Badminton level but no Pickleball level yet (or a club toggling between `7-tier` and `4-tier` scales) must never crash Auto-Suggest, skill-band filtering, or court assignment. *(Pinned in Task 2, Task 4)*

---

## File Structure Overview

```text
docker-compose.yml                        # Hardened EC2 production stack (Next.js + internal Postgres 16 + Caddy)
docker-compose.dev.yml                    # Local dev Postgres 16 bound to 127.0.0.1:5432
Caddyfile                                 # Automatic HTTPS reverse proxy config for Matchly web
.env.example                              # Required env vars template
scripts/backup-postgres.sh                # Daily compressed pg_dump backup script with retention
docs/deployment-ec2.md                    # EC2 Docker + TLS + backup deployment guide

packages/matchly-types/                   # @matchly/types
  package.json, tsconfig.json
  src/{sport,player,session,queue,live,index}.ts

packages/matchly-core/                    # @matchly/core (pure TS, Vitest)
  package.json, tsconfig.json, vitest.config.ts
  src/sports/registry.ts
  src/levels/bands.ts
  src/queue/{fairness,swap,suggest,stacks}.ts
  src/index.ts
  tests/{registry,bands,fairness,swap,suggest,stacks}.test.ts

packages/matchly-db/                      # @matchly/db (Drizzle ORM + Postgres)
  package.json, tsconfig.json, drizzle.config.ts, vitest.config.ts
  src/client.ts
  src/schema/{auth,matchly,index}.ts
  src/repositories/{clubs,players,sessions,queue-actions,history}.ts
  src/realtime/notify.ts
  src/index.ts
  drizzle/0000_initial.sql
  tests/{schema,projection,transactions}.test.ts

apps/web/                                 # Rebuilt Matchly Next.js 15 App Router web app
  Dockerfile, package.json, next.config.js, tailwind.config.ts, vitest.config.ts
  lib/{auth,auth-client,session-guard,sse-hub}.ts
  app/layout.tsx, app/globals.css, app/page.tsx
  app/(auth)/{login,register}/page.tsx
  app/onboarding/page.tsx
  app/(app)/layout.tsx
  app/(app)/sessions/page.tsx
  app/(app)/sessions/[id]/page.tsx
  app/(app)/roster/page.tsx
  app/(app)/history/page.tsx
  app/(app)/settings/page.tsx
  app/live/[shareCode]/page.tsx
  app/api/auth/[...all]/route.ts
  app/api/club/route.ts
  app/api/players/{route.ts,[id]/route.ts,import/route.ts}
  app/api/sessions/{route.ts,[id]/route.ts,[id]/end/route.ts}
  app/api/sessions/[id]/courts/{route.ts,[courtId]/start/route.ts,[courtId]/finish/route.ts}
  app/api/sessions/[id]/queue/{route.ts,suggest/route.ts,[itemId]/swap/route.ts}
  app/api/sessions/[id]/players/{route.ts,[playerId]/route.ts}
  app/api/history/route.ts
  app/api/leaderboard/route.ts
  app/api/live/[shareCode]/{route.ts,stream/route.ts}
  components/AppShell.tsx
  components/courts/{BadmintonCourtSvg,PickleballCourtSvg,SportCourtSvg,CourtCard}.tsx
  components/session/{LiveSessionBoard,QueuePanel,PaddleStackPanel,WaitingPoolPanel,SwapPlayerModal,FinishMatchModal,ShareLiveModal,NewSessionModal}.tsx
  components/live/LiveDisplayClient.tsx
```

---

### Task 1: `@matchly/types` Package & Monorepo Workspace Wiring

**Files:**
- Create: `packages/matchly-types/package.json`
- Create: `packages/matchly-types/tsconfig.json`
- Create: `packages/matchly-types/src/sport.ts`
- Create: `packages/matchly-types/src/player.ts`
- Create: `packages/matchly-types/src/session.ts`
- Create: `packages/matchly-types/src/queue.ts`
- Create: `packages/matchly-types/src/live.ts`
- Create: `packages/matchly-types/src/index.ts`
- Modify: `turbo.json`

**Interfaces:**
- Consumes: `tsconfig.packages.json`
- Produces:
  - `SportId` (`'badminton' | 'pickleball' | (string & {})`), `AccentTheme` (`'emerald' | 'clay'`), `QueueMode` (`'skill-band' | 'paddle-stack'`), `MatchFormat` (`'doubles' | 'singles'`), `SportDefinition`
  - `Gender` (`'MALE' | 'FEMALE'`), `SkillTier` (`1 | 2 | 3 | 4 | 5 | 6 | 7`), `LevelScale` (`'7-tier' | '4-tier'`), `SkillBand`, `Club`, `Player`
  - `SessionStatus` (`'active' | 'completed'`), `SessionPlayerAvailability` (`'active' | 'away'`), `DeferPriority` (`'next' | null`), `QueueSession`, `SessionPlayer`, `SessionCourt`, `MatchPlayerSnapshot`, `MatchRecord`
  - `QueueItemKind` (`'match' | 'stack'`), `QueueItemStatus` (`'queued' | 'promoted' | 'cancelled'`), `QueueItem`, `SwapDisposition` (`'queue_next' | 'queue_last' | 'pause_away'`)
  - `LiveDisplayCourt`, `LiveDisplayQueueItem`, `LiveDisplayWaitingPlayer`, `LiveDisplayProjection`, `SessionBoardState`

- [ ] **Step 1: Scaffold `packages/matchly-types` manifest and tsconfig**

Create `packages/matchly-types/package.json` (`name: "@matchly/types"`, `main: "./dist/index.js"`, `types: "./dist/index.d.ts"`, scripts `build: "tsc"`, `type-check: "tsc --noEmit"`, `clean: "rm -rf dist"`) and `packages/matchly-types/tsconfig.json` extending `../../tsconfig.packages.json` with `rootDir: "./src"`, `outDir: "./dist"`.

- [ ] **Step 2: Define domain type modules in `packages/matchly-types/src/`**

Create:
- `src/sport.ts`: `SportId`, `AccentTheme`, `QueueMode`, `MatchFormat`, `SportDefinition` (`id`, `name`, `accentTheme`, `defaultTargetScore`, `supportedFormats`, `defaultFormat`, `supportedQueueModes`, `defaultQueueMode`, `courtSvgKey`).
- `src/player.ts`: `Gender`, `SkillTier` (1..7), `LevelScale`, `SkillBand` (`id`, `label`, `minTier`, `maxTier`), `Club`, `Player` (`id`, `clubId`, `name`, `gender`, `defaultActive`, `archived`, `sportLevels: Record<string, SkillTier>`).
- `src/session.ts`: `SessionStatus`, `SessionPlayerAvailability`, `DeferPriority`, `QueueSession`, `SessionPlayer` (`sessionId`, `playerId`, `status`, `gamesPlayed`, `queueGamesOffset`, `wins`, `waitSince`, `deferPriority`), `SessionCourt` (`id`, `sessionId`, `name`, `format`, `skillBandMin`, `skillBandMax`, `activeMatchId`, `sortOrder`), `MatchPlayerSnapshot` (`id`, `name`, `level`), `MatchRecord`.
- `src/queue.ts`: `QueueItemKind`, `QueueItemStatus`, `QueueItem` (`id`, `sessionId`, `position`, `kind`, `format`, `skillBandLabel`, `skillBandMin`, `skillBandMax`, `teamAPlayerIds`, `teamBPlayerIds`, `status`, `createdAt`), `SwapDisposition`.
- `src/live.ts`: `LiveDisplayProjection` (explicitly excluding `email`, `gender`, `clubId`, `ownerUserId`), `SessionBoardState`.
- `src/index.ts`: barrel re-export of all modules.

- [ ] **Step 3: Update `turbo.json` global environment variables**

Add `"DATABASE_URL"`, `"BETTER_AUTH_SECRET"`, `"BETTER_AUTH_URL"` to `globalEnv` in `turbo.json` alongside existing keys so legacy mobile tasks remain intact.

- [ ] **Step 4: Install workspace links and verify build + type-check**

Run: `npm install && npm run build --workspace=@matchly/types && npm run type-check --workspace=@matchly/types`
Expected: PASS with `dist/index.d.ts` generated and zero TypeScript errors.

- [ ] **Step 5: Commit**

```bash
git add packages/matchly-types turbo.json package-lock.json
git commit -m "feat(types): add @matchly/types multi-sport queueing contracts"
```

---

### Task 2: `@matchly/core` — Sport Plugin Registry, Skill Scales & Skill-Band Presets

**Files:**
- Create: `packages/matchly-core/package.json`
- Create: `packages/matchly-core/tsconfig.json`
- Create: `packages/matchly-core/vitest.config.ts`
- Create: `packages/matchly-core/src/sports/registry.ts`
- Create: `packages/matchly-core/src/levels/bands.ts`
- Create: `packages/matchly-core/src/index.ts`
- Test: `packages/matchly-core/tests/registry.test.ts`
- Test: `packages/matchly-core/tests/bands.test.ts`

**Interfaces:**
- Consumes: `@matchly/types` (`SportId`, `SportDefinition`, `SkillTier`, `LevelScale`, `SkillBand`)
- Produces:
  - `SPORT_REGISTRY: Readonly<Record<string, SportDefinition>>`
  - `getSportDefinition(sportId: SportId): SportDefinition` (throws `UnknownSportError` if unregistered)
  - `listSports(): SportDefinition[]`
  - `getVisibleSkillTiers(scale: LevelScale): SkillTier[]`
  - `getSkillBandPresets(scale: LevelScale): SkillBand[]`
  - `isLevelInBand(level: SkillTier | undefined, minTier: SkillTier, maxTier: SkillTier): boolean`
  - `formatLevelLabel(level: SkillTier, compact?: boolean): string`
  - `normalizeLevelForScale(level: SkillTier, scale: LevelScale): SkillTier`

- [ ] **Step 1: Scaffold `packages/matchly-core` with Vitest**

Create `package.json` (`name: "@matchly/core"`, depends on `"@matchly/types": "*"`, devDeps `vitest`, scripts `test: "vitest run"`, `build: "tsc"`, `type-check: "tsc --noEmit"`), `tsconfig.json`, and `vitest.config.ts`. Run `npm install`.

- [ ] **Step 2: Write failing tests for sport registry, skill scales, and band presets**

In `tests/registry.test.ts`:
```ts
import { describe, it, expect } from 'vitest';
import { getSportDefinition, listSports } from '../src/sports/registry';

describe('SPORT_REGISTRY', () => {
  it('registers badminton and pickleball with spec defaults', () => {
    const badminton = getSportDefinition('badminton');
    expect(badminton).toMatchObject({
      id: 'badminton',
      accentTheme: 'emerald',
      defaultTargetScore: 21,
      defaultQueueMode: 'skill-band',
      courtSvgKey: 'badminton',
    });

    const pickleball = getSportDefinition('pickleball');
    expect(pickleball).toMatchObject({
      id: 'pickleball',
      accentTheme: 'clay',
      defaultTargetScore: 11,
      defaultQueueMode: 'paddle-stack',
      courtSvgKey: 'pickleball',
    });

    expect(listSports().map((s) => s.id)).toEqual(['badminton', 'pickleball']);
  });

  it('throws on unregistered sport IDs', () => {
    expect(() => getSportDefinition('curling')).toThrow(/Unknown sport/i);
  });
});
```

In `tests/bands.test.ts` (includes Review Focus #5 — 4-tier/7-tier switching & undefined level safety):
```ts
import { describe, it, expect } from 'vitest';
import {
  getVisibleSkillTiers,
  getSkillBandPresets,
  isLevelInBand,
  formatLevelLabel,
  normalizeLevelForScale,
} from '../src/levels/bands';

describe('skill tiers and bands', () => {
  it('returns 7 canonical tiers for 7-tier and [1,3,5,7] for 4-tier', () => {
    expect(getVisibleSkillTiers('7-tier')).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(getVisibleSkillTiers('4-tier')).toEqual([1, 3, 5, 7]);
  });

  it('includes all 7-tier presets including Intermediate-High Intermediate and Mix', () => {
    const bands = getSkillBandPresets('7-tier');
    expect(bands.map((b) => [b.minTier, b.maxTier])).toEqual([
      [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [1, 7],
    ]);
  });

  it('returns 4-tier presets including Mix', () => {
    const bands = getSkillBandPresets('4-tier');
    expect(bands.map((b) => [b.minTier, b.maxTier])).toEqual([
      [1, 3], [3, 5], [5, 7], [1, 7],
    ]);
  });

  it('safely excludes players missing a sport rating from band matching', () => {
    expect(isLevelInBand(undefined, 1, 7)).toBe(false);
    expect(isLevelInBand(3, 2, 3)).toBe(true);
    expect(isLevelInBand(4, 2, 3)).toBe(false);
  });

  it('maps 7-tier ratings cleanly when a club switches to 4-tier view', () => {
    expect(normalizeLevelForScale(2, '4-tier')).toBe(1);
    expect(normalizeLevelForScale(4, '4-tier')).toBe(3);
    expect(normalizeLevelForScale(6, '4-tier')).toBe(5);
    expect(normalizeLevelForScale(4, '7-tier')).toBe(4);
    expect(formatLevelLabel(4, true)).toBe('H.Int');
  });
});
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `npm test --workspace=@matchly/core`
Expected: FAIL with module-not-found errors.

- [ ] **Step 4: Implement `src/sports/registry.ts`, `src/levels/bands.ts`, and `src/index.ts`**

Implement the exact signatures above matching Section 5.2 and Section 5.6 of the spec. Export everything from `src/index.ts`.

- [ ] **Step 5: Run tests and build**

Run: `npm test --workspace=@matchly/core && npm run build --workspace=@matchly/core`
Expected: PASS (all tests green, TypeScript compiles cleanly).

- [ ] **Step 6: Commit**

```bash
git add packages/matchly-core package-lock.json
git commit -m "feat(core): add sport plugin registry and 7-tier/4-tier skill bands"
```

---

### Task 3: `@matchly/core` — Fairness Ordering, Latecomer Baseline & Swap/Defer Engine

**Files:**
- Create: `packages/matchly-core/src/queue/fairness.ts`
- Create: `packages/matchly-core/src/queue/swap.ts`
- Modify: `packages/matchly-core/src/index.ts`
- Test: `packages/matchly-core/tests/fairness.test.ts`
- Test: `packages/matchly-core/tests/swap.test.ts`

**Interfaces:**
- Consumes: `@matchly/types` (`SessionPlayer`, `QueueItem`, `SwapDisposition`, `SkillTier`)
- Produces:
  - `getEffectiveGames(player: Pick<SessionPlayer, 'gamesPlayed' | 'queueGamesOffset'>): number`
  - `sortWaitingPool(players: SessionPlayer[], busyPlayerIds: ReadonlySet<string>): SessionPlayer[]`
  - `computeLatecomerOffset(playerGamesPlayed: number, activePlayers: SessionPlayer[]): number`
  - `applySwapAndDisposition(input: SwapInput): SwapResult` where `SwapInput = { queueItems: QueueItem[]; sessionPlayers: SessionPlayer[]; sportLevels: Record<string, SkillTier>; busyOnCourtIds: ReadonlySet<string>; targetQueueItemId: string; removedPlayerId: string; replacementPlayerId: string | null; disposition: SwapDisposition; now: number }` and `SwapResult = { queueItems: QueueItem[]; sessionPlayers: SessionPlayer[]; placedIntoQueueItemId?: string }`

- [ ] **Step 1: Write failing tests for fairness ordering, latecomer baseline, and Swap/Defer (Laurie flow)**

In `tests/fairness.test.ts` (pins Review Focus #1 & #2):
- `sortWaitingPool` excludes `away` players and any ID in `busyPlayerIds`.
- Orders `deferPriority === 'next'` first (oldest `waitSince` first), then lowest `gamesPlayed + queueGamesOffset`, then oldest `waitSince`.
- `computeLatecomerOffset(0, activeWith3And4Games)` returns `3`; `computeLatecomerOffset(4, activeWith3Games)` returns `0`; empty active list returns `0`.

In `tests/swap.test.ts` (pins Review Focus #1 & #2 — Laurie scenario + zero starvation):
- Replacing Laurie with Niko + `'queue_next'` when a later queued stack has an open compatible slot inserts Laurie into that slot and clears `deferPriority`; when no open compatible slot exists, sets Laurie's `deferPriority = 'next'`.
- Replacing Laurie with Niko + `'queue_last'` clears `deferPriority`, sets `waitSince = now`, and raises `queueGamesOffset` so `effectiveGames` equals the max `effectiveGames` of active waiting players in her band—placing her behind everyone currently waiting; once those players play a game (incrementing their `gamesPlayed`), Laurie naturally sorts ahead of them (zero starvation).
- Replacing Laurie with Niko + `'pause_away'` sets Laurie `status = 'away'` and `deferPriority = null`.
- Rejects swapping in a player who is `away`, already `on_court`, or already in another queued item.
- Rejects leaving a slot open (`replacementPlayerId: null`) on a `'match'` item (only permitted on `'stack'` items).

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test --workspace=@matchly/core`
Expected: FAIL.

- [ ] **Step 3: Implement `src/queue/fairness.ts` and `src/queue/swap.ts`**

Follow the exact deterministic rules from Section 5.6 of the spec. Keep all functions pure (return new arrays/objects without mutating inputs). Re-export from `src/index.ts`.

- [ ] **Step 4: Run tests and verify they pass**

Run: `npm test --workspace=@matchly/core && npm run build --workspace=@matchly/core`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/matchly-core
git commit -m "feat(core): implement starvation-free waiting fairness and Laurie swap/defer engine"
```

---

### Task 4: `@matchly/core` — Auto-Suggest Matchmaking & Paddle Stacking Transitions

**Files:**
- Create: `packages/matchly-core/src/queue/suggest.ts`
- Create: `packages/matchly-core/src/queue/stacks.ts`
- Modify: `packages/matchly-core/src/index.ts`
- Test: `packages/matchly-core/tests/suggest.test.ts`
- Test: `packages/matchly-core/tests/stacks.test.ts`

**Interfaces:**
- Consumes: `@matchly/types` (`SessionPlayer`, `SessionCourt`, `QueueItem`, `MatchFormat`, `MatchRecord`, `SkillTier`), `sortWaitingPool`, `isLevelInBand`
- Produces:
  - `suggestMatch(params: SuggestMatchParams): SuggestedMatch | null` (returns `{ teamAPlayerIds, teamBPlayerIds, balanceDiff }` or `null` when fewer than 4/2 eligible players exist)
  - `getRequiredPlayerCount(format: MatchFormat): 2 | 4`
  - `isStackReady(item: Pick<QueueItem, 'format' | 'teamAPlayerIds' | 'teamBPlayerIds'>): boolean`
  - `addPaddleToStack(item: QueueItem, playerId: string, busyPlayerIds: ReadonlySet<string>): QueueItem`
  - `splitStackIntoTeams(playerIds: string[], sportLevels: Record<string, SkillTier>, format: MatchFormat): { teamAPlayerIds: string[]; teamBPlayerIds: string[] }`
  - `findNextCompatibleQueueItem(queueItems: QueueItem[], court: SessionCourt): QueueItem | null`

- [ ] **Step 1: Write failing tests for Auto-Suggest & Paddle Stacking**

In `tests/suggest.test.ts` (pins Review Focus #1 & #5):
- Suggests balanced 2v2 doubles splits (e.g., levels `[1, 2, 5, 6]` split as `[1, 6]` vs `[2, 5]`, `balanceDiff === 0`).
- Prioritizes `deferPriority === 'next'` players and lowest `effectiveGames` players.
- Penalizes repeating exact same teammates from `recentMatches` when an equally balanced alternative exists.
- Excludes players whose sport level is `undefined` (missing rating for this sport) or outside `[bandMin, bandMax]`.
- Returns `null` when fewer than 4 (doubles) or 2 (singles) eligible players exist.
- Handles `singles` (2 players) cleanly.

In `tests/stacks.test.ts`:
- `isStackReady` returns `false` for 3/4 doubles slots and `true` for 4/4 (and 2/2 for singles).
- `addPaddleToStack` rejects duplicate/busy players and rejects adding to a full stack.
- `splitStackIntoTeams` balances the 4 stacked paddles into Team A vs Team B by sport level.
- `findNextCompatibleQueueItem` respects court `skillBandMin`/`skillBandMax` pinning, skips incomplete stacks (`!isStackReady`), and matches any ready queued item when the court is unpinned (`null`).

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test --workspace=@matchly/core`
Expected: FAIL.

- [ ] **Step 3: Implement `src/queue/suggest.ts` and `src/queue/stacks.ts`**

For doubles (4 players), evaluate all 3 unique pairings (`[0,1] vs [2,3]`, `[0,2] vs [1,3]`, `[0,3] vs [1,2]`), scoring each by `Math.abs(sumA - sumB) * 10 + repeatTeammateCount * 3 + repeatOpponentCount`. Candidate selection pulls from the top `Math.min(eligible.length, requiredCount + 2)` fairness-ordered players while always including any `deferPriority === 'next'` players in the band. Re-export from `src/index.ts`.

- [ ] **Step 4: Run tests and build**

Run: `npm test --workspace=@matchly/core && npm run build --workspace=@matchly/core`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/matchly-core
git commit -m "feat(core): add auto-suggest matchmaking and 4-off/4-on paddle stacking logic"
```

---

### Task 5: `@matchly/db` — Hardened Docker PostgreSQL Setup, Drizzle Schema & Migrations

**Files:**
- Create: `docker-compose.yml`
- Create: `docker-compose.dev.yml`
- Create: `Caddyfile`
- Create: `.env.example`
- Create: `scripts/backup-postgres.sh`
- Create: `packages/matchly-db/package.json`
- Create: `packages/matchly-db/tsconfig.json`
- Create: `packages/matchly-db/drizzle.config.ts`
- Create: `packages/matchly-db/vitest.config.ts`
- Create: `packages/matchly-db/src/client.ts`
- Create: `packages/matchly-db/src/schema/auth.ts`
- Create: `packages/matchly-db/src/schema/matchly.ts`
- Create: `packages/matchly-db/src/schema/index.ts`
- Create: `packages/matchly-db/src/index.ts`
- Create: `packages/matchly-db/drizzle/0000_initial.sql`
- Test: `packages/matchly-db/tests/schema.test.ts`

**Interfaces:**
- Consumes: `@matchly/types`
- Produces:
  - `db` (Drizzle `PostgresJsDatabase`), `getSqlClient()` (raw `postgres` client for `LISTEN/NOTIFY`)
  - Schema tables: `authUsers`, `authSessions`, `authAccounts`, `clubs`, `players`, `playerSportLevels`, `queueSessions`, `sessionPlayers`, `sessionCourts`, `queueItems`, `matches`

- [ ] **Step 1: Create Docker Postgres configs, `.env.example`, and backup script**

Create:
- `docker-compose.yml`: `postgres:16-alpine` on internal-only network `matchly_internal` (ZERO `ports:` mapping), `POSTGRES_INITDB_ARGS: "--auth-host=scram-sha-256 --auth-local=scram-sha-256"`, healthcheck (`pg_isready`), named volume `matchly_pgdata`, plus `web` service (connects to `matchly_internal` and `matchly_edge`) and `caddy` reverse proxy service (ports `80`, `443`) mounting `./Caddyfile`.
- `Caddyfile`: routes `{$MATCHLY_DOMAIN}` to `reverse_proxy web:3000` with `flush_interval -1` for SSE streaming.
- `docker-compose.dev.yml`: `postgres:16-alpine` bound strictly to `127.0.0.1:5432:5432` for local development.
- `.env.example`: `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `MATCHLY_DOMAIN`.
- `scripts/backup-postgres.sh`: compressed `docker compose exec -T postgres pg_dump ... | gzip` with 14-day retention cleanup.

- [ ] **Step 2: Scaffold `packages/matchly-db` and write failing schema unit test**

Create `package.json` (`drizzle-orm`, `postgres`, devDeps `drizzle-kit`, `vitest`, `tsx`), `tsconfig.json`, `drizzle.config.ts`, `vitest.config.ts`. Run `npm install`.

In `tests/schema.test.ts`:
- Assert all 11 tables exist in exported schema with exact column names matching Section 6.2 (`clubs.enabledSports`, `clubs.levelScale`, `players.gender`, `playerSportLevels`, `queueSessions.shareCode`, `sessionPlayers.queueGamesOffset`, `sessionPlayers.deferPriority`, `sessionCourts.activeMatchId`, `queueItems`, `matches`).
- Assert `docker-compose.yml` does not expose port `5432` publicly and configures `scram-sha-256`.

- [ ] **Step 3: Run test to verify it fails**

Run: `npm test --workspace=@matchly/db`
Expected: FAIL.

- [ ] **Step 4: Implement Drizzle schema, DB client, and generate initial migration**

Implement `src/schema/auth.ts` (Better Auth core tables `auth_users`, `auth_sessions`, `auth_accounts` — no `auth_verifications` email table needed in v1), `src/schema/matchly.ts` (with unique lower-case index on `clubs.name`, unique index on `queue_sessions.share_code`, composite PKs on `player_sport_levels` and `session_players`), `src/client.ts` (lazy pooled connection via `DATABASE_URL`), and generate `drizzle/0000_initial.sql` via `npx drizzle-kit generate`.

- [ ] **Step 5: Run tests and build**

Run: `npm test --workspace=@matchly/db && npm run build --workspace=@matchly/db`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add docker-compose.yml docker-compose.dev.yml Caddyfile .env.example scripts/backup-postgres.sh packages/matchly-db package-lock.json
git commit -m "feat(db): add hardened Docker Postgres setup and Drizzle schema"
```

---

### Task 6: `@matchly/db` — Transactional Repositories, Sanitized Live Projection & Postgres `LISTEN/NOTIFY`

**Files:**
- Create: `packages/matchly-db/src/realtime/notify.ts`
- Create: `packages/matchly-db/src/repositories/clubs.ts`
- Create: `packages/matchly-db/src/repositories/players.ts`
- Create: `packages/matchly-db/src/repositories/sessions.ts`
- Create: `packages/matchly-db/src/repositories/queue-actions.ts`
- Create: `packages/matchly-db/src/repositories/history.ts`
- Modify: `packages/matchly-db/src/index.ts`
- Test: `packages/matchly-db/tests/projection.test.ts`
- Test: `packages/matchly-db/tests/transactions.test.ts`

**Interfaces:**
- Consumes: `@matchly/types`, `@matchly/core` (`applySwapAndDisposition`, `computeLatecomerOffset`, `sortWaitingPool`, `suggestMatch`, `splitStackIntoTeams`, `isStackReady`), `db`, `getSqlClient`
- Produces:
  - `notifySessionUpdate(executor, shareCode: string): Promise<void>`
  - `subscribeToSessionUpdates(shareCode: string, onEvent: () => void): Promise<() => Promise<void>>`
  - `clubsRepo`: `getClubByOwner(userId)`, `createClub(input)`, `updateClub(clubId, ownerUserId, patch)`
  - `playersRepo`: `listClubPlayers(clubId)`, `createPlayer(clubId, input)`, `updatePlayer(clubId, playerId, patch)`, `archivePlayer(clubId, playerId)`, `bulkImportPlayers(clubId, sportId, rows)`
  - `sessionsRepo`: `listClubSessions(clubId)`, `getSessionBoard(clubId, sessionId)`, `createSessionWithCourts(clubId, input)`, `endSession(clubId, sessionId)`, `getPublicLiveProjection(shareCode)`
  - `queueActionsRepo`: `addWalkInPlayer`, `toggleSessionPlayerStatus`, `addSessionCourt`, `updateSessionCourt`, `suggestNextQueueItem`, `createManualQueueItem`, `addPaddleToStackItem`, `reorderQueueItems`, `removeQueueItem`, `swapQueuePlayerWithDisposition`, `promoteQueueItemToCourt`, `finishCourtMatch`
  - `historyRepo`: `listClubMatches(clubId, filters)`, `getSportLeaderboard(clubId, filters)`
  - Pure projection mapper `buildLiveDisplayProjection(board: SessionBoardState): LiveDisplayProjection`

- [ ] **Step 1: Write failing tests for live projection sanitization and busy-player invariants**

In `tests/projection.test.ts` (pins Review Focus #3):
```ts
import { describe, it, expect } from 'vitest';
import { buildLiveDisplayProjection } from '../src/repositories/sessions';

describe('buildLiveDisplayProjection', () => {
  it('strips gender, emails, clubId, and away players from public payload', () => {
    const projection = buildLiveDisplayProjection(sampleBoardFixture);
    const serialized = JSON.stringify(projection);
    expect(serialized).not.toContain('gender');
    expect(serialized).not.toContain('MALE');
    expect(serialized).not.toContain('FEMALE');
    expect(serialized).not.toContain('@');
    expect(serialized).not.toContain('ownerUserId');
    expect(projection.waitingOrder.every((p) => p.name !== 'JudeAway')).toBe(true);
  });
});
```

In `tests/transactions.test.ts` (pins Review Focus #1):
- Unit-test guard helper `assertPlayersAvailableForQueue(playerIds, sessionPlayers, busyIds)` rejecting `away` players, `on_court` players, and players already queued in another active item.
- Unit-test `generateShareCode()` produces 6 uppercase unambiguous alphanumeric characters (excluding `0/O/1/I`).

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test --workspace=@matchly/db`
Expected: FAIL.

- [ ] **Step 3: Implement realtime notify helper and all repository modules**

Every mutating method in `queueActionsRepo` and `sessionsRepo`:
1. Verifies `session.clubId === clubId` inside `db.transaction(async (tx) => ...)`.
2. Delegates pure state/fairness calculations to `@matchly/core`.
3. Executes `await notifySessionUpdate(tx, session.shareCode)` (`SELECT pg_notify('session_update', shareCode)`) before returning.
`getPublicLiveProjection(shareCode)` queries only the session by `shareCode` and maps through `buildLiveDisplayProjection`.

- [ ] **Step 4: Run tests and build**

Run: `npm test --workspace=@matchly/db && npm run build --workspace=@matchly/db`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/matchly-db
git commit -m "feat(db): add transactional queueing repositories, live projection, and Postgres NOTIFY"
```

---

### Task 7: `apps/web` Foundation — Remove Legacy Modules, Better Auth, Split-Contrast Theme & App Shell

**Files:**
- Modify: `apps/web/package.json`
- Modify: `apps/web/next.config.js`
- Modify: `apps/web/tailwind.config.ts`
- Modify: `apps/web/app/globals.css`
- Modify: `apps/web/app/layout.tsx`
- Delete: legacy Firebase/Redux/Draft/RSVP/Tournament/Schedule/Analytics/Admin files in `apps/web` (`config/firebase.ts`, `contexts/*`, `hooks/useFirebaseSync.ts`, `utils/confirmation-helpers.ts`, `app/(dashboard)/*`, `app/confirm/*`, `app/feedback/*`, `app/whats-new/*`, `components/*` legacy files)
- Create: `apps/web/vitest.config.ts`
- Create: `apps/web/lib/auth.ts`
- Create: `apps/web/lib/auth-client.ts`
- Create: `apps/web/lib/session-guard.ts`
- Create: `apps/web/app/api/auth/[...all]/route.ts`
- Create: `apps/web/components/AppShell.tsx`
- Create: `apps/web/app/(app)/layout.tsx`
- Test: `apps/web/tests/session-guard.test.ts`

**Interfaces:**
- Consumes: `@matchly/types`, `@matchly/core`, `@matchly/db` (`db`, `clubsRepo`, auth schema tables)
- Produces:
  - `auth` (Better Auth instance, email+password enabled, `requireEmailVerification: false`, Drizzle Postgres adapter)
  - `authClient` (`createAuthClient` for React client components)
  - `requireAuthenticatedUser(): Promise<{ userId: string; email: string }>`
  - `requireClubContext(): Promise<{ userId: string; club: Club }>` (throws `UnauthorizedError` / `ClubOnboardingRequiredError`)
  - `<AppShell club={club}>` with clean top bar / sidebar nav (`Sessions`, `Roster`, `History`, `Settings`, `Sign Out`)

- [ ] **Step 1: Update `apps/web` dependencies, Next config, and remove legacy files**

In `apps/web/package.json`:
- Rename package from `@badminton/web` to `@matchly/web`.
- Remove `@badminton/*`, `@reduxjs/toolkit`, `react-redux`, `recharts`, `react-icons`, `uuid`.
- Add `@matchly/types`, `@matchly/core`, `@matchly/db`, `better-auth`, `lucide-react`, `zod` (keep `next`, `react`, `react-dom`, `qrcode.react`, `tailwindcss`).
- Add `"test": "vitest run"` and devDep `vitest`.
In `apps/web/next.config.js`: set `output: 'standalone'` and `transpilePackages: ['@matchly/types', '@matchly/core', '@matchly/db', 'qrcode.react']`.
Delete legacy Firebase/Redux/Draft/RSVP/Tournament/Schedule/Analytics/Admin files from `apps/web`. Run `npm install`.

- [ ] **Step 2: Write failing test for auth/club guard**

In `apps/web/tests/session-guard.test.ts`:
- Assert `requireClubContext()` throws `UnauthorizedError` (HTTP 401) when no session exists and `ClubOnboardingRequiredError` (HTTP 409) when authenticated user has not completed club onboarding yet.
- Assert `apps/web/package.json` contains zero `firebase` or `redux` dependencies.

- [ ] **Step 3: Run test to verify it fails**

Run: `npm test --workspace=@matchly/web`
Expected: FAIL.

- [ ] **Step 4: Implement Split-Contrast Court Studio theme, Better Auth, guard, and `AppShell`**

- Configure `tailwind.config.ts` and `app/globals.css` with Split-Contrast Court Studio tokens (`stage: '#18181B'`, `stage-card: '#232327'`, `stage-border: '#35353B'`, `canvas: '#FAF9F5'`, `badminton: '#10B981'`, `badminton-court: '#1F7A4C'`, `pickleball: '#EA580C'`, `pickleball-court: '#2563A6'`, `pickleball-kitchen: '#C2592B'`).
- Implement `lib/auth.ts`, `lib/auth-client.ts`, `app/api/auth/[...all]/route.ts`, `lib/session-guard.ts`, `components/AppShell.tsx`, and `app/(app)/layout.tsx` (redirects unauthenticated users to `/login` and users without a club to `/onboarding`).

- [ ] **Step 5: Run tests and type-check**

Run: `npm test --workspace=@matchly/web && npm run type-check --workspace=@matchly/web`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/web package-lock.json
git commit -m "feat(web): replace Firebase/Redux with Better Auth, Split-Contrast theme, and Matchly shell"
```

---

### Task 8: Public Landing Page, Auth Pages (`/login`, `/register`) & Club Onboarding (`/onboarding`)

**Files:**
- Create: `apps/web/app/page.tsx`
- Create: `apps/web/app/(auth)/layout.tsx`
- Create: `apps/web/app/(auth)/login/page.tsx`
- Create: `apps/web/app/(auth)/register/page.tsx`
- Create: `apps/web/app/onboarding/page.tsx`
- Create: `apps/web/app/api/club/route.ts`
- Test: `apps/web/tests/club-api.test.ts`

**Interfaces:**
- Consumes: `auth`, `authClient`, `requireAuthenticatedUser`, `clubsRepo`, `listSports`
- Produces:
  - `GET /api/club` → `{ club: Club | null }`
  - `POST /api/club` → validates `{ name, enabledSports, levelScale, defaultCourtCount }` with Zod, returns `201 { club }` or `409` on case-insensitive duplicate club name
  - `PATCH /api/club` → updates club settings for authenticated owner

- [ ] **Step 1: Write failing validation tests for `/api/club`**

In `apps/web/tests/club-api.test.ts`:
- Rejects empty `enabledSports` array or unregistered sport IDs with `400`.
- Rejects `defaultCourtCount < 1` or `> 20` with `400`.
- Maps Postgres unique violation on `clubs.name` to `409 Conflict` with `"Club name is already taken."`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test --workspace=@matchly/web`
Expected: FAIL.

- [ ] **Step 3: Implement `/api/club`, Landing Page, Login, Register, and Onboarding**

- `app/page.tsx`: Crisp Matchly landing page in Split-Contrast Court Studio aesthetic showcasing Badminton + Pickleball live queueing, top-down court cards, paddle stacking, and live TV display, with Sign Up / Sign In CTAs (auto-redirects signed-in users to `/sessions`).
- `app/(auth)/register/page.tsx`: Email, password (min 8 chars), and Club Name; creates Better Auth user and redirects to `/onboarding`.
- `app/onboarding/page.tsx`: 1-step club setup — select enabled sport(s) (`Badminton`, `Pickleball`, or both), level scale (`7-tier` default or `4-tier`), and default court count (`1`, `2`, `3`, `4+`); submits `POST /api/club` and navigates to `/sessions`.

- [ ] **Step 4: Run tests and build**

Run: `npm test --workspace=@matchly/web && npm run build --workspace=@matchly/web`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web
git commit -m "feat(web): add Matchly landing page, self-contained auth, and club onboarding"
```

---

### Task 9: Club Roster (`/roster`), Settings (`/settings`) & Match History / Leaderboard (`/history`)

**Files:**
- Create: `apps/web/app/api/players/route.ts`
- Create: `apps/web/app/api/players/[id]/route.ts`
- Create: `apps/web/app/api/players/import/route.ts`
- Create: `apps/web/app/api/history/route.ts`
- Create: `apps/web/app/api/leaderboard/route.ts`
- Create: `apps/web/app/(app)/roster/page.tsx`
- Create: `apps/web/app/(app)/settings/page.tsx`
- Create: `apps/web/app/(app)/history/page.tsx`
- Test: `apps/web/tests/tenant-isolation.test.ts`

**Interfaces:**
- Consumes: `requireClubContext`, `playersRepo`, `clubsRepo`, `historyRepo`, `getVisibleSkillTiers`, `formatLevelLabel`
- Produces:
  - `GET/POST /api/players`, `PATCH/DELETE /api/players/[id]`, `POST /api/players/import`
  - `GET /api/history?sportId=&sessionId=`, `GET /api/leaderboard?sportId=&timeframe=`
  - Full `/roster`, `/settings`, and `/history` pages

- [ ] **Step 1: Write failing cross-club isolation tests**

In `apps/web/tests/tenant-isolation.test.ts` (pins Review Focus #4):
- Verify `PATCH /api/players/[id]` and `DELETE /api/players/[id]` pass `club.id` from `requireClubContext()` into `playersRepo` and return `404` when `playersRepo` returns `null` (player belongs to another club).
- Verify `POST /api/players` requires `gender` (`'MALE' | 'FEMALE'`) and validates per-sport levels `1..7`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test --workspace=@matchly/web`
Expected: FAIL.

- [ ] **Step 3: Implement Roster, Settings, and History/Leaderboard API routes & pages**

- `/roster`: Table & quick-add bar (Name, Gender `M`/`F`, per-sport skill level selectors filtered by club's `enabledSports` and `levelScale`, active-by-default toggle), bulk paste import (`Name, M/F, Level`), inline edit modal, archive action.
- `/settings`: Edit Club Name, toggle enabled sports, switch `7-tier` / `4-tier` level scale, default court count, change password via Better Auth.
- `/history`: Dual-tab view (**Match History** + **Leaderboard**), sport filter pills (`All` / `Badminton` / `Pickleball`), timeframe selector (`All Time`, `Last 30 Days`, or specific Session), showing completed scores, duration, wins, win rate, and games played.

- [ ] **Step 4: Run tests and build**

Run: `npm test --workspace=@matchly/web && npm run build --workspace=@matchly/web`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web
git commit -m "feat(web): add multi-sport club roster, settings, match history, and leaderboard"
```

---

### Task 10: Authentic Top-Down Sport Court SVG Components & Sessions Hub (`/sessions`)

**Files:**
- Create: `apps/web/components/courts/BadmintonCourtSvg.tsx`
- Create: `apps/web/components/courts/PickleballCourtSvg.tsx`
- Create: `apps/web/components/courts/SportCourtSvg.tsx`
- Create: `apps/web/components/courts/CourtCard.tsx`
- Create: `apps/web/components/session/NewSessionModal.tsx`
- Create: `apps/web/app/api/sessions/route.ts`
- Create: `apps/web/app/(app)/sessions/page.tsx`
- Test: `apps/web/tests/court-svg.test.ts`

**Interfaces:**
- Consumes: `@matchly/types` (`SportId`, `MatchFormat`, `SessionCourt`, `MatchRecord`), `getSportDefinition`, `getSkillBandPresets`, `sessionsRepo`, `requireClubContext`
- Produces:
  - `<SportCourtSvg sportId dimmed? />` (registry-mapped SVG renderer: Badminton emerald `#1F7A4C` doubles alleys/service lines/dashed net; Pickleball Pro Blue `#2563A6` + Clay Kitchen `#C2592B`/service lines/dashed net)
  - `<CourtCard sportId court activeMatch nextQueueLabel? onStartNext? onFinish? readOnly? />`
  - `GET /api/sessions`, `POST /api/sessions`
  - `/sessions` hub page & `<NewSessionModal />`

- [ ] **Step 1: Write failing tests for Court SVG registry and New Session API validation**

In `apps/web/tests/court-svg.test.ts`:
- Assert `SportCourtSvg` maps `'badminton'` and `'pickleball'` cleanly and falls back gracefully for any future registered sport key.
- Assert `POST /api/sessions` rejects a `sportId` not in `SPORT_REGISTRY`, rejects `courts.length < 1`, and defaults `queueMode` to the sport's `defaultQueueMode`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test --workspace=@matchly/web`
Expected: FAIL.

- [ ] **Step 3: Implement Court SVG components, `CourtCard`, `/api/sessions`, and `/sessions` page**

- `CourtCard` renders inside the `#232327` card on the dark stage: header (Court name + optional skill-band pin + live `MM:SS` timer), `<SportCourtSvg>` canvas with Team A player pills on the left half and Team B on the right half (2 stacked for doubles, 1 centered for singles; compact level tag), open-court CTA overlay (`Start Queue #1 →` / `Load Stack #1 →`), and footer with `Finish Match ✓` button (hidden when `readOnly`).
- `NewSessionModal`: auto-selects sport when `club.enabledSports.length === 1`; shows prominent 1-tap `Badminton | Pickleball` toggle when multiple sports are enabled; court count quick buttons (`1`, `2`, `3`, `4` + custom) with optional per-court skill-band pin; queueing mode (`QM Skill-Band` vs `Paddle Stacking`); initial session roster checklist with `Active` / `Away` toggle for expected latecomers (and inline level picker for any club player missing a level for that sport).

- [ ] **Step 4: Run tests and build**

Run: `npm test --workspace=@matchly/web && npm run build --workspace=@matchly/web`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web
git commit -m "feat(web): add authentic Badminton/Pickleball SVG court cards and sessions hub"
```

---

### Task 11: Live Session Command Center (`/sessions/[id]`) — QM Board, Paddle Stacking & Laurie Swap Flow

**Files:**
- Create: `apps/web/app/api/sessions/[id]/route.ts`
- Create: `apps/web/app/api/sessions/[id]/end/route.ts`
- Create: `apps/web/app/api/sessions/[id]/courts/route.ts`
- Create: `apps/web/app/api/sessions/[id]/courts/[courtId]/start/route.ts`
- Create: `apps/web/app/api/sessions/[id]/courts/[courtId]/finish/route.ts`
- Create: `apps/web/app/api/sessions/[id]/queue/route.ts`
- Create: `apps/web/app/api/sessions/[id]/queue/suggest/route.ts`
- Create: `apps/web/app/api/sessions/[id]/queue/[itemId]/swap/route.ts`
- Create: `apps/web/app/api/sessions/[id]/players/route.ts`
- Create: `apps/web/app/api/sessions/[id]/players/[playerId]/route.ts`
- Create: `apps/web/components/session/LiveSessionBoard.tsx`
- Create: `apps/web/components/session/QueuePanel.tsx`
- Create: `apps/web/components/session/PaddleStackPanel.tsx`
- Create: `apps/web/components/session/WaitingPoolPanel.tsx`
- Create: `apps/web/components/session/SwapPlayerModal.tsx`
- Create: `apps/web/components/session/FinishMatchModal.tsx`
- Create: `apps/web/components/session/ShareLiveModal.tsx`
- Create: `apps/web/app/(app)/sessions/[id]/page.tsx`
- Test: `apps/web/tests/live-session-routes.test.ts`

**Interfaces:**
- Consumes: `requireClubContext`, `sessionsRepo`, `queueActionsRepo`, `CourtCard`, `@matchly/core` (`getSportDefinition`, `getSkillBandPresets`, `sortWaitingPool`, `formatLevelLabel`)
- Produces:
  - Complete REST mutation surface for a live session (all tenant-scoped via `requireClubContext()`, all returning updated `SessionBoardState` and triggering Postgres `pg_notify`)
  - `<LiveSessionBoard initialBoard={board} club={club} />` — full Split-Contrast Court Studio command desk

- [ ] **Step 1: Write failing tests for live session routes & swap confirmation validation**

In `apps/web/tests/live-session-routes.test.ts` (pins Review Focus #4):
- Verify `POST /api/sessions/[id]/queue/[itemId]/swap` requires a valid `disposition` (`'queue_next' | 'queue_last' | 'pause_away'`) and rejects missing/unknown dispositions with `400`.
- Verify every live session mutation route returns `404` when `session` does not belong to `club.id` (cross-club isolation).
- Verify `POST /api/sessions/[id]/courts/[courtId]/finish` accepts optional `scoreA`/`scoreB`/`winner` (allowing fast scoreless finish).

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test --workspace=@matchly/web`
Expected: FAIL.

- [ ] **Step 3: Implement all live session API routes**

Each route calls `requireClubContext()`, validates input with Zod, invokes the corresponding transactional method in `queueActionsRepo` / `sessionsRepo`, and returns the fresh `SessionBoardState` JSON.

- [ ] **Step 4: Implement the Split-Contrast Court Studio Live Session Board components**

- **Top Dark Stage (`#18181B`):** Sport accent header (emerald Badminton / clay Pickleball), `Share Live TV (QR)` button (`ShareLiveModal` with `QRCodeSVG` + copyable `/live/[shareCode]` URL), `+ Auto-Suggest Match` / `+ Auto-Fill Stack` CTA, `+ Add Court`, `End Session`, and responsive multi-court grid (3 courts cleanly side-by-side on desktop) of `<CourtCard />`.
- **Lower Light Workspace (`#FAF9F5`):**
  - Left column renders `<QueuePanel />` (when `queueMode === 'skill-band'`: band preset pills + custom range, `+ Build Custom Match`, ordered match cards where clicking any player opens `<SwapPlayerModal />`, reorder up/down, `Send to Court`) OR `<PaddleStackPanel />` (when `queueMode === 'paddle-stack'`: visual 4-slot stacks with `READY (4/4)` / `FILLING (x/4)` indicators, `+ New Stack`, click bench player to drop paddle, click paddle to swap/remove via `<SwapPlayerModal />`, `Load Stack →`).
  - Right column renders `<WaitingPoolPanel />`: active players sorted by fairness with **Gender badge (`M`/`F`)**, sport skill tier badge, `"Queued Next"` badge when `deferPriority === 'next'`, games played, live wait minutes, 1-click `Active / Away` toggle, dimmed Away section at bottom, and inline `+ Walk-in Player` form (Name, Gender, Level).
  - `<SwapPlayerModal />`: pick replacement from Waiting Pool (compatible-level players highlighted first + search) or leave open (in stack mode), followed by the mandatory 3-button disposition confirmation (**Queue next — fits level**, **Queue last — fits level**, **Pause / Mark Away**).
  - `<FinishMatchModal />`: optional `scoreA` / `scoreB` (pre-hinted with sport's `defaultTargetScore`: 21 or 11), optional winner selector, and 1-click `Finish & Free Court`.

- [ ] **Step 5: Run tests and build**

Run: `npm test --workspace=@matchly/web && npm run build --workspace=@matchly/web`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/web
git commit -m "feat(web): build Split-Contrast Live Session Board, paddle stacking, and swap confirmation"
```

---

### Task 12: Read-Only Live TV Display (`/live/[shareCode]`), SSE Stream & EC2 Production Packaging

**Files:**
- Create: `apps/web/lib/sse-hub.ts`
- Create: `apps/web/app/api/live/[shareCode]/route.ts`
- Create: `apps/web/app/api/live/[shareCode]/stream/route.ts`
- Create: `apps/web/components/live/LiveDisplayClient.tsx`
- Create: `apps/web/app/live/[shareCode]/page.tsx`
- Create: `apps/web/Dockerfile`
- Create: `docs/deployment-ec2.md`
- Test: `apps/web/tests/live-display-api.test.ts`

**Interfaces:**
- Consumes: `sessionsRepo.getPublicLiveProjection`, `subscribeToSessionUpdates`, `CourtCard`, `getSportDefinition`, `formatLevelLabel`
- Produces:
  - `GET /api/live/[shareCode]` → `200 LiveDisplayProjection` or `404`
  - `GET /api/live/[shareCode]/stream` → `text/event-stream` (`event: snapshot`, `event: ping` every 25s)
  - Public `/live/[shareCode]` page (zero login)
  - Production `apps/web/Dockerfile` & `docs/deployment-ec2.md`

- [ ] **Step 1: Write failing tests for public Live Display API privacy & 404 handling**

In `apps/web/tests/live-display-api.test.ts` (pins Review Focus #3):
- Returns `404` when `getPublicLiveProjection` returns `null`.
- Returns `200` with `Cache-Control: no-store` and asserts response JSON contains zero `email`, `gender`, `ownerUserId`, or `clubId` keys.
- Returns `status: 'completed'` cleanly so the client renders the "Session Ended" banner without crashing.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test --workspace=@matchly/web`
Expected: FAIL.

- [ ] **Step 3: Implement SSE hub, public Live API/stream routes, and `/live/[shareCode]`**

- `lib/sse-hub.ts`: shares one Postgres `LISTEN session_update` subscription per Node process and multiplexes updates to active SSE clients by `shareCode` (avoids opening one Postgres connection per TV/phone viewer!).
- `/api/live/[shareCode]/stream`: sends initial `LiveDisplayProjection` immediately, pushes fresh projection whenever `session_update` fires for `shareCode`, sends `: ping\n\n` every 25s, and unsubscribes cleanly on `request.signal` abort.
- `LiveDisplayClient.tsx`: high-contrast dark scoreboard (`#111114`) responsive for 16:9 TVs and mobile phones — shows Club Name, Session Title, Sport badge, `● LIVE` indicator (or `Session Ended` banner when `status === 'completed'`), real `<CourtCard readOnly />` SVGs with live timers, **Up Next** (`#1 — Get Ready!`, `#2`, `#3`...), and **Waiting Order** (display name + compact level badge, zero gender/private fields). Connects via `EventSource` with automatic reconnect and 5s fallback polling if SSE disconnects.

- [ ] **Step 4: Add `apps/web/Dockerfile` and `docs/deployment-ec2.md`**

- Multi-stage Node 20 Alpine Dockerfile building `@matchly/*` and `apps/web` (`output: 'standalone'`), running as non-root `nextjs` user.
- `docs/deployment-ec2.md`: concise EC2 checklist covering `.env` secret generation, `docker compose up -d`, running Drizzle migrations inside the internal network, UFW/EC2 Security Group rules (only ports 80/443 + SSH; never 5432), and scheduling `scripts/backup-postgres.sh` via cron.

- [ ] **Step 5: Run full test suite, type-check, and production build across all new packages and `apps/web`**

Run: `npm test --workspace=@matchly/core && npm test --workspace=@matchly/db && npm test --workspace=@matchly/web && npm run type-check --workspace=@matchly/types && npm run type-check --workspace=@matchly/core && npm run type-check --workspace=@matchly/db && npm run build --workspace=@matchly/web`
Expected: ALL PASS with zero errors.

- [ ] **Step 6: Commit**

```bash
git add apps/web docs/deployment-ec2.md
git commit -m "feat(web): add zero-login live TV display with SSE streaming and EC2 Docker packaging"
```
