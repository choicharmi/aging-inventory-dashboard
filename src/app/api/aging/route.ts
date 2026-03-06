import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

// 제외 저장 위치 코드
const EXCLUDED_LOCATIONS = new Set(['5100', '5110', '7100', '2400', '7400']);

// 오늘 날짜 (2026-03-01)
const TODAY = new Date('2026-03-01');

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
}

function parseDate(dateStr: string): Date | null {
    if (!dateStr || dateStr.trim() === '') return null;
    // SAP 날짜 형식: M/D/YY 또는 M/D/YYYY
    const parts = dateStr.trim().split('/');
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
    return (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth());
}

function parseNumber(val: string): number {
    if (!val || val.trim() === '') return 0;
    const cleaned = val.replace(/"/g, '').replace(/,/g, '').trim();
    return parseFloat(cleaned) || 0;
}

function parseCSV(content: string): string[][] {
    const rows: string[][] = [];
    const lines = content.replace(/^\uFEFF/, '').split('\n');
    for (const line of lines) {
        if (!line.trim()) continue;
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
    return rows;
}

export async function GET(request: Request) {
    try {
        const { searchParams } = new URL(request.url);
        const filterChannel = searchParams.get('channel') || '';   // 유통
        const filterCode = searchParams.get('code') || '';          // 제품코드
        const filterName = searchParams.get('name') || '';          // 제품명
        const filterAging = searchParams.get('aging') || '';        // aging 분류

        const dataDir = path.join(process.cwd(), 'data', 'aging');

        // 마스터 파일에서 사용기한 맵 로드
        const masterContent = fs.readFileSync(path.join(dataDir, 'master.csv'), 'utf-8');
        const masterRows = parseCSV(masterContent);
        // HEADER: 유통,제품코드,제품명,MP,사용기한,,
        const masterMap = new Map<string, { shelf: number; channel: string }>();
        for (let i = 1; i < masterRows.length; i++) {
            const row = masterRows[i];
            if (!row[1] || !row[1].trim()) continue;
            const code = row[1].trim();
            const shelf = parseInt(row[4]?.trim() || '0', 10) || 0;
            const channel = row[0]?.trim() || '';
            masterMap.set(code, { shelf, channel });
        }

        // 배치별재고정보 로드
        const batchContent = fs.readFileSync(path.join(dataDir, 'batch.csv'), 'utf-8');
        const batchRows = parseCSV(batchContent);
        // HEADER: 자재 유형,자재,자재 내역,플랜트,플랜트명,저장 위치,저장 위치 내역,배치,배치생산일,배치만료일,가용,가용재고 금액,...,잔여일,잔여월,...기본 단위
        // 컬럼 인덱스
        const HDR = batchRows[0];
        const idx = (name: string) => HDR.findIndex(h => h.trim() === name);
        const I_TYPE = idx('자재 유형');
        const I_MAT = idx('자재');
        const I_DESC = idx('자재 내역');
        const I_PLANT = idx('플랜트');
        const I_PLANTNM = idx('플랜트명');
        const I_LOC = idx('저장 위치');
        const I_LOCNM = idx('저장 위치 내역');
        const I_BATCH = idx('배치');
        const I_PROD = idx('배치생산일');
        const I_EXP = idx('배치만료일');
        const I_AVL = idx('가용');
        const I_AVLAMT = idx('가용재고 금액');
        const I_REMMON = idx('잔여월');
        const I_UNIT = idx('기본 단위');

        const records: BatchRecord[] = [];

        for (let i = 1; i < batchRows.length; i++) {
            const row = batchRows[i];
            if (!row || row.length < 5) continue;

            const loc = row[I_LOC]?.trim() || '';
            // 제외 저장위치 필터
            if (EXCLUDED_LOCATIONS.has(loc)) continue;

            const avl = parseNumber(row[I_AVL]);
            // 가용재고 0 이하인 경우 제외
            if (avl <= 0) continue;

            const matCode = row[I_MAT]?.trim() || '';
            const matDesc = row[I_DESC]?.trim() || '';

            const expDateStr = row[I_EXP]?.trim() || '';
            const prodDateStr = row[I_PROD]?.trim() || '';
            const expDate = parseDate(expDateStr);
            const prodDate = parseDate(prodDateStr);
            const remMonth = Math.floor(parseNumber(row[I_REMMON]));
            const avlAmt = parseNumber(row[I_AVLAMT]);

            // 마스터에서 사용기한, 유통 정보 조회 (자재코드로 매핑)
            const masterInfo = masterMap.get(matCode);
            const shelfMonths = masterInfo?.shelf || 0;
            const channel = masterInfo?.channel || '';

            // Aging 분류
            let category: AgingCategory = '정상재고';
            let agingDays = 0;
            let madeMonthsAgo = 0;

            if (expDate) {
                if (expDate < TODAY) {
                    // 1. 유효기간 초과
                    category = '유효기간초과';
                    agingDays = Math.floor((TODAY.getTime() - expDate.getTime()) / (1000 * 60 * 60 * 24));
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
                    }
                }
            }

            // 필터 적용
            if (filterChannel && channel !== filterChannel) continue;
            if (filterCode && !matCode.includes(filterCode)) continue;
            if (filterName && !matDesc.toLowerCase().includes(filterName.toLowerCase())) continue;
            if (filterAging && category !== filterAging) continue;

            records.push({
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
                가용: avl,
                가용재고금액: avlAmt,
                잔여월: remMonth,
                기본단위: row[I_UNIT]?.trim() || '',
                agingCategory: category,
                agingDays,
                제조경과월: madeMonthsAgo,
                사용기한개월: shelfMonths,
                유통: channel,
            });
        }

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

        // 유통 목록 (필터용)
        const allChannels = Array.from(new Set(
            [...masterMap.values()].map(v => v.channel).filter(Boolean)
        )).sort();

        return NextResponse.json({
            success: true,
            data: {
                records,
                summary,
                totalCount: records.length,
                channels: allChannels,
                baseDate: TODAY.toISOString().split('T')[0],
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
