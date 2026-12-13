'use client';

import React from 'react';
import { BarChart3, ChevronRight, PieChart as PieChartIcon } from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';

interface HadistDashboardChartsProps {
  barData: any[];
  pieData: { name: string; value: number; color: string }[];
  hadistCount: number;
  filterRawiItem: string;
  onChangeFilterRawi: (val: string) => void;
}

export default function HadistDashboardCharts({
  barData,
  pieData,
  hadistCount,
  filterRawiItem,
  onChangeFilterRawi,
}: HadistDashboardChartsProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Left: Distribution Bar Chart (Col-span 2) */}
      <div className="lg:col-span-2 bg-white p-6 rounded-2xl border border-slate-200/70 shadow-sm flex flex-col justify-between">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-emerald-600" />
              <h3 className="font-bold text-slate-900 text-sm">Distribusi Hadist per Kitab</h3>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Jumlah koleksi per kutubus sittah dan kitab mu&apos;tabaroh
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={filterRawiItem}
              onChange={(e) => onChangeFilterRawi(e.target.value)}
              className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-600 font-medium focus:outline-none focus:ring-1 focus:ring-emerald-500"
            >
              <option value="all">Semua Koleksi</option>
              <option value="Muslim">Shahih Muslim</option>
              <option value="Bukhari">Shahih Bukhari</option>
              <option value="Tirmidzi">Sunan At-Tirmidzi</option>
            </select>
          </div>
        </div>

        <div className="pt-4 h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={barData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis
                dataKey="name"
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 10, fill: '#64748b', fontWeight: 500, fontFamily: 'Plus Jakarta Sans' }}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fontSize: 10, fill: '#94a3b8', fontFamily: 'Plus Jakarta Sans' }}
              />
              <Tooltip
                cursor={{ fill: '#f8fafc' }}
                contentStyle={{
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: '#0f172a',
                  color: '#fff',
                  fontSize: '11px',
                  fontWeight: 'bold',
                }}
              />
              <Bar dataKey="total" radius={[8, 8, 8, 8]} barSize={28}>
                {barData.map((_: any, index: number) => {
                  const colors = ['#059669', '#0d9488', '#0284c7', '#6366f1', '#8b5cf6', '#ec4899', '#f59e0b'];
                  return <Cell key={`cell-${index}`} fill={colors[index % colors.length]} />;
                })}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span>
            Total Data Kitab: <b className="text-slate-700">{hadistCount} Hadist</b>
          </span>
          <a
            href="/dashboard/hadist/rijal"
            className="text-emerald-600 font-semibold hover:underline inline-flex items-center gap-1"
          >
            Lihat Rincian Sanad <ChevronRight className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* Right: Source Composition Doughnut Chart */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/70 shadow-sm flex flex-col justify-between">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <PieChartIcon className="w-4 h-4 text-emerald-600" />
            <h3 className="font-bold text-slate-900 text-sm">Komposisi Sumber</h3>
          </div>
          <span className="text-[11px] font-semibold text-slate-400 bg-slate-100 px-2 py-0.5 rounded">
            All-Time
          </span>
        </div>

        <div className="pt-4 h-56 relative flex items-center justify-center">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={pieData}
                innerRadius="72%"
                outerRadius="90%"
                paddingAngle={2}
                dataKey="value"
                stroke="none"
              >
                {pieData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: '#0f172a',
                  color: '#fff',
                  fontSize: '12px',
                }}
              />
            </PieChart>
          </ResponsiveContainer>
        </div>

        <div className="space-y-2 mt-4 pt-3 border-t border-slate-100 text-xs">
          {pieData.map((entry, index) => (
            <div key={index} className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: entry.color }} />
                <span className="text-slate-600">{entry.name}</span>
              </div>
              <span className="font-bold text-slate-800">{entry.value}%</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
