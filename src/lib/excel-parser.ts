import * as XLSX from 'xlsx';
import db, { clearTable, recordUpload } from './db';
import { detectHeaderRowIndex } from './file-detector';

// DS-01: 품절현황조회 파싱
// 파일 구조: 행 0은 빈 행, 행 1이 헤더, 행 2부터 데이터
export function parseInventoryStatus(buffer: Buffer, fileName: string): number {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const data = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1 });

  const headerRowIndex = Math.min(
    detectHeaderRowIndex(buffer, 'DS-01', 10),
    Math.max(data.length - 1, 0)
  );
  const headers = (data[headerRowIndex] as string[] | undefined) ?? [];
  const rows = data.slice(headerRowIndex + 1) as unknown[][];

  console.log('DS-01 Headers:', headers.slice(0, 10));

  // 컬럼 인덱스 매핑
  const colIndex = {
    productCode: headers.indexOf('자재'),
    productName: headers.indexOf('자재명'),
    materialType: headers.indexOf('자재 유형'),
    mrpManager: headers.indexOf('MRP 관리자'),
    orderableQtyWithMoving: headers.indexOf('주문가능량(이동포함)'),
    avgShipment3m: headers.indexOf('3개월 평균출하'),
    prevPrevMonthShipment: headers.indexOf('전전월출하'),
    prevMonthShipment: headers.indexOf('전월출하'),
    currentMonthShipment: headers.indexOf('당월출하'),
    currentStock: headers.indexOf('현재고'),
    availableStock: headers.indexOf('가용재고'),
    qualityStock: headers.indexOf('품질재고'),
    holdStock: headers.indexOf('보류재고'),
    orderableQty: headers.indexOf('주문가능량'),
    inventoryDays: headers.indexOf('재고일수'),
  };

  console.log('DS-01 Column indices:', colIndex);

  const today = new Date().toISOString().split('T')[0];

  // 테이블 초기화
  clearTable('inventory_status');

  const insertProduct = db.prepare(`
    INSERT OR REPLACE INTO products (product_code, product_name, material_type, mrp_manager, updated_at)
    VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
  `);

  const insertInventory = db.prepare(`
    INSERT INTO inventory_status (
      product_code, orderable_qty, orderable_qty_with_moving, avg_shipment_3m,
      prev_prev_month_shipment, prev_month_shipment, current_month_shipment,
      current_stock, available_stock, quality_stock, hold_stock, inventory_days, data_date
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertMany = db.transaction((rows: unknown[][]) => {
    let count = 0;
    for (const row of rows) {
      const productCode = String(row[colIndex.productCode] ?? '');
      if (!productCode || productCode === 'undefined' || productCode === 'null') continue;

      const productName = String(row[colIndex.productName] ?? '');
      const materialType = String(row[colIndex.materialType] ?? '');
      const mrpManager = String(row[colIndex.mrpManager] ?? '');

      // 제외 대상 체크 (건기식, 나보타)
      const isExcluded =
        productName.includes('건기식') ||
        mrpManager.includes('나보타') ? 1 : 0;

      insertProduct.run(productCode, productName, materialType, mrpManager);

      if (!isExcluded) {
        insertInventory.run(
          productCode,
          Number(row[colIndex.orderableQty]) || 0,
          Number(row[colIndex.orderableQtyWithMoving]) || 0,
          Number(row[colIndex.avgShipment3m]) || 0,
          Number(row[colIndex.prevPrevMonthShipment]) || 0,
          Number(row[colIndex.prevMonthShipment]) || 0,
          Number(row[colIndex.currentMonthShipment]) || 0,
          Number(row[colIndex.currentStock]) || 0,
          Number(row[colIndex.availableStock]) || 0,
          Number(row[colIndex.qualityStock]) || 0,
          Number(row[colIndex.holdStock]) || 0,
          Number(row[colIndex.inventoryDays]) || 0,
          today
        );
        count++;
      }
    }
    return count;
  });

  const rowCount = insertMany(rows);
  recordUpload(fileName, 'DS-01', rowCount);
  return rowCount;
}

// DS-03: 배치별 창고재고 파싱
// 파일 구조: 행 0, 1은 메모, 행 2가 헤더, 행 3부터 데이터
export function parseBatchInventory(buffer: Buffer, fileName: string): number {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const data = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1 });

  const headerRowIndex = Math.min(
    detectHeaderRowIndex(buffer, 'DS-03', 10),
    Math.max(data.length - 1, 0)
  );
  const headers = (data[headerRowIndex] as string[] | undefined) ?? [];
  const rows = data.slice(headerRowIndex + 1) as unknown[][];

  console.log('DS-03 Headers:', headers.slice(0, 10));

  const colIndex = {
    materialType: headers.indexOf('자재 유형'),
    productCode: headers.indexOf('자재'),
    productName: headers.indexOf('자재 내역'),
    plantCode: headers.indexOf('플랜트'),
    plantName: headers.indexOf('플랜트명'),
    storageLocation: headers.indexOf('저장 위치'),
    storageName: headers.indexOf('저장 위치 내역'),
    batchNumber: headers.indexOf('배치'),
    availableQty: headers.indexOf('가용'),
    availableAmount: headers.indexOf('가용재고 금액'),
    qualityQty: headers.indexOf('품질 검사'),
    holdQty: headers.indexOf('보류 재고'),
    holdAmount: headers.indexOf('보류재고 금액'),
    remainingDays: headers.indexOf('잔여일'),
    remainingMonths: headers.indexOf('잔여월'),
    distributableDays: headers.indexOf('유통가능일'),
    distributableMonths: headers.indexOf('유통가능월'),
    expirationDate: headers.indexOf('배치만료일'),
    batchProductionDate: headers.indexOf('배치생산일'),
  };

  console.log('DS-03 Column indices:', colIndex);

  const today = new Date().toISOString().split('T')[0];

  clearTable('batch_inventory');

  const insertBatch = db.prepare(`
    INSERT INTO batch_inventory (
      product_code, product_name, plant_code, plant_name, storage_location, storage_name,
      batch_number, available_qty, available_amount, quality_qty, hold_qty, hold_amount,
      remaining_days, remaining_months, distributable_days, distributable_months,
      expiration_date, batch_production_date, data_date
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertMany = db.transaction((rows: unknown[][]) => {
    let count = 0;
    for (const row of rows) {
      const productCode = String(row[colIndex.productCode] ?? '');
      if (!productCode || productCode === 'undefined' || productCode === 'null') continue;

      // 날짜 변환
      const parseDate = (value: unknown): string | null => {
        if (!value) return null;
        if (typeof value === 'number') {
          // Excel 날짜 숫자를 Date로 변환
          const date = XLSX.SSF.parse_date_code(value);
          return `${date.y}-${String(date.m).padStart(2, '0')}-${String(date.d).padStart(2, '0')}`;
        }
        if (typeof value === 'string' && value.includes('-')) {
          return value.split(' ')[0];
        }
        return null;
      };

      insertBatch.run(
        productCode,
        String(row[colIndex.productName] ?? ''),
        String(row[colIndex.plantCode] ?? ''),
        String(row[colIndex.plantName] ?? ''),
        String(row[colIndex.storageLocation] ?? ''),
        String(row[colIndex.storageName] ?? ''),
        String(row[colIndex.batchNumber] ?? ''),
        Number(row[colIndex.availableQty]) || 0,
        Number(row[colIndex.availableAmount]) || 0,
        Number(row[colIndex.qualityQty]) || 0,
        Number(row[colIndex.holdQty]) || 0,
        Number(row[colIndex.holdAmount]) || 0,
        Number(row[colIndex.remainingDays]) || 0,
        Number(row[colIndex.remainingMonths]) || 0,
        Number(row[colIndex.distributableDays]) || 0,
        Number(row[colIndex.distributableMonths]) || 0,
        parseDate(row[colIndex.expirationDate]),
        parseDate(row[colIndex.batchProductionDate]),
        today
      );
      count++;
    }
    return count;
  });

  const rowCount = insertMany(rows);
  recordUpload(fileName, 'DS-03', rowCount);
  return rowCount;
}

// DS-02: 청구실적현황 파싱
export function parseSalesHistory(buffer: Buffer, fileName: string): number {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const data = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1 });

  const headerRowIndex = Math.min(
    detectHeaderRowIndex(buffer, 'DS-02', 10),
    Math.max(data.length - 1, 0)
  );
  const headers = (data[headerRowIndex] as string[] | undefined) ?? [];
  const rows = data.slice(headerRowIndex + 1) as unknown[][];

  console.log('DS-02 Headers:', headers);

  const colIndex = {
    yearMonth: headers.indexOf('년월'),
    productCode: headers.indexOf('자재코드'),
    productName: headers.indexOf('자재코드명'),
    salesAmount: headers.indexOf('순매출'),
    salesQty: headers.indexOf('매출수량'),
    netSalesQty: headers.indexOf('순매출수량'),
  };

  console.log('DS-02 Column indices:', colIndex);

  clearTable('sales_history');

  const insertSales = db.prepare(`
    INSERT OR REPLACE INTO sales_history (
      product_code, product_name, year_month, sales_amount, sales_qty, net_sales_qty
    ) VALUES (?, ?, ?, ?, ?, ?)
  `);

  const insertMany = db.transaction((rows: unknown[][]) => {
    let count = 0;
    for (const row of rows) {
      const productCode = String(row[colIndex.productCode] ?? '');
      if (!productCode || productCode === 'undefined' || productCode === 'null') continue;

      insertSales.run(
        productCode,
        String(row[colIndex.productName] ?? ''),
        String(row[colIndex.yearMonth] ?? ''),
        Number(row[colIndex.salesAmount]) || 0,
        Number(row[colIndex.salesQty]) || 0,
        Number(row[colIndex.netSalesQty]) || 0
      );
      count++;
    }
    return count;
  });

  const rowCount = insertMany(rows);
  recordUpload(fileName, 'DS-02', rowCount);
  return rowCount;
}

// DS-04: SF 파싱
// 파일 구조: 행 0~2는 메모, 행 3이 헤더, 행 4부터 데이터
export function parseSalesForecast(buffer: Buffer, fileName: string): number {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const data = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1 });

  const headerRowIndex = Math.min(
    detectHeaderRowIndex(buffer, 'DS-04', 10),
    Math.max(data.length - 1, 0)
  );
  const headers = (data[headerRowIndex] as unknown[] | undefined) ?? [];
  const rows = data.slice(headerRowIndex + 1) as unknown[][];

  console.log('DS-04 Headers:', headers.slice(0, 10));

  // 코드와 제품명 컬럼 찾기
  let codeColIdx = -1;
  let nameColIdx = -1;
  let sfColIdx = -1;

  for (let i = 0; i < headers.length; i++) {
    const val = String(headers[i] ?? '');
    if (val === '코드') codeColIdx = i;
    if (val === '제품명') nameColIdx = i;
    // SF 컬럼 찾기 (2026.01 형식)
    if (val.match(/^\d{4}\.\d{2}$/)) {
      sfColIdx = i;
      break; // 첫 번째 SF 컬럼만 사용
    }
  }

  console.log('DS-04 Column indices:', { codeColIdx, nameColIdx, sfColIdx });

  if (codeColIdx === -1 || sfColIdx === -1) {
    console.error('SF 파일 형식 오류: 필수 컬럼을 찾을 수 없음');
    console.error('Headers:', headers);
    return 0;
  }

  // 현재 년월 추출 (2026.01 -> 202601)
  const sfHeader = String(headers[sfColIdx]);
  const yearMonth = sfHeader.replace('.', '');

  clearTable('sales_forecast');

  const insertForecast = db.prepare(`
    INSERT OR REPLACE INTO sales_forecast (
      product_code, product_name, year_month, forecast_qty
    ) VALUES (?, ?, ?, ?)
  `);

  const insertMany = db.transaction((rows: unknown[][]) => {
    let count = 0;
    for (const row of rows) {
      const productCode = String(row[codeColIdx] ?? '');
      if (!productCode || productCode === 'undefined' || productCode === 'NaN' || productCode === 'null') continue;

      const forecastQty = Number(row[sfColIdx]) || 0;
      if (forecastQty === 0) continue;

      insertForecast.run(
        productCode,
        String(row[nameColIdx] ?? ''),
        yearMonth,
        forecastQty
      );
      count++;
    }
    return count;
  });

  const rowCount = insertMany(rows);
  recordUpload(fileName, 'DS-04', rowCount);
  return rowCount;
}

// DS-05: A품목군 마스터 파싱
export function parseAGradeMaster(buffer: Buffer, fileName: string): number {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const data = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1 });

  const headerRowIndex = Math.min(
    detectHeaderRowIndex(buffer, 'DS-05', 10),
    Math.max(data.length - 1, 0)
  );
  const headers = (data[headerRowIndex] as string[] | undefined) ?? [];
  const rows = data.slice(headerRowIndex + 1) as unknown[][];

  console.log('DS-05 Headers:', headers);

  // 품목코드 컬럼 찾기
  let codeColIdx = headers.findIndex(h => String(h).includes('코드') || String(h).includes('자재'));
  let nameColIdx = headers.findIndex(h => String(h).includes('품목명') || String(h).includes('자재명') || String(h).includes('제품명'));

  if (codeColIdx === -1) codeColIdx = 0;
  if (nameColIdx === -1) nameColIdx = 1;

  clearTable('a_grade_master');

  const insertMaster = db.prepare(`
    INSERT OR REPLACE INTO a_grade_master (product_code, product_name)
    VALUES (?, ?)
  `);

  // 마스터에 등록된 품목들 A등급 표시
  const updateAGrade = db.prepare(`
    UPDATE products SET is_a_grade = 1 WHERE product_code = ?
  `);

  // 먼저 모든 A등급 해제
  db.exec(`UPDATE products SET is_a_grade = 0`);

  const insertMany = db.transaction((rows: unknown[][]) => {
    let count = 0;
    for (const row of rows) {
      const productCode = String(row[codeColIdx] ?? '');
      if (!productCode || productCode === 'undefined' || productCode === 'null') continue;

      insertMaster.run(productCode, String(row[nameColIdx] ?? ''));
      updateAGrade.run(productCode);
      count++;
    }
    return count;
  });

  const rowCount = insertMany(rows);
  recordUpload(fileName, 'DS-05', rowCount);
  return rowCount;
}

// DS-06: 유통가능 기간 예외품목 마스터 파싱
export function parseExpirationException(buffer: Buffer, fileName: string): number {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const data = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1 });

  const headerRowIndex = Math.min(
    detectHeaderRowIndex(buffer, 'DS-06', 10),
    Math.max(data.length - 1, 0)
  );
  const headers = (data[headerRowIndex] as string[] | undefined) ?? [];
  const rows = data.slice(headerRowIndex + 1) as unknown[][];

  console.log('DS-06 Headers:', headers);

  // 컬럼 인덱스 찾기
  let codeColIdx = headers.findIndex(h => String(h).includes('코드') || String(h).includes('자재'));
  let nameColIdx = headers.findIndex(h => String(h).includes('품목명') || String(h).includes('자재명'));
  let daysColIdx = headers.findIndex(h => String(h).includes('일수') || String(h).includes('기간'));
  let reasonColIdx = headers.findIndex(h => String(h).includes('사유') || String(h).includes('비고'));

  if (codeColIdx === -1) codeColIdx = 0;
  if (nameColIdx === -1) nameColIdx = 1;

  clearTable('expiration_exception');

  const insertException = db.prepare(`
    INSERT OR REPLACE INTO expiration_exception (product_code, product_name, exception_days, reason)
    VALUES (?, ?, ?, ?)
  `);

  const insertMany = db.transaction((rows: unknown[][]) => {
    let count = 0;
    for (const row of rows) {
      const productCode = String(row[codeColIdx] ?? '');
      if (!productCode || productCode === 'undefined' || productCode === 'null') continue;

      const exceptionDays = daysColIdx >= 0 ? Number(row[daysColIdx]) || 180 : 180;
      const reason = reasonColIdx >= 0 ? String(row[reasonColIdx] ?? '') : '';

      insertException.run(
        productCode,
        String(row[nameColIdx] ?? ''),
        exceptionDays,
        reason
      );
      count++;
    }
    return count;
  });

  const rowCount = insertMany(rows);
  recordUpload(fileName, 'DS-06', rowCount);
  return rowCount;
}

export function parseOrderStatus(buffer: Buffer, fileName: string): number {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const data = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1 });

  const headerRowIndex = Math.min(
    detectHeaderRowIndex(buffer, 'DS-07', 10),
    Math.max(data.length - 1, 0)
  );
  const headers = (data[headerRowIndex] as string[] | undefined) ?? [];
  const rows = data.slice(headerRowIndex + 1) as unknown[][];

  console.log('DS-07 Headers:', headers.slice(0, 10));
  console.log('DS-07 Row count:', rows.length);

  recordUpload(fileName, 'DS-07', rows.length);
  return rows.length;
}

export function parseExcelFile(
  buffer: Buffer,
  fileName: string,
  dataSource: 'DS-01' | 'DS-02' | 'DS-03' | 'DS-04' | 'DS-05' | 'DS-06' | 'DS-07'
): number {
  switch (dataSource) {
    case 'DS-01':
      return parseInventoryStatus(buffer, fileName);
    case 'DS-02':
      return parseSalesHistory(buffer, fileName);
    case 'DS-03':
      return parseBatchInventory(buffer, fileName);
    case 'DS-04':
      return parseSalesForecast(buffer, fileName);
    case 'DS-05':
      return parseAGradeMaster(buffer, fileName);
    case 'DS-06':
      return parseExpirationException(buffer, fileName);
    case 'DS-07':
      return parseOrderStatus(buffer, fileName);
    default:
      throw new Error(`Unknown data source: ${dataSource}`);
  }
}

export interface PreviewResult {
  headers: string[];
  rows: unknown[][];
  totalRows: number;
  totalCols: number;
  headerRowIndex: number;
}

export function previewExcelFile(
  buffer: Buffer,
  headerRowIndex: number = 0,
  previewRowCount: number = 10
): PreviewResult {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const data = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1 });

  if (data.length === 0) {
    return { headers: [], rows: [], totalRows: 0, totalCols: 0, headerRowIndex };
  }

  const headers = (data[headerRowIndex] as unknown[])?.map(h => String(h ?? '')) || [];
  const dataStartRow = headerRowIndex + 1;
  const allDataRows = data.slice(dataStartRow) as unknown[][];
  const previewRows = allDataRows.slice(0, previewRowCount);

  return {
    headers,
    rows: previewRows,
    totalRows: allDataRows.length,
    totalCols: headers.length,
    headerRowIndex,
  };
}
