# LIB - DATA LAYER

Core data access, business logic, and utilities.

## FILES

| File | Lines | Purpose |
|------|-------|---------|
| db.ts | 160 | SQLite schema + connection |
| queries.ts | 544 | All tile data queries |
| calculations.ts | 152 | Business calculation helpers |
| excel-parser.ts | ~300 | DS-XX Excel file parsers |
| file-detector.ts | ~50 | Auto-detect Excel data source type |
| utils.ts | ~10 | cn() for Tailwind class merging |

## DB SCHEMA (db.ts)

```
products           - 품목 마스터 (product_code PK)
inventory_status   - 재고현황 DS-01
batch_inventory    - 배치별 창고재고 DS-03
sales_history      - 과거실적 DS-02
sales_forecast     - 판매예측 DS-04
a_grade_master     - A품목군 DS-05
expiration_exception - 유효기간 예외 DS-06
upload_history     - 업로드 이력
```

## QUERY PATTERN (queries.ts)

```typescript
export function getTileXXXData(param = DASHBOARD_CONFIG.TILE_XXX.defaultValue) {
  const stmt = db.prepare(`
    SELECT ... FROM ... WHERE ...
  `);
  const items = stmt.all(param);
  return {
    count: items.length,
    items,
    config: { param },
  };
}
```

All queries:
- Use prepared statements
- Join with `products` table for names
- Filter `p.is_excluded = 0` (excludes 건기식/나보타)
- Return `{ count, items, config }`

## CALCULATIONS (calculations.ts)

| Function | Purpose |
|----------|---------|
| calculateInventoryDays | 재고일수 = 주문가능량 / 일평균출하 |
| getMonthProgressRate | 월 경과율 (오늘/총일수) |
| calculateSalesRateVsSF | SF 대비 판매율 |
| calculateExpirationRisk | 유효기간 내 소진가능량 계산 |
| formatNumber/Amount/Percent | 숫자 포매팅 (Korean locale) |
| getScoreCardStatus | count → critical/warning/normal |

## EXCEL PARSER PATTERN

```typescript
// file-detector.ts detects DS type from sheet names/columns
// excel-parser.ts has parseDS01(), parseDS02(), etc.

// Column mappings (Excel Korean → DB English):
// 자재 → product_code
// 자재명 → product_name
// 주문가능량 → orderable_qty
// 3개월 평균출하 → avg_shipment_3m
```

## NOTES

- **WAL mode**: SQLite runs in WAL for better concurrency
- **avgShipment3m**: Already monthly average (not daily)
- **Infinity handling**: `calculateInventoryDays` returns Infinity when avgShipment=0
