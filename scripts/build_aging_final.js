/**
 * Aging 대시보드 빌드 스크립트 v3
 * 변경:
 *   1. 스코어카드에 가용재고 금액 추가
 *   2. 차트 섹션 삭제
 *   3. 필터: 유통, 자재유형, 제품코드, Plant
 *   4. 테이블 컬럼: 배치번호, 만료일, 가용재고 수량, 가용재고 금액, 저장위치
 */
const fs = require('fs');
const BASE = 'C:/Users/User/Desktop/5. DCM/x.클로드/';
const AGING_DIR = BASE + 'Aging/';
const TODAY_STR = '2026-03-06';
const TODAY = new Date(TODAY_STR);

// 저장위치 파일에서 오른쪽 리스트(제외 목록) 파싱
function getExcludeLocations() {
  const text = fs.readFileSync(AGING_DIR + "저장위치_'26.02_저장위치.csv", 'utf8').replace(/^\uFEFF/, '');
  const lines = text.replace(/\r/g, '').split('\n');
  const ex = new Set();
  for (let i = 1; i < lines.length; i++) {
    const code = (lines[i].split(',')[3] || '').trim();
    if (code) ex.add(code);
  }
  return ex;
}

function splitCSVLine(line) {
  const res = [];
  let cur = '', inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') { inQ = !inQ; continue; }
    if (ch === ',' && !inQ) { res.push(cur); cur = ''; continue; }
    cur += ch;
  }
  res.push(cur);
  return res;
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

// ─── 제외 저장위치 ───────────────────────────────────────────
const EXCLUDE_LOCS = getExcludeLocations();
console.log('제외 저장위치:', [...EXCLUDE_LOCS]);

// ─── 마스터 (제품코드 → {사용기한, 유통}) ────────────────────
const masterRows = parseCSV(fs.readFileSync(AGING_DIR + "마스터_'26.02_마스터.csv", 'utf8'));
const masterMap = {};
masterRows.forEach(r => {
  const code = (r['제품코드'] || '').trim();
  const lifeRaw = (r['사용기한'] || '').trim();
  const m = lifeRaw.match(/\d+/);
  if (code) masterMap[code] = { life: m ? parseInt(m[0]) : null, dist: (r['유통'] || '').trim() };
});
const masterCodes = new Set(Object.keys(masterMap));
console.log(`마스터 제품코드: ${masterCodes.size}개`);

// ─── 재고 ────────────────────────────────────────────────────
const invRows = parseCSV(fs.readFileSync(AGING_DIR + '배치별재고정보_20260301_172315_Data.csv', 'utf8'));
console.log(`전체 재고 rows: ${invRows.length}`);

// ─── 분류 ────────────────────────────────────────────────────
function classify(expiryDate, mfgDate, matCode) {
  if (expiryDate && expiryDate < TODAY) return 'expired';
  const rem = expiryDate ? Math.floor((expiryDate - TODAY) / 86400000) : null;
  if (rem !== null && rem < 180) return 'near';
  const info = masterMap[matCode];
  const life = info ? info.life : null;
  if (mfgDate && life) {
    const mo = (TODAY - mfgDate) / (30.44 * 86400000);
    if (life < 24 && mo >= 6) return 'slow';
    if (life >= 24 && life <= 36 && mo >= 12) return 'slow';
  }
  return 'normal';
}

// ─── 처리 ────────────────────────────────────────────────────
let skipLoc = 0, skipMaster = 0;
const rows = [];

invRows.forEach(r => {
  const locCode = (r['저장 위치'] || '').trim();
  const matCode = (r['자재'] || '').trim();
  const qty = parseNum(r['가용']) + parseNum(r['품질 검사']) + parseNum(r['보류 재고']);
  const amt = parseNum(r['가용재고 금액']) + parseNum(r['검사재고 금액']) + parseNum(r['보류재고 금액']);

  if (EXCLUDE_LOCS.has(locCode)) { skipLoc++; return; }
  if (!masterCodes.has(matCode)) { skipMaster++; return; }
  if (qty <= 0) return;

  const mfgDate = parseDate(r['배치생산일']);
  const expiryDate = parseDate(r['배치만료일']);
  const cat = classify(expiryDate, mfgDate, matCode);
  const info = masterMap[matCode] || {};

  rows.push({
    dist: info.dist || '',             // 유통 (ETC/CH/의료기기)
    mt: (r['자재 유형'] || '').trim(), // 자재유형
    c: matCode,                        // 제품코드
    n: (r['자재 내역'] || '').trim(),  // 제품명
    plant: (r['플랜트'] || '').trim(), // 플랜트코드
    pname: (r['플랜트명'] || '').trim(), // 플랜트명
    lc: locCode,
    ln: (r['저장 위치 내역'] || '').trim(),
    b: (r['배치'] || '').trim(),
    m: fmtDate(mfgDate),
    e: fmtDate(expiryDate),
    q: Math.round(qty),
    a: Math.round(amt),                // 금액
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
const qtotals = { expired: 0, near: 0, slow: 0, normal: 0 };
const atotals = { expired: 0, near: 0, slow: 0, normal: 0 };
rows.forEach(r => { counts[r.cat]++; qtotals[r.cat] += r.q; atotals[r.cat] += r.a; });

console.log('\n=== 필터링 ===');
console.log('제외(저장위치):', skipLoc, '제외(마스터미포함):', skipMaster);
console.log('\n=== 분류 ===');
Object.entries(counts).forEach(([k, v]) => console.log(k, ':', v, '배치, 금액:', Math.round(atotals[k]).toLocaleString(), '원'));
console.log('총 배치:', rows.length);

// 유통/자재유형/Plant 고유값 수집 (필터용)
const distSet = [...new Set(rows.map(r => r.dist).filter(Boolean))].sort();
const mtSet = [...new Set(rows.map(r => r.mt).filter(Boolean))].sort();
const plantSet = [...new Set(rows.map(r => r.plant + '|' + r.pname).filter(Boolean))].sort();

// ─── HTML ────────────────────────────────────────────────────
function fmtAmt(n) {
  if (!n) return '-';
  if (Math.abs(n) >= 1e8) return (n / 1e8).toFixed(1) + '억';
  if (Math.abs(n) >= 1e4) return (n / 1e4).toFixed(0) + '만';
  return n.toLocaleString();
}

const html = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>재고 Aging 관리 대시보드 | SCM S&OP 시스템</title>
<style>
  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap');
  :root{--bg-primary:#0f1117;--bg-card:#20243a;--bg-hover:#252943;--border:#2d3154;--text-primary:#e8eaf6;--text-secondary:#9fa8da;--text-muted:#5c6bc0;--accent:#5c6bc0;--accent-hover:#7986cb;--red:#ef5350;--red-soft:#3d1f1f;--orange:#ff7043;--orange-soft:#3d2a1a;--yellow:#ffca28;--yellow-soft:#3d3a10;--green:#66bb6a;--green-soft:#1a3d1e;--shadow:0 4px 20px rgba(0,0,0,.5)}
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:'Inter',sans-serif;background:var(--bg-primary);color:var(--text-primary);min-height:100vh}
  header{background:linear-gradient(135deg,#1a1d27,#20243a);border-bottom:1px solid var(--border);padding:0 28px;display:flex;align-items:center;justify-content:space-between;height:62px;position:sticky;top:0;z-index:100;box-shadow:var(--shadow)}
  .hl{display:flex;align-items:center;gap:16px}
  .logo{font-size:18px;font-weight:700;background:linear-gradient(135deg,#7986cb,#64b5f6);-webkit-background-clip:text;-webkit-text-fill-color:transparent}
  .hdiv{width:1px;height:24px;background:var(--border)}
  .htit{font-size:14px;color:var(--text-secondary);font-weight:500}
  .hbadge{background:linear-gradient(135deg,#3949ab,#1e3a8a);font-size:11px;padding:3px 10px;border-radius:20px;color:#93c5fd;font-weight:600}
  .hr{display:flex;align-items:center;gap:12px}
  .btn-nav{background:var(--bg-card);border:1px solid var(--border);color:var(--text-secondary);padding:7px 16px;border-radius:8px;font-size:13px;cursor:pointer;font-family:inherit;transition:all .2s;text-decoration:none;display:inline-flex;align-items:center;gap:6px}
  .btn-nav:hover{background:var(--bg-hover);color:var(--text-primary);border-color:var(--accent)}
  .dtime{font-size:12px;color:var(--text-muted)}
  main{padding:24px 28px;max-width:1700px;margin:0 auto}
  /* ── 스코어카드 ── */
  .sg{display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin-bottom:20px}
  .sc{background:var(--bg-card);border:1px solid var(--border);border-radius:14px;padding:18px 20px;cursor:pointer;transition:all .25s;position:relative;overflow:hidden}
  .sc::before{content:'';position:absolute;top:0;left:0;right:0;height:3px}
  .sc.expired::before{background:linear-gradient(90deg,#ef5350,#e53935)}
  .sc.near-expiry::before{background:linear-gradient(90deg,#ff7043,#f4511e)}
  .sc.slow-move::before{background:linear-gradient(90deg,#ffca28,#f9a825)}
  .sc.normal::before{background:linear-gradient(90deg,#66bb6a,#43a047)}
  .sc:hover{transform:translateY(-3px);box-shadow:0 8px 28px rgba(0,0,0,.5)}
  .sc.active{border-color:var(--accent-hover);background:var(--bg-hover)}
  .slabel{font-size:11px;color:var(--text-secondary);font-weight:600;margin-bottom:10px;display:flex;align-items:center;gap:6px;letter-spacing:.3px;text-transform:uppercase}
  .dot{width:7px;height:7px;border-radius:50%}
  .expired .dot{background:#ef5350}.near-expiry .dot{background:#ff7043}.slow-move .dot{background:#ffca28}.normal .dot{background:#66bb6a}
  .scount{font-size:32px;font-weight:700;line-height:1;margin-bottom:4px}
  .expired .scount{color:#ef5350}.near-expiry .scount{color:#ff7043}.slow-move .scount{color:#ffca28}.normal .scount{color:#66bb6a}
  .ssub{font-size:11px;color:var(--text-muted);margin-bottom:8px}
  .samt{font-size:18px;font-weight:600;padding:6px 10px;border-radius:8px;display:inline-block;margin-top:4px}
  .expired .samt{background:rgba(239,83,80,.12);color:#ef9a9a}
  .near-expiry .samt{background:rgba(255,112,67,.12);color:#ffab91}
  .slow-move .samt{background:rgba(255,202,40,.12);color:#ffe082}
  .normal .samt{background:rgba(102,187,106,.12);color:#a5d6a7}
  /* ── 필터바 ── */
  .filter-bar{background:var(--bg-card);border:1px solid var(--border);border-radius:12px;padding:14px 18px;margin-bottom:16px;display:flex;align-items:center;gap:12px;flex-wrap:wrap}
  .filter-bar label{font-size:11px;color:var(--text-muted);font-weight:600;white-space:nowrap}
  .fselect{background:#1a1d2e;border:1px solid var(--border);border-radius:8px;padding:7px 12px;color:var(--text-primary);font-family:inherit;font-size:12px;cursor:pointer;transition:border-color .2s;min-width:120px}
  .fselect:focus{outline:none;border-color:var(--accent)}
  .search-box{background:#1a1d2e;border:1px solid var(--border);border-radius:8px;padding:7px 12px;color:var(--text-primary);font-family:inherit;font-size:12px;width:220px;transition:border-color .2s}
  .search-box:focus{outline:none;border-color:var(--accent)}
  .search-box::placeholder{color:var(--text-muted)}
  .fbtn-wrap{display:flex;gap:6px;align-items:center;margin-left:4px}
  .fbtn{background:var(--bg-card);border:1px solid var(--border);border-radius:8px;padding:7px 14px;color:var(--text-secondary);font-family:inherit;font-size:12px;cursor:pointer;transition:all .2s;white-space:nowrap}
  .fbtn:hover{background:var(--bg-hover);color:var(--text-primary);border-color:var(--accent)}
  .fbtn.active{border-color:var(--accent-hover);color:var(--accent-hover);background:rgba(121,134,203,.12)}
  .fbtn.expired.active{border-color:#ef5350;color:#ef5350;background:#3d1f1f}
  .fbtn.near-expiry.active{border-color:#ff7043;color:#ff7043;background:#3d2a1a}
  .fbtn.slow-move.active{border-color:#ffca28;color:#ffca28;background:#3d3a10}
  .fbtn.normal.active{border-color:#66bb6a;color:#66bb6a;background:#1a3d1e}
  .stats-r{margin-left:auto;font-size:12px;color:var(--text-muted);white-space:nowrap}
  .reset-btn{background:none;border:1px solid var(--border);border-radius:8px;padding:7px 12px;color:var(--text-muted);font-family:inherit;font-size:12px;cursor:pointer;transition:all .2s}
  .reset-btn:hover{border-color:var(--accent);color:var(--text-secondary)}
  /* ── 테이블 ── */
  .tw{background:var(--bg-card);border:1px solid var(--border);border-radius:14px;overflow:hidden;box-shadow:var(--shadow)}
  .thbar{padding:14px 20px;border-bottom:1px solid var(--border);display:flex;align-items:center;justify-content:space-between}
  .thtit{font-size:14px;font-weight:600}
  .tscroll{overflow-x:auto;max-height:calc(100vh - 320px);overflow-y:auto}
  table{width:100%;border-collapse:collapse;font-size:13px}
  thead th{background:#1a1d2e;padding:11px 14px;text-align:left;font-size:11px;font-weight:600;color:var(--text-muted);letter-spacing:.5px;text-transform:uppercase;position:sticky;top:0;border-bottom:1px solid var(--border);white-space:nowrap;cursor:pointer;user-select:none}
  thead th:hover{color:var(--text-secondary)}
  tbody tr{border-bottom:1px solid rgba(45,49,84,.5);transition:background .12s}
  tbody tr:hover{background:rgba(92,107,192,.07)}
  tbody td{padding:10px 14px;white-space:nowrap}
  .badge{display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border-radius:20px;font-size:11px;font-weight:600}
  .be{background:#3d1f1f;color:#ef5350;border:1px solid rgba(239,83,80,.3)}
  .bn{background:#3d2a1a;color:#ff7043;border:1px solid rgba(255,112,67,.3)}
  .bs{background:#3d3a10;color:#ffca28;border:1px solid rgba(255,202,40,.3)}
  .bg{background:#1a3d1e;color:#66bb6a;border:1px solid rgba(102,187,106,.3)}
  .td-name{max-width:200px;overflow:hidden;text-overflow:ellipsis;font-weight:500}
  .td-mono{font-family:monospace;color:var(--text-muted);font-size:12px}
  .td-batch{font-family:monospace;color:var(--accent-hover);font-size:12px}
  .td-r{text-align:right}
  .td-c{text-align:center}
  .td-date{font-size:12px;color:var(--text-secondary)}
  .exp-red{color:#ef5350;font-weight:600}
  .rem-neg{color:#ef5350;font-weight:600}.rem-warn{color:#ff7043;font-weight:600}.rem-ok{color:#66bb6a}
  .td-loc{font-size:12px;color:var(--text-secondary);max-width:140px;overflow:hidden;text-overflow:ellipsis}
  .td-amt{text-align:right;font-size:12px;color:#a5d6a7;font-weight:500}
  .empty{text-align:center;padding:60px;color:var(--text-muted)}
  footer{border-top:1px solid var(--border);padding:14px 28px;text-align:center;font-size:12px;color:var(--text-muted);margin-top:24px}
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
  <div class="hr">
    <a href="PSI_대시보드_260224.html" class="btn-nav">
      <svg width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
      PSI 시뮬레이션
    </a>
    <span class="dtime">기준일: ${TODAY_STR} &nbsp;|&nbsp; 운영 배치: ${rows.length.toLocaleString()}개</span>
  </div>
</header>

<main>
  <!-- 스코어카드 -->
  <div class="sg">
    <div class="sc expired" onclick="setCatFilter('expired')">
      <div class="slabel"><span class="dot"></span>유효기간 초과</div>
      <div class="scount">${counts.expired.toLocaleString()}</div>
      <div class="ssub">배치 수</div>
      <div class="samt">₩ ${fmtAmt(atotals.expired)}</div>
    </div>
    <div class="sc near-expiry" onclick="setCatFilter('near')">
      <div class="slabel"><span class="dot"></span>출고기간 초과</div>
      <div class="scount">${counts.near.toLocaleString()}</div>
      <div class="ssub">잔여유효기간 6개월 미만</div>
      <div class="samt">₩ ${fmtAmt(atotals.near)}</div>
    </div>
    <div class="sc slow-move" onclick="setCatFilter('slow')">
      <div class="slabel"><span class="dot"></span>부진재고</div>
      <div class="scount">${counts.slow.toLocaleString()}</div>
      <div class="ssub">제조후 기준 초과</div>
      <div class="samt">₩ ${fmtAmt(atotals.slow)}</div>
    </div>
    <div class="sc normal" onclick="setCatFilter('normal')">
      <div class="slabel"><span class="dot"></span>정상재고</div>
      <div class="scount">${counts.normal.toLocaleString()}</div>
      <div class="ssub">배치 수</div>
      <div class="samt">₩ ${fmtAmt(atotals.normal)}</div>
    </div>
  </div>

  <!-- 필터바 -->
  <div class="filter-bar">
    <label>분류</label>
    <div class="fbtn-wrap">
      <button class="fbtn active" id="btn-all" onclick="setCatFilter('all')">전체</button>
      <button class="fbtn expired" id="btn-expired" onclick="setCatFilter('expired')">🔴 유효기간초과</button>
      <button class="fbtn near-expiry" id="btn-near" onclick="setCatFilter('near')">🟠 출고기간초과</button>
      <button class="fbtn slow-move" id="btn-slow" onclick="setCatFilter('slow')">🟡 부진재고</button>
      <button class="fbtn normal" id="btn-normal" onclick="setCatFilter('normal')">🟢 정상</button>
    </div>
    <label>유통</label>
    <select class="fselect" id="f-dist" onchange="renderTable()">
      <option value="">전체</option>
      ${distSet.map(d => `<option value="${d}">${d}</option>`).join('')}
    </select>
    <label>자재유형</label>
    <select class="fselect" id="f-mt" onchange="renderTable()">
      <option value="">전체</option>
      ${mtSet.map(t => `<option value="${t}">${t}</option>`).join('')}
    </select>
    <label>Plant</label>
    <select class="fselect" id="f-plant" onchange="renderTable()">
      <option value="">전체</option>
      ${plantSet.map(p => { const [code, name] = p.split('|'); return `<option value="${code}">${code} ${name}</option>`; }).join('')}
    </select>
    <input type="text" class="search-box" id="searchBox" placeholder="🔍 제품코드 / 제품명 / 배치번호" oninput="renderTable()">
    <button class="reset-btn" onclick="resetFilters()">↺ 초기화</button>
    <span class="stats-r" id="statsText"></span>
  </div>

  <!-- 테이블 -->
  <div class="tw">
    <div class="thbar">
      <span class="thtit">배치별 재고 상세</span>
      <span style="font-size:11px;color:var(--text-muted)">* 마스터 미등록 제품 및 제외 저장위치(환입/STL 등) 필터링 적용</span>
    </div>
    <div class="tscroll">
      <div id="tableArea"></div>
    </div>
  </div>
</main>

<footer>© 2026 대웅제약 공급관리팀 &nbsp;|&nbsp; Aging 재고 관리 대시보드 &nbsp;|&nbsp; 기준일: ${TODAY_STR}</footer>

<script>
const TODAY = new Date('${TODAY_STR}');
const AGING_DATA = ${JSON.stringify(rows)};
let currentFilter = 'all';

function fmtN(n) { return n != null ? n.toLocaleString('ko-KR') : '-'; }
function fmtD(s) { if (!s) return '-'; const [y,m,d] = s.split('-'); return y+'.'+m+'.'+d; }
function fmtAmt(n) {
  if (!n || n === 0) return '-';
  const abs = Math.abs(n);
  if (abs >= 1e8) return (n/1e8).toFixed(1)+'억원';
  if (abs >= 1e6) return Math.round(n/1e6).toLocaleString()+'백만원';
  if (abs >= 1e4) return Math.round(n/1e4).toLocaleString()+'만원';
  return n.toLocaleString()+'원';
}

function getFiltered() {
  const cat = currentFilter;
  const dist = document.getElementById('f-dist').value;
  const mt = document.getElementById('f-mt').value;
  const plant = document.getElementById('f-plant').value;
  const q = (document.getElementById('searchBox').value || '').toLowerCase();
  return AGING_DATA.filter(r => {
    if (cat !== 'all' && r.cat !== cat) return false;
    if (dist && r.dist !== dist) return false;
    if (mt && r.mt !== mt) return false;
    if (plant && r.plant !== plant) return false;
    if (q && !(r.c + r.n + r.b).toLowerCase().includes(q)) return false;
    return true;
  });
}

function setCatFilter(f) {
  currentFilter = f;
  ['all','expired','near','slow','normal'].forEach(k => {
    document.getElementById('btn-'+k)?.classList.toggle('active', k === f);
  });
  document.querySelectorAll('.sc').forEach(c => {
    const cl = c.classList;
    const match = (f==='expired'&&cl.contains('expired'))||(f==='near'&&cl.contains('near-expiry'))
      ||(f==='slow'&&cl.contains('slow-move'))||(f==='normal'&&cl.contains('normal'));
    cl.toggle('active', match && f!=='all');
  });
  renderTable();
}

function resetFilters() {
  currentFilter = 'all';
  ['all','expired','near','slow','normal'].forEach(k => {
    document.getElementById('btn-'+k)?.classList.toggle('active', k === 'all');
  });
  document.querySelectorAll('.sc').forEach(c => c.classList.remove('active'));
  document.getElementById('f-dist').value = '';
  document.getElementById('f-mt').value = '';
  document.getElementById('f-plant').value = '';
  document.getElementById('searchBox').value = '';
  renderTable();
}

function renderTable() {
  const rows = getFiltered();
  document.getElementById('statsText').textContent = rows.length.toLocaleString() + '건';
  if (!rows.length) {
    document.getElementById('tableArea').innerHTML = '<div class="empty"><div style="font-size:40px;margin-bottom:12px">🔍</div>검색 결과가 없습니다</div>';
    return;
  }
  const badges = {
    expired: '<span class="badge be">🔴 유효기간초과</span>',
    near:    '<span class="badge bn">🟠 출고기간초과</span>',
    slow:    '<span class="badge bs">🟡 부진재고</span>',
    normal:  '<span class="badge bg">🟢 정상</span>',
  };
  const display = rows.slice(0, 3000);
  let html = '<table><thead><tr>'
    + '<th>분류</th><th>유통</th><th>자재유형</th><th>제품코드</th><th>제품명</th><th>Plant</th>'
    + '<th>배치번호</th><th>만료일</th>'
    + '<th class="td-r">가용재고 수량</th><th class="td-r">가용재고 금액</th>'
    + '<th>저장위치</th>'
    + '</tr></thead><tbody>';

  display.forEach(r => {
    const rem = r.e ? Math.floor((new Date(r.e) - TODAY) / 86400000) : null;
    const remCls = rem === null ? '' : rem < 0 ? 'exp-red' : rem < 180 ? 'rem-warn' : 'rem-ok';
    html += '<tr>'
      + '<td>' + badges[r.cat] + '</td>'
      + '<td style="font-size:12px;color:var(--text-muted)">' + (r.dist || '-') + '</td>'
      + '<td class="td-mono">' + (r.mt || '-') + '</td>'
      + '<td class="td-mono">' + r.c + '</td>'
      + '<td class="td-name" title="' + r.n.replace(/"/g,'&quot;') + '">' + r.n + '</td>'
      + '<td style="font-size:12px;color:var(--text-muted)">' + r.plant + '</td>'
      + '<td class="td-batch">' + (r.b || '-') + '</td>'
      + '<td class="td-date' + (r.cat==='expired'?' exp-red':'') + '">' + fmtD(r.e) + '</td>'
      + '<td class="td-r">' + fmtN(r.q) + '</td>'
      + '<td class="td-amt">' + fmtAmt(r.a) + '</td>'
      + '<td class="td-loc" title="' + (r.ln||r.lc) + '">' + (r.ln||r.lc) + '</td>'
      + '</tr>';
  });
  html += '</tbody></table>';
  if (rows.length > 3000) html += '<div style="text-align:center;padding:10px;color:var(--text-muted);font-size:12px">상위 3,000건 표시 (전체 ' + rows.length.toLocaleString() + '건)</div>';
  document.getElementById('tableArea').innerHTML = html;
}

renderTable();
</script>
</body>
</html>`;

fs.writeFileSync(BASE + 'Aging_대시보드_260306.html', html, 'utf8');
const sz = fs.statSync(BASE + 'Aging_대시보드_260306.html').size;
console.log('\n완료! 파일 크기:', (sz / 1024).toFixed(0), 'KB');
