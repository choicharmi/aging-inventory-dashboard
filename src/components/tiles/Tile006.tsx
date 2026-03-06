'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatNumber } from '@/lib/calculations';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  ReferenceLine,
} from 'recharts';

interface MonthlyData {
  yearMonth: string;
  totalQty: number;
}

interface Tile006Data {
  productCode: string | null;
  productName: string;
  monthlyData: MonthlyData[];
  avg3m: number;
  avg6m: number;
  avg12m: number;
}

interface Tile006Props {
  data: Tile006Data | null;
  isLoading?: boolean;
}

export function Tile006({ data, isLoading }: Tile006Props) {
  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-12">
          <div className="text-gray-500">데이터 로딩 중...</div>
        </CardContent>
      </Card>
    );
  }

  if (!data || !data.monthlyData || data.monthlyData.length === 0) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-12">
          <div className="text-gray-500">
            과거실적 데이터가 없습니다. 청구실적 데이터를 업로드해주세요.
          </div>
        </CardContent>
      </Card>
    );
  }

  // 차트 데이터 포맷팅
  const chartData = data.monthlyData.map((item) => ({
    month: item.yearMonth,
    value: item.totalQty,
  }));

  return (
    <div className="space-y-4">
      {/* 평균 지표 */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card className="bg-blue-50 border-blue-200">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-gray-600">
              최근 3개월 평균
            </CardTitle>
          </CardHeader>
          <CardContent>
            <span className="text-2xl font-bold text-blue-600">
              {formatNumber(Math.round(data.avg3m))}
            </span>
          </CardContent>
        </Card>
        <Card className="bg-green-50 border-green-200">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-gray-600">
              최근 6개월 평균
            </CardTitle>
          </CardHeader>
          <CardContent>
            <span className="text-2xl font-bold text-green-600">
              {formatNumber(Math.round(data.avg6m))}
            </span>
          </CardContent>
        </Card>
        <Card className="bg-purple-50 border-purple-200">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-gray-600">
              12개월 평균
            </CardTitle>
          </CardHeader>
          <CardContent>
            <span className="text-2xl font-bold text-purple-600">
              {formatNumber(Math.round(data.avg12m))}
            </span>
          </CardContent>
        </Card>
      </div>

      {/* 라인 차트 */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">
            월별 판매 추이 - {data.productName}
          </CardTitle>
          <p className="text-sm text-gray-500">
            {data.productCode ? `품목코드: ${data.productCode}` : '전체 품목 합계'}
          </p>
        </CardHeader>
        <CardContent>
          <div className="h-[350px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={chartData}
                margin={{ top: 20, right: 30, left: 20, bottom: 20 }}
              >
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 12 }}
                  tickMargin={10}
                />
                <YAxis
                  tickFormatter={(value) => formatNumber(value)}
                  tick={{ fontSize: 12 }}
                />
                <Tooltip
                  formatter={(value) => [formatNumber(Number(value)), '판매수량']}
                  labelFormatter={(label) => `${label}`}
                />
                <Legend />
                {/* 3개월 평균 기준선 */}
                <ReferenceLine
                  y={data.avg3m}
                  stroke="#3b82f6"
                  strokeDasharray="5 5"
                  label={{ value: '3개월 평균', position: 'right', fill: '#3b82f6', fontSize: 10 }}
                />
                {/* 12개월 평균 기준선 */}
                <ReferenceLine
                  y={data.avg12m}
                  stroke="#8b5cf6"
                  strokeDasharray="5 5"
                  label={{ value: '12개월 평균', position: 'right', fill: '#8b5cf6', fontSize: 10 }}
                />
                <Line
                  type="monotone"
                  dataKey="value"
                  name="판매수량"
                  stroke="#3b82f6"
                  strokeWidth={2}
                  dot={{ fill: '#3b82f6', strokeWidth: 2, r: 4 }}
                  activeDot={{ r: 6 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-4 text-center text-sm text-gray-500">
            * 점선: 3개월 평균 (파랑), 12개월 평균 (보라)
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
