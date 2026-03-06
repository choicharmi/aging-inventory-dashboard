'use client';

import { Treemap, ResponsiveContainer, Tooltip } from 'recharts';
import { formatNumber, formatAmount } from '@/lib/calculations';

interface TreeMapDataItem {
  productCode: string;
  productName: string;
  inventoryDays: number;
  totalSales: number;
}

interface InventoryTreeMapProps {
  data: TreeMapDataItem[];
  criticalDays?: number;
  warningDays?: number;
}

const COLORS = {
  critical: '#ef4444',
  warning: '#eab308',
  normal: '#22c55e',
};

export function InventoryTreeMap({
  data,
  criticalDays = 30,
  warningDays = 60,
}: InventoryTreeMapProps) {
  const getStatus = (days: number): 'critical' | 'warning' | 'normal' => {
    if (days < criticalDays) return 'critical';
    if (days < warningDays) return 'warning';
    return 'normal';
  };

  const treeMapData = data.map((item) => ({
    name: item.productName,
    size: Math.max(item.totalSales, 1),
    productCode: item.productCode,
    inventoryDays: item.inventoryDays,
    totalSales: item.totalSales,
    status: getStatus(item.inventoryDays),
  }));

  const CustomTooltip = ({ active, payload }: { active?: boolean; payload?: Array<{ payload: typeof treeMapData[0] }> }) => {
    if (active && payload && payload.length) {
      const item = payload[0].payload;
      return (
        <div className="bg-white p-3 border rounded-lg shadow-lg">
          <p className="font-semibold text-sm">{item.name}</p>
          <p className="text-xs text-gray-500">{item.productCode}</p>
          <div className="mt-2 space-y-1 text-sm">
            <p>매출액: <span className="font-medium">{formatAmount(item.totalSales)}</span></p>
            <p>재고일수: <span className="font-medium">{item.inventoryDays}일</span></p>
          </div>
        </div>
      );
    }
    return null;
  };

  const CustomContent = (props: {
    x: number;
    y: number;
    width: number;
    height: number;
    name: string;
    status: 'critical' | 'warning' | 'normal';
    inventoryDays: number;
  }) => {
    const { x, y, width, height, name, status, inventoryDays } = props;
    
    if (width < 30 || height < 20) return null;

    return (
      <g>
        <rect
          x={x}
          y={y}
          width={width}
          height={height}
          fill={COLORS[status]}
          stroke="#fff"
          strokeWidth={2}
        />
        {width > 60 && height > 30 && (
          <>
            <text
              x={x + width / 2}
              y={y + height / 2 - 6}
              textAnchor="middle"
              fill="#fff"
              fontSize={width > 100 ? 12 : 10}
              fontWeight="bold"
            >
              {name.length > 10 ? name.slice(0, 10) + '...' : name}
            </text>
            <text
              x={x + width / 2}
              y={y + height / 2 + 10}
              textAnchor="middle"
              fill="#fff"
              fontSize={10}
            >
              {inventoryDays}일
            </text>
          </>
        )}
      </g>
    );
  };

  return (
    <div className="w-full">
      <div className="h-80">
        <ResponsiveContainer width="100%" height="100%">
          <Treemap
            data={treeMapData}
            dataKey="size"
            stroke="#fff"
            content={<CustomContent x={0} y={0} width={0} height={0} name="" status="normal" inventoryDays={0} />}
          >
            <Tooltip content={<CustomTooltip />} />
          </Treemap>
        </ResponsiveContainer>
      </div>
      <div className="flex justify-center gap-4 mt-4 text-sm">
        <span className="flex items-center gap-2">
          <span className="w-4 h-4 rounded" style={{ backgroundColor: COLORS.critical }} />
          위험 (&lt;{criticalDays}일)
        </span>
        <span className="flex items-center gap-2">
          <span className="w-4 h-4 rounded" style={{ backgroundColor: COLORS.warning }} />
          주의 ({criticalDays}~{warningDays}일)
        </span>
        <span className="flex items-center gap-2">
          <span className="w-4 h-4 rounded" style={{ backgroundColor: COLORS.normal }} />
          안정 (≥{warningDays}일)
        </span>
      </div>
    </div>
  );
}
