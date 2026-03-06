
import React from 'react';
import fs from 'fs';
import path from 'path';
import NewProductDashboard from '@/components/NewProductDashboard';

// Define the shape of our row based on CSV headers
/*
Product Code,Product Name,Launch Date,Cumulative SF,Cumulative Sales,
Achievement Rate (%),Recent 3Mo Avg Sales,Current Inventory,Turnover Days,
Disposal Risk Qty,Disposal Risk Amount
*/
interface ProductData {
    productCode: string;
    productName: string;
    launchDate: string;
    cumulativeSF: number;
    cumulativeSales: number;
    achievementRate: number;
    recentSales: number;
    currentInv: number;
    turnoverDays: number;
    disposalRiskQty: number;
    disposalRiskAmount: number;
}

function parseCSVLine(line: string): string[] {
    // Basic CSV parser that handles quoted fields containing commas
    const result = [];
    let current = '';
    let inQuote = false;

    for (let i = 0; i < line.length; i++) {
        const char = line[i];
        if (char === '"') {
            inQuote = !inQuote;
        } else if (char === ',' && !inQuote) {
            result.push(current);
            current = '';
        } else {
            current += char;
        }
    }
    result.push(current);
    return result.map(val => val.trim().replace(/^"|"$/g, '').replace(/""/g, '"'));
}

export default async function NewProductPage() {
    const csvPath = path.join(process.cwd(), '../../../5. DCM', 'new_product_analysis.csv'); // Relative from src/app/new-product
    // Wait, process.cwd() in Next.js usually points to project root.
    // The project is at C:\Users\User\Desktop\5. DCM
    // The CSV is at C:\Users\User\Desktop\5. DCM\new_product_analysis.csv
    // So simple 'new_product_analysis.csv' might work if CWD is correct. 
    // Let's safe bet absolute path or relative to project root.

    const absolutePath = "C:\\Users\\User\\Desktop\\5. DCM\\new_product_analysis.csv";

    let products: ProductData[] = [];

    try {
        const fileContent = fs.readFileSync(absolutePath, 'utf8');
        const lines = fileContent.split(/\r?\n/);

        // Skip header (i=1)
        for (let i = 1; i < lines.length; i++) {
            const line = lines[i];
            if (!line.trim()) continue;

            const cols = parseCSVLine(line);
            if (cols.length < 11) continue;

            products.push({
                productCode: cols[0],
                productName: cols[1],
                launchDate: cols[2],
                cumulativeSF: parseFloat(cols[3]) || 0,
                cumulativeSales: parseFloat(cols[4]) || 0,
                achievementRate: parseFloat(cols[5]) || 0,
                recentSales: parseFloat(cols[6]) || 0,
                currentInv: parseFloat(cols[7]) || 0,
                turnoverDays: parseFloat(cols[8]) || 0,
                disposalRiskQty: parseFloat(cols[9]) || 0,
                disposalRiskAmount: parseFloat(cols[10]) || 0,
            });
        }
    } catch (e) {
        console.error("Failed to read CSV:", e);
        return <div className="p-10 text-red-500">Failed to load analysis data: {String(e)}</div>;
    }

    return <NewProductDashboard data={products} />;
}
