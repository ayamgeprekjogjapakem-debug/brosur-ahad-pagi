/**
 * Utilitas pencarian fuzzy per kata (mendukung variasi ejaan Indonesia/transliterasi Arab & typo ringan).
 */

export function normalizeFuzzyText(input: string): string {
  return (input || '')
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '') // hapus harakat Arab
    .replace(/['’`\-]/g, '')
    .replace(/[^a-z0-9\u0600-\u06FF\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function phoneticNormalize(word: string): string {
  return normalizeFuzzyText(word)
    .replace(/sh/g, 's')
    .replace(/sy/g, 's')
    .replace(/kh/g, 'k')
    .replace(/dz/g, 'z')
    .replace(/dh/g, 'd')
    .replace(/th/g, 't')
    .replace(/ts/g, 's')
    .replace(/gh/g, 'g')
    .replace(/q/g, 'k')
    .replace(/f|v/g, 'f')
    .replace(/oo|ou/g, 'u')
    .replace(/aa/g, 'a')
    .replace(/ee|ei/g, 'i')
    .replace(/o/g, 'a');
}

export function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  const la = a.length;
  const lb = b.length;
  if (la === 0) return lb;
  if (lb === 0) return la;

  const dp = new Array(lb + 1);
  for (let j = 0; j <= lb; j++) dp[j] = j;

  for (let i = 1; i <= la; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= lb; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }
  return dp[lb];
}

export function isFuzzyWordMatch(queryWord: string, candidateWord: string): boolean {
  const q = normalizeFuzzyText(queryWord);
  const w = normalizeFuzzyText(candidateWord);
  if (!q || !w) return false;
  if (w.includes(q)) return true;

  const pq = phoneticNormalize(q);
  const pw = phoneticNormalize(w);
  if (pq && pw && pw.includes(pq)) return true;

  const maxEdits = q.length <= 3 ? 0 : q.length <= 6 ? 1 : 2;
  if (maxEdits === 0) return false;

  if (Math.abs(w.length - q.length) <= maxEdits && levenshteinDistance(q, w) <= maxEdits) {
    return true;
  }
  if (
    pq &&
    pw &&
    Math.abs(pw.length - pq.length) <= maxEdits &&
    levenshteinDistance(pq, pw) <= maxEdits
  ) {
    return true;
  }
  return false;
}

/**
 * Mengembalikan skor kecocokan (> 0 jika seluruh kata query cocok secara fuzzy), atau 0 jika tidak cocok.
 */
export function fuzzyScoreText(query: string, fields: Array<string | null | undefined>): number {
  const qNorm = normalizeFuzzyText(query);
  if (!qNorm) return 1;

  const queryWords = qNorm.split(' ').filter(Boolean);
  if (queryWords.length === 0) return 1;

  const combined = normalizeFuzzyText(fields.filter(Boolean).join(' '));
  if (!combined) return 0;

  const candidateWords = combined.split(' ').filter(Boolean);
  let totalScore = 0;

  for (const qw of queryWords) {
    if (/^\d+$/.test(qw)) {
      if (candidateWords.some((cw) => cw === qw)) {
        totalScore += 3;
        continue;
      }
      return 0;
    }

    let bestWordScore = 0;
    for (const cw of candidateWords) {
      if (cw === qw) {
        bestWordScore = Math.max(bestWordScore, 4);
        break;
      }
      if (cw.includes(qw)) {
        bestWordScore = Math.max(bestWordScore, 3);
      } else if (isFuzzyWordMatch(qw, cw)) {
        bestWordScore = Math.max(bestWordScore, 2);
      }
    }

    if (bestWordScore === 0) return 0;
    totalScore += bestWordScore;
  }

  return totalScore;
}
