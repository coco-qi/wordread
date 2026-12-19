// Fetch authoritative English example sentences, definitions & synonyms via Free Dictionary API

const cache = new Map();

export async function fetchWordExamples(word) {
  const key = (word || '').trim().toLowerCase();
  if (!key) return { examples: [], synonyms: [] };
  if (cache.has(key)) return cache.get(key);

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 7000);

  try {
    const res = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(key)}`, {
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    const examples = [];
    const synonyms = new Set();

    if (Array.isArray(data)) {
      for (const entry of data) {
        for (const meaning of entry.meanings || []) {
          const pos = meaning.partOfSpeech || '';
          for (const syn of meaning.synonyms || []) {
            if (synonyms.size < 6) synonyms.add(syn);
          }
          for (const def of meaning.definitions || []) {
            if (def.example && examples.length < 3) {
              examples.push({
                pos,
                sentence: def.example,
                definition: def.definition || '',
              });
            }
          }
        }
      }
      // If no explicit examples, fall back to top 2 concise English definitions
      if (examples.length === 0) {
        for (const entry of data) {
          for (const meaning of entry.meanings || []) {
            for (const def of meaning.definitions || []) {
              if (def.definition && examples.length < 2) {
                examples.push({
                  pos: meaning.partOfSpeech || '',
                  sentence: def.definition,
                  definition: '英英释义',
                });
              }
            }
          }
        }
      }
    }

    const result = { examples, synonyms: Array.from(synonyms) };
    cache.set(key, result);
    return result;
  } catch {
    return { examples: [], synonyms: [], error: true };
  } finally {
    clearTimeout(timer);
  }
}
