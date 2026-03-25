import { Badge } from "@/components/ui/badge";
import { TIER_THRESHOLDS } from "@/lib/tiers";

interface TierBadgeProps {
  level: number;
  className?: string;
}

export default function TierBadge({ level, className }: TierBadgeProps) {
  const tier = TIER_THRESHOLDS.find((t) => t.level === level);
  
  if (!tier) return null;
  
  return (
    <Badge variant="secondary" className={className} data-testid={`badge-tier-${level}`}>
      Level {tier.level}: {tier.name}
    </Badge>
  );
}
