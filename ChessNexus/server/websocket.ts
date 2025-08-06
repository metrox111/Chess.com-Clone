import { WebSocketServer, WebSocket } from "ws";
import { Server } from "http";
import { storage } from "./storage";
import { ChessEngine } from "./chess-engine";

interface GameRoom {
  gameId: number;
  whitePlayer: WebSocket | null;
  blackPlayer: WebSocket | null;
  engine: ChessEngine;
  whiteUserId: number;
  blackUserId: number;
  lastMoveTime: number;
  whiteTimeLeft: number;
  blackTimeLeft: number;
  timeControl: { base: number; increment: number };
}

export function setupWebSocket(server: Server) {
  const wss = new WebSocketServer({ server, path: '/ws' });
  const gameRooms = new Map<number, GameRoom>();
  const userSockets = new Map<number, WebSocket>();

  function broadcastGameState(room: GameRoom) {
    const gameState = {
      type: 'game_state',
      fen: room.engine.getFen(),
      turn: room.engine.turn() === 'w' ? 'white' : 'black',
      moves: room.engine.getMoveHistory(),
      pgn: room.engine.getPgn(),
      whiteTimeLeft: room.whiteTimeLeft,
      blackTimeLeft: room.blackTimeLeft,
      lastMove: room.engine.getLastMove()
    };

    if (room.whitePlayer && room.whitePlayer.readyState === WebSocket.OPEN) {
      room.whitePlayer.send(JSON.stringify(gameState));
    }
    if (room.blackPlayer && room.blackPlayer.readyState === WebSocket.OPEN) {
      room.blackPlayer.send(JSON.stringify(gameState));
    }
  }

  function broadcastGameEnd(room: GameRoom, result: string) {
    const gameEnd = {
      type: 'game_end',
      result,
      pgn: room.engine.getPgn()
    };

    if (room.whitePlayer && room.whitePlayer.readyState === WebSocket.OPEN) {
      room.whitePlayer.send(JSON.stringify(gameEnd));
    }
    if (room.blackPlayer && room.blackPlayer.readyState === WebSocket.OPEN) {
      room.blackPlayer.send(JSON.stringify(gameEnd));
    }
  }

  async function updateEloRatings(gameId: number, result: string) {
    try {
      const game = await storage.getGame(gameId);
      if (!game) return;

      const whiteElo = game.whitePlayer.elo;
      const blackElo = game.blackPlayer.elo;

      let whiteScore = 0.5; // draw
      let blackScore = 0.5; // draw

      if (result === 'white_wins') {
        whiteScore = 1;
        blackScore = 0;
      } else if (result === 'black_wins') {
        whiteScore = 0;
        blackScore = 1;
      }

      // Calculate new Elo ratings
      const kFactor = 32;
      const whiteExpected = 1 / (1 + Math.pow(10, (blackElo - whiteElo) / 400));
      const blackExpected = 1 / (1 + Math.pow(10, (whiteElo - blackElo) / 400));

      const newWhiteElo = Math.round(whiteElo + kFactor * (whiteScore - whiteExpected));
      const newBlackElo = Math.round(blackElo + kFactor * (blackScore - blackExpected));

      await storage.updateUserElo(game.whitePlayerId, newWhiteElo);
      await storage.updateUserElo(game.blackPlayerId, newBlackElo);
    } catch (error) {
      console.error('Error updating Elo ratings:', error);
    }
  }

  wss.on('connection', (ws: WebSocket) => {
    let userId: number | null = null;
    let currentGameId: number | null = null;

    ws.on('message', async (message: string) => {
      try {
        const data = JSON.parse(message);
        
        switch (data.type) {
          case 'authenticate':
            if (data.userId && typeof data.userId === 'number') {
              userId = data.userId;
              userSockets.set(userId, ws);
              
              // Send current game state if user has active game
              const activeGame = await storage.getActiveGameForUser(userId);
              if (activeGame) {
                currentGameId = activeGame.id;
                await joinGameRoom(activeGame.id, userId, ws);
              }
              
              ws.send(JSON.stringify({
                type: 'authenticated',
                game: activeGame
              }));
            }
            break;

          case 'join_game':
            if (userId && data.gameId) {
              currentGameId = data.gameId;
              await joinGameRoom(data.gameId, userId, ws);
            }
            break;

          case 'make_move':
            if (userId && currentGameId && data.move) {
              await handleMove(currentGameId, userId, data.move, data.timeLeft || 0);
            }
            break;

          case 'resign':
            if (userId && currentGameId) {
              await handleResign(currentGameId, userId);
            }
            break;

          case 'offer_draw':
            if (userId && currentGameId) {
              await handleDrawOffer(currentGameId, userId);
            }
            break;

          case 'accept_draw':
            if (currentGameId) {
              await handleDrawAccept(currentGameId);
            }
            break;
        }
      } catch (error) {
        console.error('WebSocket message error:', error);
        ws.send(JSON.stringify({
          type: 'error',
          message: 'Invalid message format'
        }));
      }
    });

    ws.on('close', () => {
      if (userId) {
        userSockets.delete(userId);
        
        // Handle disconnect from game room
        if (currentGameId && gameRooms.has(currentGameId)) {
          const room = gameRooms.get(currentGameId)!;
          if (room.whiteUserId === userId) {
            room.whitePlayer = null;
          } else if (room.blackUserId === userId) {
            room.blackPlayer = null;
          }
        }
      }
    });

    async function joinGameRoom(gameId: number, userId: number, socket: WebSocket) {
      try {
        const game = await storage.getGame(gameId);
        if (!game) return;

        let room = gameRooms.get(gameId);
        
        if (!room) {
          const [base, increment] = game.timeControl.split('+').map(Number);
          room = {
            gameId,
            whitePlayer: null,
            blackPlayer: null,
            engine: new ChessEngine(game.boardState),
            whiteUserId: game.whitePlayerId,
            blackUserId: game.blackPlayerId,
            lastMoveTime: Date.now(),
            whiteTimeLeft: game.whiteTimeLeft,
            blackTimeLeft: game.blackTimeLeft,
            timeControl: { base: base * 60, increment }
          };
          gameRooms.set(gameId, room);
        }

        if (userId === room.whiteUserId) {
          room.whitePlayer = socket;
        } else if (userId === room.blackUserId) {
          room.blackPlayer = socket;
        }

        // Send game state to both players
        broadcastGameState(room);
      } catch (error) {
        console.error('Error joining game room:', error);
      }
    }

    async function handleMove(gameId: number, userId: number, move: any, timeLeft: number) {
      try {
        const room = gameRooms.get(gameId);
        if (!room) return;

        const game = await storage.getGame(gameId);
        if (!game) return;

        // Validate it's the player's turn
        const isWhiteTurn = game.currentTurn === 'white';
        const isPlayerTurn = (isWhiteTurn && userId === room.whiteUserId) || 
                            (!isWhiteTurn && userId === room.blackUserId);
        
        if (!isPlayerTurn) {
          return;
        }

        // Validate move with chess engine
        const moveResult = room.engine.makeMove(move);
        if (!moveResult.valid) {
          ws.send(JSON.stringify({
            type: 'invalid_move',
            message: moveResult.error || 'Invalid move'
          }));
          return;
        }

        // Update time
        const now = Date.now();
        const elapsed = Math.floor((now - room.lastMoveTime) / 1000);
        
        if (isWhiteTurn) {
          room.whiteTimeLeft = Math.max(0, room.whiteTimeLeft - elapsed + room.timeControl.increment);
        } else {
          room.blackTimeLeft = Math.max(0, room.blackTimeLeft - elapsed + room.timeControl.increment);
        }
        
        room.lastMoveTime = now;

        // Save move to database
        await storage.addMove({
          gameId,
          moveNumber: Math.ceil(room.engine.getMoveHistory().length / 2),
          color: isWhiteTurn ? 'white' : 'black',
          san: moveResult.san || '',
          from: move.from,
          to: move.to,
          piece: move.piece,
          captured: moveResult.captured,
          promotion: move.promotion,
          timeLeft: isWhiteTurn ? room.whiteTimeLeft : room.blackTimeLeft
        });

        // Update game state
        await storage.updateGameState(
          gameId,
          room.engine.getFen(),
          room.engine.turn() === 'w' ? 'white' : 'black',
          room.engine.getPgn()
        );

        await storage.updateGameTime(gameId, room.whiteTimeLeft, room.blackTimeLeft);

        // Check for game end
        if (room.engine.isGameOver()) {
          let result = 'draw';
          if (room.engine.isCheckmate()) {
            result = room.engine.turn() === 'w' ? 'black_wins' : 'white_wins';
          }
          
          await storage.endGame(gameId, result);
          await updateEloRatings(gameId, result);
          
          broadcastGameEnd(room, result);
          gameRooms.delete(gameId);
        } else if (room.whiteTimeLeft <= 0 || room.blackTimeLeft <= 0) {
          const result = room.whiteTimeLeft <= 0 ? 'black_wins' : 'white_wins';
          await storage.endGame(gameId, result);
          await updateEloRatings(gameId, result);
          
          broadcastGameEnd(room, result);
          gameRooms.delete(gameId);
        } else {
          broadcastGameState(room);
        }
      } catch (error) {
        console.error('Error handling move:', error);
      }
    }

    async function handleResign(gameId: number, userId: number) {
      try {
        const room = gameRooms.get(gameId);
        if (!room) return;

        const result = userId === room.whiteUserId ? 'black_wins' : 'white_wins';
        await storage.endGame(gameId, result);
        await updateEloRatings(gameId, result);
        
        broadcastGameEnd(room, result);
        gameRooms.delete(gameId);
      } catch (error) {
        console.error('Error handling resign:', error);
      }
    }

    async function handleDrawOffer(gameId: number, userId: number) {
      try {
        const room = gameRooms.get(gameId);
        if (!room) return;

        const opponent = userId === room.whiteUserId ? room.blackPlayer : room.whitePlayer;
        if (opponent && opponent.readyState === WebSocket.OPEN) {
          opponent.send(JSON.stringify({
            type: 'draw_offered'
          }));
        }
      } catch (error) {
        console.error('Error handling draw offer:', error);
      }
    }

    async function handleDrawAccept(gameId: number) {
      try {
        const room = gameRooms.get(gameId);
        if (!room) return;

        await storage.endGame(gameId, 'draw');
        await updateEloRatings(gameId, 'draw');
        
        broadcastGameEnd(room, 'draw');
        gameRooms.delete(gameId);
      } catch (error) {
        console.error('Error handling draw accept:', error);
      }
    }
  });

  // Time management interval
  setInterval(() => {
    const now = Date.now();
    
    gameRooms.forEach((room, gameId) => {
      if (room.whitePlayer || room.blackPlayer) {
        const elapsed = Math.floor((now - room.lastMoveTime) / 1000);
        
        // Update current player's time
        if (room.engine.turn() === 'w') {
          room.whiteTimeLeft = Math.max(0, room.whiteTimeLeft - elapsed);
        } else {
          room.blackTimeLeft = Math.max(0, room.blackTimeLeft - elapsed);
        }
        
        room.lastMoveTime = now;

        // Check for time out
        if (room.whiteTimeLeft <= 0 || room.blackTimeLeft <= 0) {
          const result = room.whiteTimeLeft <= 0 ? 'black_wins' : 'white_wins';
          storage.endGame(gameId, result).catch(console.error);
          updateEloRatings(gameId, result).catch(console.error);
          broadcastGameEnd(room, result);
          gameRooms.delete(gameId);
        } else {
          broadcastGameState(room);
        }
      }
    });
  }, 1000);
}