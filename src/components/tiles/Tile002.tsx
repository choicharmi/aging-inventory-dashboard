'use client';

import { useState, useMemo } from 'react';
import { ScoreCard } from './ScoreCard';
import { StatusFilter, StatusOption } from './StatusFilter';
import { SortableDataTable, Column } from './SortableDataTable';
import { ItemDetailPopup, ItemDetail } from './ItemDetailPopup';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatNumber } from '@/lib/calculations';
import {
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
  Cell,
} from 'recharts';

interface Tile002Item {
  productCode: string;
  productName: string;
  inventoryDays: number;
  orderableQty: number;
  avgShipment3m: number;
  prevMonthShipment: number;
  currentMonthShipment: number;
  totalSales?: number;
}

interface Tile002Props {
  data: {
    count: number;
    items: Tile002Item[];
    config?: { minDays: number; maxDays: number };
  } | null;
  isLoading?: boolean;
  onNavigateToHistory?: (productCode: string) => void;
}

const getStatusKey = (days: number, avgShipment: number, avgOfAll: number): string => {
  if (days < 40 && avgShipment > avgOfAll) return 'priority';
  if (days < 45) return 'warning';
  return 'normal';
};

export function Tile002({ data, isLoading, onNavigateToHistory }: Tile002Props) {
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>(['priority', 'warning', 'normal']);
  const [selectedItem, setSelectedItem] = useState<Tile002Item | null>(null);
  const [isPopupOpen, setIsPopupOpen] = useState(false);

  const avgShipmentAll = useMemo(() => {
    if (!data?.items?.length) return 0;
    return data.items.reduce((sum, i) => sum + i.avgShipment3m, 0) / data.items.length;
  }, [data?.items]);

  const priorityCount = data?.items?.filter((i) => i.inventoryDays < 40 && i.avgShipment3m > avgShipmentAll).length ?? 0;
  const warningCount = data?.items?.filter((i) => {
    const isPriority = i.inventoryDays < 40 && i.avgShipment3m > avgShipmentAll;
    return !isPriority && i.inventoryDays < 45;
  }).length ?? 0;
  const normalCount = data?.items?.filter((i) => {
    const isPriority = i.inventoryDays < 40 && i.avgShipment3m > avgShipmentAll;
    const isWarning = !isPriority && i.inventoryDays < 45;
    return !isPriority && !isWarning;
  }).length ?? 0;

  const statusOptions: StatusOption[] = [
    {
      key: 'priority',
      label: '우선순위',
      subLabel: '30~40일, 고출하량',
      count: priorityCount,
      bgColor: 'bg-blue-50',
      textColor: 'text-blue-700',
      borderColor: 'border-blue-200',
    },
    {
      key: 'warning',
      label: '주의',
      subLabel: '40~45일',
      count: warningCount,
      bgColor: 'bg-orange-50',
      textColor: 'text-orange-700',
      borderColor: 'border-orange-200',
    },
    {
      key: 'normal',
      label: '관찰',
      subLabel: '45~60일',
      count: normalCount,
      bgColor: 'bg-gray-50',
      textColor: 'text-gray-700',
      borderColor: 'border-gray-200',
    },
  ];

  const filteredItems = useMemo(() => {
    if (!data?.items) return [];
    return data.items.filter((item) => 
      selectedStatuses.includes(getStatusKey(item.inventoryDays, item.avgShipment3m, avgShipmentAll))
    );
  }, [data?.items, selectedStatuses, avgShipmentAll]);

  const scatterData = useMemo(() => {
    return filteredItems.map((item) => ({
      x: item.inventoryDays,
      y: item.avgShipment3m,
      name: item.productName,
      code: item.productCode,
      status: getStatusKey(item.inventoryDays, item.avgShipment3m, avgShipmentAll),
      originalItem: item,
    }));
  }, [filteredItems, avgShipmentAll]);

  const columns: Column<Tile002Item>[] = [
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
      format: (value: unknown, row: Tile002Item) => {
        const days = value as number;
        const status = getStatusKey(days, row.avgShipment3m, avgShipmentAll);
        const color = status === 'priority' ? 'text-blue-600' : status === 'warning' ? 'text-orange-600' : 'text-gray-600';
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

  const getRowClassName = (row: Tile002Item): string => {
    const status = getStatusKey(row.inventoryDays, row.avgShipment3m, avgShipmentAll);
    if (status === 'priority') return 'bg-blue-50 hover:bg-blue-100';
    if (status === 'warning') return 'bg-orange-50 hover:bg-orange-100';
    return '';
  };

  const handleRowClick = (row: Tile002Item) => {
    setSelectedItem(row);
    setIsPopupOpen(true);
  };

  const handleScatterClick = (data: unknown) => {
    const point = data as { originalItem?: Tile002Item };
    if (point?.originalItem) {
      setSelectedItem(point.originalItem);
      setIsPopupOpen(true);
    }
  };

  const getPointColor = (status: string): string => {
    if (status === 'priority') return '#3b82f6';
    if (status === 'warning') return '#f97316';
    return '#6b7280';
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
        title="재고회전일 30~60일 미만 품목"
        value={data.count}
        unit="개"
        status={data.count >= 50 ? 'warning' : 'normal'}
        priority="high"
      />

      <StatusFilter
        options={statusOptions}
        selected={selectedStatuses}
        onChange={setSelectedStatuses}
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">재고일수 vs 출하량 분포</CardTitle>
          <p className="text-sm text-gray-500">
            왼쪽 상단 영역(재고일수 낮고 출하량 높음)이 우선 관리 대상 / 클릭 시 상세 정보
          </p>
        </CardHeader>
        <CardContent>
          <div className="h-[400px]">
            {scatterData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 20, right: 20, bottom: 60, left: 60 }}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis
                    type="number"
                    dataKey="x"
                    name="재고일수"
                    domain={[30, 60]}
                    label={{ value: '재고일수', position: 'bottom', offset: 40 }}
                  />
                  <YAxis
                    type="number"
                    dataKey="y"
                    name="3개월평균출하량"
                    label={{
                      value: '3개월평균출하량',
                      angle: -90,
                      position: 'insideLeft',
                      offset: -40,
                    }}
                    tickFormatter={(value) => formatNumber(value)}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        const data = payload[0].payload;
                        return (
                          <div className="rounded border bg-white p-2 shadow">
                            <p className="font-semibold">{data.name}</p>
                            <p className="text-sm text-gray-500">{data.code}</p>
                            <p>재고일수: {data.x}일</p>
                            <p>출하량: {formatNumber(data.y)}</p>
                            <p className="text-xs text-blue-600 mt-1">클릭하여 상세보기</p>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <ReferenceLine x={40} stroke="#f97316" strokeDasharray="5 5" />
                  <ReferenceLine y={avgShipmentAll} stroke="#3b82f6" strokeDasharray="5 5" />
                  <Scatter
                    data={scatterData}
                    onClick={handleScatterClick}
                    cursor="pointer"
                  >
                    {scatterData.map((entry, index) => (
                      <Cell 
                        key={`cell-${index}`} 
                        fill={getPointColor(entry.status)} 
                        fillOpacity={0.7}
                      />
                    ))}
                  </Scatter>
                </ScatterChart>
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
