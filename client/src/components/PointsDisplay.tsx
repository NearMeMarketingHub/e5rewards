import { Card } from "@/components/ui/card";

interface PointsDisplayProps {
  points: number;
}

export default function PointsDisplay({ points }: PointsDisplayProps) {
  return (
    <Card className="p-6">
      <div className="text-center space-y-2">
        <p className="text-sm text-muted-foreground">Total Yards</p>
        <p className="text-5xl font-semibold tabular-nums" data-testid="text-total-points">
          {points.toLocaleString()}
        </p>
        <p className="text-xs text-muted-foreground">1 Yard = 1 Cubic Yard</p>
      </div>
    </Card>
  );
}
