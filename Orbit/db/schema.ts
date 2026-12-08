import { sqliteTable, integer, text, primaryKey } from "drizzle-orm/sqlite-core";
export const workspaces=sqliteTable("workspaces",{owner:text("owner").primaryKey(),revision:integer("revision").notNull().default(0)});
export const entries=sqliteTable("workspace_entries",{owner:text("owner").notNull(),section:text("section").notNull(),key:text("entry_key").notNull(),body:text("body").notNull()},t=>[primaryKey({columns:[t.owner,t.section,t.key]})]);
