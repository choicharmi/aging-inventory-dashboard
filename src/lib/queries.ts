import db from './db';
import { DASHBOARD_CONFIG, EXPIRATION_RISK_DAYS, EXCESS_INVENTORY_DAYS } from '@/constants/tiles';

// TILE-001: 재고회전일 30일 미만 품목
export function getTile001Data(maxDays: number = DASHBOARD_CONFIG.TILE_001.maxDays) {
  const stmt = db.prepare(`
    SELECT
      i.product_code as productCode,
      p.product_name as productName,
      i.inventory_days as inventoryDays,
      i.orderable_qty as orderableQty,
      i.avg_shipment_3m as avgShipment3m,
      i.prev_month_shipment as prevMonthShipment,
      i.current_month_shipment as currentMonthShipment
    FROM inventory_status i
    JOIN products p ON i.product_code = p.product_code
    WHERE i.prev_month_shipment > 0
      AND i.inventory_days > 0
      AND i.inventory_days < ?
      AND p.is_excluded = 0
    ORDER BY i.inventory_days ASC
  `);

  const items = stmt.all(maxDays);
  return {
    count: items.length,
    items,
    config: { maxDays },
  };
}

// TILE-002: 재고회전일 30~60일 미만 품목
export function getTile002Data(
  minDays: number = DASHBOARD_CONFIG.TILE_002.minDays,
  maxDays: number = DASHBOARD_CONFIG.TILE_002.maxDays
) {
  const stmt = db.prepare(`
    SELECT
      i.product_code as productCode,
      p.product_name as productName,
      i.inventory_days as inventoryDays,
      i.orderable_qty as orderableQty,
      i.avg_shipment_3m as avgShipment3m,
      i.prev_month_shipment as prevMonthShipment,
      i.current_month_shipment as currentMonthShipment,
      COALESCE(
        (SELECT SUM(sales_amount) FROM sales_history WHERE product_code = i.product_code),
        0
      ) as totalSales
    FROM inventory_status i
    JOIN products p ON i.product_code = p.product_code
    WHERE i.prev_month_shipment > 0
      AND i.inventory_days >= ?
      AND i.inventory_days < ?
      AND p.is_excluded = 0
    ORDER BY i.inventory_days ASC
  `);

  const items = stmt.all(minDays, maxDays);
  return {
    count: items.length,
    items,
    config: { minDays, maxDays },
  };
}

// TILE-003: 매출 A품목군 (상위 N%)
export function getTile003Data(topPercent: number = DASHBOARD_CONFIG.TILE_003.topPercent) {
  updateAGradeProducts(topPercent);

  const stmt = db.prepare(`
    SELECT
      i.product_code as productCode,
      p.product_name as productName,
      i.inventory_days as inventoryDays,
      i.orderable_qty as orderableQty,
      i.avg_shipment_3m as avgShipment3m,
      i.current_month_shipment as currentMonthShipment,
      COALESCE(
        (SELECT SUM(sales_amount) FROM sales_history WHERE product_code = i.product_code),
        0
      ) as totalSales
    FROM inventory_status i
    JOIN products p ON i.product_code = p.product_code
    WHERE p.is_a_grade = 1
      AND p.is_excluded = 0
    ORDER BY totalSales DESC
  `);

  const items = stmt.all();
  return {
    count: items.length,
    items,
    config: { topPercent: topPercent * 100 },
  };
}

function updateAGradeProducts(topPercent: number = 0.2) {
  db.exec(`UPDATE products SET is_a_grade = 0`);

  const stmt = db.prepare(`
    SELECT product_code
    FROM (
      SELECT
        i.product_code,
        COALESCE(SUM(sh.sales_amount), 0) as total_sales
      FROM inventory_status i
      LEFT JOIN sales_history sh ON i.product_code = sh.product_code
      JOIN products p ON i.product_code = p.product_code
      WHERE p.is_excluded = 0
      GROUP BY i.product_code
      ORDER BY total_sales DESC
    )
    LIMIT (SELECT CAST(COUNT(DISTINCT product_code) * ? AS INTEGER) FROM inventory_status)
  `);

  const topProducts = stmt.all(topPercent) as { product_code: string }[];

  if (topProducts.length > 0) {
    const placeholders = topProducts.map(() => '?').join(',');
    const updateStmt = db.prepare(
      `UPDATE products SET is_a_grade = 1 WHERE product_code IN (${placeholders})`
    );
    updateStmt.run(...topProducts.map((p) => p.product_code));
  }
}

// TILE-004: SF 대비 당월 누적판매율
export function getTile004Data() {
  const stmt = db.prepare(`
    SELECT
      i.product_code as productCode,
      p.product_name as productName,
      i.current_month_shipment as currentMonthShipment,
      sf.forecast_qty as forecastQty,
      CASE
        WHEN sf.forecast_qty > 0
        THEN ROUND(CAST(i.current_month_shipment AS REAL) / sf.forecast_qty * 100, 1)
        ELSE 0
      END as salesRate
    FROM inventory_status i
    JOIN products p ON i.product_code = p.product_code
    LEFT JOIN sales_forecast sf ON i.product_code = sf.product_code
    WHERE sf.forecast_qty > 0
      AND p.is_excluded = 0
    ORDER BY salesRate DESC
  `);

  const rows = stmt.all() as Array<{
    productCode: string;
    productName: string;
    currentMonthShipment: number;
    forecastQty: number;
    salesRate: number;
  }>;

  const today = new Date();
  const dayOfMonth = today.getDate();
  const daysInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  const monthProgressRate = (dayOfMonth / daysInMonth) * 100;

  const items = rows.map((row) => ({
    ...row,
    diffFromProgress: Math.round((row.salesRate - monthProgressRate) * 10) / 10,
    status: row.salesRate > monthProgressRate + 20 ? 'overheated' 
          : row.salesRate < monthProgressRate - 20 ? 'slump' 
          : 'normal',
  }));

  return {
    monthProgressRate: Math.round(monthProgressRate * 10) / 10,
    currentDay: dayOfMonth,
    totalDays: daysInMonth,
    count: items.length,
    items,
  };
}

// TILE-005: 과거실적 대비 당월 누적판매율
export function getTile005Data(displayLimit: number = 50) {
  const stmt = db.prepare(`
    SELECT
      i.product_code as productCode,
      p.product_name as productName,
      i.current_month_shipment as currentMonthShipment,
      i.avg_shipment_3m as avgShipment3m,
      COALESCE(
        (SELECT AVG(net_sales_qty) 
         FROM (SELECT net_sales_qty FROM sales_history 
               WHERE product_code = i.product_code 
               ORDER BY year_month DESC LIMIT 6)),
        0
      ) as avgSales6m,
      COALESCE(
        (SELECT AVG(net_sales_qty) FROM sales_history WHERE product_code = i.product_code),
        0
      ) as avgSales12m
    FROM inventory_status i
    JOIN products p ON i.product_code = p.product_code
    WHERE i.current_month_shipment > 0
      AND p.is_excluded = 0
    ORDER BY i.current_month_shipment DESC
    LIMIT ?
  `);

  const rows = stmt.all(displayLimit) as Array<{
    productCode: string;
    productName: string;
    currentMonthShipment: number;
    avgShipment3m: number;
    avgSales6m: number;
    avgSales12m: number;
  }>;

  const today = new Date();
  const dayOfMonth = today.getDate();
  const daysInMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  const monthProgressRate = (dayOfMonth / daysInMonth) * 100;

  // avgShipment3m은 이미 월평균 값임
  const items = rows.map((row) => {
    const monthly3m = row.avgShipment3m;
    const monthly6m = row.avgSales6m;
    const monthly12m = row.avgSales12m;

    const expected3m = monthly3m * (monthProgressRate / 100);
    const expected6m = monthly6m * (monthProgressRate / 100);
    const expected12m = monthly12m * (monthProgressRate / 100);

    const salesRate3m = expected3m > 0 ? (row.currentMonthShipment / expected3m) * 100 : 0;
    const salesRate6m = expected6m > 0 ? (row.currentMonthShipment / expected6m) * 100 : 0;
    const salesRate12m = expected12m > 0 ? (row.currentMonthShipment / expected12m) * 100 : 0;

    return {
      ...row,
      salesRate3m: Math.round(salesRate3m * 10) / 10,
      salesRate6m: Math.round(salesRate6m * 10) / 10,
      salesRate12m: Math.round(salesRate12m * 10) / 10,
      diff3m: Math.round((salesRate3m - 100) * 10) / 10,
      diff6m: Math.round((salesRate6m - 100) * 10) / 10,
      diff12m: Math.round((salesRate12m - 100) * 10) / 10,
    };
  });

  return {
    monthProgressRate: Math.round(monthProgressRate * 10) / 10,
    currentDay: dayOfMonth,
    totalDays: daysInMonth,
    count: items.length,
    items,
    config: { displayLimit },
  };
}

// TILE-006: 과거실적 현황 (품목별)
export function getTile006Data(productCode?: string) {
  if (!productCode) {
    // 전체 월별 추이
    const stmt = db.prepare(`
      SELECT
        year_month as yearMonth,
        SUM(net_sales_qty) as totalQty
      FROM sales_history
      GROUP BY year_month
      ORDER BY year_month DESC
      LIMIT 12
    `);
    const monthlyData = stmt.all() as Array<{ yearMonth: string; totalQty: number }>;

    return {
      productCode: null,
      productName: '전체',
      monthlyData: monthlyData.reverse(),
      avg3m: monthlyData.slice(-3).reduce((sum, d) => sum + d.totalQty, 0) / 3,
      avg6m: monthlyData.slice(-6).reduce((sum, d) => sum + d.totalQty, 0) / 6,
      avg12m: monthlyData.reduce((sum, d) => sum + d.totalQty, 0) / monthlyData.length,
    };
  }

  // 특정 품목의 월별 추이
  const stmt = db.prepare(`
    SELECT
      year_month as yearMonth,
      net_sales_qty as salesQty
    FROM sales_history
    WHERE product_code = ?
    ORDER BY year_month DESC
    LIMIT 12
  `);
  const monthlyData = stmt.all(productCode) as Array<{ yearMonth: string; salesQty: number }>;

  const productStmt = db.prepare(`SELECT product_name FROM products WHERE product_code = ?`);
  const product = productStmt.get(productCode) as { product_name: string } | undefined;

  const reversedData = monthlyData.reverse();
  return {
    productCode,
    productName: product?.product_name || productCode,
    monthlyData: reversedData.map((d) => ({ yearMonth: d.yearMonth, totalQty: d.salesQty })),
    avg3m: reversedData.slice(-3).reduce((sum, d) => sum + d.salesQty, 0) / Math.min(3, reversedData.length),
    avg6m: reversedData.slice(-6).reduce((sum, d) => sum + d.salesQty, 0) / Math.min(6, reversedData.length),
    avg12m: reversedData.reduce((sum, d) => sum + d.salesQty, 0) / reversedData.length || 0,
  };
}

// TILE-007: 재고 과잉 품목
export function getTile007Data(
  excessDays: number = DASHBOARD_CONFIG.TILE_007.excessDays,
  displayLimit: number = DASHBOARD_CONFIG.TILE_007.displayLimit
) {
  const stmt = db.prepare(`
    SELECT
      i.product_code as productCode,
      p.product_name as productName,
      i.inventory_days as inventoryDays,
      i.orderable_qty as orderableQty,
      i.avg_shipment_3m as avgShipment3m,
      CASE
        WHEN i.avg_shipment_3m > 0
        THEN ROUND(CAST(i.orderable_qty AS REAL) / i.avg_shipment_3m, 1)
        ELSE 0
      END as monthsOfStock
    FROM inventory_status i
    JOIN products p ON i.product_code = p.product_code
    WHERE i.inventory_days > ?
      AND p.is_excluded = 0
    ORDER BY i.inventory_days DESC
    LIMIT ?
  `);

  const items = stmt.all(excessDays, displayLimit);
  return {
    count: items.length,
    items,
    config: { excessDays, displayLimit },
  };
}

// TILE-008: 유효기간 내 소진 불가 예상 재고
export function getTile008Data(riskDays: number = DASHBOARD_CONFIG.TILE_008_009.riskDays) {
  const stmt = db.prepare(`
    SELECT
      b.product_code as productCode,
      b.product_name as productName,
      b.batch_number as batchNumber,
      b.remaining_days as remainingDays,
      b.available_qty as stockQty,
      b.available_amount as stockAmount,
      COALESCE(i.avg_shipment_3m, 0) as avgShipment3m,
      COALESCE(sf.forecast_qty, 0) as forecastQty,
      COALESCE(ee.exception_days, ?) as exceptionDays
    FROM batch_inventory b
    LEFT JOIN inventory_status i ON b.product_code = i.product_code
    LEFT JOIN sales_forecast sf ON b.product_code = sf.product_code
    LEFT JOIN products p ON b.product_code = p.product_code
    LEFT JOIN expiration_exception ee ON b.product_code = ee.product_code
    WHERE b.remaining_days > 0
      AND b.remaining_days <= COALESCE(ee.exception_days, ?)
      AND b.available_qty > 0
      AND (p.is_excluded = 0 OR p.is_excluded IS NULL)
    ORDER BY b.remaining_days ASC
  `);

  const rows = stmt.all(riskDays, riskDays) as Array<{
    productCode: string;
    productName: string;
    batchNumber: string;
    remainingDays: number;
    stockQty: number;
    stockAmount: number;
    avgShipment3m: number;
    forecastQty: number;
    exceptionDays: number;
  }>;

  // avgShipment3m은 이미 월평균 값임
  const items = rows.map((row) => {
    const remainingMonths = row.remainingDays / 30;
    const monthlyAvg = row.avgShipment3m;
    const consumableByActual = Math.floor(monthlyAvg * remainingMonths);
    const consumableBySF = Math.floor(row.forecastQty * remainingMonths);
    const unconsumedByActual = Math.max(0, row.stockQty - consumableByActual);
    const unconsumedBySF = Math.max(0, row.stockQty - consumableBySF);

    // 금액 계산 (재고금액 기준 비율)
    const unitPrice = row.stockQty > 0 ? row.stockAmount / row.stockQty : 0;
    const unconsumedAmountByActual = unconsumedByActual * unitPrice;
    const unconsumedAmountBySF = unconsumedBySF * unitPrice;

    return {
      ...row,
      consumableByActual,
      consumableBySF,
      unconsumedByActual,
      unconsumedBySF,
      unconsumedAmountByActual,
      unconsumedAmountBySF,
    };
  });

  const riskItems = items.filter((item) => item.unconsumedByActual > 0);

  return {
    totalRiskAmount: riskItems.reduce((sum, item) => sum + item.unconsumedAmountByActual, 0),
    totalUnconsumedQty: riskItems.reduce((sum, item) => sum + item.unconsumedByActual, 0),
    riskProductCount: new Set(riskItems.map((item) => item.productCode)).size,
    items: riskItems,
    config: { riskDays },
  };
}

// TILE-009: 유효기간 초과 임박 재고
export function getTile009Data(riskDays: number = DASHBOARD_CONFIG.TILE_008_009.riskDays) {
  const stmt = db.prepare(`
    SELECT
      b.product_code as productCode,
      b.product_name as productName,
      b.batch_number as batchNumber,
      b.storage_name as storageName,
      b.remaining_days as remainingDays,
      b.available_qty as stockQty,
      b.available_amount as stockAmount,
      b.expiration_date as expirationDate,
      COALESCE(ee.exception_days, ?) as exceptionDays
    FROM batch_inventory b
    LEFT JOIN products p ON b.product_code = p.product_code
    LEFT JOIN expiration_exception ee ON b.product_code = ee.product_code
    WHERE b.remaining_days > 0
      AND b.remaining_days < COALESCE(ee.exception_days, ?)
      AND b.available_qty > 0
      AND (p.is_excluded = 0 OR p.is_excluded IS NULL)
    ORDER BY b.remaining_days ASC
  `);

  const items = stmt.all(riskDays, riskDays);

  const totalQty = (items as Array<{ stockQty: number }>).reduce(
    (sum, item) => sum + item.stockQty,
    0
  );
  const totalAmount = (items as Array<{ stockAmount: number }>).reduce(
    (sum, item) => sum + item.stockAmount,
    0
  );

  return {
    totalQty,
    totalAmount,
    count: items.length,
    items,
    config: { riskDays },
  };
}

// TILE-010: 창고별 재고현황 (재고일수 N일 미만 품목 대상)
export function getTile010Data(
  targetDays: number = DASHBOARD_CONFIG.TILE_010.targetInventoryDays
) {
  const stmt = db.prepare(`
    SELECT
      b.storage_name as storageName,
      COUNT(DISTINCT b.product_code) as productCount,
      SUM(b.available_qty) as totalQty,
      SUM(b.available_amount) as totalAmount
    FROM batch_inventory b
    JOIN inventory_status i ON b.product_code = i.product_code
    LEFT JOIN products p ON b.product_code = p.product_code
    WHERE i.inventory_days < ?
      AND i.inventory_days > 0
      AND b.available_qty > 0
      AND (p.is_excluded = 0 OR p.is_excluded IS NULL)
    GROUP BY b.storage_name
    ORDER BY totalQty DESC
  `);

  const items = stmt.all(targetDays);
  const totalQty = (items as Array<{ totalQty: number }>).reduce(
    (sum, item) => sum + item.totalQty,
    0
  );

  return {
    count: items.length,
    items: (items as Array<{ storageName: string; totalQty: number }>).map((item) => ({
      ...item,
      percentage: totalQty > 0 ? ((item.totalQty / totalQty) * 100).toFixed(1) : 0,
    })),
    config: { targetDays },
  };
}

// 대시보드 요약 데이터
export function getDashboardSummary() {
  const tile001 = getTile001Data();
  const tile002 = getTile002Data();
  const tile003 = getTile003Data();
  const tile007 = getTile007Data();
  const tile008 = getTile008Data();
  const tile009 = getTile009Data();

  return {
    'TILE-001': {
      count: tile001.count,
      status: tile001.count >= 10 ? 'critical' : tile001.count >= 5 ? 'warning' : 'normal',
    },
    'TILE-002': {
      count: tile002.count,
      status: tile002.count >= 50 ? 'warning' : 'normal',
    },
    'TILE-003': {
      count: tile003.count,
      status: 'normal',
    },
    'TILE-004': {
      count: 0, // SF 데이터 필요
      status: 'normal',
    },
    'TILE-005': {
      count: 0,
      status: 'normal',
    },
    'TILE-006': {
      count: 0,
      status: 'normal',
    },
    'TILE-007': {
      count: tile007.count,
      status: tile007.count >= 20 ? 'warning' : 'normal',
    },
    'TILE-008': {
      count: tile008.riskProductCount,
      status: tile008.riskProductCount >= 10 ? 'critical' : tile008.riskProductCount >= 5 ? 'warning' : 'normal',
    },
    'TILE-009': {
      count: tile009.count,
      status: tile009.count >= 50 ? 'warning' : 'normal',
    },
    'TILE-010': {
      count: 0,
      status: 'normal',
    },
  };
}
