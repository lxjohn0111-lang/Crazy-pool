// Player progression: XP/levels, coins, cosmetics, mutator codex, daily rewards, quests, achievements.
import { sdk } from '../sdk.js';
import { CUES, FELTS, BALL_SETS } from './cosmetics.js';

const KEY = 'crazypool_save_v1';

export const DAILY_REWARDS = [100, 150, 200, 300, 400, 600, 1200];

const QUEST_POOL = [
  { id: 'pot', text: 'Pot {n} balls', n: 15, reward: 150, stat: 'pot' },
  { id: 'win', text: 'Win {n} matches', n: 2, reward: 260, stat: 'win' },
  { id: 'legend', text: 'Roll {n} Legendary+ mutators', n: 2, reward: 160, stat: 'legend' },
  { id: 'trick', text: 'Make {n} trick shots', n: 4, reward: 200, stat: 'trick' },
  { id: 'discover', text: 'Discover {n} new mutators', n: 3, reward: 180, stat: 'discover' },
  { id: 'rounds', text: 'Play {n} rounds', n: 12, reward: 120, stat: 'round' },
  { id: 'chaos', text: 'Pot {n} balls in CHAOS rounds', n: 3, reward: 200, stat: 'chaosPot' },
  { id: 'streak', text: 'Pot {n} balls in a single turn', n: 3, reward: 220, stat: 'runMax', max: true },
  { id: 'bank', text: 'Sink {n} bank shots', n: 2, reward: 220, stat: 'bank' },
  { id: 'clean', text: 'Win a match without fouling', n: 1, reward: 300, stat: 'cleanWin' },
];

export const ACHIEVEMENTS = [
  { id: 'first_win', name: 'First Blood', desc: 'Win your first match', icon: '🏆' },
  { id: 'win10', name: 'Hustler', desc: 'Win 10 matches', icon: '💰' },
  { id: 'win50', name: 'Pool Shark', desc: 'Win 50 matches', icon: '🦈' },
  { id: 'streak3', name: 'On Fire', desc: 'Win 3 matches in a row', icon: '🔥' },
  { id: 'streak7', name: 'Unstoppable', desc: 'Win 7 matches in a row', icon: '☄️' },
  { id: 'disc25', name: 'Curious', desc: 'Discover 25 mutators', icon: '🔍' },
  { id: 'disc60', name: 'Chaos Scholar', desc: 'Discover 60 mutators', icon: '📚' },
  { id: 'disc_all', name: 'Chaos Completionist', desc: 'Discover every mutator', icon: '🌌' },
  { id: 'legend', name: 'Legendary Luck', desc: 'Roll a Legendary mutator', icon: '🌟' },
  { id: 'mythic', name: 'Mythical', desc: 'Roll a Mythic mutator', icon: '🦄' },
  { id: 'pot100', name: 'Pocket Filler', desc: 'Pot 100 balls', icon: '🎱' },
  { id: 'pot1000', name: 'Pocket Black Hole', desc: 'Pot 1,000 balls', icon: '🕳️' },
  { id: 'run4', name: 'Rampage', desc: 'Pot 4 balls in one turn', icon: '⚡' },
  { id: 'multi3', name: 'Triple Threat', desc: 'Pot 3 balls with one shot', icon: '🎯' },
  { id: 'bank', name: 'Bank Robber', desc: 'Sink a bank shot', icon: '🏦' },
  { id: 'king', name: 'Kingslayer', desc: 'Defeat The Mutator King', icon: '👑' },
  { id: 'ladder6', name: 'Halfway Hero', desc: 'Reach ladder rank 6', icon: '🪜' },
  { id: 'level10', name: 'Seasoned', desc: 'Reach level 10', icon: '⭐' },
  { id: 'level25', name: 'Veteran', desc: 'Reach level 25', icon: '🎖️' },
  { id: 'rich', name: 'High Roller', desc: 'Hold 10,000 coins', icon: '💎' },
  { id: 'chaos_win', name: 'Agent of Chaos', desc: 'Win on the 8-ball during a CHAOS round', icon: '🌀' },
  { id: 'comeback', name: 'Comeback Kid', desc: 'Win after being 5+ balls behind', icon: '🔄' },
];

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function dayDiff(a, b) {
  return Math.round((new Date(b) - new Date(a)) / 86400000);
}

function defaults() {
  return {
    v: 1,
    xp: 45,
    level: 1,
    coins: 300,
    ladder: 0,
    ladderBest: 0,
    equipped: { cue: 'classic', felt: 'green', balls: 'classic' },
    owned: { cue: ['classic'], felt: ['green'], balls: ['classic'] },
    codex: {},
    stats: { matches: 0, wins: 0, losses: 0, pots: 0, fouls: 0, streak: 0, bestStreak: 0, tricks: 0, rounds: 0, legendaries: 0 },
    daily: { last: null, streak: 0 },
    quests: { date: null, list: [] },
    achievements: {},
    settings: { sfx: 0.85, music: 0.45, quality: 'auto', haptics: true },
    tutorial: { done: false, shots: 0 },
    chests: 0,
    name: null,
  };
}

export class Progression {
  constructor() {
    this.data = defaults();
    this.saveTimer = null;
    this.listeners = [];
    this.pendingToasts = [];
    // never lose the last change: write immediately when the tab hides or closes
    const saveNow = () => this.saveTimer && this.save(true);
    window.addEventListener('pagehide', saveNow);
    document.addEventListener('visibilitychange', () => document.hidden && saveNow());
  }

  load() {
    const raw = sdk.getItem(KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        const d = defaults();
        this.data = { ...d, ...parsed, stats: { ...d.stats, ...parsed.stats }, settings: { ...d.settings, ...parsed.settings }, equipped: { ...d.equipped, ...parsed.equipped }, owned: { ...d.owned, ...parsed.owned }, tutorial: { ...d.tutorial, ...parsed.tutorial } };
      } catch (e) {
        console.warn('save corrupt, resetting', e);
      }
    }
    this.ensureQuests();
    return this.data;
  }

  save(immediate = false) {
    clearTimeout(this.saveTimer);
    const write = () => {
      this.saveTimer = null;
      sdk.setItem(KEY, JSON.stringify(this.data), { immediate });
    };
    if (immediate) write();
    else this.saveTimer = setTimeout(write, 600);
  }

  // A player logged in (or out) on CrazyGames: SDK.data now belongs to that account.
  // If the account already has progress, load it; otherwise carry the current progress over.
  resync() {
    const raw = sdk.getItem(KEY);
    if (raw) {
      this.load();
    } else {
      this.save(true);
    }
    this.emit();
  }

  onChange(fn) {
    this.listeners.push(fn);
  }
  emit() {
    for (const fn of this.listeners) fn(this.data);
  }

  // ---------------------------------------------------------------- xp & coins
  static xpForLevel(l) {
    return Math.round(120 + (l - 1) * 70 + (l - 1) * (l - 1) * 9);
  }
  get xpNeeded() {
    return Progression.xpForLevel(this.data.level);
  }

  addXP(n) {
    const d = this.data;
    d.xp += Math.round(n);
    const levels = [];
    while (d.xp >= Progression.xpForLevel(d.level)) {
      d.xp -= Progression.xpForLevel(d.level);
      d.level++;
      levels.push(d.level);
      if (d.level >= 10) this.unlockAch('level10');
      if (d.level >= 25) this.unlockAch('level25');
    }
    this.save();
    this.emit();
    return levels;
  }

  addCoins(n) {
    this.data.coins += Math.round(n);
    if (this.data.coins >= 10000) this.unlockAch('rich');
    this.save();
    this.emit();
  }

  spend(n) {
    if (this.data.coins < n) return false;
    this.data.coins -= n;
    this.save();
    this.emit();
    return true;
  }

  // ---------------------------------------------------------------- cosmetics
  catalog(kind) {
    return kind === 'cue' ? CUES : kind === 'felt' ? FELTS : BALL_SETS;
  }
  owns(kind, id) {
    return this.data.owned[kind].includes(id);
  }
  canUnlock(kind, id) {
    const item = this.catalog(kind)[id];
    return item && this.data.level >= item.level && this.data.coins >= item.price;
  }
  buy(kind, id) {
    const item = this.catalog(kind)[id];
    if (!item || this.owns(kind, id)) return false;
    if (this.data.level < item.level) return false;
    if (!this.spend(item.price)) return false;
    this.data.owned[kind].push(id);
    this.data.equipped[kind] = id;
    this.save();
    this.emit();
    return true;
  }
  grant(kind, id) {
    if (this.owns(kind, id)) return false;
    this.data.owned[kind].push(id);
    this.save();
    return true;
  }
  equip(kind, id) {
    if (!this.owns(kind, id)) return false;
    this.data.equipped[kind] = id;
    this.save();
    this.emit();
    return true;
  }

  // ---------------------------------------------------------------- codex
  seeMutator(id) {
    const isNew = !this.data.codex[id];
    this.data.codex[id] = (this.data.codex[id] || 0) + 1;
    if (isNew) {
      const n = Object.keys(this.data.codex).length;
      this.questProgress('discover', 1);
      if (n >= 25) this.unlockAch('disc25');
      if (n >= 60) this.unlockAch('disc60');
    }
    this.save();
    return isNew;
  }
  get discovered() {
    return Object.keys(this.data.codex).length;
  }

  // ---------------------------------------------------------------- daily
  dailyStatus() {
    const d = this.data.daily;
    const t = today();
    if (d.last === t) return { available: false, day: d.streak };
    let streak = d.streak;
    if (!d.last || dayDiff(d.last, t) > 1) streak = 0;
    return { available: true, day: (streak % 7) + 1, reward: DAILY_REWARDS[streak % 7] };
  }
  claimDaily(mult = 1) {
    const st = this.dailyStatus();
    if (!st.available) return 0;
    const d = this.data.daily;
    const t = today();
    if (!d.last || dayDiff(d.last, t) > 1) d.streak = 0;
    d.streak++;
    d.last = t;
    const reward = st.reward * mult;
    this.addCoins(reward);
    if (st.day === 7) this.data.chests++;
    this.save(true);
    return reward;
  }

  // ---------------------------------------------------------------- quests
  ensureQuests() {
    const q = this.data.quests;
    const t = today();
    if (q.date === t && q.list.length) return;
    const pool = [...QUEST_POOL];
    const list = [];
    for (let i = 0; i < 3; i++) {
      const k = Math.floor(Math.random() * pool.length);
      const qq = pool.splice(k, 1)[0];
      list.push({ id: qq.id, text: qq.text.replace('{n}', qq.n), n: qq.n, stat: qq.stat, reward: qq.reward, progress: 0, claimed: false, max: !!qq.max });
    }
    this.data.quests = { date: t, list };
    this.save();
  }
  questProgress(stat, amount = 1) {
    let completed = [];
    for (const q of this.data.quests.list) {
      if (q.stat !== stat || q.claimed || q.progress >= q.n) continue;
      if (q.max) q.progress = Math.max(q.progress, amount);
      else q.progress += amount;
      if (q.progress >= q.n) {
        q.progress = q.n;
        completed.push(q);
      }
    }
    if (completed.length) {
      this.save();
      for (const q of completed) this.pendingToasts.push({ type: 'quest', q });
    }
    return completed;
  }
  claimQuest(i) {
    const q = this.data.quests.list[i];
    if (!q || q.claimed || q.progress < q.n) return 0;
    q.claimed = true;
    this.addCoins(q.reward);
    this.addXP(q.reward * 0.5);
    return q.reward;
  }
  get questsClaimable() {
    return this.data.quests.list.filter((q) => !q.claimed && q.progress >= q.n).length;
  }

  // ---------------------------------------------------------------- achievements
  unlockAch(id) {
    if (this.data.achievements[id]) return false;
    this.data.achievements[id] = Date.now();
    const a = ACHIEVEMENTS.find((x) => x.id === id);
    if (a) this.pendingToasts.push({ type: 'ach', a });
    this.addCoinsSilent(150);
    this.save();
    return true;
  }
  addCoinsSilent(n) {
    this.data.coins += n;
  }
  takeToasts() {
    const t = this.pendingToasts;
    this.pendingToasts = [];
    return t;
  }
}

export const progression = new Progression();
