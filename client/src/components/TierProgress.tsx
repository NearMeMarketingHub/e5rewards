import { Progress } from "@/components/ui/progress";
import { getCurrentTier, getNextTier, getProgressToNextTier } from "@/lib/tiers";
import TierBadge from "./TierBadge";

interface TierProgressProps {
  points: number;
}

export default function TierProgress({ points }: TierProgressProps) {
  const currentTier = getCurrentTier(points);
  const nextTier = getNextTier(points);
  const progress = getProgressToNextTier(points);
  
  const pointsToNext = nextTier ? nextTier.points - points : 0;
  
  return (
    <div className="space-y-4" data-testid="tier-progress">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">Current Tier</p>
          {currentTier ? (
            <TierBadge level={currentTier.level} className="mt-1" />
          ) : (
            <p className="text-sm font-medium mt-1">No tier yet</p>
          )}
        </div>
        {nextTier && (
          <div className="text-right">
            <p className="text-sm text-muted-foreground">Next Tier</p>
            <TierBadge level={nextTier.level} className="mt-1" />
          </div>
        )}
      </div>
      
      {nextTier ? (
        <>
          <Progress value={progress} className="h-3" data-testid="progress-tier" />
          <p className="text-sm text-muted-foreground text-center">
            {pointsToNext.toLocaleString()} Yards to {nextTier.name}
          </p>
        </>
      ) : (
        <p className="text-sm font-medium text-center text-primary">
          Maximum tier achieved!
        </p>
      )}
    </div>
  );
}
