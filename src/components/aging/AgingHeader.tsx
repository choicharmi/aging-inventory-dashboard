'use client';

import { RefreshCw } from 'lucide-react';

interface AgingHeaderProps {
    onRefresh?: () => void;
    lastUpdated?: string;
    totalRows?: number;
    baseDate?: string;
}

export function AgingHeader({ onRefresh, lastUpdated, totalRows, baseDate }: AgingHeaderProps) {
    return (
        <header style={{
            background: 'linear-gradient(135deg,#1a1d27,#20243a)',
            borderBottom: '1px solid #2d3154',
            padding: '0 28px',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            height: 60, position: 'sticky', top: 0, zIndex: 200,
            boxShadow: '0 4px 20px rgba(0,0,0,.5)',
            fontFamily: "'Inter', sans-serif",
        }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <a
                    href="/psi.html"
                    style={{
                        background: '#20243a', border: '1px solid #2d3154', color: '#9fa8da',
                        padding: '6px 14px', borderRadius: 8, fontSize: 13, cursor: 'pointer',
                        textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 6,
                        transition: 'all .2s',
                    }}
                    onMouseEnter={e => { (e.currentTarget as HTMLAnchorElement).style.color = '#e8eaf6'; (e.currentTarget as HTMLAnchorElement).style.borderColor = '#7986cb'; }}
                    onMouseLeave={e => { (e.currentTarget as HTMLAnchorElement).style.color = '#9fa8da'; (e.currentTarget as HTMLAnchorElement).style.borderColor = '#2d3154'; }}
                >
                    <svg width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                        <path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
                        <polyline points="9 22 9 12 15 12 15 22" />
                    </svg>
                    <span className="aging-psi-label">PSI 시뮬레이션</span>
                </a>

                <div style={{ width: 1, height: 22, background: '#2d3154' }} />

                <span style={{
                    fontSize: 17, fontWeight: 700,
                    background: 'linear-gradient(135deg,#7986cb,#64b5f6)',
                    WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent',
                }}>SCM S&amp;OP</span>

                <div style={{ width: 1, height: 22, background: '#2d3154' }} />

                <span style={{ fontSize: 14, color: '#9fa8da', fontWeight: 500 }}>재고 Aging 관리</span>
                <span style={{
                    background: 'linear-gradient(135deg,#3949ab,#1e3a8a)', fontSize: 11,
                    padding: '3px 10px', borderRadius: 20, color: '#93c5fd', fontWeight: 700, letterSpacing: '.5px',
                }}>AGING</span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span className="aging-header-info">
                    {baseDate && <>기준일: {baseDate} &nbsp;|&nbsp;</>}
                    {totalRows != null && <>운영배치 {totalRows.toLocaleString('ko-KR')}개</>}
                    {lastUpdated && <> &nbsp;|&nbsp; Updated {lastUpdated}</>}
                </span>
                <button
                    onClick={onRefresh}
                    style={{
                        background: '#20243a', border: '1px solid #2d3154', color: '#9fa8da',
                        width: 34, height: 34, borderRadius: 8, cursor: 'pointer',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        transition: 'all .2s',
                    }}
                    onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.background = '#252943'; }}
                    onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.background = '#20243a'; }}
                    title="새로고침"
                >
                    <RefreshCw size={14} />
                </button>
            </div>
        </header>
    );
}
