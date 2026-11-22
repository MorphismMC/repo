CREATE TABLE `access_tokens` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`type` text DEFAULT 'persistent' NOT NULL,
	`secret_hash` text NOT NULL,
	`permissions` text DEFAULT '[]' NOT NULL,
	`routes` text DEFAULT '[]' NOT NULL,
	`expires_at` integer,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL,
	CONSTRAINT "access_tokens_type_check" CHECK("access_tokens"."type" in ('persistent', 'temporal'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `access_tokens_name_unique` ON `access_tokens` (`name`);--> statement-breakpoint
CREATE TABLE `repositories` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`visibility` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL,
	CONSTRAINT "repositories_visibility_check" CHECK("repositories"."visibility" in ('public', 'private'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `repositories_name_unique` ON `repositories` (`name`);