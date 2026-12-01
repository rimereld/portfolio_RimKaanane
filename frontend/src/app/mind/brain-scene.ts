import * as THREE from 'three';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

/**
 * Maps a vertex of brain.obj (in the model's own coordinates) to a region key.
 * These boxes are tuned to that mesh: if you swap the model, retune them.
 */
export function regionAt(x: number, y: number, z: number): string {
  const ax = Math.abs(x);
  if (y < 1.05 && ax < 0.7 && z > -1.2 && z < 0.3) return 'brainstem';
  if (z < -0.7 && y < 1.75) return 'cerebellum';
  if (y < 1.95 && z > -0.7 && z < 1.9 && ax > 0.75) return 'temporal';
  if (z > 0.55) return 'frontal';
  if (z < -1.1) return 'occipital';
  return 'parietal';
}

export interface LabelPos { x: number; y: number; behind: boolean; }

export interface BrainCallbacks {
  hover(key: string | null, clientX: number, clientY: number): void;
  pick(key: string): void;
  loaded(ok: boolean): void;
  /** Every frame: where each region's anchor and the brain's centre are on screen (px in the host). */
  frame(labels: Record<string, LabelPos>, centre: { x: number; y: number }): void;
  autoRotate(on: boolean): void;
  /** The visitor rotated or zoomed the brain themselves (for achievements). */
  interact(kind: 'rotate' | 'zoom'): void;
}

const URL = 'models/';
const PALE = new THREE.Color('#f7eeeb');
const WHITE = new THREE.Color(1, 1, 1);
/** Overview camera: a side view with the frontal lobe on the left, slightly from above. */
const HOME_DIR = new THREE.Vector3(1, 0.32, 0.22).normalize();
const HOME_DIST = 7.4;
const LIFT_HOVER = 0.14;
const LIFT_SELECTED = 0.1;
const LIFT_EXPLODE = 1.1;

interface Ripple { mesh: THREE.Mesh; t0: number; }

export class BrainScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  private ctl: OrbitControls;
  private ray = new THREE.Raycaster();
  private ndc = new THREE.Vector2();
  private mesh: THREE.Mesh | null = null;
  private pivot = new THREE.Group();
  private keys: string[] = [];
  private vreg = new Uint8Array(0); // region index per vertex
  private vdir = new Float32Array(0); // push direction per vertex (explode / lift)
  private orig = new Float32Array(0);
  private lift: number[] = []; // current lift per region
  private flashes: number[] = []; // 0..1 per region, decays
  private flashColor: (THREE.Color | null)[] = [];
  private centroids = new Map<string, THREE.Vector3>(); // in pivot space, camera-facing hemisphere
  private colors = new Map<string, THREE.Color>();
  private hovered: string | null = null;
  private selected: string | null = null;
  private exploded = false;
  private quiz = false;
  private ripples: Ripple[] = [];
  private synapses?: THREE.Points;
  private shiftX = 0;
  private down: [number, number] | null = null;
  private dragged = false;
  private engaged = false;
  private frameId = 0;
  private tweenId = 0;
  private resize: ResizeObserver;
  private tmp = new THREE.Vector3();
  private clock = new THREE.Clock();
  private dirty = true;

  constructor(private host: HTMLElement, private cb: BrainCallbacks, private reduce: boolean) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.prepend(this.renderer.domElement);

    this.ctl = new OrbitControls(this.cam, this.renderer.domElement);
    this.ctl.enableDamping = true;
    this.ctl.enablePan = false;
    this.ctl.minDistance = 4;
    this.ctl.maxDistance = 13;
    this.ctl.autoRotateSpeed = 0.6;
    this.ctl.target.set(0, 0, 0);
    this.cam.position.copy(HOME_DIR).multiplyScalar(HOME_DIST);
    this.ctl.addEventListener('start', () => (this.dragged = false));

    this.scene.add(new THREE.HemisphereLight(0xfff6f2, 0x6b4a50, 1.25));
    const key = new THREE.DirectionalLight(0xffffff, 1.5);
    key.position.set(4, 7, 6);
    this.scene.add(key);
    const fill = new THREE.DirectionalLight(0xffd9cf, 0.6);
    fill.position.set(-5, 1, -4);
    this.scene.add(fill);
    this.scene.add(this.pivot);
    this.addSynapses();

    this.bindPointer();
    this.resize = new ResizeObserver(() => this.fit());
    this.resize.observe(host);
    this.fit();
    this.load();
    this.setAutoRotate(!reduce);

    const loop = () => {
      const dt = Math.min(0.05, this.clock.getDelta());
      this.ctl.update();
      this.animate(dt);
      this.renderer.render(this.scene, this.cam);
      this.emitLabels();
      this.frameId = requestAnimationFrame(loop);
    };
    loop();
  }

  // ---------------------------------------------------------------- public API

  setRegionColors(map: Record<string, string>) {
    Object.entries(map).forEach(([k, c]) => this.colors.set(k, new THREE.Color(c)));
    this.dirty = true;
  }

  /** Horizontal offset of the brain inside the canvas, as a fraction of its width (+ = right). */
  setShift(fraction: number) {
    this.shiftX = fraction;
    this.fit();
  }

  highlight(key: string | null) {
    if (key === this.hovered) return;
    this.hovered = key;
    this.dirty = true;
  }

  select(key: string | null) {
    this.selected = key;
    this.hovered = null;
    this.dirty = true;
    if (key) {
      this.setAutoRotate(false);
      this.setExploded(false);
      this.focus(key);
    } else {
      this.home();
    }
  }

  /** Pull every lobe away from the centre, like an anatomy model taken apart. */
  setExploded(on: boolean) {
    this.exploded = on;
    if (on) this.flyTo(this.cam.position.clone().sub(this.ctl.target), 9.5, 700);
  }

  /** Quiz mode: every lobe pale so colours don't give the answer away. */
  setQuiz(on: boolean) {
    this.quiz = on;
    this.dirty = true;
    if (on) {
      this.setAutoRotate(false);
      this.home();
    }
  }

  /** Briefly light a region (optionally in another colour, e.g. red for a wrong answer). */
  flash(key: string, color?: string) {
    const i = this.keys.indexOf(key);
    if (i < 0) return;
    this.flashes[i] = 1;
    this.flashColor[i] = color ? new THREE.Color(color) : null;
  }

  zoom(factor: number) {
    const d = this.cam.position.distanceTo(this.ctl.target);
    const nd = THREE.MathUtils.clamp(d * factor, this.ctl.minDistance, this.ctl.maxDistance);
    const dir = this.cam.position.clone().sub(this.ctl.target).normalize();
    this.flyTo(dir, nd, 350);
    if (factor < 1) this.cb.interact('zoom');
  }

  home() {
    this.flyTo(HOME_DIR, HOME_DIST, 900);
  }

  /** First appearance: the brain swings in from behind and far away. */
  intro() {
    if (this.reduce) return;
    const start = HOME_DIR.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), -1.4);
    this.cam.position.copy(this.ctl.target).addScaledVector(start, 11.5);
    this.flyTo(HOME_DIR, HOME_DIST, 1800);
  }

  setAutoRotate(on: boolean) {
    this.ctl.autoRotate = on && !this.reduce;
    this.cb.autoRotate(this.ctl.autoRotate);
  }

  dispose() {
    cancelAnimationFrame(this.frameId);
    cancelAnimationFrame(this.tweenId);
    this.resize.disconnect();
    this.ctl.dispose();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh || (o as THREE.Points).isPoints) {
        m.geometry.dispose();
        (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => x.dispose());
      }
    });
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  // ---------------------------------------------------------------- loading

  private load() {
    const mat = new THREE.MeshPhongMaterial({ shininess: 22, specular: 0x4a3a3a, vertexColors: true });
    const tl = new THREE.TextureLoader();
    // The diffuse map is coral; turn it into light grey so each lobe can carry its own colour.
    tl.load(URL + 'diffuse.jpg', (t) => {
      mat.map = greyscale(t);
      mat.needsUpdate = true;
    });
    mat.normalMap = tl.load(URL + 'normal.jpg');
    mat.specularMap = tl.load(URL + 'spec.jpg');

    new OBJLoader().load(
      URL + 'brain.obj',
      (obj) => {
        obj.traverse((o) => {
          if ((o as THREE.Mesh).isMesh) this.mesh = o as THREE.Mesh;
        });
        if (!this.mesh) return this.cb.loaded(false);
        const g = this.mesh.geometry;
        const p = g.attributes['position'] as THREE.BufferAttribute;
        g.computeBoundingBox();
        const c = g.boundingBox!.getCenter(new THREE.Vector3());
        const size = g.boundingBox!.getSize(new THREE.Vector3());

        // Region of each vertex, and per-hemisphere centroids (used to push lobes outward).
        this.vreg = new Uint8Array(p.count);
        const side = new Map<string, { v: THREE.Vector3; n: number }>();
        // Region per triangle (all three corners share it), so lobes separate cleanly when pulled apart.
        const tri = new THREE.Vector3();
        for (let i = 0; i < p.count; i++) {
          if (i % 3 === 0) {
            tri.set(0, 0, 0);
            for (let j = i; j < Math.min(i + 3, p.count); j++) tri.add(new THREE.Vector3(p.getX(j), p.getY(j), p.getZ(j)));
            tri.divideScalar(Math.min(3, p.count - i));
          }
          const x = tri.x, y = tri.y, z = tri.z;
          const k = regionAt(x, y, z);
          let ki = this.keys.indexOf(k);
          if (ki < 0) { ki = this.keys.push(k) - 1; }
          this.vreg[i] = ki;
          const sk = k + (x >= 0 ? 'R' : 'L');
          const s = side.get(sk) ?? { v: new THREE.Vector3(), n: 0 };
          s.v.x += x; s.v.y += y; s.v.z += z; s.n++;
          side.set(sk, s);
        }
        side.forEach((s) => s.v.divideScalar(s.n));
        this.keys.forEach((k) => {
          const r = side.get(k + 'R') ?? side.get(k + 'L')!;
          this.centroids.set(k, r.v.clone().sub(c).multiplyScalar(1.08));
        });
        this.vdir = new Float32Array(p.count * 3);
        const d = new THREE.Vector3();
        for (let i = 0; i < p.count; i++) {
          const t0 = i - (i % 3);
          const x = (p.getX(t0) + p.getX(Math.min(t0 + 1, p.count - 1)) + p.getX(Math.min(t0 + 2, p.count - 1))) / 3;
          const k = this.keys[this.vreg[i]];
          const s = side.get(k + (x >= 0 ? 'R' : 'L'))!;
          d.copy(s.v).sub(c);
          if (k === 'brainstem') d.set(0, -1, -0.2);
          d.normalize();
          this.vdir.set([d.x, d.y, d.z], i * 3);
        }
        this.orig = new Float32Array(p.array as Float32Array);
        this.lift = this.keys.map(() => 0);
        this.flashes = this.keys.map(() => 0);
        this.flashColor = this.keys.map(() => null);
        p.setUsage(THREE.DynamicDrawUsage);

        g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.count * 3).fill(1), 3));
        g.computeBoundingSphere();
        g.boundingSphere!.radius *= 1.5; // lobes can move outward; keep picking working
        this.mesh.material = mat;

        const s = 3.4 / Math.max(size.x, size.y, size.z);
        obj.position.copy(c).multiplyScalar(-1);
        this.pivot.scale.setScalar(s);
        this.pivot.add(obj);
        this.dirty = true;
        this.cb.loaded(true);
      },
      undefined,
      () => this.cb.loaded(false),
    );
  }

  /** A loose cloud of glowing "synapses" around the brain. */
  private addSynapses() {
    const n = 170;
    const pos = new Float32Array(n * 3);
    const phase = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3().randomDirection().multiplyScalar(1.9 + Math.random() * 0.8);
      v.y *= 0.75;
      pos.set([v.x, v.y, v.z], i * 3);
      phase[i] = Math.random() * Math.PI * 2;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('phase', new THREE.BufferAttribute(phase, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color('#ff9a5c') }, uScale: { value: this.renderer.getPixelRatio() } },
      vertexShader: `
        attribute float phase; uniform float uTime; uniform float uScale; varying float vA;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vA = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * 1.6 + phase * 3.0), 3.0);
          gl_PointSize = (3.0 + 6.0 * vA) * uScale * (6.0 / -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform vec3 uColor; varying float vA;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.0, d);
          gl_FragColor = vec4(uColor, a * vA * 0.55);
        }`,
    });
    this.synapses = new THREE.Points(g, mat);
    this.scene.add(this.synapses);
  }

  // ---------------------------------------------------------------- per-frame animation

  private animate(dt: number) {
    const t = this.clock.elapsedTime;
    if (this.synapses) {
      (this.synapses.material as THREE.ShaderMaterial).uniforms['uTime'].value = t;
      if (!this.reduce) this.synapses.rotation.y += dt * 0.05;
    }
    if (!this.mesh) return;

    // Lobes ease toward their target lift (hover, selection, exploded view).
    let moved = false;
    const k = this.reduce ? 1 : 1 - Math.pow(0.0008, dt);
    for (let r = 0; r < this.keys.length; r++) {
      const key = this.keys[r];
      let target = this.exploded ? LIFT_EXPLODE : 0;
      if (!this.exploded && key === this.hovered) target = LIFT_HOVER;
      if (!this.exploded && key === this.selected && !this.hovered) target = LIFT_SELECTED;
      const cur = this.lift[r];
      if (Math.abs(target - cur) > 0.0005) {
        this.lift[r] = cur + (target - cur) * k;
        moved = true;
      } else if (cur !== target) {
        this.lift[r] = target;
        moved = true;
      }
    }
    if (moved) {
      const p = this.mesh.geometry.attributes['position'] as THREE.BufferAttribute;
      const a = p.array as Float32Array;
      for (let i = 0, j = 0; i < this.vreg.length; i++, j += 3) {
        const l = this.lift[this.vreg[i]];
        a[j] = this.orig[j] + this.vdir[j] * l;
        a[j + 1] = this.orig[j + 1] + this.vdir[j + 1] * l;
        a[j + 2] = this.orig[j + 2] + this.vdir[j + 2] * l;
      }
      p.needsUpdate = true;
    }

    // Flashes decay; repaint while any is alive.
    let flashing = false;
    for (let r = 0; r < this.flashes.length; r++) {
      if (this.flashes[r] > 0) {
        this.flashes[r] = Math.max(0, this.flashes[r] - dt * 1.4);
        flashing = true;
      }
    }
    if (flashing || this.dirty) {
      this.paint();
      this.dirty = flashing;
    }

    // Click ripples expand and fade.
    const now = performance.now();
    this.ripples = this.ripples.filter((rp) => {
      const u = (now - rp.t0) / 900;
      if (u >= 1) {
        this.scene.remove(rp.mesh);
        rp.mesh.geometry.dispose();
        (rp.mesh.material as THREE.Material).dispose();
        return false;
      }
      rp.mesh.scale.setScalar(0.2 + u * 1.6);
      (rp.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - u) * 0.85;
      return true;
    });
  }

  // ---------------------------------------------------------------- colour

  private paint() {
    if (!this.mesh) return;
    const col = this.mesh.geometry.attributes['color'] as THREE.BufferAttribute;
    const focus = this.hovered ?? this.selected;
    const per = this.keys.map((k, r) => {
      const c = this.colors.get(k) ?? PALE;
      let out: THREE.Color;
      if (this.quiz) {
        out = PALE.clone().multiplyScalar(1.12);
        if (k === this.hovered) out = PALE.clone().lerp(new THREE.Color('#ffd2b8'), 0.6).multiplyScalar(1.15);
      } else if (this.selected) {
        out = k === focus ? c.clone().lerp(WHITE, 0.1).multiplyScalar(1.2) : PALE.clone().multiplyScalar(1.12);
        if (this.hovered && k === this.selected && this.hovered !== this.selected) out = c.clone().lerp(PALE, 0.35);
      } else {
        out = c.clone().lerp(WHITE, 0.22).multiplyScalar(1.12);
        if (focus && k !== focus) out.lerp(PALE, 0.6);
        if (focus && k === focus) out = c.clone().lerp(WHITE, 0.08).multiplyScalar(1.25);
      }
      const f = this.flashes[r] ?? 0;
      if (f > 0) {
        const fc = this.flashColor[r] ?? c;
        out = out.clone().lerp(fc.clone().lerp(WHITE, 0.25), f).multiplyScalar(1 + f * 0.45);
      }
      return out;
    });
    const a = col.array as Float32Array;
    for (let i = 0, j = 0; i < this.vreg.length; i++, j += 3) {
      const c = per[this.vreg[i]];
      a[j] = c.r; a[j + 1] = c.g; a[j + 2] = c.b;
    }
    col.needsUpdate = true;
  }

  // ---------------------------------------------------------------- camera

  private focus(key: string) {
    const c = this.centroids.get(key);
    if (!c) return;
    const dir = c.clone().normalize();
    // Look from the region's side, a little from the viewer's right and above, so it reads as 3D.
    dir.add(new THREE.Vector3(0.55, 0.25, 0.15));
    dir.y = THREE.MathUtils.clamp(dir.y, -0.25, 0.8);
    this.flyTo(dir.normalize(), 9.6, 1000);
  }

  private flyTo(dir: THREE.Vector3, dist: number, ms: number) {
    cancelAnimationFrame(this.tweenId);
    const from = this.cam.position.clone().sub(this.ctl.target);
    const fromLen = from.length();
    const fromDir = from.clone().normalize();
    const toDir = dir.clone().normalize();
    if (this.reduce || ms === 0) {
      this.cam.position.copy(this.ctl.target).addScaledVector(toDir, dist);
      return;
    }
    const q0 = new THREE.Quaternion();
    const q = new THREE.Quaternion().setFromUnitVectors(fromDir, toDir);
    const t0 = performance.now();
    const step = (now: number) => {
      const u = Math.min(1, (now - t0) / ms);
      const e = u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2;
      const qi = q0.clone().slerp(q, e);
      const d = fromLen + (dist - fromLen) * e;
      this.cam.position.copy(this.ctl.target).addScaledVector(fromDir.clone().applyQuaternion(qi), d);
      if (u < 1) this.tweenId = requestAnimationFrame(step);
    };
    this.tweenId = requestAnimationFrame(step);
  }

  private fit() {
    const w = this.host.clientWidth;
    const h = this.host.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.cam.aspect = w / h;
    // On tall, narrow screens pull back so the whole brain fits the width.
    this.cam.zoom = Math.min(1, this.cam.aspect / 1.35);
    // Shift the rendered image sideways without moving the orbit centre.
    this.cam.setViewOffset(w, h, -this.shiftX * w, 0, w, h);
    this.cam.updateProjectionMatrix();
  }

  private emitLabels() {
    if (!this.mesh) return;
    const w = this.host.clientWidth;
    const h = this.host.clientHeight;
    const out: Record<string, LabelPos> = {};
    const camDir = this.cam.position.clone().sub(this.ctl.target).normalize();
    this.pivot.updateMatrixWorld();
    this.centroids.forEach((local, k) => {
      const r = this.keys.indexOf(k);
      const lifted = this.tmp.copy(local);
      if (r >= 0) lifted.multiplyScalar(1 + this.lift[r] * 0.6);
      const wp = lifted.applyMatrix4(this.pivot.matrixWorld);
      const behind = wp.clone().sub(this.ctl.target).normalize().dot(camDir) < -0.45;
      wp.project(this.cam);
      out[k] = { x: (wp.x * 0.5 + 0.5) * w, y: (-wp.y * 0.5 + 0.5) * h, behind };
    });
    const c = this.ctl.target.clone().project(this.cam);
    this.cb.frame(out, { x: (c.x * 0.5 + 0.5) * w, y: (-c.y * 0.5 + 0.5) * h });
  }

  // ---------------------------------------------------------------- pointer

  private hit(ev: PointerEvent): THREE.Intersection | null {
    if (!this.mesh) return null;
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.cam);
    return this.ray.intersectObject(this.mesh, false)[0] ?? null;
  }

  private regionOfHit(h: THREE.Intersection): string {
    // Use the face's first vertex: positions move when lobes lift, region ids don't.
    const i = h.face ? h.face.a : 0;
    return this.keys[this.vreg[i]];
  }

  private ripple(h: THREE.Intersection, key: string) {
    if (this.reduce || !h.face) return;
    const color = this.colors.get(key) ?? new THREE.Color('#ff9a5c');
    const m = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 0.26, 40),
      new THREE.MeshBasicMaterial({ color: color.clone().lerp(WHITE, 0.3), transparent: true, depthWrite: false, side: THREE.DoubleSide }),
    );
    const n = h.face.normal.clone().transformDirection(this.mesh!.matrixWorld);
    m.position.copy(h.point).addScaledVector(n, 0.03);
    m.lookAt(h.point.clone().add(n));
    this.scene.add(m);
    this.ripples.push({ mesh: m, t0: performance.now() });
  }

  private bindPointer() {
    const el = this.renderer.domElement;
    // Don't steal the page's scroll: the wheel zooms only after the visitor clicks into the brain.
    this.host.addEventListener('wheel', (ev) => {
      if (!this.engaged) ev.stopPropagation();
      else this.cb.interact('zoom');
    }, { capture: true });
    this.host.addEventListener('pointerleave', () => (this.engaged = false));
    el.addEventListener('pointermove', (ev) => {
      if (this.down && Math.hypot(ev.clientX - this.down[0], ev.clientY - this.down[1]) > 6 && !this.dragged) {
        this.dragged = true;
        this.cb.interact('rotate');
      }
      const h = this.hit(ev);
      const k = h ? this.regionOfHit(h) : null;
      if (k !== this.hovered) {
        this.hovered = k;
        this.dirty = true;
      }
      el.style.cursor = k ? 'pointer' : 'grab';
      this.cb.hover(k, ev.clientX, ev.clientY);
    });
    el.addEventListener('pointerleave', () => {
      this.cb.hover(null, 0, 0);
      if (this.hovered) {
        this.hovered = null;
        this.dirty = true;
      }
    });
    el.addEventListener('pointerdown', (ev) => {
      this.engaged = true;
      this.down = [ev.clientX, ev.clientY];
      if (this.ctl.autoRotate) this.setAutoRotate(false);
    });
    el.addEventListener('pointerup', (ev) => {
      if (!this.down) return;
      const moved = Math.hypot(ev.clientX - this.down[0], ev.clientY - this.down[1]);
      this.down = null;
      if (moved >= 6) return;
      const h = this.hit(ev);
      if (!h) return;
      const k = this.regionOfHit(h);
      this.ripple(h, k);
      this.cb.pick(k);
    });
  }
}

/** Light, slightly warm greyscale version of a texture, keeping the gyri/sulci contrast. */
function greyscale(t: THREE.Texture): THREE.Texture {
  const img = t.image as HTMLImageElement;
  const cv = document.createElement('canvas');
  cv.width = img.width;
  cv.height = img.height;
  const cx = cv.getContext('2d')!;
  cx.drawImage(img, 0, 0);
  const d = cx.getImageData(0, 0, cv.width, cv.height);
  const a = d.data;
  for (let i = 0; i < a.length; i += 4) {
    const l = (0.3 * a[i] + 0.59 * a[i + 1] + 0.11 * a[i + 2]) / 255;
    const v = Math.min(1, Math.max(0, (l - 0.22) / 0.5)) ** 0.9;
    const g = 112 + v * 143;
    a[i] = g; a[i + 1] = g * 0.97; a[i + 2] = g * 0.96;
  }
  cx.putImageData(d, 0, 0);
  const out = new THREE.CanvasTexture(cv);
  out.colorSpace = THREE.SRGBColorSpace;
  out.flipY = t.flipY;
  return out;
}
