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

  // ---- persistent data (cloud synced on CrazyGames, localStorage fallback)
  getItem(key) {
    let v = null;
    if (this.useCloud) {
      try {
        v = this.cg.data.getItem(key);
      } catch {
        v = null;
      }
    }
    if (v == null) {
      try {
        v = localStorage.getItem(key);
      } catch {
        v = null;
      }
    }
    return v;
  }
  setItem(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* ignore */
    }
    if (this.useCloud) {
      try {
        this.cg.data.setItem(key, value);
      } catch {
        /* ignore */
      }
    }
  }
}

export const sdk = new CrazySDK();
