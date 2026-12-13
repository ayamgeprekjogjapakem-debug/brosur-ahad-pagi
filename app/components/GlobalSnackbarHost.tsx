'use client';

import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { GLOBAL_SNACKBAR_EVENT, SnackbarPayload, SnackbarVariant } from '@/utils/snackbar';

interface ActiveSnackbar extends SnackbarPayload {
  id: string;
  variant: SnackbarVariant;
  durationMs: number;
}

const VARIANT_STYLES: Record<
  SnackbarVariant,
  { container: string; iconWrap: string; title: string; message: string; Icon: React.ComponentType<{ size?: number; className?: string }> }
> = {
  success: {
    container: 'bg-white/95 border-emerald-200 shadow-lg shadow-emerald-950/5',
    iconWrap: 'bg-emerald-50 text-emerald-600 border-emerald-200/70',
    title: 'text-slate-900',
    message: 'text-slate-600',
    Icon: CheckCircle2,
  },
  info: {
    container: 'bg-white/95 border-sky-200 shadow-lg shadow-sky-950/5',
    iconWrap: 'bg-sky-50 text-sky-600 border-sky-200/70',
    title: 'text-slate-900',
    message: 'text-slate-600',
    Icon: Info,
  },
  warning: {
    container: 'bg-white/95 border-amber-200 shadow-lg shadow-amber-950/5',
    iconWrap: 'bg-amber-50 text-amber-600 border-amber-200/70',
    title: 'text-slate-900',
    message: 'text-slate-600',
    Icon: AlertTriangle,
  },
  error: {
    container: 'bg-white/95 border-rose-200 shadow-lg shadow-rose-950/5',
    iconWrap: 'bg-rose-50 text-rose-600 border-rose-200/70',
    title: 'text-slate-900',
    message: 'text-slate-600',
    Icon: XCircle,
  },
};

export default function GlobalSnackbarHost() {
  const [items, setItems] = useState<ActiveSnackbar[]>([]);

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<SnackbarPayload>).detail;
      if (!detail?.title) return;
      const item: ActiveSnackbar = {
        id: detail.id || `sb_${Date.now()}`,
        title: detail.title,
        message: detail.message,
        variant: detail.variant || 'success',
        durationMs: detail.durationMs ?? 4200,
      };

      setItems((prev) => [item, ...prev].slice(0, 4));

      setTimeout(() => {
        setItems((prev) => prev.filter((x) => x.id !== item.id));
      }, item.durationMs);
    };

    window.addEventListener(GLOBAL_SNACKBAR_EVENT, handler);
    return () => window.removeEventListener(GLOBAL_SNACKBAR_EVENT, handler);
  }, []);

  if (items.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed top-4 right-4 sm:top-5 sm:right-5 z-[120] flex flex-col gap-2.5 w-[calc(100vw-2rem)] max-w-sm pointer-events-none"
    >
      {items.map((item) => {
        const style = VARIANT_STYLES[item.variant];
        const Icon = style.Icon;
        return (
          <div
            key={item.id}
            role="status"
            className={`pointer-events-auto backdrop-blur-md border rounded-2xl p-3.5 flex items-start gap-3 transition-all animate-in fade-in slide-in-from-top-2 duration-200 ${style.container}`}
          >
            <div
              className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${style.iconWrap}`}
            >
              <Icon size={16} />
            </div>
            <div className="min-w-0 flex-1">
              <p className={`text-xs font-bold leading-snug ${style.title}`}>{item.title}</p>
              {item.message && (
                <p className={`text-[11px] mt-0.5 leading-relaxed whitespace-pre-line ${style.message}`}>
                  {item.message}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setItems((prev) => prev.filter((x) => x.id !== item.id))}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer shrink-0"
              aria-label="Tutup notifikasi"
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
