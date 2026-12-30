# Matchly — Multi-Sport Live Queueing Web App Design

**Date:** 2026-12-30
**Status:** Approved
**Brand Name:** Matchly
**Scope:** Web-first full overhaul (`apps/web`) + fresh multi-sport core & database packages (`@matchly/types`, `@matchly/core`, `@matchly/db`), replacing Firebase with self-hosted Docker PostgreSQL on EC2.

---

## 1. Intent & Why

The current undeployed repository (`badminton-mobile-app`) is built around a single-session, Firebase-synced club tool where an organizer pre-generates batches of static **Draft** matchups separate from court tracking. That model breaks down during real badminton and pickleball court nights—when players arrive late, step away for errands, courts finish at uneven speeds, or a club switches between Badminton and Pickleball sessions.

**Matchly** replaces this with a fresh, modern, web-first live queueing platform designed for **QueueMasters (QMs)** running multi-court **Badminton** and **Pickleball** sessions—structured from day one so:
- Other clubs can sign up and run their own queueing sessions independently.
- Additional queueing sports (e.g., Table Tennis, Padel, Volleyball) can be added cleanly through a sport plugin registry without rewriting schemas or queueing workflows.
- Players and court-side TVs get a live, zero-login **Read-Only Live Display** link so everyone knows who is on court and who is up next without crowding the QM.
- All data lives in a clean, secured, self-hosted **Docker PostgreSQL** instance on EC2 instead of Firebase.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
1. **Live Session Command Center (QM Control Desk):** Replace static batch drafts with a unified real-time board showing **On Court** (real top-down sport court SVGs), **Up Next Queue / Paddle Stacks**, and **Waiting Pool** on one screen—supporting 1, 2, 3, or more courts simultaneously.
2. **Badminton & Pickleball First, Extensible to Future Sports:** Launch with Badminton and Pickleball, each using authentic court graphics, sport-specific scoring defaults, and shared + sport-specific queueing modes (`QM Skill-Band Queueing` and `Pickleball Paddle Stacking`).
3. **Rich Multi-Sport Player Roster:** Track player name, gender (`MALE` / `FEMALE`), active/away status (auto-active on creation, pauseable for late arrivals or breaks), and **independent per-sport skill levels** across 7 granular tiers (`Beginner`, `High Beginner`, `Intermediate`, `High Intermediate`, `Advanced`, `High Advanced`, `Pro`) with a club-level toggle to display the simpler 4-tier scale (`Beginner`, `Intermediate`, `Advanced`, `Pro`).
4. **Real-World Queue Flexibility:** Support skill-band queues (e.g., `Beginner–High Beginner` up to `High Advanced–Pro`) plus `Mix` (across all tiers), optional per-court skill-band pinning, one-click Auto-Suggest Next Match, and a mandatory **Swap Confirmation Flow** when removing a player from an upcoming match/stack (*Queue next for their level*, *Queue last for their level*, or *Pause / Mark Away*).
5. **Read-Only Live TV / Phone Display (`/live/[shareCode]`):** Zero-login, high-contrast public display synced in real time via SSE so venue screens and player phones show active courts, up-next queues/stacks, and waiting order.
6. **Multi-Club Self-Service & Match History:** Clean onboarding for other clubs, strict per-club data isolation, and sport-filterable Match History & Leaderboards.
7. **Self-Hosted Secured PostgreSQL:** Ditch Firebase in favor of Dockerized PostgreSQL on EC2 + Drizzle ORM + Better Auth + Postgres `LISTEN/NOTIFY` SSE streaming.

### Non-Goals (Out of Scope for This Phase)
- **Mobile app overhaul:** `apps/mobile` and legacy `@badminton/*` packages remain untouched in the monorepo for a future phase.
- **Player self-service actions:** Players do not log in, check themselves in, or move paddles on their phones; only the QM edits live sessions.
- **Simultaneous mixed-sport sessions:** Each session is strictly one sport at a time (e.g., a Badminton session or a Pickleball session).
- **Removed legacy modules:** Pre-session RSVP/Confirmations (`/confirm`), Tournaments (Bracket & Swiss), Recurring Schedules, Standalone Analytics, Admin/Impersonation, and static batch Drafts are removed from `apps/web`.
- **Firebase data migration:** The legacy app was never deployed; this is a greenfield database.

### Anti-Goals (Failure Conditions)
- **Rigid pre-built match schedules** that require manual cascading edits whenever one player is late or leaves early.
- **Multi-page friction during live play:** The QM must never have to navigate away from the Live Session Board to swap a player, pause a latecomer, add a walk-in, start a court, or finish a match.
- **Hardcoded Badminton assumptions** in database tables or queueing logic that block adding a third sport later.
- **Low-contrast or generic UI** that is hard to read under bright gym lights or from across a court on a TV screen.
- **Data leakage on public Live Displays:** `/live/[shareCode]` must never expose club emails, passwords, private club rosters, or other sessions.

---

## 3. Constraints

- **Platform & Stack:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS in `apps/web` inside the existing Turborepo monorepo.
- **Database & Hosting:** Self-hosted PostgreSQL 16 via Docker Compose on the user's EC2 instance; must follow production container security practices (internal Docker network, no public `5432` port exposure, `scram-sha-256`, persistent volumes, TLS via reverse proxy).
- **Repo Coexistence:** Legacy `apps/mobile` and `packages/{types,core,store,firebase,ui-shared}` stay intact so existing mobile files aren't broken while `apps/web` switches cleanly to the new `@matchly/*` packages.
- **Ignore Brainstorm Artifacts:** Add `.superpowers/` to `.gitignore`.

---

## 4. Approaches Considered

### Approach 1: Fresh Multi-Sport Core Packages + Completely Rebuilt `apps/web` *(Selected)*
- **Summary:** Keep the Turborepo monorepo, create clean sport-agnostic packages (`@matchly/types`, `@matchly/core`, `@matchly/db`), replace Firebase + Redux in `apps/web` with Docker PostgreSQL + Drizzle ORM + Better Auth + SSE, and rebuild the entire web UI from scratch. Leave legacy `apps/mobile` untouched until Phase 2.
- **Trade-offs:** Cleanest separation for multi-sport, multi-session, and multi-club scale; keeps the core queueing engine pure TypeScript and immediately reusable when `apps/mobile` is later rebuilt. Slightly more initial package setup than patching in place.

### Approach 2: Evolve Existing `@badminton/*` Redux & Single-Session Stack In-Place
- **Summary:** Layer a `sport` field, 7 levels, and gender onto the existing single-session Redux store and turn the Draft screen into a live queue board while keeping legacy contracts intact for mobile.
- **Trade-offs:** Faster initial wiring, but inherits single-session-per-account limits, monolithic state sync built for static drafts, and poor fit for dual-sport per-player ratings and Postgres migration.

### Approach 3: Greenfield Standalone Web App Decoupled from Monorepo
- **Summary:** Build a completely standalone Next.js app with no shared packages, archiving the old monorepo packages.
- **Trade-offs:** Fast day-one iteration with zero monorepo overhead, but forces extracting and refactoring the queueing engine and DB/domain types later when mobile returns.

**Why Approach 1 was picked:** Nothing is deployed yet, the app will be shared with other clubs, future queueing sports are planned, and mobile will eventually follow—so clean shared `@matchly/*` packages paired with a completely rebuilt `apps/web` delivers a true clean slate without sacrificing cross-platform reuse.

---

## 5. Product & Domain Design

### 5.1 Visual System: Split-Contrast Court Studio (Option C)
- **Layout signature:** A bold dark charcoal **Live Courts Stage** (`#18181B`, card surface `#232327`, border `#35353B`) sits across the top of the Live Session Board so active games stand out unmistakably. Directly below sits a crisp light **Queue & Waiting Pool Workspace** (`#FAF9F5` canvas, `#FFFFFF` panels, `#18181B` ink, `#E4E4E7` hairline borders) optimized for rapid QM scanning and editing under bright gym lights.
- **Sport-adaptive accent palette:**
  - **Badminton:** Tournament Emerald accent (`#10B981` / `#059669`), court surface `#1F7A4C` with crisp white regulation lines.
  - **Pickleball:** Clay-Orange accent (`#EA580C` / `#FB923C`), court surface Pro Blue (`#2563A6`) with Clay-Orange Non-Volley Zone / Kitchen (`#C2592B`) and crisp white lines.
- **Authentic Real Court SVG Match Cards:**
  - Every court card on the QM Live Session Board and on the Read-Only Live TV Display renders a crisp top-down SVG of that sport's actual court:
    - *Badminton SVG:* Outer doubles boundary, top/bottom singles sidelines (alleys), long doubles service lines, short service lines, left/right center service lines, and dashed center net.
    - *Pickleball SVG:* Outer court apron, playing boundary, left/right Non-Volley Zone (Kitchen) in contrasting clay tone, center service lines, and dashed center net.
  - Players render as high-contrast pills positioned on their side of the court (Team A left half, Team B right half; 2 stacked per side for doubles, 1 centered per side for singles) showing display name and compact level tag.
  - **Open courts** show a dimmed court SVG with a centered 1-click CTA overlay (`Start Queue #1 →` or `Load Stack #1 →`).
  - **Future sports** register their own SVG court component via the Sport Plugin Registry.

### 5.2 Sport Plugin Registry (`@matchly/core`)
Each sport is defined declaratively in a central registry (`SPORT_REGISTRY`):

| Field | Badminton | Pickleball |
|---|---|---|
| `id` | `badminton` | `pickleball` |
| `name` | Badminton | Pickleball |
| `accentTheme` | `emerald` | `clay` |
| `defaultTargetScore` | `21` | `11` |
| `supportedFormats` | `['doubles', 'singles']` | `['doubles', 'singles']` |
| `defaultFormat` | `doubles` | `doubles` |
| `supportedQueueModes` | `['skill-band', 'paddle-stack']` | `['paddle-stack', 'skill-band']` |
| `defaultQueueMode` | `skill-band` | `paddle-stack` |
| `courtSvgKey` | `badminton` | `pickleball` |

Adding a new sport later requires registering a `SportDefinition` entry and a court SVG renderer—zero database migrations.

### 5.3 Multi-Club Onboarding & Navigation
- **Public Landing Page (`/`):** Fresh Matchly marketing landing page explaining live queueing for Badminton & Pickleball clubs (real court visualization, skill-band queueing, paddle stacking, live TV display) with Sign Up / Sign In CTAs.
- **Club Sign-Up & Onboarding (`/register`, `/onboarding`):**
  - Account email, password, and unique **Club Name**.
  - **Self-contained v1 auth:** Immediate email + password sign-up with no external SMTP/email verification or password-reset email dependency in v1.
  - Onboarding step: choose which sport(s) the club runs (`Badminton`, `Pickleball`, or `Both`) and preferred skill scale (`7-tier` default or `4-tier`).
- **App Navigation (Authenticated QM):**
  - **Sessions (`/sessions`)** — Active & past sessions list + primary `+ New Session` button.
  - **Live Board (`/sessions/[id]`)** — Full-bleed Live Session Command Center (the primary workspace during play).
  - **Roster (`/roster`)** — Club players table (add, bulk-import, edit gender & per-sport levels, archive, active default).
  - **History & Leaderboard (`/history`)** — Completed matches log + sport-filtered club leaderboard (wins, games played, win rate).
  - **Settings (`/settings`)** — Club name, enabled sports, level scale (`7-tier` / `4-tier`), default court count, account security.

### 5.4 Player Model & Skill Levels
- **Club-level player attributes:**
  - `name` (string, required)
  - `gender` (`MALE` | `FEMALE`, required) — stored on the player profile and shown as a compact badge on the QM Roster and Waiting Pool for the QM's visual reference when building or editing matches. Gender is display-only in v1 (not used as a matchmaking constraint or leaderboard filter) and is hidden on the public `/live/[shareCode]` TV display.
  - `defaultActive` (boolean, defaults to `true`)
  - `archived` (boolean, soft-delete so historical matches stay intact)
  - `sportLevels`: map of `sportId → SkillTier (1..7)` stored in `player_sport_levels`.
- **Canonical 7-Tier Scale:**
  1. `BEGINNER` (1)
  2. `HIGH_BEGINNER` (2)
  3. `INTERMEDIATE` (3)
  4. `HIGH_INTERMEDIATE` (4)
  5. `ADVANCED` (5)
  6. `HIGH_ADVANCED` (6)
  7. `PRO` (7)
- **4-Tier Club Toggle *(our call)*:** When a club chooses `4-tier` in settings, UI pickers present only tiers `1 (Beginner)`, `3 (Intermediate)`, `5 (Advanced)`, and `7 (Pro)`. Stored values remain compatible with the 1–7 numeric scale if the club later upgrades to `7-tier`.
- **Session-level availability:** When a session starts, selected club players enter the session as `active` (default). The QM can toggle any player to `away` (e.g., late arrival added in advance, or stepping out) and back to `active` with one click. Walk-in players added mid-session automatically save to the club roster and enter the session as `active`.

### 5.5 Session Creation & Multi-Court Setup
- **Sport selection:** If the club only enables one sport, it is pre-selected automatically with no extra step. If the club enables multiple sports, a prominent 1-tap sport selector (`Badminton` | `Pickleball`) sits at the top of "New Session".
- **Session configuration:**
  - Session title (defaults to e.g. `"Tuesday Badminton"` / `"Thursday Pickleball"` based on day + sport).
  - **Courts:** Choose count (e.g., 1, 2, 3, 4+ courts; quick presets `1`, `2`, `3`, `4` + custom). Each court has a name (`Court 1`, `Court 2`, `Court 3`...), format (`doubles` default or `singles`), and optional **Skill-Band Pin** (`Any / Shared Queue` by default, or pinned to a specific band like `Beginner–High Beginner`). Courts can also be added/edited mid-session.
  - **Queueing Mode:** Defaults to sport's `defaultQueueMode` (`QM Skill-Band Queueing` for Badminton, `Paddle Stacking` for Pickleball), overrideable per session.
  - **Paddle Stack Rotation Rule (v1):** `4-off / 4-on` (for doubles; `2-off / 2-on` for singles). All players rotate off the court when a match finishes and the next ready stack takes the court.
  - **Initial Session Roster:** Pre-selects active club players who have a level for the chosen sport (players without a level for that sport can be assigned one inline); QM can mark expected latecomers as `Away` immediately.

### 5.6 Queueing Engine & Core Live Flows (`@matchly/core`)

#### Skill Bands
Preset bands in `7-tier` mode (plus `Mix` across all tiers `1–7`, and custom min–max range *(our call)* so no valid band is unreachable):
- `Beginner – High Beginner` (1–2)
- `High Beginner – Intermediate` (2–3)
- `Intermediate – High Intermediate` (3–4) *(included as our call so Intermediate players aren't stranded between bands)*
- `High Intermediate – Advanced` (4–5)
- `Advanced – High Advanced` (5–6)
- `High Advanced – Pro` (6–7)
- `Mix (All Tiers)` (1–7)

In `4-tier` club mode, presets simplify to `Beginner–Intermediate` (1–3), `Intermediate–Advanced` (3–5), `Advanced–Pro` (5–7), and `Mix` (1–7).

#### Mode A: QM Skill-Band Queueing (Badminton & Pickleball)
- **Waiting Pool Fairness Ordering *(our call — deterministic & starvation-free)*:** Each session player tracks true `gamesPlayed` (for stats/display), a queue fairness offset `queueGamesOffset` (so `effectiveGames = gamesPlayed + queueGamesOffset`), `waitSince` (timestamp when they entered the waiting pool), and a one-shot `deferPriority: 'next' | null`. Eligible `active` players not currently `on_court` or already placed in an `Up Next` queued item are ordered by:
  1. `deferPriority = 'next'` first (ordered by oldest `waitSince`)
  2. Lowest `effectiveGames` (`gamesPlayed + queueGamesOffset`) ascending
  3. Oldest `waitSince` ascending (longest wait first)
- **Latecomer & Returning-Player Fairness *(our call)*:** When a walk-in joins mid-session or a paused player toggles from `away` → `active`, their true `gamesPlayed` is preserved for stats, `waitSince` is set to `now()`, and `queueGamesOffset` is set to `max(0, minActiveGamesPlayed - gamesPlayed)`. This brings them into the normal waiting rotation cleanly instead of forcing 3–4 consecutive back-to-back catch-up games.
- **Auto-Suggest Match:** Given a selected skill band (or `Mix`) and format (`doubles` = 4 players, `singles` = 2 players), the engine:
  1. Filters eligible waiting players whose sport level falls inside the band.
  2. Takes the top fairness-priority candidates (pulling from a small window of top-waiting players to optimize balance and avoid repeats).
  3. Evaluates team splits (for 4 players, the 3 possible 2v2 pairings) to minimize skill-level sum difference between Team A and Team B while penalizing repeated recent teammates/opponents.
  4. Appends the suggested match to the **Up Next Queue** (QM can accept, reorder, edit players, or build a custom match manually from the waiting pool) and clears `deferPriority = 'next'` for players placed into the match.
- **Starting a Court:** Clicking an open court's `Start Queue #1 →` (or clicking `Send to Court` on any queued item) moves the match onto that court, records `startedAt`, clears any `deferPriority`, and locks those players as `on_court`. If a court is pinned to a skill band, its 1-click button pulls the first queued match matching that band (with option to pull any match manually).
- **Finishing a Court:** Clicking `Finish Match` opens a compact popover/modal to optionally enter `scoreA` / `scoreB` and pick the winner (or skip score to keep moving fast). Confirming:
  - Saves an immutable `Match` record.
  - Increments `gamesPlayed` (and `wins` if winner recorded) for the participants.
  - Resets their `waitSince = now()` and clears `deferPriority = null`, returning all players to the Waiting Pool and freeing the court.

#### Mode B: Pickleball Paddle Stacking (v1: `4-off / 4-on`)
- **Visual 4-Slot Stacks:** The Up Next panel shows ordered **Paddle Stacks** (`Stack #1`, `Stack #2`, ...), each with 4 slots (or 2 for singles) and an optional band label (`Open / Mix` or a skill band).
- **Filling Stacks:** QM can click `+ Auto-Fill Stack` (uses the same fairness + band filtering), or click `+ New Stack` and tap players in the Waiting Pool to drop their paddles into open slots. A stack becomes `READY` once full (4/4 for doubles, 2/2 for singles).
- **Rotation on Court Finish (`4-off / 4-on`):** All players come off the court and return to the Waiting Pool (updating `gamesPlayed`, optional `wins`, and `waitSince = now()`). The open court immediately displays `Load Stack #1 →` for the next `READY` stack.

#### Mandatory Mid-Queue Swap Confirmation Flow (The "Laurie" Flow)
Whenever the QM clicks a player inside any upcoming queued match or paddle stack to replace/remove them (e.g., Laurie has errands to run in `Jason & Mae vs Grace & Laurie`):
1. QM picks a replacement player from the active Waiting Pool (filtered with compatible-level players highlighted at top, plus search) — or chooses to leave the slot open (in a paddle stack).
2. Before committing, a clear confirmation prompt asks: **"What should happen to [Player Name]?"** with three explicit actions:
   - **Queue next (fits their level):** Attempts to place them into an open compatible slot in the next queued item, or sets `deferPriority = 'next'` so they are placed first in the next match/stack matching their skill level (displaying a `"Queued Next"` badge in the Waiting Pool; clears once placed or on court).
   - **Queue last (fits their level):** Clears `deferPriority = null`, sets `waitSince = now()`, and adjusts `queueGamesOffset` so `effectiveGames = max(effectiveGames among active waiting players in their band)` (never negative). This moves them strictly behind everyone *currently* waiting in their band without starving them forever as future players finish courts.
   - **Pause / Mark Away:** Sets their session status to `away` and clears `deferPriority = null` so they are excluded from all auto-suggestions and stacks until the QM toggles them back to `active`.
3. Confirming applies both the replacement and the removed player's disposition atomically in one transaction and immediately updates the Read-Only Live Display.

### 5.7 Read-Only Live Display (`/live/[shareCode]`)
- Every live session generates a short, unguessable share code (e.g., 6-character alphanumeric `K7P2MX`, rotatable by the QM if needed) and a QR code modal on the QM Live Board.
- `/live/[shareCode]` requires **no login** and renders a high-contrast dark scoreboard view designed for both **venue TVs (16:9 widescreen)** and **player phones (responsive stacked layout)**:
  - Header: Club Name, Session Title, Sport badge, live connection indicator (`● LIVE`).
  - **On Court:** Real top-down SVG Court Cards with large player names and live elapsed timers.
  - **Up Next:** Next 3–5 queued matches or paddle stacks clearly numbered (`#1 — Get Ready!`, `#2`, `#3`...).
  - **Waiting Order:** Compact list of active waiting players in fairness order (display name + level badge, no private data).
- **Security boundary:** The public API & SSE endpoint query a dedicated read-only projection containing *only* display names, level badges, court assignments, timers, and queue order—never user emails, club settings, other sessions, or write tokens.

### 5.8 Match History & Leaderboard
- **Session Summary:** Ending a session marks `status = 'completed'`, stops court timers, expires the live TV banner to "Session Ended", and preserves full match history.
- **History (`/history`):** Filterable by **Sport** (`All` / `Badminton` / `Pickleball`) and **Session**. Lists completed matches with date, court, teams, scores, winner, and duration.
- **Leaderboard:** Filterable by **Sport** (`Badminton` / `Pickleball`) and timeframe (`All Time`, `Last 30 Days`, or specific Session). Ranks club players by wins, win rate, and games played—computed cleanly via SQL aggregation on `matches`.

---

## 6. Technical Architecture & Self-Hosted PostgreSQL

### 6.1 Monorepo Package Layout
```text
apps/
  web/                     # Completely rebuilt Matchly Next.js 15 App Router app
  mobile/                  # Legacy Expo app (untouched in this phase)
packages/
  matchly-types/           # @matchly/types — sport, player, session, queue, match contracts
  matchly-core/            # @matchly/core — sport registry, matchmaking, paddle stacking, swap/defer state logic
  matchly-db/              # @matchly/db — Drizzle ORM schema, migrations, Postgres client & queries
  types/, core/, store/, firebase/, ui-shared/  # Legacy packages kept intact for apps/mobile
```

### 6.2 Relational PostgreSQL Schema (`@matchly/db`)
Normalized tables with foreign keys, indexes, and transactional mutations:
- **Auth tables (managed by Better Auth):** `auth_users`, `auth_sessions`, `auth_accounts` (email+password credentials, no outbound email verification in v1).
- `clubs`: `id`, `ownerUserId`, `name` (unique, case-insensitive index), `enabledSports` (`text[]`), `levelScale` (`'7-tier' | '4-tier'`), `defaultCourtCount`, `createdAt`, `updatedAt`.
- `players`: `id`, `clubId`, `name`, `gender` (`'MALE' | 'FEMALE'`), `defaultActive` (`boolean`), `archived` (`boolean`), `createdAt`, `updatedAt`.
- `player_sport_levels`: `(playerId, sportId)` composite PK, `level` (`smallint` 1..7), `updatedAt`.
- `queue_sessions`: `id`, `clubId`, `sportId`, `name`, `queueMode` (`'skill-band' | 'paddle-stack'`), `status` (`'active' | 'completed'`), `shareCode` (unique index), `startedAt`, `endedAt`, `createdAt`.
- `session_players`: `(sessionId, playerId)` composite PK, `status` (`'active' | 'away'`), `gamesPlayed` (`int`), `queueGamesOffset` (`int`, default `0`), `wins` (`int`), `waitSince` (`timestamp`), `deferPriority` (`'next' | null`).
- `session_courts`: `id`, `sessionId`, `name`, `format` (`'doubles' | 'singles'`), `skillBandMin` (`smallint`, nullable), `skillBandMax` (`smallint`, nullable), `activeMatchId` (nullable FK → `matches.id`), `sortOrder` (`int`).
- `queue_items`: `id`, `sessionId`, `position` (`int`), `kind` (`'match' | 'stack'`), `format` (`'doubles' | 'singles'`), `skillBandLabel` (`text`), `skillBandMin` (`smallint`), `skillBandMax` (`smallint`), `teamAPlayerIds` (`uuid[]`), `teamBPlayerIds` (`uuid[]`), `status` (`'queued' | 'promoted' | 'cancelled'`), `createdAt`. *(For `paddle-stack` items before teams are split, slots store players in `teamAPlayerIds`/`teamBPlayerIds` or ordered 4 slots—splitting cleanly when promoted to court.)*
- `matches`: `id`, `sessionId`, `clubId`, `sportId`, `courtId`, `courtNameSnapshot`, `format`, `teamA` (`jsonb` player snapshots `{id, name, level}`), `teamB` (`jsonb`), `scoreA` (`smallint`, nullable), `scoreB` (`smallint`, nullable), `winner` (`'A' | 'B' | null`), `status` (`'in_progress' | 'completed' | 'cancelled'`), `startedAt`, `finishedAt`.

### 6.3 Real-Time Updates (SSE + Postgres `LISTEN/NOTIFY`)
- Every QM mutation on a session (start court, finish match, add/reorder queue item, swap player, toggle away, edit court) commits to PostgreSQL and executes `SELECT pg_notify('session_update', <shareCode>)`.
- `/api/live/[shareCode]/stream` exposes a Server-Sent Events (SSE) stream subscribing to `session_update` for that `shareCode`, sending the sanitized public live projection immediately on connect and on every update, with a heartbeat every 25s and automatic client reconnect + fallback fetch.
- Because `LISTEN/NOTIFY` lives in PostgreSQL, real-time sync works reliably without Redis or external services and stays 100% self-contained on the EC2 host.

### 6.4 Docker PostgreSQL & EC2 Security Design
Provide a production-ready `docker-compose.yml` (and `docker-compose.dev.yml` for local development) with hardened defaults:
- **Network isolation:** PostgreSQL (`postgres:16-alpine`) runs on an internal Docker network (`matchly_internal`) with **no public host port binding** (`0.0.0.0:5432` never exposed). Only the Next.js container talks to `postgres:5432` over the internal bridge (local dev binds `127.0.0.1:5432` only).
- **Strong auth & credentials:** `POSTGRES_INITDB_ARGS="--auth-host=scram-sha-256 --auth-local=scram-sha-256"`, strong generated passwords via `.env` (gitignored, `.env.example` committed), least-privilege app database role separate from superuser where practical.
- **Transport security:** Reverse proxy (Caddy or Nginx) terminating HTTPS with Let's Encrypt in front of Next.js; `Secure`, `HttpOnly`, `SameSite=Lax` auth cookies; CSRF/origin checks via Better Auth.
- **Persistence & Backups:** Named Docker volume (`matchly_pgdata`) + documented cron script running compressed `pg_dump` backups with retention rotation.
- **API Authorization:** Every QM API route / Server Action verifies the authenticated user owns the target `clubId` / `sessionId` before reading or mutating any row.

---

## 7. Decisions Made vs. Left to the Builder

### Decided by the User
- App name: **Matchly**.
- Web-first overhaul (`apps/web`), leaving `apps/mobile` for later.
- Sports at launch: **Badminton** and **Pickleball**, single sport per session, extensible to future queueing sports.
- Multi-club sharing enabled.
- Primary operator: **QueueMaster (QM) Control Desk** + **Read-Only Live TV/Phone Display** (no player login/self-service).
- Scope: Focused Queueing Suite (Sessions, Roster & Levels, Live Queue & Paddle Stacking, Live Display, Match History & Leaderboard); remove RSVP, Tournaments, Schedule, Standalone Analytics, legacy batch Drafts.
- Player fields: Name, Gender (display badge on QM board, hidden on public Live TV display), Active/Away toggle (active by default), 7 granular levels (+ 4-tier option), shared club roster with per-sport levels.
- Multi-court sessions (including 3+ courts).
- Pickleball Paddle Stacking rotation: `4-off / 4-on` only for v1.
- Mandatory **Swap Confirmation** prompt when replacing a player (*Queue next for their level*, *Queue last for their level*, or *Pause / Mark Away*).
- Visual direction: **Option C — Split-Contrast Court Studio** with **authentic top-down Real Court SVG Match Cards** (emerald Badminton court, blue + clay-orange Kitchen Pickleball court).
- Database & Auth: Self-hosted secured **Docker PostgreSQL** on EC2 (replacing Firebase), with self-contained email + password sign-up (no external email service in v1).
- Architecture: **Approach 1** — Fresh `@matchly/*` shared packages + completely rebuilt `apps/web`.

### Calls Made by Agent (Reviewable by User)
- **Live Session Board** replaces pre-generated 30-match Drafts, with on-demand `Auto-Suggest Match` built into the Up Next queue.
- **Club-level `7-tier` default** with an optional `4-tier` toggle in Club Settings.
- **Intermediate – High Intermediate (3–4)** band included alongside the 5 named bands + `Mix`, plus custom min–max band support.
- **Per-court skill-band pinning** is optional (defaults to `Any / Shared Queue`).
- **Starvation-free `Queue last` & latecomer fairness math:** Uses `queueGamesOffset` + `waitSince` so `"Queue last"` puts a swapped-out player behind everyone *currently* waiting in their band without starving them forever, and latecomers / returning `away` players start at the session's current minimum active games baseline (while keeping true `gamesPlayed` for stats).
- **Backend stack on Postgres:** Drizzle ORM + Better Auth + SSE backed by Postgres `LISTEN/NOTIFY`.

### Left to the Builder
- Exact Drizzle migration filenames and seed scripts.
- Exact UI component hierarchy, icon library, and responsive breakpoints for tablet/mobile QM use.
- Exact visual micro-interactions, loading skeletons, toast notifications, and empty states.
- Exact unit/integration test setup (Vitest recommended for `@matchly/core` queueing & swap/defer algorithms).
- Exact EC2 reverse proxy config (Caddy vs Nginx) and backup cron script details.
