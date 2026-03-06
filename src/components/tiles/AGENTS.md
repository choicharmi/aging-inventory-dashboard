# TILES COMPONENTS

22 files implementing 10 dashboard tiles + shared visualization components.

## TILE PATTERN

Each tile follows this structure:
```typescript
interface TileXXXProps {
  data: TileXXXData | null;  // From queries.ts
  isLoading: boolean;
  onNavigateToHistory?: (productCode: string) => void;  // Optional drill-down
}

export function TileXXX({ data, isLoading, onNavigateToHistory }: TileXXXProps) {
  if (isLoading) return <LoadingSkeleton />;
  if (!data) return <EmptyState />;
  return <DataVisualization data={data} />;
}
```

## TILE INVENTORY

| Component | Lines | Visualization | Purpose |
|-----------|-------|---------------|---------|
| Tile001 | ~80 | DataTable | 재고일수 30일 미만 |
| Tile002 | ~80 | DataTable | 재고일수 30-60일 |
| Tile003 | 345 | TreeMapChart + DataTable | A품목군 (largest file) |
| Tile004 | 164 | ScatterChart | SF 대비 판매율 |
| Tile005 | 174 | DataTable + badges | 과거실적 대비 |
| Tile006 | 172 | SalesLineChart | 월별 판매추이 |
| Tile007 | 203 | DataTable | 재고 과잉 품목 |
| Tile008 | ~100 | DataTable | 유효기간 소진불가 |
| Tile009 | ~100 | DataTable | 유효기간 임박 |
| Tile010 | 192 | StoragePieChart | 창고별 현황 |

## SHARED COMPONENTS

| Component | Purpose |
|-----------|---------|
| DataTable.tsx | Generic table with sorting |
| SortableDataTable.tsx | TanStack Table wrapper |
| ScoreCard.tsx | Metric card with status color |
| StatusFilter.tsx | Filter by critical/warning/normal |
| TreeMapChart.tsx | Recharts treemap |
| ScatterChart.tsx | Recharts scatter |
| SalesLineChart.tsx | Monthly trend line |
| StoragePieChart.tsx | Warehouse distribution |
| SalesProgressBar.tsx | Progress indicator |

## CONVENTIONS

- **Loading state**: Always handle `isLoading` before `!data`
- **Color coding**: critical=red, warning=orange, normal=green (use StatusBadge)
- **Navigation**: Use `onNavigateToHistory` to drill into TILE-006 for any product
- **Formatting**: Use `formatNumber`, `formatAmount`, `formatPercent` from lib/calculations.ts

## ADDING A NEW TILE

1. Create `TileXXX.tsx` following existing pattern
2. Add query in `src/lib/queries.ts` → `getTileXXXData()`
3. Add config in `src/constants/tiles.ts` → `DASHBOARD_CONFIG.TILE_XXX`
4. Add case in `src/app/page.tsx` → `renderTileDetail()` switch
5. Add to `TILES` array in constants/tiles.ts
