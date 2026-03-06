# DASHBOARD-APP

Next.js 16 App Router application. Single-page dashboard with 10 tile types.

## STRUCTURE

```
src/
├── app/
│   ├── page.tsx              # Main dashboard (client component)
│   ├── layout.tsx            # Root layout + globals.css import
│   └── api/
│       ├── tiles/[tileId]/   # GET tile data by ID
│       ├── upload/           # POST Excel upload
│       ├── upload/preview/   # POST preview before commit
│       ├── dashboard/summary/# GET all tile counts
│       └── products/search/  # GET product search
├── components/
│   ├── dashboard/            # Layout: Header, TileGrid, KeyMetricsBar
│   ├── tiles/                # TILE-001 ~ TILE-010 components
│   └── ui/                   # shadcn/ui primitives
├── lib/
│   ├── db.ts                 # SQLite connection + schema
│   ├── queries.ts            # getTileXXXData() for each tile
│   ├── calculations.ts       # Business logic helpers
│   ├── excel-parser.ts       # DS-XX file parsers
│   └── utils.ts              # cn() utility
├── types/index.ts            # All TypeScript interfaces
└── constants/tiles.ts        # DASHBOARD_CONFIG + TILES array
```

## WHERE TO LOOK

| Task | File |
|------|------|
| Main page state | `src/app/page.tsx` (selectedTileId, tileData, etc.) |
| Tile selection UI | `src/components/dashboard/TileGrid.tsx` |
| Key metrics bar | `src/components/dashboard/KeyMetricsBar.tsx` |
| File upload flow | `src/components/dashboard/UploadPreviewDialog.tsx` |
| API route pattern | `src/app/api/tiles/[tileId]/route.ts` |

## CONVENTIONS

- **'use client'**: page.tsx is client-only (heavy state management)
- **API responses**: `{ success: boolean, data?: T, error?: string, timestamp: string }`
- **Tile data flow**: page.tsx → fetch(`/api/tiles/${tileId}`) → queries.ts → db.ts
- **Korean in UI**: 품목, 재고일수, 출하량 등 business terms

## DATA FLOW

```
Excel Upload → excel-parser.ts → db.ts (SQLite)
                                    ↓
Dashboard Load → /api/dashboard/summary → queries.ts → db
                                    ↓
Tile Select → /api/tiles/[id] → queries.ts → db → TileXXX component
```

## IMPORTANT FILES

| File | Lines | Role |
|------|-------|------|
| `src/lib/queries.ts` | 544 | ALL tile data queries |
| `src/app/page.tsx` | 327 | Main dashboard logic |
| `src/lib/db.ts` | 160 | Schema + connection |
| `src/constants/tiles.ts` | 142 | Config thresholds |
