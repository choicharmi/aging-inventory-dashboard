'use client';

import { cn } from '@/lib/utils';

interface SalesProgressBarProps {
  productCode: string;
  productName: string;
  salesRate: number;
  progressRate: number;
  diff: number;
  status?: 'overheated' | 'slump' | 'normal';
}

export function SalesProgressBar({
  productCode,
  productName,
  salesRate,
  progressRate,
  diff,
  status = 'normal',
}: SalesProgressBarProps) {
  const maxRate = Math.max(salesRate, progressRate, 100) * 1.1;
  const salesWidth = (salesRate / maxRate) * 100;
  const progressPosition = (progressRate / maxRate) * 100;

  const getStatusColor = () => {
    switch (status) {
      case 'overheated':
        return 'bg-red-500';
      case 'slump':
        return 'bg-blue-500';
      default:
        return 'bg-green-500';
    }
  };

  const getDiffColor = () => {
    if (diff > 20) return 'text-red-600';
    if (diff < -20) return 'text-blue-600';
    return 'text-gray-600';
  };

  return (
    <div className="flex items-center gap-4 py-2">
      <div className="w-24 text-xs text-gray-600 truncate" title={productCode}>
        {productCode}
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-sm font-medium truncate mb-1" title={productName}>
          {productName}
        </div>
        <div className="relative h-6 bg-gray-100 rounded overflow-hidden">
          <div
            className={cn('h-full transition-all duration-300', getStatusColor())}
            style={{ width: `${Math.min(salesWidth, 100)}%` }}
          />
          <div
            className="absolute top-0 bottom-0 w-0.5 bg-gray-800 z-10"
            style={{ left: `${progressPosition}%` }}
          />
          <div
            className="absolute top-0 text-xs text-gray-600 transform -translate-x-1/2"
            style={{ left: `${progressPosition}%`, top: '-16px' }}
          >
            {progressRate.toFixed(0)}%
          </div>
        </div>
      </div>
      <div className="w-16 text-right">
        <span className="text-sm font-semibold">{salesRate.toFixed(1)}%</span>
      </div>
      <div className={cn('w-20 text-right text-sm font-medium', getDiffColor())}>
        {diff > 0 ? '+' : ''}{diff.toFixed(1)}%p
      </div>
    </div>
  );
}

interface SalesProgressListProps {
  items: Array<{
    productCode: string;
    productName: string;
    salesRate: number;
    diff: number;
    status?: 'overheated' | 'slump' | 'normal';
  }>;
  progressRate: number;
  title?: string;
}

export function SalesProgressList({ items, progressRate, title }: SalesProgressListProps) {
  return (
    <div className="space-y-1">
      {title && (
        <div className="flex items-center justify-between text-xs text-gray-500 px-2 mb-2">
          <span>{title}</span>
          <span>기준선: {progressRate.toFixed(1)}%</span>
        </div>
      )}
      <div className="flex items-center gap-4 py-1 px-2 text-xs text-gray-500 border-b">
        <div className="w-24">품목코드</div>
        <div className="flex-1">품목명 / 판매율</div>
        <div className="w-16 text-right">판매율</div>
        <div className="w-20 text-right">차이</div>
      </div>
      {items.map((item) => (
        <SalesProgressBar
          key={item.productCode}
          productCode={item.productCode}
          productName={item.productName}
          salesRate={item.salesRate}
          progressRate={progressRate}
          diff={item.diff}
          status={item.status}
        />
      ))}
    </div>
  );
}
