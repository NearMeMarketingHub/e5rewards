import TierProgress from '../TierProgress';

export default function TierProgressExample() {
  return (
    <div className="max-w-md space-y-8">
      <TierProgress points={25000} />
      <TierProgress points={90000} />
      <TierProgress points={135000} />
    </div>
  );
}
