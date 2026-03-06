'use client';

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { Header } from '@/components/dashboard/Header';
import { TileGrid } from '@/components/dashboard/TileGrid';
import { KeyMetricsBar } from '@/components/dashboard/KeyMetricsBar';
import { Tile001 } from '@/components/tiles/Tile001';
import { Tile002 } from '@/components/tiles/Tile002';
import { Tile003 } from '@/components/tiles/Tile003';
import { Tile004 } from '@/components/tiles/Tile004';
import { Tile005 } from '@/components/tiles/Tile005';
import { Tile006 } from '@/components/tiles/Tile006';
import { Tile007 } from '@/components/tiles/Tile007';
import { Tile008 } from '@/components/tiles/Tile008';
import { Tile009 } from '@/components/tiles/Tile009';
import { Tile010 } from '@/components/tiles/Tile010';
import { UploadPreviewDialog } from '@/components/dashboard/UploadPreviewDialog';
import { ProductSearch } from '@/components/dashboard/ProductSearch';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { TILES } from '@/constants/tiles';

interface SelectedProduct {
  productCode: string;
  productName: string;
}

type TileStatus = 'critical' | 'warning' | 'normal';

interface TileSummary {
  count: number;
  status: TileStatus;
}

export default function DashboardPage() {
  const [selectedTileId, setSelectedTileId] = useState<string | null>('TILE-001');
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());
  const [tileData, setTileData] = useState<Record<string, TileSummary>>({});
  const [selectedTileData, setSelectedTileData] = useState<unknown>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [uploadDialogOpen, setUploadDialogOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<SelectedProduct | null>(null);

  const selectedTile = TILES.find((t) => t.id === selectedTileId);
  const abortControllerRef = useRef<AbortController | null>(null);

  const keyMetrics = useMemo(() => {
    return [
      {
        id: 'TILE-001',
        label: '30일 미만 재고',
        value: tileData['TILE-001']?.count || 0,
        status: tileData['TILE-001']?.status || 'normal',
      },
      {
        id: 'TILE-002',
        label: '30-60일 재고',
        value: tileData['TILE-002']?.count || 0,
        status: tileData['TILE-002']?.status || 'normal',
      },
      {
        id: 'TILE-003',
        label: 'A품목군 리스크',
        value: tileData['TILE-003']?.count || 0,
        status: tileData['TILE-003']?.status || 'normal',
      },
      {
        id: 'TILE-004',
        label: '유효기간 리스크',
        value: tileData['TILE-004']?.count || 0,
        status: tileData['TILE-004']?.status || 'normal',
      },
    ];
  }, [tileData]);

  // 대시보드 요약 데이터 로드
  const loadSummary = useCallback(async () => {
    try {
      const res = await fetch('/api/dashboard/summary');
      const json = await res.json();
      if (json.success) {
        setTileData(json.data);
      }
    } catch (error) {
      console.error('Failed to load summary:', error);
    }
  }, []);

  const loadTileData = useCallback(async (tileId: string, productCode?: string, signal?: AbortSignal) => {
    setIsLoading(true);
    try {
      let url = `/api/tiles/${tileId}`;
      if (tileId === 'TILE-006' && productCode) {
        url += `?productCode=${encodeURIComponent(productCode)}`;
      }
      const res = await fetch(url, { signal });
      
      if (signal?.aborted) return;
      
      const json = await res.json();
      
      if (signal?.aborted) return;
      
      if (json.success) {
        setSelectedTileData(json.data);
      } else {
        setSelectedTileData(null);
      }
    } catch (error) {
      if (signal?.aborted) return;
      if (error instanceof Error && (error.name === 'AbortError' || error.message.includes('abort'))) return;
      console.error('Failed to load tile data:', error);
      setSelectedTileData(null);
    } finally {
      if (!signal?.aborted) {
        setIsLoading(false);
      }
    }
  }, []);

  // 초기 로드
  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    if (!selectedTileId) return;
    
    abortControllerRef.current?.abort();
    setSelectedTileData(null);
    setIsLoading(true);
    
    const abortController = new AbortController();
    abortControllerRef.current = abortController;
    
    loadTileData(selectedTileId, selectedProduct?.productCode, abortController.signal);
    
    return () => {
      abortController.abort();
    };
  }, [selectedTileId, selectedProduct, loadTileData]);

  const handleRefresh = () => {
    setLastUpdated(new Date());
    loadSummary();
    if (selectedTileId) {
      loadTileData(selectedTileId, selectedProduct?.productCode);
    }
  };

  const handleProductSelect = (product: SelectedProduct | null) => {
    setSelectedProduct(product);
    // TILE-006 선택 시 자동 전환
    if (product && selectedTileId !== 'TILE-006') {
      setSelectedTileId('TILE-006');
    }
  };

  const handleUploadClick = () => {
    setUploadDialogOpen(true);
  };

  const handleUploadComplete = () => {
    handleRefresh();
  };

  // 타일별 상세 컴포넌트 렌더링
  const renderTileDetail = () => {
    if (!selectedTileId) return null;

    switch (selectedTileId) {
      case 'TILE-001':
        return (
          <Tile001
            data={selectedTileData as Parameters<typeof Tile001>[0]['data']}
            isLoading={isLoading}
            onNavigateToHistory={(productCode) => {
              setSelectedProduct({ productCode, productName: '' });
              setSelectedTileId('TILE-006');
            }}
          />
        );
      case 'TILE-002':
        return (
          <Tile002
            data={selectedTileData as Parameters<typeof Tile002>[0]['data']}
            isLoading={isLoading}
            onNavigateToHistory={(productCode) => {
              setSelectedProduct({ productCode, productName: '' });
              setSelectedTileId('TILE-006');
            }}
          />
        );
      case 'TILE-003':
        return (
          <Tile003
            data={selectedTileData as Parameters<typeof Tile003>[0]['data']}
            isLoading={isLoading}
            onNavigateToHistory={(productCode) => {
              setSelectedProduct({ productCode, productName: '' });
              setSelectedTileId('TILE-006');
            }}
          />
        );
      case 'TILE-004':
        return (
          <Tile004
            data={selectedTileData as Parameters<typeof Tile004>[0]['data']}
            isLoading={isLoading}
          />
        );
      case 'TILE-005':
        return (
          <Tile005
            data={selectedTileData as Parameters<typeof Tile005>[0]['data']}
            isLoading={isLoading}
          />
        );
      case 'TILE-006':
        return (
          <Tile006
            data={selectedTileData as Parameters<typeof Tile006>[0]['data']}
            isLoading={isLoading}
          />
        );
      case 'TILE-007':
        return (
          <Tile007
            data={selectedTileData as Parameters<typeof Tile007>[0]['data']}
            isLoading={isLoading}
            onNavigateToHistory={(productCode) => {
              setSelectedProduct({ productCode, productName: '' });
              setSelectedTileId('TILE-006');
            }}
          />
        );
      case 'TILE-008':
        return (
          <Tile008
            data={selectedTileData as Parameters<typeof Tile008>[0]['data']}
            isLoading={isLoading}
          />
        );
      case 'TILE-009':
        return (
          <Tile009
            data={selectedTileData as Parameters<typeof Tile009>[0]['data']}
            isLoading={isLoading}
          />
        );
      case 'TILE-010':
        return (
          <Tile010
            data={selectedTileData as Parameters<typeof Tile010>[0]['data']}
            isLoading={isLoading}
          />
        );
      default:
        return (
          <Card>
            <CardContent className="py-12 text-center text-gray-500">
              <p>{selectedTile?.name} 타일</p>
            </CardContent>
          </Card>
        );
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-gray-50">
      <Header
        onRefresh={handleRefresh}
        onUploadClick={handleUploadClick}
        lastUpdated={lastUpdated}
      />

      <main className="flex-1 p-6">
        <div className="mx-auto max-w-7xl space-y-6">
          <KeyMetricsBar
            metrics={keyMetrics}
            selectedId={selectedTileId}
            onSelect={setSelectedTileId}
          />

          <div className="flex items-center gap-4">
            <div className="flex-1">
              <ProductSearch
                onSelect={handleProductSelect}
                selectedProduct={selectedProduct}
              />
            </div>
          </div>

          <TileGrid
            selectedTileId={selectedTileId}
            onTileSelect={setSelectedTileId}
            tileData={tileData}
          />

          {selectedTile && (
            <Card className="border-0 shadow-sm">
              <CardHeader className="pb-3">
                <CardTitle className="text-lg font-semibold text-gray-900">
                  {selectedTile.name}
                </CardTitle>
                <p className="text-sm text-gray-500">{selectedTile.description}</p>
              </CardHeader>
              <CardContent>
                {renderTileDetail()}
              </CardContent>
            </Card>
          )}
        </div>
      </main>

      <footer className="border-t border-gray-200 bg-white px-6 py-4 text-center text-xs text-gray-400">
        © 2026 대웅제약 공급관리팀
      </footer>

      <UploadPreviewDialog
        open={uploadDialogOpen}
        onOpenChange={setUploadDialogOpen}
        onUploadComplete={handleUploadComplete}
      />
    </div>
  );
}
