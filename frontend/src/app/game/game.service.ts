import { Injectable, computed, signal } from '@angular/core';

/** Achievements a visitor can unlock. `secret` ones are hidden until earned. */
export const ACHIEVEMENTS = [
  { id: 'first', name: 'First synapse', hint: 'Open your first brain region', medal: 'bronze', xp: 0, secret: false },
  { id: 'half', name: 'Halfway there', hint: 'Explore 3 regions', medal: 'silver', xp: 0, secret: false },
  { id: 'all', name: 'Mind reader', hint: 'Explore all 6 regions', medal: 'gold', xp: 100, secret: false },
  { id: 'quiz', name: 'Neuro whiz', hint: 'Get 6/6 in the brain quiz', medal: 'gold', xp: 100, secret: false },
  { id: 'rotate', name: 'Hands-on', hint: 'Spin the brain yourself', medal: 'pin', xp: 25, secret: true },
  { id: 'zoom', name: 'Close look', hint: 'Zoom into the brain', medal: 'pin', xp: 25, secret: true },
  { id: 'explode', name: 'Brain surgeon', hint: 'Take the brain apart', medal: 'pin', xp: 25, secret: true },
  { id: 'peek', name: 'Peek inside', hint: 'Look inside my head', medal: 'pin', xp: 25, secret: true },
] as const;
export type AchievementId = (typeof ACHIEVEMENTS)[number]['id'];

const LEVELS = [
  { xp: 0, name: 'Curious visitor' },
  { xp: 100, name: 'Neuro apprentice' },
  { xp: 200, name: 'Brain explorer' },
  { xp: 300, name: 'Mind reader' },
  { xp: 450, name: 'Neuroscientist' },
];

export const XP_REGION = 50;
export const XP_QUIZ = 20;
const KEY = 'mind-progress-v1';

export interface Toast { id: number; title: string; detail: string; kind: 'xp' | 'badge' | 'level' | 'miss'; medal?: string; }

interface Saved { explored: string[]; xp: number; badges: string[]; quizBest: number; celebrated: boolean; }

@Injectable({ providedIn: 'root' })
export class GameService {
  readonly explored = signal<Set<string>>(new Set());
  readonly xp = signal(0);
  readonly badges = signal<Set<string>>(new Set());
  readonly quizBest = signal(0);
  readonly celebrated = signal(false);
  readonly toasts = signal<Toast[]>([]);
  /** Set when the last region is found; the mind section shows the celebration. */
  readonly celebrate = signal(false);
  readonly total = signal(6);

  readonly level = computed(() => {
    const xp = this.xp();
    let i = 0;
    while (i + 1 < LEVELS.length && xp >= LEVELS[i + 1].xp) i++;
    const next = LEVELS[i + 1];
    const from = LEVELS[i].xp;
    return { index: i, name: LEVELS[i].name, next: next?.name ?? null, progress: next ? (xp - from) / (next.xp - from) : 1, toNext: next ? next.xp - xp : 0 };
  });
  readonly achievements = computed(() => ACHIEVEMENTS.map((a) => ({ ...a, earned: this.badges().has(a.id) })));

  private nextId = 1;

  constructor() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) || 'null') as Saved | null;
      if (s) {
        this.explored.set(new Set(s.explored));
        this.xp.set(s.xp);
        this.badges.set(new Set(s.badges));
        this.quizBest.set(s.quizBest);
        this.celebrated.set(s.celebrated);
      }
    } catch {}
  }

  /** A region was opened (by click or by scrolling to its chapter). */
  discover(key: string, name: string) {
    if (this.explored().has(key)) return;
    const set = new Set(this.explored()).add(key);
    this.explored.set(set);
    this.addXp(XP_REGION, { title: `${name} unlocked`, detail: `+${XP_REGION} XP · ${set.size}/${this.total()} regions`, kind: 'xp' });
    if (set.size >= 1) this.award('first');
    if (set.size >= 3) this.award('half');
    if (set.size >= this.total()) {
      this.award('all');
      if (!this.celebrated()) {
        this.celebrated.set(true);
        this.celebrate.set(true);
      }
    }
    this.save();
  }

  award(id: AchievementId) {
    if (this.badges().has(id)) return;
    const a = ACHIEVEMENTS.find((x) => x.id === id)!;
    this.badges.set(new Set(this.badges()).add(id));
    this.push({ title: `Badge: ${a.name}`, detail: a.xp ? `${a.hint} · +${a.xp} XP` : a.hint, kind: 'badge', medal: a.medal });
    if (a.xp) this.addXp(a.xp);
    this.save();
  }

  quizCorrect() {
    this.addXp(XP_QUIZ);
    this.save();
  }

  quizFinished(score: number) {
    if (score > this.quizBest()) this.quizBest.set(score);
    if (score >= this.total()) this.award('quiz');
    this.save();
  }

  push(t: Omit<Toast, 'id'>) {
    const toast = { ...t, id: this.nextId++ };
    this.toasts.update((l) => [...l.slice(-2), toast]);
    setTimeout(() => this.dismiss(toast.id), 3600);
  }

  dismiss(id: number) {
    this.toasts.update((l) => l.filter((t) => t.id !== id));
  }

  reset() {
    this.explored.set(new Set());
    this.xp.set(0);
    this.badges.set(new Set());
    this.quizBest.set(0);
    this.celebrated.set(false);
    this.save();
  }

  private addXp(n: number, toast?: Omit<Toast, 'id'>) {
    const before = this.level().index;
    this.xp.update((x) => x + n);
    if (toast) this.push(toast);
    const after = this.level();
    if (after.index > before) this.push({ title: `Level up: ${after.name}`, detail: `${this.xp()} XP`, kind: 'level' });
  }

  private save() {
    try {
      const s: Saved = { explored: [...this.explored()], xp: this.xp(), badges: [...this.badges()], quizBest: this.quizBest(), celebrated: this.celebrated() };
      localStorage.setItem(KEY, JSON.stringify(s));
    } catch {}
  }
}
