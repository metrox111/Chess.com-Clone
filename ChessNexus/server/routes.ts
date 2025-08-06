import type { Express } from "express";
import { createServer, type Server } from "http";
import { setupAuth } from "./auth";
import { setupWebSocket } from "./websocket";
import { storage } from "./storage";
import { db } from "./db";
import { games } from "@shared/schema";
import { eq, and, or } from "drizzle-orm";
import { z } from "zod";

export function registerRoutes(app: Express): Server {
  setupAuth(app);

  // Get active game for user
  app.get("/api/game/active", async (req, res) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);
    
    try {
      const activeGame = await storage.getActiveGameForUser(req.user!.id);
      res.json(activeGame);
    } catch (error) {
      console.error("Error getting active game:", error);
      res.status(500).json({ message: "Failed to get active game" });
    }
  });

  // Get game by ID
  app.get("/api/game/:id", async (req, res) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);
    
    try {
      const gameId = parseInt(req.params.id);
      const game = await storage.getGame(gameId);
      
      if (!game) {
        return res.status(404).json({ message: "Game not found" });
      }

      // Check if user is part of this game
      if (game.whitePlayerId !== req.user!.id && game.blackPlayerId !== req.user!.id) {
        return res.status(403).json({ message: "Not authorized to view this game" });
      }

      res.json(game);
    } catch (error) {
      console.error("Error getting game:", error);
      res.status(500).json({ message: "Failed to get game" });
    }
  });

  // Create new game (public matchmaking or private invite)
  app.post("/api/game/create", async (req, res) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);
    
    try {
      const { timeControl = "10+5", gameType = "public" } = req.body;
      const userId = req.user!.id;
      
      // Check if user already has an active game
      const activeGameResult = await storage.pool.query(
        `SELECT id FROM games 
         WHERE (white_player_id = $1 OR black_player_id = $1) 
         AND status IN ('active', 'waiting')`,
        [userId]
      );

      if (activeGameResult.rows.length > 0) {
        return res.status(400).json({ message: "You already have an active game" });
      }

      if (gameType === "private") {
        // Create private game with invite code
        const inviteCode = Math.random().toString(36).substring(2, 8).toUpperCase();
        const newGameResult = await storage.pool.query(
          'INSERT INTO games (white_player_id, time_control, status, game_type, invite_code) VALUES ($1, $2, $3, $4, $5) RETURNING id',
          [userId, timeControl, 'waiting', 'private', inviteCode]
        );
        
        const gameId = newGameResult.rows[0].id;
        const gameWithPlayers = await storage.getGame(gameId);
        res.json({ ...gameWithPlayers, inviteCode });
      } else {
        // Public matchmaking
        const waitingGameResult = await storage.pool.query(
          `SELECT id, white_player_id FROM games 
           WHERE status = 'waiting' 
           AND time_control = $1 
           AND white_player_id != $2
           AND game_type = 'public'
           LIMIT 1`,
          [timeControl, userId]
        );

        if (waitingGameResult.rows.length > 0) {
          // Join existing waiting game as black player
          const waitingGameId = waitingGameResult.rows[0].id;
          await storage.pool.query(
            'UPDATE games SET black_player_id = $1, status = $2 WHERE id = $3',
            [userId, 'active', waitingGameId]
          );

          const gameWithPlayers = await storage.getGame(waitingGameId);
          res.json(gameWithPlayers);
        } else {
          // Create new waiting game as white player
          const newGameResult = await storage.pool.query(
            'INSERT INTO games (white_player_id, time_control, status, game_type) VALUES ($1, $2, $3, $4) RETURNING id',
            [userId, timeControl, 'waiting', 'public']
          );
          
          const gameId = newGameResult.rows[0].id;
          const gameWithPlayers = await storage.getGame(gameId);
          res.json(gameWithPlayers);
        }
      }
    } catch (error) {
      console.error("Error creating game:", error);
      res.status(500).json({ message: "Failed to create game" });
    }
  });

  // Join game by invite code
  app.post("/api/game/join", async (req, res) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);
    
    try {
      const { inviteCode } = req.body;
      const userId = req.user!.id;

      if (!inviteCode) {
        return res.status(400).json({ message: "Invite code is required" });
      }

      // Check if user already has an active game
      const activeGameResult = await storage.pool.query(
        `SELECT id FROM games 
         WHERE (white_player_id = $1 OR black_player_id = $1) 
         AND status IN ('active', 'waiting')`,
        [userId]
      );

      if (activeGameResult.rows.length > 0) {
        return res.status(400).json({ message: "You already have an active game" });
      }

      // Find the private game with invite code
      const gameResult = await storage.pool.query(
        `SELECT id, white_player_id FROM games 
         WHERE invite_code = $1 
         AND status = 'waiting' 
         AND game_type = 'private'`,
        [inviteCode.toUpperCase()]
      );

      if (gameResult.rows.length === 0) {
        return res.status(404).json({ message: "Invalid invite code or game not available" });
      }

      const game = gameResult.rows[0];
      
      if (game.white_player_id === userId) {
        return res.status(400).json({ message: "You cannot join your own game" });
      }

      // Join the private game as black player
      await storage.pool.query(
        'UPDATE games SET black_player_id = $1, status = $2 WHERE id = $3',
        [userId, 'active', game.id]
      );

      const gameWithPlayers = await storage.getGame(game.id);
      res.json(gameWithPlayers);
    } catch (error) {
      console.error("Error joining game:", error);
      res.status(500).json({ message: "Failed to join game" });
    }
  });

  // Get user game history
  app.get("/api/games/history", async (req, res) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);
    
    try {
      const gameHistory = await storage.getUserGameHistory(req.user!.id);
      res.json(gameHistory);
    } catch (error) {
      console.error("Error getting game history:", error);
      res.status(500).json({ message: "Failed to get game history" });
    }
  });

  const httpServer = createServer(app);
  setupWebSocket(httpServer);

  return httpServer;
}
