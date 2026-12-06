// The home's «Continue where you left off» (src/pages/[lang]/index.astro): revealed, and pointed at the last page read,
// when there is one in this language that is not a chapter of the walk. Without JS, or with nothing stored, it stays
// hidden.
import type { Lang } from '../lib/i18n';
import { homeLast } from '../lib/last-page';
import { browserStorage } from './tree';

export function mountLast(el: HTMLElement, lang: Lang, s: Storage | null = browserStorage()): void {
  const last = homeLast(s, lang, el.dataset.walk ?? '');
  const a = el.querySelector('a');
  if (!last || !a) return;
  a.href = last.path;
  a.textContent = (el.dataset.text ?? '{page}').replace('{page}', last.label);
  el.hidden = false;
}
