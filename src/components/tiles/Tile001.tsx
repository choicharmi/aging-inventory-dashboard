'use client';

import { useState, useMemo } from 'react';
import { ScoreCard } from './ScoreCard';
import { StatusFilter, StatusOption } from './StatusFilter';
import { SortableDataTable, Column } from './SortableDataTable';
import { ItemDetailPopup, ItemDetail } from './ItemDetailPopup';
import { formatNumber } from '@/lib/calculations';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

interface Tile001Item {
  productCode: string;
  productName: string;
  inventoryDays: number;
  orderableQty: number;
  avgShipment3m: number;
  prevMonthShipment: number;
  currentMonthShipment: number;
}

interface Tile001Props {
  data: {
    count: number;
    items: Tile001Item[];
  } | null;
  isLoading?: boolean;
  onNavigateToHistory?: (productCode: string) => void;
}

const getStatusKey = (days: number): string => {
  if (days < 7) return 'critical';
  if (days < 15) return 'warning';
  return 'caution';
};

export function Tile001({ data, isLoading, onNavigateToHistory }: Tile001Props) {
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>(['critical', 'warning', 'caution']);
  const [selectedItem, setSelectedItem] = useState<Tile001Item | null>(null);
  const [isPopupOpen, setIsPopupOpen] = useState(false);

  const criticalCount = data?.items?.filter((i) => i.inventoryDays < 7).length ?? 0;
  const warningCount = data?.items?.filter((i) => i.inventoryDays >= 7 && i.inventoryDays < 15).length ?? 0;
  const cautionCount = data?.items?.filter((i) => i.inventoryDays >= 15).length ?? 0;

  const statusOptions: StatusOption[] = [
    {
      key: 'critical',
      label: '긴급',
      subLabel: '7일 미만',
      count: criticalCount,
      bgColor: 'bg-red-50',
      textColor: 'text-red-700',
      borderColor: 'border-red-200',
    },
    {
      key: 'warning',
      label: '주의',
      subLabel: '7~14일',
      count: warningCount,
      bgColor: 'bg-orange-50',
      textColor: 'text-orange-700',
      borderColor: 'border-orange-200',
    },
    {
      key: 'caution',
      label: '경고',
      subLabel: '15~29일',
      count: cautionCount,
      bgColor: 'bg-yellow-50',
      textColor: 'text-yellow-700',
      borderColor: 'border-yellow-200',
    },
  ];

  const filteredItems = useMemo(() => {
    if (!data?.items) return [];
    return data.items.filter((item) => selectedStatuses.includes(getStatusKey(item.inventoryDays)));
  }, [data?.items, selectedStatuses]);

  const columns: Column<Tile001Item>[] = [
    {
      key: 'productCode',
      header: '품목코드',
      width: '120px',
    },
    {
      key: 'productName',
      header: '품목명',
    },
    {
      key: 'inventoryDays',
      header: '재고일수',
      align: 'right',
      width: '100px',
      format: (value: unknown) => {
        const days = value as number;
        const color = days < 7 ? 'text-red-600' : days < 15 ? 'text-orange-600' : 'text-yellow-600';
        return <span className={`font-semibold ${color}`}>{days}일</span>;
      },
    },
    {
      key: 'orderableQty',
      header: '주문가능량',
      align: 'right',
      width: '120px',
      format: (value: unknown) => formatNumber(value as number),
    },
    {
      key: 'avgShipment3m',
      header: '3개월평균',
      align: 'right',
      width: '120px',
      format: (value: unknown) => formatNumber(value as number),
    },
    {
      key: 'prevMonthShipment',
      header: '전월출하',
      align: 'right',
      width: '100px',
      format: (value: unknown) => formatNumber(value as number),
    },
    {
      key: 'currentMonthShipment',
      header: '당월출하',
      align: 'right',
      width: '100px',
      format: (value: unknown) => formatNumber(value as number),
    },
  ];

  const getRowClassName = (row: Tile001Item): string => {
    if (row.inventoryDays < 7) return 'bg-red-50 hover:bg-red-100';
    if (row.inventoryDays < 15) return 'bg-orange-50 hover:bg-orange-100';
    return 'bg-yellow-50 hover:bg-yellow-100';
  };

  const handleRowClick = (row: Tile001Item) => {
    setSelectedItem(row);
    setIsPopupOpen(true);
  };

  const getStatus = (count: number): 'critical' | 'warning' | 'normal' => {
    if (count >= 10) return 'critical';
    if (count >= 5) return 'warning';
    return 'normal';
  };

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

  return (
    <div className="space-y-4">
      <ScoreCard
        title="재고일수 30일 미만 품목"
        value={data.count}
        unit="개"
        status={getStatus(data.count)}
        priority="critical"
      />

      <StatusFilter
        options={statusOptions}
        selected={selectedStatuses}
        onChange={setSelectedStatuses}
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">상세 목록</CardTitle>
          <p className="text-sm text-gray-500">
            필터링된 품목 {filteredItems.length}개 (클릭하여 상세 정보 확인)
          </p>
        </CardHeader>
        <CardContent>
          <SortableDataTable
            data={filteredItems}
            columns={columns}
            onRowClick={handleRowClick}
            getRowClassName={getRowClassName}
            emptyMessage="선택된 상태에 해당하는 품목이 없습니다"
          />
        </CardContent>
      </Card>

      <ItemDetailPopup
        item={selectedItem}
        open={isPopupOpen}
        onClose={() => setIsPopupOpen(false)}
        onNavigateToHistory={onNavigateToHistory}
      />
    </div>
  );
}
