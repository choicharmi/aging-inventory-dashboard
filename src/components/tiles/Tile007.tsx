'use client';

import { useState, useMemo } from 'react';
import { ScoreCard } from './ScoreCard';
import { StatusFilter, StatusOption } from './StatusFilter';
import { SortableDataTable, Column } from './SortableDataTable';
import { ItemDetailPopup, ItemDetail } from './ItemDetailPopup';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatNumber } from '@/lib/calculations';

interface Tile007Item {
  productCode: string;
  productName: string;
  inventoryDays: number;
  orderableQty: number;
  avgShipment3m: number;
  monthsOfStock: number;
}

interface Tile007Props {
  data: {
    count: number;
    items: Tile007Item[];
  } | null;
  isLoading?: boolean;
  onNavigateToHistory?: (productCode: string) => void;
}

const getStatusKey = (days: number): string => {
  if (days > 365) return 'over1year';
  if (days > 270) return 'over9months';
  return 'over6months';
};

export function Tile007({ data, isLoading, onNavigateToHistory }: Tile007Props) {
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>(['over1year', 'over9months', 'over6months']);
  const [selectedItem, setSelectedItem] = useState<Tile007Item | null>(null);
  const [isPopupOpen, setIsPopupOpen] = useState(false);

  const over1YearCount = data?.items?.filter((i) => i.inventoryDays > 365).length ?? 0;
  const over9MonthsCount = data?.items?.filter((i) => i.inventoryDays > 270 && i.inventoryDays <= 365).length ?? 0;
  const over6MonthsCount = data?.items?.filter((i) => i.inventoryDays <= 270).length ?? 0;

  const statusOptions: StatusOption[] = [
    {
      key: 'over1year',
      label: '1년 초과',
      subLabel: '365일 초과',
      count: over1YearCount,
      bgColor: 'bg-purple-100',
      textColor: 'text-purple-700',
      borderColor: 'border-purple-300',
    },
    {
      key: 'over9months',
      label: '9개월~1년',
      subLabel: '270~365일',
      count: over9MonthsCount,
      bgColor: 'bg-purple-50',
      textColor: 'text-purple-600',
      borderColor: 'border-purple-200',
    },
    {
      key: 'over6months',
      label: '6~9개월',
      subLabel: '180~270일',
      count: over6MonthsCount,
      bgColor: 'bg-blue-50',
      textColor: 'text-blue-600',
      borderColor: 'border-blue-200',
    },
  ];

  const filteredItems = useMemo(() => {
    if (!data?.items) return [];
    return data.items.filter((item) => selectedStatuses.includes(getStatusKey(item.inventoryDays)));
  }, [data?.items, selectedStatuses]);

  const columns: Column<Tile007Item>[] = [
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
        const color = days > 365 ? 'text-purple-700' : days > 270 ? 'text-purple-600' : 'text-blue-600';
        return <span className={`font-semibold ${color}`}>{days > 365 ? '365+' : days}일</span>;
      },
    },
    {
      key: 'monthsOfStock',
      header: '재고개월',
      align: 'right',
      width: '100px',
      format: (value: unknown) => {
        const months = value as number | null;
        if (months == null) return '-';
        return `${months.toFixed(1)}개월`;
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
      header: '3개월평균출하',
      align: 'right',
      width: '120px',
      format: (value: unknown) => formatNumber(value as number),
    },
  ];

  const getRowClassName = (row: Tile007Item): string => {
    if (row.inventoryDays > 365) return 'bg-purple-100 hover:bg-purple-200';
    if (row.inventoryDays > 270) return 'bg-purple-50 hover:bg-purple-100';
    return 'bg-blue-50 hover:bg-blue-100';
  };

  const handleRowClick = (row: Tile007Item) => {
    setSelectedItem(row);
    setIsPopupOpen(true);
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
        title="재고 과잉 품목 (180일+)"
        value={data.count}
        unit="개"
        status={data.count >= 20 ? 'warning' : 'normal'}
        priority="medium"
      />

      <StatusFilter
        options={statusOptions}
        selected={selectedStatuses}
        onChange={setSelectedStatuses}
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">재고 과잉 품목 목록</CardTitle>
          <p className="text-sm text-gray-500">
            필터링된 품목 {filteredItems.length}개 / 마케팅에 판매 부진 품목 공유, 판촉/단종/SKU 축소 검토 필요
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
        item={selectedItem ? {
          ...selectedItem,
          currentMonthShipment: 0,
        } : null}
        open={isPopupOpen}
        onClose={() => setIsPopupOpen(false)}
        onNavigateToHistory={onNavigateToHistory}
      />
    </div>
  );
}
