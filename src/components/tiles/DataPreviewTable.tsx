'use client';

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

interface DataPreviewTableProps {
  headers: string[];
  rows: unknown[][];
  maxRows?: number;
  maxCols?: number;
}

export function DataPreviewTable({ 
  headers, 
  rows, 
  maxRows = 5,
  maxCols = 8 
}: DataPreviewTableProps) {
  const displayHeaders = headers.slice(0, maxCols);
  const displayRows = rows.slice(0, maxRows);
  const hasMoreCols = headers.length > maxCols;
  const hasMoreRows = rows.length > maxRows;

  const formatCellValue = (value: unknown): string => {
    if (value === null || value === undefined) return '-';
    if (typeof value === 'number') {
      return value.toLocaleString();
    }
    return String(value);
  };

  return (
    <div className="rounded-md border">
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="bg-gray-50">
              {displayHeaders.map((header, idx) => (
                <TableHead 
                  key={idx} 
                  className="whitespace-nowrap text-xs font-medium text-gray-700"
                >
                  {header || `Col ${idx + 1}`}
                </TableHead>
              ))}
              {hasMoreCols && (
                <TableHead className="text-xs text-gray-400">
                  +{headers.length - maxCols}
                </TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {displayRows.map((row, rowIdx) => (
              <TableRow key={rowIdx}>
                {displayHeaders.map((_, colIdx) => (
                  <TableCell 
                    key={colIdx} 
                    className="whitespace-nowrap text-xs text-gray-600"
                  >
                    {formatCellValue(row[colIdx])}
                  </TableCell>
                ))}
                {hasMoreCols && (
                  <TableCell className="text-xs text-gray-400">...</TableCell>
                )}
              </TableRow>
            ))}
            {hasMoreRows && (
              <TableRow>
                <TableCell 
                  colSpan={displayHeaders.length + (hasMoreCols ? 1 : 0)} 
                  className="text-center text-xs text-gray-400"
                >
                  +{rows.length - maxRows}개 더 있음
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
