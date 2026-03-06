'use client';

import { cn } from '@/lib/utils';
import { TilePriority } from '@/types';

interface ScoreCardProps {
  title: string;
  value: number | string;
  unit?: string;
  status?: 'critical' | 'warning' | 'normal';
  priority?: TilePriority;
  onClick?: () => void;
  className?: string;
}

export function ScoreCard({
  title,
  value,
  unit = '개',
  status = 'normal',
  onClick,
  className,
}: ScoreCardProps) {
  const statusColors = {
    critical: 'text-red-600',
    warning: 'text-amber-600',
    normal: 'text-gray-700',
  };

  const statusDots = {
    critical: 'bg-red-500',
    warning: 'bg-amber-500',
    normal: 'bg-gray-400',
  };

  return (
    <div
      className={cn(
        'bg-white rounded-xl border border-gray-100 p-5',
        onClick && 'cursor-pointer hover:shadow-sm transition-shadow',
        className
      )}
      onClick={onClick}
    >
      <div className="flex items-center gap-2 mb-3">
        <div className={cn('w-2 h-2 rounded-full', statusDots[status])} />
        <span className="text-sm font-medium text-gray-500">{title}</span>
      </div>
      <div className="flex items-baseline gap-2">
        <span className={cn('text-4xl font-bold tracking-tight', statusColors[status])}>
          {typeof value === 'number' ? value.toLocaleString() : value}
        </span>
        <span className="text-lg text-gray-400">{unit}</span>
      </div>
    </div>
  );
}
