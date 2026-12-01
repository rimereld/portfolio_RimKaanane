import { Component, computed, input, output, signal } from '@angular/core';
import { MemoryEvent, Photo, Region } from '../models';
import { Icon } from '../icon/icon';
import { Reveal } from '../reveal';

/** "Hackathon memories": polaroid collages per event, with a full-screen viewer. */
@Component({
  selector: 'app-memories',
  imports: [Icon, Reveal],
  templateUrl: './memories.html',
  styleUrl: './memories.css',
  host: { '(document:keydown)': 'key($event)' },
})
export class Memories {
  events = input.required<MemoryEvent[]>();
  regions = input<Region[]>([]);
  chapter = input<string>('');
  openRegion = output<string>();

  /** All photos in order, for the viewer's prev/next. */
  all = computed(() => this.events().flatMap((e) => e.photos.map((p) => ({ ...p, event: e }))));
  open = signal<number | null>(null);
  current = computed(() => (this.open() === null ? null : this.all()[this.open()!]));

  regionOf(key: string | null) {
    return key ? this.regions().find((r) => r.key === key) ?? null : null;
  }

  indexOf(p: Photo) {
    return this.all().findIndex((x) => x.src === p.src);
  }

  /** Slight, stable tilt per photo so the collage looks hand-placed. */
  tilt(i: number) {
    return [-3, 2.2, -1.4, 3, -2.4, 1.6][i % 6];
  }

  show(i: number) { this.open.set(i); }
  close() { this.open.set(null); }
  step(d: number) {
    const n = this.all().length;
    if (this.open() !== null) this.open.set((this.open()! + d + n) % n);
  }

  key(e: KeyboardEvent) {
    if (this.open() === null) return;
    if (e.key === 'Escape') this.close();
    if (e.key === 'ArrowRight') this.step(1);
    if (e.key === 'ArrowLeft') this.step(-1);
  }
}
