import { pgTable, text, serial, integer, boolean, timestamp, jsonb } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
  elo: integer("elo").notNull().default(1200),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const games = pgTable("games", {
  id: serial("id").primaryKey(),
  whitePlayerId: integer("white_player_id").notNull().references(() => users.id),
  blackPlayerId: integer("black_player_id").references(() => users.id),
  status: text("status").notNull().default("waiting"), // waiting, active, completed, abandoned
  result: text("result"), // white_wins, black_wins, draw, abandoned
  timeControl: text("time_control").notNull().default("10+5"),
  currentTurn: text("current_turn").notNull().default("white"),
  boardState: text("board_state").notNull().default("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"),
  whiteTimeLeft: integer("white_time_left").notNull().default(600), // seconds
  blackTimeLeft: integer("black_time_left").notNull().default(600), // seconds
  pgn: text("pgn").notNull().default(""),
  gameType: text("game_type").notNull().default("public"), // public, private
  inviteCode: text("invite_code"), // for private games
  createdAt: timestamp("created_at").defaultNow().notNull(),
  endedAt: timestamp("ended_at"),
});

export const moves = pgTable("moves", {
  id: serial("id").primaryKey(),
  gameId: integer("game_id").notNull().references(() => games.id),
  moveNumber: integer("move_number").notNull(),
  color: text("color").notNull(), // white, black
  san: text("san").notNull(), // Standard Algebraic Notation
  from: text("from").notNull(),
  to: text("to").notNull(),
  piece: text("piece").notNull(),
  captured: text("captured"),
  promotion: text("promotion"),
  timeLeft: integer("time_left").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const gameRelations = relations(games, ({ one, many }) => ({
  whitePlayer: one(users, {
    fields: [games.whitePlayerId],
    references: [users.id],
    relationName: "whitePlayer",
  }),
  blackPlayer: one(users, {
    fields: [games.blackPlayerId],
    references: [users.id],
    relationName: "blackPlayer",
  }),
  moves: many(moves),
}));

export const userRelations = relations(users, ({ many }) => ({
  whiteGames: many(games, { relationName: "whitePlayer" }),
  blackGames: many(games, { relationName: "blackPlayer" }),
}));

export const moveRelations = relations(moves, ({ one }) => ({
  game: one(games, {
    fields: [moves.gameId],
    references: [games.id],
  }),
}));

export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
  password: true,
});

export const insertGameSchema = createInsertSchema(games).pick({
  whitePlayerId: true,
  blackPlayerId: true,
  timeControl: true,
}).extend({
  blackPlayerId: z.number().nullable().optional(),
});

export const insertMoveSchema = createInsertSchema(moves).omit({
  id: true,
  createdAt: true,
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;
export type InsertGame = z.infer<typeof insertGameSchema>;
export type Game = typeof games.$inferSelect;
export type InsertMove = z.infer<typeof insertMoveSchema>;
export type Move = typeof moves.$inferSelect;

export type GameWithPlayers = Game & {
  whitePlayer: User;
  blackPlayer: User;
  moves: Move[];
};
