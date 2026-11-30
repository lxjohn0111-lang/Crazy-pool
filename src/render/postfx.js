// Final screen-space effect pass: vignette, grain, chroma, flash + all mutator screen effects.
import * as THREE from 'three';

export const FinalFXShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) },
    uVignette: { value: 0.32 },
    uGrain: { value: 0.028 },
    uChroma: { value: 0 },
    uFlash: { value: new THREE.Vector4(1, 1, 1, 0) },
    uSat: { value: 1.08 },
    uTint: { value: new THREE.Vector3(1, 1, 1) },
    uPixel: { value: 0 },
    uCRT: { value: 0 },
    uThermal: { value: 0 },
    uInvert: { value: 0 },
    uFisheye: { value: 0 },
    uWobble: { value: 0 },
    uHalftone: { value: 0 },
    uDouble: { value: 0 },
    uGlitch: { value: 0 },
    uScope: { value: 0 },
    uPoster: { value: 0 },
    uHue: { value: 0 },
    uContrast: { value: 1.04 },
    uWarp: { value: new THREE.Vector4(0.5, 0.5, 0, 0.15) }, // gravitational lens: x,y (uv), strength, radius
    uSepia: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime, uVignette, uGrain, uChroma, uSat, uPixel, uCRT, uThermal, uInvert, uFisheye, uWobble, uHalftone, uDouble, uGlitch, uScope, uPoster, uHue, uContrast, uSepia;
    uniform vec2 uRes;
    uniform vec4 uFlash;
    uniform vec3 uTint;
    uniform vec4 uWarp;
    varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
    vec3 thermal(float t){
      vec3 c0 = vec3(0.02,0.0,0.15), c1 = vec3(0.35,0.0,0.6), c2 = vec3(0.95,0.1,0.3), c3 = vec3(1.0,0.65,0.0), c4 = vec3(1.0,1.0,0.75);
      if (t < 0.25) return mix(c0,c1,t/0.25);
      if (t < 0.5) return mix(c1,c2,(t-0.25)/0.25);
      if (t < 0.75) return mix(c2,c3,(t-0.5)/0.25);
      return mix(c3,c4,(t-0.75)/0.25);
    }
    vec3 hueShift(vec3 c, float a){
      const vec3 k = vec3(0.57735);
      float ca = cos(a);
      return c*ca + cross(k,c)*sin(a) + k*dot(k,c)*(1.0-ca);
    }
    void main(){
      vec2 uv = vUv;
      if (uWarp.z > 0.0) {
        vec2 asp = vec2(uRes.x/uRes.y, 1.0);
        vec2 d = (uv - uWarp.xy) * asp;
        float r = length(d);
        float k = uWarp.z * uWarp.w * uWarp.w / max(r*r, 0.0004);
        uv -= normalize(d + 1e-6) / asp * min(k, 0.25) * smoothstep(uWarp.w*4.0, 0.0, r) * 0.08;
      }
      if (uFisheye > 0.0) {
        vec2 c = uv - 0.5;
        float r2 = dot(c,c);
        uv = 0.5 + c * (1.0 - uFisheye * 0.35 + uFisheye * r2 * 1.6);
      }
      if (uCRT > 0.0) {
        vec2 c = uv*2.0-1.0;
        c *= 1.0 + uCRT*0.06*vec2(c.y*c.y, c.x*c.x);
        uv = c*0.5+0.5;
      }
      if (uWobble > 0.0) {
        uv += uWobble * vec2(sin(uv.y*9.0+uTime*1.9)*0.007, cos(uv.x*7.0+uTime*1.4)*0.007);
      }
      if (uGlitch > 0.0) {
        float blk = floor(uv.y*28.0);
        float n = hash(vec2(blk, floor(uTime*14.0)));
        if (n > 1.0-uGlitch*0.3) uv.x += (hash(vec2(blk, floor(uTime*30.0)))-0.5)*0.09*uGlitch;
      }
      if (uPixel > 1.0) {
        vec2 px = uRes / uPixel;
        uv = (floor(uv*px)+0.5)/px;
      }
      float ca = uChroma*0.007 + uGlitch*0.004;
      vec3 col;
      col.r = texture2D(tDiffuse, uv + vec2(ca, 0.0)).r;
      col.g = texture2D(tDiffuse, uv).g;
      col.b = texture2D(tDiffuse, uv - vec2(ca, 0.0)).b;
      if (uDouble > 0.0) {
        vec2 off = vec2(0.016*sin(uTime*0.9), 0.008*cos(uTime*1.3)) * uDouble;
        col = mix(col, texture2D(tDiffuse, uv + off).rgb, 0.45*uDouble);
      }
      float lum = dot(col, vec3(0.299,0.587,0.114));
      if (uThermal > 0.0) col = mix(col, thermal(clamp(lum*1.3,0.0,1.0)), uThermal);
      col = mix(vec3(lum), col, uSat);
      if (uHue != 0.0) col = hueShift(col, uHue);
      if (uHalftone > 0.0) {
        vec2 p = gl_FragCoord.xy / 6.0;
        mat2 rot = mat2(0.707,-0.707,0.707,0.707);
        vec2 q = rot * p;
        float d = length(fract(q)-0.5);
        float dotv = smoothstep(0.5*sqrt(1.0-lum)+0.06, 0.5*sqrt(1.0-lum)-0.06, d);
        vec3 post = floor(col*4.0+0.5)/4.0 * 1.15;
        vec3 ht = mix(post*0.55, post, dotv);
        // ink edges
        vec2 e = 1.5/uRes;
        float l1 = dot(texture2D(tDiffuse, uv+vec2(e.x,0.0)).rgb, vec3(0.33));
        float l2 = dot(texture2D(tDiffuse, uv+vec2(0.0,e.y)).rgb, vec3(0.33));
        float edge = smoothstep(0.06, 0.16, abs(l1-lum)+abs(l2-lum));
        ht *= 1.0 - edge*0.9;
        col = mix(col, ht, uHalftone);
      }
      if (uPoster > 0.0) col = floor(col*uPoster+0.5)/uPoster;
      if (uSepia > 0.0) {
        vec3 sp = vec3(dot(col, vec3(0.393,0.769,0.189)), dot(col, vec3(0.349,0.686,0.168)), dot(col, vec3(0.272,0.534,0.131)));
        col = mix(col, sp, uSepia);
      }
      col = mix(col, 1.0-col, uInvert);
      col = (col - 0.5) * uContrast + 0.5;
      col *= uTint;
      if (uCRT > 0.0) {
        col *= mix(1.0, 0.8 + 0.2*sin(gl_FragCoord.y*3.14159), uCRT);
        col *= mix(1.0, 0.92 + 0.08*sin(gl_FragCoord.x*2.094), uCRT);
        if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) col = vec3(0.0);
      }
      vec2 d = vUv - 0.5;
      col *= 1.0 - uVignette * dot(d,d) * 2.4;
      if (uScope > 0.0) {
        vec2 asp = vec2(uRes.x/uRes.y, 1.0);
        float r = length((vUv-0.5)*asp);
        float mask = smoothstep(0.44, 0.43, r);
        float cross = (1.0 - smoothstep(0.0012, 0.0026, abs(vUv.x-0.5)*asp.x)) + (1.0 - smoothstep(0.0012, 0.0026, abs(vUv.y-0.5)));
        cross *= step(0.03, r) * step(r, 0.43);
        float ring = smoothstep(0.004, 0.0, abs(r-0.43));
        col = mix(col, col*mask, uScope);
        col = mix(col, vec3(1.0,0.2,0.2), clamp(cross,0.0,1.0)*uScope*0.9);
        col += ring*uScope*0.4;
      }
      col += (hash(vUv*uRes + fract(uTime)*100.0)-0.5) * uGrain;
      col = mix(col, uFlash.rgb, clamp(uFlash.a,0.0,1.0));
      gl_FragColor = vec4(col, 1.0);
    }
  `,
};

export const FX_DEFAULTS = {
  uVignette: 0.32,
  uGrain: 0.028,
  uSat: 1.08,
  uPixel: 0,
  uCRT: 0,
  uThermal: 0,
  uInvert: 0,
  uFisheye: 0,
  uWobble: 0,
  uHalftone: 0,
  uDouble: 0,
  uGlitch: 0,
  uScope: 0,
  uPoster: 0,
  uHue: 0,
  uContrast: 1.04,
  uSepia: 0,
};
