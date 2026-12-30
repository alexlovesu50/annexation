// Frosted glass for phones. Blurring a moving map with CSS costs a phone most of its frame, so a few times a second the
// globe is melted down to a picture some thirty dots wide, for each of the two big panels that lie over it; drawn out to
// the panels' size those are the blur. All of it happens on the graphics chip: only the few dots come back, and nothing
// waits for them. (Copying the globe into a 2D canvas instead can fetch the whole picture back, and holds up the frame.)
// Each picture is laid thinly over the last one, so the glow behind the glass drifts; if nothing changed, nothing is drawn.
import * as THREE from 'three';
import { onTouch } from './pace';

const EVERY = 160, WIDE = 30, KEEP = 0.5;
interface Pane { shown: HTMLCanvasElement; to: THREE.WebGLRenderTarget; dots: Uint8Array; mix: Float32Array | null }
export class Frost {
  private next = 0; private busy = 0;
  private panes = new Map<HTMLElement, Pane>();
  private whole: THREE.FramebufferTexture | null = null;
  private size = new THREE.Vector2();
  private stage = new THREE.Scene(); private eye = new THREE.Camera(); private quad: THREE.Mesh | null = null;
  // an average over three dots each way, then calmed and darkened as the glass of the panels wants it
  private melt = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { from: { value: null }, box: { value: new THREE.Vector4() }, dot: { value: new THREE.Vector2() } },
    vertexShader: 'varying vec2 at; void main(){ at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D from; uniform vec4 box; uniform vec2 dot; varying vec2 at;
      void main(){ vec3 c = vec3(0.0); vec2 p = box.xy + at * box.zw;
        for (int i = 0; i < 8; i++) for (int j = 0; j < 8; j++) { vec2 q = p + dot * (vec2(i, j) - 3.5) * 0.375; c += texture2D(from, vec2(q.x, 1.0 - q.y)).rgb; }
        c /= 64.0; float grey = c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
        gl_FragColor = vec4(clamp(mix(vec3(grey), c, 1.15), 0.0, 1.0) * 0.55, 1.0); }` });

  /** Call right after the globe is drawn, in the same frame: its picture is gone afterwards. */
  draw(renderer: THREE.WebGLRenderer, now: number) {
    if (now < this.next || this.busy || !onTouch() || document.documentElement.classList.contains('solid')) return;
    this.next = now + EVERY;
    const map = renderer.domElement.getBoundingClientRect(); if (!map.width || !map.height) return;
    let taken = false;
    for (const el of document.querySelectorAll<HTMLElement>('.game .frost')) {
      const box = el.getBoundingClientRect(); if (box.width < 2 || box.height < 2) continue;
      const w = WIDE, h = Math.max(4, Math.min(80, Math.round((WIDE * box.height) / box.width)));
      let p = this.panes.get(el);
      if (!p || p.to.height !== h) {
        p?.to.dispose();
        const shown = el.querySelector('canvas')!; shown.width = w; shown.height = h;
        p = { shown, to: new THREE.WebGLRenderTarget(w, h, { depthBuffer: false }), dots: new Uint8Array(w * h * 4), mix: null }; this.panes.set(el, p);
      }
      if (!taken) { this.take(renderer); taken = true; }
      const u = this.melt.uniforms; u.from.value = this.whole;
      u.box.value.set((box.left - map.left) / map.width, (box.top - map.top) / map.height, box.width / map.width, box.height / map.height);
      u.dot.value.set(box.width / map.width / w, box.height / map.height / h);
      const was = renderer.getRenderTarget();
      renderer.setRenderTarget(p.to); renderer.render(this.stage, this.eye); renderer.setRenderTarget(was);
      const pane = p; this.busy++;
      renderer.readRenderTargetPixelsAsync(p.to, 0, 0, w, h, p.dots).then(() => { if (this.panes.get(el) === pane) { this.lay(pane); el.classList.add('on'); } }).catch(() => {}).finally(() => { this.busy--; });
    }
    for (const [el, p] of this.panes) if (!el.isConnected) { p.to.dispose(); this.panes.delete(el); }
  }
  /** The finished picture, kept on the graphics chip. */
  private take(renderer: THREE.WebGLRenderer) {
    renderer.getDrawingBufferSize(this.size);
    const t = this.whole?.image as { width: number; height: number } | undefined;
    if (!t || t.width !== this.size.x || t.height !== this.size.y) { this.whole?.dispose(); this.whole = new THREE.FramebufferTexture(this.size.x, this.size.y); this.whole.minFilter = this.whole.magFilter = THREE.LinearFilter; }
    if (!this.quad) { this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.melt); this.quad.frustumCulled = false; this.stage.add(this.quad); }
    renderer.copyFramebufferToTexture(this.whole!);
  }
  private lay(p: Pane) {
    const n = p.dots.length, first = !p.mix, m = (p.mix ??= Float32Array.from(p.dots)); let most = 0;
    if (!first) for (let i = 0; i < n; i++) { const d = p.dots[i] - m[i]; if (d > most) most = d; else if (-d > most) most = -d; m[i] += d * KEEP; }
    if (!first && most < 2) return;
    const c = p.shown.getContext('2d')!, im = c.createImageData(p.shown.width, p.shown.height); im.data.set(m); c.putImageData(im, 0, 0);
  }
  dispose() { for (const [el, p] of this.panes) { el.classList.remove('on'); p.to.dispose(); } this.panes.clear(); this.whole?.dispose(); this.melt.dispose(); this.quad?.geometry.dispose(); }
}
