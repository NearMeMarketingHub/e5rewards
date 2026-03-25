import TierBadge from '../TierBadge';

export default function TierBadgeExample() {
  return (
    <div className="flex flex-wrap gap-2">
      <TierBadge level={1} />
      <TierBadge level={3} />
      <TierBadge level={6} />
    </div>
  );
}
