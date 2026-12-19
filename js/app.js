import { Storage } from './storage.js';
import { DictManager } from './dictManager.js';
import { SpeechEngine } from './speech.js';
import { SCENARIOS, AI_PROVIDERS, analyzeOffline, analyzeWithAI, SpeechRecognizer } from './chatCoach.js';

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
  // Dict modal
  dictCategory: '推荐',
  dictQuery: '',
  // Chat / AI Coach mode
  chatScenarioId: 'free',
  chatMessages: [],
  chatSending: false,
  aiConfig: Storage.getAIConfig(),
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
  const isChat = state.mode === 'chat';
  document.querySelector('.subbar')?.classList.toggle('hidden', isChat);
  document.querySelector('.progress-track')?.classList.toggle('hidden', isChat);

  const hasWords = state.allWords.length > 0;
  $('emptyState').classList.toggle('hidden', isChat || hasWords);

  const views = {
    card: $('viewCard'),
    listen: $('viewListen'),
    dictation: $('viewDictation'),
    list: $('viewList'),
    chat: $('viewChat'),
  };

  Object.entries(views).forEach(([k, el]) => {
    if (!el) return;
    if (k === 'chat') {
      el.classList.toggle('hidden', !isChat);
    } else {
      el.classList.toggle('hidden', !hasWords || state.mode !== k);
    }
  });

  if (isChat) {
    renderChatView();
    return;
  }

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

// ==================== AI ENGLISH CHAT & CORRECTION ====================
function initChatScenario(scenarioId) {
  state.chatScenarioId = scenarioId;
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
  state.chatMessages.push({ role: 'correction', data: result });
  state.chatMessages.push({
    role: 'tutor',
    text: result.reply,
    zh: result.replyZh,
    showZh: false,
  });
  Storage.recordRead();
  updateStatsUI();
  renderChatView();

  if (state.aiConfig.autoSpeakReply) {
    speech.speakSentence(result.reply, { accent: state.settings.accent, rate: state.settings.rate });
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
  $('btnOpenDicts').addEventListener('click', openDictModal);
  $('btnEmptyOpenDicts').addEventListener('click', openDictModal);

  // Chat / AI Coach bindings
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
    $('modalAIConfig').classList.add('hidden');
    showToast(state.aiConfig.apiKey ? '已启用真 AI 外教模式！' : '已保存（当前为离线基础纠错模式）');
  });

  $('btnClearAIKey').addEventListener('click', () => {
    $('aiKeyInput').value = '';
    state.aiConfig = Storage.saveAIConfig({ apiKey: '' });
    updateChatAIBadge();
    $('modalAIConfig').classList.add('hidden');
    showToast('已清空 Key，切回离线基础纠错');
  });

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
