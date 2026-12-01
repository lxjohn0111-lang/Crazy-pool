// CrazyGames SDK v3 wrapper with safe fallbacks (works on localhost / other hosts too).

class CrazySDK {
  constructor() {
    this.cg = null;
    this.env = 'disabled';
    this.ready = false;
    this.inGameplay = false;
    this.adPlaying = false;
    this.muteListeners = [];
    this.adListeners = [];
    this.user = null;
    this.lastMidgame = 0;
    this.useCloud = false;
    this.authListeners = [];
    const flush = () => this.flushAll();
    window.addEventListener('pagehide', flush);
    window.addEventListener('beforeunload', flush);
    document.addEventListener('visibilitychange', () => document.hidden && flush());
  }

  async init() {
    try {
      const sdk = window.CrazyGames && window.CrazyGames.SDK;
      if (!sdk) throw new Error('SDK script not loaded');
      await sdk.init();
      this.cg = sdk;
      this.env = sdk.environment || 'crazygames';
      this.ready = true;
      this.useCloud = this.env === 'crazygames' || this.env === 'local';
      try {
        sdk.game.addSettingsChangeListener(() => this.emitMute());
      } catch (e) {
        /* ignore */
      }
      try {
        // player logs in / out mid-session -> SDK.data now points at their account
        sdk.user?.addAuthListener?.((user) => {
          this.user = user || null;
          for (const fn of this.authListeners) fn(this.user);
        });
      } catch (e) {
        /* ignore */
      }
    } catch (e) {
      console.info('[CrazyGames] SDK unavailable, running standalone:', e.message);
      this.ready = false;
    }
    return this.ready;
  }

  get settingsMuted() {
    try {
      return !!this.cg?.game?.settings?.muteAudio;
    } catch {
      return false;
    }
  }

  onMuteChange(fn) {
    this.muteListeners.push(fn);
  }
  emitMute() {
    for (const fn of this.muteListeners) fn(this.settingsMuted || this.adPlaying);
  }

  call(path, ...args) {
    if (!this.cg) return undefined;
    try {
      const parts = path.split('.');
      let obj = this.cg;
      for (let i = 0; i < parts.length - 1; i++) obj = obj[parts[i]];
      const fn = obj[parts[parts.length - 1]];
      return typeof fn === 'function' ? fn.apply(obj, args) : undefined;
    } catch (e) {
      console.warn('[CrazyGames]', path, e);
      return undefined;
    }
  }

  loadingStart() {
    this.call('game.loadingStart');
  }
  loadingStop() {
    this.call('game.loadingStop');
  }
  gameplayStart() {
    if (this.inGameplay || this.adPlaying) return;
    this.inGameplay = true;
    this.call('game.gameplayStart');
  }
  gameplayStop() {
    if (!this.inGameplay) return;
    this.inGameplay = false;
    this.call('game.gameplayStop');
  }
  happytime() {
    this.call('game.happytime');
  }

  requestAd(type) {
    return new Promise((resolve) => {
      if (!this.cg) {
        // standalone: pretend rewarded ads succeed so players still get rewards in dev
        resolve(type === 'rewarded');
        return;
      }
      const wasPlaying = this.inGameplay;
      if (wasPlaying) this.gameplayStop();
      let done = false;
      const finish = (ok) => {
        if (done) return;
        done = true;
        this.adPlaying = false;
        this.emitMute();
        for (const fn of this.adListeners) fn(false);
        if (wasPlaying) this.gameplayStart();
        resolve(ok);
      };
      try {
        this.cg.ad.requestAd(type, {
          adStarted: () => {
            this.adPlaying = true;
            this.emitMute();
            for (const fn of this.adListeners) fn(true);
          },
          adFinished: () => finish(true),
          adError: (err) => {
            console.info('[CrazyGames] ad error', err);
            finish(false);
          },
        });
      } catch (e) {
        finish(false);
      }
    });
  }

  async midgameAd() {
    const now = Date.now();
    if (now - this.lastMidgame < 60000) return false;
    this.lastMidgame = now;
    return this.requestAd('midgame');
  }

  rewardedAd() {
    return this.requestAd('rewarded');
  }

  async getUser() {
    if (!this.cg) return null;
    try {
      this.user = await this.cg.user.getUser();
    } catch {
      this.user = null;
    }
    return this.user;
  }

  // ---- persistent data -------------------------------------------------------------
  // On CrazyGames all progress goes through the SDK Data module (SDK.data): it is stored
  // by the SDK for guests and synced to the player's CrazyGames account when logged in.
  // localStorage is only used when the game runs outside CrazyGames (other hosts / dev).
  get dataModule() {
    if (!this.ready || !this.useCloud) return null;
    try {
      const dm = this.cg && this.cg.data;
      return dm && typeof dm.getItem === 'function' && typeof dm.setItem === 'function' ? dm : null;
    } catch {
      return null;
    }
  }

  localGet(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }
  localSet(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* storage blocked */
    }
  }

  getItem(key) {
    const dm = this.dataModule;
    if (!dm) return this.localGet(key);
    let v = null;
    try {
      v = dm.getItem(key);
    } catch (e) {
      console.warn('[CrazyGames] data.getItem failed', e);
    }
    if (v != null) return v;
    // one-time migration: a save written by an older build to localStorage moves into SDK.data
    const legacy = this.localGet(key);
    if (legacy != null) {
      this.setItem(key, legacy, { immediate: true });
      try {
        localStorage.removeItem(key);
      } catch {
        /* ignore */
      }
    }
    return legacy;
  }

  // Writes are throttled (max one SDK write per key every few seconds, trailing write
  // guaranteed) and flushed immediately on important moments and when the page hides.
  setItem(key, value, opts = {}) {
    const dm = this.dataModule;
    if (!dm) {
      this.localSet(key, value);
      return;
    }
    this.pending ||= {};
    this.timers ||= {};
    this.lastWrite ||= {};
    this.pending[key] = value;
    const gap = 3000;
    const since = Date.now() - (this.lastWrite[key] || 0);
    if (opts.immediate || since >= gap) this.flush(key);
    else if (!this.timers[key]) this.timers[key] = setTimeout(() => this.flush(key), gap - since);
  }

  flush(key) {
    if (!this.pending || this.pending[key] === undefined) return;
    clearTimeout(this.timers[key]);
    this.timers[key] = null;
    const v = this.pending[key];
    delete this.pending[key];
    const dm = this.dataModule;
    try {
      if (!dm) throw new Error('data module unavailable');
      dm.setItem(key, v);
      this.lastWrite[key] = Date.now();
    } catch (e) {
      console.warn('[CrazyGames] data.setItem failed, keeping a local copy', e);
      this.localSet(key, v);
    }
  }

  flushAll() {
    if (!this.pending) return;
    for (const k of Object.keys(this.pending)) this.flush(k);
  }

  onAuthChange(fn) {
    this.authListeners.push(fn);
  }
}

export const sdk = new CrazySDK();
