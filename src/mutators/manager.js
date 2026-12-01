// Mutator framework: scoped contexts with automatic cleanup, rarity-weighted rolling with pity & discovery bias.
import * as THREE from 'three';
import { HX, HY, R } from '../physics/table.js';
import { FX_DEFAULTS } from '../render/postfx.js';
import { FLAIR_WEIGHT } from './index.js';

// w = weight PER MUTATOR of that rarity (there are far more commons/rares than legendaries,
// so higher tiers get much larger per-mutator weights to come up often).
export const RARITY = {
  common: { w: 4.6, color: '#9fc4e8', label: 'COMMON', xp: 5 },
  rare: { w: 4, color: '#3fa9ff', label: 'RARE', xp: 10 },
  epic: { w: 5.5, color: '#c15cff', label: 'EPIC', xp: 20 },
  legendary: { w: 4.6, color: '#ffc400', label: 'LEGENDARY', xp: 40 },
  mythic: { w: 6, color: '#ff3d6e', label: 'MYTHIC', xp: 80 },
};
export const RARITY_ORDER = ['common', 'rare', 'epic', 'legendary', 'mythic'];

// tags that cannot be stacked together in chaos rounds
const EXCLUSIVE = ['camera', 'post', 'felt', 'pockets', 'control', 'time', 'mood', 'skin', 'size', 'gravity', 'table', 'meta', 'rules'];

let uid = 0;

export class MutatorContext {
  constructor(match, def) {
    this.match = match;
    this.def = def;
    this.disposers = [];
    this.listeners = {};
    this.state = {};
    this.key = `${def.id}_${uid++}`;
  }
  get world() {
    return this.match.world;
  }
  get r() {
    return this.match.app.renderer;
  }
  get fx() {
    return this.match.app.renderer.fx;
  }
  get audio() {
    return this.match.app.audio;
  }
  get rng() {
    return this.match.rng;
  }
  get time() {
    return this.match.time;
  }
  get T() {
    return THREE;
  }
  get table() {
    return { HX, HY, R };
  }

  onDispose(fn) {
    this.disposers.push(fn);
  }

  // ---------------------------------------------------------- physics
  param(key, value) {
    const w = this.world;
    const old = w.params[key];
    w.params[key] = value;
    this.onDispose(() => (this.match.world.params[key] = old));
  }
  mulParam(key, k) {
    this.param(key, this.world.params[key] * k);
  }
  force(fn) {
    this.world.forces.push(fn);
    this.onDispose(() => remove(this.match.world.forces, fn));
    return fn;
  }
  hook(name, fn) {
    this.world.hooks[name].push(fn);
    this.onDispose(() => remove(this.match.world.hooks[name], fn));
    return fn;
  }
  // run fn(w) every `period` seconds of shot time (deterministic, works in AI sims)
  physicsEvery(period, fn, offset = 0) {
    const k = `pe_${this.key}_${uid++}`;
    this.hook('step', (w, h) => {
      if (!w.shotActive) return;
      const v = (w.data[k] ?? -offset) + h;
      if (v >= period) {
        w.data[k] = v - period;
        fn(w);
      } else w.data[k] = v;
    });
    this.onDispose(() => delete this.match.world.data[k]);
  }
  circle(obj) {
    obj.id = obj.id ?? `c_${uid++}`;
    obj.vx = obj.vx ?? 0;
    obj.vy = obj.vy ?? 0;
    this.world.circles.push(obj);
    this.onDispose(() => {
      const w = this.match.world;
      w.circles = w.circles.filter((c) => c.id !== obj.id);
    });
    return obj;
  }
  wall(seg) {
    seg.id = seg.id ?? `w_${uid++}`;
    seg.kind = seg.kind || 'wall';
    this.world.walls.push(seg);
    this.onDispose(() => {
      const w = this.match.world;
      w.walls = w.walls.filter((s) => s.id !== seg.id);
    });
    return seg;
  }
  pocket(p) {
    p.id = p.id ?? 100 + uid++;
    p.open = p.open ?? true;
    p.hole = p.hole ?? true;
    this.world.extraPockets.push(p);
    this.onDispose(() => {
      const w = this.match.world;
      w.extraPockets = w.extraPockets.filter((q) => q.id !== p.id);
    });
    return p;
  }
  ball(num, x, y, opts = {}) {
    const b = this.world.addBall(num, x, y, { temp: true, ...opts });
    this.onDispose(() => this.match.world.removeBall(b.id));
    return b;
  }

  // ---------------------------------------------------------- visuals
  add(obj) {
    this.r.mutatorGroup.add(obj);
    this.onDispose(() => {
      this.r.mutatorGroup.remove(obj);
      disposeDeep(obj);
    });
    return obj;
  }
  post(key, value) {
    const u = this.r.fxU[key];
    if (!u) return;
    if (u.value && u.value.copy) u.value.copy(value);
    else u.value = value;
    this.onDispose(() => {
      if (key in FX_DEFAULTS) this.r.fxU[key].value = FX_DEFAULTS[key];
      else if (key === 'uTint') this.r.fxU.uTint.value.set(1, 1, 1);
      else if (key === 'uWarp') this.r.fxU.uWarp.value.z = 0;
    });
  }
  bloom(strength, threshold, radius) {
    this.r.setBloom(strength, threshold, radius);
    this.onDispose(() => this.r.setBloom());
  }
  exposure(v) {
    const old = this.r.renderer.toneMappingExposure;
    this.r.renderer.toneMappingExposure = v;
    this.onDispose(() => (this.r.renderer.toneMappingExposure = old));
  }
  mood(m) {
    this.r.room.applyMood(m);
    this.onDispose(() => this.r.room.applyMood({}));
  }
  fog(color, density) {
    const scene = this.r.scene;
    const old = scene.fog;
    const oldBg = scene.background;
    scene.fog = new THREE.FogExp2(color, density);
    scene.background = new THREE.Color(color);
    this.onDispose(() => {
      scene.fog = old;
      scene.background = oldBg;
    });
  }
  background(colorOrTex) {
    const scene = this.r.scene;
    const old = scene.background;
    const oldFog = scene.fog;
    scene.background = colorOrTex;
    if (colorOrTex && colorOrTex.isTexture) scene.fog = null;
    this.onDispose(() => {
      scene.background = old;
      scene.fog = oldFog;
    });
  }
  hideRoom() {
    const g = this.r.room.group;
    g.visible = false;
    this.onDispose(() => (g.visible = true));
  }
  feltMaterial(mat) {
    const felt = this.r.table.felt;
    const old = felt.material;
    felt.material = mat;
    this.onDispose(() => {
      // table may have been rebuilt; always restore on current felt
      this.r.table.felt.material = this.r.table.feltMat;
      if (mat !== old) mat.dispose?.();
    });
  }
  feltColor(hex) {
    const m = this.r.table.feltMat.clone();
    m.color = new THREE.Color(hex).multiplyScalar(1.7);
    m.map = this.r.table.neutralFelt.map;
    m.normalMap = this.r.table.neutralFelt.normalMap;
    m.sheenColor = new THREE.Color(hex).lerp(new THREE.Color('#ffffff'), 0.5);
    this.feltMaterial(m);
    const cm = this.r.table.cushionMat;
    const oldC = cm.color.clone();
    const oldMap = cm.map;
    cm.map = this.r.table.neutralFelt.map;
    cm.color.copy(m.color).multiplyScalar(0.85);
    cm.needsUpdate = true;
    this.onDispose(() => {
      cm.color.copy(oldC);
      cm.map = this.r.table.feltMat.map || oldMap;
      cm.needsUpdate = true;
    });
    return m;
  }
  cushionMaterial(fn) {
    const cm = this.r.table.cushionMat;
    const saved = { color: cm.color.clone(), emissive: cm.emissive.clone(), ei: cm.emissiveIntensity };
    fn(cm);
    this.onDispose(() => {
      cm.color.copy(saved.color);
      cm.emissive.copy(saved.emissive);
      cm.emissiveIntensity = saved.ei;
    });
  }
  railMaterial(fn) {
    const wm = this.r.table.woodMat;
    const saved = { color: wm.color.clone(), emissive: wm.emissive.clone(), ei: wm.emissiveIntensity, map: wm.map, metal: wm.metalness, rough: wm.roughness };
    fn(wm);
    wm.needsUpdate = true;
    this.onDispose(() => {
      wm.color.copy(saved.color);
      wm.emissive.copy(saved.emissive);
      wm.emissiveIntensity = saved.ei;
      wm.map = saved.map;
      wm.metalness = saved.metal;
      wm.roughness = saved.rough;
      wm.needsUpdate = true;
    });
  }
  // material override for balls matching predicate(ball) — factory(ball) => material
  skin(pred, factory) {
    const bv = this.r.balls;
    const applied = [];
    const apply = () => {
      for (const b of this.world.balls) {
        if (!pred(b)) continue;
        bv.ensure(b);
        if (applied.includes(b.id)) continue;
        const m = factory(b);
        bv.setOverride(b.id, m);
        applied.push(b.id);
        this.onDispose(() => {
          bv.setOverride(b.id, null);
          m.dispose?.();
        });
      }
    };
    apply();
    return apply;
  }
  geometry(pred, geo) {
    const bv = this.r.balls;
    for (const b of this.world.balls) {
      if (!pred(b)) continue;
      bv.ensure(b);
      bv.setGeometry(b.id, geo);
      this.onDispose(() => bv.setGeometry(b.id, null));
    }
    this.onDispose(() => geo.dispose());
  }
  hideBalls(pred) {
    const bv = this.r.balls;
    const ids = this.world.balls.filter(pred).map((b) => b.id);
    ids.forEach((id) => bv.hidden.add(id));
    this.onDispose(() => ids.forEach((id) => bv.hidden.delete(id)));
  }
  trail(id, opts) {
    this.fx.trail(id, opts);
    this.onDispose(() => this.fx.removeTrail(id));
  }
  cam(mods) {
    const cm = this.r.camMods;
    const old = {};
    for (const k of Object.keys(mods)) old[k] = cm[k] && cm[k].clone ? cm[k].clone() : cm[k];
    Object.assign(cm, mods);
    this.onDispose(() => Object.assign(this.r.camMods, old));
  }
  tableTilt(rx, rz) {
    // visually tilt the whole table + balls
    const groups = [this.r.table.group, this.r.balls.group, this.r.cue.group, this.r.aim.group, this.r.fx.group, this.r.mutatorGroup];
    const st = { rx, rz };
    this.state.tilt = st;
    this.onDispose(() => groups.forEach((g) => g.rotation.set(0, 0, 0)));
    return (nrx, nrz) => {
      groups.forEach((g) => {
        g.rotation.x = nrx;
        g.rotation.z = nrz;
      });
    };
  }
  music(style) {
    const m = this.audio.music;
    if (!m) return;
    const old = m.styleName;
    m.setStyle(style);
    this.onDispose(() => this.audio.music?.setStyle(old === style ? 'lounge' : old));
  }
  lowpass(freq) {
    this.audio.setLowpass(freq);
    this.onDispose(() => this.audio.setLowpass(22000));
  }
  aim(mods) {
    const am = this.match.aimMods;
    Object.assign(am, mods);
    this.onDispose(() => {
      for (const k of Object.keys(mods)) delete this.match.aimMods[k];
    });
  }
  rules(mods) {
    Object.assign(this.match.ruleMods, mods);
    this.onDispose(() => {
      for (const k of Object.keys(mods)) delete this.match.ruleMods[k];
    });
  }
  timeScale(k) {
    this.match.mutTimeScale *= k;
    this.onDispose(() => (this.match.mutTimeScale /= k));
  }
  on(evt, fn) {
    (this.listeners[evt] ||= []).push(fn);
  }
  emit(evt, ...a) {
    const l = this.listeners[evt];
    if (l) for (const fn of l) fn(...a);
  }
  dom(html, cls = '') {
    const el = document.createElement('div');
    el.className = 'mut-dom ' + cls;
    el.innerHTML = html;
    document.getElementById('ui').appendChild(el);
    this.onDispose(() => el.remove());
    return el;
  }

  // helpers
  randomSpot(r = R, margin = 0.12) {
    return this.world.randomFreeSpot(r, margin, this.rng);
  }
  objectBalls() {
    return this.world.balls.filter((b) => b.onTable && b.num > 0);
  }
  toThree(x, y, z = 0) {
    return new THREE.Vector3(x, z, -y);
  }
  say(text) {
    this.match.app.hud.toast(text, 'mut');
  }

  dispose() {
    for (let i = this.disposers.length - 1; i >= 0; i--) {
      try {
        this.disposers[i]();
      } catch (e) {
        console.warn('mutator dispose error', this.def.id, e);
      }
    }
    this.disposers = [];
    this.listeners = {};
  }
}

function remove(arr, item) {
  const i = arr.indexOf(item);
  if (i >= 0) arr.splice(i, 1);
}

export function disposeDeep(obj) {
  obj.traverse?.((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of mats) {
        if (m.userData?.keep) continue;
        for (const k of ['map', 'emissiveMap', 'alphaMap', 'normalMap']) if (m[k] && !m[k].userData?.keep) m[k].dispose?.();
        m.dispose();
      }
    }
  });
}

// ---------------------------------------------------------------- manager
export class MutatorManager {
  constructor(match, defs) {
    this.match = match;
    this.defs = defs;
    this.active = [];
    this.history = [];
    this.sinceLegend = 0;
  }

  weightFor(def, round, codex) {
    let w = RARITY[def.rarity].w;
    // spectacle: visually striking mutators come up much more often
    w *= FLAIR_WEIGHT[def.flair ?? 1];
    // later rounds lean even crazier
    const boost = Math.min(1.5, 1 + round * 0.04);
    if (def.rarity === 'epic') w *= boost;
    if (def.rarity === 'legendary' || def.rarity === 'mythic') w *= boost * boost;
    if (!codex[def.id]) w *= def.flair === 0 ? 1.1 : 1.6; // discovery bias -> collection drive
    if (this.history.slice(-14).includes(def.id)) w *= 0.02;
    if (def.weight) w *= def.weight;
    return w;
  }

  pickOne(round, exclude = [], forceMinRarity = null) {
    const codex = this.match.app.progression.data.codex;
    let pool = this.defs.filter((d) => !exclude.includes(d.id) && !d.disabled && (!d.available || d.available(this.match)));
    if (forceMinRarity) {
      const min = RARITY_ORDER.indexOf(forceMinRarity);
      const p2 = pool.filter((d) => RARITY_ORDER.indexOf(d.rarity) >= min);
      if (p2.length) pool = p2;
    }
    const ws = pool.map((d) => this.weightFor(d, round, codex));
    const tot = ws.reduce((a, b) => a + b, 0);
    let r = Math.random() * tot;
    for (let i = 0; i < pool.length; i++) {
      r -= ws[i];
      if (r <= 0) return pool[i];
    }
    return pool[pool.length - 1];
  }

  compatible(a, b) {
    if (a.id === b.id) return false;
    const ta = (a.tags || []).filter((t) => EXCLUSIVE.includes(t));
    return !(b.tags || []).some((t) => ta.includes(t));
  }

  roll(round, opts = {}) {
    if (opts.forced) return opts.forced.map((id) => this.defs.find((d) => d.id === id)).filter(Boolean);
    const chaosEvery = round >= 10 ? 3 : 4;
    const chaos = round > 1 && round % chaosEvery === 0;
    // pity timer: a Legendary or better is guaranteed at least every 4th round
    const pity = this.sinceLegend >= 3;
    const first = this.pickOne(round, [], pity ? 'legendary' : null);
    const picks = [first];
    if (first.meta === 'triple') {
      // TRIPLE CHAOS: add three compatible others
      for (let i = 0; i < 3; i++) {
        let tries = 0;
        let d;
        do d = this.pickOne(round, picks.map((p) => p.id).concat(['triple_chaos']));
        while (tries++ < 30 && (!picks.slice(1).every((p) => this.compatible(p, d)) || d.meta));
        picks.push(d);
      }
    } else if (chaos) {
      let tries = 0;
      let d;
      // the chaos partner is always Epic or better
      do d = this.pickOne(round, [first.id], 'epic');
      while (tries++ < 40 && (!this.compatible(first, d) || d.meta));
      picks.push(d);
    }
    const best = Math.max(...picks.map((p) => RARITY_ORDER.indexOf(p.rarity)));
    if (best >= 3) this.sinceLegend = 0;
    else this.sinceLegend++;
    for (const p of picks) this.history.push(p.id);
    return picks;
  }

  apply(defs) {
    this.clear();
    for (const def of defs) {
      if (def.meta === 'triple') continue;
      const ctx = new MutatorContext(this.match, def);
      try {
        def.apply(ctx);
      } catch (e) {
        console.error('mutator apply failed', def.id, e);
        ctx.dispose();
        continue;
      }
      this.active.push(ctx);
    }
  }

  emit(evt, ...a) {
    for (const c of this.active) {
      try {
        c.emit(evt, ...a);
      } catch (e) {
        console.warn('mutator event error', c.def.id, evt, e);
      }
    }
  }

  clear() {
    for (const c of this.active) c.dispose();
    this.active = [];
  }
}
