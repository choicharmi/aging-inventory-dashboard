const path = require('path');
const xlsx = require('xlsx');
const fs = require('fs');
const dir = 'C:/Users/User/Desktop/5. DCM/재고결산';

const f = '복사본 □ETC 상품 결산 내역(2023-2026.01).xlsx';
const wb = xlsx.readFile(path.join(dir, f));
const ws = wb.Sheets['로우(상품전체)'];
const data = xlsx.utils.sheet_to_json(ws, { header: 1, defval: '' });
const headers = data[0];
const rows = data.slice(1);

console.log('=== Total rows:', rows.length, '===');

// 1. Plnt 중복 원인 파악
const plntIdx = headers.indexOf('Plnt');
const plntRaw = rows.map(r => r[plntIdx]);
const plntUniq = {};
plntRaw.forEach(v => {
    const key = JSON.stringify(v);
    plntUniq[key] = (plntUniq[key] || 0) + 1;
});
console.log('\nPlnt unique values (raw JSON):');
Object.entries(plntUniq).sort().forEach(([k, c]) => console.log('  ' + k + ' => count:', c));

// 2. All column names with index (no filter)
console.log('\nAll headers:');
headers.forEach((h, i) => console.log(i + ': "' + h + '"'));

// 3. Find columns matching 입고금액 or 소비금액
console.log('\nColumns containing 입고금액 or 소비금액:');
headers.forEach((h, i) => {
    if (String(h).includes('입고금액') || String(h).includes('소비금액')) {
        console.log('  col' + i + ': "' + h + '"');
    }
});

// 4. Check if there's a 2nd header row (row index 1 vs 0)
console.log('\nRow 0 (Header):', headers.slice(0, 15).join(' | '));
if (data[1]) console.log('Row 1 (Data sample):', data[1].slice(0, 15).join(' | '));

// 5. Check unique year-months
const yms = [...new Set(rows.map(r => r[0] + '-' + String(r[1]).padStart(2, '0')))].sort();
console.log('\nUnique Year-Month:', yms.join(', '));
