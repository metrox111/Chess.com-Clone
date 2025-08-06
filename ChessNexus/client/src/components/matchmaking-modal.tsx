import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Loader2 } from 'lucide-react';

interface MatchmakingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCancel: () => void;
  timeControl?: string;
  ratingRange?: string;
}

export function MatchmakingModal({
  isOpen,
  onClose,
  onCancel,
  timeControl = '10+5',
  ratingRange = '1400-1600'
}: MatchmakingModalProps) {
  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-center">
            <div className="flex flex-col items-center space-y-2">
              <div className="text-4xl">♟️</div>
              <span>Finding Opponent</span>
            </div>
          </DialogTitle>
        </DialogHeader>
        
        <div className="text-center space-y-4">
          <p className="text-gray-600">
            Searching for a player with similar rating...
          </p>
          
          <div className="flex justify-center">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
          
          <div className="text-sm text-gray-600 space-y-1">
            <div>Time Control: <span className="font-medium">{timeControl}</span></div>
            <div>Rating Range: <span className="font-medium">{ratingRange}</span></div>
          </div>
          
          <Button onClick={onCancel} variant="outline" className="w-full">
            Cancel Search
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
