'use client';

import React, { useMemo, useState } from 'react';
import { MapPin, X } from 'lucide-react';
import { IndonesiaRegionPoint, projectIndonesiaCoord } from '@/utils/indonesiaGeo';

export interface RegionStat {
  region: IndonesiaRegionPoint;
  totalHits: number;
  uniqueIps: number;
  webHits: number;
  mobileHits: number;
}

interface IndonesiaMapProps {
  stats: RegionStat[];
  selectedRegionKey: string;
  onSelectRegion: (regionKey: string) => void;
}

/**
 * Poligon pesisir kepulauan Indonesia dalam koordinat geografis [lat, lon]
 * agar 100% selaras dengan proyeksi marker kota/provinsi (projectIndonesiaCoord).
 */
const INDONESIA_ISLAND_POLYGONS: { name: string; coords: [number, number][] }[] = [
  {
    name: 'Sumatera',
    coords: [
      [5.55, 95.32], [5.2, 96.9], [4.1, 98.2], [3.5, 98.8], [2.4, 99.8], [1.5, 101.4],
      [0.6, 102.6], [-0.4, 103.5], [-1.3, 104.3], [-2.2, 104.9], [-3.2, 105.8], [-4.5, 105.9],
      [-5.8, 105.8], [-5.9, 105.1], [-5.4, 104.6], [-4.3, 102.8], [-3.7, 102.2], [-2.1, 100.8],
      [-0.9, 100.3], [0.4, 99.1], [1.7, 98.7], [3.3, 97.1], [4.6, 95.6],
    ],
  },
  {
    name: 'Nias',
    coords: [[1.4, 97.2], [1.5, 97.8], [0.9, 97.9], [0.7, 97.4]],
  },
  {
    name: 'Bintan & Batam',
    coords: [[1.15, 103.9], [1.2, 104.6], [0.85, 104.6], [0.85, 104.0]],
  },
  {
    name: 'Bangka',
    coords: [[-1.5, 105.2], [-1.6, 106.2], [-2.6, 106.7], [-3.0, 106.3], [-2.4, 105.4]],
  },
  {
    name: 'Belitung',
    coords: [[-2.5, 107.6], [-2.6, 108.3], [-3.2, 108.2], [-3.1, 107.5]],
  },
  {
    name: 'Jawa',
    coords: [
      [-5.9, 105.9], [-6.0, 106.8], [-6.2, 107.8], [-6.6, 108.6], [-6.9, 110.4],
      [-6.5, 110.8], [-6.7, 111.6], [-7.1, 112.7], [-7.6, 113.2], [-7.7, 114.4],
      [-8.3, 114.4], [-8.6, 113.8], [-8.3, 112.6], [-8.2, 111.2], [-7.9, 110.1],
      [-7.7, 108.9], [-7.7, 107.8], [-7.3, 106.4], [-6.8, 105.3],
    ],
  },
  {
    name: 'Madura',
    coords: [[-6.9, 112.7], [-6.9, 114.1], [-7.2, 114.0], [-7.2, 112.8]],
  },
  {
    name: 'Bali',
    coords: [[-8.1, 114.4], [-8.2, 115.6], [-8.8, 115.4], [-8.6, 114.5]],
  },
  {
    name: 'Lombok',
    coords: [[-8.2, 116.0], [-8.3, 116.7], [-8.9, 116.5], [-8.8, 115.9]],
  },
  {
    name: 'Sumbawa',
    coords: [[-8.3, 116.8], [-8.4, 119.1], [-9.0, 119.0], [-9.0, 116.8]],
  },
  {
    name: 'Flores',
    coords: [[-8.3, 119.9], [-8.2, 123.0], [-8.7, 122.9], [-8.8, 119.9]],
  },
  {
    name: 'Sumba',
    coords: [[-9.3, 119.1], [-9.6, 120.7], [-10.3, 120.5], [-9.9, 119.0]],
  },
  {
    name: 'Timor',
    coords: [[-9.2, 124.2], [-8.4, 127.2], [-9.2, 126.9], [-10.3, 123.5]],
  },
  {
    name: 'Kalimantan',
    coords: [
      [1.8, 109.0], [1.4, 110.4], [1.8, 112.2], [3.1, 114.1], [4.5, 115.5], [6.8, 117.0],
      [5.5, 118.8], [4.2, 117.9], [2.2, 118.1], [1.0, 118.8], [-0.5, 117.5], [-1.5, 116.6],
      [-3.5, 116.1], [-4.0, 114.7], [-3.2, 113.5], [-3.4, 111.7], [-2.9, 110.1], [-1.0, 109.2],
      [0.4, 108.9],
    ],
  },
  {
    name: 'Sulawesi',
    coords: [
      [1.7, 125.1], [1.2, 124.3], [0.9, 122.8], [1.2, 121.0], [0.2, 119.8], [-1.2, 119.3],
      [-2.8, 118.8], [-3.5, 119.2], [-4.8, 119.5], [-5.6, 119.6], [-5.5, 120.4], [-4.5, 120.4],
      [-3.4, 120.3], [-2.7, 121.0], [-3.4, 121.6], [-4.6, 122.4], [-4.0, 122.8], [-2.6, 122.1],
      [-1.7, 122.8], [-0.9, 123.4], [-1.1, 121.7], [-0.3, 120.2], [0.4, 121.4], [0.5, 123.2],
      [0.9, 124.6],
    ],
  },
  {
    name: 'Halmahera',
    coords: [
      [2.1, 127.8], [1.6, 128.6], [0.8, 128.7], [0.2, 128.1], [-0.6, 128.2],
      [-0.7, 127.6], [0.3, 127.4], [1.3, 127.5],
    ],
  },
  {
    name: 'Buru',
    coords: [[-3.1, 126.1], [-3.1, 127.1], [-3.8, 127.0], [-3.7, 126.1]],
  },
  {
    name: 'Seram',
    coords: [[-2.8, 127.9], [-2.9, 130.8], [-3.7, 130.7], [-3.5, 128.0]],
  },
  {
    name: 'Papua',
    coords: [
      [-0.8, 131.2], [-0.6, 134.0], [-1.6, 134.2], [-2.6, 134.5], [-2.1, 136.4],
      [-1.6, 138.0], [-2.5, 140.9], [-8.9, 140.9], [-8.2, 138.0], [-6.6, 138.6],
      [-5.1, 137.4], [-4.4, 135.4], [-3.4, 133.4], [-2.7, 132.2], [-1.9, 131.1],
    ],
  },
];

function coordsToSvgPath(coords: [number, number][]): string {
  return (
    coords
      .map(([lat, lon], idx) => {
        const { x, y } = projectIndonesiaCoord(lat, lon);
        return `${idx === 0 ? 'M' : 'L'} ${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ') + ' Z'
  );
}

export default function IndonesiaMap({
  stats,
  selectedRegionKey,
  onSelectRegion,
}: IndonesiaMapProps) {
  const [hovered, setHovered] = useState<RegionStat | null>(null);

  const islandPaths = useMemo(
    () =>
      INDONESIA_ISLAND_POLYGONS.map((island) => ({
        name: island.name,
        d: coordsToSvgPath(island.coords),
      })),
    []
  );

  const maxHits = Math.max(1, ...stats.map((s) => s.totalHits));

  return (
    <div className="bg-white rounded-3xl border border-zinc-200/80 shadow-sm p-5 sm:p-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-base font-bold text-zinc-900 flex items-center gap-2">
            <MapPin size={18} className="text-emerald-600" />
            <span>Peta Sebaran Pengunjung Indonesia</span>
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Klik titik wilayah pada peta untuk menyaring tabel akses di bawah berdasarkan kota/provinsi.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {selectedRegionKey !== 'all' && (
            <button
              type="button"
              onClick={() => onSelectRegion('all')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold hover:bg-emerald-100 transition cursor-pointer"
            >
              <span>Filter Wilayah Aktif</span>
              <X size={13} />
            </button>
          )}
          <span className="text-[11px] font-medium text-zinc-500 bg-zinc-100 px-2.5 py-1 rounded-lg">
            {stats.length} Wilayah Terdeteksi
          </span>
        </div>
      </div>

      {/* Interactive SVG Map Container */}
      <div className="relative rounded-2xl bg-gradient-to-b from-[#eff6ff] via-[#f0f9ff] to-[#ecfeff] border border-sky-200/70 overflow-hidden">
        <svg
          viewBox="0 0 1000 380"
          className="w-full h-auto min-h-[240px] max-h-[360px] select-none"
          role="img"
          aria-label="Peta Sebaran Pengunjung di Indonesia"
        >
          {/* Garis Khatulistiwa (0°) & Grid Geografis */}
          <g stroke="#bae6fd" strokeWidth="0.7" strokeDasharray="4 4" opacity="0.75">
            <line x1="0" y1={projectIndonesiaCoord(0, 100).y} x2="1000" y2={projectIndonesiaCoord(0, 100).y} />
            <line x1="0" y1={projectIndonesiaCoord(-6, 100).y} x2="1000" y2={projectIndonesiaCoord(-6, 100).y} />
            <line x1={projectIndonesiaCoord(0, 105).x} y1="0" x2={projectIndonesiaCoord(0, 105).x} y2="380" />
            <line x1={projectIndonesiaCoord(0, 115).x} y1="0" x2={projectIndonesiaCoord(0, 115).x} y2="380" />
            <line x1={projectIndonesiaCoord(0, 125).x} y1="0" x2={projectIndonesiaCoord(0, 125).x} y2="380" />
            <line x1={projectIndonesiaCoord(0, 135).x} y1="0" x2={projectIndonesiaCoord(0, 135).x} y2="380" />
          </g>

          {/* Label Garis Khatulistiwa */}
          <text
            x="10"
            y={projectIndonesiaCoord(0, 100).y - 4}
            fill="#0284c7"
            fontSize="8.5"
            fontWeight="600"
            opacity="0.55"
          >
            0° Khatulistiwa
          </text>

          {/* Kepulauan Indonesia (Proyeksi Koordinat Nyata) */}
          <g fill="#d1fae5" stroke="#6ee7b7" strokeWidth="1.2" strokeLinejoin="round">
            {islandPaths.map((island) => (
              <path key={island.name} d={island.d} />
            ))}
          </g>

          {/* Region Markers */}
          {stats.map((item) => {
            const { x, y } = projectIndonesiaCoord(item.region.lat, item.region.lon);
            const isSelected = selectedRegionKey === item.region.key;
            const ratio = item.totalHits / maxHits;
            const radius = 5.5 + ratio * 9.5;

            return (
              <g
                key={item.region.key}
                transform={`translate(${x}, ${y})`}
                className="cursor-pointer"
                onMouseEnter={() => setHovered(item)}
                onMouseLeave={() => setHovered(null)}
                onClick={() =>
                  onSelectRegion(isSelected ? 'all' : item.region.key)
                }
              >
                <circle
                  r={radius + (isSelected ? 7 : 4)}
                  fill={isSelected ? 'rgba(4, 120, 87, 0.25)' : 'rgba(5, 150, 105, 0.16)'}
                />
                <circle
                  r={radius}
                  fill={isSelected ? '#065f46' : '#059669'}
                  stroke="#ffffff"
                  strokeWidth={isSelected ? 2.5 : 1.8}
                />
                {radius >= 8 && (
                  <text
                    textAnchor="middle"
                    dy="0.35em"
                    fill="#ffffff"
                    fontSize="8.5"
                    fontWeight="700"
                  >
                    {item.totalHits > 99 ? '99+' : item.totalHits}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        {/* Hover Floating Tooltip */}
        {hovered && (
          <div className="absolute bottom-3 left-3 bg-zinc-900/95 text-white px-3.5 py-2.5 rounded-xl shadow-lg border border-white/10 text-xs pointer-events-none">
            <p className="font-bold text-emerald-400">
              {hovered.region.label} ({hovered.region.province})
            </p>
            <div className="flex items-center gap-3 mt-1 text-[11px] text-zinc-200">
              <span>{hovered.totalHits} akses</span>
              <span>•</span>
              <span>{hovered.uniqueIps} IP unik</span>
              <span>•</span>
              <span>Web: {hovered.webHits} | App: {hovered.mobileHits}</span>
            </div>
          </div>
        )}

        {stats.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center bg-white/50 backdrop-blur-[1px]">
            <p className="text-xs font-medium text-zinc-600 bg-white/90 px-4 py-2 rounded-xl border border-zinc-200 shadow-xs">
              Belum ada koordinat kota/provinsi Indonesia terdeteksi pada periode ini.
            </p>
          </div>
        )}
      </div>

      {/* Region Quick Pills */}
      {stats.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {stats.slice(0, 10).map((s) => {
            const active = selectedRegionKey === s.region.key;
            return (
              <button
                key={s.region.key}
                type="button"
                onClick={() => onSelectRegion(active ? 'all' : s.region.key)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                  active
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-zinc-50 text-zinc-700 border-zinc-200 hover:bg-emerald-50 hover:border-emerald-200'
                }`}
              >
                <span>{s.region.province}</span>
                <span className={`px-1.5 py-0.2 rounded-md text-[10px] ${active ? 'bg-white/20 text-white' : 'bg-zinc-200/80 text-zinc-700'}`}>
                  {s.totalHits}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
