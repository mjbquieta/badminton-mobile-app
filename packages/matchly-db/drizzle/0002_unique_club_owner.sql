DROP INDEX "clubs_owner_user_id_idx";--> statement-breakpoint
CREATE UNIQUE INDEX "clubs_owner_user_id_unique" ON "clubs" USING btree ("owner_user_id");