'use client';

import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
  Legend,
} from 'recharts';
import { formatNumber } from '@/lib/calculations';

interface MonthlyData {
  yearMonth: string;
  totalQty: number;
}

interface SalesLineChartProps {
  data: MonthlyData[];
  avg3m?: number;
  avg6m?: number;
  avg12m?: number;
  title?: string;
}

export function SalesLineChart({
  data,
  avg3m,
  avg6m,
  avg12m,
  title,
}: SalesLineChartProps) {
  const formatYearMonth = (ym: string) => {
    if (!ym || ym.length !== 6) return ym;
    return `${ym.slice(2, 4)}/${ym.slice(4, 6)}`;
  };

  const CustomTooltip = ({ active, payload, label }: { 
    active?: boolean; 
    payload?: Array<{ value: number }>; 
    label?: string 
  }) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-white p-3 border rounded-lg shadow-lg">
          <p className="font-semibold text-sm">{label}</p>
          <p className="text-sm mt-1">
            판매수량: <span className="font-medium">{formatNumber(payload[0].value)}</span>
          </p>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="w-full">
      {title && <h3 className="text-sm font-medium mb-2">{title}</h3>}
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis
              dataKey="yearMonth"
              tickFormatter={formatYearMonth}
              fontSize={12}
            />
            <YAxis
              tickFormatter={(v) => v >= 10000 ? `${(v / 10000).toFixed(0)}만` : formatNumber(v)}
              fontSize={12}
            />
            <Tooltip content={<CustomTooltip />} />
            <Legend />
            <Line
              type="monotone"
              dataKey="totalQty"
              name="판매수량"
              stroke="#2563eb"
              strokeWidth={2}
              dot={{ fill: '#2563eb', r: 4 }}
              activeDot={{ r: 6 }}
            />
            {avg3m && avg3m > 0 && (
              <ReferenceLine
                y={avg3m}
                stroke="#ef4444"
                strokeDasharray="5 5"
                label={{ value: `3개월 평균: ${formatNumber(Math.round(avg3m))}`, position: 'right', fontSize: 10 }}
              />
            )}
            {avg6m && avg6m > 0 && (
              <ReferenceLine
                y={avg6m}
                stroke="#f97316"
                strokeDasharray="5 5"
                label={{ value: `6개월 평균: ${formatNumber(Math.round(avg6m))}`, position: 'right', fontSize: 10 }}
              />
            )}
            {avg12m && avg12m > 0 && (
              <ReferenceLine
                y={avg12m}
                stroke="#22c55e"
                strokeDasharray="5 5"
                label={{ value: `12개월 평균: ${formatNumber(Math.round(avg12m))}`, position: 'right', fontSize: 10 }}
              />
            )}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="flex justify-center gap-6 mt-2 text-xs">
        {avg3m !== undefined && (
          <span className="flex items-center gap-1">
            <span className="w-3 h-0.5 bg-red-500" /> 3개월 평균
          </span>
        )}
        {avg6m !== undefined && (
          <span className="flex items-center gap-1">
            <span className="w-3 h-0.5 bg-orange-500" /> 6개월 평균
          </span>
        )}
        {avg12m !== undefined && (
          <span className="flex items-center gap-1">
            <span className="w-3 h-0.5 bg-green-500" /> 12개월 평균
          </span>
        )}
      </div>
    </div>
  );
}
