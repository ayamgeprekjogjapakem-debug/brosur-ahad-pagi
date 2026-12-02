/**
 * Helper untuk membuat & mencocokkan slug URL tema (kelompok_hadist) dan link brosur publik.
 */
export function slugifyTema(name: string | null | undefined): string {
  return (name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function buildBrosurPublicHref(brosur?: {
  tahun?: number | string | null;
  slug?: string | null;
  judul?: string | null;
} | null): string {
  if (!brosur || !brosur.tahun) return '/bap';
  const raw = (brosur.slug || brosur.judul || '').toString().trim();
  const cleanSlug = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!cleanSlug) return `/bap/${brosur.tahun}`;
  return `/bap/${brosur.tahun}/${cleanSlug}`;
}

export const TEMA_BADGE_STYLES: Record<
  string,
  { bg: string; text: string; border: string; accent: string }
> = {
  purple: {
    bg: 'bg-purple-50',
    text: 'text-purple-700',
    border: 'border-purple-200/80',
    accent: 'from-purple-50/80 via-fuchsia-50/30 to-slate-50',
  },
  blue: {
    bg: 'bg-sky-50',
    text: 'text-sky-700',
    border: 'border-sky-200/80',
    accent: 'from-sky-50/80 via-blue-50/30 to-slate-50',
  },
  emerald: {
    bg: 'bg-emerald-50',
    text: 'text-emerald-700',
    border: 'border-emerald-200/80',
    accent: 'from-emerald-50/80 via-teal-50/30 to-slate-50',
  },
  amber: {
    bg: 'bg-amber-50',
    text: 'text-amber-700',
    border: 'border-amber-200/80',
    accent: 'from-amber-50/80 via-orange-50/30 to-slate-50',
  },
  teal: {
    bg: 'bg-teal-50',
    text: 'text-teal-700',
    border: 'border-teal-200/80',
    accent: 'from-teal-50/80 via-emerald-50/30 to-slate-50',
  },
  indigo: {
    bg: 'bg-indigo-50',
    text: 'text-indigo-700',
    border: 'border-indigo-200/80',
    accent: 'from-indigo-50/80 via-slate-50/30 to-slate-50',
  },
  rose: {
    bg: 'bg-rose-50',
    text: 'text-rose-700',
    border: 'border-rose-200/80',
    accent: 'from-rose-50/80 via-pink-50/30 to-slate-50',
  },
};

export function getTemaStyle(color?: string | null) {
  return TEMA_BADGE_STYLES[(color || '').toLowerCase()] || TEMA_BADGE_STYLES.emerald;
}
