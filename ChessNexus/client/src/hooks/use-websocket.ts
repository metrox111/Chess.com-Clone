import { useEffect, useRef, useState, useCallback } from 'react';
import { GameWithPlayers } from '@shared/schema';

interface GameState {
  fen: string;
  turn: 'white' | 'black';
  moves: any[];
  pgn: string;
  whiteTimeLeft: number;
  blackTimeLeft: number;
  lastMove: any;
}

export function useWebSocket(userId: number | null) {
  const [connected, setConnected] = useState(false);
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [currentGame, setCurrentGame] = useState<GameWithPlayers | null>(null);
  const [gameEnded, setGameEnded] = useState<{ result: string; pgn: string } | null>(null);
  const [drawOffered, setDrawOffered] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ws = useRef<WebSocket | null>(null);

  const connect = useCallback(() => {
    if (!userId) return;

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    
    ws.current = new WebSocket(wsUrl);

    ws.current.onopen = () => {
      setConnected(true);
      setError(null);
      
      // Authenticate with user ID
      ws.current?.send(JSON.stringify({
        type: 'authenticate',
        userId
      }));
    };

    ws.current.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        
        switch (data.type) {
          case 'authenticated':
            if (data.game) {
              setCurrentGame(data.game);
            }
            break;

          case 'game_state':
            setGameState(data);
            break;

          case 'game_end':
            setGameEnded({ result: data.result, pgn: data.pgn });
            setGameState(null);
            setCurrentGame(null);
            break;

          case 'draw_offered':
            setDrawOffered(true);
            break;

          case 'invalid_move':
            setError(data.message);
            break;

          case 'error':
            setError(data.message);
            break;
        }
      } catch (error) {
        console.error('WebSocket message parse error:', error);
      }
    };

    ws.current.onclose = () => {
      setConnected(false);
      
      // Attempt to reconnect after 3 seconds
      setTimeout(() => {
        if (userId) {
          connect();
        }
      }, 3000);
    };

    ws.current.onerror = (error) => {
      console.error('WebSocket error:', error);
      setError('Connection error');
    };
  }, [userId]);

  useEffect(() => {
    if (userId) {
      connect();
    }

    return () => {
      if (ws.current) {
        ws.current.close();
      }
    };
  }, [userId, connect]);

  const joinGame = useCallback((gameId: number) => {
    if (ws.current && connected) {
      ws.current.send(JSON.stringify({
        type: 'join_game',
        gameId
      }));
    }
  }, [connected]);

  const makeMove = useCallback((move: any, timeLeft: number) => {
    if (ws.current && connected) {
      ws.current.send(JSON.stringify({
        type: 'make_move',
        move,
        timeLeft
      }));
      setError(null);
    }
  }, [connected]);

  const resign = useCallback(() => {
    if (ws.current && connected) {
      ws.current.send(JSON.stringify({
        type: 'resign'
      }));
    }
  }, [connected]);

  const offerDraw = useCallback(() => {
    if (ws.current && connected) {
      ws.current.send(JSON.stringify({
        type: 'offer_draw'
      }));
    }
  }, [connected]);

  const acceptDraw = useCallback(() => {
    if (ws.current && connected) {
      ws.current.send(JSON.stringify({
        type: 'accept_draw'
      }));
      setDrawOffered(false);
    }
  }, [connected]);

  const declineDraw = useCallback(() => {
    setDrawOffered(false);
  }, []);

  return {
    connected,
    gameState,
    currentGame,
    gameEnded,
    drawOffered,
    error,
    joinGame,
    makeMove,
    resign,
    offerDraw,
    acceptDraw,
    declineDraw,
    setError,
    setGameEnded
  };
}
