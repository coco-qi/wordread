// Dual-engine pronunciation controller: Youdao online audio + Web Speech API fallback

export class SpeechEngine {
  constructor() {
    this.audio = new Audio();
    this.audio.preload = 'auto';
    this.sessionId = 0;
    this.timers = [];
    this.speaking = false;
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

  _speakTTS(text, lang, rate, sid) {
    return new Promise((resolve) => {
      if (sid !== this.sessionId) return resolve('cancelled');
      if (!('speechSynthesis' in window)) return resolve('unsupported');

      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = lang;
        utter.rate = Math.min(2.0, Math.max(0.5, rate));

        let settled = false;
        const done = () => {
          if (settled) return;
          settled = true;
          resolve('ok');
        };
        utter.onend = done;
        utter.onerror = done;

        // Guard against stuck speechSynthesis on some mobile browsers
        const guard = setTimeout(done, Math.max(3500, text.length * 260));
        this.timers.push(guard);

        window.speechSynthesis.speak(utter);
      } catch {
        resolve('error');
      }
    });
  }

  async speakWord(word, { lang = 'en', accent = 'us', rate = 1.0, repeat = 1, onStateChange = null } = {}) {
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
        await this._speakTTS(word, 'zh-CN', rate, sid);
      } else {
        const res = await this._playAudioOnce(word, accent, rate, sid);
        if (res === 'cancelled') break;
        if (res === 'fallback') {
          await this._speakTTS(word, ttsLang, rate, sid);
        }
      }
      if (i < times - 1 && sid === this.sessionId) {
        const ok = await this._wait(360, sid);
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
    await this._speakTTS(text, 'zh-CN', Math.min(1.4, rate), sid);
    return sid === this.sessionId;
  }

  async speakSentence(text, { accent = 'us', rate = 1.0 } = {}) {
    if (!text) return false;
    this.stop();
    const sid = this.sessionId;
    this.speaking = true;
    const lang = accent === 'uk' ? 'en-GB' : 'en-US';
    await this._speakTTS(text, lang, rate, sid);
    if (sid === this.sessionId) {
      this.speaking = false;
      return true;
    }
    return false;
  }
}
