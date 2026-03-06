import { TileConfig } from '@/types';

// ============================================================
// 조정 가능한 임계값 설정
// ============================================================

export const DASHBOARD_CONFIG = {
  // TILE-001: 재고일수 30일 미만
  TILE_001: {
    maxDays: 30,
    criticalDays: 7,
    warningDays: 15,
  },
  
  // TILE-002: 재고일수 30~60일
  TILE_002: {
    minDays: 30,
    maxDays: 60,
  },
  
  // TILE-003: A품목군 비율
  TILE_003: {
    topPercent: 0.2,
  },
  
  // TILE-004/005: 판매율 임계값
  TILE_004_005: {
    overheatedThreshold: 120,
    slumpThreshold: 80,
  },
  
  // TILE-007: 재고 과잉 기준
  TILE_007: {
    excessDays: 180,
    displayLimit: 50,
  },
  
  // TILE-008/009: 유효기간 리스크
  TILE_008_009: {
    riskDays: 180,
  },
  
  // TILE-010: 창고별 재고 대상
  TILE_010: {
    targetInventoryDays: 30,
  },
};

export const TILES: TileConfig[] = [
  // 공급리스크
  {
    id: 'TILE-001',
    name: '재고회전일 30일 미만 품목',
    category: 'supply-risk',
    priority: 'critical',
    description: '유통 액션이 발생해야 하는 품목',
  },
  {
    id: 'TILE-002',
    name: '재고회전일 30~60일 미만 품목',
    category: 'supply-risk',
    priority: 'high',
    description: '리드타임 내 공급계획 확인 필요',
  },
  {
    id: 'TILE-003',
    name: '매출 A품목군',
    category: 'supply-risk',
    priority: 'high',
    description: '매출 상위 20% 품목 재고 상태',
  },
  {
    id: 'TILE-004',
    name: 'SF 대비 당월 누적판매율',
    category: 'supply-risk',
    priority: 'medium',
    description: '판매 과열/부진 품목 확인',
  },
  {
    id: 'TILE-005',
    name: '과거실적 대비 당월 누적판매율',
    category: 'supply-risk',
    priority: 'medium',
    description: '과거 대비 현재 판매 속도 비교',
  },
  {
    id: 'TILE-006',
    name: '과거실적 현황',
    category: 'supply-risk',
    priority: 'low',
    description: '12개월 판매 추이 (참고용)',
  },
  // 판매리스크
  {
    id: 'TILE-007',
    name: '재고 과잉 품목',
    category: 'sales-risk',
    priority: 'medium',
    description: '판매 부진으로 재고 과다 품목',
  },
  {
    id: 'TILE-008',
    name: '유효기간 내 소진 불가 예상 재고',
    category: 'sales-risk',
    priority: 'critical',
    description: '6개월 내 소진 불가 예상 품목',
  },
  {
    id: 'TILE-009',
    name: '유효기간 초과 임박 재고',
    category: 'sales-risk',
    priority: 'high',
    description: '6개월 미만 재고 소진 현황',
  },
  {
    id: 'TILE-010',
    name: '창고별 재고현황',
    category: 'sales-risk',
    priority: 'medium',
    description: '거점별 재고 분포 확인',
  },
];

// 재고일수 색상 기준 (DASHBOARD_CONFIG.TILE_001 참조)
export const INVENTORY_DAYS_THRESHOLDS = {
  critical: DASHBOARD_CONFIG.TILE_001.criticalDays,
  warning: DASHBOARD_CONFIG.TILE_001.warningDays,
  caution: DASHBOARD_CONFIG.TILE_001.maxDays,
};

// 스코어카드 색상 기준 (품목 개수)
export const SCORECARD_THRESHOLDS = {
  critical: 10,
  warning: 5,
};

// 재고 과잉 기준
export const EXCESS_INVENTORY_DAYS = DASHBOARD_CONFIG.TILE_007.excessDays;

// 유효기간 리스크 기준
export const EXPIRATION_RISK_DAYS = DASHBOARD_CONFIG.TILE_008_009.riskDays;
