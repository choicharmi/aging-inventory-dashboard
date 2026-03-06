'use client';

import { cn } from '@/lib/utils';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { INVENTORY_DAYS_THRESHOLDS } from '@/constants/tiles';

interface Column<T> {
  key: keyof T | string;
  header: string;
  align?: 'left' | 'center' | 'right';
  format?: (value: unknown, row: T) => React.ReactNode;
  width?: string;
}

interface DataTableProps<T> {
  data: T[];
  columns: Column<T>[];
  getRowClassName?: (row: T, index: number) => string;
  onRowClick?: (row: T) => void;
  emptyMessage?: string;
}

export function DataTable<T extends object>({
  data,
  columns,
  getRowClassName,
  onRowClick,
  emptyMessage = '데이터가 없습니다',
}: DataTableProps<T>) {
  const getValue = (row: T, key: string): unknown => {
    const keys = key.split('.');
    let value: unknown = row;
    for (const k of keys) {
      value = (value as Record<string, unknown>)?.[k];
    }
    return value;
  };

  return (
    <div className="rounded-md border">
      <Table>
        <TableHeader>
          <TableRow>
            {columns.map((column) => (
              <TableHead
                key={String(column.key)}
                className={cn(
                  'bg-gray-50 font-semibold',
                  column.align === 'right' && 'text-right',
                  column.align === 'center' && 'text-center'
                )}
                style={{ width: column.width }}
              >
                {column.header}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.length === 0 ? (
            <TableRow>
              <TableCell
                colSpan={columns.length}
                className="h-24 text-center text-gray-500"
              >
                {emptyMessage}
              </TableCell>
            </TableRow>
          ) : (
            data.map((row, index) => (
              <TableRow
                key={index}
                className={cn(
                  'cursor-pointer hover:bg-gray-50',
                  getRowClassName?.(row, index)
                )}
                onClick={() => onRowClick?.(row)}
              >
                {columns.map((column) => {
                  const value = getValue(row, String(column.key));
                  return (
                    <TableCell
                      key={String(column.key)}
                      className={cn(
                        column.align === 'right' && 'text-right',
                        column.align === 'center' && 'text-center'
                      )}
                    >
                      {column.format ? column.format(value, row) : String(value ?? '-')}
                    </TableCell>
                  );
                })}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  );
}

// 재고일수에 따른 행 색상 반환
export function getInventoryDaysRowColor(inventoryDays: number): string {
  if (inventoryDays < INVENTORY_DAYS_THRESHOLDS.critical) {
    return 'bg-red-50 hover:bg-red-100';
  }
  if (inventoryDays < INVENTORY_DAYS_THRESHOLDS.warning) {
    return 'bg-orange-50 hover:bg-orange-100';
  }
  if (inventoryDays < INVENTORY_DAYS_THRESHOLDS.caution) {
    return 'bg-yellow-50 hover:bg-yellow-100';
  }
  return '';
}
