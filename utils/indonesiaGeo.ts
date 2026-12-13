/**
 * Helper identifikasi platform/browser (Web vs Mobile vs Bot) dan pemetaan koordinat wilayah Indonesia.
 */

export interface ParsedDevice {
  platform: 'web' | 'mobile' | 'bot';
  platformLabel: string;
  browserOrApp: string;
  os: string;
}

export function parseAccessDevice(appVersion?: string | null, deviceInfo?: string | null): ParsedDevice {
  const ver = (appVersion || '').trim();
  const ua = (deviceInfo || '').trim();
  const uaLower = ua.toLowerCase();

  // Deteksi Bot / Crawler
  if (/bot|crawler|spider|slurp|curl|wget|python-requests|postman/i.test(uaLower)) {
    return {
      platform: 'bot',
      platformLabel: 'Bot / Script',
      browserOrApp: ua.slice(0, 32) || 'Automated Client',
      os: 'Server / CLI',
    };
  }

  // Deteksi Web Browser (app_version === 'Web', prefix 'Web:', atau User-Agent browser)
  const isWeb =
    ver.toLowerCase() === 'web' ||
    uaLower.startsWith('web:') ||
    (!ver && /mozilla|chrome|safari|firefox|edg|opera/i.test(uaLower));

  if (isWeb) {
    let browser = 'Browser';
    if (uaLower.includes('edg/')) browser = 'Microsoft Edge';
    else if (uaLower.includes('opr/') || uaLower.includes('opera')) browser = 'Opera';
    else if (uaLower.includes('chrome/') && !uaLower.includes('edg/')) browser = 'Google Chrome';
    else if (uaLower.includes('firefox/')) browser = 'Mozilla Firefox';
    else if (uaLower.includes('safari/') && !uaLower.includes('chrome/')) browser = 'Safari';

    let os = 'Desktop / Lainnya';
    if (uaLower.includes('iphone') || uaLower.includes('ipad')) os = 'iOS';
    else if (uaLower.includes('android')) os = 'Android Web';
    else if (uaLower.includes('mac os x') || uaLower.includes('macintosh')) os = 'macOS';
    else if (uaLower.includes('windows')) os = 'Windows';
    else if (uaLower.includes('linux')) os = 'Linux';

    return {
      platform: 'web',
      platformLabel: 'Pengunjung Web',
      browserOrApp: browser,
      os,
    };
  }

  // Aplikasi Mobile (Flutter Android / iOS)
  let os = 'Android';
  if (/iphone|ipad|ios/i.test(uaLower)) os = 'iOS';
  else if (/android/i.test(uaLower)) os = 'Android';

  return {
    platform: 'mobile',
    platformLabel: 'Aplikasi Mobile',
    browserOrApp: ver ? `Pustaka v${ver}` : 'Pustaka App',
    os: ua ? `${os} (${ua.slice(0, 28)}${ua.length > 28 ? '...' : ''})` : os,
  };
}

export interface IndonesiaRegionPoint {
  key: string;
  label: string;
  province: string;
  lat: number;
  lon: number;
  aliases: string[];
}

export const INDONESIA_REGIONS: IndonesiaRegionPoint[] = [
  { key: 'aceh', label: 'Banda Aceh', province: 'Aceh', lat: 5.55, lon: 95.32, aliases: ['aceh', 'banda aceh'] },
  { key: 'sumut', label: 'Medan', province: 'Sumatera Utara', lat: 3.59, lon: 98.67, aliases: ['medan', 'north sumatra', 'sumatera utara', 'deli serdang'] },
  { key: 'sumbar', label: 'Padang', province: 'Sumatera Barat', lat: -0.95, lon: 100.35, aliases: ['padang', 'west sumatra', 'sumatera barat', 'bukittinggi'] },
  { key: 'riau', label: 'Pekanbaru', province: 'Riau', lat: 0.51, lon: 101.45, aliases: ['pekanbaru', 'riau', 'dumai', 'batam', 'kepulauan riau'] },
  { key: 'jambi', label: 'Jambi', province: 'Jambi', lat: -1.61, lon: 103.61, aliases: ['jambi'] },
  { key: 'sumsel', label: 'Palembang', province: 'Sumatera Selatan', lat: -2.99, lon: 104.76, aliases: ['palembang', 'south sumatra', 'sumatera selatan'] },
  { key: 'lampung', label: 'Bandar Lampung', province: 'Lampung', lat: -5.45, lon: 105.27, aliases: ['lampung', 'bandar lampung'] },
  { key: 'banten', label: 'Tangerang / Serang', province: 'Banten', lat: -6.17, lon: 106.4, aliases: ['banten', 'tangerang', 'serang', 'cilegon'] },
  { key: 'jakarta', label: 'DKI Jakarta', province: 'DKI Jakarta', lat: -6.2, lon: 106.85, aliases: ['jakarta', 'dki jakarta'] },
  { key: 'jabar', label: 'Bandung / Bogor / Bekasi', province: 'Jawa Barat', lat: -6.91, lon: 107.61, aliases: ['bandung', 'west java', 'jawa barat', 'bogor', 'bekasi', 'depok', 'cirebon', 'tasikmalaya'] },
  { key: 'jateng', label: 'Solo / Semarang', province: 'Jawa Tengah', lat: -7.57, lon: 110.82, aliases: ['surakarta', 'solo', 'semarang', 'central java', 'jawa tengah', 'karanganyar', 'sukoharjo', 'klaten', 'boyolali', 'sragen', 'wonogiri', 'magelang', 'temanggung', 'wonosobo', 'purwokerto', 'pekalongan', 'tegal', 'salatiga', 'kudus', 'pati', 'jepara', 'purbalingga', 'cilacap', 'kebumen', 'purworejo', 'kendal', 'demak', 'batang', 'brebes', 'pemalang', 'blora', 'rembang', 'banjarnegara'] },
  { key: 'diy', label: 'Yogyakarta', province: 'DI Yogyakarta', lat: -7.8, lon: 110.36, aliases: ['yogyakarta', 'jogja', 'sleman', 'bantul', 'special region of yogyakarta'] },
  { key: 'jatim', label: 'Surabaya / Malang', province: 'Jawa Timur', lat: -7.25, lon: 112.75, aliases: ['surabaya', 'east java', 'jawa timur', 'malang', 'sidoarjo', 'madiun', 'kediri', 'ngawi', 'ponorogo', 'jember', 'gresik'] },
  { key: 'bali', label: 'Denpasar', province: 'Bali', lat: -8.65, lon: 115.22, aliases: ['bali', 'denpasar', 'badung'] },
  { key: 'ntb', label: 'Mataram', province: 'Nusa Tenggara Barat', lat: -8.58, lon: 116.12, aliases: ['mataram', 'lombok', 'west nusa tenggara', 'nusa tenggara barat'] },
  { key: 'ntt', label: 'Kupang', province: 'Nusa Tenggara Timur', lat: -10.17, lon: 123.6, aliases: ['kupang', 'east nusa tenggara', 'nusa tenggara timur'] },
  { key: 'kalbar', label: 'Pontianak', province: 'Kalimantan Barat', lat: -0.02, lon: 109.34, aliases: ['pontianak', 'west kalimantan', 'kalimantan barat'] },
  { key: 'kalteng', label: 'Palangka Raya', province: 'Kalimantan Tengah', lat: -2.21, lon: 113.92, aliases: ['palangka raya', 'palangkaraya', 'central kalimantan', 'kalimantan tengah'] },
  { key: 'kalsel', label: 'Banjarmasin', province: 'Kalimantan Selatan', lat: -3.32, lon: 114.59, aliases: ['banjarmasin', 'south kalimantan', 'kalimantan selatan', 'banjarbaru'] },
  { key: 'kaltim', label: 'Balikpapan / Samarinda', province: 'Kalimantan Timur', lat: -1.24, lon: 116.83, aliases: ['balikpapan', 'samarinda', 'east kalimantan', 'kalimantan timur', 'bontang'] },
  { key: 'sulut', label: 'Manado', province: 'Sulawesi Utara', lat: 1.47, lon: 124.84, aliases: ['manado', 'north sulawesi', 'sulawesi utara'] },
  { key: 'sulteng', label: 'Palu', province: 'Sulawesi Tengah', lat: -0.9, lon: 119.87, aliases: ['palu', 'central sulawesi', 'sulawesi tengah'] },
  { key: 'sulsel', label: 'Makassar', province: 'Sulawesi Selatan', lat: -5.14, lon: 119.43, aliases: ['makassar', 'south sulawesi', 'sulawesi selatan'] },
  { key: 'sultra', label: 'Kendari', province: 'Sulawesi Tenggara', lat: -3.99, lon: 122.51, aliases: ['kendari', 'southeast sulawesi', 'sulawesi tenggara'] },
  { key: 'maluku', label: 'Ambon', province: 'Maluku', lat: -3.7, lon: 128.18, aliases: ['ambon', 'maluku', 'ternate'] },
  { key: 'papua', label: 'Jayapura / Sorong', province: 'Papua', lat: -2.53, lon: 140.71, aliases: ['jayapura', 'papua', 'sorong', 'merauke', 'manokwari'] },
];

export function matchIndonesiaRegion(location?: string | null): IndonesiaRegionPoint | null {
  const loc = (location || '').toLowerCase().trim();
  if (!loc || loc === 'unknown') return null;

  for (const region of INDONESIA_REGIONS) {
    if (region.aliases.some((alias) => loc.includes(alias))) {
      return region;
    }
  }
  return null;
}

/**
 * Proyeksi koordinat geografis Indonesia (94.5°BT – 141.5°BT, 6.5°LU – 11.5°LS)
 * ke kanvas SVG 1000 × 380.
 */
export function projectIndonesiaCoord(lat: number, lon: number): { x: number; y: number } {
  const minLon = 94.5;
  const maxLon = 141.5;
  const maxLat = 6.5;
  const minLat = -11.5;
  const x = ((lon - minLon) / (maxLon - minLon)) * 1000;
  const y = ((maxLat - lat) / (maxLat - minLat)) * 380;
  return { x, y };
}
