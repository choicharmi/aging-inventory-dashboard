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

import { DataPreviewTable } from '@/components/tiles/DataPreviewTable';
import {
  Upload,
  FileSpreadsheet,
  CheckCircle,
  AlertCircle,
  Loader2,
  X,
  ChevronDown,
  ChevronUp,
  Plus,
} from 'lucide-react';
import { cn } from '@/lib/utils';

type DataSource = 'DS-01' | 'DS-02' | 'DS-03' | 'DS-04' | 'DS-05' | 'DS-06' | 'DS-07';

interface DetectedCandidate {
  dataSource: DataSource | null;
  dataSourceName: string;
  confidence: 'high' | 'medium' | 'low';
  description: string;
}

interface PreviewData {
  fileName: string;
  fileSize: number;
  detected: DetectedCandidate;
  candidates: DetectedCandidate[];
  preview: {
    headers: string[];
    rows: unknown[][];
    totalRows: number;
    totalCols: number;
  };
  columnMapping: { excelColumn: string; dbColumn: string; matched: boolean }[];
}

type FileStatus = 'pending' | 'analyzing' | 'ready' | 'uploading' | 'success' | 'error';

interface FileItem {
  id: string;
  file: File;
  previewData: PreviewData | null;
  selectedDataSources: DataSource[];
  status: FileStatus;
  error?: string;
  uploadResults?: { dataSource: DataSource; rowCount: number }[];
  expanded: boolean;
}

interface UploadPreviewDialogProps {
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
  { id: 'DS-07', name: '오더현황조회', description: '당월 오더/판매 건별 데이터' },
];

export function UploadPreviewDialog({
  open,
  onOpenChange,
  onUploadComplete,
}: UploadPreviewDialogProps) {
  const [files, setFiles] = useState<FileItem[]>([]);
  const [isDragOver, setIsDragOver] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const resetState = useCallback(() => {
    setFiles([]);
    setIsDragOver(false);
    setIsUploading(false);
  }, []);

  const handleClose = useCallback(() => {
    if (!isUploading) {
      resetState();
      onOpenChange(false);
    }
  }, [isUploading, onOpenChange, resetState]);

  const generateId = () => Math.random().toString(36).substring(2, 9);

  const loadPreview = useCallback(async (fileItem: FileItem) => {
    setFiles((prev) =>
      prev.map((f) => (f.id === fileItem.id ? { ...f, status: 'analyzing' } : f))
    );

    try {
      const formData = new FormData();
      formData.append('file', fileItem.file);

      const response = await fetch('/api/upload/preview', {
        method: 'POST',
        body: formData,
      });

      const result = await response.json();

      setFiles((prev) =>
        prev.map((f) => {
          if (f.id !== fileItem.id) return f;
          if (result.success) {
            const primaryCandidate = result.candidates.find(
              (c: DetectedCandidate) => c.dataSource && c.confidence === 'high'
            ) || result.candidates.find((c: DetectedCandidate) => c.dataSource);
            
            return {
              ...f,
              previewData: result,
              selectedDataSources: primaryCandidate ? [primaryCandidate.dataSource as DataSource] : [],
              status: 'ready',
            };
          } else {
            return { ...f, status: 'error', error: '파일 분석 실패' };
          }
        })
      );
    } catch {
      setFiles((prev) =>
        prev.map((f) =>
          f.id === fileItem.id ? { ...f, status: 'error', error: '파일 분석 중 오류' } : f
        )
      );
    }
  }, []);

  const addFiles = useCallback(
    async (newFiles: FileList | File[]) => {
      const validFiles = Array.from(newFiles).filter(
        (f) => f.name.endsWith('.xlsx') || f.name.endsWith('.xls')
      );

      if (validFiles.length === 0) return;

      const newFileItems: FileItem[] = validFiles.map((file) => ({
        id: generateId(),
        file,
        previewData: null,
        selectedDataSources: [],
        status: 'pending' as FileStatus,
        expanded: false,
      }));

      setFiles((prev) => [...prev, ...newFileItems]);

      for (const fileItem of newFileItems) {
        await loadPreview(fileItem);
      }
    },
    [loadPreview]
  );

  const removeFile = useCallback((id: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== id));
  }, []);

  const toggleDataSource = useCallback((id: string, dataSource: DataSource) => {
    setFiles((prev) =>
      prev.map((f) => {
        if (f.id !== id) return f;
        const exists = f.selectedDataSources.includes(dataSource);
        return {
          ...f,
          selectedDataSources: exists
            ? f.selectedDataSources.filter((ds) => ds !== dataSource)
            : [...f.selectedDataSources, dataSource],
        };
      })
    );
  }, []);

  const toggleExpand = useCallback((id: string) => {
    setFiles((prev) =>
      prev.map((f) => (f.id === id ? { ...f, expanded: !f.expanded } : f))
    );
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragOver(false);
      addFiles(e.dataTransfer.files);
    },
    [addFiles]
  );

  const handleUploadAll = async () => {
    const readyFiles = files.filter(
      (f) => f.status === 'ready' && f.selectedDataSources.length > 0
    );
    if (readyFiles.length === 0) return;

    setIsUploading(true);

    for (const fileItem of readyFiles) {
      setFiles((prev) =>
        prev.map((f) => (f.id === fileItem.id ? { ...f, status: 'uploading' } : f))
      );

      const uploadResults: { dataSource: DataSource; rowCount: number }[] = [];
      let hasError = false;
      let errorMsg = '';

      for (const dataSource of fileItem.selectedDataSources) {
        try {
          const formData = new FormData();
          formData.append('file', fileItem.file);
          formData.append('dataSource', dataSource);

          const response = await fetch('/api/upload', {
            method: 'POST',
            body: formData,
          });

          const result = await response.json();

          if (result.success) {
            uploadResults.push({ dataSource, rowCount: result.rowCount });
          } else {
            hasError = true;
            errorMsg = result.error || `${dataSource} 업로드 실패`;
          }
        } catch {
          hasError = true;
          errorMsg = `${dataSource} 업로드 실패`;
        }
      }

      setFiles((prev) =>
        prev.map((f) => {
          if (f.id !== fileItem.id) return f;
          if (uploadResults.length > 0 && !hasError) {
            return { ...f, status: 'success', uploadResults };
          } else if (uploadResults.length > 0 && hasError) {
            return { ...f, status: 'success', uploadResults, error: errorMsg };
          } else {
            return { ...f, status: 'error', error: errorMsg || '업로드 실패' };
          }
        })
      );
    }

    setIsUploading(false);
    onUploadComplete?.();
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const readyCount = files.filter(
    (f) => f.status === 'ready' && f.selectedDataSources.length > 0
  ).length;
  const successCount = files.filter((f) => f.status === 'success').length;
  const totalRows = files
    .filter((f) => f.status === 'success')
    .reduce((sum, f) => {
      if (f.uploadResults) {
        return sum + f.uploadResults.reduce((s, r) => s + r.rowCount, 0);
      }
      return sum;
    }, 0);
  const allDone =
    files.length > 0 && files.every((f) => f.status === 'success' || f.status === 'error');
  const hasUnselected = files.some(
    (f) => f.status === 'ready' && f.selectedDataSources.length === 0
  );

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>파일 업로드</DialogTitle>
          <DialogDescription>
            여러 파일을 한 번에 업로드할 수 있습니다. 파일 타입이 자동으로 감지됩니다.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div
            className={cn(
              'flex flex-col items-center justify-center rounded-lg border-2 border-dashed p-6 transition-colors cursor-pointer',
              isDragOver
                ? 'border-blue-500 bg-blue-50'
                : 'border-gray-300 hover:border-gray-400'
            )}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragOver(true);
            }}
            onDragLeave={() => setIsDragOver(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="h-8 w-8 text-gray-400 mb-2" />
            <p className="text-sm text-gray-600 font-medium">
              파일을 드래그하거나 클릭하여 선택
            </p>
            <p className="text-xs text-gray-400 mt-1">
              .xlsx, .xls 파일 (여러 파일 선택 가능)
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) addFiles(e.target.files);
                e.target.value = '';
              }}
            />
          </div>

          {files.length > 0 && (
            <div className="space-y-2">
              {files.map((fileItem) => (
                <FileCard
                  key={fileItem.id}
                  fileItem={fileItem}
                  onRemove={() => removeFile(fileItem.id)}
                  onToggleDataSource={(ds) => toggleDataSource(fileItem.id, ds)}
                  onToggleExpand={() => toggleExpand(fileItem.id)}
                  formatFileSize={formatFileSize}
                  disabled={isUploading}
                />
              ))}

              {!allDone && (
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isUploading}
                >
                  <Plus className="h-4 w-4 mr-2" />
                  파일 추가
                </Button>
              )}
            </div>
          )}

          {allDone && successCount > 0 && (
            <div className="flex items-center gap-2 rounded-lg bg-green-50 p-3 text-green-700">
              <CheckCircle className="h-5 w-5" />
              <span className="text-sm font-medium">
                {successCount}개 파일, 총 {totalRows.toLocaleString()}건 업로드 완료
              </span>
            </div>
          )}

          {hasUnselected && (
            <div className="flex items-center gap-2 rounded-lg bg-amber-50 p-3 text-amber-700">
              <AlertCircle className="h-5 w-5" />
              <span className="text-sm">
                데이터 타입이 감지되지 않은 파일이 있습니다. 수동으로 선택해주세요.
              </span>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={handleClose} disabled={isUploading}>
            {allDone ? '완료' : '취소'}
          </Button>
          {!allDone && files.length > 0 && (
            <Button
              onClick={handleUploadAll}
              disabled={readyCount === 0 || isUploading || hasUnselected}
            >
              {isUploading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  업로드 중...
                </>
              ) : (
                <>
                  <Upload className="mr-2 h-4 w-4" />
                  전체 업로드 ({readyCount}개)
                </>
              )}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface FileCardProps {
  fileItem: FileItem;
  onRemove: () => void;
  onToggleDataSource: (ds: DataSource) => void;
  onToggleExpand: () => void;
  formatFileSize: (bytes: number) => string;
  disabled: boolean;
}

function FileCard({
  fileItem,
  onRemove,
  onToggleDataSource,
  onToggleExpand,
  formatFileSize,
  disabled,
}: FileCardProps) {
  const { file, previewData, selectedDataSources, status, error, uploadResults, expanded } =
    fileItem;

  const statusConfig: Record<
    FileStatus,
    { icon: React.ReactNode; color: string; bg: string }
  > = {
    pending: {
      icon: <Loader2 className="h-4 w-4 animate-spin" />,
      color: 'text-gray-500',
      bg: 'bg-gray-50',
    },
    analyzing: {
      icon: <Loader2 className="h-4 w-4 animate-spin" />,
      color: 'text-blue-600',
      bg: 'bg-blue-50',
    },
    ready: {
      icon: <FileSpreadsheet className="h-4 w-4" />,
      color: 'text-gray-700',
      bg: 'bg-white',
    },
    uploading: {
      icon: <Loader2 className="h-4 w-4 animate-spin" />,
      color: 'text-blue-600',
      bg: 'bg-blue-50',
    },
    success: {
      icon: <CheckCircle className="h-4 w-4" />,
      color: 'text-green-600',
      bg: 'bg-green-50',
    },
    error: {
      icon: <AlertCircle className="h-4 w-4" />,
      color: 'text-red-600',
      bg: 'bg-red-50',
    },
  };

  const config = statusConfig[status];
  const confidenceColors = {
    high: 'text-green-600',
    medium: 'text-amber-600',
    low: 'text-red-600',
  };

  return (
    <div className={cn('rounded-lg border p-3', config.bg)}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 flex-1 min-w-0">
          <div className={cn('mt-0.5', config.color)}>{config.icon}</div>
          <div className="flex-1 min-w-0">
            <p className="font-medium text-sm truncate">{file.name}</p>
            <div className="flex items-center gap-2 mt-1 text-xs text-gray-500">
              <span>{formatFileSize(file.size)}</span>
              {previewData && (
                <>
                  <span>•</span>
                  <span>
                    {previewData.preview.totalRows.toLocaleString()}행 x{' '}
                    {previewData.preview.totalCols}열
                  </span>
                </>
              )}
              {status === 'success' && uploadResults && uploadResults.length > 0 && (
                <>
                  <span>•</span>
                  <span className="text-green-600">
                    {uploadResults.map((r) => `${r.dataSource}: ${r.rowCount.toLocaleString()}건`).join(', ')}
                  </span>
                </>
              )}
              {status === 'error' && error && (
                <>
                  <span>•</span>
                  <span className="text-red-600">{error}</span>
                </>
              )}
            </div>

            {status === 'ready' && previewData && (
              <div className="mt-2 space-y-1">
                <div className="text-xs text-gray-500 font-medium">
                  업로드 타입 선택 ({selectedDataSources.length}개 선택됨)
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1">
                  {previewData.candidates.length > 0 && previewData.candidates.map((c) => (
                    <label
                      key={c.dataSource}
                      className={cn(
                        'flex items-center gap-1.5 text-xs cursor-pointer',
                        disabled && 'opacity-50 cursor-not-allowed'
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={selectedDataSources.includes(c.dataSource!)}
                        onChange={() => onToggleDataSource(c.dataSource!)}
                        disabled={disabled}
                        className="h-3.5 w-3.5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                      />
                      <span className={cn(
                        confidenceColors[c.confidence],
                        'font-medium'
                      )}>
                        {c.dataSource}
                      </span>
                      <span className="text-gray-600">{c.dataSourceName}</span>
                    </label>
                  ))}
                </div>
                {previewData.candidates.length === 0 && (
                  <div className="text-xs text-amber-600">
                    타입을 감지할 수 없습니다. 아래에서 수동 선택하세요.
                  </div>
                )}
                <details className="text-xs">
                  <summary className="text-gray-400 cursor-pointer hover:text-gray-600">
                    전체 목록 보기
                  </summary>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 mt-1 pl-2">
                    {DATA_SOURCES.filter(
                      (ds) => !previewData.candidates.some((c) => c.dataSource === ds.id)
                    ).map((ds) => (
                      <label
                        key={ds.id}
                        className={cn(
                          'flex items-center gap-1.5 text-xs cursor-pointer',
                          disabled && 'opacity-50 cursor-not-allowed'
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={selectedDataSources.includes(ds.id)}
                          onChange={() => onToggleDataSource(ds.id)}
                          disabled={disabled}
                          className="h-3.5 w-3.5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                        />
                        <span className="text-gray-500">{ds.id}</span>
                        <span className="text-gray-600">{ds.name}</span>
                      </label>
                    ))}
                  </div>
                </details>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1">
          {status === 'ready' && previewData && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 w-7 p-0"
              onClick={onToggleExpand}
            >
              {expanded ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </Button>
          )}
          {(status === 'ready' || status === 'error') && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 w-7 p-0"
              onClick={onRemove}
              disabled={disabled}
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>

      {expanded && previewData && (
        <div className="mt-3 pt-3 border-t">
          <p className="text-xs font-medium text-gray-600 mb-2">
            미리보기 (처음 5행)
          </p>
          <DataPreviewTable
            headers={previewData.preview.headers}
            rows={previewData.preview.rows}
            maxRows={5}
            maxCols={6}
          />
        </div>
      )}
    </div>
  );
}
