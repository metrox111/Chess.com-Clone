import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { useWebSocket } from '@/hooks/use-websocket';
import { ChessBoard } from '@/components/chess-board';
import { GameSidebar } from '@/components/game-sidebar';
import { MatchmakingModal } from '@/components/matchmaking-modal';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { apiRequest } from '@/lib/queryClient';
import { GameWithPlayers } from '@shared/schema';

export default function HomePage() {
  const { user, logoutMutation } = useAuth();
  const { 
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
  } = useWebSocket(user?.id || null);
  
  const [showMatchmaking, setShowMatchmaking] = useState(false);
  const [showJoinGame, setShowJoinGame] = useState(false);
  const [isCreatingGame, setIsCreatingGame] = useState(false);
  const [inviteCode, setInviteCode] = useState('');
  const [gameInviteCode, setGameInviteCode] = useState('');
  const { toast } = useToast();

  useEffect(() => {
    if (error) {
      toast({
        title: "Game Error",
        description: error,
        variant: "destructive"
      });
      setError(null);
    }
  }, [error, toast, setError]);

  useEffect(() => {
    if (gameEnded) {
      let title = "Game Over";
      let description = "";
      
      switch (gameEnded.result) {
        case 'white_wins':
          description = "White wins!";
          break;
        case 'black_wins':
          description = "Black wins!";
          break;
        case 'draw':
          description = "Game drawn!";
          break;
        default:
          description = "Game ended";
      }
      
      toast({
        title,
        description
      });
      
      setGameEnded(null);
    }
  }, [gameEnded, toast, setGameEnded]);

  const handleNewGame = async (gameType: 'public' | 'private' = 'public') => {
    if (isCreatingGame) return;
    
    setIsCreatingGame(true);
    setShowMatchmaking(true);
    
    try {
      const response = await apiRequest('POST', '/api/game/create', {
        timeControl: '10+5',
        gameType
      });
      
      const game: any = await response.json();
      
      if (gameType === 'private' && game.inviteCode) {
        setGameInviteCode(game.inviteCode);
        toast({
          title: "Private Game Created",
          description: `Share invite code: ${game.inviteCode}`
        });
      }
      
      if (game.status === 'waiting') {
        // Still waiting for opponent
        joinGame(game.id);
      } else {
        // Game started immediately
        setShowMatchmaking(false);
        joinGame(game.id);
      }
    } catch (error) {
      toast({
        title: "Failed to create game",
        description: "Please try again",
        variant: "destructive"
      });
      setShowMatchmaking(false);
    } finally {
      setIsCreatingGame(false);
    }
  };

  const handleJoinByCode = async () => {
    if (!inviteCode.trim()) {
      toast({
        title: "Error",
        description: "Please enter an invite code",
        variant: "destructive"
      });
      return;
    }

    try {
      const response = await apiRequest('POST', '/api/game/join', {
        inviteCode: inviteCode.trim()
      });
      
      const game: GameWithPlayers = await response.json();
      setShowJoinGame(false);
      setInviteCode('');
      joinGame(game.id);
      
      toast({
        title: "Joined Game",
        description: "Successfully joined the private game"
      });
    } catch (error) {
      toast({
        title: "Failed to join game",
        description: "Invalid invite code or game not available",
        variant: "destructive"
      });
    }
  };

  const handleCancelMatchmaking = () => {
    setShowMatchmaking(false);
    // TODO: Cancel game creation on server
  };

  const formatTime = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const isPlayerWhite = currentGame && user && currentGame.whitePlayerId === user.id;
  const isPlayerTurn = gameState && (
    (gameState.turn === 'white' && isPlayerWhite) ||
    (gameState.turn === 'black' && !isPlayerWhite)
  );

  const opponent = currentGame && user ? (
    isPlayerWhite ? currentGame.blackPlayer : currentGame.whitePlayer
  ) : null;

  if (!user) {
    return <div>Loading...</div>;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center">
              <span className="text-2xl mr-3">♟️</span>
              <h1 className="text-xl font-bold text-gray-900">ChessApp</h1>
            </div>
            <div className="flex items-center space-x-4">
              <div className="flex items-center space-x-2 bg-gray-100 px-3 py-1 rounded-full">
                <span className="text-secondary text-sm">🏆</span>
                <span className="text-sm font-medium">{user.elo}</span>
                <span className="text-xs text-gray-600">ELO</span>
              </div>
              <div className="flex items-center space-x-2">
                <Avatar className="w-8 h-8">
                  <AvatarFallback>{user.username[0].toUpperCase()}</AvatarFallback>
                </Avatar>
                <span className="text-sm font-medium">{user.username}</span>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => logoutMutation.mutate()}
                disabled={logoutMutation.isPending}
              >
                Sign Out
              </Button>
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {!connected && (
          <Card className="mb-6">
            <CardContent className="p-4">
              <div className="flex items-center space-x-2">
                <div className="w-2 h-2 bg-red-500 rounded-full"></div>
                <span className="text-sm text-red-600">Connecting to game server...</span>
              </div>
            </CardContent>
          </Card>
        )}

        {currentGame && gameState ? (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Game Board */}
            <div className="lg:col-span-2">
              <Card>
                <CardContent className="p-6">
                  <div className="flex justify-between items-center mb-4">
                    <h2 className="text-lg font-semibold text-gray-900">Current Game</h2>
                    <div className="flex items-center space-x-2">
                      <div className="flex items-center space-x-1">
                        <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                        <span className="text-sm text-green-600 font-medium">Live Game</span>
                      </div>
                      <Badge variant="secondary">{currentGame.timeControl}</Badge>
                    </div>
                  </div>

                  {/* Opponent Info (Top) */}
                  {opponent && (
                    <div className="flex items-center justify-between mb-4 p-3 bg-gray-50 rounded-lg">
                      <div className="flex items-center space-x-3">
                        <Avatar className="w-10 h-10">
                          <AvatarFallback>{opponent.username[0].toUpperCase()}</AvatarFallback>
                        </Avatar>
                        <div>
                          <div className="font-medium text-gray-900">{opponent.username}</div>
                          <div className="text-sm text-gray-600">ELO: {opponent.elo}</div>
                        </div>
                      </div>
                      <div className="flex items-center space-x-2">
                        <span className="text-2xl">{isPlayerWhite ? '♟️' : '♙'}</span>
                        <div className="bg-white px-3 py-1 rounded font-mono text-lg">
                          {formatTime(isPlayerWhite ? gameState.blackTimeLeft : gameState.whiteTimeLeft)}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Chess Board */}
                  <div className="flex justify-center mb-4">
                    <ChessBoard
                      fen={gameState.fen}
                      orientation={isPlayerWhite ? 'white' : 'black'}
                      onMove={makeMove}
                      isPlayerTurn={isPlayerTurn || false}
                      lastMove={gameState.lastMove}
                      disabled={currentGame.status !== 'active'}
                    />
                  </div>

                  {/* Player Info (Bottom) */}
                  <div className="flex items-center justify-between p-3 bg-blue-50 rounded-lg border-2 border-primary">
                    <div className="flex items-center space-x-3">
                      <Avatar className="w-10 h-10 border-2 border-primary">
                        <AvatarFallback>{user.username[0].toUpperCase()}</AvatarFallback>
                      </Avatar>
                      <div>
                        <div className="font-medium text-gray-900">{user.username}</div>
                        <div className="text-sm text-gray-600">ELO: {user.elo}</div>
                      </div>
                    </div>
                    <div className="flex items-center space-x-2">
                      <span className="text-2xl">{isPlayerWhite ? '♙' : '♟️'}</span>
                      <div className="bg-white px-3 py-1 rounded font-mono text-lg">
                        {formatTime(isPlayerWhite ? gameState.whiteTimeLeft : gameState.blackTimeLeft)}
                      </div>
                    </div>
                  </div>

                  {/* Turn Indicator */}
                  <div className="flex justify-center mt-4">
                    <div className="text-sm text-gray-600">
                      {gameState.turn === 'white' ? 'White' : 'Black'} to move
                      {isPlayerTurn && <span className="ml-2 text-primary font-medium">(Your turn)</span>}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Sidebar */}
            <GameSidebar
              game={currentGame}
              gameState={gameState}
              onNewGame={handleNewGame}
              onResign={resign}
              onOfferDraw={offerDraw}
              drawOffered={drawOffered}
              onAcceptDraw={acceptDraw}
              onDeclineDraw={declineDraw}
            />
          </div>
        ) : (
          /* No active game */
          <div className="flex items-center justify-center min-h-[500px]">
            <Card className="max-w-md w-full">
              <CardContent className="p-8 text-center">
                <div className="text-6xl mb-4">♟️</div>
                <h2 className="text-2xl font-bold text-gray-900 mb-2">Welcome to ChessApp</h2>
                <p className="text-gray-600 mb-6">Start a new game to begin playing chess online!</p>
                
                <div className="space-y-3">
                  <Button 
                    onClick={() => handleNewGame('public')} 
                    size="lg" 
                    className="w-full"
                    disabled={isCreatingGame}
                  >
                    {isCreatingGame ? 'Creating Game...' : 'Quick Match'}
                  </Button>
                  
                  <Button 
                    onClick={() => handleNewGame('private')} 
                    size="lg" 
                    variant="outline"
                    className="w-full"
                    disabled={isCreatingGame}
                  >
                    Create Private Game
                  </Button>
                  
                  <Button 
                    onClick={() => setShowJoinGame(true)} 
                    size="lg" 
                    variant="secondary"
                    className="w-full"
                  >
                    Join with Code
                  </Button>
                </div>
                
                {gameInviteCode && (
                  <div className="mt-6 p-4 bg-blue-50 rounded-lg">
                    <p className="text-sm text-blue-900 mb-2">Share this code with your opponent:</p>
                    <div className="font-mono text-lg font-bold text-blue-700 bg-white p-2 rounded border">
                      {gameInviteCode}
                    </div>
                    <Button 
                      onClick={() => {
                        navigator.clipboard.writeText(gameInviteCode);
                        toast({ title: "Copied to clipboard!" });
                      }}
                      size="sm"
                      variant="outline"
                      className="mt-2"
                    >
                      Copy Code
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </div>

      <MatchmakingModal
        isOpen={showMatchmaking}
        onClose={() => setShowMatchmaking(false)}
        onCancel={handleCancelMatchmaking}
        timeControl="10+5"
        ratingRange="1400-1600"
      />

      <Dialog open={showJoinGame} onOpenChange={setShowJoinGame}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Join Private Game</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium">Enter Invite Code</label>
              <Input
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                placeholder="Enter 6-character code"
                maxLength={6}
                className="mt-1"
              />
            </div>
            <div className="flex space-x-2">
              <Button onClick={handleJoinByCode} className="flex-1">
                Join Game
              </Button>
              <Button 
                variant="outline" 
                onClick={() => {
                  setShowJoinGame(false);
                  setInviteCode('');
                }}
                className="flex-1"
              >
                Cancel
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
