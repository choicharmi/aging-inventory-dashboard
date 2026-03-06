// 품목 정보
export interface Product {
  productCode: string;
  productName: string;
  materialType?: string;
  isExcluded: boolean;
  isAGrade: boolean;
}

// 재고 현황 (DS-01)
export interface InventoryStatus {
  productCode: string;
  productName: string;
  orderableQty: number;
  avgShipment3m: number;
  prevPrevMonthShipment: number;
  prevMonthShipment: number;
  currentMonthShipment: number;
  currentStock: number;
  availableStock: number;
  inventoryDays: number;
  dataDate: string;
}

// 배치별 창고재고 (DS-03)
export interface BatchInventory {
  productCode: string;
  productName: string;
  plantCode?: string;
  plantName?: string;
  storageLocation?: string;
  storageName?: string;
  batchNumber: string;
  availableQty: number;
  availableAmount: number;
  holdQty: number;
  holdAmount: number;
  remainingDays: number;
  remainingMonths: number;
  expirationDate: string;
  batchProductionDate?: string;
  dataDate: string;
}

// 과거 실적 (DS-02)
export interface SalesHistory {
  productCode: string;
  productName: string;
  yearMonth: string;
  salesAmount: number;
  salesQty: number;
  netSalesQty: number;
}

// 판매 예측 (DS-04)
export interface SalesForecast {
  productCode: string;
  productName: string;
  yearMonth: string;
  forecastQty: number;
  actualQty: number;
}

// 타일 설정
export type TilePriority = 'critical' | 'high' | 'medium' | 'low';
export type TileCategory = 'supply-risk' | 'sales-risk';

export interface TileConfig {
  id: string;
  name: string;
  category: TileCategory;
  priority: TilePriority;
  description: string;
}

// TILE-001 데이터
export interface Tile001Data {
  count: number;
  items: Array<{
    productCode: string;
    productName: string;
    inventoryDays: number;
    orderableQty: number;
    avgShipment3m: number;
    prevMonthShipment: number;
    currentMonthShipment: number;
  }>;
}

// TILE-008 데이터
export interface Tile008Data {
  totalRiskAmount: number;
  totalUnconsumedQty: number;
  riskProductCount: number;
  items: Array<{
    productCode: string;
    productName: string;
    batchNumber: string;
    remainingDays: number;
    stockQty: number;
    stockAmount: number;
    consumableByActual: number;
    consumableBySF: number;
    unconsumedByActual: number;
    unconsumedBySF: number;
    unconsumedAmountByActual: number;
    unconsumedAmountBySF: number;
  }>;
}

// 스코어카드 상태
export type ScoreCardStatus = 'critical' | 'warning' | 'normal';

// API 응답
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  timestamp: string;
}
