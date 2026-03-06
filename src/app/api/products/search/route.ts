import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';

export async function GET(request: NextRequest) {
  try {
    const query = request.nextUrl.searchParams.get('q') || '';
    const showAll = request.nextUrl.searchParams.get('all') === 'true';
    const limit = parseInt(request.nextUrl.searchParams.get('limit') || '20');
    const page = parseInt(request.nextUrl.searchParams.get('page') || '1');
    const offset = (page - 1) * limit;

    if (!showAll && query.length < 2) {
      return NextResponse.json({
        success: true,
        data: [],
        total: 0,
        page: 1,
        totalPages: 0,
        timestamp: new Date().toISOString(),
      });
    }

    const searchCondition = query.length >= 2 
      ? 'AND (p.product_code LIKE ? OR p.product_name LIKE ?)' 
      : '';
    const searchTerm = `%${query}%`;

    const countStmt = db.prepare(`
      SELECT COUNT(DISTINCT p.product_code) as total
      FROM products p
      JOIN inventory_status i ON p.product_code = i.product_code
      WHERE p.is_excluded = 0
      ${searchCondition}
    `);

    const countResult = query.length >= 2 
      ? countStmt.get(searchTerm, searchTerm) as { total: number }
      : countStmt.get() as { total: number };
    const total = countResult?.total || 0;
    const totalPages = Math.ceil(total / limit);

    const stmt = db.prepare(`
      SELECT DISTINCT
        p.product_code as productCode,
        p.product_name as productName,
        p.is_a_grade as isAGrade,
        i.inventory_days as inventoryDays,
        i.orderable_qty as orderableQty,
        i.avg_shipment_3m as avgShipment3m,
        i.current_month_shipment as currentMonthShipment
      FROM products p
      JOIN inventory_status i ON p.product_code = i.product_code
      WHERE p.is_excluded = 0
      ${searchCondition}
      ORDER BY p.product_name
      LIMIT ? OFFSET ?
    `);

    const items = query.length >= 2
      ? stmt.all(searchTerm, searchTerm, limit, offset)
      : stmt.all(limit, offset);

    return NextResponse.json({
      success: true,
      data: items,
      total,
      page,
      totalPages,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Error searching products:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}
