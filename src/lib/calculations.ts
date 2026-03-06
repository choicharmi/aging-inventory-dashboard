/**
 * 재고/판매 관련 계산 함수들
 */

// 재고일수 계산
export function calculateInventoryDays(
  orderableQty: number,
  avgShipment3m: number
): number {
  if (avgShipment3m === 0) return Infinity;
  const dailyAvg = avgShipment3m / 30;
  return Math.round(orderableQty / dailyAvg);
}

// 월 경과율 계산
export function getMonthProgressRate(date: Date = new Date()): number {
  const day = date.getDate();
  const totalDays = new Date(
    date.getFullYear(),
    date.getMonth() + 1,
    0
  ).getDate();
  return (day / totalDays) * 100;
}

// 월 총 일수
export function getMonthTotalDays(date: Date = new Date()): number {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
}

// SF 대비 누적판매율 계산
export function calculateSalesRateVsSF(
  currentShipment: number,
  salesForecast: number
): number {
  if (salesForecast === 0) return 0;
  return (currentShipment / salesForecast) * 100;
}

// 과거실적 대비 누적판매율 계산
export function calculateSalesRateVsHistory(
  currentShipment: number,
  avgMonthlyShipment: number,
  monthProgressRate: number
): number {
  const expectedShipment = avgMonthlyShipment * (monthProgressRate / 100);
  if (expectedShipment === 0) return 0;
  return (currentShipment / expectedShipment) * 100;
}

// 유효기간 리스크 계산
export interface ExpirationRiskResult {
  remainingDays: number;
  stockQty: number;
  consumableByActual: number;
  consumableBySF: number;
  unconsumedByActual: number;
  unconsumedBySF: number;
  isAtRisk: boolean;
}

export function calculateExpirationRisk(
  stockQty: number,
  remainingDays: number,
  avgMonthlyShipment: number,
  monthlyForecast: number = 0
): ExpirationRiskResult {
  const remainingMonths = remainingDays / 30;

  // 실적 기준 소진 가능량
  const consumableByActual = Math.floor(avgMonthlyShipment * remainingMonths);
  const unconsumedByActual = Math.max(0, stockQty - consumableByActual);

  // SF 기준 소진 가능량
  const consumableBySF = Math.floor(monthlyForecast * remainingMonths);
  const unconsumedBySF = Math.max(0, stockQty - consumableBySF);

  return {
    remainingDays,
    stockQty,
    consumableByActual,
    consumableBySF,
    unconsumedByActual,
    unconsumedBySF,
    isAtRisk: unconsumedByActual > 0,
  };
}

// N개월 평균 계산
export function calculateMonthlyAverage(
  monthlySales: number[],
  months: number
): number {
  const validSales = monthlySales.slice(0, months).filter((v) => v > 0);
  if (validSales.length === 0) return 0;
  return Math.round(validSales.reduce((a, b) => a + b, 0) / validSales.length);
}

// A품목군 계산 (상위 20%)
export function calculateAGradeProducts(
  products: { productCode: string; totalSales: number }[]
): string[] {
  const sorted = [...products].sort((a, b) => b.totalSales - a.totalSales);
  const topCount = Math.ceil(sorted.length * 0.2);
  return sorted.slice(0, topCount).map((p) => p.productCode);
}

// 스코어카드 상태 결정
export function getScoreCardStatus(
  count: number,
  criticalThreshold: number = 10,
  warningThreshold: number = 5
): 'critical' | 'warning' | 'normal' {
  if (count >= criticalThreshold) return 'critical';
  if (count >= warningThreshold) return 'warning';
  return 'normal';
}

// 재고일수에 따른 상태 결정
export function getInventoryDaysStatus(
  days: number
): 'critical' | 'warning' | 'caution' | 'normal' {
  if (days < 7) return 'critical';
  if (days < 15) return 'warning';
  if (days < 30) return 'caution';
  return 'normal';
}

// 숫자 포맷팅 (천 단위 콤마)
export function formatNumber(value: number | null | undefined): string {
  if (value == null) return '-';
  return value.toLocaleString('ko-KR');
}

// 금액 포맷팅 (억 단위)
export function formatAmount(value: number | null | undefined): string {
  if (value == null) return '-';
  if (value >= 100000000) {
    return `${(value / 100000000).toFixed(1)}억`;
  }
  if (value >= 10000) {
    return `${(value / 10000).toFixed(0)}만`;
  }
  return formatNumber(value);
}

// 백분율 포맷팅
export function formatPercent(value: number | null | undefined, decimals: number = 1): string {
  if (value == null) return '-';
  return `${value.toFixed(decimals)}%`;
}
