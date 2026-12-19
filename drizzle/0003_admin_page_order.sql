CREATE INDEX `idx_repository_lastOpenedAt` ON `repository` (`last_opened_at`);--> statement-breakpoint
CREATE INDEX `idx_sign_in_allowlist_createdAt_id` ON `sign_in_allowlist` (`created_at`,`id`);--> statement-breakpoint
CREATE INDEX `idx_user_createdAt_id` ON `user` (`created_at`,`id`);