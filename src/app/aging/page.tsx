'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { AgingHeader } from '@/components/aging/AgingHeader';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AlertTriangle, Clock, TrendingDown, CheckCircle, Search, ChevronUp, ChevronDown, ChevronsUpDown } from 'lucide-react';
import { PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer } from 'recharts';

type AgingCategory = '유효기간초과' | '출고기간초과' | '부진재고' | '정상재고';

interface SummaryItem {
    count: number;
    amount: number;
}

interface AgingRecord {
    자재: string;
    자재내역: string;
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

interface AgingData {
    records: AgingRecord[];
    summary: Record<AgingCategory, SummaryItem>;
    totalCount: number;
    channels: string[];
    baseDate: string;
}

const CATEGORY_CONFIG: Record<AgingCategory, { label: string; color: string; bg: string; icon: React.ElementType; ring: string }> = {
    유효기간초과: { label: '유효기간 초과', color: '#ef4444', bg: 'bg-red-50', icon: AlertTriangle, ring: 'ring-red-200' },
    출고기간초과: { label: '출고기간 초과', color: '#f97316', bg: 'bg-orange-50', icon: Clock, ring: 'ring-orange-200' },
    부진재고: { label: '부진 재고', color: '#eab308', bg: 'bg-yellow-50', icon: TrendingDown, ring: 'ring-yellow-200' },
    정상재고: { label: '정상 재고', color: '#22c55e', bg: 'bg-green-50', icon: CheckCircle, ring: 'ring-green-200' },
};

const AGING_COLORS: Record<AgingCategory, string> = {
    유효기간초과: '#ef4444',
    출고기간초과: '#f97316',
    부진재고: '#eab308',
    정상재고: '#22c55e',
};

function fmtAmt(amt: number): string {
    if (amt >= 100_000_000) return `${(amt / 100_000_000).toFixed(1)}억`;
    if (amt >= 10_000) return `${(amt / 10_000).toFixed(0)}만`;
    return amt.toFixed(0);
}

function fmtComma(n: number): string {
    return n.toLocaleString('ko-KR');
}

export default function AgingPage() {
    const [data, setData] = useState<AgingData | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [lastUpdated, setLastUpdated] = useState<Date>(new Date());

    // Filter states
    const [filterChannel, setFilterChannel] = useState('');
    const [filterCode, setFilterCode] = useState('');
    const [filterName, setFilterName] = useState('');
    const [filterAging, setFilterAging] = useState('');

    // Sort state
    type SortKey = keyof AgingRecord | 'agingCategory';
    const [sortKey, setSortKey] = useState<SortKey | null>(null);
    const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

    const handleSort = (key: SortKey) => {
        if (sortKey === key) {
            setSortDir(d => d === 'asc' ? 'desc' : 'asc');
        } else {
            setSortKey(key);
            setSortDir('asc');
        }
    };

    const loadData = useCallback(async () => {
        setIsLoading(true);
        try {
            const params = new URLSearchParams();
            if (filterChannel) params.set('channel', filterChannel);
            if (filterCode) params.set('code', filterCode);
            if (filterName) params.set('name', filterName);
            if (filterAging) params.set('aging', filterAging);

            const res = await fetch(`/api/aging?${params.toString()}`);
            const json = await res.json();
            if (json.success) {
                setData(json.data);
                setLastUpdated(new Date());
            }
        } catch (e) {
            console.error('Failed to load aging data:', e);
        } finally {
            setIsLoading(false);
        }
    }, [filterChannel, filterCode, filterName, filterAging]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const chartData = data
        ? (Object.entries(data.summary) as [AgingCategory, SummaryItem][])
            .filter(([, v]) => v.count > 0)
            .map(([cat, v]) => ({
                name: CATEGORY_CONFIG[cat].label,
                value: v.count,
                color: AGING_COLORS[cat],
            }))
        : [];

    // 정렬된 레코드
    const sortedRecords = useMemo(() => {
        if (!data) return [];
        if (!sortKey) return data.records;
        return [...data.records].sort((a, b) => {
            const av = a[sortKey as keyof AgingRecord];
            const bv = b[sortKey as keyof AgingRecord];
            let cmp = 0;
            if (typeof av === 'number' && typeof bv === 'number') {
                cmp = av - bv;
            } else {
                cmp = String(av ?? '').localeCompare(String(bv ?? ''), 'ko');
            }
            return sortDir === 'asc' ? cmp : -cmp;
        });
    }, [data, sortKey, sortDir]);

    // 정렬 헤더 렌더링 헬퍼
    const SortTh = ({ label, sKey, className = '' }: { label: string; sKey: SortKey; className?: string }) => (
        <th
            className={`px-4 py-3 font-medium text-gray-600 whitespace-nowrap cursor-pointer select-none hover:bg-gray-100 transition-colors ${className}`}
            onClick={() => handleSort(sKey)}
        >
            <span className="flex items-center gap-1">
                {label}
                {sortKey === sKey
                    ? (sortDir === 'asc' ? <ChevronUp className="h-3 w-3 text-blue-500" /> : <ChevronDown className="h-3 w-3 text-blue-500" />)
                    : <ChevronsUpDown className="h-3 w-3 text-gray-300" />}
            </span>
        </th>
    );

    const CATEGORIES: AgingCategory[] = ['유효기간초과', '출고기간초과', '부진재고', '정상재고'];

    return (
        <div className="flex min-h-screen flex-col bg-gray-50">
            <AgingHeader onRefresh={loadData} lastUpdated={lastUpdated} />

            <main className="flex-1 p-6">
                <div className="mx-auto max-w-7xl space-y-6">

                    {/* 기준일 배너 */}
                    {data && (
                        <div className="text-sm text-gray-500">
                            기준일: <span className="font-medium text-gray-700">{data.baseDate}</span>
                            <span className="ml-4 text-gray-400">전체 배치 {fmtComma(data.totalCount)}건 (제외 저장위치 및 가용재고 0건 제외)</span>
                        </div>
                    )}

                    {/* Summary Cards */}
                    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                        {CATEGORIES.map((cat) => {
                            const cfg = CATEGORY_CONFIG[cat];
                            const Icon = cfg.icon;
                            const stat = data?.summary[cat];
                            return (
                                <Card
                                    key={cat}
                                    className={`border-0 shadow-sm ring-1 ${cfg.ring} cursor-pointer transition-all hover:shadow-md ${filterAging === cat ? 'ring-2' : ''
                                        }`}
                                    onClick={() => setFilterAging(filterAging === cat ? '' : cat)}
                                >
                                    <CardContent className={`p-4 ${cfg.bg}`}>
                                        <div className="flex items-start justify-between mb-2">
                                            <p className="text-sm font-semibold text-gray-700">{cfg.label}</p>
                                            <div className="rounded-full p-1.5" style={{ backgroundColor: `${cfg.color}22` }}>
                                                <Icon className="h-4 w-4" style={{ color: cfg.color }} />
                                            </div>
                                        </div>
                                        <div className="flex items-end justify-between gap-2">
                                            <div>
                                                <p className="text-xs text-gray-400 mb-0.5">건수</p>
                                                <p className="text-2xl font-bold text-gray-900">
                                                    {isLoading ? '—' : fmtComma(stat?.count ?? 0)}
                                                    <span className="ml-0.5 text-xs font-normal text-gray-500">건</span>
                                                </p>
                                            </div>
                                            <div className="text-right">
                                                <p className="text-xs text-gray-400 mb-0.5">금액</p>
                                                <p className="text-2xl font-bold" style={{ color: cfg.color }}>
                                                    {isLoading ? '—' : fmtAmt(stat?.amount ?? 0)}
                                                    <span className="ml-0.5 text-xs font-normal text-gray-500">원</span>
                                                </p>
                                            </div>
                                        </div>
                                    </CardContent>
                                </Card>
                            );
                        })}
                    </div>

                    {/* Chart + Filters Row */}
                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                        {/* Donut Chart */}
                        <Card className="border-0 shadow-sm lg:col-span-1">
                            <CardHeader className="pb-2">
                                <CardTitle className="text-base font-semibold text-gray-900">Aging 분류 비율</CardTitle>
                            </CardHeader>
                            <CardContent>
                                {isLoading ? (
                                    <div className="flex h-48 items-center justify-center text-sm text-gray-400">로딩 중...</div>
                                ) : chartData.length === 0 ? (
                                    <div className="flex h-48 items-center justify-center text-sm text-gray-400">데이터 없음</div>
                                ) : (
                                    <ResponsiveContainer width="100%" height={220}>
                                        <PieChart>
                                            <Pie
                                                data={chartData}
                                                cx="50%"
                                                cy="50%"
                                                innerRadius={55}
                                                outerRadius={85}
                                                paddingAngle={2}
                                                dataKey="value"
                                            >
                                                {chartData.map((entry, index) => (
                                                    <Cell key={`cell-${index}`} fill={entry.color} />
                                                ))}
                                            </Pie>
                                            <Tooltip
                                                formatter={(value) => [`${fmtComma(Number(value ?? 0))}건`, '']}
                                            />
                                            <Legend
                                                iconType="circle"
                                                iconSize={8}
                                                formatter={(value) => <span className="text-xs text-gray-600">{value}</span>}
                                            />
                                        </PieChart>
                                    </ResponsiveContainer>
                                )}
                            </CardContent>
                        </Card>

                        {/* Filters */}
                        <Card className="border-0 shadow-sm lg:col-span-2">
                            <CardHeader className="pb-2">
                                <CardTitle className="text-base font-semibold text-gray-900">검색 / 필터</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                    {/* 유통 */}
                                    <div>
                                        <label className="mb-1 block text-xs font-medium text-gray-500">유통</label>
                                        <Select value={filterChannel || 'ALL'} onValueChange={(v) => setFilterChannel(v === 'ALL' ? '' : v)}>
                                            <SelectTrigger className="h-9 text-sm">
                                                <SelectValue placeholder="전체" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="ALL">전체</SelectItem>
                                                {data?.channels.map((ch) => (
                                                    <SelectItem key={ch} value={ch}>{ch}</SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>

                                    {/* Aging 분류 */}
                                    <div>
                                        <label className="mb-1 block text-xs font-medium text-gray-500">Aging 분류</label>
                                        <Select value={filterAging || 'ALL'} onValueChange={(v) => setFilterAging(v === 'ALL' ? '' : v)}>
                                            <SelectTrigger className="h-9 text-sm">
                                                <SelectValue placeholder="전체" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="ALL">전체</SelectItem>
                                                <SelectItem value="유효기간초과">유효기간 초과</SelectItem>
                                                <SelectItem value="출고기간초과">출고기간 초과</SelectItem>
                                                <SelectItem value="부진재고">부진 재고</SelectItem>
                                                <SelectItem value="정상재고">정상 재고</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>

                                    {/* 제품코드 */}
                                    <div>
                                        <label className="mb-1 block text-xs font-medium text-gray-500">제품코드</label>
                                        <div className="relative">
                                            <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
                                            <Input
                                                className="h-9 pl-8 text-sm"
                                                placeholder="코드 검색..."
                                                value={filterCode}
                                                onChange={(e) => setFilterCode(e.target.value)}
                                            />
                                        </div>
                                    </div>

                                    {/* 제품명 */}
                                    <div>
                                        <label className="mb-1 block text-xs font-medium text-gray-500">제품명</label>
                                        <div className="relative">
                                            <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
                                            <Input
                                                className="h-9 pl-8 text-sm"
                                                placeholder="제품명 검색..."
                                                value={filterName}
                                                onChange={(e) => setFilterName(e.target.value)}
                                            />
                                        </div>
                                    </div>
                                </div>

                                <div className="mt-3 text-right">
                                    <button
                                        className="text-xs text-blue-600 hover:text-blue-800 underline"
                                        onClick={() => {
                                            setFilterChannel('');
                                            setFilterCode('');
                                            setFilterName('');
                                            setFilterAging('');
                                        }}
                                    >
                                        필터 초기화
                                    </button>
                                </div>
                            </CardContent>
                        </Card>
                    </div>

                    {/* Detail Table */}
                    <Card className="border-0 shadow-sm">
                        <CardHeader className="pb-3">
                            <div className="flex items-center justify-between">
                                <CardTitle className="text-base font-semibold text-gray-900">
                                    배치별 재고 상세
                                </CardTitle>
                                <span className="text-sm text-gray-400">
                                    {isLoading ? '...' : `${fmtComma(data?.totalCount ?? 0)}건`}
                                </span>
                            </div>
                        </CardHeader>
                        <CardContent className="p-0">
                            <div className="overflow-x-auto">
                                <table className="w-full text-sm">
                                    <thead>
                                        <tr className="border-b bg-gray-50 text-left">
                                            <SortTh label="Aging 분류" sKey="agingCategory" />
                                            <SortTh label="유통" sKey="유통" />
                                            <SortTh label="제품코드" sKey="자재" />
                                            <th className="px-4 py-3 font-medium text-gray-600">제품명</th>
                                            <SortTh label="배치" sKey="배치" />
                                            <SortTh label="배치만료일" sKey="배치만료일" />
                                            <SortTh label="가용수량" sKey="가용" className="text-right" />
                                            <SortTh label="가용금액(원)" sKey="가용재고금액" className="text-right" />
                                            <SortTh label="잔여월" sKey="잔여월" className="text-right" />
                                            <th className="px-4 py-3 font-medium text-gray-600 whitespace-nowrap">비고</th>
                                            <SortTh label="저장위치" sKey="저장위치내역" />
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100">
                                        {isLoading ? (
                                            <tr>
                                                <td colSpan={12} className="py-12 text-center text-sm text-gray-400">
                                                    데이터 로딩 중...
                                                </td>
                                            </tr>
                                        ) : !data || sortedRecords.length === 0 ? (
                                            <tr>
                                                <td colSpan={12} className="py-12 text-center text-sm text-gray-400">
                                                    조건에 해당하는 재고가 없습니다.
                                                </td>
                                            </tr>
                                        ) : (
                                            sortedRecords.map((rec, i) => {
                                                const cfg = CATEGORY_CONFIG[rec.agingCategory];
                                                return (
                                                    <tr key={i} className="hover:bg-gray-50 transition-colors">
                                                        <td className="px-4 py-2.5 whitespace-nowrap">
                                                            <Badge
                                                                variant="outline"
                                                                className="text-xs font-medium"
                                                                style={{ borderColor: cfg.color, color: cfg.color, backgroundColor: `${cfg.color}12` }}
                                                            >
                                                                {cfg.label}
                                                            </Badge>
                                                        </td>
                                                        <td className="px-4 py-2.5 text-gray-500 whitespace-nowrap">{rec.유통 || '-'}</td>
                                                        <td className="px-4 py-2.5 font-mono text-gray-700 whitespace-nowrap">{rec.자재}</td>
                                                        {/* 제품명: 고정폭 안에서 글자 수에 따라 폰트 자동조정 */}
                                                        <td className="px-4 py-2.5 w-[160px] align-middle">
                                                            <span
                                                                style={{
                                                                    display: 'block',
                                                                    fontSize: rec.자재내역.length > 30 ? '10px' : rec.자재내역.length > 20 ? '11px' : '13px',
                                                                    lineHeight: '1.4',
                                                                    wordBreak: 'keep-all',
                                                                    whiteSpace: 'normal',
                                                                    color: '#1f2937',
                                                                }}
                                                            >
                                                                {rec.자재내역}
                                                            </span>
                                                        </td>
                                                        <td className="px-4 py-2.5 font-mono text-xs text-gray-600 whitespace-nowrap">{rec.배치}</td>
                                                        <td className="px-4 py-2.5 whitespace-nowrap text-xs">
                                                            <span
                                                                className={
                                                                    rec.agingCategory === '유효기간초과'
                                                                        ? 'text-red-600 font-medium'
                                                                        : rec.agingCategory === '출고기간초과'
                                                                            ? 'text-orange-600 font-medium'
                                                                            : 'text-gray-500'
                                                                }
                                                            >
                                                                {rec.배치만료일 || '-'}
                                                            </span>
                                                        </td>
                                                        <td className="px-4 py-2.5 text-right font-medium text-gray-800 whitespace-nowrap">
                                                            {fmtComma(rec.가용)}
                                                            <span className="ml-1 text-xs text-gray-400">{rec.기본단위}</span>
                                                        </td>
                                                        <td className="px-4 py-2.5 text-right text-gray-700 whitespace-nowrap text-xs">
                                                            {fmtComma(Math.round(rec.가용재고금액))}
                                                        </td>
                                                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
                                                            <span
                                                                className={
                                                                    rec.잔여월 < 6
                                                                        ? 'text-red-600 font-medium'
                                                                        : rec.잔여월 < 12
                                                                            ? 'text-orange-500'
                                                                            : 'text-gray-600'
                                                                }
                                                            >
                                                                {rec.잔여월 > 0 ? `${rec.잔여월}개월` : '만료'}
                                                            </span>
                                                        </td>
                                                        <td className="px-4 py-2.5 text-xs text-gray-400 whitespace-nowrap">
                                                            {rec.agingCategory === '부진재고' && (
                                                                <span>제조 {rec.제조경과월}개월경과 / 기준 {rec.사용기한개월}개월</span>
                                                            )}
                                                            {rec.agingCategory === '유효기간초과' && (
                                                                <span className="text-red-500">{rec.agingDays}일 초과</span>
                                                            )}
                                                            {rec.agingCategory === '출고기간초과' && (
                                                                <span className="text-orange-500">잔여 {rec.잔여월}개월</span>
                                                            )}
                                                        </td>
                                                        {/* 저장위치 - 마지막 컨럼 */}
                                                        <td className="px-4 py-2.5 text-gray-500 whitespace-nowrap text-xs">
                                                            {rec.저장위치내역 || rec.저장위치}
                                                        </td>
                                                    </tr>
                                                );
                                            })
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            </main>

            <footer className="border-t border-gray-200 bg-white px-6 py-4 text-center text-xs text-gray-400">
                © 2026 대웅제약 공급관리팀
            </footer>
        </div>
    );
}
