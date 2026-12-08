CREATE TABLE `workspace_entries` (
	`owner` text NOT NULL,
	`section` text NOT NULL,
	`entry_key` text NOT NULL,
	`body` text NOT NULL,
	PRIMARY KEY(`owner`, `section`, `entry_key`)
);
--> statement-breakpoint
CREATE TABLE `workspaces` (
	`owner` text PRIMARY KEY NOT NULL,
	`revision` integer DEFAULT 0 NOT NULL
);
