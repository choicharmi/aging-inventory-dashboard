'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatNumber, formatPercent } from '@/lib/calculations';
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Legend,
  Tooltip,
} from 'recharts';

interface Tile010Item {
  storageName: string;
  productCount: number;
  totalQty: number;
  totalAmount: number;
  percentage: string | number;
}

interface Tile010Props {
  data: {
    count: number;
    items: Tile010Item[];
    config?: { targetDays: number };
  } | null;
  isLoading?: boolean;
}

const COLORS = [
  '#3b82f6', // blue
  '#22c55e', // green
  '#f59e0b', // amber
  '#ef4444', // red
  '#8b5cf6', // violet
  '#ec4899', // pink
  '#14b8a6', // teal
  '#f97316', // orange
];

export function Tile010({ data, isLoading }: Tile010Props) {
  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-12">
          <div className="text-gray-500">데이터 로딩 중...</div>
        </CardContent>
      </Card>
    );
  }

  const targetDays = data?.config?.targetDays ?? 30;

  if (!data || !data.items || data.items.length === 0) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-12">
          <div className="text-gray-500">
            재고일수 {targetDays}일 미만 품목의 창고별 재고 데이터가 없습니다
          </div>
        </CardContent>
      </Card>
    );
  }

  // 파이차트 데이터
  const pieData = data.items.map((item, index) => ({
    name: item.storageName || '미지정',
    value: item.totalQty,
    percentage: Number(item.percentage),
    color: COLORS[index % COLORS.length],
  }));

  const totalQty = data.items.reduce((sum, item) => sum + item.totalQty, 0);

  return (
    <div className="space-y-4">
      {/* 요약 카드 */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card className="bg-blue-50 border-blue-200">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-gray-600">
              대상 창고 수
            </CardTitle>
          </CardHeader>
          <CardContent>
            <span className="text-3xl font-bold text-blue-600">{data.count}</span>
            <span className="ml-2 text-gray-500">개</span>
          </CardContent>
        </Card>
        <Card className="bg-green-50 border-green-200">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-gray-600">
              총 재고수량
            </CardTitle>
          </CardHeader>
          <CardContent>
            <span className="text-3xl font-bold text-green-600">
              {formatNumber(totalQty)}
            </span>
            <span className="ml-2 text-gray-500">개</span>
          </CardContent>
        </Card>
        <Card className="bg-orange-50 border-orange-200">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-gray-600">
              대상 품목
            </CardTitle>
          </CardHeader>
          <CardContent>
            <span className="text-3xl font-bold text-orange-600">
              재고 {targetDays}일 미만
            </span>
          </CardContent>
        </Card>
      </div>

      {/* 파이차트 */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">창고별 재고 분포</CardTitle>
          <p className="text-sm text-gray-500">
            재고일수 {targetDays}일 미만 품목 대상 - 허브창고(향남)로 재고 회수 검토 필요
          </p>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {/* 파이차트 */}
            <div className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    outerRadius={100}
                    fill="#8884d8"
                    dataKey="value"
                    label={(props: { name?: string; payload?: { percentage?: number } }) => {
                      const percentage = props.payload?.percentage ?? 0;
                      return percentage > 5 ? `${props.name} (${percentage}%)` : '';
                    }}
                  >
                    {pieData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value) => [formatNumber(Number(value)), '수량']}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            {/* 상세 목록 */}
            <div className="space-y-2">
              <h4 className="font-semibold text-gray-700">창고별 상세</h4>
              <div className="space-y-2 max-h-[280px] overflow-y-auto">
                {data.items.map((item, index) => (
                  <div
                    key={item.storageName || index}
                    className="flex items-center justify-between rounded-lg border p-3"
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className="h-4 w-4 rounded"
                        style={{ backgroundColor: COLORS[index % COLORS.length] }}
                      />
                      <span className="font-medium">
                        {item.storageName || '미지정'}
                      </span>
                    </div>
                    <div className="text-right">
                      <div className="font-semibold">
                        {formatNumber(item.totalQty)}
                      </div>
                      <div className="text-sm text-gray-500">
                        {item.percentage}%
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
