'use client';

import { ScoreCard } from './ScoreCard';
import { DataTable } from './DataTable';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatNumber, formatAmount } from '@/lib/calculations';

interface Tile008Item {
  productCode: string;
  productName: string;
  batchNumber: string;
  remainingDays: number;
  stockQty: number;
  stockAmount: number;
  consumableByActual: number;
  consumableBySF: number;
  unconsumedByActual: number;
  unconsumedBySF: number;
  unconsumedAmountByActual: number;
  unconsumedAmountBySF: number;
}

interface Tile008Props {
  data: {
    totalRiskAmount: number;
    totalUnconsumedQty: number;
    riskProductCount: number;
    items: Tile008Item[];
  } | null;
  isLoading?: boolean;
}

export function Tile008({ data, isLoading }: Tile008Props) {
  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-12">
          <div className="text-gray-500">데이터 로딩 중...</div>
        </CardContent>
      </Card>
    );
  }

  if (!data || !data.items) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-12">
          <div className="text-gray-500">데이터가 없습니다</div>
        </CardContent>
      </Card>
    );
  }

  const columns = [
    {
      key: 'productCode',
      header: '품목코드',
      width: '100px',
    },
    {
      key: 'productName',
      header: '품목명',
    },
    {
      key: 'batchNumber',
      header: '배치번호',
      width: '100px',
    },
    {
      key: 'remainingDays',
      header: '잔여일',
      align: 'right' as const,
      width: '80px',
      format: (value: unknown) => {
        const days = value as number;
        return (
          <span className={days < 90 ? 'font-bold text-red-600' : ''}>
            {days}일
          </span>
        );
      },
    },
    {
      key: 'stockQty',
      header: '재고수량',
      align: 'right' as const,
      width: '100px',
      format: (value: unknown) => formatNumber(value as number),
    },
    {
      key: 'consumableByActual',
      header: '소진가능(실적)',
      align: 'right' as const,
      width: '110px',
      format: (value: unknown) => formatNumber(value as number),
    },
    {
      key: 'unconsumedByActual',
      header: '소진불가(실적)',
      align: 'right' as const,
      width: '110px',
      format: (value: unknown) => {
        const qty = value as number;
        return (
          <span className={qty > 0 ? 'font-bold text-red-600' : ''}>
            {formatNumber(qty)}
          </span>
        );
      },
    },
    {
      key: 'unconsumedAmountByActual',
      header: '리스크금액(실적)',
      align: 'right' as const,
      width: '120px',
      format: (value: unknown) => {
        const amount = value as number;
        return (
          <span className={amount > 0 ? 'font-bold text-red-600' : ''}>
            {formatAmount(amount)}
          </span>
        );
      },
    },
  ];

  const getStatus = (count: number): 'critical' | 'warning' | 'normal' => {
    if (count >= 10) return 'critical';
    if (count >= 5) return 'warning';
    return 'normal';
  };

  const getRowClassName = (row: Tile008Item): string => {
    if (row.remainingDays < 60) return 'bg-red-50 hover:bg-red-100';
    if (row.remainingDays < 120) return 'bg-orange-50 hover:bg-orange-100';
    return 'bg-yellow-50 hover:bg-yellow-100';
  };

  return (
    <div className="space-y-4">
      {/* 스코어카드 */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <ScoreCard
          title="유효기간 리스크 금액"
          value={formatAmount(data.totalRiskAmount)}
          unit=""
          status={data.totalRiskAmount > 100000000 ? 'critical' : data.totalRiskAmount > 50000000 ? 'warning' : 'normal'}
          priority="critical"
        />
        <ScoreCard
          title="소진 불가 수량"
          value={formatNumber(data.totalUnconsumedQty)}
          unit="개"
          status={getStatus(data.totalUnconsumedQty / 1000)}
        />
        <ScoreCard
          title="리스크 품목 수"
          value={data.riskProductCount}
          unit="개"
          status={getStatus(data.riskProductCount)}
        />
      </div>

      {/* 상세 테이블 */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-lg">
              유효기간 6개월 이내 소진 불가 예상 재고
            </CardTitle>
            <p className="text-sm text-gray-500">
              실적 기준: 월평균 실적 × 잔여월 vs 재고수량
            </p>
          </div>
        </CardHeader>
        <CardContent>
          <DataTable
            data={data.items}
            columns={columns}
            getRowClassName={(row) => getRowClassName(row as Tile008Item)}
            emptyMessage="유효기간 리스크 품목이 없습니다"
          />
        </CardContent>
      </Card>
    </div>
  );
}
