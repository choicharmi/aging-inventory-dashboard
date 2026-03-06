'use client';

import {
  ScatterChart as RechartsScatterChart,
  Scatter,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
  ReferenceArea,
  Cell,
} from 'recharts';
import { formatNumber } from '@/lib/calculations';

interface ScatterDataItem {
  productCode: string;
  productName: string;
  inventoryDays: number;
  totalSales: number;
}

interface InventoryScatterChartProps {
  data: ScatterDataItem[];
  xAxisLabel?: string;
  yAxisLabel?: string;
  minDays?: number;
  maxDays?: number;
}

export function InventoryScatterChart({
  data,
  xAxisLabel = '재고일수',
  yAxisLabel = '매출액',
  minDays = 30,
  maxDays = 60,
}: InventoryScatterChartProps) {
  const midPoint = (minDays + maxDays) / 2;
  const salesValues = data.map((d) => d.totalSales).filter((v) => v > 0);
  const medianSales = salesValues.length > 0 
    ? salesValues.sort((a, b) => a - b)[Math.floor(salesValues.length / 2)]
    : 0;

  const getPointColor = (item: ScatterDataItem) => {
    const isUrgent = item.inventoryDays < midPoint;
    const isImportant = item.totalSales > medianSales;
    
    if (isUrgent && isImportant) return '#ef4444';
    if (isUrgent) return '#f97316';
    if (isImportant) return '#eab308';
    return '#22c55e';
  };

  const CustomTooltip = ({ active, payload }: { active?: boolean; payload?: Array<{ payload: ScatterDataItem }> }) => {
    if (active && payload && payload.length) {
      const item = payload[0].payload;
      return (
        <div className="bg-white p-3 border rounded-lg shadow-lg">
          <p className="font-semibold text-sm">{item.productName}</p>
          <p className="text-xs text-gray-500">{item.productCode}</p>
          <div className="mt-2 space-y-1 text-sm">
            <p>재고일수: <span className="font-medium">{item.inventoryDays}일</span></p>
            <p>매출액: <span className="font-medium">{formatNumber(item.totalSales)}원</span></p>
          </div>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="w-full h-80">
      <ResponsiveContainer width="100%" height="100%">
        <RechartsScatterChart margin={{ top: 20, right: 20, bottom: 40, left: 60 }}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis
            type="number"
            dataKey="inventoryDays"
            name="재고일수"
            domain={[minDays, maxDays]}
            label={{ value: xAxisLabel, position: 'bottom', offset: 20 }}
            tickFormatter={(v) => `${v}일`}
          />
          <YAxis
            type="number"
            dataKey="totalSales"
            name="매출액"
            label={{ value: yAxisLabel, angle: -90, position: 'insideLeft', offset: -40 }}
            tickFormatter={(v) => v >= 100000000 ? `${(v / 100000000).toFixed(0)}억` : `${(v / 10000).toFixed(0)}만`}
          />
          <Tooltip content={<CustomTooltip />} />
          <ReferenceArea
            x1={minDays}
            x2={midPoint}
            y1={medianSales}
            fill="#fee2e2"
            fillOpacity={0.5}
            label={{ value: '우선순위', position: 'insideTopLeft' }}
          />
          <ReferenceLine x={midPoint} stroke="#666" strokeDasharray="5 5" />
          <ReferenceLine y={medianSales} stroke="#666" strokeDasharray="5 5" />
          <Scatter data={data} fill="#8884d8">
            {data.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={getPointColor(entry)} />
            ))}
          </Scatter>
        </RechartsScatterChart>
      </ResponsiveContainer>
      <div className="flex justify-center gap-4 mt-2 text-xs">
        <span className="flex items-center gap-1">
          <span className="w-3 h-3 rounded-full bg-red-500" /> 최우선 (긴급+중요)
        </span>
        <span className="flex items-center gap-1">
          <span className="w-3 h-3 rounded-full bg-orange-500" /> 긴급
        </span>
        <span className="flex items-center gap-1">
          <span className="w-3 h-3 rounded-full bg-yellow-500" /> 중요
        </span>
        <span className="flex items-center gap-1">
          <span className="w-3 h-3 rounded-full bg-green-500" /> 일반
        </span>
      </div>
    </div>
  );
}
