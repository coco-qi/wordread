// English Conversation Coach: SpeechRecognition + Offline Grammar Corrector + OpenAI-compatible AI Tutor

export const SCENARIOS = [
  {
    id: 'free',
    name: '日常自由聊',
    badge: 'Daily',
    opening: "Hi! I'm Emma, your English speaking coach. How's your day going so far?",
    openingZh: '嗨！我是你的英语口语教练 Emma，你今天过得怎么样？',
    systemHint: 'friendly daily casual conversation',
  },
  {
    id: 'cafe',
    name: '咖啡馆点单',
    badge: 'Cafe',
    opening: 'Welcome to Sunny Coffee! What can I get started for you today?',
    openingZh: '欢迎来到 Sunny Coffee！今天想点些什么？',
    systemHint: 'ordering coffee and snacks at a cafe as a friendly barista',
  },
  {
    id: 'travel',
    name: '出国旅行',
    badge: 'Travel',
    opening: 'Hello! Are you traveling for business or pleasure? Let me know if you need directions or hotel help.',
    openingZh: '你好！你是出差还是旅游？需要问路或酒店帮助都可以告诉我。',
    systemHint: 'helping a traveler at an airport, hotel, or city street',
  },
  {
    id: 'interview',
    name: '英语面试',
    badge: 'Job',
    opening: 'Thanks for coming in today. Could you start by briefly introducing yourself?',
    openingZh: '感谢你今天来面试。能先简单介绍一下你自己吗？',
    systemHint: 'a polite job interviewer asking practical interview questions',
  },
  {
    id: 'ielts',
    name: '四六级/雅思口语',
    badge: 'Exam',
    opening: "Let's practice speaking! Tell me about a hobby or skill you've been learning recently.",
    openingZh: '我们来练口语吧！聊聊你最近在学的一个爱好或技能。',
    systemHint: 'an encouraging IELTS / CET speaking examiner asking follow-up questions',
  },
  {
    id: 'vocab',
    name: '🎯 词库造句实战',
    badge: 'Vocab',
    opening: "Let's turn passive vocabulary into active speaking! Try making a sentence using any of the target words shown above.",
    openingZh: '把刚背的单词用出来！试着用上方显示的任意目标词造一个英语句子，我会帮你纠错并继续对话。',
    systemHint: 'helping the learner actively use target vocabulary words in natural English sentences and praising when they use them correctly',
  },
];

export const AI_PROVIDERS = {
  deepseek: {
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
  },
  qwen: {
    label: '通义千问 (阿里云)',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'qwen-plus',
  },
  siliconflow: {
    label: '硅基流动 (SiliconFlow)',
    baseUrl: 'https://api.siliconflow.cn/v1',
    model: 'Qwen/Qwen2.5-7B-Instruct',
  },
  openai: {
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-4o-mini',
  },
  custom: {
    label: '自定义 OpenAI 兼容接口',
    baseUrl: '',
    model: '',
  },
};

// Common grammar & Chinglish rules for instant offline feedback (no API key required)
const OFFLINE_RULES = [
  {
    re: /\bI\s+(is|are)\b/gi,
    fix: (m) => m.replace(/\b(is|are)\b/i, 'am'),
    why: '主语 I 后面 be 动词要用 am（I am），不能用 is 或 are。',
  },
  {
    re: /\b(he|she|it)\s+are\b/gi,
    fix: (m, s) => `${s} is`,
    why: '第三人称单数 he/she/it 后面 be 动词要用 is。',
  },
  {
    re: /\b(you|we|they)\s+is\b/gi,
    fix: (m, s) => `${s} are`,
    why: '主语 you/we/they 后面 be 动词要用 are。',
  },
  {
    re: /\b(he|she|it)\s+have\b/gi,
    fix: (m, s) => `${s} has`,
    why: '第三人称单数一般现在时要用 has，而不是 have。',
  },
  {
    re: /\b(he|she|it)\s+don't\b/gi,
    fix: (m, s) => `${s} doesn't`,
    why: '第三人称单数否定要用 doesn\'t。',
  },
  {
    re: /\b(he|she|it)\s+(like|want|go|need|know|think|work|live)\b/gi,
    fix: (m, s, v) => `${s} ${v.toLowerCase() === 'go' ? 'goes' : v + 's'}`,
    why: '第三人称单数（he/she/it）一般现在时动词需要加 -s/-es。',
  },
  {
    re: /\b(I|you|we|they)\s+doesn't\b/gi,
    fix: (m, s) => `${s} don't`,
    why: '主语 I/you/we/they 否定要用 don\'t，不能用 doesn\'t。',
  },
  {
    re: /\bvery\s+like\s+([^,.!?]+)/gi,
    fix: (m, obj) => `like ${obj.trim()} very much`,
    why: '中式英语提示：英文不说 "very like"，要说 "like ... very much" 或 "really like ..."。',
  },
  {
    re: /\bI\s+very\s+(happy|tired|busy|hungry|excited|sad|good|fine|nervous)\b/gi,
    fix: (m, adj) => `I am very ${adj}`,
    why: '形容词前不能缺少 be 动词，需要说 "I am very ..."。',
  },
  {
    re: /\bgo\s+to\s+home\b/gi,
    fix: () => 'go home',
    why: 'home 在这里作副词，前面不加 to，直接说 "go home"。',
  },
  {
    re: /\blisten\s+(music|english|songs?|podcast|radio)\b/gi,
    fix: (m, obj) => `listen to ${obj}`,
    why: 'listen 是不及物动词，接宾语时必须加介词 to（listen to ...）。',
  },
  {
    re: /\b(open|close)\s+the\s+(light|lights|tv|computer|ac|air conditioner)\b/gi,
    fix: (m, act, obj) => `${act.toLowerCase() === 'open' ? 'turn on' : 'turn off'} the ${obj}`,
    why: '中式英语提示：开关电器/灯要用 "turn on / turn off"，不用 open / close。',
  },
  {
    re: /\bplay\s+(my\s+|the\s+)?phone\b/gi,
    fix: () => 'use my phone',
    why: '英文“玩手机”不说 "play phone"，地道说法是 "use my phone" 或 "scroll on my phone"。',
  },
  {
    re: /\bno\s+have\b/gi,
    fix: () => "don't have",
    why: '表达“没有”要用 "don\'t have"，不能直译成 "no have"。',
  },
  {
    re: /\b(want|need|like|plan|hope|decide)\s+(go|eat|buy|see|learn|study|drink|sleep|travel|visit|work)\b/gi,
    fix: (m, v1, v2) => `${v1} to ${v2}`,
    why: '动词 want/need/plan/hope 后接另一个动词时，中间要加不定式 to。',
  },
  {
    re: /\b(can|could|will|would|should|must)\s+to\s+([a-z]+)/gi,
    fix: (m, mod, v) => `${mod} ${v}`,
    why: '情态动词（can/will/should 等）后直接加动词原形，不加 to。',
  },
  {
    re: /\bdiscuss\s+about\b/gi,
    fix: () => 'discuss',
    why: 'discuss 本身就是及物动词（讨论某事），后面不加 about。',
  },
  {
    re: /\breturn\s+back\b/gi,
    fix: () => 'return',
    why: 'return 已包含“回来”的意思，不与 back 连用（或用 go back / come back）。',
  },
  {
    re: /\bmarry\s+with\b/gi,
    fix: () => 'marry',
    why: 'marry 作动词直接接人（marry someone），不加 with。',
  },
  {
    re: /\ba\s+(apple|orange|umbrella|hour|idea|english|email|egg|airport|office)\b/gi,
    fix: (m, w) => `an ${w}`,
    why: '元音音素开头的名词前不定冠词要用 an，而不是 a。',
  },
  {
    re: /\byesterday\b(.*)/gi,
    fix: (m, rest) => {
      const map = { go: 'went', eat: 'ate', buy: 'bought', see: 'saw', drink: 'drank', do: 'did', have: 'had', use: 'used', play: 'played' };
      const fixedRest = rest.replace(/\b(go|eat|buy|see|drink|do|have|use|play)\b/gi, (v) => map[v.toLowerCase()] || v);
      return `yesterday${fixedRest}`;
    },
    why: '句子有过去时间词 yesterday，动词需要改为一般过去时。',
  },
  {
    re: /\bhow\s+to\s+say\b/gi,
    fix: () => 'how do you say',
    why: '完整疑问句要说 "How do you say ... in English?"，比 "how to say" 更自然正确。',
  },
];

const OFFLINE_FOLLOWUPS = {
  free: [
    { en: "That's interesting! What do you usually do in your free time?", zh: '真有意思！你空闲时间通常喜欢做什么？' },
    { en: 'Sounds great! Could you tell me a bit more about that?', zh: '听起来不错！能再多和我聊聊吗？' },
    { en: 'I see! What are your plans for this weekend?', zh: '明白了！你这周末有什么计划？' },
    { en: 'Nice! Have you watched any good movies or read interesting books lately?', zh: '不错！你最近有看什么好电影或好书吗？' },
  ],
  cafe: [
    { en: 'Got it! Would you like that hot or iced, and what size?', zh: '好的！请问要热的还是冰的，什么杯型？' },
    { en: 'Sure thing! Would you like any milk, sugar, or a pastry with that?', zh: '没问题！需要加奶、加糖，或者来点甜点吗？' },
    { en: 'Coming right up! Will that be for here or to go?', zh: '马上好！请问是堂食还是打包带走？' },
  ],
  travel: [
    { en: 'Sure! How long are you planning to stay in the city?', zh: '当然！你打算在这座城市待多久？' },
    { en: 'You can take Line 2 and get off at Central Station. Do you need a map?', zh: '你可以坐 2 号线在中央车站下车，需要地图吗？' },
    { en: 'That sounds like a wonderful trip! What places are you most excited to visit?', zh: '听起来是很棒的旅行！你最期待去哪些地方？' },
  ],
  interview: [
    { en: 'Thank you for sharing! What would you say is your biggest strength?', zh: '谢谢分享！你觉得自己最大的优势是什么？' },
    { en: 'Great background. Why are you interested in this role?', zh: '很棒的经历。你为什么对这个岗位感兴趣？' },
    { en: 'Could you share a challenging project you worked on and how you solved it?', zh: '能分享一个你遇到过的挑战性项目以及你是如何解决的吗？' },
  ],
  ielts: [
    { en: 'Good point! Why do you think this is popular among young people today?', zh: '很好的观点！你认为这为什么在如今的年轻人中很受欢迎？' },
    { en: 'Interesting perspective. How has it changed compared to five years ago?', zh: '很有意思的角度。和五年前相比有什么变化？' },
    { en: 'Could you give a specific example from your own experience?', zh: '能结合你自己的经历举一个具体的例子吗？' },
  ],
  vocab: [
    { en: 'Nice try! Can you use another target word above to continue the story?', zh: '很棒的尝试！能再用上方另一个目标词接着说一句吗？' },
    { en: 'Well done putting that word into practice! Try making a question with one of the target words.', zh: '学以致用很棒！试着用其中一个目标词造一个疑问句吧。' },
    { en: 'Great effort! Speaking new words out loud helps lock them into memory. Ready for the next one?', zh: '很棒！把新词大声说出来最能加深记忆。准备好用下一个词了吗？' },
  ],
};

// Word-level LCS diff highlighter: renders wrong/removed words in red strikethrough and fixed/added words in green
export function buildWordDiffHtml(original, corrected) {
  const esc = (s) =>
    String(s || '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;');

  const a = String(original || '').trim().split(/\s+/).filter(Boolean);
  const b = String(corrected || '').trim().split(/\s+/).filter(Boolean);
  const m = a.length;
  const n = b.length;

  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i].toLowerCase() === b[j].toLowerCase()) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const out = [];
  let i = 0;
  let j = 0;
  while (i < m || j < n) {
    if (i < m && j < n && a[i].toLowerCase() === b[j].toLowerCase()) {
      if (a[i] !== b[j]) {
        out.push(`<del class="diff-del">${esc(a[i])}</del> <ins class="diff-ins">${esc(b[j])}</ins>`);
      } else {
        out.push(esc(b[j]));
      }
      i++;
      j++;
    } else if (j < n && (i === m || dp[i][j + 1] >= dp[i + 1][j])) {
      out.push(`<ins class="diff-ins">${esc(b[j])}</ins>`);
      j++;
    } else {
      out.push(`<del class="diff-del">${esc(a[i])}</del>`);
      i++;
    }
  }
  return out.join(' ');
}

function capitalizeSentence(str) {
  let s = str.trim();
  if (!s) return s;
  s = s.replace(/\bi\b/g, 'I');
  s = s.charAt(0).toUpperCase() + s.slice(1);
  if (!/[.!?]$/.test(s)) s += '.';
  return s;
}

export function analyzeOffline(userText, scenarioId = 'free', turnIndex = 0) {
  const original = userText.trim();
  let corrected = original;
  const reasons = [];

  for (const rule of OFFLINE_RULES) {
    if (rule.re.test(corrected)) {
      rule.re.lastIndex = 0;
      corrected = corrected.replace(rule.re, rule.fix);
      reasons.push(rule.why);
    }
    rule.re.lastIndex = 0;
  }

  // Check standalone lowercase 'i'
  if (/\bi\b/.test(original) && !reasons.some((r) => r.includes('大写'))) {
    corrected = corrected.replace(/\bi\b/g, 'I');
    reasons.push('英文中表示“我”的代词 I 无论在句中任何位置都要大写。');
  }

  const normalizedOrig = capitalizeSentence(original);
  const normalizedFix = capitalizeSentence(corrected);
  const hasError = reasons.length > 0;

  // Build native upgrade suggestion
  let native = normalizedFix;
  if (/^i am fine/i.test(normalizedFix)) {
    native = "I'm doing great, thanks for asking!";
  } else if (/^i like /i.test(normalizedFix)) {
    native = normalizedFix.replace(/^I like /i, "I'm really into ");
  } else if (/^i want to /i.test(normalizedFix)) {
    native = normalizedFix.replace(/^I want to /i, "I'd love to ");
  }

  const pool = OFFLINE_FOLLOWUPS[scenarioId] || OFFLINE_FOLLOWUPS.free;
  const next = pool[turnIndex % pool.length];

  return {
    source: 'offline',
    isCorrect: !hasError,
    original,
    corrected: hasError ? normalizedFix : normalizedOrig,
    native,
    explanation: hasError
      ? reasons.join(' ')
      : '语法很棒，没有发现明显错误！（当前为内置离线基础纠错；在右上角「AI配置」填入 DeepSeek / 千问 / OpenAI 等 Key 即可解锁深度语义纠错与自由外教对话）',
    reply: next.en,
    replyZh: next.zh,
  };
}

function extractJSON(rawText) {
  const trimmed = String(rawText || '').trim();
  try {
    return JSON.parse(trimmed);
  } catch {}
  const match = trimmed.match(/\{[\s\S]*\}/);
  if (match) {
    return JSON.parse(match[0]);
  }
  throw new Error('模型返回格式无法解析为 JSON');
}

export async function analyzeWithAI(userText, scenarioId, history, aiConfig) {
  const scenario = SCENARIOS.find((s) => s.id === scenarioId) || SCENARIOS[0];
  const baseUrl = (aiConfig.baseUrl || '').replace(/\/+$/, '');
  const apiKey = (aiConfig.apiKey || '').trim();
  const model = (aiConfig.model || '').trim();

  if (!baseUrl || !apiKey || !model) {
    throw new Error('请先填写完整的 API Base URL、Model 和 API Key');
  }

  const systemPrompt = `You are Emma, a warm, encouraging native English speaking coach practicing "${scenario.systemHint}" with a Chinese learner.
For the user's latest English message, carefully check grammar, tense, prepositions, articles, word choice, and Chinglish.
You MUST reply ONLY with a valid JSON object (no markdown fences, no extra text) using this exact schema:
{
  "isCorrect": true or false (false if there is any grammar/spelling/Chinglish mistake),
  "corrected": "The corrected English version of what the user meant (if already correct, return the polished sentence)",
  "native": "A more natural, idiomatic native-speaker way to say the same thing",
  "explanation": "Concise Chinese explanation of what was wrong and why (or brief praise in Chinese if correct)",
  "reply": "Your natural, engaging English reply (1-2 sentences) continuing the conversation with a follow-up question",
  "replyZh": "Natural Chinese translation of your reply"
}`;

  const recentMsgs = history.slice(-6).map((m) => ({
    role: m.role === 'user' ? 'user' : 'assistant',
    content: m.role === 'user' ? m.text : m.reply || m.text,
  }));

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.5,
      messages: [
        { role: 'system', content: systemPrompt },
        ...recentMsgs,
        { role: 'user', content: userText },
      ],
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`API 请求失败 (${res.status}): ${errText.slice(0, 120) || res.statusText}`);
  }

  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content;
  const parsed = extractJSON(content);

  return {
    source: 'ai',
    isCorrect: Boolean(parsed.isCorrect),
    original: userText,
    corrected: parsed.corrected || userText,
    native: parsed.native || parsed.corrected || userText,
    explanation: parsed.explanation || '',
    reply: parsed.reply || "That's great! Tell me more.",
    replyZh: parsed.replyZh || '',
  };
}

// Browser Web Speech Recognition wrapper (supports iOS Safari, Android Chrome, Desktop Chrome/Edge)
export class SpeechRecognizer {
  constructor() {
    const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
    this.supported = Boolean(Ctor);
    this.Ctor = Ctor;
    this.rec = null;
    this.listening = false;
  }

  start({ onInterim, onFinal, onError, onEnd }) {
    if (!this.supported) {
      onError?.('当前浏览器不支持语音识别，请直接打字或使用 Safari / Chrome。');
      return false;
    }
    this.stop();

    const rec = new this.Ctor();
    rec.lang = 'en-US';
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;

    let finalText = '';
    rec.onstart = () => {
      this.listening = true;
    };
    rec.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) finalText += t;
        else interim += t;
      }
      onInterim?.((finalText + interim).trim());
    };
    rec.onerror = (e) => {
      const map = {
        'not-allowed': '麦克风权限被拒绝，请在浏览器设置中允许使用麦克风。',
        'no-speech': '没有听到声音，请靠近麦克风再试一次。',
        network: '语音识别网络不可用，请检查网络或直接打字输入。',
      };
      onError?.(map[e.error] || `语音识别出错：${e.error}`);
    };
    rec.onend = () => {
      this.listening = false;
      onEnd?.(finalText.trim());
      if (finalText.trim()) onFinal?.(finalText.trim());
    };

    this.rec = rec;
    try {
      rec.start();
      return true;
    } catch {
      this.listening = false;
      onError?.('无法启动麦克风，请稍后重试。');
      return false;
    }
  }

  stop() {
    if (this.rec && this.listening) {
      try {
        this.rec.stop();
      } catch {}
    }
    this.listening = false;
  }
}
