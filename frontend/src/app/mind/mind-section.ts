import {
  AfterViewInit, Component, ElementRef, NgZone, OnDestroy, computed, effect, inject, input, model, output, signal, untracked, viewChild,
} from '@angular/core';
import { Region } from '../models';
import { Icon } from '../icon/icon';
import { GameService } from '../game/game.service';
import { Medal } from '../game/medal';
import { BrainScene, LabelPos } from './brain-scene';

interface Quiz {
  order: Region[];
  i: number;
  score: number;
  tries: number;
  feedback: { ok: boolean; text: string } | null;
  done: boolean;
}

/**
 * "Explore my mind": a tall section whose inner stage stays pinned while you scroll.
 * Scroll position picks the chapter (0 = whole brain, then one region per chapter, in `story` order);
 * clicking a region scrolls to its chapter, so scrolling and clicking always agree.
 * On top of that sits a small game: regions unlock XP and badges, and a quiz asks you to find lobes.
 */
@Component({
  selector: 'app-mind-section',
  imports: [Icon, Medal],
  templateUrl: './mind-section.html',
  styleUrl: './mind-section.css',
  host: {
    '(document:keydown.escape)': 'escape()',
    '[class.detail]': '!!region()',
    '[class.quizzing]': '!!quiz()',
    '[style.--steps]': 'chapters().length + 1',
  },
})
export class MindSection implements AfterViewInit, OnDestroy {
  regions = input.required<Region[]>();
  story = input<string[]>([]);
  lead = input<string>('');
  selected = model<string | null>(null);
  contact = output<void>();

  game = inject(GameService);
  private zone = inject(NgZone);
  private hostEl = inject(ElementRef<HTMLElement>);
  private stage = viewChild.required<ElementRef<HTMLElement>>('stage');
  private labelsEl = viewChild<ElementRef<HTMLElement>>('labels');
  private scene?: BrainScene;
  private reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private mq = matchMedia('(min-width: 1100px)');
  private io?: IntersectionObserver;
  private introDone = false;
  private quizTimer = 0;
  private onScroll = () => this.syncToScroll();

  loaded = signal<'loading' | 'ok' | 'failed'>('loading');
  hovered = signal<string | null>(null);
  tip = signal<{ text: string; sub: string; x: number; y: number } | null>(null);
  spinning = signal(false);
  exploded = signal(false);
  showBadges = signal(false);
  quiz = signal<Quiz | null>(null);
  /** Regions in story order. */
  chapters = computed(() => {
    const byKey = new Map(this.regions().map((r) => [r.key, r]));
    const order = this.story().length ? this.story() : this.regions().map((r) => r.key);
    const list = order.map((k) => byKey.get(k)).filter((r): r is Region => !!r);
    this.regions().forEach((r) => { if (!list.includes(r)) list.push(r); });
    return list;
  });
  region = computed(() => this.regions().find((r) => r.key === this.selected()) ?? null);
  /** 0 = overview, 1..n = chapter number. */
  step = computed(() => this.chapters().findIndex((r) => r.key === this.selected()) + 1);
  foundCount = computed(() => this.chapters().filter((r) => this.game.explored().has(r.key)).length);
  question = computed(() => {
    const q = this.quiz();
    return q && !q.done ? q.order[q.i] : null;
  });

  constructor() {
    effect(() => this.scene?.highlight(this.hovered()));
    effect(() => {
      const key = this.selected();
      this.scene?.select(key);
      this.applyShift();
      untracked(() => {
        if (key) {
          this.exploded.set(false);
          if (this.quiz()) this.endQuiz();
          const r = this.regions().find((g) => g.key === key);
          if (r) this.game.discover(r.key, r.name);
        }
      });
    });
    effect(() => this.game.total.set(this.regions().length));
  }

  ngAfterViewInit() {
    const host = this.stage().nativeElement;
    this.zone.runOutsideAngular(() => {
      this.scene = new BrainScene(
        host,
        {
          hover: (k, x, y) => this.zone.run(() => this.showTip(k, x, y)),
          pick: (k) => this.zone.run(() => (this.quiz() ? this.answer(k) : this.open(k))),
          loaded: (ok) => this.zone.run(() => this.loaded.set(ok ? 'ok' : 'failed')),
          frame: (pos, c) => this.placeLabels(pos, c),
          autoRotate: (on) => this.zone.run(() => this.spinning.set(on)),
          interact: (kind) => this.zone.run(() => this.game.award(kind === 'rotate' ? 'rotate' : 'zoom')),
        },
        this.reduce,
      );
      addEventListener('scroll', this.onScroll, { passive: true });
      addEventListener('resize', this.onScroll, { passive: true });
    });
    const map: Record<string, string> = {};
    this.regions().forEach((r) => (map[r.key] = r.color));
    this.scene!.setRegionColors(map);
    if (this.selected()) this.scene!.select(this.selected());
    this.applyShift();
    this.mq.addEventListener('change', () => this.applyShift());

    this.io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !this.introDone && !this.selected()) {
        this.introDone = true;
        this.scene?.intro();
      }
    }, { threshold: 0.25 });
    this.io.observe(host);

    const k = this.selected();
    if (k) setTimeout(() => this.open(k, true), 250); // after the page has laid out
    else this.syncToScroll();
  }

  // ------------------------------------------------------------ scroll <-> chapter

  /** Page offset at which chapter `i` (0 = overview) is centred in the pinned stage. */
  private offsetFor(i: number): number {
    const el = this.hostEl.nativeElement as HTMLElement;
    const top = el.getBoundingClientRect().top + scrollY;
    const travel = el.offsetHeight - innerHeight;
    const n = this.chapters().length + 1;
    return top + (travel * (i + 0.5)) / n;
  }

  private syncToScroll() {
    const el = this.hostEl.nativeElement as HTMLElement;
    const r = el.getBoundingClientRect();
    const travel = el.offsetHeight - innerHeight;
    if (travel <= 0) return;
    const p = Math.min(0.9999, Math.max(0, -r.top / travel));
    el.style.setProperty('--progress', p.toFixed(4));
    const n = this.chapters().length + 1;
    const i = Math.floor(p * n);
    const key = i === 0 ? null : this.chapters()[i - 1]?.key ?? null;
    if (key !== this.selected()) this.zone.run(() => this.selected.set(key));
  }

  open(key: string, instant = false) {
    const i = this.chapters().findIndex((r) => r.key === key) + 1;
    if (i <= 0) return;
    this.tip.set(null);
    scrollTo({ top: this.offsetFor(i), behavior: instant || this.reduce ? 'auto' : 'smooth' });
  }

  goTo(i: number) {
    scrollTo({ top: this.offsetFor(i), behavior: this.reduce ? 'auto' : 'smooth' });
  }

  close() {
    if (this.selected()) this.goTo(0);
  }

  escape() {
    if (this.showBadges()) this.showBadges.set(false);
    else if (this.quiz()) this.endQuiz();
    else this.close();
  }

  next(d: number) {
    const n = this.chapters().length;
    this.goTo(Math.min(n, Math.max(0, this.step() + d)));
  }

  // ------------------------------------------------------------ 3D controls

  zoom(f: number) { this.scene?.zoom(f); }
  recenter() { this.selected() ? this.scene?.select(this.selected()) : this.scene?.home(); }
  toggleSpin() { this.scene?.setAutoRotate(!this.spinning()); }

  toggleExplode() {
    const on = !this.exploded();
    if (on && this.selected()) this.goTo(0);
    if (on && this.quiz()) this.endQuiz();
    this.exploded.set(on);
    this.scene?.setExploded(on);
    if (on) this.game.award('explode');
  }

  private showTip(k: string | null, x: number, y: number) {
    const r = k ? this.regions().find((g) => g.key === k) : null;
    if (!r || this.quiz()) return this.tip.set(null); // no name hints during the quiz
    const host = this.stage().nativeElement.getBoundingClientRect();
    const found = this.game.explored().has(r.key);
    const sub = this.selected() === r.key ? 'You are here' : found ? '✓ Explored · click to revisit' : 'Click to unlock · +50 XP';
    this.tip.set({ text: r.name, sub, x: x - host.left, y: y - host.top });
  }

  // ------------------------------------------------------------ quiz

  startQuiz() {
    this.game.celebrate.set(false);
    this.showBadges.set(false);
    if (this.selected()) this.goTo(0);
    if (this.exploded()) { this.exploded.set(false); this.scene?.setExploded(false); }
    const order = [...this.regions()].sort(() => Math.random() - 0.5);
    this.quiz.set({ order, i: 0, score: 0, tries: 0, feedback: null, done: false });
    this.scene?.setQuiz(true);
    this.tip.set(null);
  }

  endQuiz() {
    clearTimeout(this.quizTimer);
    this.quiz.set(null);
    this.scene?.setQuiz(false);
  }

  private answer(k: string) {
    const q = this.quiz();
    if (!q || q.done || q.feedback?.ok || this.quizTimer) return;
    const want = q.order[q.i];
    const picked = this.regions().find((r) => r.key === k)!;
    if (k === want.key) {
      this.scene?.flash(k);
      this.game.quizCorrect();
      this.quiz.set({ ...q, score: q.score + (q.tries === 0 ? 1 : 0), feedback: { ok: true, text: `Yes — the ${want.name}! +20 XP` } });
      this.advance(1100);
    } else if (q.tries === 0) {
      this.scene?.flash(k, '#ef4444');
      this.quiz.set({ ...q, tries: 1, feedback: { ok: false, text: `Not quite — that's the ${picked.name}. One more try.` } });
    } else {
      this.scene?.flash(k, '#ef4444');
      setTimeout(() => this.scene?.flash(want.key), 350);
      this.quiz.set({ ...q, tries: 2, feedback: { ok: false, text: `It was the ${want.name}, lit up now.` } });
      this.advance(1900);
    }
  }

  private advance(ms: number) {
    this.quizTimer = window.setTimeout(() => {
      this.quizTimer = 0;
      const q = this.quiz();
      if (!q) return;
      if (q.i + 1 >= q.order.length) {
        this.quiz.set({ ...q, done: true, feedback: null });
        this.game.quizFinished(q.score);
      } else {
        this.quiz.set({ ...q, i: q.i + 1, tries: 0, feedback: null });
      }
    }, ms);
  }

  // ------------------------------------------------------------ misc

  isGithub(url: string) { return url.includes('github.com'); }
  pad(n: number) { return String(n).padStart(2, '0'); }
  found(key: string) { return this.game.explored().has(key); }

  /** Brain sits right of the text in the overview, centred between the columns in a chapter. */
  private applyShift() {
    if (!this.scene) return;
    this.scene.setShift(!this.mq.matches ? 0 : this.selected() ? 0.015 : 0.13);
  }

  /** Every frame, outside Angular: move the floating labels and their leader lines. */
  private placeLabels(pos: Record<string, LabelPos>, c: { x: number; y: number }) {
    const layer = this.labelsEl()?.nativeElement;
    if (!layer) return;
    const w = layer.clientWidth;
    const h = layer.clientHeight;
    const pad = 110;
    for (const [k, p] of Object.entries(pos)) {
      const pill = layer.querySelector<HTMLElement>(`button[data-k="${k}"]`);
      const line = layer.querySelector<SVGLineElement>(`line[data-k="${k}"]`);
      const dot = layer.querySelector<SVGCircleElement>(`circle[data-k="${k}"]`);
      if (!pill || !line || !dot) continue;
      let dx = p.x - c.x;
      let dy = p.y - c.y;
      const len = Math.hypot(dx, dy) || 1;
      dx /= len; dy /= len;
      const reach = Math.max(len + 120, 180);
      const x = Math.min(w - pad, Math.max(pad, c.x + dx * reach));
      const y = Math.min(h - 90, Math.max(110, c.y + dy * reach * 0.85));
      pill.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
      pill.style.opacity = p.behind ? '0.4' : '1';
      line.setAttribute('x1', String(p.x)); line.setAttribute('y1', String(p.y));
      line.setAttribute('x2', String(x)); line.setAttribute('y2', String(y));
      line.style.opacity = p.behind ? '0.15' : '0.6';
      dot.setAttribute('cx', String(p.x)); dot.setAttribute('cy', String(p.y));
      dot.style.opacity = p.behind ? '0.3' : '1';
    }
  }

  ngOnDestroy() {
    clearTimeout(this.quizTimer);
    removeEventListener('scroll', this.onScroll);
    removeEventListener('resize', this.onScroll);
    this.io?.disconnect();
    this.scene?.dispose();
  }
}
