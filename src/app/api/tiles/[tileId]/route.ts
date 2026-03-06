import { NextRequest, NextResponse } from 'next/server';
import {
  getTile001Data,
  getTile002Data,
  getTile003Data,
  getTile004Data,
  getTile005Data,
  getTile006Data,
  getTile007Data,
  getTile008Data,
  getTile009Data,
  getTile010Data,
} from '@/lib/queries';

type Params = Promise<{ tileId: string }>;

export async function GET(
  request: NextRequest,
  { params }: { params: Params }
) {
  try {
    const { tileId } = await params;

    let data;
    switch (tileId) {
      case 'TILE-001':
        data = getTile001Data();
        break;
      case 'TILE-002':
        data = getTile002Data();
        break;
      case 'TILE-003':
        data = getTile003Data();
        break;
      case 'TILE-004':
        data = getTile004Data();
        break;
      case 'TILE-005':
        data = getTile005Data();
        break;
      case 'TILE-006':
        const productCode = request.nextUrl.searchParams.get('productCode') || undefined;
        data = getTile006Data(productCode);
        break;
      case 'TILE-007':
        data = getTile007Data();
        break;
      case 'TILE-008':
        data = getTile008Data();
        break;
      case 'TILE-009':
        data = getTile009Data();
        break;
      case 'TILE-010':
        data = getTile010Data();
        break;
      default:
        return NextResponse.json(
          { success: false, error: `Unknown tile: ${tileId}` },
          { status: 404 }
        );
    }

    return NextResponse.json({
      success: true,
      data,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Error fetching tile data:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}
