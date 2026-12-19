// LocalStorage persistence for settings, progress, wordbook, mistakes, mastered words, and stats

const KEYS = {
  SETTINGS: 'wr_settings_v1',
  PROGRESS: 'wr_progress_v1',
  WORDBOOK: 'wr_wordbook_v1',
  MISTAKES: 'wr_mistakes_v1',
  MASTERED: 'wr_mastered_v1',
  STATS: 'wr_stats_v1',
  AI_CONFIG: 'wr_ai_config_v1',
  CORRECTIONS: 'wr_corrections_v1',
};

const DEFAULT_AI_CONFIG = {
  provider: 'deepseek',
  baseUrl: 'https://api.deepseek.com/v1',
  model: 'deepseek-chat',
  apiKey: '',
  autoSpeakReply: true,
};

const DEFAULT_SETTINGS = {
  accent: 'us',           // 'us' | 'uk'
  rate: 1.0,              // 0.6 ~ 1.5
  repeatCount: 1,         // 1 ~ 3
  autoSpeakOnNext: true,
  speakChinese: false,    // read Chinese meaning in Listen/Auto-play mode
  intervalMs: 1200,       // pause between words in auto-play
  groupSize: 25,          // words per chapter
  theme: 'light',         // 'light' | 'dark'
  hideTrans: false,
  shuffle: false,
};

function todayStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return structuredClone(fallback);
    return JSON.parse(raw);
  } catch {
    return structuredClone(fallback);
  }
}

function writeJSON(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch (e) {
    console.warn('localStorage write failed:', e);
  }
}

export const Storage = {
  getSettings() {
    return { ...DEFAULT_SETTINGS, ...readJSON(KEYS.SETTINGS, {}) };
  },

  saveSettings(patch) {
    const next = { ...this.getSettings(), ...patch };
    writeJSON(KEYS.SETTINGS, next);
    return next;
  },

  getProgress() {
    return readJSON(KEYS.PROGRESS, { currentDictId: 'cet4', dictState: {} });
  },

  saveProgress(dictId, groupIndex, wordIndex) {
    const prog = this.getProgress();
    prog.currentDictId = dictId;
    prog.dictState[dictId] = { groupIndex, wordIndex };
    writeJSON(KEYS.PROGRESS, prog);
  },

  getDictState(dictId) {
    const prog = this.getProgress();
    return prog.dictState[dictId] || { groupIndex: 0, wordIndex: 0 };
  },

  getWordbook() {
    return readJSON(KEYS.WORDBOOK, []);
  },

  isInWordbook(wordName) {
    const key = wordName.toLowerCase();
    return this.getWordbook().some((w) => w.name.toLowerCase() === key);
  },

  toggleWordbook(wordObj, dictId = '') {
    const list = this.getWordbook();
    const key = wordObj.name.toLowerCase();
    const idx = list.findIndex((w) => w.name.toLowerCase() === key);
    let added = false;
    if (idx >= 0) {
      list.splice(idx, 1);
    } else {
      list.unshift({
        name: wordObj.name,
        trans: wordObj.trans || [],
        usphone: wordObj.usphone || '',
        ukphone: wordObj.ukphone || '',
        dictId,
        addedAt: Date.now(),
      });
      added = true;
    }
    writeJSON(KEYS.WORDBOOK, list);
    return added;
  },

  getMistakes() {
    return readJSON(KEYS.MISTAKES, []);
  },

  addMistake(wordObj, dictId = '') {
    const list = this.getMistakes();
    const key = wordObj.name.toLowerCase();
    const existing = list.find((w) => w.name.toLowerCase() === key);
    if (existing) {
      existing.count = (existing.count || 1) + 1;
      existing.updatedAt = Date.now();
    } else {
      list.unshift({
        name: wordObj.name,
        trans: wordObj.trans || [],
        usphone: wordObj.usphone || '',
        ukphone: wordObj.ukphone || '',
        dictId,
        count: 1,
        updatedAt: Date.now(),
      });
    }
    writeJSON(KEYS.MISTAKES, list);
  },

  removeMistake(wordName) {
    const key = wordName.toLowerCase();
    const list = this.getMistakes().filter((w) => w.name.toLowerCase() !== key);
    writeJSON(KEYS.MISTAKES, list);
  },

  getMasteredMap() {
    return readJSON(KEYS.MASTERED, {});
  },

  isMastered(wordName) {
    return Boolean(this.getMasteredMap()[wordName.toLowerCase()]);
  },

  toggleMastered(wordName) {
    const map = this.getMasteredMap();
    const key = wordName.toLowerCase();
    if (map[key]) {
      delete map[key];
      writeJSON(KEYS.MASTERED, map);
      return false;
    } else {
      map[key] = Date.now();
      writeJSON(KEYS.MASTERED, map);
      return true;
    }
  },

  getStats() {
    const today = todayStr();
    const stats = readJSON(KEYS.STATS, {
      todayDate: today,
      todayReadCount: 0,
      totalReadCount: 0,
      streakDays: 1,
      lastActiveDate: today,
    });
    if (stats.todayDate !== today) {
      // Check if yesterday was active for streak
      const last = new Date(stats.lastActiveDate || today);
      const now = new Date(today);
      const diffDays = Math.round((now - last) / 86400000);
      if (diffDays === 1) {
        stats.streakDays = (stats.streakDays || 0) + 1;
      } else if (diffDays > 1) {
        stats.streakDays = 1;
      }
      stats.todayDate = today;
      stats.todayReadCount = 0;
      stats.lastActiveDate = today;
      writeJSON(KEYS.STATS, stats);
    }
    return stats;
  },

  recordRead() {
    const stats = this.getStats();
    stats.todayReadCount += 1;
    stats.totalReadCount += 1;
    stats.lastActiveDate = todayStr();
    writeJSON(KEYS.STATS, stats);
    return stats;
  },

  getAIConfig() {
    return { ...DEFAULT_AI_CONFIG, ...readJSON(KEYS.AI_CONFIG, {}) };
  },

  saveAIConfig(patch) {
    const next = { ...this.getAIConfig(), ...patch };
    writeJSON(KEYS.AI_CONFIG, next);
    return next;
  },

  getCorrections() {
    return readJSON(KEYS.CORRECTIONS, []);
  },

  saveCorrection(item) {
    const list = this.getCorrections();
    const exists = list.some((c) => c.original === item.original && c.corrected === item.corrected);
    if (!exists) {
      list.unshift({ ...item, id: Date.now(), savedAt: Date.now() });
      writeJSON(KEYS.CORRECTIONS, list.slice(0, 200));
      return true;
    }
    return false;
  },

  removeCorrection(id) {
    const list = this.getCorrections().filter((c) => c.id !== id);
    writeJSON(KEYS.CORRECTIONS, list);
  },

  exportAll() {
    return JSON.stringify(
      {
        version: 1,
        exportedAt: new Date().toISOString(),
        settings: this.getSettings(),
        progress: this.getProgress(),
        wordbook: this.getWordbook(),
        mistakes: this.getMistakes(),
        mastered: this.getMasteredMap(),
        stats: this.getStats(),
      },
      null,
      2
    );
  },

  importAll(jsonStr) {
    const data = JSON.parse(jsonStr);
    if (data.settings) writeJSON(KEYS.SETTINGS, data.settings);
    if (data.progress) writeJSON(KEYS.PROGRESS, data.progress);
    if (Array.isArray(data.wordbook)) writeJSON(KEYS.WORDBOOK, data.wordbook);
    if (Array.isArray(data.mistakes)) writeJSON(KEYS.MISTAKES, data.mistakes);
    if (data.mastered && typeof data.mastered === 'object') writeJSON(KEYS.MASTERED, data.mastered);
    if (data.stats) writeJSON(KEYS.STATS, data.stats);
  },
};
