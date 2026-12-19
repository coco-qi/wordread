import { Storage } from './storage.js';
import { DictManager } from './dictManager.js';
import { SpeechEngine } from './speech.js';

const dictManager = new DictManager();
const speech = new SpeechEngine();

const state = {
  settings: Storage.getSettings(),
  mode: 'card', // 'card' | 'listen' | 'dictation' | 'list'
  currentDictId: Storage.getProgress().currentDictId || 'cet4',
  allWords: [],
  groupIndex: 0,
  wordIndex: 0,
  // Listen mode
  isAutoPlaying: false,
  autoPlayToken: 0,
  // Dictation mode
  dictationRight: 0,
  dictationWrong: 0,
  dictationHintLevel: 0,
  // List mode
  listFilter: 'group',
  listQuery: '',
  listLimit: 60,
  // Dict modal
  dictCategory: '推荐',
  dictQuery: '',
  // PWA install prompt
  deferredInstallPrompt: null,
};

const $ = (id) => document.getElementById(id);

function showToast(msg, duration = 2200) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.add('hidden'), duration);
}

function setLoading(show, text = '正在加载词库...') {
  $('loadingText').textContent = text;
  $('loadingBanner').classList.toggle('hidden', !show);
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  $('btnTheme').textContent = theme === 'dark' ? '☀️' : '🌙';
}

function getGroupCount() {
  if (state.allWords.length === 0) return 0;
  return Math.ceil(state.allWords.length / state.settings.groupSize);
}

function getCurrentGroupWords() {
  const size = state.settings.groupSize;
  const start = state.groupIndex * size;
  return state.allWords.slice(start, start + size);
}

function getCurrentWord() {
  const grp = getCurrentGroupWords();
  if (grp.length === 0) return null;
  if (state.wordIndex >= grp.length) state.wordIndex = grp.length - 1;
  if (state.wordIndex < 0) state.wordIndex = 0;
  return grp[state.wordIndex];
}

function updateStatsUI() {
  const stats = Storage.getStats();
  $('statToday').textContent = stats.todayReadCount;
  $('statStreak').textContent = stats.streakDays;
}

function renderGroupSelector() {
  const sel = $('groupSelect');
  sel.innerHTML = '';
  const totalGroups = getGroupCount();
  const size = state.settings.groupSize;

  if (totalGroups === 0) {
    const opt = document.createElement('option');
    opt.value = '0';
    opt.textContent = '暂无分组';
    sel.appendChild(opt);
    return;
  }

  for (let i = 0; i < totalGroups; i++) {
    const start = i * size + 1;
    const end = Math.min((i + 1) * size, state.allWords.length);
    const opt = document.createElement('option');
    opt.value = String(i);
    opt.textContent = `第 ${i + 1} 组 (${start}-${end})`;
    sel.appendChild(opt);
  }
  sel.value = String(Math.min(state.groupIndex, totalGroups - 1));
}

function updateProgressBar() {
  const grp = getCurrentGroupWords();
  const pct = grp.length ? ((state.wordIndex + 1) / grp.length) * 100 : 0;
  $('groupProgressFill').style.width = `${pct.toFixed(1)}%`;
}

function speakCurrentWord(overrideAccent = null, countStat = true) {
  const w = getCurrentWord();
  if (!w) return;
  const accent = overrideAccent || state.settings.accent;
  if (countStat) {
    Storage.recordRead();
    updateStatsUI();
  }
  const titleEl = $('cardWord');
  speech.speakWord(w.name, {
    accent,
    rate: state.settings.rate,
    repeat: overrideAccent ? 1 : state.settings.repeatCount,
    onStateChange: (active) => {
      if (titleEl) titleEl.classList.toggle('speaking', active);
    },
  });
}

// ==================== RENDER VIEWS ====================
function renderCurrentView() {
  const hasWords = state.allWords.length > 0;
  $('emptyState').classList.toggle('hidden', hasWords);

  const views = {
    card: $('viewCard'),
    listen: $('viewListen'),
    dictation: $('viewDictation'),
    list: $('viewList'),
  };

  Object.entries(views).forEach(([k, el]) => {
    el.classList.toggle('hidden', !hasWords || state.mode !== k);
  });

  if (!hasWords) {
    if (state.currentDictId === '__wordbook__') {
      $('emptyTitle').textContent = '生词本还是空的';
      $('emptyDesc').textContent = '在任意词库中点击「☆ 生词」即可收藏到这里集中朗读。';
    } else if (state.currentDictId === '__mistakes__') {
      $('emptyTitle').textContent = '太棒了，暂无错题';
      $('emptyDesc').textContent = '在「听写拼写」模式中拼错的单词会自动收录到这里。';
    } else {
      $('emptyTitle').textContent = '当前词库为空';
      $('emptyDesc').textContent = '请点击下方按钮切换其他词库。';
    }
    return;
  }

  updateProgressBar();
  if (state.mode === 'card') renderCardMode();
  if (state.mode === 'listen') renderListenMode();
  if (state.mode === 'dictation') renderDictationMode();
  if (state.mode === 'list') renderListMode();
}

function renderCardMode() {
  const grp = getCurrentGroupWords();
  const w = getCurrentWord();
  if (!w) return;

  $('cardIndex').textContent = `${state.wordIndex + 1} / ${grp.length}`;
  $('cardWord').textContent = w.name;
  $('cardUSPhone').textContent = w.usphone ? `/${w.usphone}/` : '美音';
  $('cardUKPhone').textContent = w.ukphone ? `/${w.ukphone}/` : '英音';

  const transEl = $('cardTrans');
  transEl.innerHTML = '';
  (w.trans.length ? w.trans : ['（暂无中文释义）']).forEach((line) => {
    const div = document.createElement('div');
    div.textContent = line;
    transEl.appendChild(div);
  });

  const hide = state.settings.hideTrans;
  $('cardTransBox').classList.toggle('hidden', hide);
  $('cardTransHidden').classList.toggle('hidden', !hide);
  $('btnToggleTrans').classList.toggle('active', !hide);
  $('btnToggleTrans').textContent = hide ? '🙈 已隐藏' : '👁️ 释义';

  const starred = Storage.isInWordbook(w.name);
  $('btnStar').classList.toggle('starred', starred);
  $('btnStar').textContent = starred ? '★ 已收藏' : '☆ 生词';

  const mastered = Storage.isMastered(w.name);
  $('btnMastered').classList.toggle('mastered', mastered);
  $('btnMastered').textContent = mastered ? '✓ 已掌握' : '○ 掌握';
}

function renderListenMode() {
  const grp = getCurrentGroupWords();
  const w = getCurrentWord();
  if (!w) return;

  $('listenCounter').textContent = `${state.wordIndex + 1} / ${grp.length}`;
  $('listenWord').textContent = w.name;
  const phone = state.settings.accent === 'uk' ? w.ukphone : w.usphone;
  $('listenPhone').textContent = phone ? `/${phone}/` : '';
  $('listenTrans').textContent = w.trans.join('；');

  $('btnListenPlay').textContent = state.isAutoPlaying ? '⏸' : '▶';
  $('listenStatus').textContent = state.isAutoPlaying ? '正在连播朗读...' : '已暂停';
  $('listenStatus').classList.toggle('playing', state.isAutoPlaying);
  $('btnListenShuffle').classList.toggle('active', state.settings.shuffle);

  const starred = Storage.isInWordbook(w.name);
  $('btnListenStar').textContent = starred ? '★' : '☆';
  $('btnListenStar').classList.toggle('active', starred);

  // Sync option pills
  document.querySelectorAll('#listenRateGroup button').forEach((b) => {
    b.classList.toggle('active', Math.abs(Number(b.dataset.rate) - state.settings.rate) < 0.04);
  });
  document.querySelectorAll('#listenRepeatGroup button').forEach((b) => {
    b.classList.toggle('active', Number(b.dataset.repeat) === state.settings.repeatCount);
  });
  document.querySelectorAll('#listenIntervalGroup button').forEach((b) => {
    b.classList.toggle('active', Number(b.dataset.interval) === state.settings.intervalMs);
  });
  $('chkSpeakChinese').checked = Boolean(state.settings.speakChinese);

  // Upcoming 3 words
  const upEl = $('upcomingList');
  upEl.innerHTML = '';
  for (let offset = 1; offset <= 3; offset++) {
    const idx = (state.wordIndex + offset) % grp.length;
    const item = grp[idx];
    if (!item) continue;
    const row = document.createElement('div');
    row.className = 'upcoming-item';
    row.innerHTML = `<strong>${escapeHtml(item.name)}</strong><span>${escapeHtml(item.trans[0] || '')}</span>`;
    upEl.appendChild(row);
  }
}

function renderDictationMode() {
  const grp = getCurrentGroupWords();
  const w = getCurrentWord();
  if (!w) return;

  $('dictationIndex').textContent = `${state.wordIndex + 1} / ${grp.length}`;
  $('dictationScore').textContent = `正确 ${state.dictationRight} · 错误 ${state.dictationWrong}`;
  const phone = state.settings.accent === 'uk' ? w.ukphone : w.usphone;
  $('dictationPhone').textContent = phone ? `/${phone}/` : '';
  $('dictationTrans').textContent = w.trans.join('；');

  state.dictationHintLevel = 0;
  $('dictationHint').textContent = '';
  $('dictationInput').value = '';
  $('dictationFeedback').classList.add('hidden');
}

function renderListMode() {
  const container = $('wordListContainer');
  const q = state.listQuery.trim().toLowerCase();
  const base = state.listFilter === 'group' ? getCurrentGroupWords() : state.allWords;

  const filtered = base.filter((w) => {
    if (state.listFilter === 'starred' && !Storage.isInWordbook(w.name)) return false;
    if (state.listFilter === 'unmastered' && Storage.isMastered(w.name)) return false;
    if (!q) return true;
    return w.name.toLowerCase().includes(q) || w.trans.some((t) => t.toLowerCase().includes(q));
  });

  const slice = filtered.slice(0, state.listLimit);
  container.innerHTML = '';

  if (slice.length === 0) {
    container.innerHTML = `<div class="empty-state"><p>没有匹配的单词</p></div>`;
    $('btnLoadMoreList').classList.add('hidden');
    return;
  }

  const frag = document.createDocumentFragment();
  slice.forEach((w) => {
    const row = document.createElement('div');
    row.className = 'word-row';
    const starred = Storage.isInWordbook(w.name);
    const mastered = Storage.isMastered(w.name);
    const phone = state.settings.accent === 'uk' ? w.ukphone : w.usphone;

    row.innerHTML = `
      <div class="word-row-main">
        <div class="word-row-head">
          <span class="word-row-name">${escapeHtml(w.name)}</span>
          <span class="word-row-phone">${phone ? '/' + escapeHtml(phone) + '/' : ''}</span>
        </div>
        <div class="word-row-trans">${escapeHtml(w.trans.join('；'))}</div>
      </div>
      <div class="word-row-actions">
        <button class="row-icon-btn btn-row-spk" title="朗读">🔊</button>
        <button class="row-icon-btn btn-row-star ${starred ? 'starred' : ''}" title="生词本">${starred ? '★' : '☆'}</button>
        <button class="row-icon-btn btn-row-master ${mastered ? 'mastered' : ''}" title="已掌握">✓</button>
      </div>
    `;

    const speakIt = () => {
      Storage.recordRead();
      updateStatsUI();
      speech.speakWord(w.name, { accent: state.settings.accent, rate: state.settings.rate, repeat: 1 });
    };

    row.querySelector('.word-row-main').addEventListener('click', speakIt);
    row.querySelector('.btn-row-spk').addEventListener('click', speakIt);

    row.querySelector('.btn-row-star').addEventListener('click', (e) => {
      const added = Storage.toggleWordbook(w, state.currentDictId);
      e.currentTarget.classList.toggle('starred', added);
      e.currentTarget.textContent = added ? '★' : '☆';
      showToast(added ? `已收藏 ${w.name}` : `已移出生词本`);
    });

    row.querySelector('.btn-row-master').addEventListener('click', (e) => {
      const m = Storage.toggleMastered(w.name);
      e.currentTarget.classList.toggle('mastered', m);
    });

    frag.appendChild(row);
  });

  container.appendChild(frag);
  $('btnLoadMoreList').classList.toggle('hidden', filtered.length <= state.listLimit);
  $('btnLoadMoreList').textContent = `加载更多（已显示 ${slice.length} / ${filtered.length}）`;
}

function escapeHtml(str) {
  return String(str || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

// ==================== AUTO-PLAY (磨耳朵) ====================
function stopAutoPlay() {
  state.isAutoPlaying = false;
  state.autoPlayToken += 1;
  speech.stop();
  if (state.mode === 'listen') renderListenMode();
}

async function startAutoPlay() {
  if (state.allWords.length === 0) return;
  state.isAutoPlaying = true;
  const token = ++state.autoPlayToken;
  renderListenMode();

  while (state.isAutoPlaying && token === state.autoPlayToken) {
    const grp = getCurrentGroupWords();
    const w = getCurrentWord();
    if (!w || grp.length === 0) break;

    renderListenMode();
    Storage.recordRead();
    updateStatsUI();

    const ok = await speech.speakWord(w.name, {
      accent: state.settings.accent,
      rate: state.settings.rate,
      repeat: state.settings.repeatCount,
    });
    if (!ok || !state.isAutoPlaying || token !== state.autoPlayToken) break;

    if (state.settings.speakChinese && w.trans.length > 0) {
      await speech.speakChinese(w.trans[0], state.settings.rate);
      if (!state.isAutoPlaying || token !== state.autoPlayToken) break;
    }

    await new Promise((r) => setTimeout(r, state.settings.intervalMs));
    if (!state.isAutoPlaying || token !== state.autoPlayToken) break;

    if (state.settings.shuffle && grp.length > 1) {
      let nextIdx = state.wordIndex;
      while (nextIdx === state.wordIndex) {
        nextIdx = Math.floor(Math.random() * grp.length);
      }
      state.wordIndex = nextIdx;
    } else {
      state.wordIndex = (state.wordIndex + 1) % grp.length;
    }
    Storage.saveProgress(state.currentDictId, state.groupIndex, state.wordIndex);
    updateProgressBar();
  }
}

// ==================== NAVIGATION ====================
function stepWord(delta, speak = true) {
  const grp = getCurrentGroupWords();
  if (grp.length === 0) return;
  let next = state.wordIndex + delta;
  if (next >= grp.length) {
    if (state.groupIndex + 1 < getGroupCount()) {
      state.groupIndex += 1;
      state.wordIndex = 0;
      renderGroupSelector();
      showToast(`已进入第 ${state.groupIndex + 1} 组`);
    } else {
      state.wordIndex = 0;
      showToast('已回到本组第 1 个单词');
    }
  } else if (next < 0) {
    if (state.groupIndex > 0) {
      state.groupIndex -= 1;
      renderGroupSelector();
      state.wordIndex = getCurrentGroupWords().length - 1;
    } else {
      state.wordIndex = grp.length - 1;
    }
  } else {
    state.wordIndex = next;
  }

  Storage.saveProgress(state.currentDictId, state.groupIndex, state.wordIndex);
  renderCurrentView();
  if (speak && (state.settings.autoSpeakOnNext || state.mode === 'dictation')) {
    speakCurrentWord();
  }
}

function setMode(newMode) {
  if (state.mode === 'listen' && newMode !== 'listen') {
    stopAutoPlay();
  }
  state.mode = newMode;
  document.querySelectorAll('.tab-btn, .mnav-btn[data-mode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mode === newMode);
  });
  renderCurrentView();
  if (newMode === 'dictation' && getCurrentWord()) {
    speakCurrentWord();
    setTimeout(() => $('dictationInput')?.focus(), 100);
  }
}

// ==================== DICTIONARY LOADING & MODAL ====================
async function selectDictionary(dictId) {
  stopAutoPlay();
  speech.stop();
  setLoading(true, '正在加载词库...');
  try {
    const meta = dictManager.getById(dictId);
    const words = await dictManager.loadWords(dictId, (msg) => setLoading(true, msg));
    state.currentDictId = dictId;
    state.allWords = words;

    const saved = Storage.getDictState(dictId);
    const maxGroup = Math.max(0, getGroupCount() - 1);
    state.groupIndex = Math.min(saved.groupIndex || 0, maxGroup);
    state.wordIndex = Math.min(saved.wordIndex || 0, Math.max(0, getCurrentGroupWords().length - 1));
    Storage.saveProgress(dictId, state.groupIndex, state.wordIndex);

    $('currentDictName').textContent = meta?.name || dictId;
    $('currentDictCount').textContent = `${words.length}词`;
    renderGroupSelector();
    renderCurrentView();
  } catch (err) {
    showToast(err.message || '加载词库失败', 3500);
  } finally {
    setLoading(false);
  }
}

function openDictModal() {
  $('modalDicts').classList.remove('hidden');
  renderDictModal();
}

function renderDictModal() {
  const categories = ['推荐', '我的词本', '离线可用', '中国考试', '国际考试', '青少年英语', '代码练习', '全部'];
  const tabsEl = $('dictCategoryTabs');
  tabsEl.innerHTML = '';
  categories.forEach((cat) => {
    const btn = document.createElement('button');
    btn.className = `filter-pill ${state.dictCategory === cat ? 'active' : ''}`;
    btn.textContent = cat;
    btn.addEventListener('click', () => {
      state.dictCategory = cat;
      renderDictModal();
    });
    tabsEl.appendChild(btn);
  });

  const q = state.dictQuery.trim().toLowerCase();
  const virtuals = [dictManager.getById('__wordbook__'), dictManager.getById('__mistakes__')];
  const recommendedIds = new Set(['cet4', 'cet6', 'kaoyan', 'ielts', 'toefl', 'gre', 'gaokao3500', 'zhongkao', 'bec_2', 'tem4', 'tem8', 'nce1', 'nce2', 'nce3', 'nce4']);

  let items = [];
  if (q) {
    items = [...virtuals, ...dictManager.catalog].filter((d) => {
      const tagsArr = Array.isArray(d.tags) ? d.tags : d.tags ? [String(d.tags)] : [];
      return (
        d.name.toLowerCase().includes(q) ||
        (d.description || '').toLowerCase().includes(q) ||
        (d.category || '').toLowerCase().includes(q) ||
        tagsArr.some((t) => t.toLowerCase().includes(q))
      );
    });
  } else if (state.dictCategory === '我的词本') {
    items = virtuals;
  } else if (state.dictCategory === '推荐') {
    items = [
      ...virtuals,
      ...dictManager.catalog.filter((d) => recommendedIds.has(d.id) || d.local),
    ];
  } else if (state.dictCategory === '离线可用') {
    items = [...virtuals, ...dictManager.catalog.filter((d) => d.cached || d.local)];
  } else if (state.dictCategory === '全部') {
    items = [...virtuals, ...dictManager.catalog];
  } else {
    items = dictManager.catalog.filter((d) => d.category === state.dictCategory);
  }

  const grid = $('dictGrid');
  grid.innerHTML = '';
  if (items.length === 0) {
    grid.innerHTML = `<p style="color:var(--text-muted);padding:12px;">未找到匹配的词库</p>`;
    return;
  }

  const frag = document.createDocumentFragment();
  items.slice(0, 150).forEach((d) => {
    const card = document.createElement('button');
    card.className = `dict-card ${d.id === state.currentDictId ? 'active' : ''}`;
    const isOffline = d.local || d.cached;
    card.innerHTML = `
      <div class="dict-card-top">
        <span class="dict-card-name">${escapeHtml(d.name)}</span>
        <span class="dict-badge ${isOffline ? 'offline' : 'cloud'}">${isOffline ? '离线可用' : '云端拉取'}</span>
      </div>
      <div class="dict-card-desc">${escapeHtml(d.description || d.category)}</div>
      <div class="dict-card-meta">${d.length} 词 · ${escapeHtml(d.category)}</div>
    `;
    card.addEventListener('click', () => {
      $('modalDicts').classList.add('hidden');
      selectDictionary(d.id);
    });
    frag.appendChild(card);
  });
  grid.appendChild(frag);
}

// ==================== SETTINGS MODAL ====================
function syncSettingsModalUI() {
  document.querySelectorAll('#setAccentGroup button').forEach((b) => {
    b.classList.toggle('active', b.dataset.accent === state.settings.accent);
  });
  $('setRateRange').value = String(state.settings.rate);
  $('setRateVal').textContent = `${state.settings.rate.toFixed(2).replace(/\.00$/, '.0')}x`;
  document.querySelectorAll('#setRepeatGroup button').forEach((b) => {
    b.classList.toggle('active', Number(b.dataset.repeat) === state.settings.repeatCount);
  });
  document.querySelectorAll('#setGroupSizeGroup button').forEach((b) => {
    b.classList.toggle('active', Number(b.dataset.size) === state.settings.groupSize);
  });
  $('setAutoSpeak').checked = Boolean(state.settings.autoSpeakOnNext);
}

function updateSettings(patch) {
  state.settings = Storage.saveSettings(patch);
  syncSettingsModalUI();
  if ('groupSize' in patch) {
    state.groupIndex = 0;
    state.wordIndex = 0;
    renderGroupSelector();
  }
  renderCurrentView();
}

// ==================== EVENTS & SHORTCUTS ====================
function bindEvents() {
  // Mode tabs (desktop + mobile)
  document.querySelectorAll('.tab-btn, .mnav-btn[data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => setMode(btn.dataset.mode));
  });
  $('btnMobileDicts').addEventListener('click', openDictModal);
  $('btnOpenDicts').addEventListener('click', openDictModal);
  $('btnEmptyOpenDicts').addEventListener('click', openDictModal);

  // Theme toggle
  $('btnTheme').addEventListener('click', () => {
    const next = state.settings.theme === 'dark' ? 'light' : 'dark';
    updateSettings({ theme: next });
    applyTheme(next);
  });

  // Modals close
  document.querySelectorAll('[data-close]').forEach((btn) => {
    btn.addEventListener('click', () => $(btn.dataset.close).classList.add('hidden'));
  });
  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) backdrop.classList.add('hidden');
    });
  });

  // Settings modal
  $('btnSettings').addEventListener('click', () => {
    syncSettingsModalUI();
    $('modalSettings').classList.remove('hidden');
  });

  // Install modal
  $('btnInstallApp').addEventListener('click', () => {
    $('currentOriginText').textContent = window.location.href;
    $('nativeInstallBox').classList.toggle('hidden', !state.deferredInstallPrompt);
    $('modalInstall').classList.remove('hidden');
  });

  $('btnTriggerPWAInstall').addEventListener('click', async () => {
    if (!state.deferredInstallPrompt) return;
    state.deferredInstallPrompt.prompt();
    const { outcome } = await state.deferredInstallPrompt.userChoice;
    if (outcome === 'accepted') {
      showToast('已开始安装到主屏幕！');
      $('modalInstall').classList.add('hidden');
    }
    state.deferredInstallPrompt = null;
    $('nativeInstallBox').classList.add('hidden');
  });

  // Group controls
  $('groupSelect').addEventListener('change', (e) => {
    stopAutoPlay();
    state.groupIndex = Number(e.target.value);
    state.wordIndex = 0;
    Storage.saveProgress(state.currentDictId, state.groupIndex, state.wordIndex);
    renderCurrentView();
  });
  $('btnPrevGroup').addEventListener('click', () => {
    if (state.groupIndex > 0) {
      stopAutoPlay();
      state.groupIndex -= 1;
      state.wordIndex = 0;
      renderGroupSelector();
      renderCurrentView();
    }
  });
  $('btnNextGroup').addEventListener('click', () => {
    if (state.groupIndex + 1 < getGroupCount()) {
      stopAutoPlay();
      state.groupIndex += 1;
      state.wordIndex = 0;
      renderGroupSelector();
      renderCurrentView();
    }
  });

  // Card Mode controls
  $('btnSpeakUS').addEventListener('click', () => speakCurrentWord('us'));
  $('btnSpeakUK').addEventListener('click', () => speakCurrentWord('uk'));
  $('btnSpeakMain').addEventListener('click', () => speakCurrentWord());
  $('cardWord').addEventListener('click', () => speakCurrentWord());
  $('btnPrevWord').addEventListener('click', () => stepWord(-1));
  $('btnNextWord').addEventListener('click', () => stepWord(1));

  $('btnToggleTrans').addEventListener('click', () => {
    updateSettings({ hideTrans: !state.settings.hideTrans });
  });
  $('cardTransHidden').addEventListener('click', () => {
    $('cardTransBox').classList.remove('hidden');
    $('cardTransHidden').classList.add('hidden');
  });

  $('btnStar').addEventListener('click', () => {
    const w = getCurrentWord();
    if (!w) return;
    const added = Storage.toggleWordbook(w, state.currentDictId);
    showToast(added ? `已加入生词本：${w.name}` : `已移出生词本`);
    renderCardMode();
  });

  $('btnMastered').addEventListener('click', () => {
    const w = getCurrentWord();
    if (!w) return;
    const m = Storage.toggleMastered(w.name);
    showToast(m ? `已标记掌握：${w.name}` : `已取消掌握标记`);
    renderCardMode();
  });

  // Touch swipe on word card for mobile
  let touchStartX = 0;
  let touchStartY = 0;
  $('wordCard').addEventListener('touchstart', (e) => {
    touchStartX = e.changedTouches[0].clientX;
    touchStartY = e.changedTouches[0].clientY;
  }, { passive: true });
  $('wordCard').addEventListener('touchend', (e) => {
    const dx = e.changedTouches[0].clientX - touchStartX;
    const dy = e.changedTouches[0].clientY - touchStartY;
    if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      stepWord(dx < 0 ? 1 : -1);
    }
  }, { passive: true });

  // Listen Mode controls
  $('btnListenPlay').addEventListener('click', () => {
    if (state.isAutoPlaying) stopAutoPlay();
    else startAutoPlay();
  });
  $('btnListenPrev').addEventListener('click', () => {
    const wasPlaying = state.isAutoPlaying;
    stopAutoPlay();
    stepWord(-1, !wasPlaying);
    if (wasPlaying) startAutoPlay();
  });
  $('btnListenNext').addEventListener('click', () => {
    const wasPlaying = state.isAutoPlaying;
    stopAutoPlay();
    stepWord(1, !wasPlaying);
    if (wasPlaying) startAutoPlay();
  });
  $('btnListenShuffle').addEventListener('click', () => {
    updateSettings({ shuffle: !state.settings.shuffle });
    showToast(state.settings.shuffle ? '已开启随机连播' : '已切换顺序连播');
  });
  $('btnListenStar').addEventListener('click', () => {
    const w = getCurrentWord();
    if (!w) return;
    const added = Storage.toggleWordbook(w, state.currentDictId);
    showToast(added ? `已收藏 ${w.name}` : '已取消收藏');
    renderListenMode();
  });

  $('listenRateGroup').addEventListener('click', (e) => {
    if (e.target.dataset.rate) updateSettings({ rate: Number(e.target.dataset.rate) });
  });
  $('listenRepeatGroup').addEventListener('click', (e) => {
    if (e.target.dataset.repeat) updateSettings({ repeatCount: Number(e.target.dataset.repeat) });
  });
  $('listenIntervalGroup').addEventListener('click', (e) => {
    if (e.target.dataset.interval) updateSettings({ intervalMs: Number(e.target.dataset.interval) });
  });
  $('chkSpeakChinese').addEventListener('change', (e) => {
    updateSettings({ speakChinese: e.target.checked });
  });

  // Dictation Mode controls
  $('btnDictationSpeak').addEventListener('click', () => speakCurrentWord());
  $('btnDictationHint').addEventListener('click', () => {
    const w = getCurrentWord();
    if (!w) return;
    state.dictationHintLevel = Math.min(w.name.length, state.dictationHintLevel + 2);
    const revealed = w.name.slice(0, state.dictationHintLevel);
    const masked = '_'.repeat(Math.max(0, w.name.length - state.dictationHintLevel));
    $('dictationHint').textContent = revealed + masked;
    $('dictationInput').focus();
  });
  $('btnDictationReveal').addEventListener('click', () => {
    const w = getCurrentWord();
    if (!w) return;
    $('dictationHint').textContent = w.name;
    Storage.addMistake(w, state.currentDictId);
    $('dictationInput').focus();
  });
  $('dictationForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const w = getCurrentWord();
    if (!w) return;
    const ans = $('dictationInput').value.trim();
    if (!ans) {
      speakCurrentWord();
      return;
    }
    const fb = $('dictationFeedback');
    fb.classList.remove('hidden', 'ok', 'err');
    if (ans.toLowerCase() === w.name.toLowerCase()) {
      state.dictationRight += 1;
      fb.classList.add('ok');
      fb.textContent = `✅ 拼写正确：${w.name}`;
      Storage.removeMistake(w.name);
      setTimeout(() => {
        stepWord(1, true);
        $('dictationInput').focus();
      }, 750);
    } else {
      state.dictationWrong += 1;
      Storage.addMistake(w, state.currentDictId);
      fb.classList.add('err');
      fb.textContent = `❌ 正确答案：${w.name}（已记入错题本）`;
      $('dictationScore').textContent = `正确 ${state.dictationRight} · 错误 ${state.dictationWrong}`;
      speakCurrentWord();
    }
  });

  // List Mode controls
  $('listSearch').addEventListener('input', (e) => {
    state.listQuery = e.target.value;
    state.listLimit = 60;
    renderListMode();
  });
  $('listFilters').addEventListener('click', (e) => {
    if (!e.target.dataset.filter) return;
    state.listFilter = e.target.dataset.filter;
    state.listLimit = 60;
    document.querySelectorAll('#listFilters .filter-pill').forEach((b) => {
      b.classList.toggle('active', b.dataset.filter === state.listFilter);
    });
    renderListMode();
  });
  $('btnLoadMoreList').addEventListener('click', () => {
    state.listLimit += 80;
    renderListMode();
  });

  // Dict modal search
  $('dictSearchInput').addEventListener('input', (e) => {
    state.dictQuery = e.target.value;
    renderDictModal();
  });

  // Settings modal bindings
  $('setAccentGroup').addEventListener('click', (e) => {
    if (e.target.dataset.accent) updateSettings({ accent: e.target.dataset.accent });
  });
  $('setRateRange').addEventListener('input', (e) => {
    updateSettings({ rate: Number(e.target.value) });
  });
  $('setRepeatGroup').addEventListener('click', (e) => {
    if (e.target.dataset.repeat) updateSettings({ repeatCount: Number(e.target.dataset.repeat) });
  });
  $('setGroupSizeGroup').addEventListener('click', (e) => {
    if (e.target.dataset.size) updateSettings({ groupSize: Number(e.target.dataset.size) });
  });
  $('setAutoSpeak').addEventListener('change', (e) => {
    updateSettings({ autoSpeakOnNext: e.target.checked });
  });

  // Export / Import JSON backup
  $('btnExportData').addEventListener('click', () => {
    const blob = new Blob([Storage.exportAll()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wordread-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('已导出学习数据备份');
  });

  $('inputImportData').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      Storage.importAll(text);
      state.settings = Storage.getSettings();
      applyTheme(state.settings.theme);
      updateStatsUI();
      showToast('备份恢复成功！');
      renderCurrentView();
    } catch {
      showToast('备份文件格式不正确', 3000);
    }
    e.target.value = '';
  });

  // Keyboard shortcuts (desktop)
  window.addEventListener('keydown', (e) => {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (!$('modalDicts').classList.contains('hidden')) return;

    if (e.code === 'ArrowRight') {
      e.preventDefault();
      stepWord(1);
    } else if (e.code === 'ArrowLeft') {
      e.preventDefault();
      stepWord(-1);
    } else if (e.code === 'Space' || e.key.toLowerCase() === 'r') {
      e.preventDefault();
      speakCurrentWord();
    } else if (e.key.toLowerCase() === 'h' && state.mode === 'card') {
      updateSettings({ hideTrans: !state.settings.hideTrans });
    } else if (e.key.toLowerCase() === 's' && state.mode === 'card') {
      $('btnStar').click();
    }
  });

  // PWA install prompt event
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    state.deferredInstallPrompt = e;
    $('nativeInstallBox').classList.remove('hidden');
  });
}

// ==================== INIT ====================
async function init() {
  applyTheme(state.settings.theme);
  updateStatsUI();
  bindEvents();

  // Register PWA Service Worker
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  setLoading(true, '正在初始化全量词库目录...');
  try {
    await dictManager.loadCatalog();
    await selectDictionary(state.currentDictId);
  } catch (err) {
    setLoading(false);
    showToast('初始化失败，请确认通过本地服务或 HTTP 访问', 4000);
    console.error(err);
  }
}

init();
