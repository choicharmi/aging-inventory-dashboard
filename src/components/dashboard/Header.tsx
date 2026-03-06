'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { format } from 'date-fns';
import { ko } from 'date-fns/locale';
import { RefreshCw, Upload, PackageSearch } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface HeaderProps {
  onUploadClick?: () => void;
  onRefresh?: () => void;
  lastUpdated?: Date;
}

export function Header({ onUploadClick, onRefresh, lastUpdated }: HeaderProps) {
  const [today, setToday] = useState<string>('');
  const [updateTime, setUpdateTime] = useState<string>('');

  useEffect(() => {
    setToday(format(new Date(), 'yyyy.MM.dd (EEE)', { locale: ko }));
  }, []);

  useEffect(() => {
    if (lastUpdated) {
      setUpdateTime(format(lastUpdated, 'HH:mm'));
    }
  }, [lastUpdated]);

  return (
    <header className="bg-white border-b border-gray-200">
      <div className="max-w-7xl mx-auto px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-baseline gap-4">
            <h1 className="text-xl font-semibold text-gray-900">
              판매-재고 대시보드
            </h1>
            <span className="text-sm text-gray-400">
              {today || '-'}
              {updateTime && <span className="ml-3">Updated {updateTime}</span>}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/aging">
              <Button
                variant="outline"
                size="sm"
                className="text-gray-600 border-gray-300 gap-1.5 hover:bg-gray-50"
              >
                <PackageSearch className="h-4 w-4" />
                Aging 관리
              </Button>
            </Link>
            <Button
              variant="ghost"
              size="sm"
              onClick={onRefresh}
              className="text-gray-500 hover:text-gray-700"
            >
              <RefreshCw className="h-4 w-4" />
            </Button>
            <Button
              size="sm"
              onClick={onUploadClick}
              className="bg-gray-900 hover:bg-gray-800"
            >
              <Upload className="mr-2 h-4 w-4" />
              업로드
            </Button>
          </div>
        </div>
      </div>
    </header>
  );
}
