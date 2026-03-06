import { NextRequest, NextResponse } from 'next/server';
import { previewExcelFile } from '@/lib/excel-parser';
import { detectDataSource, detectAllCandidates, getColumnMapping, detectHeaderRowIndex } from '@/lib/file-detector';

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;

    if (!file) {
      return NextResponse.json(
        { success: false, error: 'No file provided' },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    
    const detection = detectDataSource(file.name);
    const headerRowIndex = detection.dataSource
      ? detectHeaderRowIndex(buffer, detection.dataSource, 10)
      : 0;
    
    const preview = previewExcelFile(buffer, headerRowIndex, 10);
    
    const candidates = detectAllCandidates(file.name, preview.headers);
    
    const columnMapping = detection.dataSource
      ? getColumnMapping(detection.dataSource, preview.headers)
      : preview.headers.map(h => ({ excelColumn: h, dbColumn: '-', matched: false }));

    return NextResponse.json({
      success: true,
      fileName: file.name,
      fileSize: file.size,
      detected: candidates.length > 0 ? candidates[0] : detection,
      candidates,
      preview: {
        headers: preview.headers,
        rows: preview.rows,
        totalRows: preview.totalRows,
        totalCols: preview.totalCols,
      },
      columnMapping,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Error previewing file:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}
