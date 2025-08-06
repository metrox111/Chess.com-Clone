import { users, games, moves, type User, type InsertUser, type Game, type InsertGame, type Move, type InsertMove, type GameWithPlayers } from "@shared/schema";
import { db } from "./db";
import { eq, and, or, desc } from "drizzle-orm";
import session from "express-session";
import connectPg from "connect-pg-simple";
import { pool } from "./db";

const PostgresSessionStore = connectPg(session);

export interface IStorage {
  getUser(id: number): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  updateUserElo(userId: number, newElo: number): Promise<void>;
  
  createGame(game: InsertGame): Promise<Game>;
  getGame(id: number): Promise<GameWithPlayers | undefined>;
  getActiveGameForUser(userId: number): Promise<GameWithPlayers | undefined>;
  updateGameState(gameId: number, boardState: string, currentTurn: string, pgn: string): Promise<void>;
  updateGameTime(gameId: number, whiteTimeLeft: number, blackTimeLeft: number): Promise<void>;
  endGame(gameId: number, result: string): Promise<void>;
  
  addMove(move: InsertMove): Promise<Move>;
  getGameMoves(gameId: number): Promise<Move[]>;
  
  getWaitingGames(): Promise<GameWithPlayers[]>;
  getUserGameHistory(userId: number): Promise<GameWithPlayers[]>;
  
  sessionStore: any;
  pool: any;
}

export class DatabaseStorage implements IStorage {
  sessionStore: any;
  pool: any;

  constructor() {
    this.sessionStore = new PostgresSessionStore({ 
      pool, 
      createTableIfMissing: true 
    });
    this.pool = pool;
  }

  async getUser(id: number): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user || undefined;
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.username, username));
    return user || undefined;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const [user] = await db
      .insert(users)
      .values(insertUser)
      .returning();
    return user;
  }

  async updateUserElo(userId: number, newElo: number): Promise<void> {
    await db
      .update(users)
      .set({ elo: newElo })
      .where(eq(users.id, userId));
  }

  async createGame(insertGame: InsertGame): Promise<Game> {
    const [game] = await db
      .insert(games)
      .values(insertGame)
      .returning();
    return game;
  }

  async getGame(id: number): Promise<GameWithPlayers | undefined> {
    return this.getSimpleGame(id);
  }

  async getActiveGameForUser(userId: number): Promise<GameWithPlayers | undefined> {
    const [game] = await db
      .select()
      .from(games)
      .where(
        and(
          or(
            eq(games.whitePlayerId, userId),
            eq(games.blackPlayerId, userId)
          ),
          or(
            eq(games.status, "waiting"),
            eq(games.status, "active")
          )
        )
      )
      .orderBy(desc(games.createdAt));

    if (!game) return undefined;

    return this.getSimpleGame(game.id);
  }

  async getSimpleGame(id: number): Promise<GameWithPlayers | undefined> {
    const [game] = await db.select().from(games).where(eq(games.id, id));
    if (!game) return undefined;

    const [whitePlayer] = await db.select().from(users).where(eq(users.id, game.whitePlayerId));
    const [blackPlayer] = await db.select().from(users).where(eq(users.id, game.blackPlayerId));
    const gameMoves = await this.getGameMoves(id);

    return {
      ...game,
      whitePlayer: whitePlayer!,
      blackPlayer: blackPlayer!,
      moves: gameMoves,
    } as GameWithPlayers;
  }

  async updateGameState(gameId: number, boardState: string, currentTurn: string, pgn: string): Promise<void> {
    await db
      .update(games)
      .set({ 
        boardState, 
        currentTurn, 
        pgn,
        status: "active"
      })
      .where(eq(games.id, gameId));
  }

  async updateGameTime(gameId: number, whiteTimeLeft: number, blackTimeLeft: number): Promise<void> {
    await db
      .update(games)
      .set({ whiteTimeLeft, blackTimeLeft })
      .where(eq(games.id, gameId));
  }

  async endGame(gameId: number, result: string): Promise<void> {
    await db
      .update(games)
      .set({ 
        status: "completed", 
        result,
        endedAt: new Date()
      })
      .where(eq(games.id, gameId));
  }

  async addMove(move: InsertMove): Promise<Move> {
    const [newMove] = await db
      .insert(moves)
      .values(move)
      .returning();
    return newMove;
  }

  async getGameMoves(gameId: number): Promise<Move[]> {
    return await db
      .select()
      .from(moves)
      .where(eq(moves.gameId, gameId))
      .orderBy(moves.moveNumber, moves.id);
  }

  async getWaitingGames(): Promise<GameWithPlayers[]> {
    const waitingGames = await db
      .select()
      .from(games)
      .where(eq(games.status, "waiting"))
      .orderBy(desc(games.createdAt));

    const gamesWithPlayers: GameWithPlayers[] = [];
    for (const game of waitingGames) {
      const fullGame = await this.getGame(game.id);
      if (fullGame) {
        gamesWithPlayers.push(fullGame);
      }
    }

    return gamesWithPlayers;
  }

  async getUserGameHistory(userId: number): Promise<GameWithPlayers[]> {
    const userGames = await db
      .select()
      .from(games)
      .where(
        and(
          or(
            eq(games.whitePlayerId, userId),
            eq(games.blackPlayerId, userId)
          ),
          eq(games.status, "completed")
        )
      )
      .orderBy(desc(games.endedAt));

    const gamesWithPlayers: GameWithPlayers[] = [];
    for (const game of userGames) {
      const fullGame = await this.getGame(game.id);
      if (fullGame) {
        gamesWithPlayers.push(fullGame);
      }
    }

    return gamesWithPlayers;
  }
}

export const storage = new DatabaseStorage();
