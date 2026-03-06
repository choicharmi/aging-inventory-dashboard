'use client';

import { cn } from '@/lib/utils';

interface KeyMetric {
  id: string;
  label: string;
  value: number;
  status: 'critical' | 'warning' | 'normal';
}

interface KeyMetricsBarProps {
  metrics: KeyMetric[];
  selectedId?: string | null;
  onSelect?: (id: string) => void;
}

export function KeyMetricsBar({ metrics, selectedId, onSelect }: KeyMetricsBarProps) {
  const statusColors = {
    critical: 'text-red-600',
    warning: 'text-amber-600',
    normal: 'text-gray-600',
  };

  const statusDots = {
    critical: 'bg-red-500',
    warning: 'bg-amber-500',
    normal: 'bg-gray-400',
  };

  return (
    <div className="grid grid-cols-4 gap-4">
      {metrics.map((metric) => (
        <div
          key={metric.id}
          className={cn(
            'metric-card cursor-pointer',
            selectedId === metric.id && 'ring-2 ring-gray-900 ring-offset-2'
          )}
          onClick={() => onSelect?.(metric.id)}
        >
          <div className="flex items-center gap-2 mb-2">
            <div className={cn('w-2 h-2 rounded-full', statusDots[metric.status])} />
            <span className="metric-label">{metric.label}</span>
          </div>
          <div className={cn('metric-value', statusColors[metric.status])}>
            {metric.value.toLocaleString()}
          </div>
        </div>
      ))}
    </div>
  );
}
