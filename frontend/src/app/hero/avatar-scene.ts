import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';

/**
 * The image-to-3D bust in the hero.
 * - follows the pointer a little, and can be dragged to spin (with inertia)
 * - hovering the head turns the bust see-through and shows the brain inside
 * - clicking the head reports a click (on touch: first tap reveals, second tap clicks)
 */
export class AvatarScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private cam = new THREE.PerspectiveCamera(26, 1, 0.1, 100);
  private model = new THREE.Group();
  private brain = new THREE.Group();
  private mats: THREE.Material[] = [];
  private ray = new THREE.Raycaster();
  private ndc = new THREE.Vector2();
  private look = { x: 0, y: 0, tx: 0, ty: 0 };
  private spin = { angle: 0, vel: 0 };
  private drag: { x: number; last: number; moved: boolean } | null = null;
  private reveal = 0; // 0 = solid avatar, 1 = see-through with brain
  private revealTarget = 0;
  private headY = Infinity;
  private frameId = 0;
  private resize: ResizeObserver;
  private visible = true;
  private io: IntersectionObserver;
  private onMove = (e: PointerEvent) => {
    this.look.tx = (e.clientX / innerWidth - 0.5) * 2;
    this.look.ty = (e.clientY / innerHeight - 0.5) * 2;
  };

  constructor(
    private host: HTMLElement,
    private cb: { loaded(ok: boolean): void; head(over: boolean): void; click(): void; peek(): void; spun(): void },
    private reduce: boolean,
  ) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.prepend(this.renderer.domElement);

    this.scene.add(new THREE.HemisphereLight(0xfff4ef, 0x8a6a6a, 1.6));
    const key = new THREE.DirectionalLight(0xfff1ea, 1.4);
    key.position.set(3, 4, 6);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0xffb59f, 1.1);
    rim.position.set(-5, 3, -3);
    this.scene.add(rim);
    this.scene.add(this.model);
    this.cam.position.set(0, 0.35, 11.5);
    this.cam.lookAt(0, 0.2, 0);

    const H = 4.6;
    new GLTFLoader().load(
      'models/avatar.glb',
      (g) => {
        const o = g.scene;
        o.rotation.y = -Math.PI / 2;
        o.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(o);
        const size = box.getSize(new THREE.Vector3());
        o.position.sub(box.getCenter(new THREE.Vector3()));
        const wrap = new THREE.Group();
        wrap.add(o);
        wrap.scale.setScalar(H / size.y);
        this.model.add(wrap);
        o.traverse((m) => {
          const mesh = m as THREE.Mesh;
          if (!mesh.isMesh) return;
          (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach((mt) => {
            mt.transparent = true;
            this.mats.push(mt);
          });
          mesh.renderOrder = 2;
        });
        this.headY = H * 0.02; // above this (in world y) counts as the head
        this.cb.loaded(true);
      },
      undefined,
      () => this.cb.loaded(false),
    );

    // The brain that appears inside the head (same model as the "Explore my mind" section).
    const tl = new THREE.TextureLoader();
    const diffuse = tl.load('models/diffuse.jpg');
    diffuse.colorSpace = THREE.SRGBColorSpace;
    const bmat = new THREE.MeshPhongMaterial({ map: diffuse, normalMap: tl.load('models/normal.jpg'), shininess: 30, transparent: true, opacity: 0 });
    new OBJLoader().load('models/brain.obj', (obj) => {
      obj.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = bmat; });
      const box = new THREE.Box3().setFromObject(obj);
      obj.position.sub(box.getCenter(new THREE.Vector3()));
      const s = 1.2 / box.getSize(new THREE.Vector3()).x;
      this.brain.add(obj);
      this.brain.scale.setScalar(s);
      this.brain.position.set(0, H * 0.31, -0.15);
      this.brain.visible = false;
      this.model.add(this.brain);
    });

    const el = this.renderer.domElement;
    el.style.touchAction = 'pan-y';
    addEventListener('pointermove', this.onMove, { passive: true });
    el.addEventListener('pointerdown', (e) => {
      this.drag = { x: e.clientX, last: e.clientX, moved: false };
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove', (e) => {
      if (this.drag) {
        const dx = e.clientX - this.drag.last;
        this.drag.last = e.clientX;
        if (Math.abs(e.clientX - this.drag.x) > 6 && !this.drag.moved) {
          this.drag.moved = true;
          this.cb.spun();
        }
        if (this.drag.moved) {
          this.spin.angle += dx * 0.012;
          this.spin.vel = dx * 0.012;
        }
        return;
      }
      const over = this.overHead(e);
      el.style.cursor = over ? 'pointer' : 'grab';
      this.setReveal(over);
      this.cb.head(over);
    });
    el.addEventListener('pointerup', (e) => {
      const d = this.drag;
      this.drag = null;
      if (!d || d.moved) return;
      if (!this.overHead(e)) return;
      if (e.pointerType === 'touch' && this.revealTarget === 0) {
        this.setReveal(true);
        this.cb.head(true);
        return;
      }
      this.cb.click();
    });
    el.addEventListener('pointerleave', () => {
      if (this.drag) return;
      this.setReveal(false);
      this.cb.head(false);
    });

    this.resize = new ResizeObserver(() => this.fit());
    this.resize.observe(host);
    this.io = new IntersectionObserver(([e]) => (this.visible = e.isIntersecting));
    this.io.observe(host);
    this.fit();

    const t0 = performance.now();
    let prev = t0;
    const loop = (now: number) => {
      this.frameId = requestAnimationFrame(loop);
      if (!this.visible) return;
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      const l = this.look;
      const k = this.reduce ? 1 : 0.06;
      l.x += (l.tx - l.x) * k;
      l.y += (l.ty - l.y) * k;
      // Inertia after a drag, then ease back to facing the visitor.
      if (!this.drag) {
        this.spin.angle += this.spin.vel;
        this.spin.vel *= 0.93;
        if (Math.abs(this.spin.vel) < 0.001) {
          const back = Math.atan2(Math.sin(this.spin.angle), Math.cos(this.spin.angle));
          this.spin.angle = back * (1 - Math.min(1, dt * 1.8));
        }
      }
      const idle = this.reduce ? 0 : Math.sin((now - t0) / 2600) * 0.05;
      this.model.rotation.y = this.spin.angle + l.x * 0.32 + idle;
      this.model.rotation.x = l.y * 0.08;

      // See-through head + brain fade.
      const r = this.reduce ? this.revealTarget : this.reveal + (this.revealTarget - this.reveal) * Math.min(1, dt * 7);
      if (Math.abs(r - this.reveal) > 1e-4 || r !== this.reveal) {
        this.reveal = r;
        this.mats.forEach((m) => {
          m.opacity = 1 - 0.78 * r;
          m.depthWrite = r < 0.05;
        });
        bmat.opacity = r;
        this.brain.visible = r > 0.01;
      }
      if (this.brain.visible && !this.reduce) this.brain.rotation.y += dt * 0.6;
      this.renderer.render(this.scene, this.cam);
    };
    this.frameId = requestAnimationFrame(loop);
  }

  private setReveal(on: boolean) {
    const t = on ? 1 : 0;
    if (t === this.revealTarget) return;
    this.revealTarget = t;
    if (on) this.cb.peek();
  }

  private overHead(e: MouseEvent): boolean {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.cam);
    const hit = this.ray.intersectObject(this.model, true).find((h) => !this.brain.children.includes(h.object.parent!));
    return !!hit && hit.point.y > this.headY;
  }

  private fit() {
    const w = this.host.clientWidth;
    const h = this.host.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
  }

  dispose() {
    cancelAnimationFrame(this.frameId);
    removeEventListener('pointermove', this.onMove);
    this.resize.disconnect();
    this.io.disconnect();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
