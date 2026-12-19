// Natural expressive pronunciation engine:
// - English words: Real human Youdao dictionary studio audio + top-ranked Neural/Natural Web Speech fallback
// - English sentences & Chinese subjects: Smart Neural/Natural voice ranking + punctuation-aware breathing pauses & prosody

const VOICE_PRIORITY = {
  'zh-CN': [
    /xiaoxiao.*natural|晓晓.*natural/i,
    /xiaoyi.*natural|晓伊.*natural/i,
    /yunxi.*natural|云希.*natural/i,
    /natural|neural|online/i,
    /xiaoxiao|yunxi|xiaoyi/i,
    /siri|enhanced|premium/i,
    /google\s*普通话|tingting|ting-ting|meijia|sinji/i,
    /zh[-_]cn/i,
  ],
  'en-US': [
    /aria.*natural|jenny.*natural|ava.*natural|andrew.*natural|guy.*natural/i,
    /natural|neural|online/i,
    /siri|enhanced|premium/i,
    /google\s*us\s*english/i,
    /samantha|alex|ava|allison|nicky|aria|jenny/i,
    /en[-_]us/i,
  ],
  'en-GB': [
    /sonia.*natural|libby.*natural|ryan.*natural|maisie.*natural/i,
    /natural|neural|online/i,
    /siri|enhanced|premium/i,
    /google\s*uk\s*english/i,
    /daniel|serena|kate|oliver|martha/i,
    /en[-_]gb/i,
  ],
};

function scoreVoice(voice, targetLang) {
  const langNorm = (voice.lang || '').toLowerCase().replace('_', '-');
  const targetNorm = targetLang.toLowerCase();
  const basePrefix = targetNorm.split('-')[0];

  if (!langNorm.startsWith(basePrefix)) return -1;

  let score = langNorm === targetNorm ? 40 : 15;
  const hay = `${voice.name} ${voice.voiceURI || ''}`;
  const rules = VOICE_PRIORITY[targetLang] || [];
  rules.forEach((re, idx) => {
    if (re.test(hay)) {
      score += (rules.length - idx) * 18;
    }
  });
  // Demote ancient robotic desktop SAPI voices if better ones exist
  if (/david|zira|huihui|kangkang|yaoyao|espeak/i.test(hay) && !/natural|neural|online/i.test(hay)) {
    score -= 25;
  }
  return score;
}

export class SpeechEngine {
  constructor() {
    this.audio = new Audio();
    this.audio.preload = 'auto';
    this.sessionId = 0;
    this.timers = [];
    this.speaking = false;
    this.voices = [];
    this.preferredVoices = { en: '', zh: '' }; // optional user-selected voiceURI

    if ('speechSynthesis' in window) {
      const refresh = () => {
        try {
          this.voices = window.speechSynthesis.getVoices() || [];
        } catch {}
      };
      refresh();
      window.speechSynthesis.onvoiceschanged = refresh;
    }
  }

  setPreferredVoices({ en = '', zh = '' } = {}) {
    this.preferredVoices = { en: en || '', zh: zh || '' };
  }

  getRankedVoices(targetLang) {
    if ('speechSynthesis' in window && this.voices.length === 0) {
      try {
        this.voices = window.speechSynthesis.getVoices() || [];
      } catch {}
    }
    return this.voices
      .map((v) => ({ voice: v, score: scoreVoice(v, targetLang) }))
      .filter((x) => x.score >= 0)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.voice);
  }

  pickBestVoice(targetLang) {
    const isZh = targetLang.toLowerCase().startsWith('zh');
    const preferredUri = isZh ? this.preferredVoices.zh : this.preferredVoices.en;
    const ranked = this.getRankedVoices(targetLang);
    if (preferredUri) {
      const exact = ranked.find((v) => v.voiceURI === preferredUri || v.name === preferredUri);
      if (exact) return exact;
    }
    return ranked[0] || null;
  }

  stop() {
    this.sessionId += 1;
    this.speaking = false;
    for (const t of this.timers) clearTimeout(t);
    this.timers = [];
    try {
      this.audio.pause();
      this.audio.currentTime = 0;
    } catch {}
    try {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {}
  }

  _wait(ms, sid) {
    return new Promise((resolve) => {
      const t = setTimeout(() => {
        resolve(sid === this.sessionId);
      }, ms);
      this.timers.push(t);
    });
  }

  _playAudioOnce(word, accent, rate, sid) {
    return new Promise((resolve) => {
      if (sid !== this.sessionId) return resolve('cancelled');

      const type = accent === 'uk' ? 1 : 2; // 1: UK, 2: US
      const url = `https://dict.youdao.com/dictvoice?audio=${encodeURIComponent(word)}&type=${type}`;

      let settled = false;
      const done = (status) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        this.audio.onended = null;
        this.audio.onerror = null;
        resolve(status);
      };

      const timeoutId = setTimeout(() => {
        try { this.audio.pause(); } catch {}
        done('fallback');
      }, 3200);
      this.timers.push(timeoutId);

      this.audio.onended = () => done('ok');
      this.audio.onerror = () => done('fallback');

      try {
        this.audio.src = url;
        this.audio.playbackRate = Math.min(2.0, Math.max(0.5, rate));
        const p = this.audio.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => done('fallback'));
        }
      } catch {
        done('fallback');
      }
    });
  }

  _speakSegment(text, lang, rate, pitch, sid) {
    return new Promise((resolve) => {
      if (sid !== this.sessionId) return resolve('cancelled');
      if (!('speechSynthesis' in window)) return resolve('unsupported');

      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = lang;
        utter.rate = Math.min(1.8, Math.max(0.55, rate));
        utter.pitch = pitch;

        const bestVoice = this.pickBestVoice(lang);
        if (bestVoice) utter.voice = bestVoice;

        let settled = false;
        const done = () => {
          if (settled) return;
          settled = true;
          resolve('ok');
        };
        utter.onend = done;
        utter.onerror = done;

        const guard = setTimeout(done, Math.max(4000, text.length * 320));
        this.timers.push(guard);

        window.speechSynthesis.speak(utter);
      } catch {
        resolve('error');
      }
    });
  }

  // Expressive prosody: splits passages into natural breath phrases with gentle pauses & intonation
  async _speakExpressive(text, lang, baseRate, sid, { poetic = false } = {}) {
    const clean = String(text || '').replace(/【[^】]+】/g, '').trim();
    if (!clean) return 'ok';

    // Split on sentence boundaries while keeping punctuation for natural intonation
    const segments = clean
      .split(/(?<=[。！？；!?;])\s*/)
      .map((s) => s.trim())
      .filter(Boolean);

    const rate = poetic ? Math.max(0.76, baseRate * 0.88) : baseRate;

    for (let i = 0; i < segments.length; i++) {
      if (sid !== this.sessionId) return 'cancelled';
      const seg = segments[i];
      // Slight natural pitch warmth for questions/exclamations vs calm statements
      let pitch = poetic ? 0.98 : 1.03;
      if (/[？?]$/.test(seg)) pitch = 1.08;
      else if (/[！!]$/.test(seg)) pitch = 1.06;

      await this._speakSegment(seg, lang, rate, pitch, sid);
      if (i < segments.length - 1 && sid === this.sessionId) {
        const pauseMs = poetic ? 360 : 220;
        const ok = await this._wait(pauseMs, sid);
        if (!ok) return 'cancelled';
      }
    }
    return 'ok';
  }

  async speakWord(word, { lang = 'en', accent = 'us', rate = 1.0, repeat = 1, poetic = false, onStateChange = null } = {}) {
    if (!word) return false;
    this.stop();
    const sid = this.sessionId;
    this.speaking = true;
    onStateChange?.(true);

    const ttsLang = lang === 'zh' ? 'zh-CN' : accent === 'uk' ? 'en-GB' : 'en-US';
    const times = Math.max(1, Math.min(3, Number(repeat) || 1));

    for (let i = 0; i < times; i++) {
      if (sid !== this.sessionId) break;
      if (lang === 'zh') {
        await this._speakExpressive(word, 'zh-CN', rate, sid, { poetic });
      } else {
        const res = await this._playAudioOnce(word, accent, rate, sid);
        if (res === 'cancelled') break;
        if (res === 'fallback') {
          await this._speakExpressive(word, ttsLang, rate, sid);
        }
      }
      if (i < times - 1 && sid === this.sessionId) {
        const ok = await this._wait(380, sid);
        if (!ok) break;
      }
    }

    if (sid === this.sessionId) {
      this.speaking = false;
      onStateChange?.(false);
      return true;
    }
    return false;
  }

  async speakChinese(text, rate = 1.0) {
    if (!text) return false;
    const sid = this.sessionId;
    await this._speakExpressive(text, 'zh-CN', Math.min(1.3, rate), sid);
    return sid === this.sessionId;
  }

  async speakSentence(text, { accent = 'us', rate = 1.0 } = {}) {
    if (!text) return false;
    this.stop();
    const sid = this.sessionId;
    this.speaking = true;
    const lang = accent === 'uk' ? 'en-GB' : 'en-US';
    await this._speakExpressive(text, lang, rate, sid);
    if (sid === this.sessionId) {
      this.speaking = false;
      return true;
    }
    return false;
  }
}
