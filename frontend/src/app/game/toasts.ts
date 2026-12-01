import { Component, inject } from '@angular/core';
import { GameService } from './game.service';
import { Medal } from './medal';
import { Icon } from '../icon/icon';

@Component({
  selector: 'app-toasts',
  imports: [Medal, Icon],
  template: `
    <div class="stack" aria-live="polite">
      @for (t of game.toasts(); track t.id) {
        <button type="button" class="toast" [class]="'toast ' + t.kind" (click)="game.dismiss(t.id)">
          <span class="ic">
            @if (t.medal) { <app-medal [kind]="t.medal" [size]="30" /> }
            @else if (t.kind === 'level') { <app-icon name="spark" [size]="18" /> }
            @else { <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg> }
          </span>
          <span class="txt"><b>{{ t.title }}</b><small>{{ t.detail }}</small></span>
        </button>
      }
    </div>`,
  styles: `
    .stack { position: fixed; z-index: 70; right: 24px; bottom: 24px; display: flex; flex-direction: column; gap: 8px; align-items: flex-end; pointer-events: none; }
    @media (max-width: 760px) { .stack { right: 50%; translate: 50% 0; bottom: 16px; align-items: center; width: calc(100% - 24px); } }
    .toast {
      all: unset; pointer-events: auto; cursor: pointer; display: flex; align-items: center; gap: 12px; padding: 10px 18px 10px 10px; border-radius: 999px;
      background: var(--panel); border: 1px solid var(--line); box-shadow: var(--shadow); animation: pop .5s cubic-bezier(.2, 1.3, .4, 1) both;
    }
    .ic { width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; flex: none; color: #fff; background: #2fbf78; }
    .ic:has(app-medal) { background: none; }
    .level .ic { background: var(--accent); }
    .txt { white-space: nowrap; display: flex; flex-direction: column; line-height: 1.25; }
    b { font: 600 14px var(--font-head); color: var(--ink); }
    small { font-size: 12.5px; color: var(--soft); }
    @keyframes pop { from { opacity: 0; transform: translateY(14px) scale(.92); } }
    @media (prefers-reduced-motion: reduce) { .toast { animation: none; } }
  `,
})
export class Toasts {
  game = inject(GameService);
}
