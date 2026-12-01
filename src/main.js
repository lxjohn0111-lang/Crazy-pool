import lilitaUrl from '@fontsource/lilita-one/files/lilita-one-latin-400-normal.woff2?url';
import rajdhani500Url from '@fontsource/rajdhani/files/rajdhani-latin-500-normal.woff2?url';
import rajdhani600Url from '@fontsource/rajdhani/files/rajdhani-latin-600-normal.woff2?url';
import rajdhani700Url from '@fontsource/rajdhani/files/rajdhani-latin-700-normal.woff2?url';
import './style.css';
import * as debugTools from './debug.js';
import { sdk } from './sdk.js';
import { progression } from './meta/progression.js';
import { GameRenderer, detectQuality } from './render/renderer.js';
import { audio } from './audio/audio.js';
import { HUD } from './ui/hud.js';
import { Spinner } from './ui/spinner.js';
import { Menus } from './ui/menus.js';
import { Input } from './game/input.js';
import { Match } from './game/match.js';
import { OPPONENTS } from './meta/opponents.js';
import { CUES, FELTS, BALL_SETS } from './meta/cosmetics.js';
import { MUTATORS, STARTERS } from './mutators/index.js';
import { RARITY } from './mutators/manager.js';
import { hashString, RNG, shuffle } from './util/math.js';

const TIPS = [
  'Every round spins a new mutator — both players face the same chaos.',
  'Pot your group, then sink the 8-ball to win.',
  'Bank shots, combos and multi-pots earn STYLE points.',
  'Every 4th round is a CHAOS ROUND: two mutators at once!',
  'Discover all mutators to complete your Codex.',
  'Win streaks boost your coin rewards.',
];

class App {
  constructor() {
    this.sdk = sdk;
    this.progression = progression;
    this.audio = audio;
    this.match = null;
    this.paused = false;
    this.mode = 'boot';
    this.isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
    this.matchesPlayed = 0;
    this.lastMode = 'ladder';
  }

  updateUIScale() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const s = Math.max(0.7, Math.min(1.25, Math.min(w, h * 1.7) / 1280));
    document.documentElement.style.setProperty('--s', s.toFixed(3));
  }

  setBoot(p, tip) {
    const f = document.getElementById('boot-fill');
    if (f) f.style.width = `${Math.round(p * 100)}%`;
    if (tip) document.getElementById('boot-tip').textContent = tip;
  }

  async boot() {
    this.updateUIScale();
    window.addEventListener('resize', () => this.updateUIScale());
    this.setBoot(0.05, TIPS[Math.floor(Math.random() * TIPS.length)]);
    const sdkReady = sdk.init();
    await sdkReady;
    sdk.loadingStart();
    await loadFonts();
    this.setBoot(0.2);
    progression.load();
    const s = progression.data.settings;
    const qParam = new URLSearchParams(location.search).get('q');
    this.quality = detectQuality(qParam || s.quality);
    await frame();
    this.setBoot(0.35, 'Polishing the balls…');
    await frame();
    this.renderer = new GameRenderer(document.getElementById('app'), this.quality);
    this.setBoot(0.65, 'Chalking the cue…');
    await frame();
    this.hud = new HUD(this);
    this.renderer.fx.onText = (x, y, str, cls) => this.hud.worldText(x, y, str, cls || 'fx');
    this.spinner = new Spinner(this);
    this.menus = new Menus(this);
    this.input = new Input(this);
    this.applySettings();
    this.applyCosmetics();
    sdk.onMuteChange((m) => audio.setMuted(m));
    sdk.onAuthChange((user) => this.onAuthChange(user));
    sdk.adListeners.push((playing) => {
      if (playing) audio.ctx?.suspend();
      else audio.ctx?.resume();
    });
    audio.setMuted(sdk.settingsMuted);
    const user = await sdk.getUser();
    this.playerName = user?.username || 'You';
    this.setBoot(0.9, 'Spinning up the chaos…');
    await frame();
    // warm up: render once to compile shaders
    this.renderer.render(0.016);
    this.setBoot(1);
    sdk.loadingStop();
    document.getElementById('boot').classList.add('done');
    setTimeout(() => document.getElementById('boot')?.remove(), 700);
    // unlock audio on first interaction
    const unlock = () => audio.unlock();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        audio.ctx?.suspend();
        if (this.match && !this.match.over && !this.paused) this.togglePause(true);
      } else if (!sdk.adPlaying) audio.ctx?.resume();
    });
    window.__app = this;
    const qs = new URLSearchParams(location.search);
    if (qs.get('speed')) this.debugSpeed = +qs.get('speed');
    if (qs.has('debug')) {
      this.debug = debugTools;
      if (qs.has('autoplay')) this.autoplay = true;
      if (qs.has('notest')) this.noAutoStart = false;
    }
    if (qs.has('nostart')) {
      this.last = performance.now();
      requestAnimationFrame((t) => this.loop(t));
      return;
    }
    this.last = performance.now();
    requestAnimationFrame((t) => this.loop(t));
    // Straight into gameplay — menus only after the player leaves a match.
    this.startLadder(true);
  }

  // Player logged in/out on CrazyGames: SDK.data switched account -> reload or carry over progress.
  onAuthChange(user) {
    this.playerName = user?.username || 'You';
    progression.resync();
    this.applySettings();
    this.applyCosmetics();
    if (this.mode === 'hub') this.menus.hub();
    if (user) this.menus.metaToast(`<span class="mt-i">☁️</span><div><b>PROGRESS SYNCED</b><br>Saved to your CrazyGames account</div>`, 'level');
  }

  // deterministic stepping used by the video recorder (?debug&video)
  stepFrame(dt, render = true) {
    if (this.match && !this.paused) this.match.update(dt);
    if (render) this.renderer.render(dt);
    else {
      this.renderer.time += dt;
      this.renderer.updateCamera(dt);
      this.renderer.fx.update(dt);
    }
  }

  loop(now) {
    if (this.manualLoop) {
      requestAnimationFrame((t) => this.loop(t));
      return;
    }
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (this.match && !this.paused) {
      try {
        const n = this.debugSpeed || 1;
        for (let i = 0; i < n && this.match; i++) this.match.update(dt);
      } catch (e) {
        console.error('match update error', e);
      }
    } else if (!this.match) {
      // hub: slow cinematic orbit
      this.hubT = (this.hubT || 0) + dt * 0.08;
      this.renderer.setCinematic(this.hubT, 2.7, 1.25, undefined, 38);
      if (this.hubWorld) this.renderer.balls.update(this.hubWorld, dt, 0, this.renderer.time);
    }
    if (!this.paused || this.renderer.time < 1) this.renderer.render(dt);
    else this.renderer.render(0);
    requestAnimationFrame((t) => this.loop(t));
  }

  haptic(ms) {
    if (!progression.data.settings.haptics) return;
    try {
      navigator.vibrate?.(ms);
    } catch {
      /* ignore */
    }
  }

  applySettings() {
    const s = progression.data.settings;
    audio.setVolumes(s.sfx, s.music);
  }

  applyCosmetics() {
    const eq = progression.data.equipped;
    this.renderer.cue.setStyle(CUES[eq.cue] ? eq.cue : 'classic');
    this.renderer.table.setFeltColor((FELTS[eq.felt] || FELTS.green).color);
    this.renderer.balls.setBallSet(BALL_SETS[eq.balls] ? eq.balls : 'classic');
  }

  playerProfile() {
    const d = progression.data;
    return { name: this.playerName, avatar: '😎', color: '#2ee6ff', level: d.level, isAI: !!this.autoplay };
  }

  // ---------------------------------------------------------------- match starts
  beginMatch(cfg) {
    this.menus.closeAll();
    if (this.match) this.match.abort();
    this.hubWorld = null;
    this.paused = false;
    this.mode = 'match';
    audio.music?.setStyle(cfg.music || 'lounge');
    const m = new Match(this, cfg);
    this.match = m;
    this.input.match = m;
    m.run().catch((e) => console.error('match error', e));
    sdk.gameplayStart();
  }

  startLadder(first = false) {
    const d = progression.data;
    const idx = Math.min(d.ladder, OPPONENTS.length - 1);
    const opp = OPPONENTS[idx];
    this.lastMode = 'ladder';
    const firstEver = d.stats.matches === 0;
    this.beginMatch({
      mode: 'ai',
      opponent: opp,
      players: [this.playerProfile(), { name: opp.name, avatar: opp.avatar, color: opp.color, isAI: true, level: null }],
      ladderRank: idx + 1,
      firstEver,
      starter: STARTERS[Math.floor(Math.random() * STARTERS.length)],
      quickIntro: first && !firstEver,
      breaker: this.matchesPlayed % 2 === 1 && !firstEver ? 1 : 0,
    });
  }

  startQuick() {
    const d = progression.data;
    const max = Math.min(OPPONENTS.length - 1, Math.max(1, d.ladder + 1));
    const idx = Math.floor(Math.random() * (max + 1));
    const opp = OPPONENTS[idx];
    this.lastMode = 'quick';
    this.beginMatch({
      mode: 'ai',
      opponent: opp,
      players: [this.playerProfile(), { name: opp.name, avatar: opp.avatar, color: opp.color, isAI: true }],
      breaker: Math.random() < 0.5 ? 0 : 1,
    });
  }

  startLocal() {
    this.lastMode = 'local';
    this.beginMatch({
      mode: 'local',
      opponent: null,
      players: [
        { name: 'Player 1', avatar: '😎', color: '#2ee6ff', isAI: false, level: progression.data.level },
        { name: 'Player 2', avatar: '🤠', color: '#ff4fd8', isAI: false },
      ],
      breaker: this.matchesPlayed % 2,
    });
  }

  startDailyChaos() {
    const d = new Date();
    const key = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    const rng = new RNG(hashString('daily' + key));
    const pool = MUTATORS.filter((m) => !m.meta && (m.rarity === 'epic' || m.rarity === 'legendary' || m.rarity === 'rare'));
    const seq = shuffle([...pool], rng).slice(0, 30);
    const forced = seq.map((m, i) => (i > 0 && (i + 1) % 3 === 0 && seq[i + 15] ? [m.id, seq[i + 15].id] : [m.id]));
    const opp = OPPONENTS[Math.min(8, 3 + (hashString(key) % 6))];
    this.lastMode = 'daily';
    this.beginMatch({
      mode: 'ai',
      daily: key,
      opponent: opp,
      players: [this.playerProfile(), { name: opp.name, avatar: opp.avatar, color: opp.color, isAI: true }],
      forcedMutators: forced,
      seed: hashString(key),
      breaker: 0,
    });
  }

  nextMatch() {
    this.matchesPlayed++;
    const go = () => {
      if (this.lastMode === 'local') this.startLocal();
      else if (this.lastMode === 'quick') this.startQuick();
      else if (this.lastMode === 'daily') this.startDailyChaos();
      else this.startLadder();
    };
    // natural break: midgame ad between matches (SDK rate-limits)
    if (this.matchesPlayed >= 1) {
      sdk.gameplayStop();
      sdk.midgameAd().then(go);
    } else go();
  }

  toHub(withAd = false) {
    if (this.match) {
      this.match.abort();
      this.match = null;
    }
    this.paused = false;
    this.mode = 'hub';
    sdk.gameplayStop();
    this.hud.show(false);
    this.renderer.aim.hide();
    this.renderer.cue.setOpacity(0);
    this.renderer.resetPost();
    this.renderer.camMods.orbitSpeed = 0;
    this.renderer.camMods.roll = 0;
    audio.music?.setStyle('lounge');
    audio.setRolling(0);
    this.makeHubTable();
    this.menus.hub();
    if (withAd) {
      this.matchesPlayed++;
      sdk.midgameAd();
    }
  }

  makeHubTable() {
    // a fresh rack sitting on the table behind the menu
    const m = new Match(this, { mode: 'ai', players: [this.playerProfile(), this.playerProfile()] });
    m.setup();
    this.hubWorld = m.world;
    this.renderer.balls.update(m.world, 0, 0, 0);
  }

  leaveMatch() {
    const m = this.match;
    if (m && m.cfg.mode === 'ai' && !m.over) {
      const st = progression.data.stats;
      st.matches++;
      st.losses++;
      st.streak = 0;
      progression.save();
    }
    this.paused = false;
    this.menus.closeAll();
    this.toHub(true);
  }

  togglePause(force) {
    if (!this.match || this.match.over) return;
    const want = force ?? !this.paused;
    if (want === this.paused) return;
    this.paused = want;
    if (want) {
      sdk.gameplayStop();
      this.pauseEl = this.menus.pause();
      audio.setRolling(0);
    } else {
      this.menus.closeAll();
      sdk.gameplayStart();
    }
  }

  tutorialShot() {
    const t = progression.data.tutorial;
    if (t.done || !this.match || !this.match.isHumanTurn) return;
    t.shots++;
    if (t.shots >= 3) t.done = true;
    progression.save();
  }

  // ---------------------------------------------------------------- results & rewards
  onMatchEnd(match, { winner }) {
    const d = progression.data;
    const st = d.stats;
    const cfg = match.cfg;
    const local = cfg.mode === 'local';
    const won = local ? true : winner === 0;
    const my = match.stats[0];
    const levelBefore = d.level;
    const xpBefore = d.xp;
    let xp = 50 + match.round * 4 + Math.round(my.style / 5);
    let coins = 30 + my.pots * 6 + my.tricks * 10;
    let streakBonus = 0;
    let ladderMsg = '';
    if (!local) {
      st.matches++;
      if (won) {
        st.wins++;
        st.streak++;
        st.bestStreak = Math.max(st.bestStreak, st.streak);
        xp += 120;
        coins += cfg.opponent?.reward ?? 150;
        streakBonus = Math.min(50, (st.streak - 1) * 10);
        coins = Math.round(coins * (1 + streakBonus / 100));
        progression.questProgress('win', 1);
        if (my.fouls === 0) progression.questProgress('cleanWin', 1);
        progression.unlockAch('first_win');
        if (st.wins >= 10) progression.unlockAch('win10');
        if (st.wins >= 50) progression.unlockAch('win50');
        if (st.streak >= 3) progression.unlockAch('streak3');
        if (st.streak >= 7) progression.unlockAch('streak7');
        if (match.lastChaos) progression.unlockAch('chaos_win');
        if (match.maxBehind[0] >= 5) progression.unlockAch('comeback');
        if (this.lastMode === 'ladder' && cfg.ladderRank) {
          const idx = cfg.ladderRank - 1;
          if (idx === d.ladder && d.ladder < OPPONENTS.length) {
            d.ladder++;
            d.ladderBest = Math.max(d.ladderBest, d.ladder);
            if (d.ladder >= OPPONENTS.length) {
              ladderMsg = '👑 YOU ARE THE MUTATOR KING! 👑';
              progression.unlockAch('king');
            } else ladderMsg = `🪜 RANK UP! Next rival: <b>${OPPONENTS[d.ladder].avatar} ${OPPONENTS[d.ladder].name}</b>`;
            if (d.ladder >= 6) progression.unlockAch('ladder6');
          } else if (d.ladder >= OPPONENTS.length) ladderMsg = '👑 Crown defended!';
        }
        if (cfg.daily) coins *= 2;
      } else {
        st.losses++;
        st.streak = 0;
        if (this.lastMode === 'ladder') ladderMsg = `So close! Rematch ${cfg.opponent?.avatar || ''} ${cfg.opponent?.name || ''}?`;
      }
    } else {
      xp = Math.round(xp * 0.5);
      coins = Math.round(coins * 0.4);
    }
    progression.addXP(xp);
    progression.addCoins(coins);
    progression.save(true);
    const crate = !local && (won || Math.random() < 0.35);
    const title = local ? `${match.players[winner].name.toUpperCase()} WINS!` : won ? 'VICTORY!' : 'DEFEAT';
    const sub = local ? '' : won ? (st.streak >= 2 ? `🔥 ${st.streak} wins in a row!` : 'The chaos bends to your will.') : `${cfg.opponent?.name || 'They'} got lucky. Run it back?`;
    this.hud.show(false);
    sdk.gameplayStop();
    this.menus.results({
      won,
      title,
      sub,
      stats: my,
      rounds: match.round,
      xp,
      coins,
      levelBefore,
      xpBefore,
      streakBonus,
      ladderMsg,
      crate,
      canDouble: true,
      nextLabel: local ? 'REMATCH' : won ? (this.lastMode === 'ladder' ? 'NEXT RIVAL' : 'PLAY AGAIN') : 'REMATCH',
    });
    this.menus.flushProgressToasts();
    this.match = null;
    this.input.match = null;
    this.hubWorld = match.world;
  }

  rollCrate() {
    const d = progression.data;
    const r = Math.random();
    if (r < 0.06) {
      progression.addCoins(1500);
      return { rarity: 'mythic', icon: '💰', text: 'JACKPOT! +1,500 COINS', coins: 1500 };
    }
    if (r < 0.28) {
      // free cosmetic
      const all = [];
      for (const [kind, cat] of [
        ['cue', CUES],
        ['felt', FELTS],
        ['balls', BALL_SETS],
      ])
        for (const [id, it] of Object.entries(cat)) if (!d.owned[kind].includes(id) && it.level <= d.level + 4) all.push({ kind, id, it });
      if (all.length) {
        const pick = all[Math.floor(Math.random() * all.length)];
        progression.grant(pick.kind, pick.id);
        const rarity = pick.it.price > 3000 ? 'legendary' : 'epic';
        return { rarity, icon: pick.kind === 'cue' ? '🎯' : pick.kind === 'felt' ? '🟩' : '🎱', text: `FREE ${pick.kind === 'balls' ? 'BALL SET' : pick.kind.toUpperCase()}: ${pick.it.name}!`, coins: 0 };
      }
    }
    if (r < 0.45) {
      progression.addXP(200);
      return { rarity: 'rare', icon: '⭐', text: '+200 BONUS XP', coins: 0 };
    }
    const c = [80, 120, 150, 200, 250, 350][Math.floor(Math.random() * 6)];
    progression.addCoins(c);
    return { rarity: c >= 250 ? 'rare' : 'common', icon: '🪙', text: `+${c} COINS`, coins: c };
  }
}

// Fonts are bundled (inlined as data URIs in the single-file build) — no external requests.
function loadFonts() {
  const faces = [
    ['Lilita One', lilitaUrl, '400'],
    ['Rajdhani', rajdhani500Url, '500'],
    ['Rajdhani', rajdhani600Url, '600'],
    ['Rajdhani', rajdhani700Url, '700'],
  ];
  return Promise.all(
    faces.map(([family, url, weight]) => {
      try {
        const f = new FontFace(family, `url(${url}) format('woff2')`, { weight, style: 'normal', display: 'swap' });
        document.fonts.add(f);
        return f.load().catch(() => null);
      } catch {
        return null;
      }
    })
  );
}

function frame() {
  return new Promise((r) => requestAnimationFrame(() => r()));
}

const app = new App();
app.boot().catch((e) => {
  console.error(e);
  const t = document.getElementById('boot-tip');
  if (t) t.textContent = 'Something went wrong loading the game. Please refresh.';
});
export { RARITY };
