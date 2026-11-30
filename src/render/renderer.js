// Core renderer: WebGL setup, post-processing, camera rig, quality management.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js';
import { Room } from './room.js';
import { TableModel } from './tableModel.js';
import { BallsView } from './ballsView.js';
import { CueView, AimView } from './cueView.js';
import { FX } from './fx.js';
import { FinalFXShader, FX_DEFAULTS } from './postfx.js';
import { HX, HY, CUSHION_W, RAIL_W, RAIL_TOP, R } from '../physics/table.js';
import { clamp, lerp } from '../util/math.js';

export const QUALITY_PRESETS = {
  high: { name: 'high', pixelRatio: 2, shadows: 3, shadowMap: 2048, bloom: true, msaa: 4, ballTex: 768, ballSeg: 48, particles: 1 },
  medium: { name: 'medium', pixelRatio: 1.5, shadows: 1, shadowMap: 2048, bloom: true, msaa: 4, ballTex: 512, ballSeg: 40, particles: 0.75 },
  low: { name: 'low', pixelRatio: 1, shadows: 1, shadowMap: 1024, bloom: false, msaa: 0, ballTex: 512, ballSeg: 28, particles: 0.45 },
};

export function detectQuality(pref = 'auto') {
  if (QUALITY_PRESETS[pref]) return { ...QUALITY_PRESETS[pref] };
  const ua = navigator.userAgent;
  const mobile = /Mobi|Android|iPhone|iPad|iPod/i.test(ua) || (navigator.maxTouchPoints > 1 && Math.min(screen.width, screen.height) < 900);
  const cores = navigator.hardwareConcurrency || 4;
  if (mobile) return { ...QUALITY_PRESETS.medium, pixelRatio: 1.5, auto: true };
  if (cores <= 2) return { ...QUALITY_PRESETS.low, auto: true };
  return { ...QUALITY_PRESETS.high, auto: true };
}

export class GameRenderer {
  constructor(container, quality) {
    this.container = container;
    this.quality = quality;
    const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false, preserveDrawingBuffer: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality.pixelRatio));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(renderer.domElement);
    renderer.domElement.id = 'game-canvas';
    this.renderer = renderer;
    this.dynScale = 1;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.05, 60);
    this.camera.position.set(0, 3, 1.5);

    this.room = new Room(renderer, this.scene, quality);
    this.table = new TableModel(quality);
    this.scene.add(this.table.group);
    this.balls = new BallsView(this.scene, quality);
    this.cue = new CueView(this.scene);
    this.aim = new AimView(this.scene);
    this.fx = new FX(this.scene, this.camera, quality);
    this.mutatorGroup = new THREE.Group();
    this.scene.add(this.mutatorGroup);

    this.setupComposer();

    // camera rig state
    this.rig = {
      mode: 'top',
      pos: new THREE.Vector3(0, 3, 1.5),
      target: new THREE.Vector3(0, 0, 0),
      fov: 38,
      roll: 0,
      curPos: new THREE.Vector3(0, 3.5, 2.5),
      curTarget: new THREE.Vector3(),
      curFov: 38,
      curRoll: 0,
      smooth: 4,
      shake: 0,
      shakeT: 0,
      orbit: 0,
      zoom: 1,
      yawOffset: 0,
    };
    this.camMods = { roll: 0, fovMul: 1, orbitSpeed: 0, sway: 0, lowAngle: 0, offset: new THREE.Vector3(), lockTop: false };
    this.flash = { color: new THREE.Color(1, 1, 1), a: 0 };
    this.chroma = 0;
    this.time = 0;
    this.portrait = false;

    this.fx.onShake = (a) => (this.rig.shake = Math.min(0.08, this.rig.shake + a));
    this.fx.onFlash = (c, a) => {
      this.flash.color.set(c);
      this.flash.a = Math.max(this.flash.a, a);
    };
    this.fx.onChroma = (a) => (this.chroma = Math.max(this.chroma, a));

    this.raycaster = new THREE.Raycaster();
    this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -R);
    this.fpsAcc = 0;
    this.fpsFrames = 0;
    this.fpsLow = 0;
    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  setupComposer() {
    const q = this.quality;
    const size = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: q.msaa || 0 });
    this.composer = new EffectComposer(this.renderer, rt);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.4, 0.5, 0.94);
    this.bloom.enabled = !!q.bloom;
    this.composer.addPass(this.bloom);
    this.output = new OutputPass();
    this.composer.addPass(this.output);
    if (!q.msaa) {
      this.fxaa = new FXAAPass();
      this.composer.addPass(this.fxaa);
    }
    this.finalPass = new ShaderPass(FinalFXShader);
    this.composer.addPass(this.finalPass);
    this.fxU = this.finalPass.uniforms;
    this.bloomBase = { strength: 0.4, radius: 0.5, threshold: 0.94 };
  }

  setBloom(strength, threshold, radius) {
    this.bloom.strength = strength ?? this.bloomBase.strength;
    this.bloom.threshold = threshold ?? this.bloomBase.threshold;
    this.bloom.radius = radius ?? this.bloomBase.radius;
  }

  resetPost() {
    for (const [k, v] of Object.entries(FX_DEFAULTS)) this.fxU[k].value = v;
    this.fxU.uTint.value.set(1, 1, 1);
    this.fxU.uWarp.value.z = 0;
    this.setBloom();
    this.renderer.toneMappingExposure = 1.0;
  }

  resize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.width = w;
    this.height = h;
    const pr = Math.min(window.devicePixelRatio || 1, this.quality.pixelRatio) * this.dynScale;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h);
    this.composer.setPixelRatio(pr);
    this.composer.setSize(w, h);
    this.fxU.uRes.value.set(w * pr, h * pr);
    this.camera.aspect = w / h;
    this.portrait = h > w * 1.05;
    this.camera.updateProjectionMatrix();
    this.computeTopView();
    this.quality.pixelRatio_eff = pr;
  }

  // Fit the whole table into view for the current aspect ratio.
  computeTopView() {
    const portrait = this.portrait;
    const pitch = portrait ? 1.25 : 1.02; // radians above horizontal
    const yaw = portrait ? -Math.PI / 2 : 0;
    const fov = portrait ? 42 : 36;
    const hx = HX + CUSHION_W + RAIL_W + 0.02;
    const hy = HY + CUSHION_W + RAIL_W + 0.02;
    const corners = [];
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const h of [0, RAIL_TOP]) corners.push(new THREE.Vector3(sx * hx, h, -sy * hy));
    const cam = new THREE.PerspectiveCamera(fov, this.camera.aspect, 0.05, 60);
    const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    const targetY = 0;
    const target = new THREE.Vector3(0, targetY, portrait ? 0 : 0.03);
    const mx = portrait ? 0.93 : 0.95;
    const yTop = portrait ? 0.74 : 0.78;
    const yBot = portrait ? -0.8 : -0.9;
    let lo = 0.5;
    let hi = 12;
    for (let it = 0; it < 30; it++) {
      const d = (lo + hi) / 2;
      cam.position.copy(target).addScaledVector(dir, d);
      if (portrait) cam.up.set(1, 0, 0);
      else cam.up.set(0, 1, 0);
      cam.lookAt(target);
      cam.updateMatrixWorld();
      cam.updateProjectionMatrix();
      let ok = true;
      for (const c of corners) {
        const p = c.clone().project(cam);
        if (Math.abs(p.x) > mx || p.y > yTop || p.y < yBot) {
          ok = false;
          break;
        }
      }
      if (ok) hi = d;
      else lo = d;
    }
    // re-centre vertically: shift the target so the table is centred in the safe band
    this.top = { dir, dist: hi, target, fov, up: portrait ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0) };
    if (this.rig.mode === 'top') this.setTopView(true);
  }

  setTopView(snap = false) {
    const t = this.top;
    this.rig.mode = 'top';
    this.rig.target.copy(t.target);
    this.rig.pos.copy(t.target).addScaledVector(t.dir, t.dist * this.rig.zoom);
    this.rig.fov = t.fov;
    this.rig.up = t.up;
    if (snap) {
      this.rig.curPos.copy(this.rig.pos);
      this.rig.curTarget.copy(this.rig.target);
      this.rig.curFov = this.rig.fov;
    }
  }

  // Look from behind the cue ball (physics coords & aim direction)
  setCueView(bx, by, dx, dy, dist = 0.9, height = 0.32) {
    this.rig.mode = 'cue';
    this.rig.target.set(bx + dx * 0.55, 0, -(by + dy * 0.55));
    this.rig.pos.set(bx - dx * dist, height, -(by - dy * dist));
    this.rig.fov = 50;
    this.rig.up = new THREE.Vector3(0, 1, 0);
  }

  setCinematic(angle, radius = 2.6, height = 1.1, target = new THREE.Vector3(0, 0, 0), fov = 40) {
    this.rig.mode = 'cine';
    this.rig.target.copy(target);
    this.rig.pos.set(Math.cos(angle) * radius + target.x, height, Math.sin(angle) * radius + target.z);
    this.rig.fov = fov;
    this.rig.up = new THREE.Vector3(0, 1, 0);
  }

  focusOn(x, y, dist = 1.2, height = 1.0, fov = 36) {
    // dramatic close-up on a table point from the player's side
    this.rig.mode = 'focus';
    const t = new THREE.Vector3(x, 0, -y);
    this.rig.target.copy(t);
    const back = this.portrait ? new THREE.Vector3(-1, 0, 0) : new THREE.Vector3(0, 0, 1);
    this.rig.pos.copy(t).addScaledVector(back, dist).add(new THREE.Vector3(0, height, 0));
    this.rig.fov = fov;
    this.rig.up = new THREE.Vector3(0, 1, 0);
  }

  updateCamera(dt) {
    const rig = this.rig;
    const m = this.camMods;
    const k = 1 - Math.exp(-rig.smooth * dt);
    let desiredPos = rig.pos.clone();
    if (m.orbitSpeed && (rig.mode === 'top' || rig.mode === 'cue')) {
      rig.orbit += m.orbitSpeed * dt;
      desiredPos.sub(rig.target).applyAxisAngle(new THREE.Vector3(0, 1, 0), rig.orbit).add(rig.target);
    }
    if (m.lowAngle && rig.mode === 'top') {
      desiredPos.sub(rig.target);
      const len = desiredPos.length();
      desiredPos.y *= 1 - m.lowAngle * 0.55;
      desiredPos.setLength(len * (1 - m.lowAngle * 0.1)).add(rig.target);
    }
    desiredPos.add(m.offset);
    rig.curPos.lerp(desiredPos, k);
    rig.curTarget.lerp(rig.target, k);
    rig.curFov = lerp(rig.curFov, rig.fov * m.fovMul, k);
    const targetRoll = m.roll + (m.sway ? Math.sin(this.time * 0.8) * 0.06 * m.sway : 0);
    rig.curRoll = lerp(rig.curRoll, targetRoll, 1 - Math.exp(-3 * dt));
    const cam = this.camera;
    cam.position.copy(rig.curPos);
    if (m.sway) cam.position.x += Math.sin(this.time * 0.6) * 0.05 * m.sway;
    // shake
    if (rig.shake > 0.0001) {
      rig.shakeT += dt * 60;
      const s = rig.shake;
      cam.position.x += (Math.random() - 0.5) * s;
      cam.position.y += (Math.random() - 0.5) * s;
      cam.position.z += (Math.random() - 0.5) * s;
      rig.shake *= Math.exp(-dt * 7);
    }
    cam.up.copy(rig.up || new THREE.Vector3(0, 1, 0));
    cam.lookAt(rig.curTarget);
    if (rig.curRoll) cam.rotateZ(rig.curRoll);
    cam.fov = rig.curFov;
    cam.updateProjectionMatrix();
    this.room.setLampVisibleForCamera(cam.position.y);
  }

  screenToTable(clientX, clientY) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.plane, hit)) return null;
    return { x: hit.x, y: -hit.z };
  }

  project(x, y, z = R) {
    const v = new THREE.Vector3(x, z, -y).project(this.camera);
    return { x: (v.x * 0.5 + 0.5) * this.width, y: (-v.y * 0.5 + 0.5) * this.height, behind: v.z > 1 };
  }

  render(dt) {
    this.time += dt;
    this.updateCamera(dt);
    this.room.update(this.time);
    this.fx.update(dt);
    // flash & chroma decay
    this.flash.a *= Math.exp(-dt * 6);
    this.chroma *= Math.exp(-dt * 5);
    const u = this.fxU;
    u.uTime.value = this.time;
    u.uFlash.value.set(this.flash.color.r, this.flash.color.g, this.flash.color.b, this.flash.a);
    u.uChroma.value = Math.max(this.chroma, this.baseChroma || 0);
    this.composer.render(dt);
    this.trackFps(dt);
  }

  trackFps(dt) {
    if (!this.quality.auto) return;
    this.fpsAcc += dt;
    this.fpsFrames++;
    if (this.fpsAcc >= 2) {
      const fps = this.fpsFrames / this.fpsAcc;
      this.fpsAcc = 0;
      this.fpsFrames = 0;
      if (document.hidden) return;
      if (fps < 45 && this.dynScale > 0.6) {
        this.dynScale = Math.max(0.6, this.dynScale - 0.12);
        this.resize();
      } else if (fps > 58 && this.dynScale < 1) {
        this.dynScale = Math.min(1, this.dynScale + 0.05);
        this.resize();
      }
      if (fps < 30) {
        this.fpsLow++;
        if (this.fpsLow > 2 && this.bloom.enabled) {
          this.bloom.enabled = false;
        }
      } else this.fpsLow = 0;
    }
  }
}

export { clamp };
