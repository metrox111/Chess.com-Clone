import { useState, useCallback, useEffect } from 'react';
import { Chess } from 'chess.js';

interface ChessBoardProps {
  fen: string;
  orientation: 'white' | 'black';
  onMove: (move: any) => void;
  isPlayerTurn: boolean;
  lastMove?: { from: string; to: string };
  disabled?: boolean;
}

interface PieceSymbols {
  [key: string]: string;
}

const PIECE_SYMBOLS: PieceSymbols = {
  'wK': '♔', 'wQ': '♕', 'wR': '♖', 'wB': '♗', 'wN': '♘', 'wP': '♙',
  'bK': '♚', 'bQ': '♛', 'bR': '♜', 'bB': '♝', 'bN': '♞', 'bP': '♟'
};

export function ChessBoard({ 
  fen, 
  orientation, 
  onMove, 
  isPlayerTurn, 
  lastMove,
  disabled = false 
}: ChessBoardProps) {
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [possibleMoves, setPossibleMoves] = useState<string[]>([]);
  const [chess] = useState(() => new Chess());

  useEffect(() => {
    chess.load(fen);
  }, [fen, chess]);

  const files = orientation === 'white' ? ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] : ['h', 'g', 'f', 'e', 'd', 'c', 'b', 'a'];
  const ranks = orientation === 'white' ? [8, 7, 6, 5, 4, 3, 2, 1] : [1, 2, 3, 4, 5, 6, 7, 8];

  const getSquareColor = (file: string, rank: number): string => {
    const fileIndex = 'abcdefgh'.indexOf(file);
    const isDark = (fileIndex + rank) % 2 === 0;
    return isDark ? 'bg-chess-dark' : 'bg-chess-light';
  };

  const isSquareHighlighted = (square: string): boolean => {
    if (lastMove && (lastMove.from === square || lastMove.to === square)) {
      return true;
    }
    return selectedSquare === square;
  };

  const isPossibleMove = (square: string): boolean => {
    return possibleMoves.includes(square);
  };

  const handleSquareClick = useCallback((square: string) => {
    if (disabled || !isPlayerTurn) return;

    const piece = chess.get(square as any);

    if (selectedSquare) {
      if (selectedSquare === square) {
        // Deselect the same square
        setSelectedSquare(null);
        setPossibleMoves([]);
      } else if (possibleMoves.includes(square)) {
        // Make the move
        const move = {
          from: selectedSquare,
          to: square,
          promotion: 'q' // Always promote to queen for simplicity
        };

        onMove(move);
        setSelectedSquare(null);
        setPossibleMoves([]);
      } else if (piece && piece.color === chess.turn()) {
        // Select a different piece of the same color
        setSelectedSquare(square);
        const moves = chess.moves({ square: square as any, verbose: false });
        setPossibleMoves(moves.map(move => {
          if (move.includes('=')) {
            return move.substring(0, 2); // Handle promotion notation
          }
          return move.length > 2 ? move.substring(move.length - 2) : move;
        }));
      } else {
        // Invalid selection
        setSelectedSquare(null);
        setPossibleMoves([]);
      }
    } else {
      // First selection
      if (piece && piece.color === chess.turn()) {
        setSelectedSquare(square);
        const moves = chess.moves({ square: square as any, verbose: false });
        setPossibleMoves(moves.map(move => {
          if (move.includes('=')) {
            return move.substring(0, 2);
          }
          return move.length > 2 ? move.substring(move.length - 2) : move;
        }));
      }
    }
  }, [selectedSquare, possibleMoves, chess, disabled, isPlayerTurn, onMove]);

  const renderSquare = (file: string, rank: number) => {
    const square = `${file}${rank}`;
    const piece = chess.get(square as any);
    const baseColor = getSquareColor(file, rank);
    const isHighlighted = isSquareHighlighted(square);
    const isPossible = isPossibleMove(square);
    
    let squareClass = `w-12 h-12 flex items-center justify-center text-2xl cursor-pointer transition-all duration-200 ${baseColor}`;
    
    if (isHighlighted) {
      squareClass += ' ring-2 ring-blue-500 ring-inset';
    }
    
    if (isPossible) {
      squareClass += ' ring-2 ring-green-400 ring-inset';
    }
    
    if (!disabled && isPlayerTurn) {
      squareClass += ' hover:bg-opacity-80';
    }

    const pieceSymbol = piece ? PIECE_SYMBOLS[`${piece.color}${piece.type.toUpperCase()}`] : '';

    return (
      <div
        key={square}
        className={squareClass}
        onClick={() => handleSquareClick(square)}
        data-square={square}
      >
        {pieceSymbol}
      </div>
    );
  };

  return (
    <div className="inline-block border-2 border-gray-800 rounded-lg overflow-hidden">
      <div className="grid grid-cols-8">
        {ranks.map(rank =>
          files.map(file => renderSquare(file, rank))
        )}
      </div>
    </div>
  );
}
