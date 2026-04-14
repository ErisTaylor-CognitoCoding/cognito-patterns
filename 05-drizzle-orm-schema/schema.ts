/**
 * Database Schema — Drizzle ORM + PostgreSQL
 *
 * Unified identity model supporting multiple platforms (Discord, web, API)
 * with conversation history and AI memory extraction.
 */

import { sql } from "drizzle-orm";
import {
  pgTable,
  text,
  varchar,
  serial,
  integer,
  timestamp,
  boolean,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// ============ USERS ============

export const users = pgTable("users", {
  id: varchar("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  password: text("password"),
  primaryEmail: text("primary_email").notNull().unique(),
  discordId: text("discord_id").unique(),
  name: text("name").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertUserSchema = createInsertSchema(users).omit({
  id: true,
  createdAt: true,
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;

// ============ CONVERSATIONS ============

export const conversations = pgTable("conversations", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").references(() => users.id, {
    onDelete: "cascade",
  }),
  platform: text("platform"), // "discord" | "web" | "api"
  platformChannelId: text("platform_channel_id"),
  title: text("title").notNull().default("New Conversation"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const conversationsRelations = relations(conversations, ({ many, one }) => ({
  messages: many(messages),
  user: one(users, {
    fields: [conversations.userId],
    references: [users.id],
  }),
  summaries: many(conversationSummaries),
}));

// ============ MESSAGES ============

export const messages = pgTable("messages", {
  id: serial("id").primaryKey(),
  conversationId: integer("conversation_id")
    .notNull()
    .references(() => conversations.id, { onDelete: "cascade" }),
  role: text("role").notNull(), // "user" | "assistant"
  content: text("content").notNull(),
  imageUrl: text("image_url"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const messagesRelations = relations(messages, ({ one }) => ({
  conversation: one(conversations, {
    fields: [messages.conversationId],
    references: [conversations.id],
  }),
}));

// ============ CONVERSATION SUMMARIES ============

export const conversationSummaries = pgTable("conversation_summaries", {
  id: serial("id").primaryKey(),
  conversationId: integer("conversation_id")
    .notNull()
    .references(() => conversations.id, { onDelete: "cascade" }),
  summary: text("summary").notNull(),
  messageRange: text("message_range").notNull(), // "1-50"
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const conversationSummariesRelations = relations(
  conversationSummaries,
  ({ one }) => ({
    conversation: one(conversations, {
      fields: [conversationSummaries.conversationId],
      references: [conversations.id],
    }),
  }),
);

// ============ AI MEMORIES ============

export const memories = pgTable("memories", {
  id: serial("id").primaryKey(),
  category: text("category").notNull(), // "preference" | "fact" | "event" | "business"
  content: text("content").notNull(),
  importance: integer("importance").notNull().default(5), // 1-10 scale
  project: text("project"),
  sourceMessageId: integer("source_message_id").references(() => messages.id),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const memoriesRelations = relations(memories, ({ one }) => ({
  sourceMessage: one(messages, {
    fields: [memories.sourceMessageId],
    references: [messages.id],
  }),
}));
