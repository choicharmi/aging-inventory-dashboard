import * as XLSX from 'xlsx';

export type DataSource = 'DS-01' | 'DS-02' | 'DS-03' | 'DS-04' | 'DS-05' | 'DS-06' | 'DS-07';

export interface DetectionResult {
  dataSource: DataSource | null;
  dataSourceName: string;
  confidence: 'high' | 'medium' | 'low';
  description: string;
}

const FILE_PATTERNS: Record<DataSource, { patterns: string[]; name: string; description: string }> = {
  'DS-01': {
    patterns: ['품절현황', '실시간 판매'],
    name: '품절현황조회',
    description: '재고 및 출하 현황 데이터',
  },
  'DS-02': {
    patterns: ['청구실적', '과거실적'],
    name: '청구실적현황',
    description: '월별 판매 실적 데이터',
  },
  'DS-03': {
    patterns: ['배치별', '창고재고'],
    name: '배치별창고재고',
    description: '배치/창고별 재고 및 유효기간',
  },
  'DS-04': {
    patterns: ['SF', '판매예측'],
    name: 'SF (판매예측)',
    description: '당월 판매 예측 데이터',
  },
  'DS-05': {
    patterns: ['A품목', 'A등급', '상위품목'],
    name: 'A품목군 마스터',
    description: '매출 상위 20% 품목 리스트',
  },
  'DS-06': {
    patterns: ['유통예외', '예외품목', '유효기간예외'],
    name: '유통예외품목 마스터',
    description: '유효기간 예외 적용 품목',
  },
  'DS-07': {
    patterns: ['오더현황', '당월실적'],
    name: '오더현황조회',
    description: '당월 오더/판매 건별 데이터',
  },
};

export const COLUMN_MAPPINGS: Record<DataSource, Record<string, string>> = {
  'DS-01': {
    '자재': 'product_code',
    '자재명': 'product_name',
    '자재 유형': 'material_type',
    'MRP 관리자': 'mrp_manager',
    '주문가능량': 'orderable_qty',
    '주문가능량(이동포함)': 'orderable_qty_with_moving',
    '3개월 평균출하': 'avg_shipment_3m',
    '전전월출하': 'prev_prev_month_shipment',
    '전월출하': 'prev_month_shipment',
    '당월출하': 'current_month_shipment',
    '현재고': 'current_stock',
    '가용재고': 'available_stock',
    '품질재고': 'quality_stock',
    '보류재고': 'hold_stock',
    '재고일수': 'inventory_days',
  },
  'DS-02': {
    '년월': 'year_month',
    '자재코드': 'product_code',
    '자재코드명': 'product_name',
    '순매출': 'sales_amount',
    '매출수량': 'sales_qty',
    '순매출수량': 'net_sales_qty',
  },
  'DS-03': {
    '자재 유형': 'material_type',
    '자재': 'product_code',
    '자재 내역': 'product_name',
    '플랜트': 'plant_code',
    '플랜트명': 'plant_name',
    '저장 위치': 'storage_location',
    '저장 위치 내역': 'storage_name',
    '배치': 'batch_number',
    '가용': 'available_qty',
    '가용재고 금액': 'available_amount',
    '품질 검사': 'quality_qty',
    '보류 재고': 'hold_qty',
    '보류재고 금액': 'hold_amount',
    '잔여일': 'remaining_days',
    '잔여월': 'remaining_months',
    '유통가능일': 'distributable_days',
    '유통가능월': 'distributable_months',
    '배치만료일': 'expiration_date',
    '배치생산일': 'batch_production_date',
  },
  'DS-04': {
    '코드': 'product_code',
    '제품명': 'product_name',
  },
  'DS-05': {
    '코드': 'product_code',
    '자재': 'product_code',
    '품목명': 'product_name',
    '자재명': 'product_name',
    '제품명': 'product_name',
  },
  'DS-06': {
    '코드': 'product_code',
    '자재': 'product_code',
    '품목명': 'product_name',
    '자재명': 'product_name',
    '일수': 'exception_days',
    '기간': 'exception_days',
    '사유': 'reason',
    '비고': 'reason',
  },
  'DS-07': {
    '자재': 'product_code',
    '품목 내역': 'product_name',
    '판매 문서': 'sales_document',
    '판매처': 'customer_code',
    '판매처명': 'customer_name',
    '인도처': 'delivery_code',
    '인도처명': 'delivery_name',
    '채널': 'channel_code',
    '채널명': 'channel_name',
    '오더 수량': 'order_qty',
    '미출고수량': 'undelivered_qty',
    'Net금액': 'net_amount',
    '증빙일': 'document_date',
    '플랜트': 'plant_code',
  },
};

export function detectDataSource(fileName: string): DetectionResult {
  const candidates = detectAllDataSources(fileName);
  return candidates.length > 0 ? candidates[0] : {
    dataSource: null,
    dataSourceName: '알 수 없음',
    confidence: 'low',
    description: '파일 형식을 자동으로 감지할 수 없습니다. 수동으로 선택해주세요.',
  };
}

function hasDatePatternInFileName(fileName: string): boolean {
  return /\d{4}\.\d{2}/.test(fileName);
}

export function detectAllDataSources(fileName: string): DetectionResult[] {
  const normalizedName = fileName.normalize('NFC').toLowerCase();
  const results: (DetectionResult & { matchCount: number })[] = [];
  
  for (const [ds, config] of Object.entries(FILE_PATTERNS)) {
    let matchedPatterns = config.patterns.filter(pattern => 
      normalizedName.includes(pattern.toLowerCase())
    );

    if (ds === 'DS-04' && matchedPatterns.length > 0 && hasDatePatternInFileName(fileName)) {
      matchedPatterns = [...matchedPatterns, 'date-pattern'];
    }
    
    if (matchedPatterns.length > 0) {
      const confidence = matchedPatterns.length >= 2 ? 'high' : 
                        matchedPatterns.length === 1 ? 'medium' : 'low';
      
      results.push({
        dataSource: ds as DataSource,
        dataSourceName: config.name,
        confidence,
        description: config.description,
        matchCount: matchedPatterns.length,
      });
    }
  }
  
  return results
    .sort((a, b) => b.matchCount - a.matchCount)
    .map(({ matchCount, ...rest }) => rest);
}

export function getColumnMapping(
  dataSource: DataSource,
  excelHeaders: string[]
): { excelColumn: string; dbColumn: string; matched: boolean }[] {
  const mapping = COLUMN_MAPPINGS[dataSource] || {};
  
  return excelHeaders.map(header => {
    const normalizedHeader = header.trim();
    const dbColumn = mapping[normalizedHeader];
    
    return {
      excelColumn: normalizedHeader,
      dbColumn: dbColumn || '-',
      matched: !!dbColumn,
    };
  });
}

const REQUIRED_COLUMNS: Partial<Record<DataSource, string[]>> = {
  'DS-01': ['주문가능량', '3개월 평균출하', '재고일수'],
  'DS-03': ['배치', '잔여일', '배치만료일'],
  'DS-07': ['판매 문서', '오더 수량'],
};

function hasDateColumnForSF(headers: string[]): boolean {
  return headers.some(h => /^\d{4}\.\d{2}$/.test(h.trim()));
}

export function detectHeaderRowIndex(
  buffer: Buffer,
  dataSource: DataSource,
  maxSearchRows: number = 10
): number {
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const data = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1 });

  if (data.length === 0) {
    return getHeaderRowIndex(dataSource);
  }

  const requiredColumns = REQUIRED_COLUMNS[dataSource] || [];
  const mappingKeys = Object.keys(COLUMN_MAPPINGS[dataSource] || {});
  const searchColumns = requiredColumns.length > 0 ? requiredColumns : mappingKeys.slice(0, 3);

  if (searchColumns.length === 0) {
    return getHeaderRowIndex(dataSource);
  }

  const searchRange = Math.min(maxSearchRows, data.length);
  for (let rowIdx = 0; rowIdx < searchRange; rowIdx++) {
    const row = data[rowIdx] as unknown[];
    if (!row || row.length === 0) continue;

    const rowHeaders = row.map(h => String(h ?? '').trim().normalize('NFC'));
    let matchedCount = searchColumns.filter(col =>
      rowHeaders.includes(col.normalize('NFC'))
    ).length;
    let expectedCount = searchColumns.length;

    if (dataSource === 'DS-04') {
      expectedCount += 1;
      if (hasDateColumnForSF(rowHeaders)) {
        matchedCount += 1;
      }
    }

    const matchRatio = matchedCount / expectedCount;
    if (matchRatio >= 0.5) {
      return rowIdx;
    }
  }

  return getHeaderRowIndex(dataSource);
}

export function detectByColumns(headers: string[]): DetectionResult[] {
  const normalizedHeaders = headers.map(h => h.trim().normalize('NFC'));
  const results: (DetectionResult & { matchCount: number; matchRatio: number })[] = [];
  
  for (const [ds, mapping] of Object.entries(COLUMN_MAPPINGS)) {
    const dataSource = ds as DataSource;
    const mappingKeys = Object.keys(mapping);
    const matchedCount = mappingKeys.filter(key => 
      normalizedHeaders.includes(key.normalize('NFC'))
    ).length;
    
    if (dataSource === 'DS-04') {
      if (!hasDateColumnForSF(headers)) continue;
    }
    
    if (dataSource === 'DS-05' && hasDateColumnForSF(headers)) {
      continue;
    }
    
    const requiredCols = REQUIRED_COLUMNS[dataSource];
    if (requiredCols) {
      const hasRequired = requiredCols.some(col => 
        normalizedHeaders.includes(col.normalize('NFC'))
      );
      if (!hasRequired) continue;
    }
    
    if (matchedCount >= 2) {
      const config = FILE_PATTERNS[dataSource];
      const matchRatio = matchedCount / mappingKeys.length;
      
      results.push({
        dataSource,
        dataSourceName: config.name,
        confidence: matchRatio >= 0.5 ? 'high' : matchRatio >= 0.3 ? 'medium' : 'low',
        description: config.description,
        matchCount: matchedCount,
        matchRatio,
      });
    }
  }
  
  return results
    .sort((a, b) => b.matchCount - a.matchCount)
    .map(({ matchCount, matchRatio, ...rest }) => rest);
}

export function detectAllCandidates(
  fileName: string,
  headers: string[]
): DetectionResult[] {
  const byFilename = detectAllDataSources(fileName);
  const byColumns = detectByColumns(headers);
  
  const seen = new Set<string>();
  const combined: DetectionResult[] = [];
  
  for (const result of byFilename) {
    if (result.dataSource && !seen.has(result.dataSource)) {
      seen.add(result.dataSource);
      combined.push(result);
    }
  }
  
  for (const result of byColumns) {
    if (result.dataSource && !seen.has(result.dataSource)) {
      seen.add(result.dataSource);
      combined.push(result);
    }
  }
  
  return combined;
}

// 엑셀 파일 구조가 데이터 소스별로 다름 (행 0부터 시작하는 인덱스)
// DS-01: 행0 빈칸, 행1 헤더 / DS-03: 행0-1 메모, 행2 헤더 / DS-04: 행0-2 메모, 행3 헤더
export function getHeaderRowIndex(dataSource: DataSource): number {
  switch (dataSource) {
    case 'DS-01': return 1;
    case 'DS-02': return 0;
    case 'DS-03': return 2;
    case 'DS-04': return 3;
    case 'DS-05': return 0;
    case 'DS-06': return 0;
    case 'DS-07': return 1;
    default: return 0;
  }
}

export function getAllDataSources(): { id: DataSource; name: string; description: string }[] {
  return Object.entries(FILE_PATTERNS).map(([id, config]) => ({
    id: id as DataSource,
    name: config.name,
    description: config.description,
  }));
}
