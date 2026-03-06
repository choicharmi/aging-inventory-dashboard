const path = require('path');
const xlsx = require('xlsx');
const fs = require('fs');

const dir = 'C:/Users/User/Desktop/5. DCM/재고결산';

console.log('Loading data for dashboard...');
const f2 = '복사본 □ETC 상품 결산 내역(2023-2025)_20260116.xlsx';
const wb2 = xlsx.readFile(path.join(dir, f2));
const wsRaw = wb2.Sheets['로우(상품전체)'];
const rawData = xlsx.utils.sheet_to_json(wsRaw, { header: 1, defval: '' });
const headers = rawData[0].slice(0, 84);
const allRows = rawData.slice(1);

// Target months: 2025-10, 2025-11, 2025-12, 2026-1
const targetMonths = [
    { year: 2025, month: 10 },
    { year: 2025, month: 11 },
    { year: 2025, month: 12 },
    { year: 2026, month: 1 },
];

// Filter rows
const filtered = allRows.filter(row => {
    const y = Number(row[0]);
    const m = Number(row[1]);
    return targetMonths.some(t => t.year === y && t.month === m);
});

console.log('Filtered rows (4 months):', filtered.length);

// Create structured records
const COL = {};
headers.forEach((h, i) => { COL[h] = i; });

const records = filtered.map(row => ({
    연도: row[COL['연도']],
    월: row[COL['월']],
    Plnt: row[COL['Plnt']],
    평가클래스: row[COL['평가클래스']],
    내역: row[COL['내역']],
    자재코드: String(row[COL['자재']]),
    자재명: row[COL['자재 내역']],
    자재유형: row[COL['자재 유형']],
    자재유형내역: row[COL['자재 유형 내역']],
    Unit: row[COL['Unit']],
    표준원가: Number(row[COL['표준원가']]) || 0,
    기초수량: Number(row[COL['기초(수량)']]) || 0,
    기초금액: Number(row[COL['기초(금액)합계']]) || 0,
    입고수량합계: Number(row[COL['입고(수량)합계']]) || 0,
    입고금액합계: Number(row[COL['입고(금액)합계']]) || 0,
    판매수량: Number(row[COL['판매(수량)']]) || 0,
    판매금액: Number(row[COL['판매(금액)']]) || 0,
    소비수량합계: Number(row[COL['소비(수량)합계']]) || 0,
    소비금액합계: Number(row[COL['소비(금액)합계']]) || 0,
    기말수량: Number(row[COL['기말(수량)']]) || 0,
    기말금액: Number(row[COL['기말(금액)합계']]) || 0,
    기말금액확인: Number(row[COL['기말(금액)']]) || 0,
    유통구분: row[COL['유통 구분']],
    계층구조2: row[COL['계층구조2']],
}));

// Also get ALL months summary for overview
const allYM = {};
allRows.forEach(row => {
    const y = Number(row[0]);
    const m = Number(row[1]);
    const ymKey = y + '-' + String(m).padStart(2, '0');
    if (!allYM[ymKey]) allYM[ymKey] = { 연도: y, 월: m, count: 0, 기말금액: 0, 기초금액: 0 };
    allYM[ymKey].count++;
    allYM[ymKey].기말금액 += Number(row[COL['기말(금액)합계']]) || 0;
    allYM[ymKey].기초금액 += Number(row[COL['기초(금액)합계']]) || 0;
});
const monthlySummary = Object.values(allYM).sort((a, b) => a.연도 !== b.연도 ? a.연도 - b.연도 : a.월 - b.월);

// Unique filters
const plntList = [...new Set(records.map(r => r.Plnt))].filter(Boolean).sort();
const matTypeList = [...new Set(records.map(r => r.자재유형))].filter(Boolean).sort();
const categoryList = [...new Set(records.map(r => r.내역))].filter(Boolean).sort();
const distList = [...new Set(records.map(r => r.유통구분))].filter(Boolean).sort();

const dashData = {
    records,
    monthlySummary,
    filters: { plntList, matTypeList, categoryList, distList },
    targetMonths: targetMonths.map(t => t.year + '-' + String(t.month).padStart(2, '0')),
    currentMonth: '2026-01',
    prevMonths: ['2025-10', '2025-11', '2025-12'],
};

fs.writeFileSync(path.join(dir, 'dashboard_data.json'), JSON.stringify(dashData), 'utf8');
console.log('Saved dashboard_data.json');
console.log('Records:', records.length);
console.log('Monthly summary entries:', monthlySummary.length);
console.log('Plants:', plntList.join(', '));
console.log('Material types:', matTypeList.join(', '));
console.log('Categories:', categoryList.join(', '));
console.log('Distribution:', distList.join(', '));
