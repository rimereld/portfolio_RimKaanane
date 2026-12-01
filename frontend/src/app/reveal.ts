import { Directive, ElementRef, OnDestroy, OnInit, inject, input } from '@angular/core';

/** Adds `.in` once the element scrolls into view, so CSS can animate it. `appReveal="120"` delays it by 120 ms. */
@Directive({ selector: '[appReveal]', host: { class: 'reveal' } })
export class Reveal implements OnInit, OnDestroy {
  appReveal = input<string | number>('');
  private el = inject(ElementRef<HTMLElement>);
  private io?: IntersectionObserver;

  ngOnInit() {
    const node = this.el.nativeElement as HTMLElement;
    const d = Number(this.appReveal()) || 0;
    if (d) node.style.setProperty('--delay', d + 'ms');
    this.io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          node.classList.add('in');
          this.io?.disconnect();
          // Once it has arrived, drop the delay so hover effects respond instantly.
          setTimeout(() => node.style.removeProperty('--delay'), d + 1000);
        }
      },
      { threshold: 0.15, rootMargin: '0px 0px -8% 0px' },
    );
    this.io.observe(node);
  }

  ngOnDestroy() {
    this.io?.disconnect();
  }
}
