const fs = require('fs');
const BASE = 'C:/Users/User/Desktop/5. DCM/x.클로드/Aging/';

const text = fs.readFileSync(BASE + '배치별재고정보_20260301_172315_Data.csv', 'utf8').replace(/^\uFEFF/, '');
const lines = text.replace(/\r/g, '').split('\n');

// 헤더 전체 출력
const headers = lines[0].split(',').map(h => h.trim());
console.log('=== 전체 컬럼 ===');
headers.forEach((h, i) => console.log(i, JSON.stringify(h)));

// 샘플 2개 출력
console.log('\n=== 샘플 row 1 ===');
const vals1 = lines[1].split(',');
headers.forEach((h, i) => {
    if (vals1[i] && vals1[i].trim()) console.log(h, ':', vals1[i].trim());
});
