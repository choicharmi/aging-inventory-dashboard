/**
 * Aging 대시보드 데이터 내장 스크립트
 * CSV 파일을 읽어서 HTML에 인라인 JSON으로 포함시킵니다.
 */
const fs = require('fs');
const path = require('path');

const BASE = 'C:/Users/User/Desktop/5. DCM/x.클로드/';
const AGING_DIR = BASE + 'Aging/';
const TODAY_STR = '2026-03-06';
const TODAY = new Date(TODAY_STR);

// 제외 저장위치
const EXCLUDE_LOCATIONS = new Set(['5100', '5110', '7100', '2400', '7400']);

// CSV 파서
function parseCSV(text) {
    text = text.replace(/^\uFEFF/, ''); // BOM
    const lines = text.replace(/\r/g, '').split('\n');
    const rawHeaders = splitCSVLine(lines[0]);
    const headers = rawHeaders.map(h => h.trim());
    const result = [];
    for (let i = 1; i < lines.length; i++) {
        if (!lines[i].trim()) continue;
        const vals = splitCSVLine(lines[i]);
        const obj = {};
        headers.forEach((h, idx) => {
            obj[h] = (vals[idx] || '').trim();
        });
        result.push(obj);
    }
    return result;
}

function splitCSVLine(line) {
    const result = [];
    let cur = '';
    let inQuote = false;
    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') { inQuote = !inQuote; continue; }
        if (ch === ',' && !inQuote) { result.push(cur); cur = ''; continue; }
        cur += ch;
    }
    result.push(cur);
    return result;
}

function parseDate(s) {
    if (!s || !s.trim()) return null;
    s = s.trim();
    const parts = s.split('/');
    if (parts.length !== 3) return null;
    let y = parseInt(parts[2]);
    if (y < 100) y += 2000;
    return new Date(y, parseInt(parts[0]) - 1, parseInt(parts[1]));
}

function parseQty(s) {
    if (!s) return 0;
    return parseFloat(s.replace(/,/g, '')) || 0;
}

// 마스터 읽기
console.log('Reading master file...');
const masterText = fs.readFileSync(AGING_DIR + "마스터_'26.02_마스터.csv", 'utf8');
const masterRows = parseCSV(masterText);
console.log('Master columns:', Object.keys(masterRows[0]));
console.log('Master row count:', masterRows.length);

// 마스터 맵 구성 (제품코드 -> 사용기한 개월수)
const masterMap = {};
masterRows.forEach(r => {
    const code = (r['제품코드'] || r['자재코드'] || r['자재'] || '').trim();
    let life = (r['사용기한'] || '').trim();
    // 숫자만 추출
    const m = life.match(/\d+/);
    if (code && m) {
        masterMap[code] = parseInt(m[0]);
    }
});
console.log('Master map size:', Object.keys(masterMap).length);

// 재고 파일 읽기
console.log('\nReading inventory file...');
const invText = fs.readFileSync(AGING_DIR + '배치별재고정보_20260301_172315_Data.csv', 'utf8');
const invRows = parseCSV(invText);
console.log('Inventory columns:', Object.keys(invRows[0]));
console.log('Inventory row count:', invRows.length);

// 분류 함수
function classify(row) {
    const expiry = row.expiryDate;
    const mfg = row.mfgDate;

    if (expiry && expiry < TODAY) return 'expired';

    const remainDays = expiry ? Math.floor((expiry - TODAY) / 86400000) : null;
    if (remainDays !== null && remainDays < 180) return 'near';

    const shelfLife = masterMap[row.matCode];
    if (mfg && shelfLife) {
        const monthsSince = (TODAY - mfg) / (30.44 * 86400000);
        if (shelfLife < 24 && monthsSince >= 6) return 'slow';
        if (shelfLife >= 24 && shelfLife <= 36 && monthsSince >= 12) return 'slow';
    }

    return 'normal';
}

// 데이터 처리
const rows = [];
invRows.forEach(r => {
    const locCode = (r['저장 위치'] || '').trim();
    if (EXCLUDE_LOCATIONS.has(locCode)) return;

    const matCode = (r['자재'] || '').trim();
    // 가용재고 = 가용 + 품질검사 + 보류
    const qty = parseQty(r['가용']) + parseQty(r['품질 검사']) + parseQty(r['보류 재고']);
    if (qty <= 0) return;

    const mfgDate = parseDate(r['배치생산일']);
    const expiryDate = parseDate(r['배치만료일']);

    rows.push({
        matType: r['자재 유형'] || '',
        matCode,
        matName: r['자재 내역'] || '',
        locCode,
        locName: r['저장 위치 내역'] || '',
        batch: r['배치'] || '',
        mfgDate,
        expiryDate,
        qty,
        category: null,
    });
});

rows.forEach(r => { r.category = classify(r); });

// 정렬 (expired > near > slow > normal)
const order = { expired: 0, near: 1, slow: 2, normal: 3 };
rows.sort((a, b) => {
    const od = order[a.category] - order[b.category];
    if (od !== 0) return od;
    if (a.expiryDate && b.expiryDate) return a.expiryDate - b.expiryDate;
    if (a.expiryDate) return -1;
    if (b.expiryDate) return 1;
    return 0;
});

// 통계
const counts = { expired: 0, near: 0, slow: 0, normal: 0 };
const qtys = { expired: 0, near: 0, slow: 0, normal: 0 };
rows.forEach(r => { counts[r.category]++; qtys[r.category] += r.qty; });

console.log('\n=== 분류 결과 ===');
console.log('유효기간 초과:', counts.expired);
console.log('출고기간 초과:', counts.near);
console.log('부진재고:', counts.slow);
console.log('정상재고:', counts.normal);
console.log('총 배치:', rows.length);

// JSON 직렬화 (날짜 → 문자열)
function fmtDate(d) {
    if (!d) return null;
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

const jsonRows = rows.map(r => ({
    c: r.matCode,
    n: r.matName,
    lc: r.locCode,
    ln: r.locName,
    b: r.batch,
    m: fmtDate(r.mfgDate),
    e: fmtDate(r.expiryDate),
    q: Math.round(r.qty),
    cat: r.category,
}));

const payloadStr = JSON.stringify({ today: TODAY_STR, rows: jsonRows });
console.log('\nJSON payload size:', (payloadStr.length / 1024).toFixed(1), 'KB');

// JSON 파일로 저장
fs.writeFileSync(AGING_DIR + 'aging_data.json', payloadStr, 'utf8');
console.log('Saved: aging_data.json');
