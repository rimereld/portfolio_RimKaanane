import { AfterViewInit, Component, ElementRef, NgZone, OnDestroy, inject, input, output, signal, viewChild } from '@angular/core';
import { Icon } from '../icon/icon';
import { Profile } from '../models';
import { AvatarScene } from './avatar-scene';
import { GameService } from '../game/game.service';

@Component({
  selector: 'app-hero',
  imports: [Icon],
  templateUrl: './hero.html',
  styleUrl: './hero.css',
})
export class Hero implements AfterViewInit, OnDestroy {
  profile = input.required<Profile>();
  explore = output<void>();

  private zone = inject(NgZone);
  private game = inject(GameService);
  private el = inject(ElementRef<HTMLElement>);
  private stage = viewChild.required<ElementRef<HTMLElement>>('stage');
  private scene?: AvatarScene;
  private onScroll = () => {
    const h = (this.el.nativeElement as HTMLElement).offsetHeight || 1;
    const p = Math.min(1, Math.max(0, scrollY / h));
    (this.el.nativeElement as HTMLElement).style.setProperty('--p', p.toFixed(3));
  };

  loaded = signal<'loading' | 'ok' | 'failed'>('loading');
  overHead = signal(false);

  /** Helpers for the decorative DNA helix. */
  sin(i: number) { return Math.sin(i * 0.62); }
  strand(sign: number) {
    let d = '';
    for (let i = 0; i <= 40; i++) {
      const y = 12 + i * 4.9;
      const x = 45 + sign * 30 * Math.sin(i * 0.62 / 4);
      d += (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1);
    }
    return d;
  }

  ngAfterViewInit() {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.zone.runOutsideAngular(() => {
      this.scene = new AvatarScene(this.stage().nativeElement, {
        loaded: (ok) => this.zone.run(() => this.loaded.set(ok ? 'ok' : 'failed')),
        head: (o) => { if (o !== this.overHead()) this.zone.run(() => this.overHead.set(o)); },
        click: () => this.zone.run(() => this.explore.emit()),
        peek: () => this.zone.run(() => this.game.award('peek')),
        spun: () => {},
      }, reduce);
      addEventListener('scroll', this.onScroll, { passive: true });
    });
    this.onScroll();
  }

  ngOnDestroy() {
    removeEventListener('scroll', this.onScroll);
    this.scene?.dispose();
  }
}
