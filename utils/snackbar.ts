export type SnackbarVariant = 'success' | 'info' | 'warning' | 'error';

export interface SnackbarPayload {
  id?: string;
  title: string;
  message?: string;
  variant?: SnackbarVariant;
  durationMs?: number;
}

export const GLOBAL_SNACKBAR_EVENT = 'app-global-snackbar';

/**
 * Memicu snackbar default Design System (posisi atas-kanan) dari komponen atau handler mana saja.
 */
export function showSnackbar(payload: SnackbarPayload) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<SnackbarPayload>(GLOBAL_SNACKBAR_EVENT, {
      detail: {
        id: payload.id || `sb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        variant: payload.variant || 'success',
        durationMs: payload.durationMs ?? (payload.variant === 'error' || payload.variant === 'warning' ? 6500 : 4200),
        ...payload,
      },
    })
  );
}
