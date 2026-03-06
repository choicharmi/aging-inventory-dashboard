'use client';

import { useState, useRef, useCallback } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Upload, FileSpreadsheet, CheckCircle, XCircle, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

type DataSource = 'DS-01' | 'DS-02' | 'DS-03' | 'DS-04' | 'DS-05' | 'DS-06';

interface UploadItem {
  dataSource: DataSource;
  name: string;
  description: string;
  file: File | null;
  status: 'pending' | 'uploading' | 'success' | 'error';
  rowCount?: number;
  error?: string;
}

interface UploadDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUploadComplete?: () => void;
}

const DATA_SOURCES: { id: DataSource; name: string; description: string }[] = [
  { id: 'DS-01', name: '품절현황조회', description: '재고 및 출하 현황 데이터' },
  { id: 'DS-02', name: '청구실적현황', description: '월별 판매 실적 데이터' },
  { id: 'DS-03', name: '배치별창고재고', description: '배치/창고별 재고 및 유효기간' },
  { id: 'DS-04', name: 'SF (판매예측)', description: '당월 판매 예측 데이터' },
  { id: 'DS-05', name: 'A품목군 마스터', description: '매출 상위 20% 품목 리스트' },
  { id: 'DS-06', name: '유통예외품목 마스터', description: '유효기간 예외 적용 품목' },
];

export function UploadDialog({ open, onOpenChange, onUploadComplete }: UploadDialogProps) {
  const [items, setItems] = useState<UploadItem[]>(
    DATA_SOURCES.map((ds) => ({
      dataSource: ds.id,
      name: ds.name,
      description: ds.description,
      file: null,
      status: 'pending',
    }))
  );
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRefs = useRef<{ [key: string]: HTMLInputElement | null }>({});

  const handleFileSelect = useCallback((dataSource: DataSource, file: File | null) => {
    setItems((prev) =>
      prev.map((item) =>
        item.dataSource === dataSource
          ? { ...item, file, status: 'pending', rowCount: undefined, error: undefined }
          : item
      )
    );
  }, []);

  const handleDrop = useCallback(
    (dataSource: DataSource, e: React.DragEvent) => {
      e.preventDefault();
      const file = e.dataTransfer.files[0];
      if (file && (file.name.endsWith('.xlsx') || file.name.endsWith('.xls'))) {
        handleFileSelect(dataSource, file);
      }
    },
    [handleFileSelect]
  );

  const handleUpload = async () => {
    const filesToUpload = items.filter((item) => item.file);
    if (filesToUpload.length === 0) return;

    setIsUploading(true);

    for (const item of filesToUpload) {
      if (!item.file) continue;

      setItems((prev) =>
        prev.map((i) =>
          i.dataSource === item.dataSource ? { ...i, status: 'uploading' } : i
        )
      );

      try {
        const formData = new FormData();
        formData.append('file', item.file);
        formData.append('dataSource', item.dataSource);

        const response = await fetch('/api/upload', {
          method: 'POST',
          body: formData,
        });

        const result = await response.json();

        if (result.success) {
          setItems((prev) =>
            prev.map((i) =>
              i.dataSource === item.dataSource
                ? { ...i, status: 'success', rowCount: result.rowCount }
                : i
            )
          );
        } else {
          setItems((prev) =>
            prev.map((i) =>
              i.dataSource === item.dataSource
                ? { ...i, status: 'error', error: result.error }
                : i
            )
          );
        }
      } catch (error) {
        setItems((prev) =>
          prev.map((i) =>
            i.dataSource === item.dataSource
              ? { ...i, status: 'error', error: '업로드 중 오류가 발생했습니다.' }
              : i
          )
        );
      }
    }

    setIsUploading(false);

    // 업로드 성공 시 콜백 호출
    const hasSuccess = items.some((item) => item.status === 'success');
    if (hasSuccess && onUploadComplete) {
      onUploadComplete();
    }
  };

  const handleClose = () => {
    if (!isUploading) {
      setItems(
        DATA_SOURCES.map((ds) => ({
          dataSource: ds.id,
          name: ds.name,
          description: ds.description,
          file: null,
          status: 'pending',
        }))
      );
      onOpenChange(false);
    }
  };

  const hasFiles = items.some((item) => item.file);
  const allComplete = items.every(
    (item) => !item.file || item.status === 'success' || item.status === 'error'
  );

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>데이터 업로드</DialogTitle>
          <DialogDescription>
            엑셀 파일을 선택하여 데이터를 업로드하세요. 각 데이터 소스별로 파일을 선택할 수 있습니다.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 py-4">
          {items.map((item) => (
            <Card
              key={item.dataSource}
              className={cn(
                'relative transition-colors',
                item.file && 'border-blue-300 bg-blue-50',
                item.status === 'success' && 'border-green-300 bg-green-50',
                item.status === 'error' && 'border-red-300 bg-red-50'
              )}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => handleDrop(item.dataSource, e)}
            >
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div
                      className={cn(
                        'flex h-10 w-10 items-center justify-center rounded-lg',
                        item.status === 'success'
                          ? 'bg-green-100 text-green-600'
                          : item.status === 'error'
                            ? 'bg-red-100 text-red-600'
                            : 'bg-gray-100 text-gray-600'
                      )}
                    >
                      {item.status === 'uploading' ? (
                        <Loader2 className="h-5 w-5 animate-spin" />
                      ) : item.status === 'success' ? (
                        <CheckCircle className="h-5 w-5" />
                      ) : item.status === 'error' ? (
                        <XCircle className="h-5 w-5" />
                      ) : (
                        <FileSpreadsheet className="h-5 w-5" />
                      )}
                    </div>
                    <div>
                      <div className="font-medium">
                        {item.dataSource}: {item.name}
                      </div>
                      <div className="text-sm text-gray-500">
                        {item.file ? (
                          <>
                            {item.file.name}
                            {item.status === 'success' && item.rowCount !== undefined && (
                              <span className="ml-2 text-green-600">
                                ({item.rowCount.toLocaleString()}건 처리)
                              </span>
                            )}
                            {item.status === 'error' && item.error && (
                              <span className="ml-2 text-red-600">{item.error}</span>
                            )}
                          </>
                        ) : (
                          item.description
                        )}
                      </div>
                    </div>
                  </div>
                  <div>
                    <input
                      type="file"
                      accept=".xlsx,.xls"
                      className="hidden"
                      ref={(el) => {
                        fileInputRefs.current[item.dataSource] = el;
                      }}
                      onChange={(e) => handleFileSelect(item.dataSource, e.target.files?.[0] || null)}
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => fileInputRefs.current[item.dataSource]?.click()}
                      disabled={isUploading}
                    >
                      <Upload className="mr-2 h-4 w-4" />
                      파일 선택
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={handleClose} disabled={isUploading}>
            {allComplete && hasFiles ? '완료' : '취소'}
          </Button>
          {!allComplete && (
            <Button onClick={handleUpload} disabled={!hasFiles || isUploading}>
              {isUploading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  업로드 중...
                </>
              ) : (
                <>
                  <Upload className="mr-2 h-4 w-4" />
                  업로드 시작
                </>
              )}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
