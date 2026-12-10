/**
 * Moteur de rendu Lens (web) :
 * 1. WebGL : la source (caméra, photo ou vidéo) est recadrée, déformée (gros yeux…), adoucie (beauté)
 *    et étalonnée (filtres photo) par un shader ;
 * 2. Canvas 2D : le résultat WebGL est recopié, puis les effets de visage et les ambiances sont dessinés.
 * C'est ce canvas 2D qui est enregistré (photo : toBlob, vidéo : captureStream + MediaRecorder).
 */
import type { FaceLandmarker } from '@mediapipe/tasks-vision';

type Vision = typeof import('@mediapipe/tasks-vision');

/**
 * MediaPipe est servi tel quel depuis /mediapipe (Metro ne sait pas empaqueter ses imports dynamiques) :
 * module ES chargé à l'exécution, seulement quand un effet de visage est choisi.
 */
let vision: Promise<Vision> | null = null;
const loadVision = () => (vision ??= (new Function('u', 'return import(u)') as (u: string) => Promise<Vision>)(`${location.origin}/mediapipe/vision_bundle.mjs`));
import { drawFace, drawFrame, drawMood, faceFrame, type Face } from './effects';
import { NEUTRAL, type Grade, type LensItem } from './filters';

const VERT = `
attribute vec2 p;
varying vec2 vUv;
void main() { vUv = vec2((p.x + 1.0) * 0.5, (1.0 - p.y) * 0.5); gl_Position = vec4(p, 0.0, 1.0); }`;

const FRAG = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uRes, uScale, uOffset, uTexel;
uniform float uMirror, uTime, uSat, uContrast, uBright, uSepia, uVignette, uGrain, uScan, uChroma, uSmooth;
uniform vec3 uTint, uLift;
uniform vec4 uWarp0, uWarp1;
vec2 warp(vec2 uv, vec4 w) {
  if (w.w == 0.0) return uv;
  float ar = uRes.x / uRes.y;
  vec2 d = uv - w.xy; d.x *= ar;
  float r = length(d);
  if (r < w.z) { float t = 1.0 - r / w.z; d *= 1.0 - w.w * t * t; }
  d.x /= ar;
  return w.xy + d;
}
float rand(vec2 co) { return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 tex(vec2 t) { if (uMirror > 0.5) t.x = 1.0 - t.x; return texture2D(uTex, t).rgb; }
void main() {
  vec2 uv = warp(warp(vUv, uWarp0), uWarp1);
  vec2 t = uv * uScale + uOffset;
  vec3 c = tex(t);
  if (uChroma > 0.0) { c.r = tex(t + vec2(uChroma, 0.0)).r; c.b = tex(t - vec2(uChroma, 0.0)).b; }
  if (uSmooth > 0.0) {
    vec3 b = vec3(0.0);
    for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) b += tex(t + vec2(float(i), float(j)) * uTexel * 1.6);
    b /= 25.0;
    float l0 = dot(c, vec3(0.299, 0.587, 0.114));
    // Lissage de la peau en gardant les contours (écart faible = peau).
    float keep = smoothstep(0.02, 0.12, abs(l0 - dot(b, vec3(0.299, 0.587, 0.114))));
    c = mix(c, mix(b, c, keep), uSmooth) + 0.03 * uSmooth;
  }
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, uSat);
  vec3 s = vec3(dot(c, vec3(0.393, 0.769, 0.189)), dot(c, vec3(0.349, 0.686, 0.168)), dot(c, vec3(0.272, 0.534, 0.131)));
  c = mix(c, s, uSepia);
  c = (c - 0.5) * uContrast + 0.5 + uBright;
  c = c * uTint + uLift;
  vec2 q = vUv - 0.5;
  c *= 1.0 - uVignette * dot(q, q) * 2.2;
  c += (rand(vUv * uRes + uTime) - 0.5) * uGrain;
  c *= 1.0 - uScan * (0.5 + 0.5 * sin(vUv.y * uRes.y * 1.6));
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

type Source = HTMLVideoElement | HTMLImageElement | HTMLCanvasElement;

const srcSize = (s: Source) =>
  s instanceof HTMLVideoElement ? { w: s.videoWidth, h: s.videoHeight } : s instanceof HTMLImageElement ? { w: s.naturalWidth, h: s.naturalHeight } : { w: s.width, h: s.height };

export interface Layers {
  filter: LensItem | null;
  ar: LensItem | null;
  face: LensItem | null;
  mood: LensItem | null;
  beauty: boolean;
}

export const needsFace = (l: Layers) => !!(l.ar?.face || l.face?.face || l.face?.warp);

export class LensRenderer {
  readonly out: HTMLCanvasElement;
  private gl: WebGLRenderingContext;
  private glCanvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private prog: WebGLProgram;
  private u: Record<string, WebGLUniformLocation | null> = {};
  private tex: WebGLTexture;

  constructor(width: number, height: number) {
    this.out = document.createElement('canvas');
    this.glCanvas = document.createElement('canvas');
    this.resize(width, height);
    const gl = this.glCanvas.getContext('webgl', { preserveDrawingBuffer: true, premultipliedAlpha: false });
    if (!gl) throw new Error('WEBGL_UNAVAILABLE');
    this.gl = gl;
    this.ctx = this.out.getContext('2d')!;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'SHADER');
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    gl.useProgram(prog);
    this.prog = prog;
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    this.tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    for (const n of ['uTex', 'uRes', 'uScale', 'uOffset', 'uTexel', 'uMirror', 'uTime', 'uSat', 'uContrast', 'uBright', 'uSepia', 'uVignette', 'uGrain', 'uScan', 'uChroma', 'uSmooth', 'uTint', 'uLift', 'uWarp0', 'uWarp1']) {
      this.u[n] = gl.getUniformLocation(prog, n);
    }
  }

  resize(width: number, height: number) {
    for (const c of [this.out, this.glCanvas]) {
      if (c.width !== width) c.width = width;
      if (c.height !== height) c.height = height;
    }
    this.gl?.viewport(0, 0, width, height);
  }

  /** Correspondance « couverture » source → sortie, et conversion d'un point de la source (0..1) en pixels de sortie. */
  private cover(s: Source) {
    const { w, h } = srcSize(s);
    const va = w / h;
    const oa = this.out.width / this.out.height;
    const scale = va > oa ? [oa / va, 1] : [1, va / oa];
    const offset = [(1 - scale[0]) / 2, (1 - scale[1]) / 2];
    return { scale, offset, w, h };
  }

  /**
   * Rend une image. `landmarks` : points du visage (coordonnées 0..1 de la source, non miroir).
   */
  render(s: Source, layers: Layers, opts: { mirror: boolean; time: number; landmarks?: { x: number; y: number }[] | null }) {
    const { gl, u } = this;
    const { scale, offset, w, h } = this.cover(s);
    if (!w || !h) return;
    const W = this.out.width;
    const H = this.out.height;
    const toOut = (p: { x: number; y: number }) => {
      const x = opts.mirror ? 1 - p.x : p.x;
      return { x: ((x - offset[0]) / scale[0]) * W, y: ((p.y - offset[1]) / scale[1]) * H };
    };
    const face: Face | null = opts.landmarks?.length ? faceFrame(opts.landmarks.map(toOut)) : null;

    gl.useProgram(this.prog);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, s);
    const grade: Grade = layers.filter?.grade ?? layers.face?.grade ?? layers.mood?.grade ?? NEUTRAL;
    gl.uniform1i(u.uTex, 0);
    gl.uniform2f(u.uRes, W, H);
    gl.uniform2f(u.uScale, scale[0], scale[1]);
    gl.uniform2f(u.uOffset, offset[0], offset[1]);
    gl.uniform2f(u.uTexel, 1 / w, 1 / h);
    gl.uniform1f(u.uMirror, opts.mirror ? 1 : 0);
    gl.uniform1f(u.uTime, (opts.time % 1000) / 10);
    gl.uniform1f(u.uSat, grade.sat);
    gl.uniform1f(u.uContrast, grade.contrast);
    gl.uniform1f(u.uBright, grade.bright);
    gl.uniform1f(u.uSepia, grade.sepia);
    gl.uniform1f(u.uVignette, grade.vignette);
    gl.uniform1f(u.uGrain, grade.grain);
    gl.uniform1f(u.uScan, grade.scan);
    gl.uniform1f(u.uChroma, grade.chroma);
    gl.uniform1f(u.uSmooth, layers.beauty ? 0.6 : 0);
    gl.uniform3fv(u.uTint, grade.tint);
    gl.uniform3fv(u.uLift, grade.lift);
    // Déformations : centres en coordonnées de sortie (0..1), rayon relatif à la hauteur.
    const warp = layers.face?.warp;
    const w0 = [0, 0, 0, 0];
    const w1 = [0, 0, 0, 0];
    if (face && warp) {
      const n = (p: { x: number; y: number }) => [p.x / W, p.y / H];
      const r = face.width / H;
      if (warp === 'bigEyes') {
        w0.splice(0, 4, ...n(face.eyeL), r * 0.22, 0.55);
        w1.splice(0, 4, ...n(face.eyeR), r * 0.22, 0.55);
      } else if (warp === 'bigNose') {
        w0.splice(0, 4, ...n(face.nose), r * 0.3, 0.6);
      } else {
        w0.splice(0, 4, ...n(face.center), r * 0.75, -0.45);
      }
    }
    gl.uniform4fv(u.uWarp0, w0);
    gl.uniform4fv(u.uWarp1, w1);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    const ctx = this.ctx;
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(this.glCanvas, 0, 0);
    const fx = layers.ar?.face ?? layers.face?.face;
    if (face && fx) drawFace(ctx, fx, face, opts.time);
    if (layers.mood?.mood) drawMood(ctx, layers.mood.mood, W, H, opts.time);
    if (layers.filter?.frame) drawFrame(ctx, W, H);
  }
}

// ——— Suivi du visage (MediaPipe Face Landmarker, fichiers servis par l'app : /mediapipe) ———

let landmarker: Promise<FaceLandmarker> | null = null;

export function loadFaceTracker(): Promise<FaceLandmarker> {
  landmarker ??= (async () => {
    const { FaceLandmarker, FilesetResolver } = await loadVision();
    const files = await FilesetResolver.forVisionTasks(`${location.origin}/mediapipe`);
    const make = (delegate: 'GPU' | 'CPU') =>
      FaceLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: `${location.origin}/mediapipe/face_landmarker.task`, delegate },
        runningMode: 'VIDEO',
        numFaces: 1,
      });
    return make('GPU').catch(() => make('CPU'));
  })();
  landmarker.catch(() => {
    landmarker = null;
  });
  return landmarker;
}

/** Détection sur une image fixe (photo importée) : instance distincte en mode IMAGE. */
let imageLandmarker: Promise<FaceLandmarker> | null = null;
export function loadImageFaceTracker(): Promise<FaceLandmarker> {
  imageLandmarker ??= (async () => {
    const { FaceLandmarker, FilesetResolver } = await loadVision();
    const files = await FilesetResolver.forVisionTasks(`${location.origin}/mediapipe`);
    return FaceLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: `${location.origin}/mediapipe/face_landmarker.task`, delegate: 'CPU' },
      runningMode: 'IMAGE',
      numFaces: 1,
    });
  })();
  imageLandmarker.catch(() => {
    imageLandmarker = null;
  });
  return imageLandmarker;
}

/** Type MIME pris en charge par MediaRecorder (mp4 sur Safari, webm ailleurs). */
export function recorderMime(): string {
  const options = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  return options.find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) ?? 'video/webm';
}
