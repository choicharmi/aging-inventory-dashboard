'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { Search, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { ProductListDialog } from './ProductListDialog';

interface Product {
  productCode: string;
  productName: string;
  isAGrade?: number;
  inventoryDays?: number;
  orderableQty?: number;
  avgShipment3m?: number;
  currentMonthShipment?: number;
}

interface ProductSearchProps {
  onSelect: (product: Product | null) => void;
  selectedProduct?: Product | null;
}

export function ProductSearch({ onSelect, selectedProduct }: ProductSearchProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Product[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  const searchProducts = useCallback(async (searchQuery: string) => {
    if (searchQuery.length < 2) {
      setResults([]);
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch(`/api/products/search?q=${encodeURIComponent(searchQuery)}`);
      const json = await res.json();
      if (json.success) {
        setResults(json.data);
      }
    } catch (error) {
      console.error('Search error:', error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      searchProducts(query);
    }, 300);

    return () => clearTimeout(timer);
  }, [query, searchProducts]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = (product: Product) => {
    onSelect(product);
    setQuery('');
    setIsOpen(false);
  };

  const handleClear = () => {
    onSelect(null);
    setQuery('');
  };

  return (
    <div ref={wrapperRef} className="relative">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <Input
            placeholder="품목 검색 (품목코드 또는 품목명)"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setIsOpen(true);
            }}
            onFocus={() => setIsOpen(true)}
            className="pl-10"
          />
        </div>
        <ProductListDialog
          onSelect={(product) => {
            onSelect(product);
            setQuery('');
          }}
          selectedProductCode={selectedProduct?.productCode}
        />
        {selectedProduct && (
          <Button variant="outline" size="sm" onClick={handleClear}>
            <X className="mr-1 h-4 w-4" />
            필터 해제
          </Button>
        )}
      </div>

      {selectedProduct && (
        <div className="mt-2 flex items-center gap-2 text-sm">
          <span className="text-gray-500">선택된 품목:</span>
          <span className="font-medium">{selectedProduct.productName}</span>
          <span className="text-gray-400">({selectedProduct.productCode})</span>
        </div>
      )}

      {isOpen && query.length >= 2 && (
        <div className="absolute z-50 mt-1 w-full rounded-md border bg-white shadow-lg">
          {isLoading ? (
            <div className="p-4 text-center text-sm text-gray-500">검색 중...</div>
          ) : results.length === 0 ? (
            <div className="p-4 text-center text-sm text-gray-500">검색 결과가 없습니다</div>
          ) : (
            <ul className="max-h-60 overflow-auto py-1">
              {results.map((product) => (
                <li
                  key={product.productCode}
                  className={cn(
                    'cursor-pointer px-4 py-2 hover:bg-gray-100',
                    selectedProduct?.productCode === product.productCode && 'bg-blue-50'
                  )}
                  onClick={() => handleSelect(product)}
                >
                  <div className="font-medium">{product.productName}</div>
                  <div className="text-xs text-gray-500">{product.productCode}</div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
