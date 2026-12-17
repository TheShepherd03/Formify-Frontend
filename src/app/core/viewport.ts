import { DestroyRef, Signal, inject, signal } from '@angular/core';

/** Width below which the phone layouts (cards, bottom tab bar) are used. */
export const PHONE_QUERY = '(max-width: 767.98px)';

/** A signal that follows a media query for the lifetime of the calling component. */
export function mediaQuerySignal(query: string): Signal<boolean> {
  const media = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(query) : null;
  const matches = signal(media?.matches ?? false);
  if (media) {
    const listener = (event: MediaQueryListEvent) => matches.set(event.matches);
    media.addEventListener('change', listener);
    inject(DestroyRef).onDestroy(() => media.removeEventListener('change', listener));
  }
  return matches.asReadonly();
}
