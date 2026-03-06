'use client';

import Link from 'next/link';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { format } from 'date-fns';
import { ko } from 'date-fns/locale';
import { Button } from '@/components/ui/button';

interface AgingHeaderProps {
    onRefresh?: () => void;
    lastUpdated?: Date;
}

export function AgingHeader({ onRefresh, lastUpdated }: AgingHeaderProps) {
    const today = format(new Date(), 'yyyy.MM.dd (EEE)', { locale: ko });
    const updateTime = lastUpdated ? format(lastUpdated, 'HH:mm') : '';

    return (
        <header className="bg-white border-b border-gray-200">
            <div className="max-w-7xl mx-auto px-6 py-4">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <Link href="/">
                            <Button variant="ghost" size="sm" className="text-gray-500 hover:text-gray-700 gap-1">
                                <ArrowLeft className="h-4 w-4" />
                                PSI 대시보드
                            </Button>
                        </Link>
                        <div className="w-px h-5 bg-gray-200" />
                        <div className="flex items-baseline gap-3">
                            <h1 className="text-xl font-semibold text-gray-900">재고 Aging 관리</h1>
                            <span className="text-sm text-gray-400">
                                {today}
                                {updateTime && <span className="ml-3">Updated {updateTime}</span>}
                            </span>
                        </div>
                    </div>
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={onRefresh}
                        className="text-gray-500 hover:text-gray-700"
                    >
                        <RefreshCw className="h-4 w-4" />
                    </Button>
                </div>
            </div>
        </header>
    );
}
