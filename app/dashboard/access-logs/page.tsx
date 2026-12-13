'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { createClient } from '@/utils/supabase/client';
import { format, startOfToday, endOfToday, startOfYesterday, endOfYesterday, startOfWeek, endOfWeek, startOfMonth, endOfMonth } from 'date-fns';
import { id as idLocale } from 'date-fns/locale';
import {
  Activity, ShieldBan, ChevronRight, User, Globe, Smartphone, Bot,
  ChevronLeft, ChevronsLeft, ChevronsRight, Search, RefreshCw, MapPin
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import IndonesiaMap, { RegionStat } from './IndonesiaMap';
import {
  INDONESIA_REGIONS,
  matchIndonesiaRegion,
  parseAccessDevice,
  ParsedDevice,
} from '@/utils/indonesiaGeo';

interface GroupedLog {
  ip: string;
  location: string;
  regionKey: string | null;
  regionLabel: string | null;
  count: number;
  webHits: number;
  mobileHits: number;
  botHits: number;
  primaryDevice: ParsedDevice;
  lastSeen: string;
  logs: any[];
}

export default function AccessLogsPage() {
  const [logs, setLogs] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [dateFilter, setDateFilter] = useState('today');
  const [activeTab, setActiveTab] = useState<'all' | 'app' | 'web' | 'bot'>('all');
  const [selectedRegionKey, setSelectedRegionKey] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const supabase = useMemo(() => createClient(), []);
  const router = useRouter();

  const fetchLogs = async () => {
    setIsLoading(true);
    let query = supabase
      .from('access_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(5000);

    if (dateFilter !== 'all') {
      let start: Date | undefined;
      let end: Date | undefined;
      if (dateFilter === 'today') {
        start = startOfToday();
        end = endOfToday();
      } else if (dateFilter === 'yesterday') {
        start = startOfYesterday();
        end = endOfYesterday();
      } else if (dateFilter === 'this_week') {
        start = startOfWeek(new Date(), { weekStartsOn: 1 });
        end = endOfWeek(new Date(), { weekStartsOn: 1 });
      } else if (dateFilter === 'this_month') {
        start = startOfMonth(new Date());
        end = endOfMonth(new Date());
      }
      if (start && end) {
        query = query
          .gte('created_at', start.toISOString())
          .lte('created_at', end.toISOString());
      }
    }

    const { data } = await query;
    if (data) {
      setLogs(data);
    }
    setIsLoading(false);
  };

  useEffect(() => {
    fetchLogs();
  }, [dateFilter]);

  useEffect(() => {
    setCurrentPage(1);
  }, [dateFilter, activeTab, selectedRegionKey, searchQuery, pageSize]);

  // Agregasi seluruh log per IP + identifikasi Web/Mobile/Bot + lokasi Indonesia
  const { allGrouped, regionStats, summaryStats } = useMemo(() => {
    const ipMap: Record<string, GroupedLog> = {};
    const regMap = new Map<string, { region: (typeof INDONESIA_REGIONS)[number]; hits: number; ips: Set<string>; webHits: number; mobileHits: number }>();

    let totalHits = 0;
    let totalWebHits = 0;
    let totalMobileHits = 0;

    for (const log of logs) {
      totalHits++;
      const parsed = parseAccessDevice(log.app_version, log.device_info);
      if (parsed.platform === 'web') totalWebHits++;
      else if (parsed.platform === 'mobile') totalMobileHits++;

      const ip = log.ip_address || 'Unknown';
      const loc = log.location || 'Unknown';
      const matchedRegion = matchIndonesiaRegion(loc);

      if (!ipMap[ip]) {
        ipMap[ip] = {
          ip,
          location: loc,
          regionKey: matchedRegion?.key || null,
          regionLabel: matchedRegion ? `${matchedRegion.label}, ${matchedRegion.province}` : null,
          count: 0,
          webHits: 0,
          mobileHits: 0,
          botHits: 0,
          primaryDevice: parsed,
          lastSeen: log.created_at,
          logs: [],
        };
      }

      const entry = ipMap[ip];
      entry.count += 1;
      entry.logs.push(log);
      if (parsed.platform === 'web') entry.webHits += 1;
      else if (parsed.platform === 'mobile') entry.mobileHits += 1;
      else entry.botHits += 1;

      if (loc && loc !== 'Unknown' && (!entry.location || entry.location === 'Unknown')) {
        entry.location = loc;
        if (matchedRegion) {
          entry.regionKey = matchedRegion.key;
          entry.regionLabel = `${matchedRegion.label}, ${matchedRegion.province}`;
        }
      }

      if (matchedRegion) {
        if (!regMap.has(matchedRegion.key)) {
          regMap.set(matchedRegion.key, {
            region: matchedRegion,
            hits: 0,
            ips: new Set(),
            webHits: 0,
            mobileHits: 0,
          });
        }
        const r = regMap.get(matchedRegion.key)!;
        r.hits += 1;
        r.ips.add(ip);
        if (parsed.platform === 'web') r.webHits += 1;
        else if (parsed.platform === 'mobile') r.mobileHits += 1;
      }
    }

    const groupedList = Object.values(ipMap).sort((a, b) => b.count - a.count);
    const regionsList: RegionStat[] = Array.from(regMap.values())
      .map((r) => ({
        region: r.region,
        totalHits: r.hits,
        uniqueIps: r.ips.size,
        webHits: r.webHits,
        mobileHits: r.mobileHits,
      }))
      .sort((a, b) => b.totalHits - a.totalHits);

    return {
      allGrouped: groupedList,
      regionStats: regionsList,
      summaryStats: {
        totalHits,
        uniqueIps: groupedList.length,
        totalWebHits,
        totalMobileHits,
      },
    };
  }, [logs]);

  // Filtering Tabular (Platform + Wilayah Peta + Pencarian Teks)
  const filteredArray = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allGrouped.filter((group) => {
      if (activeTab === 'web' && group.webHits === 0) return false;
      if (activeTab === 'app' && group.mobileHits === 0) return false;
      if (activeTab === 'bot' && group.botHits === 0) return false;

      if (selectedRegionKey !== 'all' && group.regionKey !== selectedRegionKey) {
        return false;
      }

      if (q) {
        const haystack = [
          group.ip,
          group.location,
          group.regionLabel || '',
          group.primaryDevice.platformLabel,
          group.primaryDevice.browserOrApp,
          group.primaryDevice.os,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [allGrouped, activeTab, selectedRegionKey, searchQuery]);

  // Kalkulasi Paginasi
  const totalItems = filteredArray.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalItems);
  const paginatedArray = filteredArray.slice(startIndex, endIndex);

  const renderPaginationBar = (position: 'top' | 'bottom') => (
    <div
      className={`px-4 py-3 bg-zinc-50/90 ${
        position === 'top' ? 'border-b border-zinc-200/80' : 'border-t border-zinc-200/80'
      } flex flex-col sm:flex-row items-center justify-between gap-3`}
    >
      <div className="flex items-center gap-3 text-xs font-medium text-zinc-600">
        <div className="flex items-center gap-2">
          <span>Tampilkan:</span>
          <select
            value={pageSize}
            onChange={(e) => setPageSize(Number(e.target.value))}
            className="bg-white border border-zinc-300 text-zinc-900 rounded-xl px-2.5 py-1 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
          >
            <option value={10}>10</option>
            <option value={20}>20</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
          </select>
          <span>baris</span>
        </div>
        <span className="text-zinc-300">|</span>
        <span>
          Menampilkan <strong className="text-zinc-900">{totalItems === 0 ? 0 : startIndex + 1}</strong> –{' '}
          <strong className="text-zinc-900">{endIndex}</strong> dari{' '}
          <strong className="text-zinc-900">{totalItems}</strong> IP
        </span>
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setCurrentPage(1)}
          disabled={safePage === 1}
          title="Halaman Pertama"
          className="p-1.5 rounded-xl bg-white border border-zinc-200 text-zinc-600 hover:bg-zinc-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          <ChevronsLeft size={15} />
        </button>
        <button
          type="button"
          onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
          disabled={safePage === 1}
          title="Halaman Sebelumnya"
          className="p-1.5 rounded-xl bg-white border border-zinc-200 text-zinc-600 hover:bg-zinc-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          <ChevronLeft size={15} />
        </button>

        <div className="px-3 py-1 text-xs font-bold bg-white border border-zinc-200 rounded-xl text-zinc-800">
          {safePage} / {totalPages}
        </div>

        <button
          type="button"
          onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
          disabled={safePage === totalPages}
          title="Halaman Selanjutnya"
          className="p-1.5 rounded-xl bg-white border border-zinc-200 text-zinc-600 hover:bg-zinc-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          <ChevronRight size={15} />
        </button>
        <button
          type="button"
          onClick={() => setCurrentPage(totalPages)}
          disabled={safePage === totalPages}
          title="Halaman Terakhir"
          className="p-1.5 rounded-xl bg-white border border-zinc-200 text-zinc-600 hover:bg-zinc-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          <ChevronsRight size={15} />
        </button>
      </div>
    </div>
  );

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      {/* Header Utama */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900 flex items-center gap-2.5">
            <Activity size={24} className="text-emerald-600" />
            <span>Log Akses &amp; Identifikasi Pengunjung</span>
          </h1>
          <p className="text-xs sm:text-sm text-zinc-500 mt-1">
            Pemantauan akses Web Browser, Aplikasi Mobile, serta sebaran wilayah pengunjung di Indonesia.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={fetchLogs}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-700 transition cursor-pointer"
          >
            <RefreshCw size={14} className={isLoading ? 'animate-spin text-emerald-600' : ''} />
            <span>Muat Ulang</span>
          </button>
          <Link
            href="/dashboard/blocked-ips"
            className="flex items-center gap-2 bg-zinc-900 text-white px-4 py-2 rounded-xl font-bold hover:opacity-90 transition-opacity text-xs sm:text-sm"
          >
            <ShieldBan size={15} />
            <span>Kelola Blokir IP</span>
          </Link>
        </div>
      </div>

      {/* Ringkasan Statistik */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl border border-zinc-200/80 p-4">
          <p className="text-[11px] font-semibold text-zinc-500 uppercase tracking-wider">Total Akses</p>
          <p className="text-2xl font-extrabold text-zinc-900 mt-1">{summaryStats.totalHits.toLocaleString('id-ID')}</p>
        </div>
        <div className="bg-white rounded-2xl border border-zinc-200/80 p-4">
          <p className="text-[11px] font-semibold text-zinc-500 uppercase tracking-wider">IP Unik</p>
          <p className="text-2xl font-extrabold text-zinc-900 mt-1">{summaryStats.uniqueIps.toLocaleString('id-ID')}</p>
        </div>
        <div className="bg-white rounded-2xl border border-emerald-200/80 p-4">
          <p className="text-[11px] font-semibold text-emerald-700 uppercase tracking-wider flex items-center gap-1.5">
            <Globe size={13} /> Pengunjung Web
          </p>
          <p className="text-2xl font-extrabold text-emerald-700 mt-1">{summaryStats.totalWebHits.toLocaleString('id-ID')}</p>
        </div>
        <div className="bg-white rounded-2xl border border-sky-200/80 p-4">
          <p className="text-[11px] font-semibold text-sky-700 uppercase tracking-wider flex items-center gap-1.5">
            <Smartphone size={13} /> Aplikasi Mobile
          </p>
          <p className="text-2xl font-extrabold text-sky-700 mt-1">{summaryStats.totalMobileHits.toLocaleString('id-ID')}</p>
        </div>
      </div>

      {/* Peta Sebaran Pengunjung Indonesia */}
      <IndonesiaMap
        stats={regionStats}
        selectedRegionKey={selectedRegionKey}
        onSelectRegion={(key) => setSelectedRegionKey(key)}
      />

      {/* Panel Filter Tabular + Paginasi Atas + Tabel */}
      <div className="bg-white rounded-3xl overflow-hidden border border-zinc-200/90 shadow-sm flex flex-col">
        {/* Filter Bar di Atas Tabel */}
        <div className="p-4 sm:p-5 border-b border-zinc-200/80 bg-white space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* Tab Platform */}
            <div className="flex flex-wrap bg-zinc-100 p-1 rounded-xl w-fit gap-1">
              <button
                type="button"
                onClick={() => setActiveTab('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  activeTab === 'all' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-500 hover:text-zinc-800'
                }`}
              >
                Semua ({allGrouped.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('web')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  activeTab === 'web' ? 'bg-white text-emerald-700 shadow-xs' : 'text-zinc-500 hover:text-zinc-800'
                }`}
              >
                <Globe size={13} /> Web Browser
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('app')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  activeTab === 'app' ? 'bg-white text-sky-700 shadow-xs' : 'text-zinc-500 hover:text-zinc-800'
                }`}
              >
                <Smartphone size={13} /> Aplikasi Mobile
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('bot')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  activeTab === 'bot' ? 'bg-white text-amber-700 shadow-xs' : 'text-zinc-500 hover:text-zinc-800'
                }`}
              >
                <Bot size={13} /> Bot
              </button>
            </div>

            {/* Search, Filter Wilayah, Filter Waktu */}
            <div className="flex flex-wrap items-center gap-2.5 flex-1 lg:justify-end">
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari IP, kota, browser, OS..."
                  className="w-full bg-zinc-50 border border-zinc-200 rounded-xl pl-8 pr-3 py-2 text-xs text-zinc-900 outline-none focus:bg-white focus:border-emerald-500 transition"
                />
              </div>

              <select
                value={selectedRegionKey}
                onChange={(e) => setSelectedRegionKey(e.target.value)}
                className="bg-zinc-50 border border-zinc-200 text-zinc-800 px-3 py-2 rounded-xl text-xs font-semibold outline-none focus:border-emerald-500 cursor-pointer"
              >
                <option value="all">Semua Wilayah</option>
                {regionStats.map((r) => (
                  <option key={r.region.key} value={r.region.key}>
                    {r.region.province} ({r.totalHits})
                  </option>
                ))}
              </select>

              <select
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="bg-zinc-50 border border-zinc-200 text-zinc-800 px-3 py-2 rounded-xl text-xs font-semibold outline-none focus:border-emerald-500 cursor-pointer"
              >
                <option value="today">Hari Ini</option>
                <option value="yesterday">Kemarin</option>
                <option value="this_week">Pekan Ini</option>
                <option value="this_month">Bulan Ini</option>
                <option value="all">Semua Waktu</option>
              </select>
            </div>
          </div>
        </div>

        {/* Paginasi Atas (Di atas Tabel) */}
        {!isLoading && renderPaginationBar('top')}

        {/* Tabel Data */}
        <div className="overflow-x-auto flex-1">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-zinc-50/70 border-b border-zinc-200 text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                <th className="py-3.5 px-4">Pengunjung (IP)</th>
                <th className="py-3.5 px-4">Platform &amp; Perangkat</th>
                <th className="py-3.5 px-4">Lokasi</th>
                <th className="py-3.5 px-4 text-center">Total Akses</th>
                <th className="py-3.5 px-4">Terakhir Aktif</th>
                <th className="py-3.5 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 text-xs">
              {filteredArray.length === 0 && !isLoading ? (
                <tr>
                  <td colSpan={6} className="p-10 text-center text-zinc-500">
                    Tidak ada data akses yang sesuai dengan filter.
                  </td>
                </tr>
              ) : isLoading ? (
                <tr>
                  <td colSpan={6} className="p-10 text-center text-zinc-500">
                    Memuat data akses pengunjung...
                  </td>
                </tr>
              ) : (
                paginatedArray.map((group) => (
                  <tr
                    key={group.ip}
                    onClick={() => router.push(`/dashboard/access-logs/${group.ip}`)}
                    className="hover:bg-zinc-50/90 transition-colors cursor-pointer group"
                  >
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <div className="bg-zinc-100 p-2 rounded-lg text-zinc-500 group-hover:bg-emerald-50 group-hover:text-emerald-700 transition-colors">
                          <User size={15} />
                        </div>
                        <span className="font-mono font-semibold text-zinc-900 text-xs sm:text-sm">
                          {group.ip}
                        </span>
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {group.webHits > 0 && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                              <Globe size={10} /> Web ({group.webHits}x)
                            </span>
                          )}
                          {group.mobileHits > 0 && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 border border-sky-200 text-[10px] font-bold">
                              <Smartphone size={10} /> Mobile ({group.mobileHits}x)
                            </span>
                          )}
                          {group.botHits > 0 && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                              <Bot size={10} /> Bot ({group.botHits}x)
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-zinc-500">
                          {group.primaryDevice.browserOrApp} • {group.primaryDevice.os}
                        </span>
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1.5 text-zinc-700">
                        <MapPin size={13} className={group.regionKey ? 'text-emerald-600 shrink-0' : 'text-zinc-300 shrink-0'} />
                        <span>{group.regionLabel || group.location || 'Unknown'}</span>
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-center">
                      <span className="inline-block bg-emerald-50 text-emerald-800 border border-emerald-200/70 px-2.5 py-0.5 rounded-full font-bold">
                        {group.count}x
                      </span>
                    </td>

                    <td className="py-3.5 px-4 text-zinc-500 whitespace-nowrap">
                      {group.lastSeen
                        ? format(new Date(group.lastSeen), 'dd MMM yyyy, HH:mm', { locale: idLocale })
                        : '-'}
                    </td>

                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1 text-zinc-500 group-hover:text-emerald-700 font-semibold transition-colors">
                        <span>Detail</span>
                        <ChevronRight size={15} />
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Paginasi Bawah */}
        {!isLoading && totalItems > 0 && renderPaginationBar('bottom')}
      </div>
    </div>
  );
}
