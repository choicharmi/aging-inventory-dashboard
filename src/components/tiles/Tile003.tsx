'use client';

import { useState, useMemo } from 'react';
import { ScoreCard } from './ScoreCard';
import { StatusFilter, StatusOption } from './StatusFilter';
import { SortableDataTable, Column } from './SortableDataTable';
import { ItemDetailPopup, ItemDetail } from './ItemDetailPopup';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { formatNumber, formatAmount } from '@/lib/calculations';
import {
  Treemap,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';

interface Tile003Item {
  productCode: string;
  productName: string;
  inventoryDays: number;
  orderableQty: number;
  avgShipment3m: number;
  currentMonthShipment: number;
  totalSales: number;
}

interface Tile003Props {
  data: {
    count: number;
    items: Tile003Item[];
  } | null;
  isLoading?: boolean;
  onNavigateToHistory?: (productCode: string) => void;
}

const getStatusColor = (days: number): string => {
  if (days < 30) return '#ef4444';
  if (days < 60) return '#f59e0b';
  return '#22c55e';
};

const getStatusKey = (days: number): string => {
  if (days < 30) return 'critical';
  if (days < 60) return 'warning';
  return 'normal';
};

export function Tile003({ data, isLoading, onNavigateToHistory }: Tile003Props) {
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>(['critical', 'warning', 'normal']);
  const [selectedItem, setSelectedItem] = useState<Tile003Item | null>(null);
  const [isPopupOpen, setIsPopupOpen] = useState(false);

  const criticalCount = data?.items?.filter((i) => i.inventoryDays < 30).length ?? 0;
  const warningCount = data?.items?.filter((i) => i.inventoryDays >= 30 && i.inventoryDays < 60).length ?? 0;
  const normalCount = data?.items?.filter((i) => i.inventoryDays >= 60).length ?? 0;

  const statusOptions: StatusOption[] = [
    {
      key: 'critical',
      label: '위험',
      subLabel: '30일 미만',
      count: criticalCount,
      bgColor: 'bg-red-50',
      textColor: 'text-red-700',
      borderColor: 'border-red-200',
    },
    {
      key: 'warning',
      label: '주의',
      subLabel: '30~60일',
      count: warningCount,
      bgColor: 'bg-yellow-50',
      textColor: 'text-yellow-700',
      borderColor: 'border-yellow-200',
    },
    {
      key: 'normal',
      label: '안정',
      subLabel: '60일 이상',
      count: normalCount,
      bgColor: 'bg-green-50',
      textColor: 'text-green-700',
      borderColor: 'border-green-200',
    },
  ];

  const filteredItems = useMemo(() => {
    if (!data?.items) return [];
    return data.items.filter((item) => selectedStatuses.includes(getStatusKey(item.inventoryDays)));
  }, [data?.items, selectedStatuses]);

  const treemapData = useMemo(() => {
    return filteredItems
      .filter((item) => item.totalSales > 0)
      .slice(0, 50)
      .map((item) => ({
        name: item.productName.length > 15
          ? item.productName.substring(0, 15) + '...'
          : item.productName,
        fullName: item.productName,
        code: item.productCode,
        size: item.totalSales,
        inventoryDays: item.inventoryDays,
        fill: getStatusColor(item.inventoryDays),
        originalItem: item,
      }));
  }, [filteredItems]);

  const columns: Column<Tile003Item>[] = [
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
        const color = days < 30 ? 'text-red-600' : days < 60 ? 'text-yellow-600' : 'text-green-600';
        return <span className={`font-semibold ${color}`}>{days}일</span>;
      },
    },
    {
      key: 'orderableQty',
      header: '주문가능량',
      align: 'right',
      width: '110px',
      format: (value: unknown) => formatNumber(value as number),
    },
    {
      key: 'avgShipment3m',
      header: '3개월평균',
      align: 'right',
      width: '110px',
      format: (value: unknown) => formatNumber(value as number),
    },
    {
      key: 'currentMonthShipment',
      header: '당월출하',
      align: 'right',
      width: '100px',
      format: (value: unknown) => formatNumber(value as number),
    },
    {
      key: 'totalSales',
      header: '매출액',
      align: 'right',
      width: '100px',
      format: (value: unknown) => formatAmount(value as number),
    },
  ];

  const getRowClassName = (row: Tile003Item): string => {
    if (row.inventoryDays < 30) return 'bg-red-50 hover:bg-red-100';
    if (row.inventoryDays < 60) return 'bg-yellow-50 hover:bg-yellow-100';
    return '';
  };

  const handleRowClick = (row: Tile003Item) => {
    setSelectedItem(row);
    setIsPopupOpen(true);
  };

  const handleTreemapClick = (nodeData: unknown) => {
    const data = nodeData as { originalItem?: Tile003Item };
    if (data?.originalItem) {
      setSelectedItem(data.originalItem);
      setIsPopupOpen(true);
    }
  };

  const CustomizedContent = (props: {
    x?: number;
    y?: number;
    width?: number;
    height?: number;
    name?: string;
    fill?: string;
  }) => {
    const { x = 0, y = 0, width = 0, height = 0, name, fill } = props;

    if (width < 30 || height < 20) return null;

    return (
      <g>
        <rect
          x={x}
          y={y}
          width={width}
          height={height}
          style={{
            fill,
            stroke: '#fff',
            strokeWidth: 2,
            strokeOpacity: 1,
            cursor: 'pointer',
          }}
        />
        {width > 60 && height > 30 && (
          <text
            x={x + width / 2}
            y={y + height / 2}
            textAnchor="middle"
            fill="#fff"
            fontSize={10}
            fontWeight="bold"
            style={{ pointerEvents: 'none' }}
          >
            {name}
          </text>
        )}
      </g>
    );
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
        title="매출 A품목군 (상위 20%)"
        value={data.count}
        unit="개"
        status="normal"
        priority="high"
      />

      <StatusFilter
        options={statusOptions}
        selected={selectedStatuses}
        onChange={setSelectedStatuses}
      />

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-lg">A품목군 트리맵</CardTitle>
            <div className="flex gap-2">
              <Badge variant="secondary" className="bg-red-100 text-red-700">
                빨강: 30일 미만
              </Badge>
              <Badge variant="secondary" className="bg-yellow-100 text-yellow-700">
                노랑: 30~60일
              </Badge>
              <Badge variant="secondary" className="bg-green-100 text-green-700">
                초록: 60일 이상
              </Badge>
            </div>
          </div>
          <p className="text-sm text-gray-500">
            면적은 매출액, 색상은 재고 상태를 나타냅니다 (필터 적용, 상위 50개 / 클릭 시 상세 정보)
          </p>
        </CardHeader>
        <CardContent>
          <div className="h-[400px]">
            {treemapData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <Treemap
                  data={treemapData}
                  dataKey="size"
                  aspectRatio={4 / 3}
                  stroke="#fff"
                  content={<CustomizedContent />}
                  onClick={handleTreemapClick}
                >
                  <Tooltip
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        const data = payload[0].payload;
                        return (
                          <div className="rounded border bg-white p-2 shadow">
                            <p className="font-semibold">{data.fullName}</p>
                            <p className="text-sm text-gray-500">{data.code}</p>
                            <p>매출액: {formatAmount(data.size)}</p>
                            <p>재고일수: {data.inventoryDays}일</p>
                            <p className="text-xs text-blue-600 mt-1">클릭하여 상세보기</p>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                </Treemap>
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-full text-gray-500">
                선택된 상태에 해당하는 품목이 없습니다
              </div>
            )}
          </div>
        </CardContent>
      </Card>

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
