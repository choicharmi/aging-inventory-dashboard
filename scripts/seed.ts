/**
 * 초기 데이터 로드 스크립트
 * 사용법: npx tsx scripts/seed.ts
 */

import fs from 'fs';
import path from 'path';
import { detectDataSource } from '../src/lib/file-detector';
import type { DataSource } from '../src/lib/file-detector';
import {
  parseInventoryStatus,
  parseBatchInventory,
  parseSalesHistory,
  parseSalesForecast,
} from '../src/lib/excel-parser';

const refDocsPath = path.join(process.cwd(), '..', 'ref-docs');

const DATA_SOURCES: DataSource[] = ['DS-01', 'DS-02', 'DS-03', 'DS-04'];

function findLatestFileByDataSource(
  directoryPath: string,
  dataSource: DataSource
): string | null {
  const entries = fs.readdirSync(directoryPath);
  const candidates: Array<{ name: string; mtimeMs: number }> = [];

  for (const fileName of entries) {
    const lowerName = fileName.toLowerCase();
    if (!lowerName.endsWith('.xlsx') && !lowerName.endsWith('.xls')) continue;

    const detection = detectDataSource(fileName);
    if (detection.dataSource === dataSource) {
      const stats = fs.statSync(path.join(directoryPath, fileName));
      candidates.push({ name: fileName, mtimeMs: stats.mtimeMs });
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return candidates[0].name;
}

async function seed() {
  console.log('🌱 Starting data seed...\n');

  for (const dataSource of DATA_SOURCES) {
    const fileName = findLatestFileByDataSource(refDocsPath, dataSource);

    if (!fileName) {
      console.log(`⚠️  No file found for ${dataSource}`);
      continue;
    }

    const filePath = path.join(refDocsPath, fileName);
    console.log(`📂 Loading ${dataSource}: ${fileName}`);

    try {
      const buffer = fs.readFileSync(filePath);
      let rowCount = 0;

      switch (dataSource) {
        case 'DS-01':
          rowCount = parseInventoryStatus(buffer, fileName);
          break;
        case 'DS-02':
          rowCount = parseSalesHistory(buffer, fileName);
          break;
        case 'DS-03':
          rowCount = parseBatchInventory(buffer, fileName);
          break;
        case 'DS-04':
          rowCount = parseSalesForecast(buffer, fileName);
          break;
      }

      console.log(`   ✅ Loaded ${rowCount} rows\n`);
    } catch (error) {
      console.error(`   ❌ Error: ${error}\n`);
    }
  }

  console.log('✨ Seed completed!');
}

seed();
