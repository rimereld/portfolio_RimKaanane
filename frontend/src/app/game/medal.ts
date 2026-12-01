import { Component, input } from '@angular/core';

/** Small drawn medals for achievements (bronze / silver / gold / pin), locked ones greyed out. */
@Component({
  selector: 'app-medal',
  template: `
    <svg viewBox="0 0 40 40" [attr.width]="size()" [attr.height]="size()" aria-hidden="true" [class.locked]="locked()">
      <defs>
        <radialGradient [attr.id]="id + 'g'" cx="35%" cy="30%">
          <stop offset="0" [attr.stop-color]="tone()[0]" />
          <stop offset="1" [attr.stop-color]="tone()[1]" />
        </radialGradient>
      </defs>
      @if (kind() === 'pin') {
        <path d="M20 3 35 11v18L20 37 5 29V11Z" [attr.fill]="'url(#' + id + 'g)'" [attr.stroke]="tone()[2]" stroke-width="1.5" />
        <path d="M20 12.5l2.3 4.7 5.2.8-3.8 3.6.9 5.1-4.6-2.4-4.6 2.4.9-5.1-3.8-3.6 5.2-.8Z" fill="#fff" opacity=".92" />
      } @else {
        <circle cx="20" cy="20" r="16" [attr.fill]="'url(#' + id + 'g)'" [attr.stroke]="tone()[2]" stroke-width="2" />
        <circle cx="20" cy="20" r="11.5" fill="none" [attr.stroke]="tone()[2]" stroke-width="1" opacity=".6" />
        <path d="M20 11.5l2.5 5.1 5.6.8-4 3.9 1 5.6-5.1-2.6-5 2.6.9-5.6-4-3.9 5.6-.8Z" fill="#fff" opacity=".95" />
      }
    </svg>`,
  styles: `:host{display:inline-flex;line-height:0} .locked{filter:grayscale(1);opacity:.35}`,
})
export class Medal {
  private static n = 0;
  readonly id = 'm' + Medal.n++;
  kind = input<string>('gold');
  size = input(36);
  locked = input(false);
  tone(): [string, string, string] {
    switch (this.kind()) {
      case 'bronze': return ['#f6c39a', '#c9773f', '#a35a28'];
      case 'silver': return ['#ffffff', '#aeb5c0', '#7f8794'];
      case 'pin': return ['#b9a2ff', '#7a5cf0', '#5a3fd0'];
      default: return ['#ffe58a', '#f0a91c', '#c27f0a'];
    }
  }
}
