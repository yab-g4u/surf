/**
 * Lightweight local deterministic embedding engine (384-dim).
 *
 * Uses signed feature hashing (FNV-1a 32-bit) over normalized unigrams,
 * word bigrams, and character trigrams, followed by L2 normalization.
 * Runs 100% locally with zero external API calls or native dependencies,
 * allowing newly discovered SearXNG documents to participate directly
 * in cosine-similarity vector retrieval alongside BM25 + RRF.
 */

export const EMBEDDING_DIM = 384;

function fnv1a32(str: string, seed: number = 0x811c9dc5): number {
  let hash = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "are", "was", "were",
  "have", "has", "had", "not", "but", "can", "will", "you", "your", "our",
  "about", "into", "more", "than", "also", "just", "all", "any", "who", "how",
  "what", "when", "where", "why", "its", "their", "they", "them", "been", "being"
]);

function tokenizeForEmbedding(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\w+#.-]/g, " ")
    .split(/\s+/)
    .map((t) => t.replace(/^[-.]+|[-.]+$/g, ""))
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
}

export function computeLocalEmbedding(text: string, dim: number = EMBEDDING_DIM): Float32Array {
  const vec = new Float32Array(dim);
  const tokens = tokenizeForEmbedding(text);

  if (tokens.length === 0) return vec;

  // Unigrams (higher weight)
  for (const token of tokens) {
    const h = fnv1a32(token);
    const idx = h % dim;
    const sign = (fnv1a32(token, 0x9e3779b9) & 1) === 0 ? 1 : -1;
    vec[idx] += sign * 2.0;

    // Character trigrams for subword similarity (e.g. "intern" ~ "internship")
    if (token.length >= 4) {
      for (let i = 0; i <= token.length - 3; i++) {
        const tri = token.slice(i, i + 3);
        const th = fnv1a32(`3g:${tri}`);
        const tidx = th % dim;
        const tsign = (fnv1a32(`3g:${tri}`, 0x85ebca6b) & 1) === 0 ? 1 : -1;
        vec[tidx] += tsign * 0.45;
      }
    }
  }

  // Word bigrams (phrase context)
  for (let i = 0; i < tokens.length - 1; i++) {
    const bigram = `${tokens[i]}_${tokens[i + 1]}`;
    const bh = fnv1a32(`2g:${bigram}`);
    const bidx = bh % dim;
    const bsign = (fnv1a32(`2g:${bigram}`, 0xc2b2ae35) & 1) === 0 ? 1 : -1;
    vec[bidx] += bsign * 1.1;
  }

  // L2 normalize
  let normSq = 0;
  for (let i = 0; i < dim; i++) {
    normSq += vec[i] * vec[i];
  }
  const norm = Math.sqrt(normSq);
  if (norm > 0) {
    for (let i = 0; i < dim; i++) {
      vec[i] /= norm;
    }
  }

  return vec;
}

export function cosineSimilarity(a: Float32Array, b: Float32Array): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
  }
  // Vectors are already L2 normalized; clamp to [-1, 1]
  return Math.max(-1, Math.min(1, dot));
}
