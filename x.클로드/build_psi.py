"""
PSI 재고 시뮬레이션 스크립트
기준일 : 2026-02-24
기간   : 2026.02 ~ 2026.07 (향후 6개월)
입력   : SF(당월), SF(과거), 기말재고, 입고, 26년실적, 25년실적
출력   : PSI_시뮬레이션_260224.xlsx  (PSI(업데이트) 포맷)
         PSI_대시보드_260224.html    (인터랙티브 대시보드)

시뮬레이션 공식 (Excel 수식으로 삽입)
  기말재고[m] = MAX(IF(SCM조정[m]<>"",
                   기말재고[m-1] + SCM조정[m] - SF[m],
                   기말재고[m-1] + 입고[m]   - SF[m]), 0)
  재고일수[m] = IF(SF[m]<>"", MAX(기말재고[m],0)/(SF[m]/30), "")
  출고[26.02] = 26년실적[2월]  (실측 부분실적)
  출고[26.03~07] = 공란
  SF달성율(%): 출고/SF×100, 전 실적구간 표시
  SCM조정: 공란 (사용자 직접 입력)
"""

import os, json, warnings
import pandas as pd
import numpy as np
from openpyxl import Workbook
from openpyxl.styles import PatternFill, Font, Alignment, Border, Side
from openpyxl.utils import get_column_letter

warnings.filterwarnings("ignore")

BASE = r"c:\Users\User\Desktop\5. DCM\x.클로드"
CSV  = os.path.join(BASE, "PSI_csv")
OUT_XLSX = os.path.join(BASE, "PSI_시뮬레이션_260224.xlsx")
OUT_HTML = os.path.join(BASE, "PSI_대시보드_260224.html")
DAYS = 30


# ══════════════════════════════════════════════════════════
# 헬퍼
# ══════════════════════════════════════════════════════════
def load(name, header=2):
    df = pd.read_csv(os.path.join(CSV, name), header=header,
                     encoding="utf-8-sig", dtype=str)
    df.columns = [str(c).strip() for c in df.columns]
    if "코드" in df.columns:
        mask = pd.to_numeric(df["코드"], errors="coerce").notna()
        df = df[mask].copy()
        df["코드"] = df["코드"].str.strip()
    return df

def _num(v):
    try: return float(str(v).replace(",","") or 0)
    except: return 0.0


# ══════════════════════════════════════════════════════════
# 1. 데이터 로드
# ══════════════════════════════════════════════════════════
print("[1/6] SF(당월) 로드...")
sf_now  = load("SF(당월).csv")
print("[2/6] SF(과거) 로드...")
sf_past = load("SF(과거).csv")
print("[3/6] 기말재고 로드...")
eoi     = load("기말재고.csv")
print("[4/6] 입고 로드...")
inp     = load("입고.csv")
print("[5/6] 26년실적 로드...")
act26   = load("26년실적.csv")
print("[6/6] 25년실적 로드...")
act25   = load("25년실적.csv")
print("[부가] PSI(업데이트) 로드...")
psi_raw = pd.read_csv(os.path.join(CSV, "PSI (업데이트).csv"),
                      header=2, encoding="utf-8-sig", dtype=str)
psi_raw.columns = [str(c).strip() for c in psi_raw.columns]
DIV_COL = "구분"


# ══════════════════════════════════════════════════════════
# 2. 컬럼 구성
# ══════════════════════════════════════════════════════════
psi_sf = psi_raw[psi_raw[DIV_COL].str.strip() == "SF"].copy()
psi_sf["코드"] = psi_sf["코드"].astype(str).str.strip()

SF_PAST_MONTHS = [c for c in sf_past.columns if c.startswith("20")]
SF_NOW_MONTHS  = [c for c in sf_now.columns  if c.startswith("20")]
EOI_COLS_25    = [c for c in eoi.columns if c.startswith("25.")]
EOI_COLS_26    = [c for c in eoi.columns if c.startswith("26.")]

month_order = ["1월","2월","3월","4월","5월","6월","7월","8월","9월","10월","11월","12월"]
INP_25 = [f for f in month_order if f in inp.columns]
INP_26_MAP = {}
for i, m in enumerate(["26.01","26.02","26.03","26.04","26.05","26.06","26.07"]):
    c = f"{i+1}월.1"
    if c in inp.columns:
        INP_26_MAP[m] = c

REAL_MONTH = month_order

OUT_MONTHS_25 = [f"25.{m:02d}월" for m in range(1,13)]
OUT_MONTHS_26 = [f"26.{m:02d}월" for m in range(1,8)]
ALL_OUT_M = OUT_MONTHS_25 + OUT_MONTHS_26
SIM_START = "26.02월"


# ══════════════════════════════════════════════════════════
# 3. 코드별 dict
# ══════════════════════════════════════════════════════════
def build_code_dict(df, val_cols):
    d = {}
    df2 = df.set_index("코드") if "코드" in df.columns else df
    for code, row in df2.iterrows():
        vals = {}
        for i, col in enumerate(val_cols):
            try: vals[i] = float(str(row[col]).replace(",","") or 0)
            except: vals[i] = 0.0
        d[str(code).strip()] = vals
    return d

sf_now_d = build_code_dict(sf_now, SF_NOW_MONTHS)

def sf_past_dict(df, cols):
    d = {}
    for _, row in df.iterrows():
        code = str(row.get("코드","")).strip()
        if not code: continue
        d[code] = {}
        for c in cols:
            try: d[code][c] = float(str(row[c]).replace(",","") or 0)
            except: d[code][c] = 0.0
    return d
sf_past_d = sf_past_dict(sf_past, SF_PAST_MONTHS)

def eoi_dict(df):
    d = {}
    for _, row in df.iterrows():
        code = str(row.get("코드","")).strip()
        if not code: continue
        vals = {}
        for i, c in enumerate(EOI_COLS_25):   vals[f"25.{i+1:02d}"] = _num(row.get(c))
        for i, c in enumerate(EOI_COLS_26[:7]): vals[f"26.{i+1:02d}"] = _num(row.get(c))
        d[code] = vals
    return d
eoi_d = eoi_dict(eoi)

def inp_dict(df):
    d = {}
    for _, row in df.iterrows():
        code = str(row.get("코드","")).strip()
        if not code: continue
        vals = {}
        for i, c in enumerate(INP_25):
            vals[f"25.{i+1:02d}"] = _num(row.get(c))
        for mk, mc in INP_26_MAP.items():
            vals[f"26.{int(mk.split('.')[1]):02d}"] = _num(row.get(mc))
        d[code] = vals
    return d
inp_d = inp_dict(inp)

def real_dict(df):
    d = {}
    for _, row in df.iterrows():
        code = str(row.get("코드","")).strip()
        if not code: continue
        d[code] = {i+1: _num(row.get(c)) for i, c in enumerate(REAL_MONTH)}
    return d
act25_d = real_dict(act25)
act26_d = real_dict(act26)

META_KEEP = ["NO","PM","코드","제품명","팀","품목군","안전재고","적정MIN","적정MAX","재고기준","과부족"]
meta_d = {}
for _, row in psi_sf.iterrows():
    code = str(row.get("코드","")).strip()
    if not code or code in meta_d: continue
    meta_d[code] = {c: str(row.get(c,"")).strip() for c in META_KEEP if c in row.index}


# ══════════════════════════════════════════════════════════
# 4. 시뮬레이션
# ══════════════════════════════════════════════════════════
print("\n[시뮬] 재고 시뮬레이션 실행...")

def sf_past_val(code, key):
    if code not in sf_past_d: return 0.0
    yr = key.split(".")[0]; mon = int(key.split(".")[1])
    for c in SF_PAST_MONTHS:
        try:
            if c[:4][-2:] == yr and int(float(c.split(".")[-1])) == mon:
                return sf_past_d[code].get(c, 0.0)
        except: pass
    return 0.0

def sf_now_val(code, key):
    mapping = {f"26.{i+2:02d}": i for i in range(6)}
    idx = mapping.get(key)
    if idx is None or code not in sf_now_d: return 0.0
    return sf_now_d[code].get(idx, 0.0)

ROW_TYPES = ["SF","출고","SF달성율(%)","입고","SCM조정","기말재고","재고일수"]

results       = []
dashboard_data = []
all_codes = list(dict.fromkeys(psi_sf["코드"].tolist()))

for code in all_codes:
    meta = meta_d.get(code, {})
    sf_row    = {}; sales_row = {}; rate_row = {}
    inp_row   = {}; eoi_row   = {}
    dash_eoi  = {}; dash_days = {}  # Python-computed for dashboard

    prev_eoi_actual = eoi_d.get(code, {}).get("26.01", 0.0)
    prev_eoi_dash   = prev_eoi_actual

    for om in ALL_OUT_M:
        key = om.replace("월","")
        yr  = int(key.split(".")[0]) + 2000
        mon = int(key.split(".")[1])

        # SF
        sf = sf_now_val(code, key) if (yr == 2026 and mon >= 2) else sf_past_val(code, key)
        sf_row[om] = sf

        # 출고 — 미래(26.03~)는 공란
        if yr == 2025:
            sales = act25_d.get(code, {}).get(mon, 0.0)
        elif yr == 2026 and mon <= 2:
            sales = act26_d.get(code, {}).get(mon, 0.0)
        else:
            sales = None
        sales_row[om] = sales

        # SF달성율(%) — 실적 있는 구간, 백분율
        if sf and sf > 0 and sales is not None:
            rate_row[om] = round(sales / sf * 100, 1)
        else:
            rate_row[om] = None

        # 입고
        inp_row[om] = inp_d.get(code, {}).get(key, 0.0)

        # 기말재고 — 실적구간 수치, 시뮬구간 Excel 수식
        if yr == 2025 or (yr == 2026 and mon == 1):
            ev = eoi_d.get(code, {}).get(key, 0.0)
            eoi_row[om] = ev
            prev_eoi_dash = ev
        else:
            eoi_row[om] = None   # Excel 수식으로 처리

        # 대시보드용 Python 시뮬 (SF 기준)
        if yr == 2025 or (yr == 2026 and mon == 1):
            dash_eoi[om] = eoi_d.get(code, {}).get(key, 0.0)
            prev_eoi_dash = dash_eoi[om]
        else:
            ev = max(prev_eoi_dash + inp_row[om] - sf, 0.0)
            dash_eoi[om] = ev
            prev_eoi_dash = ev

        # 대시보드용 재고일수
        if sf > 0:
            dash_days[om] = round(dash_eoi[om] / (sf / DAYS), 1)
        else:
            dash_days[om] = None

    # 과부족
    over_flag = meta.get("과부족","")

    def make_row(div, data_dict):
        row = {c: meta.get(c,"") for c in META_KEEP}
        row["과부족"] = over_flag
        row["구분"]   = div
        row.update(data_dict)
        return row

    results.append(make_row("SF",          sf_row))
    results.append(make_row("출고",         sales_row))
    results.append(make_row("SF달성율(%)",  rate_row))
    results.append(make_row("입고",         inp_row))
    results.append(make_row("SCM조정",      {om: None for om in ALL_OUT_M}))
    results.append(make_row("기말재고",     eoi_row))
    results.append(make_row("재고일수",     {om: None for om in ALL_OUT_M}))

    # 대시보드용 마지막 시뮬 재고일수로 과부족 판단 (적정MIN/MAX 기준)
    last_days = dash_days.get("26.07월")
    try:
        min_d = int(meta.get("적정MIN","40") or "40")
        max_d = int(meta.get("적정MAX","60") or "60")
        status = "과잉" if last_days > max_d else ("부족" if last_days < min_d else "적정")
    except Exception:
        status = over_flag
        min_d = 40; max_d = 60

    dashboard_data.append({
        "code":      code,
        "name":      meta.get("제품명",""),
        "pm":        meta.get("PM",""),
        "team":      meta.get("팀",""),
        "category":  meta.get("품목군",""),
        "min_days":  str(min_d),
        "max_days":  str(max_d),
        "status":    status,
        "SF":        [sf_row.get(m)    for m in ALL_OUT_M],
        "출고":       [sales_row.get(m) for m in ALL_OUT_M],
        "SF달성율":   [rate_row.get(m)  for m in ALL_OUT_M],
        "입고":       [inp_row.get(m)   for m in ALL_OUT_M],
        "기말재고":   [dash_eoi.get(m)  for m in ALL_OUT_M],
        "재고일수":   [dash_days.get(m) for m in ALL_OUT_M],
    })


# ══════════════════════════════════════════════════════════
# 5. Excel 출력
# ══════════════════════════════════════════════════════════
print("[출력] Excel 파일 작성...")

META_COLS = ["NO","PM","코드","제품명","팀","품목군","안전재고","적정MIN","적정MAX","재고기준","과부족","구분"]
HEADERS   = META_COLS + ALL_OUT_M

PRODUCT_PALETTE = ["EBF5FB","E9F7EF","FEF9E7","FDFEFE","F5EEF8","FEF5E7"]
code_color_map  = {code: PRODUCT_PALETTE[i % 6] for i, code in enumerate(all_codes)}

ROW_SHADE = {"SF":0,"출고":-15,"SF달성율(%)":-25,"입고":-10,"SCM조정":-30,"기말재고":-20,"재고일수":-35}
SIM_OVERLAY = "FFFDE7"

def shade_hex(h, d):
    return "".join(f"{max(0,min(255,int(h[i:i+2],16)+d)):02X}" for i in (0,2,4))

HDR_FILL  = PatternFill("solid", fgColor="1F3864")
HDR_FONT  = Font(bold=True, color="FFFFFF", size=9)
BODY_FONT = Font(size=9)
CENTER    = Alignment(horizontal="center", vertical="center")
LEFT      = Alignment(horizontal="left",   vertical="center")
thin      = Side(style="thin",   color="BBBBBB")
med       = Side(style="medium", color="888888")
BORDER    = Border(left=thin, right=thin, top=thin, bottom=thin)
LAST_BDR  = Border(left=thin, right=thin, top=thin, bottom=med)

wb = Workbook()
ws = wb.active
ws.title = "PSI(시뮬레이션)"

for ci, h in enumerate(HEADERS, 1):
    c = ws.cell(row=1, column=ci, value=h)
    c.fill = HDR_FILL; c.font = HDR_FONT; c.alignment = CENTER

sim_start_ci  = HEADERS.index(SIM_START) + 1
month_start_ci= HEADERS.index(ALL_OUT_M[0]) + 1

for ri, rec in enumerate(results, 2):
    div  = rec.get("구분","")
    code = str(rec.get("코드","")).strip()
    bh   = code_color_map.get(code,"FFFFFF")
    dl   = ROW_SHADE.get(div, 0)
    rf   = PatternFill("solid", fgColor=shade_hex(bh, dl))
    sf_  = PatternFill("solid", fgColor=shade_hex(SIM_OVERLAY, dl//2))
    bdr  = LAST_BDR if div=="재고일수" else BORDER

    for ci, h in enumerate(HEADERS, 1):
        is_month = ci >= month_start_ci
        is_sim   = ci >= sim_start_ci
        val = rec.get(h)

        if val is not None and h in ALL_OUT_M:
            try:
                fv = float(val)
                val = int(fv) if fv == int(fv) else round(fv,1)
            except: pass

        cell = ws.cell(row=ri, column=ci)
        col_l = get_column_letter(ci)

        # ── 기말재고 수식 (시뮬구간: SF 기준) ──
        if div == "기말재고" and is_sim:
            prev_col = get_column_letter(ci - 1)
            sf_cell  = f"{col_l}{ri-5}"   # SF 행
            scm_cell = f"{col_l}{ri-1}"   # SCM조정 행
            inp_cell = f"{col_l}{ri-2}"   # 입고 행
            prev_eoi = f"{prev_col}{ri}"  # 전월 기말재고
            cell.value = (
                f'=MAX(IF({scm_cell}<>"",'
                f'{prev_eoi}+{scm_cell}-{sf_cell},'
                f'{prev_eoi}+{inp_cell}-{sf_cell}),0)'
            )

        # ── 재고일수 수식 (전 구간: SF 기준) ──
        elif div == "재고일수" and is_month:
            sf_cell  = f"{col_l}{ri-6}"  # SF 행
            eoi_cell = f"{col_l}{ri-1}"  # 기말재고 행
            cell.value = f'=IF({sf_cell}<>"",MAX({eoi_cell},0)/({sf_cell}/{DAYS}),"")'

        else:
            cell.value = val if val is not None else None

        cell.font      = BODY_FONT
        cell.border    = bdr
        cell.alignment = LEFT if h in ("제품명","품목군") else CENTER
        cell.fill      = sf_ if is_sim else rf

        if div == "SF달성율(%)" and is_month and cell.value is not None:
            cell.number_format = '0.0"%"'
        if div == "재고일수":
            cell.number_format = '0.0'
        if div in ("SF","출고","입고","기말재고","SCM조정") and is_month:
            cell.number_format = '#,##0'

ws.column_dimensions["A"].width = 4
ws.column_dimensions["B"].width = 8
ws.column_dimensions["C"].width = 10
ws.column_dimensions["D"].width = 30
ws.column_dimensions["E"].width = 6
ws.column_dimensions["F"].width = 12
for ci in range(7, len(HEADERS)+1):
    ws.column_dimensions[get_column_letter(ci)].width = 9
ws.row_dimensions[1].height = 22
ws.freeze_panes = f"{get_column_letter(month_start_ci)}2"

wb.save(OUT_XLSX)
print(f"[완료] Excel: {OUT_XLSX}")


# ══════════════════════════════════════════════════════════
# 6. 대시보드 HTML 생성
# ══════════════════════════════════════════════════════════
print("[대시보드] HTML 생성 중...")

months_label = [m.replace("월","").replace("25.","'25.").replace("26.","'26.") for m in ALL_OUT_M]
sim_start_idx = ALL_OUT_M.index(SIM_START)
prev_month_idx = sim_start_idx - 1

json_data = json.dumps({
    "months": months_label,
    "sim_start_idx": sim_start_idx,
    "prev_month_idx": prev_month_idx,
    "products": dashboard_data
}, ensure_ascii=False, default=lambda x: None if x != x else x)

html = f"""<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>SCM S&OP 시스템</title>
<script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js"></script>
<style>
:root{{--bg:#0a0f1e;--surface:#111827;--card:#1a2235;--border:#1e3050;--text:#e2e8f0;--sub:#64748b;--accent:#38bdf8;--accent2:#818cf8;--green:#4ade80;--red:#f87171;--yellow:#fbbf24;--orange:#fb923c;}}
*{{box-sizing:border-box;margin:0;padding:0}}
body{{font-family:'Malgun Gothic',sans-serif;background:var(--bg);color:var(--text);display:flex;flex-direction:column;height:100vh;overflow:hidden}}
header{{background:linear-gradient(135deg,#0d1b3e,#0a0f1e);border-bottom:1px solid #1e3a5f;padding:0 16px;height:52px;display:flex;align-items:center;gap:10px;flex-shrink:0}}
.btn-sidebar{{background:none;border:1px solid #2d4a7a;border-radius:6px;color:#7dd3fc;font-size:16px;width:34px;height:34px;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:background .15s;flex-shrink:0}}
.btn-sidebar:hover{{background:#1e3a5f}}
.logo{{display:flex;align-items:center;gap:10px;flex:1}}
.logo-icon{{width:30px;height:30px;background:linear-gradient(135deg,#1d4ed8,#7c3aed);border-radius:7px;display:flex;align-items:center;justify-content:center;font-size:15px}}
.logo-text h1{{font-size:14px;font-weight:700;color:#fff;letter-spacing:.5px}}
.logo-text p{{font-size:10px;color:var(--sub)}}
.hd-meta{{display:flex;gap:8px}}
.hd-tag{{background:#1e3a5f;border:1px solid #2d5f9e;border-radius:4px;padding:2px 8px;color:#7dd3fc;font-size:10px}}
.summary-bar{{background:#111827;border-bottom:1px solid var(--border);padding:5px 20px;display:flex;gap:0;flex-shrink:0}}
.s-card{{display:flex;align-items:center;gap:8px;padding:3px 18px;border-right:1px solid var(--border)}}
.s-card:first-child{{padding-left:0}}
.s-dot{{width:7px;height:7px;border-radius:99px}}
.s-val{{font-size:19px;font-weight:700;line-height:1}}
.s-lbl{{font-size:10px;color:var(--sub)}}
.main{{display:flex;flex:1;overflow:hidden;transition:all .2s}}
.sidebar{{width:250px;flex-shrink:0;background:var(--surface);border-right:1px solid var(--border);display:flex;flex-direction:column;overflow:hidden;transition:width .2s}}
.sidebar.collapsed{{width:0;overflow:hidden}}
.sidebar-top{{padding:9px;border-bottom:1px solid var(--border);background:#0d1525}}
.search{{width:100%;background:var(--card);border:1px solid var(--border);border-radius:6px;padding:6px 10px;color:var(--text);font-size:12px;outline:none}}
.search:focus{{border-color:var(--accent)}}
.filter-row{{display:flex;gap:5px;margin-top:5px}}
.fsel{{flex:1;background:var(--card);border:1px solid var(--border);border-radius:6px;padding:3px 5px;color:var(--text);font-size:11px;cursor:pointer}}
.product-list{{flex:1;overflow-y:auto;padding:3px 0}}
.product-item{{padding:7px 11px;cursor:pointer;border-left:3px solid transparent;transition:all .1s}}
.product-item:hover,.product-item.active{{background:var(--card)}}
.product-item.active{{border-left-color:var(--accent)}}
.pi-name{{font-size:12px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}}
.pi-sub{{font-size:10px;color:var(--sub);margin-top:2px;display:flex;gap:5px;align-items:center}}
.badge{{display:inline-block;padding:1px 6px;border-radius:99px;font-size:10px;font-weight:600}}
.badge.b-부족{{background:#7f1d1d;color:#fca5a5}}
.badge.b-과잉{{background:#1e3a8a;color:#93c5fd}}
.badge.b-적정{{background:#14532d;color:#86efac}}
.content{{flex:1;overflow-y:auto;padding:13px;display:flex;flex-direction:column;gap:11px;min-width:0}}
.placeholder{{display:flex;align-items:center;justify-content:center;flex:1;flex-direction:column;gap:16px}}
.placeholder-title{{font-size:42px;font-weight:800;background:linear-gradient(135deg,#38bdf8,#818cf8,#4ade80);-webkit-background-clip:text;-webkit-text-fill-color:transparent;letter-spacing:1px;text-align:center}}
.placeholder-sub{{font-size:15px;color:var(--sub)}}
.prod-header{{background:var(--card);border:1px solid var(--border);border-radius:9px;padding:11px 15px;display:flex;align-items:center;gap:13px;flex-wrap:wrap}}
.prod-title{{flex:1;min-width:0}}
.prod-title h2{{font-size:15px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}}
.prod-title p{{font-size:11px;color:var(--sub);margin-top:2px}}
.prod-meta{{display:flex;gap:7px;flex-wrap:wrap}}
.pm-chip{{background:var(--surface);border:1px solid var(--border);border-radius:5px;padding:2px 7px;font-size:11px;color:var(--sub)}}
.pm-chip b{{color:var(--text)}}
.chart-grid{{display:grid;grid-template-columns:1.4fr 1fr;gap:11px}}
.chart-card{{background:var(--card);border:1px solid var(--border);border-radius:9px;padding:11px}}
.chart-card h3{{font-size:11px;font-weight:600;color:var(--sub);margin-bottom:7px;text-transform:uppercase;letter-spacing:.5px}}
.chart-card canvas{{max-height:200px}}
.table-section{{background:var(--card);border:1px solid var(--border);border-radius:9px;overflow:hidden}}
.tbl-toolbar{{padding:8px 12px;border-bottom:1px solid var(--border);display:flex;align-items:center;gap:8px}}
.tbl-toolbar h3{{font-size:11px;font-weight:600;color:var(--sub);text-transform:uppercase;letter-spacing:.5px;flex:1}}
.btn-sm{{background:#1e3050;border:1px solid #2d4a7a;border-radius:5px;padding:3px 10px;color:#7dd3fc;font-size:11px;cursor:pointer;transition:all .15s;white-space:nowrap}}
.btn-sm:hover{{background:#2d4a7a}}
.btn-save{{background:#14532d;border-color:#166534;color:#86efac}}
.btn-save:hover{{background:#166534}}
.tbl-scroll{{overflow-x:auto}}
table{{width:100%;border-collapse:collapse;font-size:13px}}
th{{background:#0d1525;color:var(--sub);padding:6px 8px;white-space:nowrap;position:sticky;top:0;z-index:2;font-weight:600;text-align:center;border-bottom:1px solid var(--border)}}
th.col-sim{{color:#fbbf24;background:#0f1a08}}
th.col-prev{{color:#7dd3fc;background:#0d1a2e}}
th.col-past{{background:#0c1120}}
td{{padding:5px 8px;text-align:right;white-space:nowrap;border-bottom:1px solid #0f1a2e}}
td:first-child{{text-align:left;font-weight:600;color:#7dd3fc;min-width:90px;position:sticky;left:0;background:var(--card);z-index:1}}
td.col-sim{{background:rgba(251,191,36,.05)}}
td.col-prev{{background:rgba(56,189,248,.05)}}
td.col-past{{color:var(--sub)}}
tr.tr-adj td{{background:rgba(167,139,250,.07)}}
tr.tr-adj td:first-child{{color:#a78bfa;background:rgba(167,139,250,.12)}}
tr.tr-days td{{background:rgba(251,146,60,.08);font-weight:700}}
tr.tr-days td:first-child{{color:#fb923c;background:rgba(251,146,60,.15)}}
tr:hover td{{opacity:.9}}
.inp-adj{{width:75px;background:rgba(167,139,250,.1);border:1px dashed #4c3d7a;border-radius:4px;padding:3px 5px;color:#e2e8f0;font-size:12px;text-align:right;outline:none;transition:border .15s}}
.inp-adj:focus{{border-color:var(--accent);background:#0d1a2e}}
.inp-adj::placeholder{{color:#334155;font-size:11px}}
.cell-formula{{color:#4ade80;font-weight:600}}
.cell-days{{color:#fb923c;font-weight:700}}
::-webkit-scrollbar{{width:5px;height:5px}}
::-webkit-scrollbar-track{{background:transparent}}
::-webkit-scrollbar-thumb{{background:var(--border);border-radius:99px}}
</style>
</head>
<body>
<header>
  <button class="btn-sidebar" id="sidebarBtn" onclick="toggleSidebar()" title="사이드바 열기/닫기">☰</button>
  <div class="logo">
    <div class="logo-icon">📦</div>
    <div class="logo-text"><h1>SCM S&OP 시스템</h1><p>PSI 재고 시뮬레이션 대시보드</p></div>
  </div>
  <div class="hd-meta">
    <span class="hd-tag">📅 2026-02-24</span>
    <span class="hd-tag">🔮 시뮬 '26.02~'26.07</span>
    <span class="hd-tag">기말재고 = 전월 + 유효입고 − 유효SF</span>
  </div>
</header>
<div class="summary-bar" id="summaryBar"></div>
<div class="main" id="mainLayout">
  <div class="sidebar" id="sidebarPanel">
    <div class="sidebar-top">
      <input class="search" id="searchBox" placeholder="🔍 제품명 / 코드..." oninput="filterList()">
      <div class="filter-row">
        <select class="fsel" id="filterTeam" onchange="filterList()"><option value="">전체 팀</option></select>
        <select class="fsel" id="filterStatus" onchange="filterList()">
          <option value="">전체</option><option value="부족">부족</option>
          <option value="적정">적정</option><option value="과잉">과잉</option>
        </select>
      </div>
    </div>
    <div class="product-list" id="productList"></div>
  </div>
  <div class="content" id="contentArea">
    <div class="placeholder">
      <div class="placeholder-title">SCM S&OP 시스템</div>
      <div class="placeholder-sub">PSI 재고 시뮬레이션 대시보드 — 좌측에서 제품을 선택하세요</div>
    </div>
  </div>
</div>
<script>
const RAW={json_data};
const MONTHS=RAW.months;
const SIM_IDX=RAW.sim_start_idx;
const PREV_IDX=RAW.prev_month_idx;
const PRODUCTS=RAW.products;
const DAYS=30;
const LS_KEY='psi_adj_v1';

// ── 요약 ──
(function(){{
  const cnt={{total:0,부족:0,적정:0,과잉:0}};
  PRODUCTS.forEach(p=>{{cnt.total++;if(cnt[p.status]!==undefined)cnt[p.status]++;}});
  const sb=document.getElementById('summaryBar');
  [['전체',cnt.total,'#38bdf8'],['부족',cnt.부족,'#f87171'],['적정',cnt.적정,'#4ade80'],['과잉',cnt.과잉,'#60a5fa']]
    .forEach(([l,v,c])=>sb.innerHTML+=`<div class="s-card"><div class="s-dot" style="background:${{c}}"></div><div><div class="s-val" style="color:${{c}}">${{v}}</div><div class="s-lbl">${{l}}</div></div></div>`);
}})();

// ── 팀 필터 ──
(function(){{
  const teams=[...new Set(PRODUCTS.map(p=>p.team).filter(Boolean))].sort();
  const sel=document.getElementById('filterTeam');
  teams.forEach(t=>sel.innerHTML+=`<option value="${{t}}">${{t}}</option>`);
}})();

// ── 사이드바 토글 ──
let sidebarOpen=true;
function toggleSidebar(){{
  sidebarOpen=!sidebarOpen;
  document.getElementById('sidebarPanel').classList.toggle('collapsed',!sidebarOpen);
  document.getElementById('sidebarBtn').textContent=sidebarOpen?'☰':'▶';
}}

// ── 조정값 상태 (localStorage 연동) ──
let allAdj={{}};
try{{allAdj=JSON.parse(localStorage.getItem(LS_KEY)||'{{}}')}}catch(e){{}}
function getAdj(code){{
  if(!allAdj[code]) allAdj[code]={{sf:new Array(MONTHS.length).fill(null),inp:new Array(MONTHS.length).fill(null)}};
  return allAdj[code];
}}
function saveAdj(){{
  try{{localStorage.setItem(LS_KEY,JSON.stringify(allAdj));}}catch(e){{}}
}}

// ── 유효값 ──
function effSF(p,i){{const s=getAdj(p.code);return s.sf[i]!=null?s.sf[i]:(p.SF[i]||0);}}
function effINP(p,i){{const s=getAdj(p.code);return s.inp[i]!=null?s.inp[i]:(p.입고[i]||0);}}

// ── 시뮬 계산 ──
function computeSim(p){{
  const eoi=[...p.기말재고];
  const days=[...p.재고일수];
  let prev=p.기말재고[PREV_IDX]||0;
  for(let i=SIM_IDX;i<MONTHS.length;i++){{
    const sf=effSF(p,i);
    const inp=effINP(p,i);
    const e=Math.max(prev+inp-sf,0);
    eoi[i]=e;
    days[i]=sf>0?Math.round(e/(sf/DAYS)):null;
    prev=e;
  }}
  return{{eoi,days}};
}}

// ── 포맷 ──
function nf(v){{return v==null?'':Math.round(v).toLocaleString('ko-KR');}}

// ── 제품 목록 ──
let currentCode=null;
let pastExpanded=false;
function filterList(){{
  const q=document.getElementById('searchBox').value.toLowerCase();
  const team=document.getElementById('filterTeam').value;
  const stat=document.getElementById('filterStatus').value;
  const list=document.getElementById('productList');
  list.innerHTML='';
  PRODUCTS.forEach(p=>{{
    if(q&&!p.name.toLowerCase().includes(q)&&!p.code.includes(q))return;
    if(team&&p.team!==team)return;
    if(stat&&p.status!==stat)return;
    const {{days}}=computeSim(p);
    const ld=days[days.length-1];
    const el=document.createElement('div');
    el.className='product-item'+(p.code===currentCode?' active':'');
    el.dataset.code=p.code;
    el.innerHTML=`<div class="pi-name">${{p.name}}</div>
      <div class="pi-sub"><span>${{p.code}}</span><span>${{p.team||''}}</span>
        <span class="badge b-${{p.status}}">${{p.status}}</span>
        <span style="margin-left:auto">'26.07: ${{ld!=null?ld+'일':'-'}}</span></div>`;
    el.onclick=()=>selectProduct(p.code);
    list.appendChild(el);
  }});
}}
filterList();

// ── 차트 ──
let charts={{}};
function destroyCharts(){{Object.values(charts).forEach(c=>c.destroy());charts={{}};pastExpanded=false;}}

function selectProduct(code){{
  currentCode=code;
  document.querySelectorAll('.product-item').forEach(el=>el.classList.toggle('active',el.dataset.code===code));
  const p=PRODUCTS.find(x=>x.code===code);
  if(!p)return;
  destroyCharts();
  renderDetail(p);
}}

function renderDetail(p){{
  const min=parseFloat(p.min_days)||40;
  const max=parseFloat(p.max_days)||60;
  const {{eoi,days}}=computeSim(p);
  const ca=document.getElementById('contentArea');
  ca.innerHTML=`
    <div class="prod-header">
      <div class="prod-title"><h2>${{p.name}}</h2><p>코드 ${{p.code}}</p></div>
      <div class="prod-meta">
        <div class="pm-chip">PM <b>${{p.pm||'-'}}</b></div>
        <div class="pm-chip">팀 <b>${{p.team||'-'}}</b></div>
        <div class="pm-chip">품목군 <b>${{p.category||'-'}}</b></div>
        <div class="pm-chip">적정MIN <b>${{min}}일</b></div>
        <div class="pm-chip">적정MAX <b>${{max}}일</b></div>
        <span class="badge b-${{p.status}}" style="font-size:13px;padding:3px 12px">${{p.status}}</span>
      </div>
    </div>
    <div class="chart-grid">
      <div class="chart-card"><h3>📈 SF · 출고(실적) · 기말재고</h3><canvas id="chartMain"></canvas></div>
      <div class="chart-card"><h3>📊 재고일수</h3><canvas id="chartDays"></canvas></div>
    </div>
    <div class="table-section">
      <div class="tbl-toolbar">
        <h3>📋 월별 상세 데이터</h3>
        <button class="btn-sm" id="btnPast" onclick="togglePast()">📂 과거실적 펼치기</button>
        <button class="btn-sm btn-save" onclick="saveTable(p.code||'${{p.code}}')">💾 저장</button>
        <small style="color:var(--sub);font-size:10px">SF조정·입고조정 입력 시 자동 재계산</small>
      </div>
      <div class="tbl-scroll"><table id="detailTable"></table></div>
    </div>`;
  buildCharts(p,eoi,days,min,max);
  buildTable(p,eoi,days);
}}

function buildCharts(p,eoi,days,min,max){{
  // 출고: 과거 실적만, 미래는 null (공란)
  const salesData=MONTHS.map((_,i)=>i>=SIM_IDX?null:p.출고[i]);

  const ctx1=document.getElementById('chartMain').getContext('2d');
  charts.main=new Chart(ctx1,{{
    data:{{labels:MONTHS,datasets:[
      {{type:'bar',label:'출고(실적)',data:salesData,
        backgroundColor:MONTHS.map((_,i)=>i>=SIM_IDX?'rgba(0,0,0,0)':'rgba(56,189,248,.4)'),
        yAxisID:'yL',order:3}},
      {{type:'line',label:'SF',data:p.SF,borderColor:'#818cf8',backgroundColor:'transparent',
        pointRadius:2,borderWidth:2,tension:.35,yAxisID:'yL',order:1}},
      {{type:'line',label:'기말재고',data:eoi,borderColor:'#4ade80',backgroundColor:'rgba(74,222,128,.07)',
        fill:true,pointRadius:2,borderWidth:2,tension:.35,yAxisID:'yL',order:2}},
    ]}},
    options:{{responsive:true,interaction:{{mode:'index',intersect:false}},
      plugins:{{
        legend:{{labels:{{color:'#94a3b8',font:{{size:11}}}},position:'top'}},
        tooltip:{{callbacks:{{
          afterBody(items){{
            const idx=items[0]?.dataIndex;
            if(idx==null)return[];
            const sf=effSF(p,idx);
            const e=eoi[idx];
            if(sf>0&&e!=null) return[`재고일수: ${{Math.round(e/(sf/DAYS))}}일`];
            return[];
          }},
          label:c=>` ${{c.dataset.label}}: ${{c.raw!=null?nf(c.raw):'(공란)'}}`
        }}}}
      }},
      scales:{{
        x:{{ticks:{{color:'#475569',font:{{size:9}},maxRotation:0}},grid:{{color:'#1e3050'}}}},
        yL:{{ticks:{{color:'#475569',font:{{size:9}},callback:v=>nf(v)}},grid:{{color:'#1e3050'}}}}
      }}
    }}
  }});

  const ctx2=document.getElementById('chartDays').getContext('2d');
  charts.days=new Chart(ctx2,{{
    type:'line',
    data:{{labels:MONTHS,datasets:[
      {{label:'재고일수',data:days,borderColor:'#fb923c',backgroundColor:'rgba(251,146,60,.1)',
        fill:true,pointRadius:2,borderWidth:2,tension:.35,
        pointBackgroundColor:(days||[]).map(v=>v==null?'transparent':v<min?'#f87171':v>max?'#60a5fa':'#4ade80')}},
      {{label:`적정MIN(${{min}}일)`,data:MONTHS.map(()=>min),borderColor:'#f87171',borderDash:[5,3],borderWidth:1.5,pointRadius:0}},
      {{label:`적정MAX(${{max}}일)`,data:MONTHS.map(()=>max),borderColor:'#60a5fa',borderDash:[5,3],borderWidth:1.5,pointRadius:0}},
    ]}},
    options:{{responsive:true,interaction:{{mode:'index',intersect:false}},
      plugins:{{
        legend:{{labels:{{color:'#94a3b8',font:{{size:11}}}},position:'top'}},
        tooltip:{{callbacks:{{label:c=>` ${{c.dataset.label}}: ${{c.raw!=null?Math.round(c.raw)+'일':''}}`}}}}
      }},
      scales:{{
        x:{{ticks:{{color:'#475569',font:{{size:9}},maxRotation:0}},grid:{{color:'#1e3050'}}}},
        y:{{ticks:{{color:'#475569',font:{{size:9}},callback:v=>v+'일'}},grid:{{color:'#1e3050'}}}}
      }}
    }}
  }});
}}

// ── 과거 펼치기 토글 ──
function togglePast(){{
  pastExpanded=!pastExpanded;
  document.querySelectorAll('.past-col').forEach(el=>{{el.style.display=pastExpanded?'table-cell':'none';}});
  const btn=document.getElementById('btnPast');
  if(btn) btn.textContent=pastExpanded?'📁 과거실적 접기':'📂 과거실적 펼치기';
}}

// ── 테이블 빌드 ──
function buildTable(p,initEoi,initDays){{
  const tbl=document.getElementById('detailTable');
  const adj=getAdj(p.code);

  // 헤더
  let h='<tr><th style="text-align:left">구분</th>';
  MONTHS.forEach((m,i)=>{{
    const isPast=i<PREV_IDX,isPrev=i===PREV_IDX;
    const cls=isPast?'col-past':isPrev?'col-prev':'col-sim';
    const label=isPrev?`전월<br><small style="font-size:9px">${{m}}</small>`:m;
    h+=`<th class="${{cls}}${{isPast?' past-col':''}}">${{label}}</th>`;
  }});
  h+='</tr>';

  const rows=[
    ['SF','',i=>{{const v=p.SF[i];return{{t:v!=null?nf(v):'',c:''}};}}],
    ['SF 조정','tr-adj',i=>{{
      if(i>=SIM_IDX){{
        const saved=adj.sf[i]!=null?adj.sf[i]:'';
        return{{t:`<input class="inp-adj" data-type="sf" data-idx="${{i}}" value="${{saved}}" placeholder="SF조정">`,c:'',raw:true}};
      }}
      return{{t:'',c:''}};
    }}],
    ['출고(실적)','',i=>{{
      // 미래는 항상 공란
      if(i>=SIM_IDX) return{{t:'',c:'col-sim'}};
      const v=p.출고[i];
      return{{t:v!=null?nf(v):'',c:''}};
    }}],
    ['SF달성율','',i=>{{
      const v=p['SF달성율']?.[i];
      return{{t:v!=null?v.toFixed(1)+'%':'',c:''}};
    }}],
    ['입고','',i=>{{const v=p.입고[i];return{{t:v&&v>0?nf(v):'',c:''}};}}],
    ['입고 조정','tr-adj',i=>{{
      if(i>=SIM_IDX){{
        const saved=adj.inp[i]!=null?adj.inp[i]:'';
        return{{t:`<input class="inp-adj" data-type="inp" data-idx="${{i}}" value="${{saved}}" placeholder="입고조정">`,c:'',raw:true}};
      }}
      return{{t:'',c:''}};
    }}],
    ['기말재고','',i=>{{
      if(i>=SIM_IDX) return{{t:`<span class="cell-formula" data-type="eoi" data-idx="${{i}}">${{nf(initEoi[i])}}</span>`,c:'col-sim',raw:true}};
      return{{t:p.기말재고[i]!=null?nf(p.기말재고[i]):'',c:''}};
    }}],
    ['재고일수','tr-days',i=>{{
      if(i>=SIM_IDX) return{{t:`<span class="cell-days" data-type="days" data-idx="${{i}}">${{initDays[i]!=null?initDays[i]+'일':''}}</span>`,c:'col-sim',raw:true}};
      const v=p.재고일수[i];
      return{{t:v!=null?Math.round(v)+'일':'',c:''}};
    }}],
  ];

  let b='';
  rows.forEach(([label,trCls,cellFn])=>{{
    b+=`<tr class="${{trCls}}"><td>${{label}}</td>`;
    MONTHS.forEach((_,i)=>{{
      const isPast=i<PREV_IDX,isPrev=i===PREV_IDX;
      const {{t,c,raw}}=cellFn(i);
      let tc=c||'';
      if(isPast) tc+=' past-col col-past';
      else if(isPrev&&!tc) tc='col-prev';
      b+=`<td class="${{tc}}">${{t}}</td>`;
    }});
    b+='</tr>';
  }});

  tbl.innerHTML=h+b;

  // 과거 컬럼 초기 숨김
  tbl.querySelectorAll('.past-col').forEach(el=>{{el.style.display='none';}});

  // 입력 이벤트
  tbl.querySelectorAll('.inp-adj').forEach(inp=>{{
    inp.addEventListener('input',()=>recalcTable(p));
  }});
}}

// ── 테이블 재계산 ──
function recalcTable(p){{
  const adj=getAdj(p.code);
  document.querySelectorAll('.inp-adj').forEach(el=>{{
    const i=parseInt(el.dataset.idx);
    const v=el.value!==''?parseFloat(el.value):null;
    if(el.dataset.type==='sf') adj.sf[i]=v;
    else adj.inp[i]=v;
  }});
  let prev=p.기말재고[PREV_IDX]||0;
  for(let i=SIM_IDX;i<MONTHS.length;i++){{
    const sf=effSF(p,i);
    const inp=effINP(p,i);
    const e=Math.max(prev+inp-sf,0);
    prev=e;
    const eoiEl=document.querySelector(`[data-type="eoi"][data-idx="${{i}}"]`);
    if(eoiEl) eoiEl.textContent=nf(e);
    const dEl=document.querySelector(`[data-type="days"][data-idx="${{i}}"]`);
    if(dEl) dEl.textContent=sf>0?Math.round(e/(sf/DAYS))+'일':'';
  }}
  const {{eoi,days}}=computeSim(p);
  if(charts.main){{charts.main.data.datasets[2].data=eoi;charts.main.update('none');}}
  if(charts.days){{charts.days.data.datasets[0].data=days;charts.days.update('none');}}
}}

// ── 저장 ──
function saveTable(code){{
  const p=PRODUCTS.find(x=>x.code===code);
  if(!p)return;
  recalcTable(p);  // 현재 입력값 반영
  saveAdj();
  const btn=event.target;
  btn.textContent='✅ 저장됨';
  setTimeout(()=>btn.textContent='💾 저장',1500);
}}
</script>
</body></html>"""

with open(OUT_HTML, "w", encoding="utf-8") as f:
    f.write(html)

print(f"[완료] 대시보드: {OUT_HTML}")
print(f"\n제품 수: {len(all_codes)}개 | 총 행: {len(results)}행")
print(f"→ Excel: {OUT_XLSX}")
print(f"→ HTML:  {OUT_HTML}")

