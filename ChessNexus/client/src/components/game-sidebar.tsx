import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { GameWithPlayers } from '@shared/schema';

interface GameSidebarProps {
  game: GameWithPlayers | null;
  gameState: any;
  onNewGame: () => void;
  onResign: () => void;
  onOfferDraw: () => void;
  drawOffered: boolean;
  onAcceptDraw: () => void;
  onDeclineDraw: () => void;
}

export function GameSidebar({
  game,
  gameState,
  onNewGame,
  onResign,
  onOfferDraw,
  drawOffered,
  onAcceptDraw,
  onDeclineDraw
}: GameSidebarProps) {
  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const parseMoves = (moves: any[]): Array<{ white?: string; black?: string; number: number }> => {
    const parsedMoves: Array<{ white?: string; black?: string; number: number }> = [];
    
    for (let i = 0; i < moves.length; i += 2) {
      const moveNumber = Math.floor(i / 2) + 1;
      parsedMoves.push({
        number: moveNumber,
        white: moves[i]?.san,
        black: moves[i + 1]?.san
      });
    }
    
    return parsedMoves;
  };

  return (
    <div className="space-y-6">
      {/* Move History */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Move History</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="max-h-64 overflow-y-auto">
            {gameState?.moves && gameState.moves.length > 0 ? (
              <div className="space-y-1">
                {parseMoves(gameState.moves).map((move) => (
                  <div key={move.number} className="grid grid-cols-3 gap-2 text-sm font-mono">
                    <div className="text-gray-500 text-center">{move.number}.</div>
                    <div className="text-gray-900">{move.white || ''}</div>
                    <div className="text-gray-900">{move.black || '...'}</div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-sm text-gray-500 text-center py-4">
                No moves yet
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Game Info */}
      {game && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Game Info</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-600">Time Control:</span>
                <span className="font-medium">{game.timeControl}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">Game Type:</span>
                <Badge variant="secondary">
                  {game.timeControl.includes('10+') ? 'Rapid' : 'Blitz'}
                </Badge>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">Move Count:</span>
                <span className="font-medium">{gameState?.moves?.length || 0}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">Status:</span>
                <Badge variant={game.status === 'active' ? 'default' : 'secondary'}>
                  {game.status}
                </Badge>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Game Controls */}
      {game && game.status === 'active' && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Game Controls</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {drawOffered && (
                <div className="p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
                  <p className="text-sm text-yellow-800 mb-2">Draw offered!</p>
                  <div className="flex space-x-2">
                    <Button size="sm" onClick={onAcceptDraw} variant="outline">
                      Accept
                    </Button>
                    <Button size="sm" onClick={onDeclineDraw} variant="outline">
                      Decline
                    </Button>
                  </div>
                </div>
              )}
              
              <Button 
                onClick={onOfferDraw} 
                variant="outline" 
                className="w-full"
                disabled={drawOffered}
              >
                Offer Draw
              </Button>
              
              <Button 
                onClick={onResign} 
                variant="destructive" 
                className="w-full"
              >
                Resign
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Quick Actions */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Quick Actions</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            <Button onClick={onNewGame} className="w-full">
              New Game
            </Button>
            <Button variant="outline" className="w-full" disabled>
              Analysis
            </Button>
            <Button variant="outline" className="w-full" disabled>
              Game History
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
