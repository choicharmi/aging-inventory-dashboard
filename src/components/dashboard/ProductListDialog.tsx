'use client';

import { useState, useEffect, useCallback } from 'react';
import { Search, ChevronLeft, ChevronRight, List } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { formatNumber } from '@/lib/calculations';

interface Product {
  productCode: string;
  productName: string;
  isAGrade?: number;
  inventoryDays?: number;
  orderableQty?: number;
  avgShipment3m?: number;
  currentMonthShipment?: number;
}

interface ProductListDialogProps {
  onSelect: (product: Product) => void;
  selectedProductCode?: string | null;
}

export function ProductListDialog({ onSelect, selectedProductCode }: ProductListDialogProps) {
  const [open, setOpen] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const limit = 15;

  const fetchProducts = useCallback(async (currentPage: number, query: string) => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams({
        all: 'true',
        page: currentPage.toString(),
        limit: limit.toString(),
      });
      if (query.length >= 2) {
        params.set('q', query);
      }

      const res = await fetch(`/api/products/search?${params}`);
      const json = await res.json();
      if (json.success) {
        setProducts(json.data);
        setTotal(json.total);
        setTotalPages(json.totalPages);
      }
    } catch (error) {
      console.error('Fetch error:', error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      fetchProducts(page, searchQuery);
    }
  }, [open, page, fetchProducts]);

  useEffect(() => {
    if (open) {
      const timer = setTimeout(() => {
        setPage(1);
        fetchProducts(1, searchQuery);
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [searchQuery, open, fetchProducts]);

  const handleSelect = (product: Product) => {
    onSelect(product);
    setOpen(false);
  };

  const getInventoryStatus = (days: number | undefined) => {
    if (days === undefined || days === null) return null;
    if (days < 7) return { color: 'bg-red-100 text-red-700', label: '긴급' };
    if (days < 15) return { color: 'bg-orange-100 text-orange-700', label: '주의' };
    if (days < 30) return { color: 'bg-yellow-100 text-yellow-700', label: '경고' };
    if (days > 180) return { color: 'bg-purple-100 text-purple-700', label: '과잉' };
    return { color: 'bg-green-100 text-green-700', label: '정상' };
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <List className="mr-2 h-4 w-4" />
          전체 품목
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-5xl max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center justify-between">
            <span>전체 품목 목록</span>
            <Badge variant="secondary">{formatNumber(total)}개</Badge>
          </DialogTitle>
        </DialogHeader>

        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <Input
            placeholder="품목코드 또는 품목명으로 검색..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10"
          />
        </div>

        <div className="flex-1 overflow-auto border rounded-lg">
          {isLoading ? (
            <div className="flex items-center justify-center h-64">
              <span className="text-gray-500">로딩 중...</span>
            </div>
          ) : products.length === 0 ? (
            <div className="flex items-center justify-center h-64">
              <span className="text-gray-500">품목이 없습니다</span>
            </div>
          ) : (
            <Table>
              <TableHeader className="sticky top-0 bg-gray-50">
                <TableRow>
                  <TableHead className="w-[120px]">품목코드</TableHead>
                  <TableHead>품목명</TableHead>
                  <TableHead className="w-[100px] text-right">재고일수</TableHead>
                  <TableHead className="w-[120px] text-right">주문가능량</TableHead>
                  <TableHead className="w-[120px] text-right">3개월평균</TableHead>
                  <TableHead className="w-[80px] text-center">상태</TableHead>
                  <TableHead className="w-[80px] text-center">선택</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {products.map((product) => {
                  const status = getInventoryStatus(product.inventoryDays);
                  const isSelected = selectedProductCode === product.productCode;

                  return (
                    <TableRow
                      key={product.productCode}
                      className={cn(
                        'cursor-pointer hover:bg-gray-50',
                        isSelected && 'bg-blue-50 hover:bg-blue-100'
                      )}
                      onClick={() => handleSelect(product)}
                    >
                      <TableCell className="font-mono text-sm">
                        {product.productCode}
                        {product.isAGrade === 1 && (
                          <Badge variant="secondary" className="ml-2 bg-amber-100 text-amber-700">
                            A
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="font-medium">{product.productName}</TableCell>
                      <TableCell className="text-right">
                        {product.inventoryDays !== undefined ? `${product.inventoryDays}일` : '-'}
                      </TableCell>
                      <TableCell className="text-right">
                        {formatNumber(product.orderableQty)}
                      </TableCell>
                      <TableCell className="text-right">
                        {formatNumber(product.avgShipment3m)}
                      </TableCell>
                      <TableCell className="text-center">
                        {status && (
                          <Badge className={status.color}>{status.label}</Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-center">
                        <Button
                          size="sm"
                          variant={isSelected ? 'default' : 'outline'}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSelect(product);
                          }}
                        >
                          {isSelected ? '선택됨' : '선택'}
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </div>

        <div className="flex items-center justify-between pt-4 border-t">
          <div className="text-sm text-gray-500">
            {total > 0 && (
              <>
                {(page - 1) * limit + 1} - {Math.min(page * limit, total)} / {formatNumber(total)}개
              </>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1 || isLoading}
            >
              <ChevronLeft className="h-4 w-4" />
              이전
            </Button>
            <span className="text-sm px-2">
              {page} / {totalPages || 1}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages || isLoading}
            >
              다음
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
