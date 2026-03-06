"use client"

import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ScatterChart, Scatter, ZAxis } from 'recharts';
import { ArrowUpRight, ArrowDownRight, AlertTriangle, Package, DollarSign } from 'lucide-react';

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

interface DashboardProps {
    data: ProductData[];
}

export default function NewProductDashboard({ data }: DashboardProps) {
    // Sorting logic for charts
    const riskData = [...data]
        .sort((a, b) => b.disposalRiskAmount - a.disposalRiskAmount)
        .slice(0, 10);

    const achievementData = [...data]
        .sort((a, b) => b.achievementRate - a.achievementRate);

    // Summary Metrics
    const totalProducts = data.length;
    const totalRiskAmount = data.reduce((sum, item) => sum + item.disposalRiskAmount, 0);
    const highRiskCount = data.filter(item => item.disposalRiskAmount > 0).length;
    const slowMovers = data.filter(item => item.turnoverDays > 365).length;

    const formatCurrency = (value: number) => {
        return new Intl.NumberFormat('ko-KR', { style: 'currency', currency: 'KRW', maximumFractionDigits: 0 }).format(value);
    };

    const formatNumber = (value: number) => {
        return new Intl.NumberFormat('ko-KR').format(value);
    }

    return (
        <div className="p-6 space-y-6 bg-gray-50 min-h-screen">
            <h1 className="text-3xl font-bold mb-6 text-gray-800">New Product Launch Analysis (2025)</h1>

            {/* Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Total Products</CardTitle>
                        <Package className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">{totalProducts}</div>
                        <p className="text-xs text-muted-foreground">Launched in 2025</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Total Disposal Risk</CardTitle>
                        <AlertTriangle className="h-4 w-4 text-red-500" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-red-600">{formatCurrency(totalRiskAmount)}</div>
                        <p className="text-xs text-muted-foreground">{highRiskCount} products with risk</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Slow Movers ({'>' + '1yr'})</CardTitle>
                        <ArrowDownRight className="h-4 w-4 text-orange-500" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold text-orange-600">{slowMovers}</div>
                        <p className="text-xs text-muted-foreground">Turnover {'>'} 365 days</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                        <CardTitle className="text-sm font-medium">Avg Achievement</CardTitle>
                        <ArrowUpRight className="h-4 w-4 text-green-500" />
                    </CardHeader>
                    <CardContent>
                        <div className="text-2xl font-bold">
                            {(data.reduce((sum, item) => sum + item.achievementRate, 0) / (totalProducts || 1)).toFixed(1)}%
                        </div>
                        <p className="text-xs text-muted-foreground">Sales vs Forecast</p>
                    </CardContent>
                </Card>
            </div>

            {/* Charts Row 1 */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <Card className="col-span-1">
                    <CardHeader>
                        <CardTitle>Top 10 Disposal Risk (Amount)</CardTitle>
                    </CardHeader>
                    <CardContent className="h-[400px]">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart
                                layout="vertical"
                                data={riskData}
                                margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
                            >
                                <CartesianGrid strokeDasharray="3 3" />
                                <XAxis type="number" tickFormatter={(val) => `${(val / 1000000).toFixed(0)}M`} />
                                <YAxis dataKey="productName" type="category" width={150} tick={{ fontSize: 12 }} />
                                <Tooltip formatter={(val) => formatCurrency(Number(val ?? 0))} />
                                <Legend />
                                <Bar dataKey="disposalRiskAmount" name="Risk Amount (KRW)" fill="#ef4444" radius={[0, 4, 4, 0]} />
                            </BarChart>
                        </ResponsiveContainer>
                    </CardContent>
                </Card>

                <Card className="col-span-1">
                    <CardHeader>
                        <CardTitle>Sales Achievement Rate (%)</CardTitle>
                    </CardHeader>
                    <CardContent className="h-[400px]">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart
                                data={achievementData}
                                margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
                            >
                                <CartesianGrid strokeDasharray="3 3" />
                                <XAxis dataKey="productName" tick={false} />
                                <YAxis />
                                <Tooltip />
                                <Legend />
                                <Bar dataKey="achievementRate" name="Achievement %" fill="#3b82f6" />
                            </BarChart>
                        </ResponsiveContainer>
                    </CardContent>
                </Card>
            </div>

            {/* Data Table */}
            <Card>
                <CardHeader>
                    <CardTitle>Detailed Analysis</CardTitle>
                </CardHeader>
                <CardContent>
                    <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-gray-200 text-sm">
                            <thead>
                                <tr>
                                    <th className="px-4 py-2 text-left bg-gray-100 font-medium text-gray-700">Product Name</th>
                                    <th className="px-4 py-2 text-right bg-gray-100 font-medium text-gray-700">Launch</th>
                                    <th className="px-4 py-2 text-right bg-gray-100 font-medium text-gray-700">Achv %</th>
                                    <th className="px-4 py-2 text-right bg-gray-100 font-medium text-gray-700">Recent Sales (Mo)</th>
                                    <th className="px-4 py-2 text-right bg-gray-100 font-medium text-gray-700">Inv Qty</th>
                                    <th className="px-4 py-2 text-right bg-gray-100 font-medium text-gray-700">Turnover (Days)</th>
                                    <th className="px-4 py-2 text-right bg-gray-100 font-medium text-gray-700">Risk Amt (KRW)</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-200">
                                {data.map((item, idx) => (
                                    <tr key={idx} className="hover:bg-gray-50">
                                        <td className="px-4 py-2 font-medium" title={item.productCode}>{item.productName}</td>
                                        <td className="px-4 py-2 text-right">{item.launchDate}</td>
                                        <td className={`px-4 py-2 text-right ${item.achievementRate < 50 ? 'text-red-500 font-bold' : ''}`}>
                                            {item.achievementRate.toFixed(1)}%
                                        </td>
                                        <td className="px-4 py-2 text-right">{formatNumber(item.recentSales)}</td>
                                        <td className="px-4 py-2 text-right">{formatNumber(item.currentInv)}</td>
                                        <td className={`px-4 py-2 text-right ${item.turnoverDays > 365 ? 'text-orange-500 font-bold' : ''}`}>
                                            {item.turnoverDays >= 9999 ? '> 9999' : item.turnoverDays.toFixed(1)}
                                        </td>
                                        <td className="px-4 py-2 text-right text-red-600 font-bold">{formatCurrency(item.disposalRiskAmount)}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
