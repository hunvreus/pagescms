CREATE TABLE `user_avatar` (
	`user_id` text PRIMARY KEY NOT NULL,
	`version` text NOT NULL,
	`data` blob,
	`legacy_image` text,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `user_avatar_version_unique` ON `user_avatar` (`version`);
--> statement-breakpoint
INSERT INTO user_avatar (user_id, version, legacy_image)
SELECT id, lower(hex(randomblob(16))), image FROM user WHERE image LIKE 'data:%';
--> statement-breakpoint
UPDATE user SET image = '/api/avatars/' || (SELECT version FROM user_avatar WHERE user_id = user.id)
WHERE image LIKE 'data:%';
--> statement-breakpoint
UPDATE activity SET actor_image = NULL WHERE actor_image LIKE 'data:%';
--> statement-breakpoint
UPDATE action_run SET triggered_by = json_remove(triggered_by, '$.image')
WHERE json_valid(triggered_by) AND json_extract(triggered_by, '$.image') LIKE 'data:%';
--> statement-breakpoint
UPDATE action_run SET payload = json_remove(payload, '$.triggeredBy.image')
WHERE json_valid(payload) AND json_extract(payload, '$.triggeredBy.image') LIKE 'data:%';
