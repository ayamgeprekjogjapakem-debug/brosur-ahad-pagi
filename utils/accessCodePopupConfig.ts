export interface AccessCodePopupConfig {
  title: string;
  description: string;
  inputPlaceholder: string;
  buttonLabel: string;
}

export const ACCESS_CODE_POPUP_SETTINGS_KEY = 'access_code_popup_config';

export const DEFAULT_ACCESS_CODE_POPUP_CONFIG: AccessCodePopupConfig = {
  title: 'Khusus Guru Daerah',
  description:
    'Silakan masukkan Kode Akses yang sudah disampaikan pada Pertemuan Guru Daerah.',
  inputPlaceholder: 'Kode Akses (cth: MTA-XXXXXX)',
  buttonLabel: 'Verifikasi Kode',
};

/**
 * Mengurai & menormalkan konfigurasi JSON popup kode akses dari system_settings.
 */
export function parseAccessCodePopupConfig(rawValue: unknown): AccessCodePopupConfig {
  if (!rawValue) return { ...DEFAULT_ACCESS_CODE_POPUP_CONFIG };
  try {
    const parsed =
      typeof rawValue === 'string' ? JSON.parse(rawValue) : (rawValue as Record<string, unknown>);
    if (!parsed || typeof parsed !== 'object') {
      return { ...DEFAULT_ACCESS_CODE_POPUP_CONFIG };
    }
    const obj = parsed as Record<string, unknown>;
    const pick = (keys: string[], fallback: string) => {
      for (const k of keys) {
        const val = obj[k];
        if (typeof val === 'string' && val.trim().length > 0) {
          return val.trim();
        }
      }
      return fallback;
    };
    return {
      title: pick(['title', 'judul'], DEFAULT_ACCESS_CODE_POPUP_CONFIG.title),
      description: pick(
        ['description', 'keterangan', 'subtitle'],
        DEFAULT_ACCESS_CODE_POPUP_CONFIG.description
      ),
      inputPlaceholder: pick(
        ['inputPlaceholder', 'input_placeholder', 'placeholder'],
        DEFAULT_ACCESS_CODE_POPUP_CONFIG.inputPlaceholder
      ),
      buttonLabel: pick(
        ['buttonLabel', 'button_label', 'tombol'],
        DEFAULT_ACCESS_CODE_POPUP_CONFIG.buttonLabel
      ),
    };
  } catch {
    return { ...DEFAULT_ACCESS_CODE_POPUP_CONFIG };
  }
}

export function serializeAccessCodePopupConfig(config: AccessCodePopupConfig): string {
  return JSON.stringify({
    title: config.title.trim() || DEFAULT_ACCESS_CODE_POPUP_CONFIG.title,
    description: config.description.trim() || DEFAULT_ACCESS_CODE_POPUP_CONFIG.description,
    input_placeholder:
      config.inputPlaceholder.trim() || DEFAULT_ACCESS_CODE_POPUP_CONFIG.inputPlaceholder,
    button_label: config.buttonLabel.trim() || DEFAULT_ACCESS_CODE_POPUP_CONFIG.buttonLabel,
  });
}
