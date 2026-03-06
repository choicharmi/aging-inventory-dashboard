'use client';

import { ScoreCard } from './ScoreCard';
import { DataTable } from './DataTable';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { formatNumber, formatAmount } from '@/lib/calculations';

interface Tile009Item {
  productCode: string;
  productName: string;
  batchNumber: string;
  storageName: string;
  remainingDays: number;
  stockQty: number;
  stockAmount: number;
  expirationDate: string;
}

interface Tile009Props {
  data: {
    totalQty: number;
    totalAmount: number;
    count: number;
    items: Tile009Item[];
  } | null;
  isLoading?: boolean;
}

export function Tile009({ data, isLoading }: Tile009Props) {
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
      key: 'storageName',
      header: '창고',
      width: '120px',
    },
    {
      key: 'remainingDays',
      header: '잔여일',
      align: 'right' as const,
      width: '80px',
      format: (value: unknown) => {
        const days = value as number;
        return (
          <span className={days < 60 ? 'font-bold text-red-600' : days < 120 ? 'text-orange-600' : ''}>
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
      key: 'stockAmount',
      header: '재고금액',
      align: 'right' as const,
      width: '120px',
      format: (value: unknown) => formatAmount(value as number),
    },
    {
      key: 'expirationDate',
      header: '만료일',
      width: '100px',
      format: (value: unknown) => {
        const date = value as string;
        return date ? date.split('T')[0] : '-';
      },
    },
  ];

  const getRowClassName = (row: Tile009Item): string => {
    if (row.remainingDays < 60) return 'bg-red-50 hover:bg-red-100';
    if (row.remainingDays < 120) return 'bg-orange-50 hover:bg-orange-100';
    return 'bg-yellow-50 hover:bg-yellow-100';
  };

  // 잔여일별 분류
  const under60 = data.items.filter((i) => i.remainingDays < 60);
  const under120 = data.items.filter((i) => i.remainingDays >= 60 && i.remainingDays < 120);
  const under180 = data.items.filter((i) => i.remainingDays >= 120);

  return (
    <div className="space-y-4">
      {/* 스코어카드 */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <ScoreCard
          title="유효기간 6개월 미만 재고"
          value={formatAmount(data.totalAmount)}
          unit=""
          status={data.count >= 50 ? 'warning' : 'normal'}
          priority="high"
        />
        <Card className="bg-red-50 border-red-200">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-gray-600">
              2개월 미만
            </CardTitle>
          </CardHeader>
          <CardContent>
            <span className="text-2xl font-bold text-red-600">{under60.length}</span>
            <span className="ml-1 text-gray-500">건</span>
          </CardContent>
        </Card>
        <Card className="bg-orange-50 border-orange-200">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-gray-600">
              2~4개월
            </CardTitle>
          </CardHeader>
          <CardContent>
            <span className="text-2xl font-bold text-orange-600">{under120.length}</span>
            <span className="ml-1 text-gray-500">건</span>
          </CardContent>
        </Card>
        <Card className="bg-yellow-50 border-yellow-200">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-gray-600">
              4~6개월
            </CardTitle>
          </CardHeader>
          <CardContent>
            <span className="text-2xl font-bold text-yellow-600">{under180.length}</span>
            <span className="ml-1 text-gray-500">건</span>
          </CardContent>
        </Card>
      </div>

      {/* 상세 테이블 */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-lg">유효기간 초과 임박 재고 목록</CardTitle>
            <div className="flex gap-2">
              <Badge variant="secondary" className="bg-red-100 text-red-700">
                빨강: 2개월 미만
              </Badge>
              <Badge variant="secondary" className="bg-orange-100 text-orange-700">
                주황: 2~4개월
              </Badge>
              <Badge variant="secondary" className="bg-yellow-100 text-yellow-700">
                노랑: 4~6개월
              </Badge>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <DataTable
            data={data.items}
            columns={columns}
            getRowClassName={(row) => getRowClassName(row as Tile009Item)}
            emptyMessage="유효기간 임박 재고가 없습니다"
          />
        </CardContent>
      </Card>
    </div>
  );
}
