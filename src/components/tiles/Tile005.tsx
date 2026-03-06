'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatNumber, formatPercent } from '@/lib/calculations';
import { cn } from '@/lib/utils';

interface Tile005Item {
  productCode: string;
  productName: string;
  currentMonthShipment: number;
  avgShipment3m: number;
  avgSales12m: number;
  salesRate3m: number;
  salesRate12m: number;
  diff3m: number;
  diff12m: number;
}

interface Tile005Data {
  monthProgressRate: number;
  count: number;
  items: Tile005Item[];
}

interface Tile005Props {
  data: Tile005Data | null;
  isLoading?: boolean;
}

export function Tile005({ data, isLoading }: Tile005Props) {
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
          <div className="text-gray-500">데이터가 없습니다</div>
        </CardContent>
      </Card>
    );
  }

  const monthProgressRate = data.monthProgressRate;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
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
        <Card className="bg-gray-50 border-gray-200">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-gray-600">
              비교 기간
            </CardTitle>
          </CardHeader>
          <CardContent>
            <span className="text-lg font-medium text-gray-600">
              3개월 평균 / 12개월 평균
            </span>
          </CardContent>
        </Card>
        <Card className="bg-green-50 border-green-200">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-gray-600">
              대상 품목 수
            </CardTitle>
          </CardHeader>
          <CardContent>
            <span className="text-3xl font-bold text-green-600">
              {data.count}
            </span>
            <span className="ml-2 text-gray-500">개</span>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">과거실적 대비 당월 누적판매율</CardTitle>
          <p className="text-sm text-gray-500">
            100% 기준: 과거 평균과 동일한 속도 | 점선: 기준선 (100%)
          </p>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {data.items.slice(0, 20).map((item, index) => {
              const isOver3m = item.diff3m > 20;
              const isUnder3m = item.diff3m < -20;

              return (
                <div key={`${item.productCode}-${index}`} className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="font-medium truncate max-w-[300px]">
                      {item.productName}
                    </span>
                    <span className="text-gray-500">
                      당월: {formatNumber(item.currentMonthShipment)}
                    </span>
                  </div>

                  {/* 3개월 평균 대비 */}
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs text-gray-500">
                      <span>3개월 평균 대비</span>
                      <span className={cn(
                        'font-semibold',
                        isOver3m && 'text-red-600',
                        isUnder3m && 'text-orange-600',
                        !isOver3m && !isUnder3m && 'text-green-600'
                      )}>
                        {formatPercent(item.salesRate3m)}
                        <span className="ml-1">
                          ({item.diff3m >= 0 ? '+' : ''}{formatPercent(item.diff3m)}p)
                        </span>
                      </span>
                    </div>
                    <div className="relative h-4 w-full rounded-full bg-gray-200">
                      <div
                        className={cn(
                          'h-4 rounded-full transition-all',
                          isOver3m && 'bg-red-500',
                          isUnder3m && 'bg-orange-500',
                          !isOver3m && !isUnder3m && 'bg-green-500'
                        )}
                        style={{ width: `${Math.min(item.salesRate3m, 200) / 2}%` }}
                      />
                      {/* 100% 기준선 */}
                      <div
                        className="absolute top-0 h-4 w-0.5 bg-gray-800"
                        style={{ left: '50%' }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-4 flex items-center justify-center gap-4 text-xs text-gray-500">
            <span className="flex items-center gap-1">
              <div className="h-3 w-3 rounded bg-green-500" />
              정상 (±20%)
            </span>
            <span className="flex items-center gap-1">
              <div className="h-3 w-3 rounded bg-red-500" />
              과열 (+20% 초과)
            </span>
            <span className="flex items-center gap-1">
              <div className="h-3 w-3 rounded bg-orange-500" />
              부진 (-20% 미만)
            </span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
