// Camera and film: the scene is rendered in linear light with depth, then background blur (lens), bloom, tone curve, grade, vignette and grain.
import * as THREE from '../../../../vendor/three/three.module.min.js';
import { UnrealBloomPass } from '../../../../vendor/three/extras.js';

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const DOF = `varying vec2 vUv; uniform sampler2D tC, tD; uniform vec2 px; uniform float near, far, focus, range, amount;
float lin(vec2 u){ float d = texture2D(tD, u).x; return near * far / (far - d * (far - near)); }
float coc(float z){ return clamp((z - focus) / range, 0.0, 1.0); }
void main(){ float c0 = coc(lin(vUv)); vec4 s = texture2D(tC, vUv); float w = 1.0; if (c0 > 0.01) { float a = 2.399963 * fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453); for (int i = 1; i < 26; i++) { float r = sqrt(float(i) / 26.0) * amount * c0; a += 2.399963; vec2 u = vUv + vec2(cos(a), sin(a)) * r * px; float c = coc(lin(u)); vec3 t = min(texture2D(tC, u).rgb, vec3(14.0)); float k = c >= c0 * 0.6 ? 1.0 : c; k *= 1.0 + 0.35 * dot(t, vec3(0.33)); s.rgb += t * k; w += k; } s.rgb /= w; } gl_FragColor = vec4(s.rgb, 1.0); }`;
const GRADE = `varying vec2 vUv; uniform sampler2D tC; uniform float exposure, time, grain, vig, sat, contrast; uniform vec3 lift, gain; uniform int curve;
vec3 aces(vec3 x){ x *= 0.62; return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
vec3 soft(vec3 x){ vec3 k = vec3(0.80); return mix(x, k + (1.0 - k) * (1.0 - exp(-(x - k) / (1.0 - k))), step(k, x)); }
void main(){ vec3 c = max(texture2D(tC, vUv).rgb, 0.0) * exposure; vec2 q = vUv - 0.5; c *= 1.0 - vig * smoothstep(0.16, 0.95, dot(q, q) * 2.6); c = curve == 0 ? aces(c) : soft(c); c = c * gain + lift * (1.0 - c); float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(l), c, sat); c = mix(vec3(0.42), c, contrast); c = clamp(c, 0.0, 1.0);
c = mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); c += (fract(sin(dot(gl_FragCoord.xy + time * 61.7, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * grain; gl_FragColor = vec4(c, 1.0); }`;

export class Film {
  constructor(r, o) {
    this.r = r; this.o = o; const t = (s, d) => { const q = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: s, depthBuffer: d }); if (d) q.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); return q; }; this.a = t(4, true); this.b = t(0, false);
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); const m = (f, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false }), v = (x) => ({ value: x });
    this.dof = m(DOF, { tC: v(this.a.texture), tD: v(this.a.depthTexture), px: v(new THREE.Vector2()), near: v(0.1), far: v(60), focus: v(o.focus ?? 7), range: v(o.range ?? 5), amount: v(o.blur ?? 5) }); this.grade = m(GRADE, { tC: v(this.b.texture), exposure: v(o.exposure ?? 1), time: v(0), grain: v(o.grain ?? 0.02), vig: v(o.vignette ?? 0.3), sat: v(o.sat ?? 1), contrast: v(o.contrast ?? 1), lift: v(new THREE.Vector3(...(o.lift || [0, 0, 0]))), gain: v(new THREE.Vector3(...(o.gain || [1, 1, 1]))), curve: v(o.curve ?? 0) });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.dof); this.quad.frustumCulled = false; this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), o.bloom?.[0] ?? 0.4, o.bloom?.[1] ?? 0.5, o.bloom?.[2] ?? 1.0); this.ms = 16; this.slow = 0; this.scale = 1;
  }
  size(w, h) { this.w = w; this.h = h; const d = this.r.getPixelRatio() * this.scale, W = Math.max(4, Math.round(w * d)), H = Math.max(4, Math.round(h * d)); this.a.setSize(W, H); this.b.setSize(W, H); this.bloom.setSize(W, H); this.dof.uniforms.px.value.set(d / W, d / H); }
  render(scene, cam, dt) {
    const r = this.r; if (r.toneMapping !== THREE.NoToneMapping) r.toneMapping = THREE.NoToneMapping; r.setRenderTarget(this.a); r.clear(); r.render(scene, cam); this.dof.uniforms.near.value = cam.near; this.dof.uniforms.far.value = cam.far; this.quad.material = this.dof; r.setRenderTarget(this.b); r.render(this.quad, this.cam); this.bloom.render(r, null, this.b, dt, false); this.grade.uniforms.time.value = (this.grade.uniforms.time.value + dt) % 10; this.quad.material = this.grade; r.setRenderTarget(null); r.render(this.quad, this.cam);
    // weak graphics chip: give up resolution before frame rate
    this.ms += (Math.min(100, dt * 1000) - this.ms) * 0.03; if (this.ms > 24 && this.scale > 0.55) { if (++this.slow > 90) { this.slow = 0; this.scale *= 0.82; this.ms = 16; this.size(this.w, this.h); } } else this.slow = 0;
  }
  dispose() { this.a.dispose(); this.b.dispose(); this.bloom.dispose(); this.dof.dispose(); this.grade.dispose(); this.quad.geometry.dispose(); }
}
