// Dictionary catalog loader, GitHub CDN fallback, and IndexedDB offline cache
import { Storage } from './storage.js';

const DB_NAME = 'WordReaderDictDB';
const DB_VERSION = 1;
const STORE_NAME = 'dicts';

const MIRRORS = [
  (url) => `https://fastly.jsdelivr.net/gh/RealKai42/qwerty-learner@master/public${url}`,
  (url) => `https://cdn.jsdelivr.net/gh/RealKai42/qwerty-learner@master/public${url}`,
  (url) => `https://raw.githubusercontent.com/RealKai42/qwerty-learner/master/public${url}`,
];

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet(key) {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function idbSet(key, val) {
  try {
    const db = await openDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(val, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (e) {
    console.warn('IndexedDB save failed:', e);
  }
}

async function idbKeys() {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAllKeys();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

function normalizeWords(rawList) {
  if (!Array.isArray(rawList)) return [];
  return rawList
    .filter((item) => item && typeof item.name === 'string' && item.name.trim())
    .map((item) => ({
      name: item.name.trim(),
      trans: Array.isArray(item.trans)
        ? item.trans.filter(Boolean)
        : item.trans
          ? [String(item.trans)]
          : [],
      usphone: item.usphone || item.notation || '',
      ukphone: item.ukphone || item.usphone || '',
    }));
}

async function fetchWithTimeout(url, ms = 12000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export class DictManager {
  constructor() {
    this.catalog = [];
    this.memCache = new Map();
    this.cachedIds = new Set();
  }

  async loadCatalog() {
    const [res, cachedKeys] = await Promise.all([
      fetch('./data/catalog.json'),
      idbKeys(),
    ]);
    const list = await res.json();
    this.cachedIds = new Set(cachedKeys);
    this.catalog = list.map((item) => ({
      ...item,
      cached: Boolean(item.local || this.cachedIds.has(item.id)),
    }));
    return this.catalog;
  }

  getById(id) {
    if (id === '__srs_due__') {
      const list = Storage.getDueSRSWords();
      return {
        id: '__srs_due__',
        name: '🧠 今日待复习',
        description: '按艾宾浩斯遗忘曲线自动安排的待复习单词',
        category: '我的词本',
        length: list.length,
        local: true,
        cached: true,
      };
    }
    if (id === '__wordbook__') {
      const list = Storage.getWordbook();
      return {
        id: '__wordbook__',
        name: '我的生词本',
        description: '收藏的重点生词',
        category: '我的词本',
        length: list.length,
        local: true,
        cached: true,
      };
    }
    if (id === '__mistakes__') {
      const list = Storage.getMistakes();
      return {
        id: '__mistakes__',
        name: '听写错题本',
        description: '听写拼错的单词合集',
        category: '我的词本',
        length: list.length,
        local: true,
        cached: true,
      };
    }
    return this.catalog.find((d) => d.id === id) || this.catalog[0];
  }

  async loadWords(dictId, onStatus = null) {
    if (dictId === '__srs_due__') {
      return normalizeWords(Storage.getDueSRSWords());
    }
    if (dictId === '__wordbook__') {
      return normalizeWords(Storage.getWordbook());
    }
    if (dictId === '__mistakes__') {
      return normalizeWords(Storage.getMistakes());
    }

    if (this.memCache.has(dictId)) {
      return this.memCache.get(dictId);
    }

    const meta = this.getById(dictId);
    if (!meta) throw new Error('未找到对应词库');

    // 1. Try IndexedDB offline cache first
    const cached = await idbGet(dictId);
    if (cached && Array.isArray(cached) && cached.length > 0) {
      this.memCache.set(dictId, cached);
      return cached;
    }

    // 2. Try bundled local file if available
    if (meta.local) {
      try {
        onStatus?.(`正在加载本地词库 ${meta.name}...`);
        const raw = await fetchWithTimeout(`./data/dicts/${meta.file}`, 8000);
        const words = normalizeWords(raw);
        this.memCache.set(dictId, words);
        return words;
      } catch (e) {
        console.warn('Local dict failed, trying CDN:', e);
      }
    }

    // 3. Fetch from GitHub CDN / Raw mirrors and cache to IndexedDB
    let lastErr = null;
    for (let i = 0; i < MIRRORS.length; i++) {
      const url = MIRRORS[i](meta.url);
      try {
        onStatus?.(`正在从云端拉取 ${meta.name} (${i + 1}/${MIRRORS.length})...`);
        const raw = await fetchWithTimeout(url, 15000);
        const words = normalizeWords(raw);
        if (words.length === 0) throw new Error('词库内容为空');
        this.memCache.set(dictId, words);
        await idbSet(dictId, words);
        this.cachedIds.add(dictId);
        meta.cached = true;
        return words;
      } catch (e) {
        lastErr = e;
      }
    }

    throw new Error(`无法加载词库 ${meta.name}，请检查网络后重试 (${lastErr?.message || 'network error'})`);
  }
}
