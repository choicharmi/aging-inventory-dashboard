'use client';

import { cn } from '@/lib/utils';

interface MiniTileCardProps {
  id: string;
  name: string;
  value: number;
  status?: 'critical' | 'warning' | 'normal';
  isSelected?: boolean;
  onClick?: () => void;
}

export function MiniTileCard({ 
  id, 
  name, 
  value, 
  status = 'normal',
  isSelected,
  onClick 
}: MiniTileCardProps) {
  const statusColors = {
    critical: 'text-red-600',
    warning: 'text-amber-600',
    normal: 'text-gray-700',
  };

  return (
    <div
      className={cn(
        'tile-card',
        isSelected && 'selected'
      )}
      onClick={onClick}
    >
      <div className="text-xs text-gray-400 mb-1 truncate">{name}</div>
      <div className={cn('text-xl font-semibold', statusColors[status])}>
        {value > 0 ? value.toLocaleString() : '-'}
      </div>
    </div>
  );
}
