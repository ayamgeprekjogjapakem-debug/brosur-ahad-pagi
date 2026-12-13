'use client';

import React, { useEffect, useState } from 'react';

interface LiveClockTextProps {
  tz: string;
  splitSeconds?: boolean;
}

/** Menampilkan waktu aktual per zona waktu tanpa memicu re-render komponen induk setiap detik. */
export default function LiveClockText({ tz, splitSeconds = false }: LiveClockTextProps) {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  if (!now) {
    return splitSeconds ? (
      <div className="flex items-baseline font-mono tracking-tight">
        <span className="text-xl sm:text-2xl font-bold text-slate-900">--:--</span>
        <span className="text-[11px] font-semibold text-slate-400 ml-0.5">:--</span>
      </div>
    ) : (
      <span>--:--:--</span>
    );
  }

  let formatted = '--:--:--';
  try {
    formatted = new Intl.DateTimeFormat('id-ID', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
      .format(now)
      .replace(/\./g, ':');
  } catch {
    formatted = '--:--:--';
  }

  if (!splitSeconds) {
    return <span>{formatted}</span>;
  }

  const [h = '--', m = '--', s = '--'] = formatted.split(':');
  return (
    <div className="flex items-baseline font-mono tracking-tight">
      <span className="text-xl sm:text-2xl font-bold text-slate-900">
        {h}:{m}
      </span>
      <span className="text-[11px] font-semibold text-slate-400 ml-0.5">:{s}</span>
    </div>
  );
}
