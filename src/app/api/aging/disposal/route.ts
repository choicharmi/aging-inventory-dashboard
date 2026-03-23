import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

const EXCLUDED_LOCATIONS = new Set(['5100', '5110', '7100', '2400', '7400']);

// batch.csv 첫 줄에서 기준일 읽기: "기준일,YYYY-MM-DD"
function loadBaseDate(batchContent: string): { today: Date; todayYM: string } {
    const firstLine = batchContent.replace(/^\uFEFF/, '').split('\n')[0];
    if (firstLine.startsWith('기준일')) {
        const dateStr = firstLine.split(',')[1]?.trim();
        if (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
            const today = new Date(dateStr + 'T00:00:00');
            const todayYM = dateStr.slice(0, 7); // "2026-03"
            return { today, todayYM };
        }
    }
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const todayYM = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`;
    return { today, todayYM };
}

// ── 날짜/숫자 파싱 ──────────────────────────────────────────────────────────

function parseDate(dateStr: string): Date | null {
    if (!dateStr?.trim()) return null;
    const s = dateStr.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
        const [y, m, d] = s.split('-').map(Number);
        return new Date(y, m - 1, d);
    }
    const parts = s.split('/');
    if (parts.length === 3) {
        const month = parseInt(parts[0], 10) - 1;
        const day = parseInt(parts[1], 10);
        let year = parseInt(parts[2], 10);
        if (year < 100) year += 2000;
        return new Date(year, month, day);
    }
    return null;
}

function parseNumber(val: string | undefined): number {
    if (!val?.trim()) return 0;
    return parseFloat(val.replace(/"/g, '').replace(/,/g, '').trim()) || 0;
}

function parseCSV(content: string): string[][] {
    const rows: string[][] = [];
    const cleaned = content.replace(/^\uFEFF/, '');
    const lines = cleaned.split('\n');
    const firstLine = lines.find(l => l.trim()) || '';
    const delimiter = firstLine.includes('\t') ? '\t' : ',';
    for (const line of lines) {
        if (!line.trim()) continue;
        if (delimiter === '\t') {
            rows.push(line.split('\t').map(c => c.trim()));
        } else {
            const cells: string[] = [];
            let inQuotes = false;
            let current = '';
            for (let i = 0; i < line.length; i++) {
                const ch = line[i];
                if (ch === '"') { inQuotes = !inQuotes; }
                else if (ch === ',' && !inQuotes) { cells.push(current); current = ''; }
                else { current += ch; }
            }
            cells.push(current);
            rows.push(cells);
        }
    }
    return rows;
}

// ── YM 유틸 ─────────────────────────────────────────────────────────────────

function getYM(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

/** "2026.03" | "2026.3" → "2026-03" */
function parseSFHeader(h: string): string | null {
    const m = h.trim().match(/^(\d{4})\.(\d{1,2})$/);
    if (!m) return null;
    return `${m[1]}-${m[2].padStart(2, '0')}`;
}

/** YYYY-MM을 정수로 변환 (비교용) */
function ymToInt(ym: string): number {
    const [y, mo] = ym.split('-').map(Number);
    return y * 100 + mo;
}

/** 정수 → YYYY-MM */
function intToYM(n: number): string {
    const y = Math.floor(n / 100);
    const mo = n % 100;
    return `${y}-${String(mo).padStart(2, '0')}`;
}

/** YYYY-MM 증가 */
function nextYM(ym: string): string {
    let [y, mo] = ym.split('-').map(Number);
    mo++;
    if (mo > 12) { mo = 1; y++; }
    return `${y}-${String(mo).padStart(2, '0')}`;
}

/**
 * TODAY_YM 부터 toYM 까지 월별 SF 합산
 * SF 데이터에 없는 월은 avgSF 사용
 */
// 만료월 제외: TODAY_YM 부터 toYM 직전 월까지 SF 합산
function sumSFUntil(
    sfByMonth: Record<string, number>,
    toYM: string,
    avgSF: number,
    startYM: string
): number {
    let total = 0;
    let cur = startYM;
    while (ymToInt(cur) < ymToInt(toYM)) {
        total += sfByMonth[cur] !== undefined ? sfByMonth[cur] : avgSF;
        cur = nextYM(cur);
    }
    return total;
}

// ── 메인 핸들러 ──────────────────────────────────────────────────────────────

type DisposalCategory = '폐기예상' | '참고' | '예외';

interface BatchInfo {
    batch: string;
    qty: number;
    amount: number;
    expiry: Date;
    expiryStr: string;
    prodDate: Date | null;
    lastReceiptDate: Date | null;
}

interface OverstockProduct {
    code: string;
    name: string;
    channel: string;
    team: string;
    totalQty: number;
    totalAmt: number;
    turnoverDays: number;
}

interface DormantBatch {
    code: string;
    name: string;
    channel: string;
    team: string;
    batch: string;
    prodDate: string;
    lastReceiptDate: string;
    qty: number;
    amount: number;
}

interface ProductResult {
    code: string;
    name: string;
    channel: string;
    team: string;
    category: DisposalCategory;
    disposal_qty: number;
    disposal_amt: number;
    total_qty: number;
    total_amt: number;
    note: string;
}

export async function GET(request: Request) {
    try {
        const { searchParams } = new URL(request.url);
        const filterChannel = searchParams.get('channel') || '';
        const filterTeam = searchParams.get('team') || '';

        const dataDir = path.join(process.cwd(), 'data', 'aging');

        // ── 마스터 로드 ────────────────────────────────────────────────────
        const masterRows = parseCSV(fs.readFileSync(path.join(dataDir, 'master.csv'), 'utf-8'));
        // 헤더: 유통,제품코드,제품명,MP,사용기한,팀
        const masterMap = new Map<string, { channel: string; team: string; name: string }>();
        for (let i = 1; i < masterRows.length; i++) {
            const row = masterRows[i];
            if (!row[1]?.trim()) continue;
            masterMap.set(row[1].trim(), {
                channel: row[0]?.trim() || '',
                team: row[5]?.trim() || '',
                name: row[2]?.trim() || '',
            });
        }

        // ── 배치 재고 로드 + 기준일 파싱 ──────────────────────────────────
        const batchContent = fs.readFileSync(path.join(dataDir, 'batch.csv'), 'utf-8');
        const { today: TODAY, todayYM: TODAY_YM } = loadBaseDate(batchContent);
        const batchRows = parseCSV(batchContent);
        const HDR_ROW = batchRows[0][0]?.trim().startsWith('기준일') ? 1 : 0;
        const HDR = batchRows[HDR_ROW];

        // ── SF 데이터 로드 ─────────────────────────────────────────────────
        const sfRows = parseCSV(fs.readFileSync(path.join(dataDir, 'sf.csv'), 'utf-8'));
        const sfHeaders = sfRows[0];

        // 당월 이후 월 컬럼 파악
        const monthCols: { col: number; ym: string }[] = [];
        for (let i = 0; i < sfHeaders.length; i++) {
            const ym = parseSFHeader(sfHeaders[i]);
            if (ym && ymToInt(ym) >= ymToInt(TODAY_YM)) {
                monthCols.push({ col: i, ym });
            }
        }
        const sfMonths = monthCols.map(m => m.ym);

        // 코드 → {month: sf_qty} 맵
        const sfMap = new Map<string, Record<string, number>>();
        for (let i = 1; i < sfRows.length; i++) {
            const row = sfRows[i];
            const code = row[3]?.trim();
            if (!code) continue;
            const byMonth: Record<string, number> = {};
            for (const { col, ym } of monthCols) {
                const v = row[col]?.trim();
                byMonth[ym] = v ? parseNumber(v) : 0;
            }
            sfMap.set(code, byMonth);
        }
        const idx = (name: string) => HDR.findIndex(h => h.trim() === name);
        const fi = (name: string, fb: number) => { const i = idx(name); return i >= 0 ? i : fb; };
        const I_MAT          = fi('자재',            1);
        const I_LOC          = fi('저장 위치',       5);
        const I_BATCH        = fi('배치',            7);
        const I_PROD         = fi('배치생산일',      8);
        const I_EXP          = fi('배치만료일',      9);
        const I_AVL          = fi('가용',           10);
        const I_AVLAMT       = fi('가용재고 금액',  11);
        const I_HOLD         = fi('보류 재고',      12);
        const I_HOLDAMT      = fi('보류재고 금액',  13);
        const I_LAST_RECEIPT = fi('최종 입고',      19);

        // 제품 → 배치 목록 (마스터 운영품목, 유효기간 not null)
        // 유효기간초과 배치: 가용+보류재고 포함, FIFO에서 전량 폐기 처리
        const productBatches = new Map<string, BatchInfo[]>();

        for (let i = HDR_ROW + 1; i < batchRows.length; i++) {
            const row = batchRows[i];
            if (!row || row.length < 5) continue;

            const loc = row[I_LOC]?.trim() || '';
            if (EXCLUDED_LOCATIONS.has(loc)) continue;

            const matCode = row[I_MAT]?.trim() || '';
            if (!masterMap.has(matCode)) continue; // 마스터 미등록 제외

            const { channel, team } = masterMap.get(matCode)!;
            if (filterChannel && channel !== filterChannel) continue;
            if (filterTeam && team !== filterTeam) continue;

            const expDateStr = row[I_EXP]?.trim() || '';
            if (!expDateStr) continue; // 유효기간 null 제외
            const expDate = parseDate(expDateStr);
            if (!expDate) continue;

            const prodDate = parseDate(row[I_PROD]?.trim() || '');
            const lastReceiptDate = parseDate(row[I_LAST_RECEIPT]?.trim() || '');

            const avl     = parseNumber(row[I_AVL]);
            const holdQty = parseNumber(row[I_HOLD]);
            const avlAmt  = parseNumber(row[I_AVLAMT]);
            const holdAmt = parseNumber(row[I_HOLDAMT]);

            // 유효기간초과: 가용+보류재고 합산 / 미만료: 가용만
            const isExpired = expDate <= TODAY;
            const qty    = isExpired ? avl + holdQty : avl;
            const amount = isExpired ? avlAmt + holdAmt : avlAmt;

            if (qty <= 0) continue; // 수량 0이면 제외

            const batchNo = row[I_BATCH]?.trim() || '';

            const arr = productBatches.get(matCode) || [];
            arr.push({ batch: batchNo, qty, amount, expiry: expDate, expiryStr: getYM(expDate), prodDate, lastReceiptDate });
            productBatches.set(matCode, arr);
        }

        // ── FEFO 시뮬레이션 ────────────────────────────────────────────────
        const results: ProductResult[] = [];
        const summary: Record<DisposalCategory, { count: number; amount: number; qty: number }> = {
            '폐기예상': { count: 0, amount: 0, qty: 0 },
            '참고':     { count: 0, amount: 0, qty: 0 },
            '예외':     { count: 0, amount: 0, qty: 0 },
        };

        for (const [code, batches] of productBatches) {
            const { channel, team, name } = masterMap.get(code)!;
            const total_qty = batches.reduce((s, b) => s + b.qty, 0);
            const total_amt = batches.reduce((s, b) => s + b.amount, 0);

            const sfRow = sfMap.get(code);

            // ③ 예외: SF 미입력
            if (!sfRow) {
                results.push({ code, name, channel, team, category: '예외', disposal_qty: 0, disposal_amt: 0, total_qty, total_amt, note: 'SF 미입력' });
                summary['예외'].count++;
                summary['예외'].amount += total_amt;
                summary['예외'].qty += total_qty;
                continue;
            }

            // SF 평균 (당월 이후 데이터 기준, 사후 월 외삽에 사용)
            const fwdTotal = Object.values(sfRow).reduce((a, b) => a + b, 0);
            const avgSF = monthCols.length > 0 ? fwdTotal / monthCols.length : 0;

            // SF = 0: 판매 계획 없음 → 재고 전량 폐기예상
            if (fwdTotal === 0) {
                results.push({ code, name, channel, team, category: '폐기예상', disposal_qty: total_qty, disposal_amt: total_amt, total_qty, total_amt, note: '판매예측 0' });
                summary['폐기예상'].count++;
                summary['폐기예상'].amount += total_amt;
                summary['폐기예상'].qty += total_qty;
                continue;
            }

            // ① FEFO 시뮬레이션
            // 유효기간 빠른 순 정렬
            const sorted = [...batches].sort((a, b) => a.expiry.getTime() - b.expiry.getTime());

            let sf_consumed = 0; // 앞선 배치들이 소진한 누적 SF
            let disposal_qty = 0;
            let disposal_amt = 0;

            for (const b of sorted) {
                const expiryYM = b.expiryStr; // 이미 YYYY-MM 형식
                // 오늘부터 만료월까지 SF 합계
                const total_sf = sumSFUntil(sfRow, expiryYM, avgSF, TODAY_YM);
                // 이 배치에 쓸 수 있는 SF
                const sf_avail = Math.max(0, total_sf - sf_consumed);
                const unit_price = b.qty > 0 ? b.amount / b.qty : 0;

                if (sf_avail >= b.qty) {
                    // 완전 소진
                    sf_consumed += b.qty;
                } else {
                    // 미소진 → 폐기
                    const disposed = b.qty - sf_avail;
                    disposal_qty += disposed;
                    disposal_amt += disposed * unit_price;
                    // sf_consumed: 이 배치 만료월까지 SF + 배치 전량 누적 중 큰 값
                    // (만기초과 배치 등 total_sf=0인 경우에도 재고 누적이 반영되도록)
                    sf_consumed = Math.max(total_sf, sf_consumed + b.qty);
                }
            }

            if (disposal_qty > 0) {
                results.push({ code, name, channel, team, category: '폐기예상', disposal_qty, disposal_amt, total_qty, total_amt, note: '' });
                summary['폐기예상'].count++;
                summary['폐기예상'].amount += disposal_amt;
                summary['폐기예상'].qty += disposal_qty;
            }
        }

        // 폐기예상 금액 내림차순 정렬
        results.sort((a, b) => b.disposal_amt - a.disposal_amt);

        // ── 과잉재고 계산 (회전일 ≥ 180일) ──────────────────────────────────
        // 회전일 = 제품별 총재고수량 ÷ 일평균판매량 (SF월평균 ÷ 30.44)
        const overstockProducts: OverstockProduct[] = [];
        const overstockSummary = { count: 0, amount: 0, qty: 0 };

        for (const [code, batches] of productBatches) {
            const sfRow = sfMap.get(code);
            if (!sfRow) continue;

            const fwdTotal = Object.values(sfRow).reduce((a, b) => a + b, 0);
            if (fwdTotal === 0) continue; // SF=0이면 회전일 계산 불가

            const avgSF = monthCols.length > 0 ? fwdTotal / monthCols.length : 0;
            if (avgSF <= 0) continue;

            const totalQty = batches.reduce((s, b) => s + b.qty, 0);
            const totalAmt = batches.reduce((s, b) => s + b.amount, 0);
            const dailySales = avgSF / 30.44;
            const turnoverDays = totalQty / dailySales;

            if (turnoverDays >= 180) {
                const { name, channel, team } = masterMap.get(code)!;
                overstockProducts.push({ code, name, channel, team, totalQty, totalAmt, turnoverDays: Math.round(turnoverDays) });
                overstockSummary.count++;
                overstockSummary.amount += totalAmt;
                overstockSummary.qty += totalQty;
            }
        }
        overstockProducts.sort((a, b) => b.totalAmt - a.totalAmt);

        // ── 부동재고 계산 (배치생산일 AND 최종입고일 모두 12개월 이전) ──────
        const dormantBatches: DormantBatch[] = [];
        const dormantSummary = { count: 0, amount: 0, qty: 0 };
        const twelveMonthsAgo = new Date(TODAY);
        twelveMonthsAgo.setFullYear(twelveMonthsAgo.getFullYear() - 1);

        for (const [code, batches] of productBatches) {
            const { name, channel, team } = masterMap.get(code)!;
            for (const b of batches) {
                const isProdOld = b.prodDate && b.prodDate < twelveMonthsAgo;
                const isReceiptOld = b.lastReceiptDate && b.lastReceiptDate < twelveMonthsAgo;
                if (isProdOld && isReceiptOld) {
                    dormantBatches.push({
                        code, name, channel, team,
                        batch: b.batch,
                        prodDate: `${b.prodDate!.getFullYear()}-${String(b.prodDate!.getMonth()+1).padStart(2,'0')}-${String(b.prodDate!.getDate()).padStart(2,'0')}`,
                        lastReceiptDate: `${b.lastReceiptDate!.getFullYear()}-${String(b.lastReceiptDate!.getMonth()+1).padStart(2,'0')}-${String(b.lastReceiptDate!.getDate()).padStart(2,'0')}`,
                        qty: b.qty,
                        amount: b.amount,
                    });
                    dormantSummary.count++;
                    dormantSummary.amount += b.amount;
                    dormantSummary.qty += b.qty;
                }
            }
        }
        dormantBatches.sort((a, b) => b.amount - a.amount);

        return NextResponse.json({
            success: true,
            data: {
                summary,
                products: results,
                sfMonths,
                baseDate: `${TODAY.getFullYear()}-${String(TODAY.getMonth()+1).padStart(2,'0')}-${String(TODAY.getDate()).padStart(2,'0')}`,
                overstock: { summary: overstockSummary, products: overstockProducts },
                dormant: { summary: dormantSummary, batches: dormantBatches },
            },
        });

    } catch (error) {
        console.error('Disposal API error:', error);
        return NextResponse.json({ success: false, error: String(error) }, { status: 500 });
    }
}
