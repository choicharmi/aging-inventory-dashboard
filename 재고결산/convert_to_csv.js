const path = require('path');
const xlsx = require('xlsx');
const fs = require('fs');

const dir = 'C:/Users/User/Desktop/5. DCM/재고결산';

// === Convert FILE 2 (main raw data) to CSV ===
console.log('Loading ETC 상품 결산 내역...');
const f2 = '복사본 □ETC 상품 결산 내역(2023-2025)_20260116.xlsx';
const wb2 = xlsx.readFile(path.join(dir, f2));

// Sheet 1: 로우(상품전체) - main data
const wsRaw = wb2.Sheets['로우(상품전체)'];
const rawData = xlsx.utils.sheet_to_json(wsRaw, { header: 1, defval: '' });
// Only keep columns we need (0-83, skip empty cols 84-95)
const headers = rawData[0].slice(0, 84);
const dataRows = rawData.slice(1).map(r => r.slice(0, 84));

// Convert to CSV
const csvLines = [headers.join(',')];
dataRows.forEach(row => {
    const escaped = row.map(v => {
        const s = String(v);
        if (s.includes(',') || s.includes('"') || s.includes('\n')) {
            return '"' + s.replace(/"/g, '""') + '"';
        }
        return s;
    });
    csvLines.push(escaped.join(','));
});
fs.writeFileSync(path.join(dir, 'etc_inventory_raw.csv'), '\uFEFF' + csvLines.join('\n'), 'utf8');
console.log('Saved: etc_inventory_raw.csv (' + dataRows.length + ' rows)');

// Sheet 2: 마스터
const wsMaster = wb2.Sheets['마스터'];
const masterData = xlsx.utils.sheet_to_json(wsMaster);
const masterCsv = xlsx.utils.sheet_to_csv(wsMaster);
fs.writeFileSync(path.join(dir, 'etc_master.csv'), '\uFEFF' + masterCsv, 'utf8');
console.log('Saved: etc_master.csv');

// === Convert FILE 1 (26년 1월 재고자산 결산) ===
console.log('\nLoading 26년 1월 재고자산 결산...');
const f1 = '(26년 1월) 재고자산 결산 최종 공유용_26.02.10_지원대시보드용.xlsx';
const wb1 = xlsx.readFile(path.join(dir, f1));

// 마스터 20250310 sheet
const wsMaster1 = wb1.Sheets['마스터 20250310'];
const master1Csv = xlsx.utils.sheet_to_csv(wsMaster1);
fs.writeFileSync(path.join(dir, 'inv_master.csv'), '\uFEFF' + master1Csv, 'utf8');
console.log('Saved: inv_master.csv');

// 재고현황 sheet (summary pivot)
const wsStatus = wb1.Sheets['재고현황'];
const statusCsv = xlsx.utils.sheet_to_csv(wsStatus);
fs.writeFileSync(path.join(dir, 'inv_status_summary.csv'), '\uFEFF' + statusCsv, 'utf8');
console.log('Saved: inv_status_summary.csv');

console.log('\nAll CSV files saved successfully!');
