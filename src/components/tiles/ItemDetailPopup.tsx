'use client';

import { X, TrendingUp, Package, Calendar, BarChart3 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { formatNumber, formatAmount } from '@/lib/calculations';
import { cn } from '@/lib/utils';

export interface ItemDetail {
  productCode: string;
  productName: string;
  inventoryDays: number;
  orderableQty: number;
  avgShipment3m: number;
  currentMonthShipment: number;
  totalSales?: number;
  prevMonthShipment?: number;
}

interface ItemDetailPopupProps {
  item: ItemDetail | null;
  open: boolean;
  onClose: () => void;
  onNavigateToHistory?: (productCode: string) => void;
}

const getInventoryStatus = (days: number) => {
  if (days < 30) return { label: '위험', color: 'bg-red-100 text-red-700', icon: '🔴' };
  if (days < 60) return { label: '주의', color: 'bg-yellow-100 text-yellow-700', icon: '🟡' };
  return { label: '안정', color: 'bg-green-100 text-green-700', icon: '🟢' };
};

export function ItemDetailPopup({
  item,
  open,
  onClose,
  onNavigateToHistory,
}: ItemDetailPopupProps) {
  if (!item) return null;

  const status = getInventoryStatus(item.inventoryDays);

  const handleNavigateToHistory = () => {
    onNavigateToHistory?.(item.productCode);
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-between pr-6">
            <span>품목 상세 정보</span>
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1">
            <h3 className="text-lg font-semibold">{item.productName}</h3>
            <p className="text-sm text-gray-500 font-mono">{item.productCode}</p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-gray-400" />
                <span className="text-sm text-gray-600">재고일수</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-2xl font-bold">{item.inventoryDays}</span>
                <span className="text-gray-500">일</span>
                <Badge className={cn('ml-2', status.color)}>
                  {status.icon} {status.label}
                </Badge>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Package className="h-4 w-4 text-gray-400" />
                <span className="text-sm text-gray-600">주문가능량</span>
              </div>
              <div>
                <span className="text-2xl font-bold">{formatNumber(item.orderableQty)}</span>
                <span className="text-gray-500 ml-1">개</span>
              </div>
            </div>
          </div>

          <div className="border-t pt-4 space-y-3">
            <div className="flex justify-between items-center py-2 border-b border-dashed">
              <span className="text-sm text-gray-600">3개월 평균 출하량</span>
              <span className="font-semibold">{formatNumber(item.avgShipment3m)}개</span>
            </div>
            
            {item.prevMonthShipment !== undefined && (
              <div className="flex justify-between items-center py-2 border-b border-dashed">
                <span className="text-sm text-gray-600">전월 출하량</span>
                <span className="font-semibold">{formatNumber(item.prevMonthShipment)}개</span>
              </div>
            )}

            <div className="flex justify-between items-center py-2 border-b border-dashed">
              <span className="text-sm text-gray-600">당월 출하량</span>
              <span className="font-semibold">{formatNumber(item.currentMonthShipment)}개</span>
            </div>

            {item.totalSales !== undefined && item.totalSales > 0 && (
              <div className="flex justify-between items-center py-2 border-b border-dashed">
                <span className="text-sm text-gray-600">총 매출액</span>
                <span className="font-semibold text-blue-600">{formatAmount(item.totalSales)}</span>
              </div>
            )}
          </div>

          {onNavigateToHistory && (
            <div className="pt-2">
              <Button
                onClick={handleNavigateToHistory}
                className="w-full"
                variant="outline"
              >
                <BarChart3 className="mr-2 h-4 w-4" />
                과거 실적 보기
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
