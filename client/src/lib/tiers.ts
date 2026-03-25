export const TIER_THRESHOLDS = [
  { level: 1, points: 6000, name: "Bronze" },
  { level: 2, points: 35000, name: "Silver" },
  { level: 3, points: 60000, name: "Platinum" },
  { level: 4, points: 95000, name: "Diamond" },
  { level: 5, points: 115000, name: "Elite" },
  { level: 6, points: 130000, name: "Champion" },
] as const;

export function getCurrentTier(points: number): typeof TIER_THRESHOLDS[number] | null {
  for (let i = TIER_THRESHOLDS.length - 1; i >= 0; i--) {
    if (points >= TIER_THRESHOLDS[i].points) {
      return TIER_THRESHOLDS[i];
    }
  }
  return null;
}

export function getNextTier(points: number): typeof TIER_THRESHOLDS[number] | null {
  for (const tier of TIER_THRESHOLDS) {
    if (points < tier.points) {
      return tier;
    }
  }
  return null;
}

export function getProgressToNextTier(points: number): number {
  const nextTier = getNextTier(points);
  if (!nextTier) return 100;
  
  const currentTier = getCurrentTier(points);
  const currentThreshold = currentTier?.points || 0;
  const nextThreshold = nextTier.points;
  
  const progress = ((points - currentThreshold) / (nextThreshold - currentThreshold)) * 100;
  return Math.min(100, Math.max(0, progress));
}

export function getTierName(tierLevel: number): string {
  const tier = TIER_THRESHOLDS.find(t => t.level === tierLevel);
  return tier?.name || "No Tier";
}
