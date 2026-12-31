CREATE TABLE "auth_accounts" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "auth_sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	CONSTRAINT "auth_sessions_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "auth_users" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "auth_users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "clubs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_user_id" text NOT NULL,
	"name" text NOT NULL,
	"enabled_sports" text[] DEFAULT ARRAY['badminton']::text[] NOT NULL,
	"level_scale" text DEFAULT '7-tier' NOT NULL,
	"default_court_count" integer DEFAULT 2 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "clubs_level_scale_check" CHECK ("clubs"."level_scale" IN ('7-tier', '4-tier')),
	CONSTRAINT "clubs_default_court_count_check" CHECK ("clubs"."default_court_count" >= 1)
);
--> statement-breakpoint
CREATE TABLE "matches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"club_id" uuid NOT NULL,
	"sport_id" text NOT NULL,
	"court_id" uuid,
	"court_name_snapshot" text NOT NULL,
	"format" text NOT NULL,
	"team_a" jsonb NOT NULL,
	"team_b" jsonb NOT NULL,
	"score_a" smallint,
	"score_b" smallint,
	"winner" text,
	"status" text DEFAULT 'in_progress' NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	CONSTRAINT "matches_format_check" CHECK ("matches"."format" IN ('doubles', 'singles')),
	CONSTRAINT "matches_winner_check" CHECK ("matches"."winner" IS NULL OR "matches"."winner" IN ('A', 'B')),
	CONSTRAINT "matches_status_check" CHECK ("matches"."status" IN ('in_progress', 'completed', 'cancelled')),
	CONSTRAINT "matches_score_a_check" CHECK ("matches"."score_a" IS NULL OR "matches"."score_a" >= 0),
	CONSTRAINT "matches_score_b_check" CHECK ("matches"."score_b" IS NULL OR "matches"."score_b" >= 0)
);
--> statement-breakpoint
CREATE TABLE "player_sport_levels" (
	"player_id" uuid NOT NULL,
	"sport_id" text NOT NULL,
	"level" smallint NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "player_sport_levels_player_id_sport_id_pk" PRIMARY KEY("player_id","sport_id"),
	CONSTRAINT "player_sport_levels_level_check" CHECK ("player_sport_levels"."level" BETWEEN 1 AND 7)
);
--> statement-breakpoint
CREATE TABLE "players" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"club_id" uuid NOT NULL,
	"name" text NOT NULL,
	"gender" text NOT NULL,
	"default_active" boolean DEFAULT true NOT NULL,
	"archived" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "players_gender_check" CHECK ("players"."gender" IN ('MALE', 'FEMALE'))
);
--> statement-breakpoint
CREATE TABLE "queue_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"kind" text NOT NULL,
	"format" text DEFAULT 'doubles' NOT NULL,
	"skill_band_label" text NOT NULL,
	"skill_band_min" smallint NOT NULL,
	"skill_band_max" smallint NOT NULL,
	"team_a_player_ids" uuid[] DEFAULT ARRAY[]::uuid[] NOT NULL,
	"team_b_player_ids" uuid[] DEFAULT ARRAY[]::uuid[] NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "queue_items_kind_check" CHECK ("queue_items"."kind" IN ('match', 'stack')),
	CONSTRAINT "queue_items_format_check" CHECK ("queue_items"."format" IN ('doubles', 'singles')),
	CONSTRAINT "queue_items_status_check" CHECK ("queue_items"."status" IN ('queued', 'promoted', 'cancelled')),
	CONSTRAINT "queue_items_skill_band_check" CHECK ("queue_items"."skill_band_min" BETWEEN 1 AND 7 AND "queue_items"."skill_band_max" BETWEEN 1 AND 7 AND "queue_items"."skill_band_min" <= "queue_items"."skill_band_max")
);
--> statement-breakpoint
CREATE TABLE "queue_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"club_id" uuid NOT NULL,
	"sport_id" text NOT NULL,
	"name" text NOT NULL,
	"queue_mode" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"share_code" text NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "queue_sessions_queue_mode_check" CHECK ("queue_sessions"."queue_mode" IN ('skill-band', 'paddle-stack')),
	CONSTRAINT "queue_sessions_status_check" CHECK ("queue_sessions"."status" IN ('active', 'completed'))
);
--> statement-breakpoint
CREATE TABLE "session_courts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"session_id" uuid NOT NULL,
	"name" text NOT NULL,
	"format" text DEFAULT 'doubles' NOT NULL,
	"skill_band_min" smallint,
	"skill_band_max" smallint,
	"active_match_id" uuid,
	"sort_order" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "session_courts_format_check" CHECK ("session_courts"."format" IN ('doubles', 'singles')),
	CONSTRAINT "session_courts_skill_band_check" CHECK (("session_courts"."skill_band_min" IS NULL OR "session_courts"."skill_band_min" BETWEEN 1 AND 7) AND ("session_courts"."skill_band_max" IS NULL OR "session_courts"."skill_band_max" BETWEEN 1 AND 7) AND ("session_courts"."skill_band_min" IS NULL OR "session_courts"."skill_band_max" IS NULL OR "session_courts"."skill_band_min" <= "session_courts"."skill_band_max"))
);
--> statement-breakpoint
CREATE TABLE "session_players" (
	"session_id" uuid NOT NULL,
	"player_id" uuid NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"games_played" integer DEFAULT 0 NOT NULL,
	"queue_games_offset" integer DEFAULT 0 NOT NULL,
	"wins" integer DEFAULT 0 NOT NULL,
	"wait_since" timestamp with time zone DEFAULT now() NOT NULL,
	"defer_priority" text,
	CONSTRAINT "session_players_session_id_player_id_pk" PRIMARY KEY("session_id","player_id"),
	CONSTRAINT "session_players_status_check" CHECK ("session_players"."status" IN ('active', 'away')),
	CONSTRAINT "session_players_defer_priority_check" CHECK ("session_players"."defer_priority" IS NULL OR "session_players"."defer_priority" = 'next'),
	CONSTRAINT "session_players_games_played_check" CHECK ("session_players"."games_played" >= 0),
	CONSTRAINT "session_players_queue_games_offset_check" CHECK ("session_players"."queue_games_offset" >= 0),
	CONSTRAINT "session_players_wins_check" CHECK ("session_players"."wins" >= 0)
);
--> statement-breakpoint
ALTER TABLE "auth_accounts" ADD CONSTRAINT "auth_accounts_user_id_auth_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."auth_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "auth_sessions" ADD CONSTRAINT "auth_sessions_user_id_auth_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."auth_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clubs" ADD CONSTRAINT "clubs_owner_user_id_auth_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."auth_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_session_id_queue_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."queue_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_club_id_clubs_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."clubs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_court_id_session_courts_id_fk" FOREIGN KEY ("court_id") REFERENCES "public"."session_courts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_sport_levels" ADD CONSTRAINT "player_sport_levels_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "players" ADD CONSTRAINT "players_club_id_clubs_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."clubs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "queue_items" ADD CONSTRAINT "queue_items_session_id_queue_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."queue_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "queue_sessions" ADD CONSTRAINT "queue_sessions_club_id_clubs_id_fk" FOREIGN KEY ("club_id") REFERENCES "public"."clubs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_courts" ADD CONSTRAINT "session_courts_session_id_queue_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."queue_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_courts" ADD CONSTRAINT "session_courts_active_match_id_matches_id_fk" FOREIGN KEY ("active_match_id") REFERENCES "public"."matches"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_players" ADD CONSTRAINT "session_players_session_id_queue_sessions_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."queue_sessions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session_players" ADD CONSTRAINT "session_players_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "auth_accounts_user_id_idx" ON "auth_accounts" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "auth_accounts_provider_account_unique" ON "auth_accounts" USING btree ("provider_id","account_id");--> statement-breakpoint
CREATE INDEX "auth_sessions_user_id_idx" ON "auth_sessions" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "clubs_name_lower_unique" ON "clubs" USING btree (lower("name"));--> statement-breakpoint
CREATE INDEX "clubs_owner_user_id_idx" ON "clubs" USING btree ("owner_user_id");--> statement-breakpoint
CREATE INDEX "matches_session_id_idx" ON "matches" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "matches_club_sport_idx" ON "matches" USING btree ("club_id","sport_id");--> statement-breakpoint
CREATE INDEX "players_club_id_idx" ON "players" USING btree ("club_id");--> statement-breakpoint
CREATE INDEX "queue_items_session_status_pos_idx" ON "queue_items" USING btree ("session_id","status","position");--> statement-breakpoint
CREATE UNIQUE INDEX "queue_sessions_share_code_unique" ON "queue_sessions" USING btree ("share_code");--> statement-breakpoint
CREATE INDEX "queue_sessions_club_id_idx" ON "queue_sessions" USING btree ("club_id");--> statement-breakpoint
CREATE INDEX "session_courts_session_id_idx" ON "session_courts" USING btree ("session_id");