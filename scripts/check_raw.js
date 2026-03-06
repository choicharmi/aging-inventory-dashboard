const fs = require('fs');
const BASE = 'C:/Users/User/Desktop/5. DCM/x.클로드/Aging/';

const masterText = fs.readFileSync(BASE + "마스터_'26.02_마스터.csv", 'utf8').replace(/^\uFEFF/, '');
const locText = fs.readFileSync(BASE + "저장위치_'26.02_저장위치.csv", 'utf8').replace(/^\uFEFF/, '');

console.log('=== 마스터 원본 (첫 10줄) ===');
masterText.replace(/\r/g, '').split('\n').slice(0, 10).forEach((l, i) => console.log(i + ':', JSON.stringify(l)));

console.log('\n=== 저장위치 원본 (첫 15줄) ===');
locText.replace(/\r/g, '').split('\n').slice(0, 15).forEach((l, i) => console.log(i + ':', JSON.stringify(l)));
