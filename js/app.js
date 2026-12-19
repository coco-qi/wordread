import { Storage, formatDateKey } from './storage.js';
import { DictManager } from './dictManager.js';
import { SpeechEngine } from './speech.js';
import { SCENARIOS, AI_PROVIDERS, analyzeOffline, analyzeWithAI, buildWordDiffHtml, SpeechRecognizer } from './chatCoach.js';
import { fetchWordExamples } from './examples.js';
import { HS_ENGLISH_READINGS, EXTRACURRICULAR_BOOKS } from './readingData.js';
import { generateStemProblem, solveQuadraticCalc, solveOhmCalc } from './stemLab.js';
import {
  BUILTIN_FULL_BOOKS,
  GITHUB_CLOUD_BOOKS,
  getImportedBooks,
  saveImportedBook,
  deleteImportedBook,
  getBookProgress,
  saveBookProgress,
  parseTxtFileToBook,
  downloadCloudBook,
  getReaderPrefs,
  saveReaderPrefs,
} from './bookStore.js';

const dictManager = new DictManager();
const speech = new SpeechEngine();
const recognizer = new SpeechRecognizer();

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
  // Dedicated Library Selector (Stage -> Grade -> Edition)
  prevStudyMode: 'card',
  libStage: 'elementary', // 'elementary' | 'junior' | 'high' | 'college' | 'pro' | 'mine'
  libGrade: 'all',
  libEdition: 'all',
  dictQuery: '',
  // Chat / AI Coach mode
  chatScenarioId: 'free',
  chatMessages: [],
  chatSending: false,
  chatCallMode: false,
  chatTargetWords: [],
  chatUsedTargets: new Set(),
  aiConfig: Storage.getAIConfig(),
  // Quiz mode
  quizType: 'en2zh', // 'en2zh' | 'audio2en'
  quizCombo: 0,
  quizLocked: false,
  // Reading Hall (HS English Reading + Full Books + K12 Classic Guides)
  readingSection: 'english', // 'english' | 'fullbooks' | 'books'
  bookStageFilter: 'all',
  activeArticleId: null,
  activeBookId: null,
  activeFullBookId: null,
  fullBookChapterIdx: 0,
  readerPrefs: getReaderPrefs(),
  fullBookShowZh: true,
  importedBooks: [],
  readingShowZh: false,
  // STEM Practice Lab
  stemSubject: 'all', // 'all' | 'math' | 'physics' | 'chemistry' | 'calc'
  stemProblem: null,
  stemStreak: 0,
  stemAnswered: false,
  // Examples panel
  examplesOpen: false,
  lastStepDir: 0,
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

const THEME_ORDER = ['light', 'dark', 'sage', 'paper'];
const THEME_ICONS = { light: '☀️', dark: '🌙', sage: '🌿', paper: '📜' };
const THEME_NAMES = { light: '极简白', dark: '暗夜蓝', sage: '莫兰迪绿', paper: '暖纸护眼' };

function applyTheme(theme) {
  const valid = THEME_ORDER.includes(theme) ? theme : 'light';
  document.documentElement.setAttribute('data-theme', valid);
  $('btnTheme').textContent = THEME_ICONS[valid];
  $('btnTheme').title = `当前主题：${THEME_NAMES[valid]}（点击切换）`;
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
  const dueCount = Storage.getDueSRSWords().length;
  $('statDueCount').textContent = dueCount;
  $('btnDueReview').classList.toggle('hidden', dueCount === 0);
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

function isChineseSubject() {
  const meta = dictManager.getById(state.currentDictId);
  return meta?.language === 'zh';
}

function isPoeticSubject() {
  return ['cn_poetry', 'hs_chinese'].includes(state.currentDictId);
}

function isStemSubject() {
  return ['subj_math', 'subj_physics', 'subj_chemistry'].includes(state.currentDictId);
}

function speakCurrentWord(overrideAccent = null, countStat = true) {
  const w = getCurrentWord();
  if (!w) return;
  const accent = overrideAccent || state.settings.accent;
  const isZh = isChineseSubject();
  if (countStat) {
    Storage.recordRead();
    updateStatsUI();
  }
  const titleEl = $('cardWord');
  const waveEl = $('cardWave');
  const speakText = isZh ? `${w.name}。${w.trans[0] || ''}` : w.name;
  speech.speakWord(speakText, {
    lang: isZh ? 'zh' : 'en',
    accent,
    rate: state.settings.rate,
    repeat: overrideAccent ? 1 : state.settings.repeatCount,
    poetic: isPoeticSubject(),
    onStateChange: (active) => {
      if (titleEl) titleEl.classList.toggle('speaking', active);
      if (waveEl) waveEl.classList.toggle('active', active);
    },
  });
}

// ==================== RENDER VIEWS ====================
function renderCurrentView() {
  const isChat = state.mode === 'chat';
  const isLibrary = state.mode === 'library';
  const isReading = state.mode === 'reading';
  const isStem = state.mode === 'stem';
  const hideSubbar = isChat || isLibrary || isReading || isStem;
  document.querySelector('.subbar')?.classList.toggle('hidden', hideSubbar);
  document.querySelector('.progress-track')?.classList.toggle('hidden', hideSubbar);

  const hasWords = state.allWords.length > 0;
  $('emptyState').classList.toggle('hidden', hideSubbar || hasWords);

  const views = {
    card: $('viewCard'),
    listen: $('viewListen'),
    dictation: $('viewDictation'),
    list: $('viewList'),
    chat: $('viewChat'),
    quiz: $('viewQuiz'),
    library: $('viewLibrary'),
    reading: $('viewReading'),
    stem: $('viewStem'),
  };

  Object.entries(views).forEach(([k, el]) => {
    if (!el) return;
    if (['chat', 'library', 'reading', 'stem'].includes(k)) {
      el.classList.toggle('hidden', state.mode !== k);
    } else {
      el.classList.toggle('hidden', !hasWords || state.mode !== k);
    }
  });

  if (isChat) { renderChatView(); return; }
  if (isLibrary) { renderLibraryView(); return; }
  if (isReading) { renderReadingView(); return; }
  if (isStem) { renderStemView(); return; }

  if (!hasWords) {
    if (state.currentDictId === '__srs_due__') {
      $('emptyTitle').textContent = '🎉 今日待复习已全部清空！';
      $('emptyDesc').textContent = '继续在卡片跟读中点「不认识 / 模糊 / 认识」，系统会按艾宾浩斯曲线自动安排下次复习。';
    } else if (state.currentDictId === '__wordbook__') {
      $('emptyTitle').textContent = '生词本还是空的';
      $('emptyDesc').textContent = '在任意词库中点击「☆ 生词」即可收藏到这里集中朗读。';
    } else if (state.currentDictId === '__mistakes__') {
      $('emptyTitle').textContent = '太棒了，暂无错题';
      $('emptyDesc').textContent = '在「听写拼写」或「速测」中答错的单词会自动收录到这里。';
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
  if (state.mode === 'quiz') renderQuizMode();
  if (state.mode === 'list') renderListMode();
}

function renderCardMode() {
  const grp = getCurrentGroupWords();
  const w = getCurrentWord();
  if (!w) return;

  // Trigger smooth slide animation when stepping
  if (state.lastStepDir !== 0) {
    const cardEl = $('wordCard');
    cardEl.classList.remove('card-anim-next', 'card-anim-prev');
    void cardEl.offsetWidth;
    cardEl.classList.add(state.lastStepDir > 0 ? 'card-anim-next' : 'card-anim-prev');
    state.lastStepDir = 0;
  }

  // Collapse examples panel on word change
  state.examplesOpen = false;
  $('examplesPanel').classList.add('hidden');
  $('examplesPanel').innerHTML = '';
  $('btnToggleExamples').textContent = '📖 权威例句与同义词 ▾';

  const isZh = isChineseSubject();
  const cardEl = $('wordCard');
  cardEl.classList.toggle('literary-mode', isPoeticSubject() || state.currentDictId === 'cn_idioms');
  cardEl.classList.toggle('stem-mode', isStemSubject());

  $('cardIndex').textContent = `${state.wordIndex + 1} / ${grp.length}`;
  $('cardWord').textContent = w.name;
  if (isZh) {
    $('btnSpeakUS').querySelector('.accent-tag').textContent = '考点';
    $('cardUSPhone').textContent = w.usphone || '学科记忆卡';
    $('btnSpeakUK').classList.add('hidden');
    document.querySelector('.examples-wrap')?.classList.add('hidden');
  } else {
    $('btnSpeakUS').querySelector('.accent-tag').textContent = '美';
    $('cardUSPhone').textContent = w.usphone ? `/${w.usphone}/` : '美音';
    $('cardUKPhone').textContent = w.ukphone ? `/${w.ukphone}/` : '英音';
    $('btnSpeakUK').classList.remove('hidden');
    document.querySelector('.examples-wrap')?.classList.remove('hidden');
  }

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
      const isZh = isChineseSubject();
      speech.speakWord(isZh ? `${w.name}。${w.trans[0] || ''}` : w.name, {
        lang: isZh ? 'zh' : 'en',
        accent: state.settings.accent,
        rate: state.settings.rate,
        repeat: 1,
      });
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

// ==================== AI ENGLISH CHAT & CORRECTION ====================
function pickChatTargetWords() {
  const pool = getCurrentGroupWords().length >= 3 ? getCurrentGroupWords() : state.allWords;
  const copy = [...pool];
  const picked = [];
  while (picked.length < 3 && copy.length > 0) {
    const idx = Math.floor(Math.random() * copy.length);
    picked.push(copy.splice(idx, 1)[0]);
  }
  state.chatTargetWords = picked;
  state.chatUsedTargets = new Set();
}

function renderChatVocabBar() {
  const bar = $('chatVocabBar');
  if (!bar) return;
  if (state.chatScenarioId !== 'vocab') {
    bar.classList.add('hidden');
    return;
  }
  if (state.chatTargetWords.length === 0) pickChatTargetWords();
  bar.classList.remove('hidden');
  bar.innerHTML = `<span style="font-weight:700;color:var(--primary);">🎯 目标词（点击朗读）：</span>`;
  state.chatTargetWords.forEach((w) => {
    const used = state.chatUsedTargets.has(w.name.toLowerCase());
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = `vocab-target-chip ${used ? 'used' : ''}`;
    chip.textContent = `${used ? '✓ ' : ''}${w.name}`;
    chip.title = w.trans.join('；');
    chip.addEventListener('click', () => {
      speech.speakWord(w.name, { accent: state.settings.accent, rate: state.settings.rate, repeat: 1 });
      showToast(`${w.name}：${w.trans[0] || ''}`, 2400);
    });
    bar.appendChild(chip);
  });
  const refreshBtn = document.createElement('button');
  refreshBtn.type = 'button';
  refreshBtn.className = 'msg-mini-btn';
  refreshBtn.textContent = '换一组';
  refreshBtn.addEventListener('click', () => {
    pickChatTargetWords();
    renderChatVocabBar();
  });
  bar.appendChild(refreshBtn);
}

function initChatScenario(scenarioId) {
  state.chatScenarioId = scenarioId;
  if (scenarioId === 'vocab') pickChatTargetWords();
  const sc = SCENARIOS.find((s) => s.id === scenarioId) || SCENARIOS[0];
  state.chatMessages = [
    {
      role: 'tutor',
      text: sc.opening,
      zh: sc.openingZh,
      showZh: false,
    },
  ];
  renderChatView();
}

function updateChatAIBadge() {
  const hasKey = Boolean((state.aiConfig.apiKey || '').trim());
  const btn = $('btnChatAIConfig');
  if (!btn) return;
  btn.textContent = hasKey ? `🤖 AI外教 (${AI_PROVIDERS[state.aiConfig.provider]?.label || '已接入'})` : '🤖 离线纠错 · 点此配AI';
  btn.classList.toggle('mastered', hasKey);
}

function renderChatView() {
  if (state.chatMessages.length === 0) {
    initChatScenario(state.chatScenarioId);
    return;
  }

  // Render scenario tabs
  const tabsEl = $('chatScenarioTabs');
  tabsEl.innerHTML = '';
  SCENARIOS.forEach((sc) => {
    const btn = document.createElement('button');
    btn.className = `filter-pill ${state.chatScenarioId === sc.id ? 'active' : ''}`;
    btn.textContent = sc.name;
    btn.addEventListener('click', () => {
      if (state.chatScenarioId !== sc.id) {
        initChatScenario(sc.id);
        showToast(`已切换场景：${sc.name}`);
      }
    });
    tabsEl.appendChild(btn);
  });

  updateChatAIBadge();
  renderChatVocabBar();
  $('btnChatCallMode')?.classList.toggle('mastered', state.chatCallMode);
  if ($('btnChatCallMode')) {
    $('btnChatCallMode').textContent = state.chatCallMode ? '📞 连续通话中' : '📞 连续通话';
  }

  const feed = $('chatMessages');
  feed.innerHTML = '';

  state.chatMessages.forEach((msg, idx) => {
    if (msg.role === 'user') {
      const row = document.createElement('div');
      row.className = 'msg-row user';
      row.innerHTML = `<div class="msg-bubble">${escapeHtml(msg.text)}</div>`;
      feed.appendChild(row);
    } else if (msg.role === 'correction') {
      const c = msg.data;
      const card = document.createElement('div');
      card.className = `correction-card ${c.isCorrect ? 'perfect' : ''}`;
      card.innerHTML = `
        <div class="corr-head ${c.isCorrect ? 'ok' : 'err'}">
          <span>${c.isCorrect ? '✅ 语法正确，表达很棒！' : '🛠️ 发现可改进之处（已帮你改正）'}</span>
          <button class="msg-mini-btn btn-save-corr">☆ 收藏错句</button>
        </div>
        ${
          !c.isCorrect
            ? `<div class="corr-line">
                 <div>
                   <span class="corr-label">🔍 逐词修改对比（红删绿改）</span>
                   <div>${buildWordDiffHtml(c.original, c.corrected)}</div>
                 </div>
               </div>
               <div class="corr-line">
                 <div>
                   <span class="corr-label">✅ 更正后的正确说法</span>
                   <span class="corr-text-fixed">${escapeHtml(c.corrected)}</span>
                 </div>
                 <button class="row-icon-btn btn-spk-fixed" title="朗读正确句">🔊</button>
               </div>`
            : ''
        }
        ${
          c.native && c.native.toLowerCase() !== c.corrected.toLowerCase()
            ? `<div class="corr-line">
                 <div>
                   <span class="corr-label">✨ 更地道的母语说法</span>
                   <span class="corr-text-native">${escapeHtml(c.native)}</span>
                 </div>
                 <button class="row-icon-btn btn-spk-native" title="朗读地道句">🔊</button>
               </div>`
            : ''
        }
        <div class="corr-explain">💡 ${escapeHtml(c.explanation)}</div>
      `;

      card.querySelector('.btn-spk-fixed')?.addEventListener('click', () => {
        speech.speakSentence(c.corrected, { accent: state.settings.accent, rate: state.settings.rate });
      });
      card.querySelector('.btn-spk-native')?.addEventListener('click', () => {
        speech.speakSentence(c.native, { accent: state.settings.accent, rate: state.settings.rate });
      });
      card.querySelector('.btn-save-corr')?.addEventListener('click', (e) => {
        const saved = Storage.saveCorrection({
          original: c.original,
          corrected: c.corrected,
          native: c.native,
          explanation: c.explanation,
        });
        e.currentTarget.textContent = '★ 已收藏';
        showToast(saved ? '已收藏到口语错句本' : '该句已在错句本中');
      });
      feed.appendChild(card);
    } else if (msg.role === 'tutor') {
      const row = document.createElement('div');
      row.className = 'msg-row tutor';
      row.innerHTML = `
        <div class="msg-bubble">
          <div>${escapeHtml(msg.text)}</div>
          ${msg.showZh && msg.zh ? `<div class="msg-zh">${escapeHtml(msg.zh)}</div>` : ''}
          <div class="msg-tutor-actions">
            <button class="msg-mini-btn btn-tutor-spk">🔊 朗读</button>
            ${msg.zh ? `<button class="msg-mini-btn btn-tutor-zh">${msg.showZh ? '隐藏翻译' : '译 中文'}</button>` : ''}
          </div>
        </div>
      `;
      row.querySelector('.btn-tutor-spk').addEventListener('click', () => {
        speech.speakSentence(msg.text, { accent: state.settings.accent, rate: state.settings.rate });
      });
      row.querySelector('.btn-tutor-zh')?.addEventListener('click', () => {
        state.chatMessages[idx].showZh = !state.chatMessages[idx].showZh;
        renderChatView();
      });
      feed.appendChild(row);
    }
  });

  if (state.chatSending) {
    const typing = document.createElement('div');
    typing.className = 'msg-row tutor';
    typing.innerHTML = `<div class="msg-bubble" style="color:var(--text-muted);">Emma 正在分析你的表达并准备回复...</div>`;
    feed.appendChild(typing);
  }

  feed.scrollTop = feed.scrollHeight;
}

async function sendChatMessage(rawText) {
  const text = (rawText || '').trim();
  if (!text || state.chatSending) return;

  $('chatInput').value = '';
  state.chatMessages.push({ role: 'user', text });
  state.chatSending = true;
  renderChatView();

  const hasKey = Boolean((state.aiConfig.apiKey || '').trim());
  const userTurns = state.chatMessages.filter((m) => m.role === 'user').length - 1;

  let result = null;
  try {
    if (hasKey) {
      result = await analyzeWithAI(text, state.chatScenarioId, state.chatMessages, state.aiConfig);
    } else {
      await new Promise((r) => setTimeout(r, 260));
      result = analyzeOffline(text, state.chatScenarioId, userTurns);
    }
  } catch (err) {
    showToast(`AI 接口调用失败，已自动切回离线纠错：${err.message}`, 3600);
    result = analyzeOffline(text, state.chatScenarioId, userTurns);
  }

  state.chatSending = false;
  // Track target vocab usage in vocab scenario
  if (state.chatScenarioId === 'vocab') {
    const lower = text.toLowerCase();
    state.chatTargetWords.forEach((w) => {
      if (lower.includes(w.name.toLowerCase())) {
        state.chatUsedTargets.add(w.name.toLowerCase());
      }
    });
  }

  state.chatMessages.push({ role: 'correction', data: result });
  state.chatMessages.push({
    role: 'tutor',
    text: result.reply,
    zh: result.replyZh,
    showZh: false,
  });
  Storage.recordRead('chat');
  updateStatsUI();
  renderChatView();

  if (state.aiConfig.autoSpeakReply || state.chatCallMode) {
    await speech.speakSentence(result.reply, { accent: state.settings.accent, rate: state.settings.rate });
    if (state.chatCallMode && state.mode === 'chat' && !recognizer.listening) {
      startChatMic();
    }
  }
}

// ==================== QUIZ MODE (四选一速测) ====================
function renderQuizMode() {
  const grp = getCurrentGroupWords();
  const w = getCurrentWord();
  if (!w || grp.length === 0) return;

  state.quizLocked = false;
  $('quizCombo').textContent = `🔥 连击 ${state.quizCombo}`;
  $('quizFeedback').classList.add('hidden');
  document.querySelectorAll('#quizTypeGroup button').forEach((b) => {
    b.classList.toggle('active', b.dataset.qtype === state.quizType);
  });

  const isAudio = state.quizType === 'audio2en';
  $('quizPromptWord').textContent = isAudio ? '🎧 听发音选出正确单词' : w.name;

  // Build 3 distractors from allWords
  const pool = state.allWords.filter((item) => item.name.toLowerCase() !== w.name.toLowerCase());
  const distractors = [];
  const used = new Set([w.name.toLowerCase()]);
  while (distractors.length < 3 && pool.length > distractors.length) {
    const cand = pool[Math.floor(Math.random() * pool.length)];
    if (!used.has(cand.name.toLowerCase())) {
      used.add(cand.name.toLowerCase());
      distractors.push(cand);
    }
  }
  const choices = [w, ...distractors].sort(() => Math.random() - 0.5);

  const box = $('quizOptions');
  box.innerHTML = '';
  choices.forEach((choice) => {
    const btn = document.createElement('button');
    btn.className = 'quiz-opt-btn';
    btn.textContent = isAudio ? `${choice.name}` : (choice.trans.join('；') || choice.name);
    btn.addEventListener('click', () => {
      if (state.quizLocked) return;
      state.quizLocked = true;
      const isRight = choice.name.toLowerCase() === w.name.toLowerCase();
      const fb = $('quizFeedback');
      fb.classList.remove('hidden', 'ok', 'err');

      box.querySelectorAll('button').forEach((b, i) => {
        b.disabled = true;
        if (choices[i].name.toLowerCase() === w.name.toLowerCase()) b.classList.add('correct');
      });

      if (isRight) {
        state.quizCombo += 1;
        Storage.updateQuizBestStreak(state.quizCombo);
        Storage.recordRead('word');
        Storage.rateWordSRS(w, 'good');
        updateStatsUI();
        fb.classList.add('ok');
        fb.textContent = `✅ 答对了！${w.name} — ${w.trans[0] || ''}`;
        setTimeout(() => stepWord(1, true), 700);
      } else {
        btn.classList.add('wrong');
        state.quizCombo = 0;
        Storage.addMistake(w, state.currentDictId);
        Storage.rateWordSRS(w, 'again');
        updateStatsUI();
        fb.classList.add('err');
        fb.textContent = `❌ 正确答案：${w.name}（${w.trans[0] || ''}），已加入错题本与待复习`;
        setTimeout(() => stepWord(1, true), 1500);
      }
      $('quizCombo').textContent = `🔥 连击 ${state.quizCombo}`;
    });
    box.appendChild(btn);
  });

  if (isAudio) {
    speakCurrentWord(null, false);
  }
}

// ==================== LEARNING DASHBOARD & HEATMAP ====================
function openDashboardModal() {
  const stats = Storage.getStats();
  const masteredCount = Object.keys(Storage.getMasteredMap()).length;
  const dueCount = Storage.getDueSRSWords().length;
  const wordbookCount = Storage.getWordbook().length;
  const hm = Storage.getHeatmap();

  // Build 70-day (10-week) heatmap grid
  const cells = [];
  const today = new Date();
  for (let i = 69; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const key = formatDateKey(d);
    const cnt = hm[key] || 0;
    const lvl = cnt === 0 ? '' : cnt < 5 ? 'l1' : cnt < 15 ? 'l2' : cnt < 35 ? 'l3' : 'l4';
    cells.push(`<div class="hm-cell ${lvl}" title="${key}：学习 ${cnt} 次"></div>`);
  }

  const badges = [
    { icon: '🌱', name: '初露锋芒 (学习≥10次)', ok: stats.totalReadCount >= 10 },
    { icon: '🔥', name: '连续打卡 3 天', ok: stats.streakDays >= 3 },
    { icon: '💯', name: '百词斩将 (累计≥100)', ok: stats.totalReadCount >= 100 },
    { icon: '🎙️', name: '口语开口达人', ok: (stats.chatCount || 0) >= 3 },
    { icon: '⚡', name: '速测 5 连击', ok: (stats.quizBestStreak || 0) >= 5 },
    { icon: '🏆', name: '词汇大师 (掌握≥50)', ok: masteredCount >= 50 },
  ];

  $('dashboardBody').innerHTML = `
    <div class="kpi-grid">
      <div class="kpi-box"><div class="kpi-val">${stats.todayReadCount}</div><div class="kpi-lbl">今日学习次数</div></div>
      <div class="kpi-box"><div class="kpi-val">${stats.streakDays} 天</div><div class="kpi-lbl">连续打卡</div></div>
      <div class="kpi-box"><div class="kpi-val">${masteredCount}</div><div class="kpi-lbl">已掌握单词</div></div>
      <div class="kpi-box"><div class="kpi-val">${dueCount}</div><div class="kpi-lbl">待复习词数</div></div>
    </div>
    <div class="heatmap-wrap">
      <div style="display:flex;justify-content:space-between;font-size:0.82rem;font-weight:700;">
        <span>📅 近 70 天学习热力图</span>
        <span style="color:var(--text-muted);font-weight:500;">累计 ${stats.totalReadCount} 次 · 生词本 ${wordbookCount} 词</span>
      </div>
      <div class="heatmap-grid">${cells.join('')}</div>
    </div>
    <div>
      <div style="font-size:0.84rem;font-weight:700;margin-bottom:8px;">🏅 成就徽章</div>
      <div class="badge-shelf">
        ${badges.map((b) => `<span class="ach-badge ${b.ok ? 'unlocked' : ''}">${b.icon} ${b.name}</span>`).join('')}
      </div>
    </div>
  `;
  $('modalDashboard').classList.remove('hidden');
}

// ==================== READING HALL (HS ENGLISH + K12 CLASSIC BOOKS) ====================
function renderReadingView() {
  document.querySelectorAll('#readingSectionTabs button').forEach((b) => {
    b.classList.toggle('active', b.dataset.rsec === state.readingSection);
  });

  const subFilters = $('readingSubFilters');
  const showBookFilters = state.readingSection === 'books' && !state.activeBookId;
  subFilters.classList.toggle('hidden', !showBookFilters);
  subFilters.querySelectorAll('button').forEach((b) => {
    b.classList.toggle('active', b.dataset.bstage === state.bookStageFilter);
  });

  const box = $('readingContainer');
  box.innerHTML = '';

  if (state.readingSection === 'english') {
    if (state.activeArticleId) {
      renderEnglishArticleReader(box, state.activeArticleId);
    } else {
      renderEnglishReadingShelf(box);
    }
  } else if (state.readingSection === 'fullbooks') {
    if (state.activeFullBookId) {
      renderFullBookReader(box, state.activeFullBookId);
    } else {
      renderFullBooksShelf(box);
    }
  } else {
    if (state.activeBookId) {
      renderBookReader(box, state.activeBookId);
    } else {
      renderBookShelf(box);
    }
  }
}

function buildReaderComfortBar(onChanged) {
  const p = state.readerPrefs;
  const bar = document.createElement('div');
  bar.className = 'reader-comfort-bar';
  bar.innerHTML = `
    <div class="comfort-group" title="护眼纸张背景">
      <span style="font-weight:700;">护眼</span>
      <button type="button" class="paper-swatch sw-default ${p.theme === 'default' ? 'active' : ''}" data-rt="default" title="默认白"></button>
      <button type="button" class="paper-swatch sw-parchment ${p.theme === 'parchment' ? 'active' : ''}" data-rt="parchment" title="羊皮护眼"></button>
      <button type="button" class="paper-swatch sw-eyecare ${p.theme === 'eyecare' ? 'active' : ''}" data-rt="eyecare" title="豆沙护眼绿"></button>
      <button type="button" class="paper-swatch sw-night ${p.theme === 'night' ? 'active' : ''}" data-rt="night" title="夜间墨黑"></button>
    </div>
    <div class="comfort-group">
      <button type="button" class="chip-btn" data-rf="dec">A-</button>
      <span style="min-width:34px;text-align:center;font-weight:700;">${p.fontSize}px</span>
      <button type="button" class="chip-btn" data-rf="inc">A+</button>
    </div>
    <div class="comfort-group">
      <button type="button" class="chip-btn ${p.fontFamily === 'serif' ? 'active' : ''}" data-ff="serif">宋体</button>
      <button type="button" class="chip-btn ${p.fontFamily === 'kai' ? 'active' : ''}" data-ff="kai">楷体</button>
      <button type="button" class="chip-btn ${p.fontFamily === 'sans' ? 'active' : ''}" data-ff="sans">黑体</button>
    </div>
    <div class="comfort-group">
      <button type="button" class="chip-btn ${p.lineHeight === 1.65 ? 'active' : ''}" data-lh="1.65">紧凑</button>
      <button type="button" class="chip-btn ${p.lineHeight === 1.95 ? 'active' : ''}" data-lh="1.95">舒适</button>
      <button type="button" class="chip-btn ${p.lineHeight === 2.25 ? 'active' : ''}" data-lh="2.25">宽松</button>
    </div>
  `;

  bar.addEventListener('click', (e) => {
    const rt = e.target.dataset.rt;
    const rf = e.target.dataset.rf;
    const ff = e.target.dataset.ff;
    const lh = e.target.dataset.lh;
    if (rt) state.readerPrefs = saveReaderPrefs({ theme: rt });
    else if (rf === 'dec') state.readerPrefs = saveReaderPrefs({ fontSize: Math.max(14, state.readerPrefs.fontSize - 1) });
    else if (rf === 'inc') state.readerPrefs = saveReaderPrefs({ fontSize: Math.min(28, state.readerPrefs.fontSize + 1) });
    else if (ff) state.readerPrefs = saveReaderPrefs({ fontFamily: ff });
    else if (lh) state.readerPrefs = saveReaderPrefs({ lineHeight: Number(lh) });
    else return;
    onChanged();
  });
  return bar;
}

async function renderFullBooksShelf(box) {
  state.importedBooks = await getImportedBooks();
  const downloadedIds = new Set(state.importedBooks.map((b) => b.id));
  const myBooks = [...state.importedBooks, ...BUILTIN_FULL_BOOKS];

  const importBar = document.createElement('div');
  importBar.className = 'fullbook-import-bar';
  importBar.innerHTML = `
    <div>
      <strong>📂 导入本地 TXT / MD 整本课外书</strong>
      <div style="font-size:0.78rem;color:var(--text-muted);margin-top:2px;">自动识别编码与章节、永久保存在本机，支持护眼模式与全本听书</div>
    </div>
    <label class="primary-btn file-btn">
      + 导入 TXT 电子书
      <input type="file" id="inputImportTxtBook" accept=".txt,.md" hidden />
    </label>
  `;
  importBar.querySelector('#inputImportTxtBook').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    showToast('正在解析章节并保存到本地书架...');
    try {
      const book = await parseTxtFileToBook(file);
      await saveImportedBook(book);
      showToast(`已成功导入 ${book.title}（共 ${book.chapters.length} 章）！`, 2800);
      renderReadingView();
    } catch (err) {
      showToast(`导入失败：${err.message}`, 3000);
    }
    e.target.value = '';
  });
  box.appendChild(importBar);

  // Section 1: Offline Bookshelf
  const myTitle = document.createElement('div');
  myTitle.className = 'cloud-books-title';
  myTitle.innerHTML = `<span>📚 我的离线书架（${myBooks.length} 本）</span><span style="font-size:0.76rem;color:var(--text-muted);font-weight:500;">点击直接翻章阅读</span>`;
  box.appendChild(myTitle);

  const shelf = document.createElement('div');
  shelf.className = 'reading-shelf';
  myBooks.forEach((bk) => {
    const savedCh = getBookProgress(bk.id);
    const card = document.createElement('div');
    card.className = 'book-shelf-card';
    card.style.cursor = 'pointer';
    card.innerHTML = `
      <div class="book-cover-row">
        <div class="book-emoji">${bk.coverEmoji || '📗'}</div>
        <div style="min-width:0;flex:1;">
          <div class="dict-card-top">
            <span class="article-title">${escapeHtml(bk.title)}</span>
            <span class="dict-badge offline">${escapeHtml(bk.stageLabel || `${bk.chapters.length}章`)}</span>
          </div>
          <div style="font-size:0.78rem;color:var(--text-muted);margin-top:2px;">${escapeHtml(bk.author)}</div>
        </div>
      </div>
      <div class="article-title-zh">${escapeHtml(bk.tagline)}</div>
      <div class="dict-card-top" style="margin-top:auto;">
        <span class="dict-mini-tag">共 ${bk.chapters.length} 章 · 上次读到第 ${savedCh + 1} 章</span>
        ${!bk.builtin ? `<button class="msg-mini-btn btn-del-local-book" type="button">删除</button>` : ''}
      </div>
    `;
    card.querySelector('.btn-del-local-book')?.addEventListener('click', async (ev) => {
      ev.stopPropagation();
      await deleteImportedBook(bk.id);
      showToast(`已移除 ${bk.title}`);
      renderReadingView();
    });
    card.addEventListener('click', () => {
      state.activeFullBookId = bk.id;
      state.fullBookChapterIdx = Math.min(getBookProgress(bk.id), bk.chapters.length - 1);
      renderReadingView();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    shelf.appendChild(card);
  });
  box.appendChild(shelf);

  // Section 2: GitHub Open-Source Full-Text Cloud Library (12 Classics)
  const cloudTitle = document.createElement('div');
  cloudTitle.className = 'cloud-books-title';
  cloudTitle.innerHTML = `<span>☁️ GitHub 开源名著云书库（12 部完整全本）</span><span style="font-size:0.76rem;color:var(--text-muted);font-weight:500;">点击一键下载整本，永久离线读</span>`;
  box.appendChild(cloudTitle);

  const cloudShelf = document.createElement('div');
  cloudShelf.className = 'reading-shelf';
  GITHUB_CLOUD_BOOKS.forEach((meta) => {
    const isSaved = downloadedIds.has(meta.id);
    const card = document.createElement('div');
    card.className = 'book-shelf-card';
    card.style.cursor = 'pointer';
    card.innerHTML = `
      <div class="book-cover-row">
        <div class="book-emoji">${meta.coverEmoji}</div>
        <div style="min-width:0;flex:1;">
          <div class="dict-card-top">
            <span class="article-title">${escapeHtml(meta.title)}</span>
            <span class="dict-badge ${isSaved ? 'offline' : 'cloud'}">${isSaved ? '✓ 已在书架' : '⬇️ 点此下载'}</span>
          </div>
          <div style="font-size:0.78rem;color:var(--text-muted);margin-top:2px;">${escapeHtml(meta.author)}</div>
        </div>
      </div>
      <div class="article-title-zh">${escapeHtml(meta.tagline)}</div>
      <div class="dict-card-tags">
        <span class="dict-mini-tag">${escapeHtml(meta.stageLabel)}</span>
        <span class="dict-mini-tag">GitHub 开源全本</span>
      </div>
    `;
    card.addEventListener('click', async () => {
      if (isSaved) {
        state.activeFullBookId = meta.id;
        state.fullBookChapterIdx = getBookProgress(meta.id);
        renderReadingView();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      setLoading(true, `正在从 GitHub 下载整本 ${meta.title}...`);
      try {
        const downloaded = await downloadCloudBook(meta, (msg) => setLoading(true, msg));
        state.importedBooks = await getImportedBooks();
        setLoading(false);
        showToast(`下载完成！${downloaded.title} 共 ${downloaded.chapters.length} 章，已永久存入离线书架`, 3200);
        state.activeFullBookId = downloaded.id;
        state.fullBookChapterIdx = 0;
        renderReadingView();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } catch (err) {
        setLoading(false);
        showToast(err.message || '下载失败，请稍后重试', 3600);
      }
    });
    cloudShelf.appendChild(card);
  });
  box.appendChild(cloudShelf);
}

function renderFullBookReader(box, bookId) {
  const allBooks = [...state.importedBooks, ...BUILTIN_FULL_BOOKS];
  const bk = allBooks.find((b) => b.id === bookId);
  if (!bk) {
    state.activeFullBookId = null;
    renderReadingView();
    return;
  }

  const chIdx = Math.max(0, Math.min(state.fullBookChapterIdx, bk.chapters.length - 1));
  const chapter = bk.chapters[chIdx];
  saveBookProgress(bk.id, chIdx);
  const hasZh = chapter.paragraphs.some((p) => Boolean(p.zh));
  const rp = state.readerPrefs;

  const reader = document.createElement('div');
  reader.className = 'reader-card';
  reader.setAttribute('data-rtheme', rp.theme);
  reader.innerHTML = `
    <div class="reader-topbar">
      <button class="secondary-btn" id="btnBackFullBooks">← 返回书架</button>
      <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
        <button class="chip-btn active" id="btnSpeakFullCh">🔊 听本章</button>
        <button class="chip-btn" id="btnStopFullCh">⏹</button>
        ${hasZh ? `<button class="chip-btn" id="btnToggleFullZh">${state.fullBookShowZh ? '🙈 隐译文' : '👁️ 看译文'}</button>` : ''}
      </div>
    </div>
    <div id="fullBookComfortSlot"></div>
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
      <h2 style="margin:0;font-size:1.22rem;">${escapeHtml(bk.title)}</h2>
      <select id="fullBookChSelect" class="group-select" style="max-width:260px;"></select>
    </div>
    <h3 style="margin:0;font-size:1.05rem;color:var(--primary);">${escapeHtml(chapter.title)}</h3>
    <div id="fullBookBody" class="fullbook-reader-body reader-font-${rp.fontFamily}" style="font-size:${rp.fontSize}px;line-height:${rp.lineHeight};"></div>
    <div class="chapter-nav-bar">
      <button class="secondary-btn" id="btnPrevCh" ${chIdx <= 0 ? 'disabled' : ''}>← 上一章</button>
      <span class="card-badge">${chIdx + 1} / ${bk.chapters.length}</span>
      <button class="primary-btn" id="btnNextCh" ${chIdx >= bk.chapters.length - 1 ? 'disabled' : ''}>下一章 →</button>
    </div>
  `;

  reader.querySelector('#fullBookComfortSlot').appendChild(buildReaderComfortBar(() => renderReadingView()));

  const sel = reader.querySelector('#fullBookChSelect');
  bk.chapters.forEach((c, idx) => {
    const opt = document.createElement('option');
    opt.value = String(idx);
    opt.textContent = c.title;
    sel.appendChild(opt);
  });
  sel.value = String(chIdx);
  sel.addEventListener('change', (e) => {
    speech.stop();
    state.fullBookChapterIdx = Number(e.target.value);
    renderReadingView();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  const bodyEl = reader.querySelector('#fullBookBody');
  chapter.paragraphs.forEach((p) => {
    const pWrap = document.createElement('div');
    pWrap.className = `fullbook-para reader-font-${rp.fontFamily}`;
    pWrap.style.lineHeight = String(rp.lineHeight);
    pWrap.innerHTML = `
      <div>${escapeHtml(p.text)}</div>
      ${state.fullBookShowZh && p.zh ? `<div class="fullbook-para-zh">${escapeHtml(p.zh)}</div>` : ''}
    `;
    bodyEl.appendChild(pWrap);
  });

  reader.querySelector('#btnBackFullBooks').addEventListener('click', () => {
    speech.stop();
    state.activeFullBookId = null;
    renderReadingView();
  });
  reader.querySelector('#btnSpeakFullCh').addEventListener('click', () => {
    const narration = chapter.paragraphs.map((p) => p.text).join(' ');
    Storage.recordRead('word');
    updateStatsUI();
    speech.speakWord(narration, { lang: 'zh', rate: state.settings.rate, poetic: true });
  });
  reader.querySelector('#btnStopFullCh').addEventListener('click', () => speech.stop());
  reader.querySelector('#btnToggleFullZh')?.addEventListener('click', () => {
    state.fullBookShowZh = !state.fullBookShowZh;
    renderReadingView();
  });
  reader.querySelector('#btnPrevCh').addEventListener('click', () => {
    if (chIdx > 0) {
      speech.stop();
      state.fullBookChapterIdx = chIdx - 1;
      renderReadingView();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  });
  reader.querySelector('#btnNextCh').addEventListener('click', () => {
    if (chIdx < bk.chapters.length - 1) {
      speech.stop();
      state.fullBookChapterIdx = chIdx + 1;
      renderReadingView();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  });

  box.appendChild(reader);
}

// ==================== PRACTICAL STEM LAB ====================
function renderStemView() {
  document.querySelectorAll('#stemSubjectTabs button').forEach((b) => {
    b.classList.toggle('active', b.dataset.stemsubj === state.stemSubject);
  });
  $('stemStreakBadge').textContent = `🔥 理科连击 ${state.stemStreak}`;

  const box = $('stemContainer');
  box.innerHTML = '';

  if (state.stemSubject === 'calc') {
    const grid = document.createElement('div');
    grid.className = 'calc-grid';
    grid.innerHTML = `
      <div class="calc-card">
        <h3 style="margin:0;font-size:1rem;">📐 一元二次方程求根验算器</h3>
        <div style="font-size:0.8rem;color:var(--text-muted);">输入 ax² + bx + c = 0 的系数，立刻得出判别式 Δ 与方程根</div>
        <div class="calc-inputs">
          <input id="calcQuadA" type="number" step="any" placeholder="a (如 1)" value="1" />
          <input id="calcQuadB" type="number" step="any" placeholder="b (如 -5)" value="-5" />
          <input id="calcQuadC" type="number" step="any" placeholder="c (如 6)" value="6" />
        </div>
        <button id="btnRunQuad" class="primary-btn">计算方程根</button>
        <div id="outQuad" class="calc-output">点击上方按钮立即验算</div>
      </div>
      <div class="calc-card">
        <h3 style="margin:0;font-size:1rem;">⚡ 物理欧姆定律 & 电功率验算器</h3>
        <div style="font-size:0.8rem;color:var(--text-muted);">任意输入 U(V)、I(A)、R(Ω) 中的两项，留空一项自动求解并算出电功率 P</div>
        <div class="calc-inputs">
          <input id="calcOhmU" type="number" step="any" placeholder="电压 U(V)" value="12" />
          <input id="calcOhmI" type="number" step="any" placeholder="电流 I(A)" value="" />
          <input id="calcOhmR" type="number" step="any" placeholder="电阻 R(Ω)" value="4" />
        </div>
        <button id="btnRunOhm" class="primary-btn">计算 I / U / R / P</button>
        <div id="outOhm" class="calc-output">点击上方按钮立即验算</div>
      </div>
    `;
    grid.querySelector('#btnRunQuad').addEventListener('click', () => {
      const a = Number(grid.querySelector('#calcQuadA').value);
      const b = Number(grid.querySelector('#calcQuadB').value);
      const c = Number(grid.querySelector('#calcQuadC').value);
      grid.querySelector('#outQuad').textContent = solveQuadraticCalc(a, b, c);
    });
    grid.querySelector('#btnRunOhm').addEventListener('click', () => {
      const u = grid.querySelector('#calcOhmU').value.trim();
      const i = grid.querySelector('#calcOhmI').value.trim();
      const r = grid.querySelector('#calcOhmR').value.trim();
      grid.querySelector('#outOhm').textContent = solveOhmCalc(u, i, r);
    });
    box.appendChild(grid);
    return;
  }

  if (!state.stemProblem || (state.stemSubject !== 'all' && state.stemProblem.subject !== state.stemSubject)) {
    state.stemProblem = generateStemProblem(state.stemSubject);
    state.stemAnswered = false;
  }

  const prob = state.stemProblem;
  const card = document.createElement('div');
  card.className = 'stem-card';
  card.innerHTML = `
    <div class="card-top-meta">
      <span class="dict-badge offline">${escapeHtml(prob.topic)}</span>
      <button id="btnNextStemProb" class="chip-btn active">🔄 换一道随机新题</button>
    </div>
    <div class="stem-question">${escapeHtml(prob.question)}</div>
    <div id="stemOptions" class="quiz-options"></div>
    <div id="stemFeedback" class="dictation-feedback hidden"></div>
    <div id="stemSteps" class="stem-steps-box hidden"></div>
  `;

  const optBox = card.querySelector('#stemOptions');
  const fbEl = card.querySelector('#stemFeedback');
  const stepsEl = card.querySelector('#stemSteps');

  prob.options.forEach((optText, idx) => {
    const btn = document.createElement('button');
    btn.className = 'quiz-opt-btn';
    btn.textContent = `${['A', 'B', 'C', 'D'][idx]}. ${optText}`;
    btn.addEventListener('click', () => {
      if (state.stemAnswered) return;
      state.stemAnswered = true;
      const right = idx === prob.answerIndex;
      optBox.querySelectorAll('button').forEach((b, i) => {
        b.disabled = true;
        if (i === prob.answerIndex) b.classList.add('correct');
      });
      if (!right) btn.classList.add('wrong');
      state.stemStreak = right ? state.stemStreak + 1 : 0;
      $('stemStreakBadge').textContent = `🔥 理科连击 ${state.stemStreak}`;
      Storage.recordRead('word');
      updateStatsUI();

      fbEl.classList.remove('hidden', 'ok', 'err');
      fbEl.classList.add(right ? 'ok' : 'err');
      fbEl.textContent = right ? '✅ 计算正确！请查看下方分步推导巩固思路：' : `❌ 正确答案是 ${['A', 'B', 'C', 'D'][prob.answerIndex]}，请看完整解题步骤：`;

      stepsEl.innerHTML = `<strong>📝 分步解题推导</strong>` + prob.steps.map((s) => `<div>${escapeHtml(s)}</div>`).join('');
      stepsEl.classList.remove('hidden');
    });
    optBox.appendChild(btn);
  });

  card.querySelector('#btnNextStemProb').addEventListener('click', () => {
    state.stemProblem = generateStemProblem(state.stemSubject);
    state.stemAnswered = false;
    renderStemView();
  });

  box.appendChild(card);
}

function renderEnglishReadingShelf(box) {
  const shelf = document.createElement('div');
  shelf.className = 'reading-shelf';
  HS_ENGLISH_READINGS.forEach((art) => {
    const card = document.createElement('button');
    card.className = 'article-card';
    card.innerHTML = `
      <div class="dict-card-top">
        <span class="dict-badge offline">${escapeHtml(art.level)}</span>
        <span class="dict-mini-tag">约 ${art.words} 词 · ${art.questions.length} 题</span>
      </div>
      <div class="article-title">${escapeHtml(art.title)}</div>
      <div class="article-title-zh">${escapeHtml(art.titleZh)}</div>
      <div class="dict-card-tags">
        <span class="dict-mini-tag">${escapeHtml(art.tag)}</span>
      </div>
    `;
    card.addEventListener('click', () => {
      state.activeArticleId = art.id;
      state.readingShowZh = false;
      renderReadingView();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    shelf.appendChild(card);
  });
  box.appendChild(shelf);
}

function renderEnglishArticleReader(box, articleId) {
  const art = HS_ENGLISH_READINGS.find((a) => a.id === articleId);
  if (!art) {
    state.activeArticleId = null;
    renderReadingView();
    return;
  }

  const rp = state.readerPrefs;
  const reader = document.createElement('div');
  reader.className = 'reader-card';
  reader.setAttribute('data-rtheme', rp.theme);
  reader.innerHTML = `
    <div class="reader-topbar">
      <button class="secondary-btn" id="btnBackArticles">← 返回文章列表</button>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button class="chip-btn active" id="btnReadFullArt">🔊 全文朗读</button>
        <button class="chip-btn" id="btnStopArtAudio">⏹ 停止</button>
        <button class="chip-btn" id="btnToggleArtZh">${state.readingShowZh ? '🙈 隐藏译文' : '👁️ 显示中文译文'}</button>
      </div>
    </div>
    <div id="artComfortSlot"></div>
    <div>
      <div class="dict-card-tags" style="margin-bottom:6px;">
        <span class="dict-badge offline">${escapeHtml(art.level)}</span>
        <span class="dict-mini-tag">${escapeHtml(art.tag)}</span>
      </div>
      <h2 style="margin:0 0 4px;font-size:1.3rem;">${escapeHtml(art.title)}</h2>
      <div style="font-size:0.88rem;color:var(--text-muted);">${escapeHtml(art.titleZh)}</div>
    </div>
    <div>
      <div style="font-size:0.78rem;font-weight:700;color:var(--text-muted);margin-bottom:6px;">✨ 本篇高考核心词（点击发音并可收藏到生词本）</div>
      <div class="vocab-chips-row" id="artVocabChips"></div>
    </div>
    <div id="artParas" style="display:flex;flex-direction:column;gap:10px;"></div>
    <div style="display:flex;flex-direction:column;gap:10px;">
      <h3 style="margin:6px 0 0;font-size:1rem;">📝 高考阅读理解自测</h3>
      <div id="artQuestions" style="display:flex;flex-direction:column;gap:10px;"></div>
    </div>
  `;

  reader.querySelector('#btnBackArticles').addEventListener('click', () => {
    speech.stop();
    state.activeArticleId = null;
    renderReadingView();
  });
  reader.querySelector('#btnReadFullArt').addEventListener('click', () => {
    const fullText = art.paragraphs.map((p) => p.en).join(' ');
    Storage.recordRead('word');
    updateStatsUI();
    speech.speakSentence(fullText, { accent: state.settings.accent, rate: state.settings.rate });
  });
  reader.querySelector('#btnStopArtAudio').addEventListener('click', () => speech.stop());
  reader.querySelector('#btnToggleArtZh').addEventListener('click', () => {
    state.readingShowZh = !state.readingShowZh;
    renderReadingView();
  });

  // Vocab chips
  const vBox = reader.querySelector('#artVocabChips');
  art.vocab.forEach((v) => {
    const btn = document.createElement('button');
    btn.className = 'vocab-hl-chip';
    btn.textContent = `${v.word}`;
    btn.title = v.trans;
    btn.addEventListener('click', () => {
      speech.speakWord(v.word, { accent: state.settings.accent, rate: state.settings.rate, repeat: 1 });
      Storage.toggleWordbook({ name: v.word, trans: [v.trans], usphone: '', ukphone: '' }, 'hs_reading');
      showToast(`${v.word}：${v.trans}（已切换生词本状态）`, 2800);
    });
    vBox.appendChild(btn);
  });

  reader.querySelector('#artComfortSlot').appendChild(buildReaderComfortBar(() => renderReadingView()));

  // Paragraphs (tap paragraph to read aloud)
  const pBox = reader.querySelector('#artParas');
  art.paragraphs.forEach((p, idx) => {
    const div = document.createElement('div');
    div.className = `article-para reader-font-${rp.fontFamily}`;
    div.style.fontSize = `${rp.fontSize}px`;
    div.style.lineHeight = String(rp.lineHeight);
    div.innerHTML = `
      <div class="article-para-en" title="点击朗读本段"><strong style="color:var(--primary);margin-right:6px;">P${idx + 1}</strong>${escapeHtml(p.en)} <span style="font-size:0.8rem;opacity:0.65;">🔊</span></div>
      ${state.readingShowZh ? `<div class="article-para-zh">${escapeHtml(p.zh)}</div>` : ''}
    `;
    div.querySelector('.article-para-en').addEventListener('click', () => {
      speech.speakSentence(p.en, { accent: state.settings.accent, rate: state.settings.rate });
    });
    pBox.appendChild(div);
  });

  // Questions
  const qBox = reader.querySelector('#artQuestions');
  art.questions.forEach((q, qi) => {
    const card = document.createElement('div');
    card.className = 'reading-q-card';
    card.innerHTML = `
      <div class="reading-q-title">${qi + 1}. ${escapeHtml(q.q)}</div>
      <div class="q-opts" style="display:flex;flex-direction:column;gap:6px;"></div>
      <div class="q-exp hidden" style="font-size:0.84rem;color:var(--text-muted);line-height:1.5;padding-top:4px;"></div>
    `;
    const optWrap = card.querySelector('.q-opts');
    const expEl = card.querySelector('.q-exp');
    q.options.forEach((optText, oi) => {
      const ob = document.createElement('button');
      ob.className = 'reading-q-opt';
      ob.textContent = optText;
      ob.addEventListener('click', () => {
        optWrap.querySelectorAll('button').forEach((b, idx) => {
          b.disabled = true;
          if (idx === q.answer) b.classList.add('correct');
        });
        if (oi !== q.answer) ob.classList.add('wrong');
        expEl.textContent = `${oi === q.answer ? '✅ 回答正确！' : '❌ 回答有误。'} ${q.explain}`;
        expEl.classList.remove('hidden');
        Storage.recordRead('word');
        updateStatsUI();
      });
      optWrap.appendChild(ob);
    });
    qBox.appendChild(card);
  });

  box.appendChild(reader);
}

function renderBookShelf(box) {
  const list = EXTRACURRICULAR_BOOKS.filter(
    (b) => state.bookStageFilter === 'all' || b.stage === state.bookStageFilter
  );
  const shelf = document.createElement('div');
  shelf.className = 'reading-shelf';
  list.forEach((bk) => {
    const card = document.createElement('button');
    card.className = 'book-shelf-card';
    card.innerHTML = `
      <div class="book-cover-row">
        <div class="book-emoji">${bk.coverEmoji}</div>
        <div style="min-width:0;flex:1;">
          <div class="dict-card-top">
            <span class="article-title">${escapeHtml(bk.title)}</span>
            <span class="dict-badge offline">${escapeHtml(bk.stageLabel)}</span>
          </div>
          <div style="font-size:0.78rem;color:var(--text-muted);margin-top:2px;">${escapeHtml(bk.author)}</div>
        </div>
      </div>
      <div class="article-title-zh">${escapeHtml(bk.tagline)}</div>
    `;
    card.addEventListener('click', () => {
      state.activeBookId = bk.id;
      renderReadingView();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    shelf.appendChild(card);
  });
  box.appendChild(shelf);
}

function renderBookReader(box, bookId) {
  const bk = EXTRACURRICULAR_BOOKS.find((b) => b.id === bookId);
  if (!bk) {
    state.activeBookId = null;
    renderReadingView();
    return;
  }

  const reader = document.createElement('div');
  reader.className = 'reader-card';
  reader.innerHTML = `
    <div class="reader-topbar">
      <button class="secondary-btn" id="btnBackBooks">← 返回书架</button>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button class="chip-btn active" id="btnListenBook">🔊 有声听书导读</button>
        <button class="chip-btn" id="btnStopBook">⏹ 停止</button>
      </div>
    </div>
    <div class="book-cover-row">
      <div class="book-emoji" style="width:58px;height:58px;font-size:2rem;">${bk.coverEmoji}</div>
      <div>
        <div class="dict-card-tags" style="margin-bottom:4px;">
          <span class="dict-badge offline">${escapeHtml(bk.stageLabel)}</span>
          <span class="dict-mini-tag">${escapeHtml(bk.author)}</span>
        </div>
        <h2 style="margin:0;font-size:1.35rem;">${escapeHtml(bk.title)}</h2>
        <div style="font-size:0.86rem;color:var(--text-muted);margin-top:2px;">${escapeHtml(bk.tagline)}</div>
      </div>
    </div>
    <div class="book-section-box">
      <h4>📖 故事梗概与主题</h4>
      <div class="book-literary-text">${escapeHtml(bk.summary)}</div>
    </div>
    <div class="book-section-box">
      <h4>👥 核心人物与脉络</h4>
      <ul style="margin:0;padding-left:18px;line-height:1.75;font-size:0.93rem;">
        ${bk.characters.map((c) => `<li>${escapeHtml(c)}</li>`).join('')}
      </ul>
    </div>
    <div class="book-section-box">
      <h4>✨ 经典片段 / 金句摘录</h4>
      <div class="book-literary-text">${escapeHtml(bk.excerpt)}</div>
    </div>
    <div class="book-section-box">
      <h4>🎯 考试高频考点与写作运用</h4>
      <div style="font-size:0.92rem;line-height:1.7;">${escapeHtml(bk.examPoints)}</div>
    </div>
  `;

  reader.querySelector('#btnBackBooks').addEventListener('click', () => {
    speech.stop();
    state.activeBookId = null;
    renderReadingView();
  });
  reader.querySelector('#btnListenBook').addEventListener('click', () => {
    const narration = `${bk.title}，作者${bk.author}。${bk.summary} ${bk.excerpt} ${bk.examPoints}`;
    Storage.recordRead('word');
    updateStatsUI();
    speech.speakWord(narration, { lang: 'zh', rate: state.settings.rate, poetic: true });
  });
  reader.querySelector('#btnStopBook').addEventListener('click', () => speech.stop());

  box.appendChild(reader);
}

// ==================== WORD EXAMPLES PANEL ====================
async function toggleWordExamples() {
  const panel = $('examplesPanel');
  const btn = $('btnToggleExamples');
  const w = getCurrentWord();
  if (!w) return;

  state.examplesOpen = !state.examplesOpen;
  panel.classList.toggle('hidden', !state.examplesOpen);
  btn.textContent = state.examplesOpen ? '📖 收起例句 ▴' : '📖 权威例句与同义词 ▾';
  if (!state.examplesOpen) return;

  panel.innerHTML = `<div style="font-size:0.84rem;color:var(--text-muted);">正在拉取权威英语例句...</div>`;
  const data = await fetchWordExamples(w.name);
  if (!state.examplesOpen || getCurrentWord()?.name !== w.name) return;

  if (data.examples.length === 0) {
    panel.innerHTML = `<div style="font-size:0.84rem;color:var(--text-muted);">暂未查到该词的在线例句（可前往「🎙️ 口语纠错 → 词库造句实战」练习造句）。</div>`;
    return;
  }

  panel.innerHTML = '';
  data.examples.forEach((ex) => {
    const row = document.createElement('div');
    row.className = 'example-item';
    row.innerHTML = `
      <div>
        ${ex.pos ? `<span class="example-pos">${escapeHtml(ex.pos)}</span>` : ''}
        <span>${escapeHtml(ex.sentence)}</span>
      </div>
      <button class="row-icon-btn btn-ex-spk" title="朗读例句">🔊</button>
    `;
    row.querySelector('.btn-ex-spk').addEventListener('click', () => {
      speech.speakSentence(ex.sentence, { accent: state.settings.accent, rate: state.settings.rate });
    });
    panel.appendChild(row);
  });

  if (data.synonyms.length > 0) {
    const synRow = document.createElement('div');
    synRow.className = 'synonym-row';
    synRow.innerHTML = `<span>同义词：</span>` + data.synonyms.map((s) => `<span class="synonym-pill">${escapeHtml(s)}</span>`).join('');
    panel.appendChild(synRow);
  }
}

function openAIConfigModal() {
  const cfg = state.aiConfig;
  $('aiProviderSelect').value = cfg.provider || 'deepseek';
  $('aiBaseUrlInput').value = cfg.baseUrl || '';
  $('aiModelInput').value = cfg.model || '';
  $('aiKeyInput').value = cfg.apiKey || '';
  $('aiAutoSpeakReply').checked = cfg.autoSpeakReply !== false;
  $('modalAIConfig').classList.remove('hidden');
}

function openCorrectionsModal() {
  const list = Storage.getCorrections();
  const box = $('correctionsList');
  box.innerHTML = '';

  if (list.length === 0) {
    box.innerHTML = `<p style="color:var(--text-muted);text-align:center;padding:24px 0;">暂无收藏的错句，在口语纠错卡片上点击「☆ 收藏错句」即可保存到这里。</p>`;
  } else {
    list.forEach((item) => {
      const card = document.createElement('div');
      card.className = 'correction-card';
      card.innerHTML = `
        <div class="corr-head err">
          <span>原句：${escapeHtml(item.original)}</span>
          <button class="msg-mini-btn btn-del-corr">删除</button>
        </div>
        <div class="corr-line">
          <div>
            <span class="corr-label">✅ 正确表达</span>
            <span class="corr-text-fixed">${escapeHtml(item.corrected)}</span>
          </div>
          <button class="row-icon-btn btn-spk-c">🔊</button>
        </div>
        ${
          item.native && item.native !== item.corrected
            ? `<div class="corr-line">
                 <div>
                   <span class="corr-label">✨ 地道表达</span>
                   <span class="corr-text-native">${escapeHtml(item.native)}</span>
                 </div>
                 <button class="row-icon-btn btn-spk-n">🔊</button>
               </div>`
            : ''
        }
        <div class="corr-explain">💡 ${escapeHtml(item.explanation || '')}</div>
      `;
      card.querySelector('.btn-spk-c').addEventListener('click', () => {
        speech.speakSentence(item.corrected, { accent: state.settings.accent, rate: state.settings.rate });
      });
      card.querySelector('.btn-spk-n')?.addEventListener('click', () => {
        speech.speakSentence(item.native, { accent: state.settings.accent, rate: state.settings.rate });
      });
      card.querySelector('.btn-del-corr').addEventListener('click', () => {
        Storage.removeCorrection(item.id);
        openCorrectionsModal();
      });
      box.appendChild(card);
    });
  }
  $('modalCorrections').classList.remove('hidden');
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

    const isZh = isChineseSubject();
    const ok = await speech.speakWord(isZh ? `${w.name}。${w.trans[0] || ''}` : w.name, {
      lang: isZh ? 'zh' : 'en',
      accent: state.settings.accent,
      rate: state.settings.rate,
      repeat: state.settings.repeatCount,
    });
    if (!ok || !state.isAutoPlaying || token !== state.autoPlayToken) break;

    if (!isZh && state.settings.speakChinese && w.trans.length > 0) {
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
  state.lastStepDir = delta;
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
  if (newMode !== 'library') {
    state.prevStudyMode = newMode;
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
  if (state.mode === 'library') {
    setMode(state.prevStudyMode || 'card');
    return;
  }
  setMode('library');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function detectEditionLabel(d) {
  const s = `${d.name || ''} ${d.description || ''} ${d.file || ''}`;
  if (/新起点|PEP_SL/i.test(s)) return '人教新起点';
  if (/人教|PEP/i.test(s)) return '人教版';
  if (/外研|WaiYan/i.test(s)) return '外研社';
  if (/北师|BeiShi/i.test(s)) return '北师大版';
  if (/冀教|JiJiao/i.test(s)) return '冀教版';
  if (/译林|YiLin/i.test(s)) return '译林版';
  if (/牛津|Oxford/i.test(s)) return '牛津版';
  if (/剑桥|Cambridge/i.test(s)) return '剑桥版';
  if (/raz-/i.test(s)) return 'RAZ分级';
  if (/新概念|nce/i.test(s)) return '新概念';
  if (d.language === 'zh') return '统编全科';
  return d.category || '';
}

function renderLibraryView() {
  const virtuals = [
    dictManager.getById('__srs_due__'),
    dictManager.getById('__wordbook__'),
    dictManager.getById('__mistakes__'),
  ];
  const allCatalog = dictManager.catalog;
  const textOf = (d) =>
    `${d.name || ''} ${d.description || ''} ${d.category || ''} ${d.file || ''} ${Array.isArray(d.tags) ? d.tags.join(' ') : d.tags || ''}`;

  const isElem = (d) =>
    ['xiaoxue_all', 'cn_poetry', 'subj_math'].includes(d.id) ||
    /小学|一年级|二年级|三年级|四年级|五年级|六年级|PEPXiaoXue|PEP_SL|Cambridge_JOIN_IN|raz-/i.test(textOf(d));
  const isJunior = (d) =>
    ['chuzhong_all', 'zhongkaohexin', 'cn_poetry', 'cn_idioms', 'subj_math', 'subj_physics', 'subj_chemistry', 'subj_history', 'subj_geography', 'subj_bio_politics'].includes(d.id) ||
    /初中|中考|七年级|八年级|九年级|PEPChuZhong|ZhongKao|juniorMiddle/i.test(textOf(d));
  const isHigh = (d) =>
    ['hs_chinese', 'hs_politics', 'hs_history', 'hs_geography', 'gaokao3500'].includes(d.id) ||
    /高中|高考|GaoKao|GaoZhong/i.test(textOf(d));
  const isCollege = (d) =>
    ['中国考试', '国际考试'].includes(d.category) || /cet4|cet6|kaoyan|ielts|toefl|gre|gmat|sat|tem4|tem8|bec|nce|oxford|4000/i.test(textOf(d));
  const isPro = (d) =>
    d.category === '代码练习' || ['ja', 'de', 'kk', 'id', 'code'].includes(d.language);

  const STAGES = [
    {
      id: 'elementary',
      icon: '🎒',
      name: '小学',
      desc: '1–6年级',
      baseFn: isElem,
      grades: [
        { id: 'all', label: '全部年级', fn: () => true },
        { id: 'g_all', label: '小学全套/全科', fn: (d) => ['xiaoxue_all', 'cn_poetry', 'subj_math'].includes(d.id) },
        { id: 'g1', label: '一年级', fn: (d) => /一年级|1_1|1_2/.test(textOf(d)) },
        { id: 'g2', label: '二年级', fn: (d) => /二年级|2_1|2_2/.test(textOf(d)) },
        { id: 'g3', label: '三年级', fn: (d) => /三年级|3_1|3_2/.test(textOf(d)) },
        { id: 'g4', label: '四年级', fn: (d) => /四年级|4_1|4_2/.test(textOf(d)) },
        { id: 'g5', label: '五年级', fn: (d) => /五年级|5_1|5_2/.test(textOf(d)) },
        { id: 'g6', label: '六年级', fn: (d) => /六年级|6_1|6_2/.test(textOf(d)) },
        { id: 'g_raz', label: '课外分级(RAZ/剑桥)', fn: (d) => /raz-|剑桥|Cambridge/i.test(textOf(d)) },
      ],
      editions: [
        { id: 'all', label: '全部版本', fn: () => true },
        { id: 'pep', label: '人教版 PEP', fn: (d) => /PEPXiaoXue|xiaoxue_all/i.test(textOf(d)) },
        { id: 'pep_sl', label: '人教(新起点)', fn: (d) => /新起点|PEP_SL/i.test(textOf(d)) },
        { id: 'waiyan', label: '外研社', fn: (d) => /外研|WaiYan/i.test(textOf(d)) },
        { id: 'jijiao', label: '冀教版', fn: (d) => /冀教|JiJiao/i.test(textOf(d)) },
        { id: 'yilin', label: '译林版', fn: (d) => /译林|YiLin/i.test(textOf(d)) },
        { id: 'subj', label: '语文/数学', fn: (d) => d.language === 'zh' },
      ],
    },
    {
      id: 'junior',
      icon: '🏫',
      name: '初中',
      desc: '7–9年级/中考',
      baseFn: isJunior,
      grades: [
        { id: 'all', label: '全部年级', fn: () => true },
        { id: 'j_all', label: '初中全套/中考', fn: (d) => ['chuzhong_all', 'zhongkaohexin'].includes(d.id) || /中考|ZhongKao/i.test(textOf(d)) },
        { id: 'j7', label: '七年级', fn: (d) => /七年级|7_1|7_2/.test(textOf(d)) },
        { id: 'j8', label: '八年级', fn: (d) => /八年级|8_1|8_2/.test(textOf(d)) },
        { id: 'j9', label: '九年级', fn: (d) => /九年级|9_1|9_2/.test(textOf(d)) },
        { id: 'j_subj', label: '语数理化史地政生', fn: (d) => d.language === 'zh' },
      ],
      editions: [
        { id: 'all', label: '全部版本', fn: () => true },
        { id: 'pep', label: '人教版', fn: (d) => /PEPChuZhong|chuzhong_all|人教/i.test(textOf(d)) },
        { id: 'waiyan', label: '外研社', fn: (d) => /外研|WaiYan/i.test(textOf(d)) },
        { id: 'oxford', label: '牛津/译林', fn: (d) => /牛津|Oxford|译林|YiLin/i.test(textOf(d)) },
        { id: 'jijiao', label: '冀教/北师大', fn: (d) => /冀教|北师|BeiShi/i.test(textOf(d)) },
        { id: 'subj', label: '统编全科', fn: (d) => d.language === 'zh' },
      ],
    },
    {
      id: 'high',
      icon: '🎓',
      name: '高中',
      desc: '高一–高三/高考',
      baseFn: isHigh,
      grades: [
        { id: 'all', label: '全部高中', fn: () => true },
        { id: 'h_subj', label: '高中语政史地', fn: (d) => ['hs_chinese', 'hs_politics', 'hs_history', 'hs_geography'].includes(d.id) },
        { id: 'h_gaokao', label: '高考英语核心', fn: (d) => /高考|GaoKao/i.test(textOf(d)) },
        { id: 'h_bixiu', label: '必修 (高一/高二)', fn: (d) => /必修|_[1-5]_T|GaoZhong_[1-5]/i.test(textOf(d)) },
        { id: 'h_xuanbi', label: '选必 (高二/高三)', fn: (d) => /选修|选必|_[6-9]|_1[01]/i.test(textOf(d)) },
      ],
      editions: [
        { id: 'all', label: '全部版本', fn: () => true },
        { id: 'tongbian', label: '统编全科(语政史地)', fn: (d) => d.language === 'zh' },
        { id: 'pep', label: '人教版', fn: (d) => /人教|PEPGaoZhong/i.test(textOf(d)) },
        { id: 'waiyan', label: '外研社', fn: (d) => /外研|WaiYan/i.test(textOf(d)) },
        { id: 'beishi', label: '北师大版', fn: (d) => /北师|BeiShi/i.test(textOf(d)) },
        { id: 'yilin', label: '译林/其他', fn: (d) => /译林|GaoKao/i.test(textOf(d)) },
      ],
    },
    {
      id: 'college',
      icon: '🎯',
      name: '大学/留学',
      desc: '四六级/考研/雅思',
      baseFn: isCollege,
      grades: [
        { id: 'all', label: '全部考级', fn: () => true },
        { id: 'cet', label: '四六级 (CET4/6)', fn: (d) => /cet4|cet6|四级|六级/i.test(textOf(d)) },
        { id: 'kaoyan', label: '考研英语', fn: (d) => /考研|kaoyan/i.test(textOf(d)) },
        { id: 'ielts', label: '雅思 IELTS', fn: (d) => /ielts|雅思/i.test(textOf(d)) },
        { id: 'toefl', label: '托福 TOEFL', fn: (d) => /toefl|托福/i.test(textOf(d)) },
        { id: 'gre', label: 'GRE / GMAT / SAT', fn: (d) => /gre|gmat|sat/i.test(textOf(d)) },
        { id: 'tem', label: '专四/专八/BEC', fn: (d) => /tem4|tem8|专四|专八|bec/i.test(textOf(d)) },
        { id: 'nce', label: '新概念/牛津', fn: (d) => /nce|新概念|oxford|4000/i.test(textOf(d)) },
      ],
      editions: [],
    },
    {
      id: 'pro',
      icon: '💻',
      name: '编程/外语',
      desc: 'IT/日语/德语',
      baseFn: isPro,
      grades: [
        { id: 'all', label: '全部', fn: () => true },
        { id: 'code', label: '编程 / 程序员', fn: (d) => d.category === '代码练习' || d.language === 'code' },
        { id: 'ja', label: '日语 JLPT', fn: (d) => d.language === 'ja' || /日语|jlpt|n[1-5]/i.test(textOf(d)) },
        { id: 'other', label: '德语 / 其他', fn: (d) => !['en', 'zh', 'ja', 'code'].includes(d.language) },
      ],
      editions: [],
    },
    {
      id: 'mine',
      icon: '❤️',
      name: '我的/离线',
      desc: '复习/生词/全库',
      baseFn: () => true,
      grades: [
        { id: 'mybooks', label: '我的词本 (复习/生词/错题)', virtualOnly: true },
        { id: 'offline', label: '已离线可用', fn: (d) => Boolean(d.cached || d.local), includeVirtual: true },
        { id: 'all_402', label: `全部词库 (${allCatalog.length})`, fn: () => true, includeVirtual: true },
      ],
      editions: [],
    },
  ];

  const activeStage = STAGES.find((s) => s.id === state.libStage) || STAGES[0];
  if (!activeStage.grades.some((g) => g.id === state.libGrade)) state.libGrade = activeStage.grades[0].id;
  if (activeStage.editions.length && !activeStage.editions.some((e) => e.id === state.libEdition)) {
    state.libEdition = activeStage.editions[0].id;
  }

  // Render Step 1: Stage Cards
  const stageGrid = $('libStageGrid');
  stageGrid.innerHTML = '';
  STAGES.forEach((st) => {
    const btn = document.createElement('button');
    btn.className = `stage-card ${activeStage.id === st.id ? 'active' : ''}`;
    btn.innerHTML = `
      <span class="stage-icon">${st.icon}</span>
      <span class="stage-name">${st.name}</span>
      <span class="stage-desc">${st.desc}</span>
    `;
    btn.addEventListener('click', () => {
      state.libStage = st.id;
      state.libGrade = st.grades[0].id;
      state.libEdition = st.editions[0]?.id || 'all';
      state.dictQuery = '';
      $('dictSearchInput').value = '';
      renderLibraryView();
    });
    stageGrid.appendChild(btn);
  });

  const q = state.dictQuery.trim().toLowerCase();
  const stageBase = allCatalog.filter(activeStage.baseFn);

  // Render Step 2 & 3: Grade & Edition rows
  const gradeRow = $('libGradeRow');
  const editionRow = $('libEditionRow');
  const filterPanel = $('libFilterPanel');

  if (q) {
    gradeRow.classList.add('hidden');
    editionRow.classList.add('hidden');
    filterPanel.classList.add('all-hidden');
  } else {
    filterPanel.classList.remove('all-hidden');
    // Grades
    gradeRow.classList.remove('hidden');
    const gBox = $('libGradeTabs');
    gBox.innerHTML = '';
    activeStage.grades.forEach((g) => {
      const btn = document.createElement('button');
      btn.className = `sub-pill ${state.libGrade === g.id ? 'active' : ''}`;
      btn.textContent = g.label;
      btn.addEventListener('click', () => {
        state.libGrade = g.id;
        renderLibraryView();
      });
      gBox.appendChild(btn);
    });

    // Editions
    if (activeStage.editions.length > 0) {
      editionRow.classList.remove('hidden');
      const eBox = $('libEditionTabs');
      eBox.innerHTML = '';
      activeStage.editions.forEach((ed) => {
        const btn = document.createElement('button');
        btn.className = `sub-pill ${state.libEdition === ed.id ? 'active' : ''}`;
        btn.textContent = ed.label;
        btn.addEventListener('click', () => {
          state.libEdition = ed.id;
          renderLibraryView();
        });
        eBox.appendChild(btn);
      });
    } else {
      editionRow.classList.add('hidden');
    }
  }

  // Compute filtered items
  let items = [];
  if (q) {
    items = [...virtuals, ...allCatalog].filter((d) => textOf(d).toLowerCase().includes(q));
  } else {
    const activeGrade = activeStage.grades.find((g) => g.id === state.libGrade) || activeStage.grades[0];
    if (activeGrade.virtualOnly) {
      items = virtuals;
    } else {
      const activeEdition = activeStage.editions.find((e) => e.id === state.libEdition);
      let filtered = stageBase.filter(activeGrade.fn);
      if (activeEdition && activeEdition.id !== 'all') {
        filtered = filtered.filter(activeEdition.fn);
      }
      items = [...(activeGrade.includeVirtual ? virtuals : []), ...filtered];
    }
  }

  // Sort offline/local decks first
  items.sort((a, b) => {
    const aV = a.id.startsWith('__') ? 2 : a.local || a.cached ? 1 : 0;
    const bV = b.id.startsWith('__') ? 2 : b.local || b.cached ? 1 : 0;
    return bV - aV;
  });

  $('libResultCount').textContent = `共找到 ${items.length} 套课本 / 词库`;

  const grid = $('dictGrid');
  grid.innerHTML = '';
  if (items.length === 0) {
    grid.innerHTML = `<p style="color:var(--text-muted);padding:16px;">当前年级与版本组合下暂无课本，可点「全部版本」或「全部年级」查看。</p>`;
    return;
  }

  const frag = document.createDocumentFragment();
  items.slice(0, 150).forEach((d) => {
    const card = document.createElement('button');
    card.className = `dict-card ${d.id === state.currentDictId ? 'active' : ''}`;
    const isOffline = d.local || d.cached;
    const edLabel = detectEditionLabel(d);
    card.innerHTML = `
      <div class="dict-card-top">
        <span class="dict-card-name">${escapeHtml(d.name)}</span>
        <span class="dict-badge ${isOffline ? 'offline' : 'cloud'}">${isOffline ? '离线可用' : '云端拉取'}</span>
      </div>
      <div class="dict-card-desc">${escapeHtml(d.description || d.category)}</div>
      <div class="dict-card-tags">
        ${edLabel ? `<span class="dict-mini-tag">${escapeHtml(edLabel)}</span>` : ''}
        <span class="dict-mini-tag">${d.length} 条</span>
      </div>
    `;
    card.addEventListener('click', async () => {
      await selectDictionary(d.id);
      setMode(state.prevStudyMode || 'card');
    });
    frag.appendChild(card);
  });
  grid.appendChild(frag);
}

// ==================== SETTINGS MODAL ====================
function populateVoiceSelects() {
  const enSel = $('setEnVoiceSelect');
  const zhSel = $('setZhVoiceSelect');
  if (!enSel || !zhSel) return;

  const enLang = state.settings.accent === 'uk' ? 'en-GB' : 'en-US';
  const enVoices = speech.getRankedVoices(enLang);
  const zhVoices = speech.getRankedVoices('zh-CN');

  enSel.innerHTML = `<option value="">自动优选最自然人声（推荐）</option>`;
  enVoices.slice(0, 20).forEach((v) => {
    const opt = document.createElement('option');
    opt.value = v.voiceURI;
    opt.textContent = `${v.name} (${v.lang})`;
    enSel.appendChild(opt);
  });
  enSel.value = state.settings.enVoice || '';

  zhSel.innerHTML = `<option value="">自动优选最自然人声（推荐）</option>`;
  zhVoices.slice(0, 20).forEach((v) => {
    const opt = document.createElement('option');
    opt.value = v.voiceURI;
    opt.textContent = `${v.name} (${v.lang})`;
    zhSel.appendChild(opt);
  });
  zhSel.value = state.settings.zhVoice || '';
}

function syncSettingsModalUI() {
  document.querySelectorAll('#setThemeGroup button').forEach((b) => {
    b.classList.toggle('active', b.dataset.theme === state.settings.theme);
  });
  document.querySelectorAll('#setAccentGroup button').forEach((b) => {
    b.classList.toggle('active', b.dataset.accent === state.settings.accent);
  });
  populateVoiceSelects();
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

function startChatMic() {
  const micBtn = $('btnChatMic');
  const hint = $('chatMicHint');
  speech.stop();
  const ok = recognizer.start({
    onInterim: (txt) => {
      $('chatInput').value = txt;
    },
    onFinal: (txt) => {
      if (txt) sendChatMessage(txt);
    },
    onError: (msg) => {
      showToast(msg, 3200);
    },
    onEnd: () => {
      micBtn.classList.remove('recording');
      micBtn.textContent = '🎙️';
      hint.classList.add('hidden');
    },
  });
  if (ok) {
    micBtn.classList.add('recording');
    micBtn.textContent = '⏹';
    hint.classList.remove('hidden');
  }
}

// ==================== EVENTS & SHORTCUTS ====================
function bindEvents() {
  // Mode tabs (desktop + mobile)
  document.querySelectorAll('.tab-btn, .mnav-btn[data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => setMode(btn.dataset.mode));
  });
  $('btnOpenDicts').addEventListener('click', openDictModal);
  $('btnEmptyOpenDicts').addEventListener('click', openDictModal);
  $('btnLibraryBack').addEventListener('click', () => setMode(state.prevStudyMode || 'card'));
  $('btnOpenDashboard').addEventListener('click', openDashboardModal);
  $('btnDueReview').addEventListener('click', () => {
    setMode('card');
    selectDictionary('__srs_due__');
  });

  // Examples & SRS rating bar on card
  $('btnToggleExamples').addEventListener('click', toggleWordExamples);
  $('srsBar').addEventListener('click', (e) => {
    const rating = e.target.closest('.srs-btn')?.dataset.srs;
    const w = getCurrentWord();
    if (!rating || !w) return;
    const res = Storage.rateWordSRS(w, rating);
    Storage.recordRead('word');
    updateStatsUI();
    showToast(`已记录「${w.name}」：${res.label}`, 1600);
    stepWord(1, true);
  });

  // Reading Hall bindings
  $('readingSectionTabs').addEventListener('click', (e) => {
    const sec = e.target.dataset.rsec;
    if (!sec) return;
    speech.stop();
    state.readingSection = sec;
    state.activeArticleId = null;
    state.activeBookId = null;
    state.activeFullBookId = null;
    renderReadingView();
  });
  $('readingSubFilters').addEventListener('click', (e) => {
    const st = e.target.dataset.bstage;
    if (!st) return;
    state.bookStageFilter = st;
    renderReadingView();
  });

  // STEM Lab bindings
  $('stemSubjectTabs').addEventListener('click', (e) => {
    const s = e.target.dataset.stemsubj;
    if (!s) return;
    state.stemSubject = s;
    state.stemProblem = null;
    state.stemAnswered = false;
    renderStemView();
  });
  $('btnGoStemFromQuiz').addEventListener('click', () => setMode('stem'));

  // Quiz mode bindings
  $('quizTypeGroup').addEventListener('click', (e) => {
    if (!e.target.dataset.qtype) return;
    state.quizType = e.target.dataset.qtype;
    renderQuizMode();
  });
  $('btnQuizSpeak').addEventListener('click', () => speakCurrentWord(null, false));
  $('btnGoDictationFromQuiz').addEventListener('click', () => setMode('dictation'));

  // Chat / AI Coach bindings
  $('btnChatCallMode').addEventListener('click', () => {
    state.chatCallMode = !state.chatCallMode;
    renderChatView();
    showToast(state.chatCallMode ? '已开启连续通话：外教说完会自动开麦' : '已关闭连续通话模式');
  });
  $('btnChatAIConfig').addEventListener('click', openAIConfigModal);
  $('btnChatCorrections').addEventListener('click', openCorrectionsModal);
  $('btnChatReset').addEventListener('click', () => {
    initChatScenario(state.chatScenarioId);
    showToast('已开启新对话');
  });

  $('chatQuickSamples').addEventListener('click', (e) => {
    const sample = e.target.closest('.sample-chip')?.dataset.text;
    if (sample) sendChatMessage(sample);
  });

  $('chatForm').addEventListener('submit', (e) => {
    e.preventDefault();
    sendChatMessage($('chatInput').value);
  });

  $('btnChatMic').addEventListener('click', () => {
    const micBtn = $('btnChatMic');
    const hint = $('chatMicHint');
    if (recognizer.listening) {
      recognizer.stop();
      micBtn.classList.remove('recording');
      micBtn.textContent = '🎙️';
      hint.classList.add('hidden');
      return;
    }
    startChatMic();
  });

  $('aiProviderSelect').addEventListener('change', (e) => {
    const preset = AI_PROVIDERS[e.target.value];
    if (preset && e.target.value !== 'custom') {
      $('aiBaseUrlInput').value = preset.baseUrl;
      $('aiModelInput').value = preset.model;
    }
  });

  $('btnSaveAIConfig').addEventListener('click', () => {
    state.aiConfig = Storage.saveAIConfig({
      provider: $('aiProviderSelect').value,
      baseUrl: $('aiBaseUrlInput').value.trim(),
      model: $('aiModelInput').value.trim(),
      apiKey: $('aiKeyInput').value.trim(),
      autoSpeakReply: $('aiAutoSpeakReply').checked,
    });
    updateChatAIBadge();
  renderChatVocabBar();
  $('btnChatCallMode')?.classList.toggle('mastered', state.chatCallMode);
  if ($('btnChatCallMode')) {
    $('btnChatCallMode').textContent = state.chatCallMode ? '📞 连续通话中' : '📞 连续通话';
  }
    $('modalAIConfig').classList.add('hidden');
    showToast(state.aiConfig.apiKey ? '已启用真 AI 外教模式！' : '已保存（当前为离线基础纠错模式）');
  });

  $('btnClearAIKey').addEventListener('click', () => {
    $('aiKeyInput').value = '';
    state.aiConfig = Storage.saveAIConfig({ apiKey: '' });
    updateChatAIBadge();
  renderChatVocabBar();
  $('btnChatCallMode')?.classList.toggle('mastered', state.chatCallMode);
  if ($('btnChatCallMode')) {
    $('btnChatCallMode').textContent = state.chatCallMode ? '📞 连续通话中' : '📞 连续通话';
  }
    $('modalAIConfig').classList.add('hidden');
    showToast('已清空 Key，切回离线基础纠错');
  });

  // Theme cycle (4 skins)
  $('btnTheme').addEventListener('click', () => {
    const idx = THEME_ORDER.indexOf(state.settings.theme);
    const next = THEME_ORDER[(idx + 1) % THEME_ORDER.length];
    updateSettings({ theme: next });
    applyTheme(next);
    showToast(`已切换主题：${THEME_NAMES[next]}`);
  });

  $('setThemeGroup').addEventListener('click', (e) => {
    const t = e.target.dataset.theme;
    if (!t) return;
    updateSettings({ theme: t });
    applyTheme(t);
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

  // Library search
  $('dictSearchInput').addEventListener('input', (e) => {
    state.dictQuery = e.target.value;
    renderLibraryView();
  });

  // Settings modal bindings
  $('setAccentGroup').addEventListener('click', (e) => {
    if (e.target.dataset.accent) updateSettings({ accent: e.target.dataset.accent });
  });
  $('setEnVoiceSelect').addEventListener('change', (e) => {
    updateSettings({ enVoice: e.target.value });
    speech.setPreferredVoices({ en: e.target.value, zh: state.settings.zhVoice });
  });
  $('setZhVoiceSelect').addEventListener('change', (e) => {
    updateSettings({ zhVoice: e.target.value });
    speech.setPreferredVoices({ en: state.settings.enVoice, zh: e.target.value });
  });
  $('btnTestEnVoice').addEventListener('click', () => {
    speech.speakSentence("Hi there! Learning English every day makes a huge difference. Let's keep going!", {
      accent: state.settings.accent,
      rate: state.settings.rate,
    });
  });
  $('btnTestZhVoice').addEventListener('click', () => {
    speech.speakWord('床前明月光，疑是地上霜。举头望明月，低头思故乡。', {
      lang: 'zh',
      rate: state.settings.rate,
      poetic: true,
    });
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
    a.download = `xuexibao-backup-${new Date().toISOString().slice(0, 10)}.json`;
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

  $('btnForceUpdate')?.addEventListener('click', async () => {
    showToast('正在清理缓存并获取最新版本...');
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
    } catch {}
    window.location.reload();
  });

  // Keyboard shortcuts (desktop)
  window.addEventListener('keydown', (e) => {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (state.mode === 'library' || state.mode === 'chat') return;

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
  speech.setPreferredVoices({ en: state.settings.enVoice, zh: state.settings.zhVoice });
  updateStatsUI();
  bindEvents();

  // Register PWA Service Worker & auto-reload when updated
  if ('serviceWorker' in navigator) {
    let refreshed = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshed) return;
      refreshed = true;
      window.location.reload();
    });
    navigator.serviceWorker
      .register('./sw.js')
      .then((reg) => reg.update().catch(() => {}))
      .catch(() => {});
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
