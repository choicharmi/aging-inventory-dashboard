'use client';

import { useState, useEffect, useCallback, useMemo, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AgingHeader } from '@/components/aging/AgingHeader';
import { RefreshCw, Download } from 'lucide-react';
import * as XLSX from 'xlsx';

type AgingCategory = '유효기간초과' | '출고기간초과' | '부진재고' | '정상재고';
type CatKey = 'expired' | 'near' | 'slow' | 'normal';

const CAT_MAP: Record<AgingCategory, CatKey> = {
    유효기간초과: 'expired',
    출고기간초과: 'near',
    부진재고: 'slow',
    정상재고: 'normal',
};
const CAT_LABEL: Record<CatKey, string> = {
    expired: '유효기간 초과',
    near: '출고기간 초과',
    slow: '부진재고',
    normal: '정상재고',
};
const CAT_COLOR: Record<CatKey, string> = {
    expired: '#ef5350',
    near: '#ff7043',
    slow: '#ffca28',
    normal: '#66bb6a',
};

interface AgingRecord {
    자재: string;
    자재내역: string;
    자재유형: string;
    플랜트: string;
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

interface SummaryItem { count: number; amount: number; }

type DisposalCategory = '폐기예상' | '참고' | '예외';
type DisposalFilter = '폐기예측' | '과잉재고' | '부동재고' | 'all';

interface DisposalSummaryItem { count: number; amount: number; qty: number; }

interface DisposalProduct {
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

interface DisposalData {
    summary: Record<DisposalCategory, DisposalSummaryItem>;
    products: DisposalProduct[];
    sfMonths: string[];
    baseDate: string;
    overstock: { summary: DisposalSummaryItem; products: OverstockProduct[] };
    dormant: { summary: DisposalSummaryItem; batches: DormantBatch[] };
}

interface AgingData {
    records: AgingRecord[];
    summary: Record<AgingCategory, SummaryItem>;
    totalCount: number;
    channels: string[];
    teams: string[];
    baseDate: string;
}

function fmtAmt(n: number): string {
    if (!n) return '-';
    if (Math.abs(n) >= 1e8) return (n / 1e8).toFixed(1) + '억원';
    if (Math.abs(n) >= 1e4) return Math.round(n / 1e4).toLocaleString('ko-KR') + '만원';
    return n.toLocaleString('ko-KR') + '원';
}
function fmtComma(n: number): string { return n.toLocaleString('ko-KR'); }
function fmtD(s: string): string {
    if (!s) return '-';
    const [y, m, d] = s.split('-');
    return `${y}.${m}.${d}`;
}
function mapMt(s: string): string {
    if (s === 'FERT') return '완제';
    if (s === 'HAWA') return '상품';
    return s;
}
function mapPlant(s: string): string {
    if (s === '1210') return '향남';
    if (s === '1230') return '오송';
    return s;
}

type SortKey = keyof AgingRecord;

function AgingPageInner() {
    const router = useRouter();
    const searchParams = useSearchParams();

    const filterAging = searchParams.get('aging') || '';
    const filterChannel = searchParams.get('channel') || '';
    const filterTeam = searchParams.get('team') || '';
    const filterCode = searchParams.get('code') || '';
    const filterName = searchParams.get('name') || '';
    const filterMt = searchParams.get('mt') || '';
    const filterPlant = searchParams.get('plant') || '';

    const [data, setData] = useState<AgingData | null>(null);
    const [disposalData, setDisposalData] = useState<DisposalData | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isDisposalLoading, setIsDisposalLoading] = useState(true);
    const [lastUpdated, setLastUpdated] = useState('');
    const [sortKey, setSortKey] = useState<SortKey | null>(null);
    const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
    const [disposalExpanded, setDisposalExpanded] = useState(false);
    const [disposalFilter, setDisposalFilter] = useState<DisposalFilter>('all');

    const setParam = useCallback((key: string, val: string) => {
        const params = new URLSearchParams(searchParams.toString());
        if (val) params.set(key, val);
        else params.delete(key);
        router.replace(`/aging?${params.toString()}`, { scroll: false });
    }, [router, searchParams]);

    const resetAll = useCallback(() => {
        router.replace('/aging', { scroll: false });
    }, [router]);

    const loadData = useCallback(async () => {
        setIsLoading(true);
        setIsDisposalLoading(true);
        try {
            const params = new URLSearchParams();
            if (filterChannel) params.set('channel', filterChannel);
            if (filterTeam) params.set('team', filterTeam);
            if (filterCode) params.set('code', filterCode);
            if (filterName) params.set('name', filterName);
            if (filterAging) params.set('aging', filterAging);

            // 두 API 병렬 호출 (disposal은 aging/code/name 필터 불필요)
            const disposalParams = new URLSearchParams();
            if (filterChannel) disposalParams.set('channel', filterChannel);
            if (filterTeam) disposalParams.set('team', filterTeam);

            const [agingRes, disposalRes] = await Promise.all([
                fetch(`/api/aging?${params.toString()}`),
                fetch(`/api/aging/disposal?${disposalParams.toString()}`),
            ]);

            const agingJson = await agingRes.json();
            if (agingJson.success) {
                setData(agingJson.data);
                const now = new Date();
                setLastUpdated(`${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`);
            }

            const disposalJson = await disposalRes.json();
            if (disposalJson.success) setDisposalData(disposalJson.data);
        } catch (e) { console.error(e); }
        finally { setIsLoading(false); setIsDisposalLoading(false); }
    }, [filterChannel, filterTeam, filterCode, filterName, filterAging]);

    useEffect(() => { loadData(); }, [loadData]);

    const handleSort = (key: SortKey) => {
        if (sortKey === key) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
        else { setSortKey(key); setSortDir('asc'); }
    };

    const sortedRecords = useMemo(() => {
        if (!data) return [];
        let records = data.records;
        if (filterMt) records = records.filter(r => r.자재유형 === filterMt);
        if (filterPlant) records = records.filter(r => r.플랜트 === filterPlant);
        if (!sortKey) return records;
        return [...records].sort((a, b) => {
            const av = a[sortKey], bv = b[sortKey];
            let cmp = 0;
            if (typeof av === 'number' && typeof bv === 'number') cmp = av - bv;
            else cmp = String(av ?? '').localeCompare(String(bv ?? ''), 'ko');
            return sortDir === 'asc' ? cmp : -cmp;
        });
    }, [data, sortKey, sortDir, filterMt, filterPlant]);

    const CATS: CatKey[] = ['expired', 'near', 'slow', 'normal'];
    const CAT_API_KEY: Record<CatKey, AgingCategory> = {
        expired: '유효기간초과', near: '출고기간초과', slow: '부진재고', normal: '정상재고',
    };

    const downloadExcel = useCallback(() => {
        if (!data || !disposalData) return;

        const records = data.records;
        const baseDate = data.baseDate ?? '';

        // ── 추가분류 lookup ────────────────────────────────────────────
        // 폐기예측: code → { qty, amt }
        const disposalMap = new Map<string, { qty: number; amt: number }>();
        for (const p of disposalData.products.filter(p => p.category === '폐기예상')) {
            disposalMap.set(p.code, { qty: p.disposal_qty, amt: p.disposal_amt });
        }
        // 과잉재고: code set
        const overstockSet = new Set(disposalData.overstock.products.map(p => p.code));
        // 부동재고: code__batch set
        const dormantSet = new Set(disposalData.dormant.batches.map(b => `${b.code}__${b.batch}`));

        // ── Sheet 1: 전체 현황 ─────────────────────────────────────────
        type GroupKey = string;
        interface GroupRow {
            유통: string; 팀: string;
            expired_qty: number; expired_amt: number;
            near_qty: number; near_amt: number;
            slow_qty: number; slow_amt: number;
            normal_qty: number; normal_amt: number;
            disposal_qty: number; disposal_amt: number;
            overstock_qty: number; overstock_amt: number;
            dormant_qty: number; dormant_amt: number;
        }
        const groupMap = new Map<GroupKey, GroupRow>();
        for (const r of records) {
            const k: GroupKey = `${r.유통}__${r.팀}`;
            if (!groupMap.has(k)) groupMap.set(k, {
                유통: r.유통, 팀: r.팀,
                expired_qty: 0, expired_amt: 0,
                near_qty: 0, near_amt: 0,
                slow_qty: 0, slow_amt: 0,
                normal_qty: 0, normal_amt: 0,
                disposal_qty: 0, disposal_amt: 0,
                overstock_qty: 0, overstock_amt: 0,
                dormant_qty: 0, dormant_amt: 0,
            });
            const g = groupMap.get(k)!;
            if (r.agingCategory === '유효기간초과') { g.expired_qty += r.가용; g.expired_amt += r.가용재고금액; }
            else if (r.agingCategory === '출고기간초과') { g.near_qty += r.가용; g.near_amt += r.가용재고금액; }
            else if (r.agingCategory === '부진재고') { g.slow_qty += r.가용; g.slow_amt += r.가용재고금액; }
            else { g.normal_qty += r.가용; g.normal_amt += r.가용재고금액; }
        }
        // 추가분류를 제품별로 팀/유통 기준으로 집계
        for (const p of disposalData.products.filter(p => p.category === '폐기예상')) {
            const k: GroupKey = `${p.channel}__${p.team}`;
            if (!groupMap.has(k)) groupMap.set(k, {
                유통: p.channel, 팀: p.team,
                expired_qty: 0, expired_amt: 0, near_qty: 0, near_amt: 0,
                slow_qty: 0, slow_amt: 0, normal_qty: 0, normal_amt: 0,
                disposal_qty: 0, disposal_amt: 0, overstock_qty: 0, overstock_amt: 0,
                dormant_qty: 0, dormant_amt: 0,
            });
            const g = groupMap.get(k)!;
            g.disposal_qty += p.disposal_qty; g.disposal_amt += p.disposal_amt;
        }
        for (const p of disposalData.overstock.products) {
            const k: GroupKey = `${p.channel}__${p.team}`;
            if (!groupMap.has(k)) groupMap.set(k, {
                유통: p.channel, 팀: p.team,
                expired_qty: 0, expired_amt: 0, near_qty: 0, near_amt: 0,
                slow_qty: 0, slow_amt: 0, normal_qty: 0, normal_amt: 0,
                disposal_qty: 0, disposal_amt: 0, overstock_qty: 0, overstock_amt: 0,
                dormant_qty: 0, dormant_amt: 0,
            });
            const g = groupMap.get(k)!;
            g.overstock_qty += p.totalQty; g.overstock_amt += p.totalAmt;
        }
        for (const b of disposalData.dormant.batches) {
            const k: GroupKey = `${b.channel}__${b.team}`;
            if (!groupMap.has(k)) groupMap.set(k, {
                유통: b.channel, 팀: b.team,
                expired_qty: 0, expired_amt: 0, near_qty: 0, near_amt: 0,
                slow_qty: 0, slow_amt: 0, normal_qty: 0, normal_amt: 0,
                disposal_qty: 0, disposal_amt: 0, overstock_qty: 0, overstock_amt: 0,
                dormant_qty: 0, dormant_amt: 0,
            });
            const g = groupMap.get(k)!;
            g.dormant_qty += b.qty; g.dormant_amt += b.amount;
        }

        const summaryRows = [
            ['기준일', baseDate],
            [],
            [
                '유통', '팀',
                '유효기간초과_수량', '유효기간초과_금액',
                '출고기간초과_수량', '출고기간초과_금액',
                '부진재고_수량', '부진재고_금액',
                '정상재고_수량', '정상재고_금액',
                '소계_수량', '소계_금액',
                '폐기예측_수량', '폐기예측_금액',
                '과잉재고_수량', '과잉재고_금액',
                '부동재고_수량', '부동재고_금액',
            ],
            ...[...groupMap.values()]
                .sort((a, b) => a.유통.localeCompare(b.유통, 'ko') || a.팀.localeCompare(b.팀, 'ko'))
                .map(g => {
                    const sub_qty = g.expired_qty + g.near_qty + g.slow_qty + g.normal_qty;
                    const sub_amt = g.expired_amt + g.near_amt + g.slow_amt + g.normal_amt;
                    return [
                        g.유통, g.팀,
                        g.expired_qty, g.expired_amt,
                        g.near_qty, g.near_amt,
                        g.slow_qty, g.slow_amt,
                        g.normal_qty, g.normal_amt,
                        sub_qty, sub_amt,
                        g.disposal_qty, g.disposal_amt,
                        g.overstock_qty, g.overstock_amt,
                        g.dormant_qty, g.dormant_amt,
                    ];
                }),
        ];

        // ── Sheet 2: 제품별 상세 ───────────────────────────────────────
        const detailRows = [
            ['기준일', baseDate],
            [],
            [
                '유통', '팀', '자재코드', '제품명', '배치', '배치생산일', '배치만료일',
                '플랜트명', '저장위치내역', '재고유형', '수량', '금액', '잔여월',
                '폐기예측', '폐기예측_수량', '폐기예측_금액', '과잉재고', '부동재고',
            ],
            ...records.map(r => {
                const dp = disposalMap.get(r.자재);
                const isDisposal = dp != null ? 'Y' : '';
                const isOverstock = overstockSet.has(r.자재) ? 'Y' : '';
                const isDormant = dormantSet.has(`${r.자재}__${r.배치}`) ? 'Y' : '';
                return [
                    r.유통, r.팀, r.자재, r.자재내역, r.배치,
                    r.배치생산일, r.배치만료일,
                    mapPlant(r.플랜트), r.저장위치내역,
                    r.agingCategory, r.가용, r.가용재고금액, r.잔여월,
                    isDisposal, dp?.qty ?? '', dp?.amt ?? '',
                    isOverstock, isDormant,
                ];
            }),
        ];

        // ── 워크북 생성 ────────────────────────────────────────────────
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summaryRows), '전체 현황');
        XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(detailRows), '제품별 상세');

        const fileName = `재고Aging현황_${baseDate}.xlsx`;
        XLSX.writeFile(wb, fileName);
    }, [data, disposalData]);

    const activeCat = filterAging ? (Object.keys(CAT_MAP) as AgingCategory[]).find(k => k === filterAging)
        ? CAT_MAP[filterAging as AgingCategory] : null : null;

    const SortTh = ({ label, sKey, right = false }: { label: string; sKey: SortKey; right?: boolean }) => {
        const active = sortKey === sKey;
        return (
            <th
                onClick={() => handleSort(sKey)}
                style={{
                    padding: '10px 14px', textAlign: right ? 'right' : 'left',
                    fontSize: 11, fontWeight: 700, color: active ? '#9fa8da' : '#5c6bc0',
                    letterSpacing: '.5px', textTransform: 'uppercase', cursor: 'pointer',
                    background: '#1a1d2e', borderBottom: '1px solid #2d3154',
                    position: 'sticky', top: 0, whiteSpace: 'nowrap', userSelect: 'none', zIndex: 10,
                }}
            >
                {label}
                <i style={{ display: 'inline-block', width: 14, marginLeft: 4, opacity: active ? 1 : 0.3 }}>
                    {active ? (sortDir === 'asc' ? '▲' : '▼') : '⇅'}
                </i>
            </th>
        );
    };

    return (
        <div style={{ fontFamily: "'Inter', sans-serif", fontSize: 13, background: '#0f1117', color: '#e8eaf6', minHeight: '100vh' }}>
            <AgingHeader onRefresh={loadData} lastUpdated={lastUpdated} totalRows={data?.totalCount} baseDate={data?.baseDate} />

            <main style={{ padding: '20px 28px', maxWidth: 1800, margin: '0 auto' }}>

                {/* 전체 재고 */}
                {(() => {
                    const totalAmt = data?.summary
                        ? Object.values(data.summary).reduce((acc, v) => acc + v.amount, 0)
                        : 0;
                    const totalCount = data?.summary
                        ? Object.values(data.summary).reduce((acc, v) => acc + v.count, 0)
                        : 0;
                    return (
                        <div style={{
                            background: '#20243a', border: '1px solid #2d3154', borderRadius: 14,
                            padding: '18px 24px', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 20,
                        }}>
                            <div style={{ fontSize: 11, fontWeight: 700, color: '#5c6bc0', letterSpacing: '.6px', whiteSpace: 'nowrap' }}>전체 재고</div>
                            <div style={{ width: 1, height: 28, background: '#2d3154' }} />
                            <span style={{ fontSize: 28, fontWeight: 700, color: '#e8eaf6', lineHeight: 1 }}>
                                {isLoading ? '—' : fmtAmt(totalAmt)}
                            </span>
                            <span style={{ fontSize: 12, color: '#5c6bc0' }}>
                                {isLoading ? '' : `${fmtComma(totalCount)}배치`}
                            </span>
                            <div style={{ flex: 1 }} />
                            <button
                                onClick={downloadExcel}
                                disabled={isLoading || isDisposalLoading || !data || !disposalData}
                                style={{
                                    display: 'flex', alignItems: 'center', gap: 7,
                                    background: '#252943', border: '1px solid #3949ab',
                                    borderRadius: 8, padding: '8px 16px', color: '#9fa8da',
                                    fontSize: 12, fontWeight: 600, cursor: 'pointer',
                                    fontFamily: 'inherit', transition: 'all .15s',
                                    opacity: (isLoading || isDisposalLoading) ? 0.4 : 1,
                                }}
                                onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.background = '#2d3560'; (e.currentTarget as HTMLButtonElement).style.color = '#e8eaf6'; }}
                                onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.background = '#252943'; (e.currentTarget as HTMLButtonElement).style.color = '#9fa8da'; }}
                            >
                                <Download size={13} />
                                현황 다운로드
                            </button>
                        </div>
                    );
                })()}

                {/* 스코어카드 */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 16, marginBottom: 16 }}>
                    {CATS.map(cat => {
                        const apiKey = CAT_API_KEY[cat];
                        const stat = data?.summary[apiKey];
                        const isActive = activeCat === cat;
                        return (
                            <div
                                key={cat}
                                onClick={() => setParam('aging', isActive ? '' : apiKey)}
                                style={{
                                    background: isActive ? '#252943' : '#20243a',
                                    border: `1px solid ${isActive ? CAT_COLOR[cat] : '#2d3154'}`,
                                    borderRadius: 14, padding: '20px 22px', cursor: 'pointer',
                                    transition: 'all .2s', position: 'relative', overflow: 'hidden',
                                    boxShadow: isActive ? `0 0 0 1px ${CAT_COLOR[cat]}44` : '0 4px 20px rgba(0,0,0,.5)',
                                }}
                            >
                                <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: CAT_COLOR[cat] }} />
                                <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 10, display: 'flex', alignItems: 'center', gap: 8 }}>
                                    <span style={{ width: 8, height: 8, borderRadius: '50%', background: CAT_COLOR[cat], flexShrink: 0, display: 'inline-block' }} />
                                    {CAT_LABEL[cat]}
                                </div>
                                <div style={{ fontSize: 28, fontWeight: 700, color: CAT_COLOR[cat], lineHeight: 1.1, marginBottom: 4 }}>
                                    {isLoading ? '—' : fmtAmt(stat?.amount ?? 0)}
                                </div>
                                <div style={{ fontSize: 12, color: '#5c6bc0' }}>
                                    {isLoading ? '—' : fmtComma(stat?.count ?? 0)}배치
                                </div>
                                <div style={{ fontSize: 11, color: '#7986cb', marginTop: 4, minHeight: 16 }}>
                                    {cat === 'near' && '잔여유효기간 6개월 미만'}
                                    {cat === 'slow' && '사용기한 <24개월: 제조후 6개월↑  |  24~36개월: 12개월↑'}
                                </div>
                            </div>
                        );
                    })}
                </div>

                {/* ── 폐기예측 / 과잉재고 / 부동재고 ─────────────────────── */}
                {(() => {
                    const dp = disposalData;
                    const sfLabel = dp?.sfMonths ? `SF ${dp.sfMonths[0]}~${dp.sfMonths[dp.sfMonths.length - 1]}` : 'SF 로딩중';

                    const DCAT: { key: DisposalFilter; label: string; color: string; sub: string }[] = [
                        { key: '폐기예측', label: '폐기예측', color: '#ef5350', sub: `FEFO 시뮬레이션 · ${sfLabel}` },
                        { key: '과잉재고', label: '과잉재고', color: '#ff7043', sub: '회전일 180일 이상' },
                        { key: '부동재고', label: '부동재고', color: '#ffca28', sub: '제조+최종입고 12개월 이상 경과' },
                    ];

                    const getStat = (key: DisposalFilter) => {
                        if (key === '폐기예측') return dp?.summary['폐기예상'];
                        if (key === '과잉재고') return dp?.overstock?.summary;
                        return dp?.dormant?.summary;
                    };

                    const getDetailCount = () => {
                        if (disposalFilter === '과잉재고') return dp?.overstock?.products.length ?? 0;
                        if (disposalFilter === '부동재고') return dp?.dormant?.batches.length ?? 0;
                        return dp?.products.filter(p => p.category === '폐기예상').length ?? 0;
                    };

                    const disposalProducts = dp?.products.filter(p => p.category === '폐기예상') ?? [];

                    return (
                        <div style={{ marginBottom: 16 }}>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 12, marginBottom: 10 }}>
                                {DCAT.map(({ key, label, color, sub }) => {
                                    const stat = getStat(key);
                                    const isOn = disposalFilter === key;
                                    return (
                                        <div
                                            key={key}
                                            onClick={() => {
                                                if (isOn) { setDisposalFilter('all'); }
                                                else { setDisposalFilter(key); setDisposalExpanded(true); }
                                            }}
                                            style={{
                                                background: isOn ? '#20243a' : '#191c2f',
                                                border: `1px solid ${isOn ? color : '#2d3154'}`,
                                                borderRadius: 12, padding: '16px 20px', cursor: 'pointer',
                                                position: 'relative', overflow: 'hidden', transition: 'all .15s',
                                                boxShadow: isOn ? `0 0 0 1px ${color}33` : 'none',
                                            }}
                                        >
                                            <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: color }} />
                                            <div style={{ fontSize: 12, fontWeight: 700, color, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                                                <span style={{ width: 7, height: 7, borderRadius: '50%', background: color, display: 'inline-block', flexShrink: 0 }} />
                                                {label}
                                            </div>
                                            <div style={{ fontSize: 26, fontWeight: 700, color, lineHeight: 1.1, marginBottom: 3 }}>
                                                {isDisposalLoading ? '—' : fmtAmt(stat?.amount ?? 0)}
                                            </div>
                                            <div style={{ fontSize: 11, color: '#5c6bc0', marginBottom: 6 }}>
                                                {isDisposalLoading ? '—' : `${fmtComma(stat?.count ?? 0)}${key === '부동재고' ? '배치' : '품목'}`}
                                            </div>
                                            <div style={{ fontSize: 10, color: '#3d4a6a', borderTop: `1px solid ${color}22`, paddingTop: 6 }}>{sub}</div>
                                        </div>
                                    );
                                })}
                            </div>

                            {/* 상세 토글 */}
                            <div style={{ background: '#191c2f', border: '1px solid #2d3154', borderRadius: 10, overflow: 'hidden' }}>
                                <div
                                    onClick={() => setDisposalExpanded(e => !e)}
                                    style={{
                                        padding: '9px 16px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                                        fontSize: 12, color: '#5c6bc0', userSelect: 'none',
                                    }}
                                >
                                    <span>
                                        {disposalFilter === '과잉재고' ? `과잉재고 품목 (${getDetailCount()}품목)`
                                            : disposalFilter === '부동재고' ? `부동재고 배치 (${getDetailCount()}배치)`
                                            : `폐기예측 품목 (${getDetailCount()}품목)`}
                                    </span>
                                    <span>{disposalExpanded ? '▲ 접기' : '▼ 펼치기'}</span>
                                </div>

                                {disposalExpanded && (
                                    <div style={{ overflowX: 'auto', maxHeight: 340, overflowY: 'auto' }}>
                                        {/* 과잉재고 테이블 */}
                                        {disposalFilter === '과잉재고' ? (
                                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                                                <thead>
                                                    <tr style={{ background: '#1a1d2e' }}>
                                                        {['유통', '팀', '제품코드', '제품명', '재고금액', '회전일'].map(h => (
                                                            <th key={h} style={{ padding: '8px 12px', textAlign: h === '재고금액' || h === '회전일' ? 'right' : 'left', fontSize: 11, fontWeight: 700, color: '#5c6bc0', borderBottom: '1px solid #2d3154', whiteSpace: 'nowrap', position: 'sticky', top: 0, background: '#1a1d2e', zIndex: 5 }}>{h}</th>
                                                        ))}
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {isDisposalLoading ? (
                                                        <tr><td colSpan={6} style={{ padding: '30px', textAlign: 'center', color: '#5c6bc0' }}>계산 중...</td></tr>
                                                    ) : (dp?.overstock?.products ?? []).length === 0 ? (
                                                        <tr><td colSpan={6} style={{ padding: '30px', textAlign: 'center', color: '#5c6bc0' }}>해당 항목 없음</td></tr>
                                                    ) : (dp?.overstock?.products ?? []).map((p, i) => (
                                                        <tr key={i} style={{ borderBottom: '1px solid rgba(45,49,84,.4)' }}
                                                            onMouseEnter={e => (e.currentTarget.style.background = 'rgba(92,107,192,.06)')}
                                                            onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                                                        >
                                                            <td style={{ padding: '7px 12px', color: '#9fa8da', whiteSpace: 'nowrap' }}>{p.channel || '-'}</td>
                                                            <td style={{ padding: '7px 12px', color: '#9fa8da', whiteSpace: 'nowrap' }}>{p.team || '-'}</td>
                                                            <td style={{ padding: '7px 12px', fontFamily: 'monospace', color: '#7986cb', whiteSpace: 'nowrap' }}>{p.code}</td>
                                                            <td style={{ padding: '7px 12px', maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#e8eaf6' }} title={p.name}>{p.name}</td>
                                                            <td style={{ padding: '7px 12px', textAlign: 'right', color: '#a5d6a7', whiteSpace: 'nowrap' }}>{fmtAmt(p.totalAmt)}</td>
                                                            <td style={{ padding: '7px 12px', textAlign: 'right', color: '#ff7043', fontWeight: 600, whiteSpace: 'nowrap' }}>{fmtComma(p.turnoverDays)}일</td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        ) : disposalFilter === '부동재고' ? (
                                            /* 부동재고 테이블 */
                                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                                                <thead>
                                                    <tr style={{ background: '#1a1d2e' }}>
                                                        {['유통', '팀', '제품코드', '제품명', '배치', '배치생산일', '최종입고일', '재고금액'].map(h => (
                                                            <th key={h} style={{ padding: '8px 12px', textAlign: h === '재고금액' ? 'right' : 'left', fontSize: 11, fontWeight: 700, color: '#5c6bc0', borderBottom: '1px solid #2d3154', whiteSpace: 'nowrap', position: 'sticky', top: 0, background: '#1a1d2e', zIndex: 5 }}>{h}</th>
                                                        ))}
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {isDisposalLoading ? (
                                                        <tr><td colSpan={8} style={{ padding: '30px', textAlign: 'center', color: '#5c6bc0' }}>계산 중...</td></tr>
                                                    ) : (dp?.dormant?.batches ?? []).length === 0 ? (
                                                        <tr><td colSpan={8} style={{ padding: '30px', textAlign: 'center', color: '#5c6bc0' }}>해당 항목 없음</td></tr>
                                                    ) : (dp?.dormant?.batches ?? []).map((b, i) => (
                                                        <tr key={i} style={{ borderBottom: '1px solid rgba(45,49,84,.4)' }}
                                                            onMouseEnter={e => (e.currentTarget.style.background = 'rgba(92,107,192,.06)')}
                                                            onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                                                        >
                                                            <td style={{ padding: '7px 12px', color: '#9fa8da', whiteSpace: 'nowrap' }}>{b.channel || '-'}</td>
                                                            <td style={{ padding: '7px 12px', color: '#9fa8da', whiteSpace: 'nowrap' }}>{b.team || '-'}</td>
                                                            <td style={{ padding: '7px 12px', fontFamily: 'monospace', color: '#7986cb', whiteSpace: 'nowrap' }}>{b.code}</td>
                                                            <td style={{ padding: '7px 12px', maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#e8eaf6' }} title={b.name}>{b.name}</td>
                                                            <td style={{ padding: '7px 12px', fontFamily: 'monospace', color: '#7986cb', whiteSpace: 'nowrap' }}>{b.batch || '-'}</td>
                                                            <td style={{ padding: '7px 12px', color: '#ffca28', whiteSpace: 'nowrap' }}>{fmtD(b.prodDate)}</td>
                                                            <td style={{ padding: '7px 12px', color: '#ffca28', whiteSpace: 'nowrap' }}>{fmtD(b.lastReceiptDate)}</td>
                                                            <td style={{ padding: '7px 12px', textAlign: 'right', color: '#a5d6a7', whiteSpace: 'nowrap' }}>{fmtAmt(b.amount)}</td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        ) : (
                                            /* 폐기예측 테이블 (기본) */
                                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                                                <thead>
                                                    <tr style={{ background: '#1a1d2e' }}>
                                                        {['유통', '팀', '제품코드', '제품명', '재고금액', '폐기예측금액', '폐기예측%', '비고'].map(h => (
                                                            <th key={h} style={{ padding: '8px 12px', textAlign: h === '재고금액' || h === '폐기예측금액' || h === '폐기예측%' ? 'right' : 'left', fontSize: 11, fontWeight: 700, color: '#5c6bc0', borderBottom: '1px solid #2d3154', whiteSpace: 'nowrap', position: 'sticky', top: 0, background: '#1a1d2e', zIndex: 5 }}>{h}</th>
                                                        ))}
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {isDisposalLoading ? (
                                                        <tr><td colSpan={8} style={{ padding: '30px', textAlign: 'center', color: '#5c6bc0' }}>계산 중...</td></tr>
                                                    ) : disposalProducts.length === 0 ? (
                                                        <tr><td colSpan={8} style={{ padding: '30px', textAlign: 'center', color: '#5c6bc0' }}>해당 항목 없음</td></tr>
                                                    ) : disposalProducts.map((p, i) => {
                                                        const pct = p.total_amt > 0 ? Math.round((p.disposal_amt / p.total_amt) * 100) : 0;
                                                        return (
                                                            <tr key={i} style={{ borderBottom: '1px solid rgba(45,49,84,.4)' }}
                                                                onMouseEnter={e => (e.currentTarget.style.background = 'rgba(92,107,192,.06)')}
                                                                onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                                                            >
                                                                <td style={{ padding: '7px 12px', color: '#9fa8da', whiteSpace: 'nowrap' }}>{p.channel || '-'}</td>
                                                                <td style={{ padding: '7px 12px', color: '#9fa8da', whiteSpace: 'nowrap' }}>{p.team || '-'}</td>
                                                                <td style={{ padding: '7px 12px', fontFamily: 'monospace', color: '#7986cb', whiteSpace: 'nowrap' }}>{p.code}</td>
                                                                <td style={{ padding: '7px 12px', maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#e8eaf6' }} title={p.name}>{p.name}</td>
                                                                <td style={{ padding: '7px 12px', textAlign: 'right', color: '#a5d6a7', whiteSpace: 'nowrap' }}>{fmtAmt(p.total_amt)}</td>
                                                                <td style={{ padding: '7px 12px', textAlign: 'right', fontWeight: 600, color: '#ef5350', whiteSpace: 'nowrap' }}>{p.disposal_amt > 0 ? fmtAmt(p.disposal_amt) : '—'}</td>
                                                                <td style={{ padding: '7px 12px', textAlign: 'right', color: pct > 50 ? '#ef5350' : pct > 20 ? '#ff7043' : '#9fa8da', whiteSpace: 'nowrap' }}>{p.disposal_amt > 0 ? `${pct}%` : '—'}</td>
                                                                <td style={{ padding: '7px 12px', fontSize: 11, color: '#5c6bc0', whiteSpace: 'nowrap' }}>{p.note || '-'}</td>
                                                            </tr>
                                                        );
                                                    })}
                                                </tbody>
                                            </table>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>
                    );
                })()}

                {/* 필터바 */}
                <div style={{
                    background: '#20243a', border: '1px solid #2d3154', borderRadius: 12,
                    padding: '12px 18px', marginBottom: 14, display: 'flex', alignItems: 'center',
                    gap: 10, flexWrap: 'wrap' as const,
                }}>
                    {/* 분류 버튼 */}
                    <span style={{ fontSize: 11, color: '#5c6bc0', fontWeight: 700, letterSpacing: '.4px', whiteSpace: 'nowrap' }}>분류</span>
                    <div style={{ display: 'flex', gap: 5 }}>
                        {([['all', '전체', '#9fa8da'], ...CATS.map(c => [c, CAT_LABEL[c], CAT_COLOR[c]])] as [string, string, string][]).map(([k, lbl, col]) => {
                            const isOn = k === 'all' ? !filterAging : activeCat === k;
                            return (
                                <button
                                    key={k}
                                    onClick={() => setParam('aging', k === 'all' ? '' : CAT_API_KEY[k as CatKey])}
                                    style={{
                                        background: isOn ? `${col}22` : '#20243a',
                                        border: `1px solid ${isOn ? col : '#2d3154'}`,
                                        borderRadius: 7, padding: '5px 12px', color: isOn ? col : '#9fa8da',
                                        fontSize: 12, cursor: 'pointer', fontWeight: isOn ? 700 : 400,
                                        transition: 'all .15s', fontFamily: 'inherit',
                                    }}
                                >{lbl}</button>
                            );
                        })}
                    </div>

                    <div style={{ width: 1, height: 24, background: '#2d3154', margin: '0 4px' }} />

                    {/* 유통 */}
                    <span style={{ fontSize: 11, color: '#5c6bc0', fontWeight: 700, letterSpacing: '.4px' }}>유통</span>
                    <select
                        value={filterChannel}
                        onChange={e => setParam('channel', e.target.value)}
                        style={{ background: '#1a1d2e', border: '1px solid #2d3154', borderRadius: 7, padding: '5px 10px', color: '#e8eaf6', fontFamily: 'inherit', fontSize: 12, minWidth: 90, cursor: 'pointer' }}
                    >
                        <option value="">전체</option>
                        {data?.channels.map(ch => <option key={ch} value={ch}>{ch}</option>)}
                    </select>

                    {/* 팀 */}
                    <span style={{ fontSize: 11, color: '#5c6bc0', fontWeight: 700, letterSpacing: '.4px' }}>팀</span>
                    <select
                        value={filterTeam}
                        onChange={e => setParam('team', e.target.value)}
                        style={{ background: '#1a1d2e', border: '1px solid #2d3154', borderRadius: 7, padding: '5px 10px', color: '#e8eaf6', fontFamily: 'inherit', fontSize: 12, minWidth: 80, cursor: 'pointer' }}
                    >
                        <option value="">전체</option>
                        {data?.teams.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>

                    {/*자재유형 */}
                    <span style={{ fontSize: 11, color: '#5c6bc0', fontWeight: 700, letterSpacing: '.4px' }}>자재유형</span>
                    <select
                        value={filterMt}
                        onChange={e => setParam('mt', e.target.value)}
                        style={{ background: '#1a1d2e', border: '1px solid #2d3154', borderRadius: 7, padding: '5px 10px', color: '#e8eaf6', fontFamily: 'inherit', fontSize: 12, minWidth: 80, cursor: 'pointer' }}
                    >
                        <option value="">전체</option>
                        {[...new Set(data?.records.map(r => r.자재유형).filter(Boolean) || [])].sort().map(t => <option key={t} value={t}>{mapMt(t)}</option>)}
                    </select>

                    {/* PLANT */}
                    <span style={{ fontSize: 11, color: '#5c6bc0', fontWeight: 700, letterSpacing: '.4px' }}>PLANT</span>
                    <select
                        value={filterPlant}
                        onChange={e => setParam('plant', e.target.value)}
                        style={{ background: '#1a1d2e', border: '1px solid #2d3154', borderRadius: 7, padding: '5px 10px', color: '#e8eaf6', fontFamily: 'inherit', fontSize: 12, minWidth: 80, cursor: 'pointer' }}
                    >
                        <option value="">전체</option>
                        {[...new Set(data?.records.map(r => r.플랜트).filter(Boolean) || [])].sort().map(p => <option key={p} value={p}>{mapPlant(p)}</option>)}
                    </select>

                    {/* 검색 */}
                    <input
                        type="text"
                        placeholder="🔍 제품코드 / 제품명 / 배치번호"
                        value={filterCode || filterName}
                        onChange={e => {
                            const v = e.target.value;
                            const params = new URLSearchParams(searchParams.toString());
                            params.delete('code'); params.delete('name');
                            if (v) { params.set('code', v); params.set('name', v); }
                            router.replace(`/aging?${params.toString()}`, { scroll: false });
                        }}
                        style={{
                            background: '#1a1d2e', border: '1px solid #2d3154', borderRadius: 7,
                            padding: '5px 10px', color: '#e8eaf6', fontFamily: 'inherit', fontSize: 12,
                            width: 220, outline: 'none',
                        }}
                    />

                    <button
                        onClick={resetAll}
                        style={{
                            background: 'none', border: '1px solid #2d3154', borderRadius: 7,
                            padding: '5px 10px', color: '#5c6bc0', fontFamily: 'inherit', fontSize: 12,
                            cursor: 'pointer', transition: 'all .2s',
                        }}
                    >↺ 초기화</button>

                    <span style={{ marginLeft: 'auto', fontSize: 12, color: '#5c6bc0' }}>
                        {isLoading ? '...' : `${fmtComma(data?.totalCount ?? 0)}건`}
                    </span>
                </div>

                {/* 테이블 */}
                <div style={{ background: '#20243a', border: '1px solid #2d3154', borderRadius: 14, overflow: 'hidden', boxShadow: '0 4px 20px rgba(0,0,0,.5)' }}>
                    <div style={{ overflowX: 'auto', maxHeight: 'calc(100vh - 280px)', overflowY: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                            <thead>
                                <tr>
                                    <SortTh label="분류" sKey="agingCategory" />
                                    <SortTh label="유통" sKey="유통" />
                                    <SortTh label="팀" sKey="팀" />
                                    <SortTh label="자재유형" sKey="자재유형" />
                                    <SortTh label="제품코드" sKey="자재" />
                                    <th style={{ padding: '10px 14px', fontSize: 11, fontWeight: 700, color: '#5c6bc0', letterSpacing: '.5px', textTransform: 'uppercase', background: '#1a1d2e', borderBottom: '1px solid #2d3154', whiteSpace: 'nowrap', position: 'sticky', top: 0, zIndex: 10 }}>제품명</th>
                                    <SortTh label="Plant" sKey="플랜트" />
                                    <SortTh label="배치번호" sKey="배치" />
                                    <SortTh label="만료일" sKey="배치만료일" />
                                    <SortTh label="수량" sKey="가용" right />
                                    <SortTh label="재고금액(원)" sKey="가용재고금액" right />
                                    <SortTh label="잔여월" sKey="잔여월" right />
                                    <th style={{ padding: '10px 14px', fontSize: 11, fontWeight: 700, color: '#5c6bc0', letterSpacing: '.5px', textTransform: 'uppercase', background: '#1a1d2e', borderBottom: '1px solid #2d3154', whiteSpace: 'nowrap', position: 'sticky', top: 0, zIndex: 10 }}>비고</th>
                                    <SortTh label="저장위치" sKey="저장위치내역" />
                                </tr>
                            </thead>
                            <tbody>
                                {isLoading ? (
                                    <tr><td colSpan={14} style={{ padding: '60px', textAlign: 'center', color: '#5c6bc0' }}>데이터 로딩 중...</td></tr>
                                ) : !data || sortedRecords.length === 0 ? (
                                    <tr><td colSpan={14} style={{ padding: '60px', textAlign: 'center', color: '#5c6bc0' }}>조건에 해당하는 재고가 없습니다.</td></tr>
                                ) : (
                                    sortedRecords.slice(0, 3000).map((rec, i) => {
                                        const catKey = CAT_MAP[rec.agingCategory];
                                        const col = CAT_COLOR[catKey];
                                        const isExp = catKey === 'expired';
                                        return (
                                            <tr key={i} style={{ borderBottom: '1px solid rgba(45,49,84,.5)' }}
                                                onMouseEnter={e => (e.currentTarget.style.background = 'rgba(92,107,192,.07)')}
                                                onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
                                            >
                                                <td style={{ padding: '9px 14px', whiteSpace: 'nowrap' }}>
                                                    <span style={{
                                                        display: 'inline-flex', alignItems: 'center', gap: 4,
                                                        padding: '3px 9px', borderRadius: 20, fontSize: 11, fontWeight: 700,
                                                        background: `${col}22`, color: col, border: `1px solid ${col}55`,
                                                    }}>{CAT_LABEL[catKey]}</span>
                                                </td>
                                                <td style={{ padding: '9px 14px', color: '#9fa8da', whiteSpace: 'nowrap', fontSize: 12 }}>{rec.유통 || '-'}</td>
                                                <td style={{ padding: '9px 14px', color: '#9fa8da', whiteSpace: 'nowrap', fontSize: 12 }}>{rec.팀 || '-'}</td>
                                                <td style={{ padding: '9px 14px', color: '#5c6bc0', whiteSpace: 'nowrap', fontSize: 12 }}>{mapMt(rec.자재유형)}</td>
                                                <td style={{ padding: '9px 14px', fontFamily: 'monospace', color: '#9fa8da', whiteSpace: 'nowrap' }}>{rec.자재}</td>
                                                <td style={{ padding: '9px 14px', maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#e8eaf6' }} title={rec.자재내역}>{rec.자재내역}</td>
                                                <td style={{ padding: '9px 14px', color: '#5c6bc0', whiteSpace: 'nowrap', fontSize: 12 }}>{mapPlant(rec.플랜트)}</td>
                                                <td style={{ padding: '9px 14px', color: '#7986cb', fontSize: 12, fontFamily: 'monospace', whiteSpace: 'nowrap' }}>{rec.배치 || '-'}</td>
                                                <td style={{ padding: '9px 14px', whiteSpace: 'nowrap', fontSize: 12, color: isExp ? '#ef5350' : '#9fa8da', fontWeight: isExp ? 600 : 400 }}>{fmtD(rec.배치만료일)}</td>
                                                <td style={{ padding: '9px 14px', textAlign: 'right', fontWeight: 500, color: '#e8eaf6', whiteSpace: 'nowrap' }}>
                                                    {fmtComma(rec.가용)}<span style={{ marginLeft: 4, fontSize: 11, color: '#5c6bc0' }}>{rec.기본단위}</span>
                                                </td>
                                                <td style={{ padding: '9px 14px', textAlign: 'right', color: '#a5d6a7', whiteSpace: 'nowrap', fontSize: 12 }}>{fmtComma(Math.round(rec.가용재고금액))}</td>
                                                <td style={{ padding: '9px 14px', textAlign: 'right', whiteSpace: 'nowrap', fontSize: 12, color: rec.잔여월 < 6 ? '#ef5350' : rec.잔여월 < 12 ? '#ff7043' : '#9fa8da', fontWeight: rec.잔여월 < 6 ? 600 : 400 }}>
                                                    {rec.잔여월 > 0 ? `${rec.잔여월}개월` : '만료'}
                                                </td>
                                                <td style={{ padding: '9px 14px', fontSize: 11, color: '#5c6bc0', whiteSpace: 'nowrap' }}>
                                                    {catKey === 'slow' && `제조 ${rec.제조경과월}개월 / 기준 ${rec.사용기한개월}개월`}
                                                    {catKey === 'expired' && <span style={{ color: '#ef5350' }}>{rec.agingDays}일 초과</span>}
                                                    {catKey === 'near' && <span style={{ color: '#ff7043' }}>잔여 {rec.잔여월}개월</span>}
                                                </td>
                                                <td style={{ padding: '9px 14px', fontSize: 12, color: '#5c6bc0', maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={rec.저장위치내역 || rec.저장위치}>
                                                    {rec.저장위치내역 || rec.저장위치}
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                                {data && sortedRecords.length > 3000 && (
                                    <tr><td colSpan={14} style={{ padding: '10px', textAlign: 'center', color: '#5c6bc0', fontSize: 12 }}>상위 3,000건 표시 (전체 {fmtComma(sortedRecords.length)}건)</td></tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </main>

            <footer style={{ borderTop: '1px solid #2d3154', padding: '14px 28px', textAlign: 'center', fontSize: 12, color: '#5c6bc0', marginTop: 20 }}>
                © 2026 대웅제약 SCM팀 &nbsp;|&nbsp; 재고 Aging 관리 대시보드 &nbsp;|&nbsp; 마스터 기준 운영제품만 집계
            </footer>
        </div>
    );
}

export default function AgingPage() {
    return (
        <Suspense>
            <AgingPageInner />
        </Suspense>
    );
}
