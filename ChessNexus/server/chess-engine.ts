import { Chess } from 'chess.js';

export class ChessEngine {
  private chess: Chess;

  constructor(fen?: string) {
    this.chess = new Chess(fen);
  }

  makeMove(move: any): { valid: boolean; san?: string; captured?: string; error?: string } {
    try {
      const moveObj = this.chess.move(move);
      if (moveObj) {
        return {
          valid: true,
          san: moveObj.san,
          captured: moveObj.captured
        };
      }
      return {
        valid: false,
        error: 'Invalid move'
      };
    } catch (error) {
      return {
        valid: false,
        error: 'Invalid move format'
      };
    }
  }

  isGameOver(): boolean {
    return this.chess.isGameOver();
  }

  isCheckmate(): boolean {
    return this.chess.isCheckmate();
  }

  isStalemate(): boolean {
    return this.chess.isStalemate();
  }

  isDraw(): boolean {
    return this.chess.isDraw();
  }

  isCheck(): boolean {
    return this.chess.inCheck();
  }

  turn(): string {
    return this.chess.turn();
  }

  getFen(): string {
    return this.chess.fen();
  }

  getPgn(): string {
    return this.chess.pgn();
  }

  getMoveHistory(): any[] {
    return this.chess.history({ verbose: true });
  }

  getLastMove(): any {
    const history = this.chess.history({ verbose: true });
    return history.length > 0 ? history[history.length - 1] : null;
  }

  getPossibleMoves(square?: string): string[] {
    return this.chess.moves({ square, verbose: false });
  }

  getBoard(): any[][] {
    return this.chess.board();
  }

  reset(): void {
    this.chess.reset();
  }

  load(fen: string): boolean {
    return this.chess.load(fen);
  }
}
