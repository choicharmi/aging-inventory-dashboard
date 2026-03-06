'use client';

import { ScoreCard } from './ScoreCard';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatNumber, formatPercent, getMonthProgressRate } from '@/lib/calculations';
import { cn } from '@/lib/utils';

interface Tile004Item {
  productCode: string;
  productName: string;
  currentMonthShipment: number;
  forecastQty: number;
  salesRate: number;
  diffFromProgress?: number;
  status?: 'overheated' | 'slump' | 'normal';
}

interface Tile004Props {
  data: {
    count: number;
    items: Tile004Item[];
    monthProgressRate?: number;
    currentDay?: number;
    totalDays?: number;
  } | null;
  isLoading?: boolean;
}

export function Tile004({ data, isLoading }: Tile004Props) {
  const monthProgressRate = data?.monthProgressRate ?? getMonthProgressRate();

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-12">
          <div className="text-gray-500">데이터 로딩 중...</div>
        </CardContent>
      </Card>
    );
  }

  if (!data || !data.items || data.items.length === 0) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-12">
          <div className="text-gray-500">SF 데이터가 없습니다</div>
        </CardContent>
      </Card>
    );
  }

  // 과열/부진 품목 분류
  const overItems = data.items.filter((item) => item.salesRate > monthProgressRate + 20);
  const underItems = data.items.filter((item) => item.salesRate < monthProgressRate - 20);

  return (
    <div className="space-y-4">
      {/* 요약 지표 */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <Card className="bg-blue-50 border-blue-200">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-gray-600">
              월 경과율
            </CardTitle>
          </CardHeader>
          <CardContent>
            <span className="text-3xl font-bold text-blue-600">
              {formatPercent(monthProgressRate)}
            </span>
          </CardContent>
        </Card>
        <ScoreCard
          title="SF 등록 품목"
          value={data.count}
          unit="개"
          status="normal"
        />
        <Card className="bg-red-50 border-red-200">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-gray-600">
              판매 과열 (+20%p 초과)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <span className="text-2xl font-bold text-red-600">{overItems.length}</span>
            <span className="ml-1 text-gray-500">개</span>
          </CardContent>
        </Card>
        <Card className="bg-orange-50 border-orange-200">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-gray-600">
              판매 부진 (-20%p 미만)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <span className="text-2xl font-bold text-orange-600">{underItems.length}</span>
            <span className="ml-1 text-gray-500">개</span>
          </CardContent>
        </Card>
      </div>

      {/* Progress Bar 목록 */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">SF 대비 누적판매율</CardTitle>
          <p className="text-sm text-gray-500">
            점선: 월 경과율 ({formatPercent(monthProgressRate)})
          </p>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {data.items.slice(0, 20).map((item, index) => {
              const diff = item.salesRate - monthProgressRate;
              const isOver = diff > 20;
              const isUnder = diff < -20;

              return (
                <div key={`${item.productCode}-${index}`} className="space-y-1">
                  <div className="flex justify-between text-sm">
                    <span className="font-medium truncate max-w-[300px]">
                      {item.productName}
                    </span>
                    <span className={cn(
                      'font-semibold',
                      isOver && 'text-red-600',
                      isUnder && 'text-orange-600',
                      !isOver && !isUnder && 'text-green-600'
                    )}>
                      {formatPercent(item.salesRate)}
                      <span className="ml-2 text-xs">
                        ({diff >= 0 ? '+' : ''}{formatPercent(diff)})
                      </span>
                    </span>
                  </div>
                  <div className="relative h-4 bg-gray-200 rounded-full overflow-hidden">
                    {/* 월 경과율 기준선 */}
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-gray-600 z-10"
                      style={{ left: `${Math.min(monthProgressRate, 100)}%` }}
                    />
                    {/* Progress bar */}
                    <div
                      className={cn(
                        'h-full rounded-full transition-all',
                        isOver && 'bg-red-500',
                        isUnder && 'bg-orange-500',
                        !isOver && !isUnder && 'bg-green-500'
                      )}
                      style={{ width: `${Math.min(item.salesRate, 100)}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-xs text-gray-500">
                    <span>출하: {formatNumber(item.currentMonthShipment)}</span>
                    <span>SF: {formatNumber(item.forecastQty)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
