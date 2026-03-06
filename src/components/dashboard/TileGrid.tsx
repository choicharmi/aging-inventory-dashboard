'use client';

import { TILES } from '@/constants/tiles';
import { MiniTileCard } from '@/components/tiles/MiniTileCard';

interface TileGridProps {
  selectedTileId: string | null;
  onTileSelect: (tileId: string) => void;
  tileData: Record<string, { count: number; status: 'critical' | 'warning' | 'normal' }>;
}

export function TileGrid({ selectedTileId, onTileSelect, tileData }: TileGridProps) {
  const supplyRiskTiles = TILES.filter((t) => t.category === 'supply-risk');
  const salesRiskTiles = TILES.filter((t) => t.category === 'sales-risk');

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="space-y-3">
        <h2 className="section-title">Supply Risk</h2>
        <div className="grid grid-cols-3 gap-2">
          {supplyRiskTiles.map((tile) => {
            const data = tileData[tile.id] || { count: 0, status: 'normal' as const };
            return (
              <MiniTileCard
                key={tile.id}
                id={tile.id}
                name={tile.name}
                value={data.count}
                status={data.status}
                isSelected={selectedTileId === tile.id}
                onClick={() => onTileSelect(tile.id)}
              />
            );
          })}
        </div>
      </div>

      <div className="space-y-3">
        <h2 className="section-title">Sales Risk</h2>
        <div className="grid grid-cols-2 gap-2">
          {salesRiskTiles.map((tile) => {
            const data = tileData[tile.id] || { count: 0, status: 'normal' as const };
            return (
              <MiniTileCard
                key={tile.id}
                id={tile.id}
                name={tile.name}
                value={data.count}
                status={data.status}
                isSelected={selectedTileId === tile.id}
                onClick={() => onTileSelect(tile.id)}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
