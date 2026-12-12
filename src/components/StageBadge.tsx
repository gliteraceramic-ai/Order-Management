import { OrderStage } from '../types/orders';

interface StageBadgeProps {
  stage: OrderStage;
  compact?: boolean;
}

export function StageBadge({ stage, compact = false }: StageBadgeProps) {
  let colorClasses = 'bg-light-surface-variant text-light-on-surface-variant';

  if (stage === 'Dispatched' || stage === 'In picking wave') {
    colorClasses = 'bg-success-container text-on-success-container';
  } else if (stage === 'Credit hold') {
    colorClasses = 'bg-light-error-container text-light-on-error-container';
  } else if (stage === 'Lot short-ship' || stage === 'In production') {
    colorClasses = 'bg-warning-container text-on-warning-container';
  } else if (stage === 'Pending approval' || stage === 'Order received' || stage === 'Order placed') {
    colorClasses = 'bg-light-surface-container text-light-on-surface-variant';
  }

  return (
    <span
      role="status"
      className={`inline-flex items-center px-2.5 ${
        compact ? 'py-0.5' : 'py-1'
      } rounded-full whitespace-nowrap shrink-0 ${colorClasses}`}
    >
      <span className="font-label text-label-md">{stage}</span>
    </span>
  );
}
