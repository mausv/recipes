CREATE TABLE `recipe_public_link` (
	`id` text PRIMARY KEY NOT NULL,
	`recipe_id` text NOT NULL,
	`token` text NOT NULL,
	`created_by_id` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`recipe_id`) REFERENCES `recipe`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`created_by_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `recipe_public_link_recipe_id_unique` ON `recipe_public_link` (`recipe_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `recipe_public_link_token_unique` ON `recipe_public_link` (`token`);