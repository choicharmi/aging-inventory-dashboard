const fs = require('fs');

function readCSV(file, maxRows = 5) {
    const content = fs.readFileSync(file, 'utf-8').replace(/^\uFEFF/, '');
    const lines = content.split('\n');
    const header = lines[0];
    let result = 'HEADER: ' + header + '\nTOTAL ROWS: ' + (lines.length - 1) + '\n';
    for (let i = 1; i <= Math.min(maxRows, lines.length - 1); i++) {
        result += 'ROW ' + i + ': ' + lines[i] + '\n';
    }
    return result;
}

let output = '';
output += '\n======== 배치별재고정보 ========\n';
output += readCSV("x.클로드/Aging/배치별재고정보_20260301_172315_Data.csv", 5);

output += '\n======== 마스터 ========\n';
output += readCSV("x.클로드/Aging/마스터_'26.02_마스터.csv", 10);

output += '\n======== 저장위치 ========\n';
output += readCSV("x.클로드/Aging/저장위치_'26.02_저장위치.csv", 30);

fs.writeFileSync('scripts/aging_analysis_output.txt', output, 'utf-8');
console.log('Written to scripts/aging_analysis_output.txt');
