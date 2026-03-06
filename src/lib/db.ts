import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

// 데이터 디렉토리 확인 및 생성
const dataDir = path.join(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'dashboard.db');
const db = new Database(dbPath);

// WAL 모드 활성화 (성능 향상)
db.pragma('journal_mode = WAL');

// 테이블 생성
db.exec(`
  -- 품목 마스터
  CREATE TABLE IF NOT EXISTS products (
    product_code TEXT PRIMARY KEY,
    product_name TEXT NOT NULL,
    material_type TEXT,
    mrp_manager TEXT,
    is_excluded INTEGER DEFAULT 0,
    is_a_grade INTEGER DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  -- 재고 현황 (DS-01: 품절현황조회)
  CREATE TABLE IF NOT EXISTS inventory_status (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_code TEXT NOT NULL,
    orderable_qty INTEGER DEFAULT 0,
    orderable_qty_with_moving INTEGER DEFAULT 0,
    avg_shipment_3m INTEGER DEFAULT 0,
    prev_prev_month_shipment INTEGER DEFAULT 0,
    prev_month_shipment INTEGER DEFAULT 0,
    current_month_shipment INTEGER DEFAULT 0,
    current_stock INTEGER DEFAULT 0,
    available_stock INTEGER DEFAULT 0,
    quality_stock INTEGER DEFAULT 0,
    hold_stock INTEGER DEFAULT 0,
    inventory_days REAL DEFAULT 0,
    data_date TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (product_code) REFERENCES products(product_code)
  );

  -- 배치별 창고재고 (DS-03)
  CREATE TABLE IF NOT EXISTS batch_inventory (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_code TEXT NOT NULL,
    product_name TEXT,
    plant_code TEXT,
    plant_name TEXT,
    storage_location TEXT,
    storage_name TEXT,
    batch_number TEXT,
    available_qty INTEGER DEFAULT 0,
    available_amount REAL DEFAULT 0,
    quality_qty INTEGER DEFAULT 0,
    hold_qty INTEGER DEFAULT 0,
    hold_amount REAL DEFAULT 0,
    remaining_days INTEGER,
    remaining_months REAL,
    distributable_days INTEGER,
    distributable_months REAL,
    expiration_date TEXT,
    batch_production_date TEXT,
    data_date TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  -- 과거 실적 (DS-02: 청구실적현황)
  CREATE TABLE IF NOT EXISTS sales_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_code TEXT NOT NULL,
    product_name TEXT,
    year_month TEXT NOT NULL,
    sales_amount REAL DEFAULT 0,
    sales_qty INTEGER DEFAULT 0,
    net_sales_qty REAL DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(product_code, year_month)
  );

  -- 판매 예측 (DS-04: SF)
  CREATE TABLE IF NOT EXISTS sales_forecast (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_code TEXT NOT NULL,
    product_name TEXT,
    year_month TEXT NOT NULL,
    forecast_qty INTEGER DEFAULT 0,
    actual_qty INTEGER DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(product_code, year_month)
  );

  -- A품목군 마스터 (DS-05)
  CREATE TABLE IF NOT EXISTS a_grade_master (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_code TEXT NOT NULL UNIQUE,
    product_name TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  -- 유통가능 기간 예외품목 마스터 (DS-06)
  CREATE TABLE IF NOT EXISTS expiration_exception (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_code TEXT NOT NULL UNIQUE,
    product_name TEXT,
    exception_days INTEGER DEFAULT 180,
    reason TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  -- 데이터 업로드 이력
  CREATE TABLE IF NOT EXISTS upload_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    file_name TEXT NOT NULL,
    data_source TEXT NOT NULL,
    row_count INTEGER,
    upload_date TEXT DEFAULT CURRENT_TIMESTAMP,
    status TEXT DEFAULT 'completed'
  );

  -- 인덱스 생성
  CREATE INDEX IF NOT EXISTS idx_inventory_product ON inventory_status(product_code);
  CREATE INDEX IF NOT EXISTS idx_inventory_days ON inventory_status(inventory_days);
  CREATE INDEX IF NOT EXISTS idx_batch_product ON batch_inventory(product_code);
  CREATE INDEX IF NOT EXISTS idx_batch_remaining ON batch_inventory(remaining_days);
  CREATE INDEX IF NOT EXISTS idx_sales_history_product ON sales_history(product_code);
  CREATE INDEX IF NOT EXISTS idx_sales_forecast_product ON sales_forecast(product_code);
`);

export default db;

// 헬퍼 함수들
export function clearTable(tableName: string) {
  db.exec(`DELETE FROM ${tableName}`);
}

export function getLastUpload(dataSource: string) {
  return db.prepare(`
    SELECT * FROM upload_history
    WHERE data_source = ?
    ORDER BY upload_date DESC
    LIMIT 1
  `).get(dataSource);
}

export function recordUpload(fileName: string, dataSource: string, rowCount: number) {
  return db.prepare(`
    INSERT INTO upload_history (file_name, data_source, row_count)
    VALUES (?, ?, ?)
  `).run(fileName, dataSource, rowCount);
}
