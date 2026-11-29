export const DEFAULT_SUMOPOD_BASE_URL = 'https://ai.sumopod.com/v1';

export type AiProviderKind = 'sumopod' | 'deepseek' | 'openrouter' | 'google';

export interface AiSettingsLike {
  ai_enabled?: boolean | null;
  openrouter_token?: string | null;
  google_ai_token?: string | null;
  deepseek_token?: string | null;
  sumopod_token?: string | null;
  sumopod_base_url?: string | null;
  chat_model?: string | null;
  material_model?: string | null;
}

export interface ResolvedAiTarget {
  provider: AiProviderKind;
  endpointUrl: string;
  apiKey: string;
  model: string;
  headers: Record<string, string>;
}

/**
 * Membersihkan & menormalkan base URL OpenAI-compatible (menghapus trailing slash atau /chat/completions).
 */
export function normalizeOpenAiBaseUrl(rawUrl?: string | null, fallback = DEFAULT_SUMOPOD_BASE_URL): string {
  const cleaned = (rawUrl || '').trim();
  if (!cleaned) return fallback;
  return cleaned
    .replace(/\/chat\/completions\/?$/i, '')
    .replace(/\/+$/, '');
}

/**
 * Menormalkan ID model OpenRouter / alias lama ke ID model nyata yang tersedia pada SumoPod AI (/v1/models).
 */
export function normalizeModelForSumopod(rawModel: string): string {
  const trimmed = (rawModel || '').trim();
  if (!trimmed) return 'deepseek-v4.1-flash:fast';

  const stripped = trimmed.startsWith('sumopod:')
    ? trimmed.slice('sumopod:'.length).trim()
    : trimmed;
  if (!stripped) return 'deepseek-v4.1-flash:fast';

  const withoutNative = stripped.endsWith('-native')
    ? stripped.replace(/-native$/, '')
    : stripped;

  const lower = withoutNative.toLowerCase();

  // Alias lama -> ID model live yang terverifikasi pada SumoPod (/v1/models)
  if (lower === 'deepseek-chat' || lower === 'deepseek-v3' || lower === 'deepseek/deepseek-chat') {
    return 'deepseek-v4.1-flash:fast';
  }
  if (lower === 'deepseek-reasoner' || lower === 'deepseek-r1' || lower === 'deepseek/deepseek-r1') {
    return 'deepseek-v4-pro';
  }
  if (lower === 'google/gemini-2.5-flash' || lower === 'gemini-2.5-flash') {
    return 'gemini/gemini-3.5-flash';
  }
  if (lower === 'openai/gpt-4o-mini') {
    return 'gpt-4o-mini';
  }
  if (lower === 'qwen/qwen-2.5-72b-instruct' || lower === 'qwen-2.5-72b-instruct') {
    return 'qwen3.8-flash';
  }
  if (lower === 'claude-3-5-sonnet' || lower === 'anthropic/claude-3-5-sonnet') {
    return 'claude-sonnet-5';
  }

  // Pertahankan prefiks provider resmi SumoPod seperti `gemini/gemini-3.5-flash`
  if (withoutNative.startsWith('gemini/')) {
    return withoutNative;
  }

  if (withoutNative.includes('/')) {
    return withoutNative.split('/').pop() || withoutNative;
  }
  return withoutNative;
}

function normalizeModelForOpenRouter(rawModel: string): string {
  if (rawModel.startsWith('sumopod:')) {
    const inner = rawModel.slice('sumopod:'.length).trim();
    if (inner === 'deepseek-chat') return 'deepseek/deepseek-chat';
    if (inner === 'deepseek-reasoner') return 'deepseek/deepseek-r1';
    if (inner === 'gpt-4o-mini') return 'openai/gpt-4o-mini';
    if (inner === 'gemini-2.5-flash') return 'google/gemini-2.5-flash';
    return inner;
  }
  if (rawModel === 'deepseek-chat') return 'deepseek/deepseek-chat';
  if (rawModel === 'deepseek-reasoner') return 'deepseek/deepseek-r1';
  return rawModel;
}

/**
 * Menentukan endpoint OpenAI-compatible + kredensial yang tepat dari app_settings & env.
 */
export function resolveOpenAiCompatibleTarget(
  settings: AiSettingsLike | null | undefined,
  preferredModel?: string | null,
  appTitle = 'Pustaka MTA AI'
): ResolvedAiTarget | null {
  const selectedModel = (preferredModel || settings?.chat_model || 'google/gemini-2.5-flash').trim();
  const sumopodKey = (settings?.sumopod_token || process.env.SUMOPOD_API_KEY || '').trim();
  const sumopodBaseUrl = normalizeOpenAiBaseUrl(
    settings?.sumopod_base_url || process.env.SUMOPOD_BASE_URL,
    DEFAULT_SUMOPOD_BASE_URL
  );
  const deepseekKey = (settings?.deepseek_token || process.env.DEEPSEEK_API_KEY || '').trim();
  const openRouterKey = (settings?.openrouter_token || process.env.OPENROUTER_API_KEY || '').trim();

  const isSumopodSelected = selectedModel.startsWith('sumopod:');
  const isDeepSeekModel =
    selectedModel === 'deepseek-chat' || selectedModel === 'deepseek-reasoner';

  // 1. Prioritas eksplisit SumoPod bila model dipilih dari grup SumoPod
  if (isSumopodSelected) {
    if (!sumopodKey) return null;
    return {
      provider: 'sumopod',
      endpointUrl: `${sumopodBaseUrl}/chat/completions`,
      apiKey: sumopodKey,
      model: normalizeModelForSumopod(selectedModel),
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sumopodKey}`,
      },
    };
  }

  // 2. DeepSeek Direct Resmi
  if (isDeepSeekModel && deepseekKey) {
    return {
      provider: 'deepseek',
      endpointUrl: 'https://api.deepseek.com/chat/completions',
      apiKey: deepseekKey,
      model: selectedModel,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${deepseekKey}`,
      },
    };
  }

  // 3. OpenRouter Universal Gateway
  if (openRouterKey) {
    return {
      provider: 'openrouter',
      endpointUrl: 'https://openrouter.ai/api/v1/chat/completions',
      apiKey: openRouterKey,
      model: normalizeModelForOpenRouter(selectedModel),
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${openRouterKey}`,
        'HTTP-Referer': 'https://www.ulilalbab.fun',
        'X-Title': appTitle,
      },
    };
  }

  // 4. Fallback ke SumoPod jika OpenRouter/DeepSeek Direct belum diisi
  if (sumopodKey) {
    return {
      provider: 'sumopod',
      endpointUrl: `${sumopodBaseUrl}/chat/completions`,
      apiKey: sumopodKey,
      model: normalizeModelForSumopod(selectedModel),
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${sumopodKey}`,
      },
    };
  }

  // 5. Fallback terakhir ke DeepSeek Direct bila tersedia
  if (deepseekKey) {
    return {
      provider: 'deepseek',
      endpointUrl: 'https://api.deepseek.com/chat/completions',
      apiKey: deepseekKey,
      model: isDeepSeekModel ? selectedModel : 'deepseek-chat',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${deepseekKey}`,
      },
    };
  }

  return null;
}
