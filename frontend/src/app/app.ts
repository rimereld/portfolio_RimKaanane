import { Component, ElementRef, OnDestroy, effect, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { catchError, map, of } from 'rxjs';
import { ContactForm } from './contact-form/contact-form';
import { Hero } from './hero/hero';
import { Icon } from './icon/icon';
import { MindSection } from './mind/mind-section';
import { Portfolio, Region } from './models';
import { PortfolioService } from './portfolio.service';
import { Reveal } from './reveal';
import { Toasts } from './game/toasts';
import { Memories } from './memories/memories';

type Theme = 'light' | 'dark';
const SECTIONS = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'mind', label: 'My Mind', icon: 'brain' },
  { id: 'research', label: 'Research', icon: 'flask' },
  { id: 'projects', label: 'Projects', icon: 'folder' },
  { id: 'memories', label: 'Memories', icon: 'camera' },
  { id: 'about', label: 'About', icon: 'user' },
  { id: 'contact', label: 'Contact', icon: 'mail' },
];

@Component({
  selector: 'app-root',
  imports: [Hero, MindSection, ContactForm, Icon, Reveal, Toasts, Memories],
  templateUrl: './app.html',
  styleUrl: './app.css',
  host: { '(window:scroll)': 'onScroll()' },
})
export class App implements OnDestroy {
  private api = inject(PortfolioService);
  private progressBar = viewChild<ElementRef<HTMLElement>>('progress');
  private io?: IntersectionObserver;

  sections = SECTIONS;
  data = toSignal<Portfolio | null | undefined>(
    this.api.portfolio().pipe(map((p) => p as Portfolio | null), catchError(() => of(null))),
    { initialValue: undefined },
  );
  selected = signal<string | null>(location.hash.length > 1 && !SECTIONS.some((s) => '#' + s.id === location.hash) ? location.hash.slice(1) : null);
  active = signal('home');
  menuOpen = signal(false);
  scrolled = signal(false);
  theme = signal<Theme>(this.initialTheme());
  year = new Date().getFullYear();

  constructor() {
    effect(() => {
      const t = this.theme();
      document.documentElement.dataset['theme'] = t;
      try { localStorage.setItem('theme', t); } catch {}
    });
    effect(() => {
      const k = this.selected();
      try { history.replaceState(null, '', k ? '#' + k : location.pathname + location.search); } catch {}
    });
    effect(() => {
      const p = this.data();
      if (!p) return;
      document.title = `${p.profile.name} — A mind built to explore`;
      // Watch which section is on screen to light up the nav.
      queueMicrotask(() => this.watchSections());
    });
  }

  private initialTheme(): Theme {
    try {
      const saved = localStorage.getItem('theme');
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {}
    return 'light';
  }

  private watchSections() {
    this.io?.disconnect();
    this.io = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.isIntersecting && this.active.set(e.target.id)),
      { rootMargin: '-45% 0px -50% 0px' },
    );
    SECTIONS.forEach((s) => { const el = document.getElementById(s.id); if (el) this.io!.observe(el); });
  }

  onScroll() {
    const h = document.documentElement.scrollHeight - innerHeight;
    this.progressBar()?.nativeElement.style.setProperty('--read', String(h > 0 ? scrollY / h : 0));
    const s = scrollY > 24;
    if (s !== this.scrolled()) this.scrolled.set(s);
  }

  go(id: string, ev?: Event) {
    ev?.preventDefault();
    this.menuOpen.set(false);
    document.getElementById(id)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }

  openRegion(key: string, mind: MindSection) {
    mind.open(key);
  }

  regionOf(p: Portfolio, key: string): Region | undefined {
    return p.regions.find((r) => r.key === key);
  }

  toggleTheme() {
    this.theme.update((t) => (t === 'light' ? 'dark' : 'light'));
  }

  ngOnDestroy() {
    this.io?.disconnect();
  }
}
