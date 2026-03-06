const fs = require('fs');
const BASE = 'C:/Users/User/Desktop/5. DCM/x.클로드/Aging/';

function parseCSVFull(filename) {
    const text = fs.readFileSync(BASE + filename, 'utf8').replace(/^\uFEFF/, '');
    const lines = text.replace(/\r/g, '').split('\n');
    const headers = lines[0].split(',').map(h => h.trim());
    console.log('HEADERS:', headers);
    const rows = [];
    for (let i = 1; i < lines.length; i++) {
        if (!lines[i].trim()) continue;
        const vals = lines[i].split(',');
        const obj = {};
        headers.forEach((h, idx) => { obj[h] = (vals[idx] || '').trim(); });
        rows.push(obj);
    }
    return { headers, rows };
}

console.log('=== 마스터 파일 ===');
const master = parseCSVFull("마스터_'26.02_마스터.csv");
console.log('샘플 rows:');
master.rows.slice(0, 5).forEach(r => console.log(JSON.stringify(r)));
console.log('총 rows:', master.rows.length);

console.log('\n=== 저장위치 파일 ===');
const loc = parseCSVFull("저장위치_'26.02_저장위치.csv");
console.log('샘플 rows:');
loc.rows.slice(0, 10).forEach(r => console.log(JSON.stringify(r)));
console.log('총 rows:', loc.rows.length);
