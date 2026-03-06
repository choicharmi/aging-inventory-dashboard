const path = require('path');
const xlsx = require('xlsx');
const fs = require('fs');
const dir = 'C:/Users/User/Desktop/5. DCM/재고결산';

// ============================================================
// STEP 1: Convert new Excel file to CSV
// ============================================================
console.log('[1/3] Loading new Excel file...');
const f = '복사본 □ETC 상품 결산 내역(2023-2026.01).xlsx';
const wb = xlsx.readFile(path.join(dir, f));
const ws = wb.Sheets['로우(상품전체)'];
const rawData = xlsx.utils.sheet_to_json(ws, { header: 1, defval: '' });
const headers = rawData[0];
const rows = rawData.slice(1);
console.log('Total rows:', rows.length);

// Save raw CSV
const csvLines = [headers.map(h => `"${String(h).replace(/"/g, '""')}"`).join(',')];
rows.forEach(row => {
  const escaped = row.map(v => {
    const s = String(v);
    if (s.includes(',') || s.includes('"') || s.includes('\n')) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  });
  csvLines.push(escaped.join(','));
});
fs.writeFileSync(path.join(dir, 'etc_inventory_raw.csv'), '\uFEFF' + csvLines.join('\n'), 'utf8');
console.log('Saved: etc_inventory_raw.csv');

// ============================================================
// STEP 2: Prepare dashboard data (target: 25년 10월~26년 1월)
// ============================================================
console.log('[2/3] Preparing dashboard data...');

// Build column index map
const COL = {};
headers.forEach((h, i) => { if (h) COL[String(h).trim()] = i; });

// Helper to get numeric value
const num = (row, colName) => Number(row[COL[colName]]) || 0;

// Normalize Plnt to string
const normPlnt = v => String(v).trim();

const TARGET_YM = ['2025-10', '2025-11', '2025-12', '2026-01'];

// Filter to 4 months for dashboard
const filtered = rows.filter(r => {
  const ym = r[0] + '-' + String(r[1]).padStart(2, '0');
  return TARGET_YM.includes(ym);
});
console.log('Filtered (4 months):', filtered.length);

// Compute derived columns for records
const records = filtered.map(row => {
  const plntInt = num(row, 'Plnt'); // may be number or string
  // 입고금액(플랜트제외) = 입고(금액)합계 - 플랜트간입고(금액) - 플랜트내입고(금액)
  const inboundExcl = num(row, '입고(금액)합계') - num(row, '플랜트간입고(금액)') - num(row, '플랜트내입고(금액)');
  // 소비금액(플랜트제외) = 소비(금액)합계 - 플랜트간출고(금액) - 플랜트내출고(금액)
  const consumeExcl = num(row, '소비(금액)합계') - num(row, '플랜트간출고(금액)') - num(row, '플랜트내출고(금액)');

  return {
    연도: row[0],
    월: row[1],
    ym: row[0] + '-' + String(row[1]).padStart(2, '0'),
    Plnt: normPlnt(row[COL['Plnt']]),       // normalized string
    평가클래스: row[COL['평가클래스']],
    품목유형: String(row[5] || '').trim(),   // F열 = col5 = 내역 (상품/완제품/반제품)
    자재코드: String(row[COL['자재']] || '').trim(),
    자재명: String(row[COL['자재 내역']] || '').trim(),
    자재유형: String(row[COL['자재 유형']] || '').trim(),
    자재유형내역: String(row[COL['자재 유형 내역']] || '').trim(),
    Unit: row[COL['Unit']],
    표준원가: num(row, '표준원가'),
    // 재고금액 컬럼 (사용자 지정)
    기초금액: num(row, '기초(금액)합계'),
    기말금액: num(row, '기말(금액)합계'),
    입고금액플랜트제외: inboundExcl,
    소비금액플랜트제외: consumeExcl,
    // 수량
    기초수량: num(row, '기초(수량)'),
    입고수량합계: num(row, '입고(수량)합계'),
    판매수량: num(row, '판매(수량)'),
    판매금액: num(row, '판매(금액)'),
    기말수량: num(row, '기말(수량)'),
    유통구분: String(row[COL['유통 구분']] || '').trim(),
    계층구조2: String(row[COL['계층구조2']] || '').trim(),
  };
});

// Monthly summary for all months (for trend chart)
const allMonths = {};
rows.forEach(row => {
  const ym = row[0] + '-' + String(row[1]).padStart(2, '0');
  if (!allMonths[ym]) allMonths[ym] = { 연도: row[0], 월: row[1], 기말금액: 0, 기초금액: 0, cnt: 0 };
  allMonths[ym].기말금액 += num(row, '기말(금액)합계');
  allMonths[ym].기초금액 += num(row, '기초(금액)합계');
  allMonths[ym].cnt++;
});
const monthlySummary = Object.entries(allMonths)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([ym, v]) => ({ ...v, ym }));

// Filter options (normalized)
const plntList = [...new Set(records.map(r => r.Plnt))].filter(Boolean).sort();
const 품목유형List = [...new Set(records.map(r => r.품목유형))].filter(Boolean).sort();
const matTypeList = [...new Set(records.map(r => r.자재유형))].filter(Boolean).sort();
const distList = [...new Set(records.map(r => r.유통구분))].filter(Boolean).sort();

console.log('Plnt (normalized):', plntList.join(', '));
console.log('품목유형 (F열):', 품목유형List.join(', '));
console.log('자재유형:', matTypeList.join(', '));
console.log('유통구분:', distList.join(', '));

const dashData = {
  records,
  monthlySummary,
  filters: { plntList, 품목유형List, matTypeList, distList },
  TARGET_YM,
  currentMonth: '2026-01',
  prevMonths: ['2025-10', '2025-11', '2025-12'],
};

fs.writeFileSync(path.join(dir, 'dashboard_data.json'), JSON.stringify(dashData), 'utf8');
console.log('Saved: dashboard_data.json (' + records.length + ' records)');

// ============================================================
// STEP 3: Generate dashboard HTML
// ============================================================
console.log('[3/3] Generating dashboard HTML...');
const dataJson = JSON.stringify(dashData);

const html = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>재고자산 결산 대시보드</title>
<script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js"><\/script>
<style>
  @import url('https://fonts.googleapis.com/css2?family=Pretendard:wght@300;400;500;600;700;800&display=swap');

  :root {
    --bg-primary: #f4f6fb;
    --bg-secondary: #ffffff;
    --bg-card: #ffffff;
    --bg-header: #ffffff;
    --accent-blue: #2563eb;
    --accent-blue-light: #dbeafe;
    --accent-teal: #0891b2;
    --accent-teal-light: #cffafe;
    --accent-orange: #ea580c;
    --accent-orange-light: #ffedd5;
    --accent-purple: #7c3aed;
    --accent-purple-light: #ede9fe;
    --accent-pink: #db2777;
    --accent-green: #059669;
    --accent-green-light: #d1fae5;
    --text-primary: #111827;
    --text-secondary: #4b5563;
    --text-muted: #9ca3af;
    --border: #e5e7eb;
    --border-focus: #93c5fd;
    --shadow: 0 1px 3px rgba(0,0,0,0.08), 0 1px 2px rgba(0,0,0,0.06);
    --shadow-md: 0 4px 6px rgba(0,0,0,0.07), 0 2px 4px rgba(0,0,0,0.06);
    --shadow-lg: 0 10px 15px rgba(0,0,0,0.08), 0 4px 6px rgba(0,0,0,0.05);
  }

  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: 'Pretendard', -apple-system, sans-serif; background: var(--bg-primary); color: var(--text-primary); min-height: 100vh; }

  /* Header */
  .header {
    background: var(--bg-header);
    border-bottom: 1px solid var(--border);
    padding: 16px 32px;
    display: flex; align-items: center; justify-content: space-between;
    position: sticky; top: 0; z-index: 100;
    box-shadow: var(--shadow);
  }
  .header-left { display: flex; align-items: center; gap: 14px; }
  .header-icon {
    width: 40px; height: 40px;
    background: linear-gradient(135deg, #2563eb, #0891b2);
    border-radius: 10px;
    display: flex; align-items: center; justify-content: center;
    font-size: 18px;
    box-shadow: 0 2px 8px rgba(37,99,235,0.3);
  }
  .header h1 { font-size: 18px; font-weight: 800; color: var(--text-primary); }
  .header-subtitle { font-size: 12px; color: var(--text-secondary); margin-top: 2px; }
  .header-badge {
    background: var(--accent-blue-light);
    color: var(--accent-blue);
    padding: 5px 14px; border-radius: 20px;
    font-size: 12px; font-weight: 700; letter-spacing: 0.3px;
  }

  /* Main */
  .main { padding: 24px 32px; max-width: 1800px; margin: 0 auto; }

  /* Period Tabs */
  .period-tabs { display: flex; gap: 6px; margin-bottom: 20px; }
  .period-tab {
    padding: 8px 18px; border-radius: 8px;
    border: 1.5px solid var(--border);
    background: var(--bg-card); color: var(--text-secondary);
    cursor: pointer; font-size: 13px; font-weight: 500;
    transition: all 0.15s; font-family: inherit;
    box-shadow: var(--shadow);
  }
  .period-tab:hover { border-color: var(--accent-blue); color: var(--accent-blue); box-shadow: var(--shadow-md); }
  .period-tab.active {
    background: var(--accent-blue); color: #fff;
    border-color: var(--accent-blue);
    box-shadow: 0 2px 8px rgba(37,99,235,0.25);
    font-weight: 700;
  }
  .period-tab.tab-current { border-color: var(--accent-teal); }
  .period-tab.tab-current.active { background: var(--accent-teal); border-color: var(--accent-teal); box-shadow: 0 2px 8px rgba(8,145,178,0.25); }

  /* Filter Bar */
  .filter-bar {
    background: var(--bg-card);
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 16px 20px;
    margin-bottom: 20px;
    display: flex; gap: 12px; flex-wrap: wrap; align-items: flex-start;
    box-shadow: var(--shadow);
  }
  .filter-group { display: flex; flex-direction: column; gap: 4px; }
  .filter-label { font-size: 11px; color: var(--text-muted); font-weight: 600; letter-spacing: 0.5px; }
  .filter-select-multi {
    background: #f9fafb;
    border: 1.5px solid var(--border);
    color: var(--text-primary);
    border-radius: 8px;
    padding: 4px 8px;
    font-size: 12px; font-family: inherit;
    outline: none; transition: border-color 0.15s;
    min-width: 140px;
    height: 80px; /* show ~4 options */
    cursor: pointer;
  }
  .filter-select-multi:focus { border-color: var(--accent-blue); box-shadow: 0 0 0 3px var(--accent-blue-light); }
  .filter-select-multi option { padding: 3px 6px; }
  .filter-select-multi option:checked { background: var(--accent-blue); color: #fff; }
  .filter-search-wrap { display: flex; flex-direction: column; gap: 4px; }
  .filter-search {
    background: #f9fafb;
    border: 1.5px solid var(--border);
    color: var(--text-primary);
    border-radius: 8px;
    padding: 7px 12px; font-size: 13px; font-family: inherit;
    outline: none; transition: border-color 0.15s;
    min-width: 220px;
  }
  .filter-search:focus { border-color: var(--accent-blue); box-shadow: 0 0 0 3px var(--accent-blue-light); }
  .filter-search::placeholder { color: var(--text-muted); }
  .filter-actions { display: flex; flex-direction: column; gap: 4px; justify-content: flex-end; padding-top: 18px; }
  .filter-reset {
    background: #fff; border: 1.5px solid var(--border); color: var(--text-secondary);
    border-radius: 8px; padding: 7px 14px; font-size: 12px;
    cursor: pointer; font-family: inherit; transition: all 0.15s; white-space: nowrap;
  }
  .filter-reset:hover { border-color: var(--accent-orange); color: var(--accent-orange); background: var(--accent-orange-light); }
  .filter-hint { font-size: 10px; color: var(--text-muted); }

  /* KPI Cards */
  .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; margin-bottom: 20px; }
  .kpi-card {
    background: var(--bg-card); border: 1px solid var(--border);
    border-radius: 12px; padding: 18px 20px;
    position: relative; overflow: hidden;
    box-shadow: var(--shadow); transition: box-shadow 0.15s, transform 0.15s;
  }
  .kpi-card:hover { box-shadow: var(--shadow-lg); transform: translateY(-1px); }
  .kpi-card-top { display: flex; align-items: flex-start; justify-content: space-between; margin-bottom: 10px; }
  .kpi-card-icon {
    width: 38px; height: 38px; border-radius: 10px;
    display: flex; align-items: center; justify-content: center; font-size: 18px;
  }
  .kpi-c1 .kpi-card-icon { background: var(--accent-blue-light); }
  .kpi-c2 .kpi-card-icon { background: var(--accent-purple-light); }
  .kpi-c3 .kpi-card-icon { background: var(--accent-green-light); }
  .kpi-c4 .kpi-card-icon { background: var(--accent-orange-light); }
  .kpi-label { font-size: 11px; color: var(--text-muted); font-weight: 600; letter-spacing: 0.5px; text-transform: uppercase; }
  .kpi-value { font-size: 26px; font-weight: 800; color: var(--text-primary); letter-spacing: -0.5px; }
  .kpi-c1 .kpi-value { color: var(--accent-blue); }
  .kpi-c2 .kpi-value { color: var(--accent-purple); }
  .kpi-c3 .kpi-value { color: var(--accent-green); }
  .kpi-c4 .kpi-value { color: var(--accent-orange); }
  .kpi-sub { font-size: 12px; color: var(--text-muted); margin-top: 2px; }
  .kpi-delta { font-size: 11px; font-weight: 700; margin-top: 6px; display: inline-block; padding: 2px 8px; border-radius: 6px; }
  .kpi-delta.up { background: var(--accent-green-light); color: var(--accent-green); }
  .kpi-delta.down { background: var(--accent-orange-light); color: var(--accent-orange); }
  .kpi-accent-bar { position: absolute; bottom: 0; left: 0; right: 0; height: 3px; border-radius: 0 0 12px 12px; }
  .kpi-c1 .kpi-accent-bar { background: linear-gradient(90deg, #2563eb, #0891b2); }
  .kpi-c2 .kpi-accent-bar { background: linear-gradient(90deg, #7c3aed, #db2777); }
  .kpi-c3 .kpi-accent-bar { background: linear-gradient(90deg, #059669, #0891b2); }
  .kpi-c4 .kpi-accent-bar { background: linear-gradient(90deg, #ea580c, #db2777); }

  /* Charts */
  .charts-row { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-bottom: 14px; }
  .charts-row-3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 14px; margin-bottom: 14px; }
  .chart-card {
    background: var(--bg-card); border: 1px solid var(--border);
    border-radius: 12px; padding: 18px 20px; box-shadow: var(--shadow);
  }
  .chart-header { display: flex; align-items: flex-start; justify-content: space-between; margin-bottom: 14px; }
  .chart-title { font-size: 13px; font-weight: 700; color: var(--text-primary); }
  .chart-subtitle { font-size: 11px; color: var(--text-muted); margin-top: 2px; }
  .chart-wrap { position: relative; height: 230px; }
  .chart-wrap-lg { position: relative; height: 280px; }

  /* Tables */
  .table-card {
    background: var(--bg-card); border: 1px solid var(--border);
    border-radius: 12px; padding: 18px 20px; margin-bottom: 16px;
    box-shadow: var(--shadow);
  }
  .section-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 14px; }
  .section-title { font-size: 13px; font-weight: 700; color: var(--text-primary); display: flex; align-items: center; gap: 8px; }
  .section-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--accent-blue); }
  .table-count { font-size: 12px; color: var(--text-muted); font-weight: 500; }
  .table-wrap { overflow-x: auto; max-height: 480px; overflow-y: auto; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  thead { position: sticky; top: 0; z-index: 5; }
  th {
    background: #f8fafc; color: var(--text-secondary);
    font-weight: 700; padding: 10px 12px; text-align: left;
    white-space: nowrap; border-bottom: 2px solid var(--border);
    font-size: 11px; letter-spacing: 0.3px;
    cursor: pointer; user-select: none;
  }
  th:hover { color: var(--accent-blue); }
  th.sort-asc::after { content: ' ↑'; color: var(--accent-blue); }
  th.sort-desc::after { content: ' ↓'; color: var(--accent-blue); }
  td {
    padding: 9px 12px; border-bottom: 1px solid #f3f4f6;
    color: var(--text-primary); white-space: nowrap;
    max-width: 200px; overflow: hidden; text-overflow: ellipsis;
  }
  tr:hover td { background: #f0f7ff; }
  td.num { text-align: right; font-variant-numeric: tabular-nums; font-weight: 500; }
  td.num-accent { text-align: right; font-variant-numeric: tabular-nums; font-weight: 700; color: var(--accent-blue); }

  /* Badges */
  .badge { display: inline-block; padding: 2px 9px; border-radius: 6px; font-size: 10px; font-weight: 700; }
  .badge-상품 { background: #dbeafe; color: #1d4ed8; }
  .badge-완제품 { background: #d1fae5; color: #065f46; }
  .badge-반제품 { background: #ede9fe; color: #5b21b6; }
  .badge-FERT { background: #d1fae5; color: #065f46; }
  .badge-HAWA { background: #dbeafe; color: #1d4ed8; }
  .badge-HAGU { background: #ede9fe; color: #5b21b6; }
  .month-badge { display: inline-block; padding: 2px 9px; border-radius: 6px; font-size: 10px; font-weight: 700; }
  .ym-2026-01 { background: #cffafe; color: #0e7490; border: 1px solid #a5f3fc; }
  .ym-2025-12 { background: #dbeafe; color: #1d4ed8; }
  .ym-2025-11 { background: #ede9fe; color: #5b21b6; }
  .ym-2025-10 { background: #ffedd5; color: #9a3412; }

  /* Monthly summary table */
  .summary-table tr.current-row td { background: #eff6ff !important; font-weight: 600; }
  .summary-table tr.current-row td:first-child { border-left: 3px solid var(--accent-blue); }
  .trend-up { color: var(--accent-green); font-weight: 700; }
  .trend-down { color: var(--accent-orange); font-weight: 700; }

  /* Pagination */
  .pagination { display: flex; gap: 5px; align-items: center; justify-content: flex-end; margin-top: 12px; flex-wrap: wrap; }
  .page-btn {
    background: #fff; border: 1.5px solid var(--border); color: var(--text-secondary);
    padding: 5px 11px; border-radius: 7px; cursor: pointer; font-size: 12px;
    font-family: inherit; transition: all 0.15s;
  }
  .page-btn:hover { border-color: var(--accent-blue); color: var(--accent-blue); }
  .page-btn.active { background: var(--accent-blue); color: #fff; border-color: var(--accent-blue); }
  .page-info { font-size: 12px; color: var(--text-muted); margin-left: 4px; }

  /* Scrollbar */
  ::-webkit-scrollbar { width: 6px; height: 6px; }
  ::-webkit-scrollbar-track { background: #f3f4f6; }
  ::-webkit-scrollbar-thumb { background: #d1d5db; border-radius: 3px; }
  ::-webkit-scrollbar-thumb:hover { background: #9ca3af; }
</style>
</head>
<body>

<header class="header">
  <div class="header-left">
    <div class="header-icon">📦</div>
    <div>
      <h1>재고자산 결산 대시보드</h1>
      <div class="header-subtitle">ETC 상품 결산 현황 | 2023-2026.01 데이터 기준</div>
    </div>
  </div>
  <div class="header-badge">기준: 2025.10 ~ 2026.01</div>
</header>

<div class="main">
  <!-- Period Tabs -->
  <div class="period-tabs">
    <button class="period-tab active" onclick="setPeriod('all')" id="tab-all">📊 전체 (4개월)</button>
    <button class="period-tab tab-current" onclick="setPeriod('2026-01')" id="tab-2026-01">⭐ 당월 (26년 1월)</button>
    <button class="period-tab" onclick="setPeriod('2025-12')" id="tab-2025-12">25년 12월</button>
    <button class="period-tab" onclick="setPeriod('2025-11')" id="tab-2025-11">25년 11월</button>
    <button class="period-tab" onclick="setPeriod('2025-10')" id="tab-2025-10">25년 10월</button>
  </div>

  <!-- Filter Bar -->
  <div class="filter-bar">
    <div class="filter-group">
      <span class="filter-label">플랜트</span>
      <select class="filter-select-multi" id="filter-plnt" multiple onchange="applyFilters()"></select>
    </div>
    <div class="filter-group">
      <span class="filter-label">자재유형 (품목)</span>
      <select class="filter-select-multi" id="filter-품목유형" multiple onchange="applyFilters()"></select>
    </div>
    <div class="filter-group">
      <span class="filter-label">자재유형 코드</span>
      <select class="filter-select-multi" id="filter-mattype" multiple onchange="applyFilters()"></select>
    </div>
    <div class="filter-group">
      <span class="filter-label">유통구분</span>
      <select class="filter-select-multi" id="filter-dist" multiple onchange="applyFilters()"></select>
    </div>
    <div class="filter-search-wrap">
      <span class="filter-label">자재 검색</span>
      <input class="filter-search" type="text" id="filter-search" placeholder="자재코드 · 자재명 검색..." oninput="applyFilters()">
      <span class="filter-hint">Ctrl+클릭으로 복수 선택</span>
    </div>
    <div class="filter-actions">
      <button class="filter-reset" onclick="resetFilters()">↺ 필터 초기화</button>
    </div>
  </div>

  <!-- KPI Cards -->
  <div class="kpi-grid">
    <div class="kpi-card kpi-c1">
      <div class="kpi-card-top">
        <div class="kpi-card-icon">📦</div>
        <div class="kpi-label">기말재고 금액</div>
      </div>
      <div class="kpi-value" id="kpi-ending-val">-</div>
      <div class="kpi-sub">기말(금액)합계 기준</div>
      <div class="kpi-delta" id="kpi-ending-delta"></div>
      <div class="kpi-accent-bar"></div>
    </div>
    <div class="kpi-card kpi-c2">
      <div class="kpi-card-top">
        <div class="kpi-card-icon">📥</div>
        <div class="kpi-label">기초재고 금액</div>
      </div>
      <div class="kpi-value" id="kpi-beginning-val">-</div>
      <div class="kpi-sub">기초(금액)합계 기준</div>
      <div class="kpi-accent-bar"></div>
    </div>
    <div class="kpi-card kpi-c3">
      <div class="kpi-card-top">
        <div class="kpi-card-icon">📤</div>
        <div class="kpi-label">입고 금액 (플랜트제외)</div>
      </div>
      <div class="kpi-value" id="kpi-inbound-val">-</div>
      <div class="kpi-sub">플랜트간·내 제외 순입고</div>
      <div class="kpi-accent-bar"></div>
    </div>
    <div class="kpi-card kpi-c4">
      <div class="kpi-card-top">
        <div class="kpi-card-icon">🔄</div>
        <div class="kpi-label">소비 금액 (플랜트제외)</div>
      </div>
      <div class="kpi-value" id="kpi-consume-val">-</div>
      <div class="kpi-sub">플랜트간·내 제외 순소비</div>
      <div class="kpi-accent-bar"></div>
    </div>
  </div>

  <!-- Charts Row 1 -->
  <div class="charts-row">
    <div class="chart-card">
      <div class="chart-header">
        <div>
          <div class="chart-title">📈 월별 기말재고 추이 (전체 기간)</div>
          <div class="chart-subtitle">기말(금액)합계 기준 (단위: 억원)</div>
        </div>
      </div>
      <div class="chart-wrap-lg"><canvas id="chart-monthly-trend"></canvas></div>
    </div>
    <div class="chart-card">
      <div class="chart-header">
        <div>
          <div class="chart-title">🏭 자재유형별 기말재고</div>
          <div class="chart-subtitle">선택 기간 기준</div>
        </div>
      </div>
      <div class="chart-wrap-lg"><canvas id="chart-by-mattype"></canvas></div>
    </div>
  </div>

  <!-- Charts Row 2 -->
  <div class="charts-row-3">
    <div class="chart-card">
      <div class="chart-header">
        <div>
          <div class="chart-title">🏢 플랜트별 기말재고</div>
          <div class="chart-subtitle">선택 기간 기준</div>
        </div>
      </div>
      <div class="chart-wrap"><canvas id="chart-by-plnt"></canvas></div>
    </div>
    <div class="chart-card">
      <div class="chart-header">
        <div>
          <div class="chart-title">📦 품목유형별 비중</div>
          <div class="chart-subtitle">F열 내역 기준</div>
        </div>
      </div>
      <div class="chart-wrap"><canvas id="chart-by-category"></canvas></div>
    </div>
    <div class="chart-card">
      <div class="chart-header">
        <div>
          <div class="chart-title">📊 당월 vs 이전 3개월 비교</div>
          <div class="chart-subtitle">기초/기말 재고금액</div>
        </div>
      </div>
      <div class="chart-wrap"><canvas id="chart-month-comparison"></canvas></div>
    </div>
  </div>

  <!-- Monthly Summary Table -->
  <div class="table-card">
    <div class="section-header">
      <div class="section-title"><div class="section-dot"></div>월별 재고결산 현황</div>
    </div>
    <div class="table-wrap">
      <table class="summary-table">
        <thead>
          <tr>
            <th>기간</th>
            <th style="text-align:right">기초재고(억원)</th>
            <th style="text-align:right">입고_플랜트제외(억원)</th>
            <th style="text-align:right">소비_플랜트제외(억원)</th>
            <th style="text-align:right">기말재고(억원)</th>
            <th style="text-align:right">자재종수</th>
            <th style="text-align:right">전월比</th>
          </tr>
        </thead>
        <tbody id="monthly-summary-tbody"></tbody>
      </table>
    </div>
  </div>

  <!-- Detail Table -->
  <div class="table-card">
    <div class="section-header">
      <div class="section-title"><div class="section-dot"></div>자재별 재고 상세 현황</div>
      <div class="table-count" id="table-count"></div>
    </div>
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th onclick="sortTable('ym')">기간</th>
            <th onclick="sortTable('Plnt')">플랜트</th>
            <th onclick="sortTable('자재코드')">자재코드</th>
            <th>자재명</th>
            <th onclick="sortTable('품목유형')">품목유형</th>
            <th onclick="sortTable('자재유형')">자재유형</th>
            <th onclick="sortTable('유통구분')">유통구분</th>
            <th onclick="sortTable('기초금액')" style="text-align:right">기초금액(백만)</th>
            <th onclick="sortTable('입고금액플랜트제외')" style="text-align:right">입고_플랜트제외(백만)</th>
            <th onclick="sortTable('소비금액플랜트제외')" style="text-align:right">소비_플랜트제외(백만)</th>
            <th onclick="sortTable('기말수량')" style="text-align:right">기말수량</th>
            <th onclick="sortTable('기말금액')" style="text-align:right">기말금액(백만)</th>
          </tr>
        </thead>
        <tbody id="detail-tbody"></tbody>
      </table>
    </div>
    <div class="pagination" id="pagination"></div>
  </div>
</div>

<script>
Chart.defaults.color = '#6b7280';
Chart.defaults.borderColor = '#f3f4f6';

const RAW = ${dataJson};
const ALL_RECORDS = RAW.records;
const MONTHLY = RAW.monthlySummary;
const FILTERS = RAW.filters;
const TARGET_YM = RAW.TARGET_YM;

const MONTH_LABELS = {'2025-10':'25년 10월','2025-11':'25년 11월','2025-12':'25년 12월','2026-01':'26년 1월 (당월)'};
const CHART_COLORS = ['#2563eb','#0891b2','#7c3aed','#059669','#ea580c','#db2777','#b45309','#1d4ed8','#6d28d9','#047857'];
const MONTH_COLORS = {
  '2025-10': 'rgba(234,88,12,0.7)',
  '2025-11': 'rgba(124,58,237,0.7)',
  '2025-12': 'rgba(37,99,235,0.7)',
  '2026-01': 'rgba(8,145,178,0.85)',
};

let currentPeriod = 'all';
let sortCol = '기말금액'; let sortDir = -1;
let currentPage = 1; const PAGE_SIZE = 100;
let filteredData = [];
let charts = {};

function getSelectedValues(selectId) {
  const sel = document.getElementById(selectId);
  return Array.from(sel.selectedOptions).map(o => o.value);
}

function initFilters() {
  const add = (id, items) => {
    const sel = document.getElementById(id);
    items.filter(Boolean).forEach(v => sel.add(new Option(v, v)));
  };
  add('filter-plnt', FILTERS.plntList);
  add('filter-품목유형', FILTERS.품목유형List);
  add('filter-mattype', FILTERS.matTypeList);
  add('filter-dist', FILTERS.distList);
}

function setPeriod(p) {
  currentPeriod = p;
  document.querySelectorAll('.period-tab').forEach(t => t.classList.remove('active'));
  document.getElementById('tab-' + p)?.classList.add('active');
  currentPage = 1;
  applyFilters();
}

function resetFilters() {
  ['filter-plnt','filter-품목유형','filter-mattype','filter-dist'].forEach(id => {
    const sel = document.getElementById(id);
    Array.from(sel.options).forEach(o => o.selected = false);
  });
  document.getElementById('filter-search').value = '';
  applyFilters();
}

function applyFilters() {
  const plnts = getSelectedValues('filter-plnt');
  const 품목유형s = getSelectedValues('filter-품목유형');
  const mattypes = getSelectedValues('filter-mattype');
  const dists = getSelectedValues('filter-dist');
  const search = document.getElementById('filter-search').value.toLowerCase().trim();

  filteredData = ALL_RECORDS.filter(r => {
    if (currentPeriod !== 'all' && r.ym !== currentPeriod) return false;
    if (plnts.length > 0 && !plnts.includes(r.Plnt)) return false;
    if (품목유형s.length > 0 && !품목유형s.includes(r.품목유형)) return false;
    if (mattypes.length > 0 && !mattypes.includes(r.자재유형)) return false;
    if (dists.length > 0 && !dists.includes(r.유통구분)) return false;
    if (search && !r.자재코드.toLowerCase().includes(search) && !r.자재명.toLowerCase().includes(search)) return false;
    return true;
  });

  currentPage = 1;
  updateKPIs();
  updateCharts();
  updateMonthlySummary();
  updateDetailTable();
}

function fmt억(v) { return (v / 100000000).toFixed(1) + '억'; }
function fmt백만(v) { return (v / 1000000).toFixed(1); }

function updateKPIs() {
  const totalEnd = filteredData.reduce((s,r) => s + r.기말금액, 0);
  const totalBeg = filteredData.reduce((s,r) => s + r.기초금액, 0);
  const totalIn = filteredData.reduce((s,r) => s + r.입고금액플랜트제외, 0);
  const totalCon = filteredData.reduce((s,r) => s + r.소비금액플랜트제외, 0);
  const uniqueItems = new Set(filteredData.map(r => r.자재코드)).size;

  document.getElementById('kpi-ending-val').textContent = fmt억(totalEnd);
  document.getElementById('kpi-beginning-val').textContent = fmt억(totalBeg);
  document.getElementById('kpi-inbound-val').textContent = fmt억(totalIn);
  document.getElementById('kpi-consume-val').textContent = fmt억(totalCon);

  // Delta: 2026-01 vs 2025-12 ending stock
  const e01 = ALL_RECORDS.filter(r => r.ym === '2026-01').reduce((s,r)=>s+r.기말금액,0);
  const e12 = ALL_RECORDS.filter(r => r.ym === '2025-12').reduce((s,r)=>s+r.기말금액,0);
  const delta = document.getElementById('kpi-ending-delta');
  if (e01 > 0 && e12 > 0) {
    const pct = ((e01 - e12)/e12*100).toFixed(1);
    delta.textContent = (pct>=0?'▲':'▼') + Math.abs(pct) + '% vs 전월(12월)';
    delta.className = 'kpi-delta ' + (pct>=0?'up':'down');
  } else { delta.textContent = ''; }
}

function groupBy(arr, key) {
  const m = {};
  arr.forEach(r => {
    const k = r[key] || '(미분류)';
    if (!m[k]) m[k] = 0;
    m[k] += r.기말금액;
  });
  return m;
}

function updateOrCreateChart(id, config) {
  if (charts[id]) { charts[id].destroy(); }
  charts[id] = new Chart(document.getElementById(id).getContext('2d'), config);
}

function updateCharts() {
  const plnts = getSelectedValues('filter-plnt');
  const 품목유형s = getSelectedValues('filter-품목유형');
  const mattypes = getSelectedValues('filter-mattype');

  // Trend chart (all months, full data with some filters)
  const allYMs = [...new Set(MONTHLY.map(m => m.ym))].sort();
  const trendLabels = allYMs.map(ym => { const [y,m] = ym.split('-'); return y.slice(2)+'.'+m; });

  updateOrCreateChart('chart-monthly-trend', {
    type: 'line',
    data: {
      labels: trendLabels,
      datasets: [{
        label: '기말재고(억)', data: allYMs.map(ym => {
          const m = MONTHLY.find(x => x.ym === ym);
          return m ? m.기말금액/100000000 : 0;
        }),
        borderColor: '#2563eb', backgroundColor: 'rgba(37,99,235,0.08)',
        borderWidth: 2, tension: 0.4, fill: true,
        pointRadius: allYMs.map(ym => TARGET_YM.includes(ym) ? 5 : 3),
        pointBackgroundColor: allYMs.map(ym => MONTH_COLORS[ym] || '#2563eb'),
        pointBorderColor: '#fff', pointBorderWidth: 2,
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: ctx => ctx.parsed.y.toFixed(1) + '억원' } } },
      scales: {
        x: { grid: { color: '#f3f4f6' }, ticks: { color: '#9ca3af', font: { size: 10 }, maxRotation: 45 } },
        y: { grid: { color: '#f3f4f6' }, ticks: { color: '#6b7280', font: { size: 11 }, callback: v => v + '억' } }
      }
    }
  });

  // By mattype
  const byMattype = groupBy(filteredData, '자재유형');
  const mattypeKeys = Object.keys(byMattype).sort((a,b) => byMattype[b]-byMattype[a]);
  updateOrCreateChart('chart-by-mattype', {
    type: 'doughnut',
    data: {
      labels: mattypeKeys.map(k => k + ' (' + (byMattype[k]/100000000).toFixed(1) + '억)'),
      datasets: [{ data: mattypeKeys.map(k=>byMattype[k]/100000000), backgroundColor: CHART_COLORS, borderColor: '#fff', borderWidth: 2 }]
    },
    options: {
      responsive: true, maintainAspectRatio: false, cutout: '60%',
      plugins: {
        legend: { position: 'right', labels: { color: '#6b7280', font: { size: 11 }, boxWidth: 12, padding: 8 } },
        tooltip: { callbacks: { label: ctx => ctx.label.split(' (')[0] + ': ' + ctx.parsed.toFixed(1) + '억' } }
      }
    }
  });

  // By Plnt
  const byPlnt = groupBy(filteredData, 'Plnt');
  const plntKeys = Object.keys(byPlnt).sort((a,b) => byPlnt[b]-byPlnt[a]);
  updateOrCreateChart('chart-by-plnt', {
    type: 'bar',
    data: {
      labels: plntKeys,
      datasets: [{ label: '기말재고(억)', data: plntKeys.map(k=>byPlnt[k]/100000000), backgroundColor: CHART_COLORS.slice(0,plntKeys.length), borderRadius: 6, borderSkipped: false }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: ctx => ctx.parsed.y.toFixed(1) + '억원' } } },
      scales: {
        x: { grid: { display: false }, ticks: { color: '#9ca3af', font: { size: 11 } } },
        y: { grid: { color: '#f3f4f6' }, ticks: { color: '#6b7280', callback: v => v + '억' } }
      }
    }
  });

  // By 품목유형 (F열)
  const byCat = groupBy(filteredData, '품목유형');
  const catKeys = Object.keys(byCat).sort((a,b) => byCat[b]-byCat[a]);
  updateOrCreateChart('chart-by-category', {
    type: 'pie',
    data: {
      labels: catKeys,
      datasets: [{ data: catKeys.map(k=>byCat[k]/100000000), backgroundColor: CHART_COLORS, borderColor: '#fff', borderWidth: 2 }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: {
        legend: { position: 'right', labels: { color: '#6b7280', font: { size: 11 }, boxWidth: 12, padding: 8 } },
        tooltip: { callbacks: { label: ctx => ctx.label + ': ' + ctx.parsed.toFixed(1) + '억' } }
      }
    }
  });

  // Month comparison
  const endByMonth = {}; const begByMonth = {};
  ALL_RECORDS.filter(r => {
    if (plnts.length > 0 && !plnts.includes(r.Plnt)) return false;
    if (품목유형s.length > 0 && !품목유형s.includes(r.품목유형)) return false;
    if (mattypes.length > 0 && !mattypes.includes(r.자재유형)) return false;
    return true;
  }).forEach(r => {
    if (!endByMonth[r.ym]) { endByMonth[r.ym] = 0; begByMonth[r.ym] = 0; }
    endByMonth[r.ym] += r.기말금액;
    begByMonth[r.ym] += r.기초금액;
  });
  updateOrCreateChart('chart-month-comparison', {
    type: 'bar',
    data: {
      labels: TARGET_YM.map(ym => MONTH_LABELS[ym] || ym),
      datasets: [
        { label: '기초재고', data: TARGET_YM.map(ym=>(begByMonth[ym]||0)/100000000), backgroundColor: 'rgba(37,99,235,0.3)', borderColor: '#2563eb', borderWidth: 1.5, borderRadius: 4 },
        { label: '기말재고', data: TARGET_YM.map(ym=>(endByMonth[ym]||0)/100000000), backgroundColor: TARGET_YM.map(ym => MONTH_COLORS[ym]||'rgba(8,145,178,0.7)'), borderColor: TARGET_YM.map((ym,i)=>['#ea580c','#7c3aed','#2563eb','#0891b2'][i]), borderWidth: 1.5, borderRadius: 4 },
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: {
        legend: { labels: { color: '#6b7280', font: { size: 11 } } },
        tooltip: { callbacks: { label: ctx => ctx.dataset.label + ': ' + ctx.parsed.y.toFixed(1) + '억' } }
      },
      scales: {
        x: { grid: { display: false }, ticks: { color: '#9ca3af', font: { size: 10 } } },
        y: { grid: { color: '#f3f4f6' }, ticks: { color: '#6b7280', callback: v => v + '억' } }
      }
    }
  });
}

function updateMonthlySummary() {
  const plnts = getSelectedValues('filter-plnt');
  const 품목유형s = getSelectedValues('filter-품목유형');
  const mattypes = getSelectedValues('filter-mattype');
  const dists = getSelectedValues('filter-dist');

  const byMonth = {};
  TARGET_YM.forEach(ym => byMonth[ym] = {ym, 기초금액:0, 입고금액:0, 소비금액:0, 기말금액:0, cnt: new Set()});

  ALL_RECORDS.forEach(r => {
    if (!byMonth[r.ym]) return;
    if (plnts.length > 0 && !plnts.includes(r.Plnt)) return;
    if (품목유형s.length > 0 && !품목유형s.includes(r.품목유형)) return;
    if (mattypes.length > 0 && !mattypes.includes(r.자재유형)) return;
    if (dists.length > 0 && !dists.includes(r.유통구분)) return;
    byMonth[r.ym].기초금액 += r.기초금액;
    byMonth[r.ym].입고금액 += r.입고금액플랜트제외;
    byMonth[r.ym].소비금액 += r.소비금액플랜트제외;
    byMonth[r.ym].기말금액 += r.기말금액;
    byMonth[r.ym].cnt.add(r.자재코드);
  });

  const rows = TARGET_YM.map(ym => byMonth[ym]);
  const tbody = document.getElementById('monthly-summary-tbody');
  tbody.innerHTML = '';
  rows.forEach((m, idx) => {
    const prev = idx > 0 ? rows[idx-1].기말금액 : null;
    const delta = prev ? ((m.기말금액 - prev)/prev*100).toFixed(1) : null;
    const isCurrent = m.ym === '2026-01';
    const tr = document.createElement('tr');
    if (isCurrent) tr.className = 'current-row';
    tr.innerHTML = \`
      <td><span class="month-badge ym-\${m.ym}">\${MONTH_LABELS[m.ym]||m.ym}</span></td>
      <td class="num">\${fmt억(m.기초금액)}</td>
      <td class="num">\${fmt억(m.입고금액)}</td>
      <td class="num">\${fmt억(m.소비금액)}</td>
      <td class="num" style="font-weight:700;\${isCurrent?'color:#0891b2':''}">\${fmt억(m.기말금액)}</td>
      <td class="num">\${m.cnt.size}</td>
      <td class="num">\${delta !== null ? \`<span class="\${delta>=0?'trend-up':'trend-down'}">\${delta>=0?'▲':'▼'}\${Math.abs(delta)}%</span>\` : '-'}</td>
    \`;
    tbody.appendChild(tr);
  });
}

function sortTable(col) {
  if (sortCol === col) sortDir *= -1;
  else { sortCol = col; sortDir = -1; }
  document.querySelectorAll('th').forEach(th => th.classList.remove('sort-asc','sort-desc'));
  event.target.classList.add(sortDir === 1 ? 'sort-asc' : 'sort-desc');
  currentPage = 1;
  updateDetailTable();
}

function updateDetailTable() {
  const sorted = [...filteredData].sort((a,b) => {
    const av = a[sortCol], bv = b[sortCol];
    if (typeof av === 'number') return (av - bv) * sortDir;
    return String(av).localeCompare(String(bv)) * sortDir;
  });
  const totalPages = Math.ceil(sorted.length / PAGE_SIZE);
  if (currentPage > totalPages) currentPage = Math.max(1, totalPages);
  const paged = sorted.slice((currentPage-1)*PAGE_SIZE, currentPage*PAGE_SIZE);

  document.getElementById('table-count').textContent = '총 ' + sorted.length.toLocaleString() + '건';
  
  const tbody = document.getElementById('detail-tbody');
  tbody.innerHTML = '';
  paged.forEach(r => {
    const 품목Badge = {'상품':'badge-상품','완제품':'badge-완제품','반제품(구매)':'badge-반제품'}[r.품목유형] || 'badge-상품';
    const matBadge = {'FERT':'badge-FERT','HAWA':'badge-HAWA','HAGU':'badge-HAGU'}[r.자재유형] || '';
    const tr = document.createElement('tr');
    tr.innerHTML = \`
      <td><span class="month-badge ym-\${r.ym}">\${MONTH_LABELS[r.ym]||r.ym}</span></td>
      <td style="font-weight:600">\${r.Plnt}</td>
      <td style="font-family:monospace;font-size:11px">\${r.자재코드}</td>
      <td title="\${r.자재명}">\${r.자재명}</td>
      <td><span class="badge \${품목Badge}">\${r.품목유형||'-'}</span></td>
      <td><span class="badge \${matBadge}">\${r.자재유형||'-'}</span></td>
      <td>\${r.유통구분||'-'}</td>
      <td class="num">\${fmt백만(r.기초금액)}</td>
      <td class="num">\${fmt백만(r.입고금액플랜트제외)}</td>
      <td class="num">\${fmt백만(r.소비금액플랜트제외)}</td>
      <td class="num">\${(r.기말수량||0).toLocaleString()}</td>
      <td class="num-accent">\${fmt백만(r.기말금액)}</td>
    \`;
    tbody.appendChild(tr);
  });

  // Pagination
  const pag = document.getElementById('pagination');
  pag.innerHTML = '';
  if (totalPages <= 1) return;
  const prev = document.createElement('button');
  prev.className = 'page-btn'; prev.textContent = '‹ 이전';
  prev.onclick = () => { if(currentPage>1){currentPage--;updateDetailTable();} };
  const next = document.createElement('button');
  next.className = 'page-btn'; next.textContent = '다음 ›';
  next.onclick = () => { if(currentPage<totalPages){currentPage++;updateDetailTable();} };
  const start = Math.max(1,currentPage-3), end = Math.min(totalPages,start+6);
  pag.appendChild(prev);
  for (let p = start; p <= end; p++) {
    const btn = document.createElement('button');
    btn.className = 'page-btn' + (p===currentPage?' active':'');
    btn.textContent = p;
    btn.onclick = e => { currentPage=parseInt(e.target.textContent); updateDetailTable(); };
    pag.appendChild(btn);
  }
  pag.appendChild(next);
  const info = document.createElement('span');
  info.className = 'page-info';
  info.textContent = currentPage + ' / ' + totalPages + ' 페이지';
  pag.appendChild(info);
}

// Init
initFilters();
setPeriod('all');
</script>
</body>
</html>`;

fs.writeFileSync(path.join(dir, 'dashboard.html'), html, 'utf8');
console.log('Dashboard saved! Size:', Math.round(html.length / 1024) + ' KB');
