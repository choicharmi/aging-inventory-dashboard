/**
 * Aging 대시보드 빌드 스크립트 v4
 * 변경:
 *   - 스코어카드: 금액 메인, 타이틀 크게, 설명은 출고/부진만
 *   - 자재유형: FERT→완제, HAWA→상품
 *   - Plant: 1210→향남, 1230→오송
 *   - 테이블: 통일 폰트, 컬럼명 수정, 금액 #,### 서식, 다중정렬, 제품코드 부분합 토글
 */
const fs = require('fs');
const BASE = 'C:/Users/User/Desktop/5. DCM/x.클로드/';
const DATA_DIR = 'C:/Users/User/Desktop/5. DCM/data/aging/';
const TODAY_STR = '2026-03-20';
const TODAY = new Date(TODAY_STR);

function getExcludeLocations() {
  const text = fs.readFileSync(DATA_DIR + 'location.csv', 'utf8').replace(/^\uFEFF/, '');
  const ex = new Set();
  text.replace(/\r/g, '').split('\n').slice(1).forEach(l => {
    const cols = l.split('\t');
    const code = (cols[3] || '').trim();
    if (code) ex.add(code);
  });
  // 탭 구분자 실패 시 쉼표로도 시도
  if (ex.size === 0) {
    text.replace(/\r/g, '').split('\n').slice(1).forEach(l => {
      const code = (l.split(',')[3] || '').trim();
      if (code) ex.add(code);
    });
  }
  // fallback: 하드코딩
  ['5100', '5110', '7100', '2400', '7400'].forEach(c => ex.add(c));
  return ex;
}

function splitCSVLine(line) {
  const res = []; let cur = '', inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') { inQ = !inQ; continue; }
    if (ch === ',' && !inQ) { res.push(cur); cur = ''; continue; }
    cur += ch;
  }
  res.push(cur); return res;
}

function parseCSV(text) {
  text = text.replace(/^\uFEFF/, '');
  const lines = text.replace(/\r/g, '').split('\n');
  const headers = splitCSVLine(lines[0]).map(h => h.trim());
  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    const vals = splitCSVLine(lines[i]);
    const obj = {};
    headers.forEach((h, idx) => { obj[h] = (vals[idx] || '').trim(); });
    rows.push(obj);
  }
  return rows;
}

function parseDate(s) {
  if (!s || !s.trim()) return null;
  const p = s.trim().split('/');
  if (p.length !== 3) return null;
  let y = parseInt(p[2]); if (y < 100) y += 2000;
  return new Date(y, parseInt(p[0]) - 1, parseInt(p[1]));
}
function parseNum(s) { return parseFloat((s || '').replace(/,/g, '')) || 0; }
function fmtDate(d) {
  if (!d) return null;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// 자재유형 치환
function mapMt(s) {
  if (s === 'FERT') return '완제';
  if (s === 'HAWA') return '상품';
  return s;
}
// Plant 치환
function mapPlant(code) {
  if (code === '1210') return '향남';
  if (code === '1230') return '오송';
  return code;
}

const EXCLUDE_LOCS = getExcludeLocations();

// 마스터 (유통,제품코드,제품명,MP,사용기한,팀)
const masterRows = parseCSV(fs.readFileSync(DATA_DIR + 'master.csv', 'utf8'));
const masterMap = {};
masterRows.forEach(r => {
  const code = (r['제품코드'] || '').trim();
  const lifeRaw = (r['사용기한'] || '').trim();
  const m = lifeRaw.match(/\d+/);
  if (code) masterMap[code] = {
    life: m ? parseInt(m[0]) : null,
    dist: (r['유통'] || '').trim(),
    team: (r['팀'] || '').trim(),
  };
});
const masterCodes = new Set(Object.keys(masterMap));

// 재고
const invRows = parseCSV(fs.readFileSync(DATA_DIR + 'batch.csv', 'utf8'));

function classify(expD, mfgD, code) {
  if (expD && expD < TODAY) return 'expired';
  const rem = expD ? Math.floor((expD - TODAY) / 86400000) : null;
  if (rem !== null && rem < 180) return 'near';
  const info = masterMap[code];
  const life = info ? info.life : null;
  if (mfgD && life) {
    const mo = (TODAY - mfgD) / (30.44 * 86400000);
    if (life < 24 && mo >= 6) return 'slow';
    if (life >= 24 && life <= 36 && mo >= 12) return 'slow';
  }
  return 'normal';
}

const rows = [];
invRows.forEach(r => {
  const locCode = (r['저장 위치'] || '').trim();
  const matCode = (r['자재'] || '').trim();
  const qty = parseNum(r['가용']) + parseNum(r['품질 검사']) + parseNum(r['보류 재고']);
  const amt = parseNum(r['가용재고 금액']) + parseNum(r['검사재고 금액']) + parseNum(r['보류재고 금액']);
  if (EXCLUDE_LOCS.has(locCode)) return;
  if (!masterCodes.has(matCode)) return;
  if (qty <= 0) return;
  const mfgDate = parseDate(r['배치생산일']);
  const expiryDate = parseDate(r['배치만료일']);
  const cat = classify(expiryDate, mfgDate, matCode);
  const info = masterMap[matCode] || {};
  const plantCode = (r['플랜트'] || '').trim();
  rows.push({
    dist: info.dist || '',
    team: info.team || '',
    mt: mapMt((r['자재 유형'] || '').trim()),
    c: matCode,
    n: (r['자재 내역'] || '').trim(),
    plant: mapPlant(plantCode),
    plantOrig: plantCode,
    lc: locCode,
    ln: (r['저장 위치 내역'] || '').trim(),
    b: (r['배치'] || '').trim(),
    m: fmtDate(mfgDate),
    e: fmtDate(expiryDate),
    q: Math.round(qty),
    a: Math.round(amt),
    cat,
  });
});

const orderMap = { expired: 0, near: 1, slow: 2, normal: 3 };
rows.sort((a, b) => {
  const od = orderMap[a.cat] - orderMap[b.cat];
  if (od) return od;
  if (a.e && b.e) return a.e < b.e ? -1 : 1;
  return 0;
});

const counts = { expired: 0, near: 0, slow: 0, normal: 0 };
const atotals = { expired: 0, near: 0, slow: 0, normal: 0 };
rows.forEach(r => { counts[r.cat]++; atotals[r.cat] += r.a; });

console.log('분류결과:', counts);
console.log('금액:', Object.fromEntries(Object.entries(atotals).map(([k, v]) => [k, Math.round(v / 1e6) + '백만'])));
console.log('총 배치:', rows.length);

// ── FEFO 폐기예측 시뮬레이션 ────────────────────────────────────────────
const TODAY_YM = `${TODAY.getFullYear()}-${String(TODAY.getMonth() + 1).padStart(2, '0')}`;

function ymToInt(ym) {
  const [y, mo] = ym.split('-').map(Number);
  return y * 100 + mo;
}
function nextYM(ym) {
  let [y, mo] = ym.split('-').map(Number);
  mo++; if (mo > 12) { mo = 1; y++; }
  return `${y}-${String(mo).padStart(2, '0')}`;
}
function parseSFHeader(h) {
  const m = h.trim().match(/^(\d{4})\.(\d{1,2})$/);
  if (!m) return null;
  return `${m[1]}-${m[2].padStart(2, '0')}`;
}
function sumSFUntil(sfByMonth, toYM, avgSF) {
  let total = 0, cur = TODAY_YM;
  while (ymToInt(cur) <= ymToInt(toYM)) {
    total += sfByMonth[cur] !== undefined ? sfByMonth[cur] : avgSF;
    cur = nextYM(cur);
  }
  return total;
}

// SF CSV 로드 (배열 방식, 구분자 자동감지)
const sfContent = fs.readFileSync(DATA_DIR + 'sf.csv', 'utf8').replace(/^\uFEFF/, '');
const sfLines = sfContent.replace(/\r/g, '').split('\n').filter(l => l.trim());
const sfHeaderRaw = sfLines[0];
const sfDelim = sfHeaderRaw.includes('\t') ? '\t' : ',';
const sfRawHeaders = sfDelim === '\t' ? sfHeaderRaw.split('\t').map(h => h.trim()) : splitCSVLine(sfHeaderRaw);

// 당월 이후 월 컬럼 파악
const sfMonthCols = [];
sfRawHeaders.forEach((h, i) => {
  const ym = parseSFHeader(h);
  if (ym && ymToInt(ym) >= ymToInt(TODAY_YM)) sfMonthCols.push({ col: i, ym });
});
const sfMonths = sfMonthCols.map(x => x.ym);

// 코드(인덱스 3) → {ym: qty} 맵
const sfMap = {};
sfLines.slice(1).forEach(line => {
  if (!line.trim()) return;
  const vals = sfDelim === '\t' ? line.split('\t').map(c => c.trim()) : splitCSVLine(line);
  const code = (vals[3] || '').trim();
  if (!code) return;
  const byMonth = {};
  sfMonthCols.forEach(({ col, ym }) => { byMonth[ym] = parseNum(vals[col] || ''); });
  sfMap[code] = byMonth;
});

// 자재코드 → 자재내역 맵
const nameMap = {};
invRows.forEach(r => {
  const code = (r['자재'] || '').trim();
  if (code) nameMap[code] = (r['자재 내역'] || '').trim();
});

// 제품 → 배치 목록 (가용>0, 미만료, 마스터 등록)
const productBatchMap = {};
invRows.forEach(r => {
  const locCode = (r['저장 위치'] || '').trim();
  const matCode = (r['자재'] || '').trim();
  const avl = parseNum(r['가용']);
  if (EXCLUDE_LOCS.has(locCode) || !masterCodes.has(matCode) || avl <= 0) return;
  const expD = parseDate(r['배치만료일'] || '');
  if (!expD || expD <= TODAY) return;
  const expiryYM = `${expD.getFullYear()}-${String(expD.getMonth() + 1).padStart(2, '0')}`;
  const amt = parseNum(r['가용재고 금액']);
  if (!productBatchMap[matCode]) productBatchMap[matCode] = [];
  productBatchMap[matCode].push({ qty: avl, amount: amt, expiry: expD, expiryYM });
});

// FEFO 시뮬레이션
const disposalResults = [];
const disposalSummary = {
  '폐기예상': { count: 0, amount: 0 },
  '참고': { count: 0, amount: 0 },
};

Object.entries(productBatchMap).forEach(([code, batches]) => {
  const info = masterMap[code] || {};
  const total_amt = batches.reduce((s, b) => s + b.amount, 0);
  const name = nameMap[code] || code;

  if (!sfMap[code]) {
    disposalResults.push({ code, name, channel: info.dist || '', team: info.team || '', category: '예외', disposal_amt: 0, total_amt, note: 'SF 미입력' });
    disposalSummary['예외'].count++; disposalSummary['예외'].amount += total_amt;
    return;
  }
  const sfRow = sfMap[code];
  const fwdTotal = Object.values(sfRow).reduce((a, b) => a + b, 0);
  const avgSF = sfMonthCols.length > 0 ? fwdTotal / sfMonthCols.length : 0;

  if (fwdTotal === 0) {
    disposalResults.push({ code, name, channel: info.dist || '', team: info.team || '', category: '참고', disposal_amt: total_amt, total_amt, note: '판매예측 0' });
    disposalSummary['참고'].count++; disposalSummary['참고'].amount += total_amt;
    return;
  }

  const sorted = [...batches].sort((a, b) => a.expiry - b.expiry);
  let sf_consumed = 0, disposal_qty = 0, disposal_amt = 0;
  for (const b of sorted) {
    const total_sf = sumSFUntil(sfRow, b.expiryYM, avgSF);
    const sf_avail = Math.max(0, total_sf - sf_consumed);
    const unit_price = b.qty > 0 ? b.amount / b.qty : 0;
    if (sf_avail >= b.qty) { sf_consumed += b.qty; }
    else { disposal_qty += b.qty - sf_avail; disposal_amt += (b.qty - sf_avail) * unit_price; sf_consumed = total_sf; }
  }
  if (disposal_qty > 0) {
    disposalResults.push({ code, name, channel: info.dist || '', team: info.team || '', category: '폐기예상', disposal_amt, total_amt, note: '' });
    disposalSummary['폐기예상'].count++; disposalSummary['폐기예상'].amount += disposal_amt;
  }
});
disposalResults.sort((a, b) => b.disposal_amt - a.disposal_amt);
console.log('폐기예측:', Object.fromEntries(Object.entries(disposalSummary).map(([k, v]) => [k, v.count + '품목 ' + Math.round(v.amount / 1e6) + '백만'])));

// 필터용 고유값
const distSet = [...new Set(rows.map(r => r.dist).filter(Boolean))].sort();
const teamSet = [...new Set(rows.map(r => r.team).filter(Boolean))].sort();
const mtSet = [...new Set(rows.map(r => r.mt).filter(Boolean))].sort();
const plantSet = [...new Set(rows.map(r => r.plant).filter(Boolean))].sort();

function fmtAmt(n) {
  if (!n || n === 0) return '-';
  // 스코어카드용 축약
  const abs = Math.abs(n);
  if (abs >= 1e8) return (n / 1e8).toFixed(1) + '억원';
  if (abs >= 1e6) return Math.round(n / 1e4).toLocaleString() + '만원';
  return n.toLocaleString() + '원';
}

const html = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>재고 Aging 관리 대시보드 | SCM S&OP 시스템</title>
<style>
  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap');
  :root{
    --bg:#0f1117;--card:#20243a;--hover:#252943;--border:#2d3154;
    --txt:#e8eaf6;--txt2:#9fa8da;--muted:#5c6bc0;
    --accent:#7986cb;
    --red:#ef5350;--red-bg:#3d1f1f;
    --ora:#ff7043;--ora-bg:#3d2a1a;
    --yel:#ffca28;--yel-bg:#3d3a10;
    --grn:#66bb6a;--grn-bg:#1a3d1e;
    --shadow:0 4px 20px rgba(0,0,0,.5);
    --font:'Inter',sans-serif;
    --fs-base:13px;
  }
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:var(--font);font-size:var(--fs-base);background:var(--bg);color:var(--txt);min-height:100vh}
  /* ── HEADER ── */
  header{background:linear-gradient(135deg,#1a1d27,#20243a);border-bottom:1px solid var(--border);
    padding:0 28px;display:flex;align-items:center;justify-content:space-between;height:60px;
    position:sticky;top:0;z-index:200;box-shadow:var(--shadow)}
  .hl{display:flex;align-items:center;gap:14px}
  .logo{font-size:17px;font-weight:700;background:linear-gradient(135deg,#7986cb,#64b5f6);
    -webkit-background-clip:text;-webkit-text-fill-color:transparent}
  .hdiv{width:1px;height:22px;background:var(--border)}
  .htit{font-size:14px;color:var(--txt2);font-weight:500}
  .hbadge{background:linear-gradient(135deg,#3949ab,#1e3a8a);font-size:11px;padding:3px 10px;
    border-radius:20px;color:#93c5fd;font-weight:700;letter-spacing:.5px}
  .btn-nav{background:var(--card);border:1px solid var(--border);color:var(--txt2);
    padding:6px 14px;border-radius:8px;font-size:13px;cursor:pointer;font-family:var(--font);
    transition:all .2s;text-decoration:none;display:inline-flex;align-items:center;gap:6px}
  .btn-nav:hover{background:var(--hover);color:var(--txt);border-color:var(--accent)}
  .dtime{font-size:12px;color:var(--muted)}
  main{padding:22px 28px;max-width:1800px;margin:0 auto}
  /* ── SCORE CARDS ── */
  .sg{display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin-bottom:18px}
  .sc{background:var(--card);border:1px solid var(--border);border-radius:14px;padding:20px 22px;
    cursor:pointer;transition:all .2s;position:relative;overflow:hidden}
  .sc::before{content:'';position:absolute;top:0;left:0;right:0;height:3px}
  .sc.expired::before{background:linear-gradient(90deg,#ef5350,#e53935)}
  .sc.near-expiry::before{background:linear-gradient(90deg,#ff7043,#f4511e)}
  .sc.slow-move::before{background:linear-gradient(90deg,#ffca28,#f9a825)}
  .sc.normal::before{background:linear-gradient(90deg,#66bb6a,#43a047)}
  .sc:hover{transform:translateY(-2px);box-shadow:0 8px 24px rgba(0,0,0,.5)}
  .sc.active{border-color:var(--accent);background:var(--hover)}
  .sc-label{font-size:17px;font-weight:700;margin-bottom:12px;display:flex;align-items:center;gap:8px;letter-spacing:-.3px}
  .dot{width:8px;height:8px;border-radius:50%;flex-shrink:0}
  .expired .dot{background:var(--red)}.near-expiry .dot{background:var(--ora)}
  .slow-move .dot{background:var(--yel)}.normal .dot{background:var(--grn)}
  .sc-amt{font-size:30px;font-weight:700;line-height:1.1;margin-bottom:4px;letter-spacing:-.5px}
  .expired .sc-amt{color:var(--red)}.near-expiry .sc-amt{color:var(--ora)}
  .slow-move .sc-amt{color:var(--yel)}.normal .sc-amt{color:var(--grn)}
  .sc-batch{font-size:12px;color:var(--muted);margin-bottom:6px}
  .sc-desc{font-size:11px;color:var(--accent);font-weight:500;padding:3px 0;min-height:16px;line-height:1.4}
  /* ── FILTER BAR ── */
  .fbar{background:var(--card);border:1px solid var(--border);border-radius:12px;
    padding:12px 18px;margin-bottom:14px;display:flex;align-items:center;gap:10px;flex-wrap:wrap}
  .flabel{font-size:11px;color:var(--muted);font-weight:700;white-space:nowrap;letter-spacing:.4px}
  .fsel{background:#1a1d2e;border:1px solid var(--border);border-radius:7px;padding:6px 10px;
    color:var(--txt);font-family:var(--font);font-size:12px;cursor:pointer;min-width:100px}
  .fsel:focus{outline:none;border-color:var(--accent)}
  .fsearch{background:#1a1d2e;border:1px solid var(--border);border-radius:7px;padding:6px 10px;
    color:var(--txt);font-family:var(--font);font-size:12px;width:210px}
  .fsearch:focus{outline:none;border-color:var(--accent)}
  .fsearch::placeholder{color:var(--muted)}
  .fbtngrp{display:flex;gap:5px}
  .fbtn{background:var(--card);border:1px solid var(--border);border-radius:7px;
    padding:6px 12px;color:var(--txt2);font-family:var(--font);font-size:12px;cursor:pointer;transition:all .15s}
  .fbtn:hover{background:var(--hover);color:var(--txt);border-color:var(--accent)}
  .fbtn.active{border-color:var(--accent);color:var(--accent);background:rgba(121,134,203,.12)}
  .fbtn.expired.active{border-color:var(--red);color:var(--red);background:var(--red-bg)}
  .fbtn.near-expiry.active{border-color:var(--ora);color:var(--ora);background:var(--ora-bg)}
  .fbtn.slow-move.active{border-color:var(--yel);color:var(--yel);background:var(--yel-bg)}
  .fbtn.normal.active{border-color:var(--grn);color:var(--grn);background:var(--grn-bg)}
  .reset-btn{background:none;border:1px solid var(--border);border-radius:7px;
    padding:6px 10px;color:var(--muted);font-family:var(--font);font-size:12px;cursor:pointer;transition:all .2s}
  .reset-btn:hover{border-color:var(--accent);color:var(--txt2)}
  .stats-r{margin-left:auto;font-size:12px;color:var(--muted)}
  /* ── SUBTOTAL TOGGLE ── */
  .ctrl-bar{display:flex;align-items:center;gap:10px;margin-bottom:10px}
  .toggle-btn{background:var(--card);border:1px solid var(--border);border-radius:7px;
    padding:6px 14px;color:var(--txt2);font-family:var(--font);font-size:12px;cursor:pointer;transition:all .2s;display:flex;align-items:center;gap:6px}
  .toggle-btn.on{border-color:var(--accent);color:var(--accent);background:rgba(121,134,203,.12)}
  .toggle-btn:hover{background:var(--hover)}
  /* 정렬 표시 */
  .sort-hint{font-size:11px;color:var(--muted);flex:1;text-align:right}
  /* ── TABLE ── */
  .tw{background:var(--card);border:1px solid var(--border);border-radius:14px;overflow:hidden;box-shadow:var(--shadow)}
  .tscroll{overflow-x:auto;max-height:calc(100vh - 300px);overflow-y:auto}
  table{width:100%;border-collapse:collapse;font-family:var(--font);font-size:13px}
  thead th{background:#1a1d2e;padding:10px 14px;text-align:left;font-size:11px;font-weight:700;
    color:var(--muted);letter-spacing:.5px;text-transform:uppercase;position:sticky;top:0;
    border-bottom:1px solid var(--border);white-space:nowrap;cursor:pointer;user-select:none;z-index:10}
  thead th:hover{color:var(--txt2)}
  thead th .sort-icon{display:inline-block;width:14px;margin-left:4px;opacity:.5;font-style:normal}
  thead th.asc .sort-icon::after{content:'▲'}
  thead th.desc .sort-icon::after{content:'▼'}
  thead th.asc .sort-icon,thead th.desc .sort-icon{opacity:1;color:var(--accent)}
  tbody tr{border-bottom:1px solid rgba(45,49,84,.5);transition:background .1s}
  tbody tr:hover{background:rgba(92,107,192,.07)}
  tbody tr.subtotal-row{background:rgba(121,134,203,.1);border-top:1px solid rgba(121,134,203,.3)}
  tbody tr.subtotal-row td{font-weight:600;color:var(--txt2);font-size:12px;padding:7px 14px}
  tbody tr.subtotal-row td:first-child{color:var(--accent)}
  tbody tr.detail-row{}
  tbody td{padding:9px 14px;font-family:var(--font);font-size:13px;white-space:nowrap}
  .badge{display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border-radius:20px;font-size:11px;font-weight:700}
  .be{background:var(--red-bg);color:var(--red);border:1px solid rgba(239,83,80,.3)}
  .bn{background:var(--ora-bg);color:var(--ora);border:1px solid rgba(255,112,67,.3)}
  .bs{background:var(--yel-bg);color:var(--yel);border:1px solid rgba(255,202,40,.3)}
  .bg{background:var(--grn-bg);color:var(--grn);border:1px solid rgba(102,187,106,.3)}
  .td-name{max-width:200px;overflow:hidden;text-overflow:ellipsis}
  .td-r{text-align:right}
  .td-c{text-align:center}
  .td-date{color:var(--txt2)}
  .td-exp{color:var(--red);font-weight:600}
  .td-muted{color:var(--muted)}
  .td-batch{color:var(--accent);font-size:12px}
  .td-loc{max-width:140px;overflow:hidden;text-overflow:ellipsis;color:var(--txt2)}
  .td-amt{text-align:right;color:#a5d6a7}
  .empty{text-align:center;padding:60px;color:var(--muted)}
  footer{border-top:1px solid var(--border);padding:14px 28px;text-align:center;font-size:12px;color:var(--muted);margin-top:22px}
  @media(max-width:1000px){.sg{grid-template-columns:repeat(2,1fr)}}
</style>
</head>
<body>
<header>
  <div class="hl">
    <span class="logo">SCM S&amp;OP</span>
    <div class="hdiv"></div>
    <span class="htit">재고 Aging 관리</span>
    <span class="hbadge">AGING</span>
  </div>
  <div style="display:flex;align-items:center;gap:12px">
    <a href="PSI_대시보드_260319.html" class="btn-nav">
      <svg width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>PSI 시뮬레이션
    </a>
    <span class="dtime">기준일: ${TODAY_STR} &nbsp;|&nbsp; </span>
  </div>
</header>

<main>
  <!-- 스코어카드 -->
  <div class="sg">
    <div class="sc expired" onclick="setCatFilter('expired')">
      <div class="sc-label"><span class="dot"></span>유효기간 초과</div>
      <div class="sc-amt" id="amt-expired">${fmtAmt(atotals.expired)}</div>
      <div class="sc-batch" id="cnt-expired">${counts.expired.toLocaleString()}배치</div>
      <div class="sc-desc"></div>
    </div>
    <div class="sc near-expiry" onclick="setCatFilter('near')">
      <div class="sc-label"><span class="dot"></span>출고기간 초과</div>
      <div class="sc-amt" id="amt-near">${fmtAmt(atotals.near)}</div>
      <div class="sc-batch" id="cnt-near">${counts.near.toLocaleString()}배치</div>
      <div class="sc-desc">잔여유효기간 6개월 미만</div>
    </div>
    <div class="sc slow-move" onclick="setCatFilter('slow')">
      <div class="sc-label"><span class="dot"></span>부진재고</div>
      <div class="sc-amt" id="amt-slow">${fmtAmt(atotals.slow)}</div>
      <div class="sc-batch" id="cnt-slow">${counts.slow.toLocaleString()}배치</div>
      <div class="sc-desc">사용기한 &lt;24개월: 제조후 6개월↑ &nbsp;|&nbsp; 24~36개월: 12개월↑</div>
    </div>
    <div class="sc normal" onclick="setCatFilter('normal')">
      <div class="sc-label"><span class="dot"></span>정상재고</div>
      <div class="sc-amt" id="amt-normal">${fmtAmt(atotals.normal)}</div>
      <div class="sc-batch" id="cnt-normal">${counts.normal.toLocaleString()}배치</div>
      <div class="sc-desc"></div>
    </div>
  </div>

  <!-- 폐기예측 분석 -->
  <div style="margin-bottom:16px">
    <div style="margin-bottom:8px;display:flex;align-items:center;gap:10px">
      <span style="font-size:12px;font-weight:700;color:#9fa8da;letter-spacing:.4px">폐기예측 분석</span>
      <span style="font-size:11px;color:#3d4a6a;background:#1a2040;border:1px solid #2d3154;border-radius:5px;padding:2px 8px">FEFO 시뮬레이션 · SF ${sfMonths.length ? sfMonths[0] + '~' + sfMonths[sfMonths.length - 1] : '—'} · 이후 월 평균 적용</span>
    </div>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:10px">
      ${[['폐기예상', '① 폐기예상', '#ef5350', 'SF > 0 / 재고 대비 부족'], ['참고', '② 참고', '#ffca28', '판매예측 0 — 계획 재검토']].map(([cat, label, color, sub]) => {
  const stat = disposalSummary[cat];
  return '<div style="background:#191c2f;border:1px solid ' + color + ';border-radius:12px;padding:16px 20px;position:relative;overflow:hidden">'
    + '<div style="position:absolute;top:0;left:0;right:0;height:3px;background:' + color + '"></div>'
    + '<div style="font-size:12px;font-weight:700;color:' + color + ';margin-bottom:8px;display:flex;align-items:center;gap:6px">'
    + '<span style="width:7px;height:7px;border-radius:50%;background:' + color + ';display:inline-block;flex-shrink:0"></span>' + label + '</div>'
    + '<div style="font-size:26px;font-weight:700;color:' + color + ';line-height:1.1;margin-bottom:3px">' + fmtAmt(stat.amount) + '</div>'
    + '<div style="font-size:11px;color:#5c6bc0;margin-bottom:6px">' + stat.count + '품목</div>'
    + '<div style="font-size:10px;color:#3d4a6a;border-top:1px solid ' + color + '22;padding-top:6px">' + sub + '</div>'
    + '</div>';
}).join('')}
    </div>
    <div style="background:#191c2f;border:1px solid #2d3154;border-radius:10px;overflow:hidden">
      <div onclick="toggleDisposal(this)" style="padding:9px 16px;cursor:pointer;display:flex;align-items:center;justify-content:space-between;font-size:12px;color:#5c6bc0;user-select:none">
        <span>품목별 상세 (${disposalResults.length}품목)</span>
        <span class="dtoggle">▼ 펼치기</span>
      </div>
      <div class="ddetail" style="display:none;overflow-x:auto;max-height:340px;overflow-y:auto">
        <table style="width:100%;border-collapse:collapse;font-size:12px">
          <thead><tr style="background:#1a1d2e">${['분류', '유통', '팀', '제품코드', '제품명', '재고금액', '폐기예측금액', '폐기예측%', '비고'].map(h =>
  '<th style="padding:8px 12px;text-align:' + (['재고금액', '폐기예측금액', '폐기예측%'].includes(h) ? 'right' : 'left') + ';font-size:11px;font-weight:700;color:#5c6bc0;border-bottom:1px solid #2d3154;white-space:nowrap;position:sticky;top:0;background:#1a1d2e;z-index:5">' + h + '</th>'
).join('')
  }</tr></thead>
          <tbody>${disposalResults.slice(0, 500).map(p => {
    const cc = p.category === '폐기예상' ? '#ef5350' : p.category === '참고' ? '#ffca28' : '#78909c';
    const pct = p.total_amt > 0 ? Math.round((p.disposal_amt / p.total_amt) * 100) : 0;
    const pc = pct > 50 ? '#ef5350' : pct > 20 ? '#ff7043' : '#9fa8da';
    return '<tr style="border-bottom:1px solid rgba(45,49,84,.4)">'
      + '<td style="padding:7px 12px"><span style="padding:2px 8px;border-radius:20px;font-size:10px;font-weight:700;background:' + cc + '22;color:' + cc + ';border:1px solid ' + cc + '55;white-space:nowrap">' + p.category + '</span></td>'
      + '<td style="padding:7px 12px;color:#9fa8da;white-space:nowrap">' + (p.channel || '-') + '</td>'
      + '<td style="padding:7px 12px;color:#9fa8da;white-space:nowrap">' + (p.team || '-') + '</td>'
      + '<td style="padding:7px 12px;font-family:monospace;color:#7986cb;white-space:nowrap">' + p.code + '</td>'
      + '<td style="padding:7px 12px;max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#e8eaf6" title="' + (p.name || '').replace(/"/g, "&quot;") + '">' + (p.name || '-') + '</td>'
      + '<td style="padding:7px 12px;text-align:right;color:#a5d6a7;white-space:nowrap">' + fmtAmt(p.total_amt) + '</td>'
      + '<td style="padding:7px 12px;text-align:right;font-weight:600;color:' + cc + ';white-space:nowrap">' + (p.disposal_amt > 0 ? fmtAmt(p.disposal_amt) : '—') + '</td>'
      + '<td style="padding:7px 12px;text-align:right;color:' + pc + ';white-space:nowrap">' + (p.disposal_amt > 0 ? pct + '%' : '—') + '</td>'
      + '<td style="padding:7px 12px;font-size:11px;color:#5c6bc0;white-space:nowrap">' + (p.note || '-') + '</td>'
      + '</tr>';
  }).join('')}</tbody>
        </table>
      </div>
    </div>
  </div>

  <!-- 필터바 -->
  <div class="fbar">
    <span class="flabel">분류</span>
    <div class="fbtngrp">
      <button class="fbtn active" id="btn-all" onclick="setCatFilter('all')">전체</button>
      <button class="fbtn expired" id="btn-expired" onclick="setCatFilter('expired')">🔴 유효기간초과</button>
      <button class="fbtn near-expiry" id="btn-near" onclick="setCatFilter('near')">🟠 출고기간초과</button>
      <button class="fbtn slow-move" id="btn-slow" onclick="setCatFilter('slow')">🟡 부진재고</button>
      <button class="fbtn normal" id="btn-normal" onclick="setCatFilter('normal')">🟢 정상</button>
    </div>
    <span class="flabel">유통</span>
    <select class="fsel" id="f-dist" onchange="renderTable()">
      <option value="">전체</option>
      ${distSet.map(d => `<option value="${d}">${d}</option>`).join('')}
    </select>
    <span class="flabel">팀</span>
    <select class="fsel" id="f-team" onchange="renderTable()">
      <option value="">전체</option>
      ${teamSet.map(t => `<option value="${t}">${t}</option>`).join('')}
    </select>
    <span class="flabel">자재유형</span>
    <select class="fsel" id="f-mt" onchange="renderTable()">
      <option value="">전체</option>
      ${mtSet.map(t => `<option value="${t}">${t}</option>`).join('')}
    </select>
    <span class="flabel">Plant</span>
    <select class="fsel" id="f-plant" onchange="renderTable()">
      <option value="">전체</option>
      ${plantSet.map(p => `<option value="${p}">${p}</option>`).join('')}
    </select>
    <input type="text" class="fsearch" id="searchBox" placeholder="🔍 제품코드 / 제품명 / 배치번호" oninput="renderTable()">
    <button class="reset-btn" onclick="resetFilters()">↺ 초기화</button>
    <span class="stats-r" id="statsText"></span>
  </div>

  <!-- 컨트롤바 (부분합 토글 + 정렬 힌트) -->
  <div class="ctrl-bar">
    <button class="toggle-btn" id="subtotalBtn" onclick="toggleSubtotal()">
      <span id="subtotalIcon">☰</span> 제품코드별 부분합
    </button>
    <span class="sort-hint" id="sortHint">클릭: 정렬 | Shift+클릭: 다중 정렬</span>
  </div>

  <!-- 테이블 -->
  <div class="tw">
    <div class="tscroll">
      <div id="tableArea"></div>
    </div>
  </div>
</main>

<footer>© 2026 대웅제약 SCM팀 &nbsp;|&nbsp; Aging 재고 관리 대시보드 &nbsp;|&nbsp; 기준일: ${TODAY_STR} &nbsp;|&nbsp; 마스터 기준 운영제품만 집계</footer>

<script>
const TODAY = new Date('${TODAY_STR}');
const AGING_DATA = ${JSON.stringify(rows)};
let catFilter = 'all';
let showSubtotal = false;
// sortKeys: [{key, dir}] 다중 정렬
let sortKeys = [];

// ─── 필터 ───────────────────────────────────────────────────
function getFiltered() {
  const dist = document.getElementById('f-dist').value;
  const team = document.getElementById('f-team').value;
  const mt   = document.getElementById('f-mt').value;
  const plant= document.getElementById('f-plant').value;
  const q    = (document.getElementById('searchBox').value||'').toLowerCase();
  return AGING_DATA.filter(r => {
    if (catFilter !== 'all' && r.cat !== catFilter) return false;
    if (dist  && r.dist  !== dist)  return false;
    if (team  && r.team  !== team)  return false;
    if (mt    && r.mt    !== mt)    return false;
    if (plant && r.plant !== plant) return false;
    if (q && !(r.c+r.n+r.b).toLowerCase().includes(q)) return false;
    return true;
  });
}

function setCatFilter(f) {
  catFilter = f;
  ['all','expired','near','slow','normal'].forEach(k => {
    document.getElementById('btn-'+k)?.classList.toggle('active', k === f);
  });
  document.querySelectorAll('.sc').forEach(c => {
    const cl = c.classList;
    const match=(f==='expired'&&cl.contains('expired'))||(f==='near'&&cl.contains('near-expiry'))
      ||(f==='slow'&&cl.contains('slow-move'))||(f==='normal'&&cl.contains('normal'));
    cl.toggle('active', match && f!=='all');
  });
  renderTable();
}

function resetFilters() {
  catFilter = 'all';
  ['all','expired','near','slow','normal'].forEach(k =>
    document.getElementById('btn-'+k)?.classList.toggle('active', k === 'all'));
  document.querySelectorAll('.sc').forEach(c => c.classList.remove('active'));
  document.getElementById('f-dist').value = '';
  document.getElementById('f-team').value = '';
  document.getElementById('f-mt').value = '';
  document.getElementById('f-plant').value = '';
  document.getElementById('searchBox').value = '';
  sortKeys = [];
  renderTable();
}

// ─── 정렬 ───────────────────────────────────────────────────
const COL_MAP = {
  cat: r=>r.cat, dist: r=>r.dist, team: r=>r.team, mt: r=>r.mt, c: r=>r.c, n: r=>r.n,
  plant: r=>r.plant, b: r=>r.b, e: r=>r.e||'', q: r=>r.q, a: r=>r.a, ln: r=>r.ln
};

function handleSort(col, shiftKey) {
  const idx = sortKeys.findIndex(k => k.col === col);
  if (shiftKey) {
    if (idx === -1) sortKeys.push({ col, dir: 'asc' });
    else if (sortKeys[idx].dir === 'asc') sortKeys[idx].dir = 'desc';
    else sortKeys.splice(idx, 1);
  } else {
    if (sortKeys.length === 1 && sortKeys[0].col === col) {
      sortKeys[0].dir = sortKeys[0].dir === 'asc' ? 'desc' : 'asc';
    } else {
      sortKeys = [{ col, dir: 'asc' }];
    }
  }
  renderTable();
}

function sortRows(arr) {
  if (!sortKeys.length) return arr;
  return [...arr].sort((a, b) => {
    for (const { col, dir } of sortKeys) {
      const fn = COL_MAP[col];
      const av = fn(a), bv = fn(b);
      let cmp = 0;
      if (typeof av === 'number') cmp = av - bv;
      else cmp = String(av||'').localeCompare(String(bv||''), 'ko');
      if (cmp !== 0) return dir === 'asc' ? cmp : -cmp;
    }
    return 0;
  });
}

// ─── 부분합 토글 ──────────────────────────────────────────────
function toggleSubtotal() {
  showSubtotal = !showSubtotal;
  const btn = document.getElementById('subtotalBtn');
  const icon = document.getElementById('subtotalIcon');
  btn.classList.toggle('on', showSubtotal);
  icon.textContent = showSubtotal ? '✓' : '☰';
  renderTable();
}

// ─── 표시 유틸 ──────────────────────────────────────────────
function fmtN(n) { return n != null ? n.toLocaleString('ko-KR') : '-'; }
function fmtD(s) { if (!s) return '-'; const [y,m,d]=s.split('-'); return y+'.'+m+'.'+d; }
function fmtAmtFull(n) {
  if (!n || n === 0) return '-';
  return Math.round(n).toLocaleString('ko-KR');
}
function fmtAmtScorecard(n) {
  if (!n || n === 0) return '-';
  const abs = Math.abs(n);
  if (abs >= 1e8) return (n / 1e8).toFixed(1) + '억원';
  if (abs >= 1e6) return Math.round(n / 1e4).toLocaleString('ko-KR') + '만원';
  return n.toLocaleString('ko-KR') + '원';
}

function updateScorecards() {
  const dist = document.getElementById('f-dist').value;
  const team = document.getElementById('f-team').value;
  const mt   = document.getElementById('f-mt').value;
  const plant= document.getElementById('f-plant').value;
  const q    = (document.getElementById('searchBox').value||'').toLowerCase();

  const baseRows = AGING_DATA.filter(r => {
    if (dist  && r.dist  !== dist)  return false;
    if (team  && r.team  !== team)  return false;
    if (mt    && r.mt    !== mt)    return false;
    if (plant && r.plant !== plant) return false;
    if (q && !(r.c+r.n+r.b).toLowerCase().includes(q)) return false;
    return true;
  });

  const cnt = { expired: 0, near: 0, slow: 0, normal: 0 };
  const amt = { expired: 0, near: 0, slow: 0, normal: 0 };
  baseRows.forEach(r => {
    if(cnt[r.cat] !== undefined) {
      cnt[r.cat]++;
      amt[r.cat] += r.a;
    }
  });

  document.getElementById('amt-expired').textContent = fmtAmtScorecard(amt.expired);
  document.getElementById('cnt-expired').textContent = cnt.expired.toLocaleString('ko-KR') + '배치';

  document.getElementById('amt-near').textContent = fmtAmtScorecard(amt.near);
  document.getElementById('cnt-near').textContent = cnt.near.toLocaleString('ko-KR') + '배치';

  document.getElementById('amt-slow').textContent = fmtAmtScorecard(amt.slow);
  document.getElementById('cnt-slow').textContent = cnt.slow.toLocaleString('ko-KR') + '배치';

  document.getElementById('amt-normal').textContent = fmtAmtScorecard(amt.normal);
  document.getElementById('cnt-normal').textContent = cnt.normal.toLocaleString('ko-KR') + '배치';
}

const BADGES = {
  expired: '<span class="badge be">🔴 유효기간초과</span>',
  near:    '<span class="badge bn">🟠 출고기간초과</span>',
  slow:    '<span class="badge bs">🟡 부진재고</span>',
  normal:  '<span class="badge bg">🟢 정상</span>',
};

const COLS = [
  {key:'cat',  label:'분류'},
  {key:'dist', label:'유통'},
  {key:'team', label:'팀'},
  {key:'mt',   label:'자재유형'},
  {key:'c',    label:'제품코드'},
  {key:'n',    label:'제품명'},
  {key:'plant',label:'Plant'},
  {key:'b',    label:'배치번호'},
  {key:'e',    label:'만료일'},
  {key:'q',    label:'수량(EA)',   cls:'td-r'},
  {key:'a',    label:'재고금액(원)', cls:'td-r td-amt'},
  {key:'ln',   label:'저장위치'},
];

// ─── 렌더 ────────────────────────────────────────────────────
function renderTable() {
  updateScorecards();
  let rows = getFiltered();
  document.getElementById('statsText').textContent = rows.length.toLocaleString()+'건';
  if (!rows.length) {
    document.getElementById('tableArea').innerHTML = '<div class="empty"><div style="font-size:36px;margin-bottom:10px">🔍</div>검색 결과가 없습니다</div>';
    return;
  }
  rows = sortRows(rows);

  // 헤더
  let html = '<table><thead><tr>';
  COLS.forEach(col => {
    const sk = sortKeys.find(k => k.col === col.key);
    const cls = sk ? sk.dir : '';
    html += '<th class="' + cls + '" onclick="handleSort(\\\'' + col.key + '\\\',event.shiftKey)" title="Shift+클릭: 다중정렬">' + col.label + '<i class="sort-icon"></i></th>';
  });
  html += '</tr></thead><tbody>';

  if (showSubtotal) {
    // 제품코드별 부분합
    const groups = {};
    const groupOrder = [];
    rows.forEach(r => {
      if (!groups[r.c]) { groups[r.c] = { name: r.n, rows: [], tq: 0, ta: 0 }; groupOrder.push(r.c); }
      groups[r.c].rows.push(r);
      groups[r.c].tq += r.q;
      groups[r.c].ta += r.a;
    });
    groupOrder.forEach(code => {
      const g = groups[code];
      // 상세 rows
      g.rows.forEach(r => { html += buildRow(r); });
      // 부분합 row
      html += '<tr class="subtotal-row">'
        + '<td colspan="8">▸ 소계 &nbsp;' + code + ' ' + g.name + '</td>'
        + '<td class="td-r">' + fmtN(g.tq) + '</td>'
        + '<td class="td-r td-amt">' + fmtAmtFull(g.ta) + '</td>'
        + '<td></td></tr>';
    });
  } else {
    const display = rows.slice(0, 3000);
    display.forEach(r => { html += buildRow(r); });
    if (rows.length > 3000)
      html += '<tr><td colspan="11" style="text-align:center;padding:10px;color:var(--muted)">상위 3,000건 표시 (전체 '+rows.length.toLocaleString()+'건)</td></tr>';
  }

  html += '</tbody></table>';
  document.getElementById('tableArea').innerHTML = html;
}

function buildRow(r) {
  const isExp = r.cat === 'expired';
  return '<tr class="detail-row">'
    + '<td>' + BADGES[r.cat] + '</td>'
    + '<td class="td-muted">' + (r.dist||'-') + '</td>'
    + '<td class="td-muted">' + (r.team||'-') + '</td>'
    + '<td class="td-muted">' + (r.mt||'-') + '</td>'
    + '<td class="td-muted">' + r.c + '</td>'
    + '<td class="td-name" title="' + r.n.replace(/"/g,'&quot;') + '">' + r.n + '</td>'
    + '<td class="td-muted">' + r.plant + '</td>'
    + '<td class="td-batch">' + (r.b||'-') + '</td>'
    + '<td class="td-date' + (isExp?' td-exp':'') + '">' + fmtD(r.e) + '</td>'
    + '<td class="td-r">' + fmtN(r.q) + '</td>'
    + '<td class="td-amt">' + fmtAmtFull(r.a) + '</td>'
    + '<td class="td-loc" title="' + (r.ln||r.lc) + '">' + (r.ln||r.lc) + '</td>'
    + '</tr>';
}

function toggleDisposal(el) {
  const detail = el.parentElement.querySelector('.ddetail');
  const icon = el.querySelector('.dtoggle');
  const hidden = detail.style.display === 'none';
  detail.style.display = hidden ? 'block' : 'none';
  if (icon) icon.textContent = hidden ? '▲ 접기' : '▼ 펼치기';
}

renderTable();
</script>
</body>
</html>`;

fs.writeFileSync(BASE + 'Aging_대시보드_260320.html', html, 'utf8');
console.log('완료! 크기:', (fs.statSync(BASE + 'Aging_대시보드_260320.html').size / 1024).toFixed(0), 'KB');

