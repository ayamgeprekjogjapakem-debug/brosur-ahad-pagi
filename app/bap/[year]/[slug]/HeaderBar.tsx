'use client';

import React from 'react';
import Image from 'next/image';
import { ArrowLeft } from 'lucide-react';
import { useRouter } from 'next/navigation';
import HeaderUserDropdown from '@/app/components/HeaderUserDropdown';

export default function HeaderBar() {
  const router = useRouter();
  return (
    <div className="h-16 border-b border-slate-100 flex items-center justify-between px-4 bg-white sticky top-0 z-10 w-full shrink-0">
      <div className="flex items-center gap-4">
        {/* Logo Button to toggle collection sidebar */}
        <button 
          onClick={() => window.dispatchEvent(new Event('toggle-collection-sidebar'))}
          className="w-10 h-10 border border-slate-200 rounded-xl flex items-center justify-center bg-white hover:bg-slate-50 transition overflow-hidden p-1.5 cursor-pointer"
          title="Buka Daftar Brosur"
          aria-label="Buka Daftar Brosur"
        >
          <Image
            src="/images/logo_pustaka.png"
            alt="Logo Pustaka MTA"
            width={28}
            height={28}
            className="object-contain"
          />
        </button>

        {/* Kembali Button */}
        <button 
          onClick={() => router.back()} 
          className="flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-slate-800 transition"
        >
          <ArrowLeft size={16} /> Kembali
        </button>
      </div>
      
      {/* Profile Pill */}
      <div>
        <HeaderUserDropdown />
      </div>
    </div>
  );
}
