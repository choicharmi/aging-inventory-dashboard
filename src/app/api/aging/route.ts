import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

// 제외 저장 위치 코드
const EXCLUDED_LOCATIONS = new Set(['5100', '5110', '7100', '2400', '7400']);

// batch.csv 첫 줄에서 기준일 읽기: "기준일,YYYY-MM-DD"
function loadBaseDate(batchContent: string): Date {
    const firstLine = batchContent.replace(/^\uFEFF/, '').split('\n')[0];
    if (firstLine.startsWith('기준일')) {
        const dateStr = firstLine.split(',')[1]?.trim();
        if (dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
            return new Date(dateStr + 'T00:00:00'); // 로컬 자정
        }
    }
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

type AgingCategory = '유효기간초과' | '출고기간초과' | '부진재고' | '정상재고';

interface BatchRecord {
    자재유형: string;
    자재: string;
    자재내역: string;
    플랜트: string;
    플랜트명: string;
    저장위치: string;
    저장위치내역: string;
    배치: string;
    배치생산일: string;
    배치만료일: string;
    가용: number;
    가용재고금액: number;
    잔여월: number;
    기본단위: string;
    agingCategory: AgingCategory;
    agingDays: number;
    제조경과월: number;
    사용기한개월: number;
    유통: string;
    팀: string;
}

function parseDate(dateStr: string): Date | null {
    if (!dateStr || dateStr.trim() === '') return null;
    const s = dateStr.trim();
    // YYYY-MM-DD 형식
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
        const [y, m, d] = s.split('-').map(Number);
        return new Date(y, m - 1, d);
    }
    // SAP 날짜 형식: M/D/YY 또는 M/D/YYYY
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

function formatDateYMD(dateStr: string): string {
    const d = parseDate(dateStr);
    if (!d) return '';
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function monthDiff(from: Date, to: Date): number {
    const months = (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth());
    // 생산일의 일(day)이 기준일보다 늦으면 아직 해당 월 미도달 → 1개월 차감
    return to.getDate() < from.getDate() ? months - 1 : months;
}

function parseNumber(val: string): number {
    if (!val || val.trim() === '') return 0;
    const cleaned = val.replace(/"/g, '').replace(/,/g, '').trim();
    return parseFloat(cleaned) || 0;
}

function parseCSV(content: string): string[][] {
    const rows: string[][] = [];
    const cleaned = content.replace(/^\uFEFF/, '');
    const lines = cleaned.split('\n');
    // 구분자 자동 감지: 첫 줄에 탭이 있으면 탭, 없으면 콤마
    const firstLine = lines.find(l => l.trim()) || '';
    const delimiter = firstLine.includes('\t') ? '\t' : ',';

    for (const line of lines) {
        if (!line.trim()) continue;
        if (delimiter === '\t') {
            // 탭 구분: 따옴표 처리 불필요
            rows.push(line.split('\t').map(c => c.trim()));
        } else {
            // 콤마 구분: 따옴표 내 콤마 처리
            const cells: string[] = [];
            let inQuotes = false;
            let current = '';
            for (let i = 0; i < line.length; i++) {
                const ch = line[i];
                if (ch === '"') {
                    inQuotes = !inQuotes;
                } else if (ch === ',' && !inQuotes) {
                    cells.push(current);
                    current = '';
                } else {
                    current += ch;
                }
            }
            cells.push(current);
            rows.push(cells);
        }
    }
    return rows;
}

// 제품코드 → SF 월별 예측 배열 { year, month, qty }[] + 평균
interface SFMonthly { year: number; month: number; qty: number; }
interface SFForecast { monthly: SFMonthly[]; avg: number; sfEnd: Date; }

/** SF CSV에서 당월 이후 컬럼을 동적으로 파싱 */
function loadSFMap(dataDir: string, baseDate: Date): Map<string, SFForecast> {
    const sfMap = new Map<string, SFForecast>();
    try {
        const content = fs.readFileSync(path.join(dataDir, 'sf.csv'), 'utf-8');
        const rows = parseCSV(content);
        if (rows.length < 2) return sfMap;

        const hdr = rows[0];
        const codeCol = hdr.findIndex(h => h.trim() === '코드');
        const baseYM = baseDate.getFullYear() * 100 + (baseDate.getMonth() + 1);

        // 당월 이상인 SF 컬럼 추출
        const forecastCols: { idx: number; year: number; month: number }[] = [];
        for (let ci = 0; ci < hdr.length; ci++) {
            const m = hdr[ci].trim().match(/^(\d{4})\.(\d{1,2})$/);
            if (!m) continue;
            const y = parseInt(m[1]), mo = parseInt(m[2]);
            if (y * 100 + mo >= baseYM) forecastCols.push({ idx: ci, year: y, month: mo });
        }

        const sfEnd = forecastCols.length > 0
            ? new Date(forecastCols[forecastCols.length - 1].year, forecastCols[forecastCols.length - 1].month, 1)
            : new Date(baseDate.getFullYear(), baseDate.getMonth() + 1, 1);

        for (let i = 1; i < rows.length; i++) {
            const row = rows[i];
            const code = row[codeCol]?.trim();
            if (!code) continue;

            const monthly: SFMonthly[] = forecastCols.map(({ idx, year, month }) => ({
                year, month, qty: parseNumber(row[idx] || '0'),
            }));

            const validQtys = monthly.map(m => m.qty).filter(q => q > 0);
            const avg = validQtys.length > 0
                ? validQtys.reduce((a, b) => a + b, 0) / validQtys.length
                : 0;

            sfMap.set(code, { monthly, avg, sfEnd });
        }
    } catch {
        // sf.csv 없으면 빈 맵 반환
    }
    return sfMap;
}

// 기준일(sfStart)부터 만료일(until)까지 예상 누적 판매량 계산
function calcExpectedSales(forecast: SFForecast, sfStart: Date, until: Date): number {
    let total = 0;
    if (until <= sfStart) return 0;

    for (const m of forecast.monthly) {
        const monthStart = new Date(m.year, m.month - 1, 1);
        const monthEnd = new Date(m.year, m.month, 0);
        if (monthStart >= until) break;
        if (monthEnd <= sfStart) continue;

        const effectiveEnd = until < monthEnd ? until : monthEnd;
        const daysInMonth = monthEnd.getDate();
        const effectiveDays = Math.floor((effectiveEnd.getTime() - monthStart.getTime()) / (1000 * 60 * 60 * 24)) + 1;
        total += m.qty * (effectiveDays / daysInMonth);
    }

    // SF 기간 이후: 평균값 사용
    if (until > forecast.sfEnd && forecast.avg > 0) {
        const extraMonths = (until.getTime() - forecast.sfEnd.getTime()) / (1000 * 60 * 60 * 24 * 30.44);
        total += forecast.avg * extraMonths;
    }

    return total;
}

export async function GET(request: Request) {
    try {
        const { searchParams } = new URL(request.url);
        const filterChannel = searchParams.get('channel') || '';   // 유통
        const filterCode = searchParams.get('code') || '';          // 제품코드
        const filterName = searchParams.get('name') || '';          // 제품명
        const filterAging = searchParams.get('aging') || '';        // aging 분류
        const filterTeam = searchParams.get('team') || '';          // 팀

        const dataDir = path.join(process.cwd(), 'data', 'aging');

        // 배치별재고정보 로드 (기준일 포함)
        const batchContent = fs.readFileSync(path.join(dataDir, 'batch.csv'), 'utf-8');
        const TODAY = loadBaseDate(batchContent);

        // SF 예측 맵 로드
        const sfMap = loadSFMap(dataDir, TODAY);

        // 마스터 파일에서 사용기한 맵 로드
        const masterContent = fs.readFileSync(path.join(dataDir, 'master.csv'), 'utf-8');
        const masterRows = parseCSV(masterContent);
        // HEADER: 유통,제품코드,제품명,MP,사용기한,팀
        const masterMap = new Map<string, { shelf: number; channel: string; team: string }>();
        for (let i = 1; i < masterRows.length; i++) {
            const row = masterRows[i];
            if (!row[1] || !row[1].trim()) continue;
            const code = row[1].trim();
            const shelf = Math.round(parseFloat(row[4]?.trim() || '0')) || 0;
            const channel = row[0]?.trim() || '';
            const team = row[5]?.trim() || '';
            masterMap.set(code, { shelf, channel, team });
        }

        const batchRows = parseCSV(batchContent);
        // HEADER: 자재 유형,자재,자재 내역,플랜트,플랜트명,저장 위치,저장 위치 내역,배치,배치생산일,배치만료일,가용,가용재고 금액,...,잔여일,잔여월,...기본 단위
        // 컬럼 인덱스 (헤더 조회 실패 시 고정 위치 폴백 — EUC-KR 인코딩 대응)
        // 고정 위치: 자재유형(0),자재(1),자재내역(2),플랜트(3),플랜트명(4),
        //            저장위치(5),저장위치내역(6),배치(7),배치생산일(8),배치만료일(9),
        //            가용(10),가용재고금액(11),...,잔여월(22),...,기본단위(28)
        // 첫 줄이 기준일 행이면 건너뜀
        const HDR_ROW = batchRows[0][0]?.trim().startsWith('기준일') ? 1 : 0;
        const HDR = batchRows[HDR_ROW];
        const idx = (name: string) => HDR.findIndex(h => h.trim() === name);
        const fi = (name: string, fallback: number) => { const i = idx(name); return i >= 0 ? i : fallback; };
        const I_TYPE   = fi('자재 유형',       0);
        const I_MAT    = fi('자재',            1);
        const I_DESC   = fi('자재 내역',       2);
        const I_PLANT  = fi('플랜트',          3);
        const I_PLANTNM= fi('플랜트명',        4);
        const I_LOC    = fi('저장 위치',       5);
        const I_LOCNM  = fi('저장 위치 내역',  6);
        const I_BATCH  = fi('배치',            7);
        const I_PROD   = fi('배치생산일',      8);
        const I_EXP    = fi('배치만료일',      9);
        const I_AVL    = fi('가용',           10);
        const I_AVLAMT  = fi('가용재고 금액',  11);
        const I_HOLD    = fi('보류 재고',     12);
        const I_HOLDAMT = fi('보류재고 금액', 13);
        const I_REMMON  = fi('잔여월',        22);
        const I_UNIT    = fi('기본 단위',     28);

        // 채널/팀/코드/이름 필터 적용 후 전체 레코드 (aging 필터 제외)
        const allFilteredRecords: BatchRecord[] = [];

        for (let i = HDR_ROW + 1; i < batchRows.length; i++) {
            const row = batchRows[i];
            if (!row || row.length < 5) continue;

            const loc = row[I_LOC]?.trim() || '';
            // 제외 저장위치 필터
            if (EXCLUDED_LOCATIONS.has(loc)) continue;

            const avl = parseNumber(row[I_AVL]);
            const holdQty = parseNumber(row[I_HOLD]);
            const holdAmt = parseNumber(row[I_HOLDAMT]);
            // 가용과 보류재고 모두 0이면 제외 (유효기간 초과면 나중에 재확인)
            if (avl <= 0 && holdQty <= 0) continue;

            const matCode = row[I_MAT]?.trim() || '';
            const matDesc = row[I_DESC]?.trim() || '';

            const expDateStr = row[I_EXP]?.trim() || '';
            const prodDateStr = row[I_PROD]?.trim() || '';
            const expDate = parseDate(expDateStr);
            const prodDate = parseDate(prodDateStr);
            const remMonth = Math.floor(parseNumber(row[I_REMMON]));
            const avlAmt = parseNumber(row[I_AVLAMT]);

            // 마스터에서 사용기한, 유통, 팀 정보 조회 (자재코드로 매핑)
            const masterInfo = masterMap.get(matCode);
            const shelfMonths = masterInfo?.shelf || 0;
            const channel = masterInfo?.channel || '';
            const team = masterInfo?.team || '';

            // 채널/팀/코드/이름 필터 (aging 필터는 나중에 적용)
            if (filterChannel && channel !== filterChannel) continue;
            if (filterTeam && team !== filterTeam) continue;
            if (filterCode && !matCode.includes(filterCode)) continue;
            if (filterName && !matDesc.toLowerCase().includes(filterName.toLowerCase())) continue;

            // Aging 분류
            let category: AgingCategory = '정상재고';
            let agingDays = 0;
            let madeMonthsAgo = 0;
            let finalQty = avl;
            let finalAmt = avlAmt;

            if (expDate) {
                if (expDate < TODAY) {
                    // 1. 유효기간 초과 → 가용 + 보류재고 합산
                    category = '유효기간초과';
                    agingDays = Math.floor((TODAY.getTime() - expDate.getTime()) / (1000 * 60 * 60 * 24));
                    finalQty = avl + holdQty;
                    finalAmt = avlAmt + holdAmt;
                } else if (remMonth < 6) {
                    // 2. 출고기간 초과 (잔여 6개월 미만)
                    category = '출고기간초과';
                    agingDays = Math.floor((expDate.getTime() - TODAY.getTime()) / (1000 * 60 * 60 * 24));
                } else if (prodDate) {
                    // 3. 부진재고 체크
                    madeMonthsAgo = monthDiff(prodDate, TODAY);
                    if (shelfMonths > 0 && shelfMonths < 24 && madeMonthsAgo >= 6) {
                        category = '부진재고';
                    } else if (shelfMonths >= 24 && shelfMonths <= 36 && madeMonthsAgo >= 12) {
                        category = '부진재고';
                    } else if (shelfMonths > 36 && madeMonthsAgo >= 18) {
                        category = '부진재고';
                    }
                }
            }

            // 유효기간 초과가 아닌데 가용이 0이면 제외
            if (category !== '유효기간초과' && avl <= 0) continue;
            // 유효기간 초과인데 합산 수량도 0이면 제외
            if (category === '유효기간초과' && finalQty <= 0) continue;

            allFilteredRecords.push({
                자재유형: row[I_TYPE]?.trim() || '',
                자재: matCode,
                자재내역: matDesc,
                플랜트: row[I_PLANT]?.trim() || '',
                플랜트명: row[I_PLANTNM]?.trim() || '',
                저장위치: loc,
                저장위치내역: row[I_LOCNM]?.trim() || '',
                배치: row[I_BATCH]?.trim() || '',
                배치생산일: formatDateYMD(prodDateStr),
                배치만료일: formatDateYMD(expDateStr),
                가용: finalQty,
                가용재고금액: finalAmt,
                잔여월: remMonth,
                기본단위: row[I_UNIT]?.trim() || '',
                agingCategory: category,
                agingDays,
                제조경과월: madeMonthsAgo,
                사용기한개월: shelfMonths,
                유통: channel,
                팀: team,
            });
        }

        // ── 폐기예측 계산: SF 판매속도 기반 FIFO 시뮬레이션 ─────────────────
        // 1) 제품별로 배치를 만료일 순(FIFO) 정렬
        // 2) SF 예측으로 만료일까지 예상 누적 판매량 계산
        // 3) 누적 재고가 예상 판매량 초과하는 배치 → 폐기예측
        let sfDisposalAmount = 0;
        let sfDisposalCount = 0;
        let sfExpiredAmount = 0;
        let sfExpiredCount = 0;
        let sfRiskAmount = 0;
        let sfRiskCount = 0;

        // 제품코드별로 배치 그루핑
        const productBatchMap = new Map<string, BatchRecord[]>();
        for (const r of allFilteredRecords) {
            if (!productBatchMap.has(r.자재)) productBatchMap.set(r.자재, []);
            productBatchMap.get(r.자재)!.push(r);
        }

        // 폐기예측 여부를 레코드에 표시하기 위한 Set
        const disposalBatchKeys = new Set<string>();

        for (const [matCode, batches] of productBatchMap) {
            const forecast = sfMap.get(matCode);
            if (!forecast || forecast.avg === 0) continue; // SF 없는 제품 제외

            // 만료일 순 정렬 (FIFO), 유효기간초과는 맨 앞
            const sorted = [...batches].sort((a, b) => {
                const da = parseDate(a.배치만료일);
                const db = parseDate(b.배치만료일);
                if (!da && !db) return 0;
                if (!da) return -1;
                if (!db) return 1;
                return da.getTime() - db.getTime();
            });

            let cumulativeStock = 0;
            for (const batch of sorted) {
                cumulativeStock += batch.가용;
                const expDate = parseDate(batch.배치만료일);
                if (!expDate) continue;

                const expectedSales = calcExpectedSales(forecast, TODAY, expDate);

                if (cumulativeStock > expectedSales) {
                    // 이 배치부터 폐기예측
                    const key = `${batch.자재}__${batch.배치}__${batch.저장위치}`;
                    disposalBatchKeys.add(key);
                }
            }
        }

        // 폐기예측 금액 집계
        for (const r of allFilteredRecords) {
            const key = `${r.자재}__${r.배치}__${r.저장위치}`;
            if (!disposalBatchKeys.has(key)) continue;
            sfDisposalAmount += r.가용재고금액;
            sfDisposalCount++;
            if (r.agingCategory === '유효기간초과') {
                sfExpiredAmount += r.가용재고금액;
                sfExpiredCount++;
            } else {
                sfRiskAmount += r.가용재고금액;
                sfRiskCount++;
            }
        }

        // ── Aging 필터 적용 후 최종 레코드 & 요약 ──────────────────────────────
        const records = filterAging
            ? allFilteredRecords.filter(r => r.agingCategory === filterAging)
            : allFilteredRecords;

        // 요약 통계
        const summary = {
            유효기간초과: { count: 0, amount: 0 },
            출고기간초과: { count: 0, amount: 0 },
            부진재고: { count: 0, amount: 0 },
            정상재고: { count: 0, amount: 0 },
        };

        for (const r of records) {
            summary[r.agingCategory].count++;
            summary[r.agingCategory].amount += r.가용재고금액;
        }

        // 유통 / 팀 목록 (필터용)
        const allChannels = Array.from(new Set(
            [...masterMap.values()].map(v => v.channel).filter(Boolean)
        )).sort();
        const allTeams = Array.from(new Set(
            [...masterMap.values()].map(v => v.team).filter(Boolean)
        )).sort();

        return NextResponse.json({
            success: true,
            data: {
                records,
                summary,
                totalCount: records.length,
                channels: allChannels,
                teams: allTeams,
                baseDate: `${TODAY.getFullYear()}-${String(TODAY.getMonth()+1).padStart(2,'0')}-${String(TODAY.getDate()).padStart(2,'0')}`,
                disposalPrediction: {
                    totalAmount: sfDisposalAmount,
                    totalCount: sfDisposalCount,
                    expiredAmount: sfExpiredAmount,
                    expiredCount: sfExpiredCount,
                    riskAmount: sfRiskAmount,
                    riskCount: sfRiskCount,
                },
            },
        });
    } catch (error) {
        console.error('Aging API error:', error);
        return NextResponse.json(
            { success: false, error: String(error) },
            { status: 500 }
        );
    }
}
