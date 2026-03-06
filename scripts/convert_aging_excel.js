const xlsx = require('xlsx');
const path = require('path');
const fs = require('fs');

const dir = path.join(__dirname, '..', 'x.클로드', 'Aging');
const files = fs.readdirSync(dir).filter(f => f.endsWith('.xlsx'));

files.forEach(f => {
  const wb = xlsx.readFile(path.join(dir, f));
  wb.SheetNames.forEach(sheet => {
    const ws = wb.Sheets[sheet];
    const csv = xlsx.utils.sheet_to_csv(ws);
    const safeName = sheet.replace(/[^\w가-힣]/g, '_');
    const outName = f.replace('.xlsx', '_' + safeName + '.csv');
    const outPath = path.join(dir, outName);
    fs.writeFileSync(outPath, '\uFEFF' + csv, 'utf-8'); // BOM for Excel compatibility
    console.log('Created:', outName, '| rows:', csv.split('\n').length);
  });
});
console.log('Done!');
