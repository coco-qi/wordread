// LocalStorage persistence for settings, progress, wordbook, mistakes, mastered, SRS, heatmap, AI & corrections

const KEYS = {
  SETTINGS: 'wr_settings_v1',
  PROGRESS: 'wr_progress_v1',
  WORDBOOK: 'wr_wordbook_v1',
  MISTAKES: 'wr_mistakes_v1',
  MASTERED: 'wr_mastered_v1',
  STATS: 'wr_stats_v1',
  AI_CONFIG: 'wr_ai_config_v1',
  CORRECTIONS: 'wr_corrections_v1',
  SRS: 'wr_srs_v1',
  HEATMAP: 'wr_heatmap_v1',
};

// Ebbinghaus review intervals in days (stage 0 = 10 minutes)
export const SRS_INTERVAL_DAYS = [0, 1, 2, 4, 7, 15];

const DEFAULT_SETTINGS = {
  accent: 'us',           // 'us' | 'uk'
  rate: 1.0,              // 0.6 ~ 1.5
  repeatCount: 1,         // 1 ~ 3
  autoSpeakOnNext: true,
  speakChinese: false,
  intervalMs: 1200,
  groupSize: 25,
  theme: 'light',         // 'light' | 'dark' | 'sage' | 'paper'
  hideTrans: false,
  shuffle: false,
  enVoice: '',
  zhVoice: '',
};

const DEFAULT_AI_CONFIG = {
  provider: 'deepseek',
  baseUrl: 'https://api.deepseek.com/v1',
  model: 'deepseek-chat',
  apiKey: '',
  autoSpeakReply: true,
};

export function formatDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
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

  // ==================== SRS (Ebbinghaus Forgetting Curve) ====================
  getSRSMap() {
    return readJSON(KEYS.SRS, {});
  },

  rateWordSRS(wordObj, rating) {
    // rating: 'again' (不认识) | 'hard' (模糊) | 'good' (认识)
    const map = this.getSRSMap();
    const key = wordObj.name.toLowerCase();
    const prev = map[key] || { stage: 0 };
    let nextStage = prev.stage || 0;
    let delayMs = 0;
    let label = '';

    if (rating === 'again') {
      nextStage = 0;
      delayMs = 5 * 60 * 1000; // 5 minutes
      label = '5 分钟后重现';
    } else if (rating === 'hard') {
      nextStage = Math.max(1, Math.min(2, nextStage));
      delayMs = 24 * 3600 * 1000;
      label = '1 天后复习';
    } else {
      nextStage = Math.min(SRS_INTERVAL_DAYS.length - 1, nextStage + 1);
      const days = SRS_INTERVAL_DAYS[nextStage];
      delayMs = days * 24 * 3600 * 1000;
      label = `${days} 天后复习`;
      if (nextStage >= 4) {
        const m = this.getMasteredMap();
        m[key] = Date.now();
        writeJSON(KEYS.MASTERED, m);
      }
    }

    map[key] = {
      name: wordObj.name,
      trans: wordObj.trans || [],
      usphone: wordObj.usphone || '',
      ukphone: wordObj.ukphone || '',
      stage: nextStage,
      nextReviewAt: Date.now() + delayMs,
      lastReviewedAt: Date.now(),
    };
    writeJSON(KEYS.SRS, map);
    return { stage: nextStage, label };
  },

  getDueSRSWords() {
    const map = this.getSRSMap();
    const now = Date.now();
    return Object.values(map)
      .filter((item) => item && item.nextReviewAt <= now)
      .sort((a, b) => a.nextReviewAt - b.nextReviewAt);
  },

  getSRSCount() {
    return Object.keys(this.getSRSMap()).length;
  },

  // ==================== STATS & HEATMAP ====================
  getHeatmap() {
    return readJSON(KEYS.HEATMAP, {});
  },

  getStats() {
    const today = formatDateKey();
    const stats = readJSON(KEYS.STATS, {
      todayDate: today,
      todayReadCount: 0,
      totalReadCount: 0,
      streakDays: 1,
      lastActiveDate: today,
      chatCount: 0,
      quizBestStreak: 0,
    });
    if (stats.todayDate !== today) {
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

  recordRead(type = 'word') {
    const stats = this.getStats();
    const today = formatDateKey();
    stats.todayReadCount += 1;
    stats.totalReadCount += 1;
    if (type === 'chat') stats.chatCount = (stats.chatCount || 0) + 1;
    stats.lastActiveDate = today;
    writeJSON(KEYS.STATS, stats);

    const hm = this.getHeatmap();
    hm[today] = (hm[today] || 0) + 1;
    writeJSON(KEYS.HEATMAP, hm);
    return stats;
  },

  updateQuizBestStreak(streak) {
    const stats = this.getStats();
    if (streak > (stats.quizBestStreak || 0)) {
      stats.quizBestStreak = streak;
      writeJSON(KEYS.STATS, stats);
    }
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
        version: 2,
        exportedAt: new Date().toISOString(),
        settings: this.getSettings(),
        progress: this.getProgress(),
        wordbook: this.getWordbook(),
        mistakes: this.getMistakes(),
        mastered: this.getMasteredMap(),
        srs: this.getSRSMap(),
        heatmap: this.getHeatmap(),
        corrections: this.getCorrections(),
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
    if (data.srs && typeof data.srs === 'object') writeJSON(KEYS.SRS, data.srs);
    if (data.heatmap && typeof data.heatmap === 'object') writeJSON(KEYS.HEATMAP, data.heatmap);
    if (Array.isArray(data.corrections)) writeJSON(KEYS.CORRECTIONS, data.corrections);
    if (data.stats) writeJSON(KEYS.STATS, data.stats);
  },
};
